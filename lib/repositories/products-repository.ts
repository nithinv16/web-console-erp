/**
 * Products repository — offline-capable read/write layer.
 *
 * This is the "capture" half of offline support. `lib/services/offline-sync.ts` already
 * knows how to drain a queue of pending actions into Supabase with retries and conflict
 * resolution, but nothing in the app ever filled that queue: pages called Supabase
 * directly, so going offline simply failed. Every product mutation now goes through
 * here, which:
 *
 *   1. writes optimistically into IndexedDB so the UI is correct immediately, and
 *   2. enqueues a pending action when the write could not reach the server.
 *
 * Reads are cache-first via `hooks/useOfflineProducts.ts`, which calls
 * `fetchProductsOnline` when a network is available and falls back to the IndexedDB copy
 * when it is not.
 *
 * Draining the queue is not this module's job: `components/common/GlobalSyncStatus.tsx` is
 * mounted in the root layout and syncs on reconnect for every page.
 */

import { createClient } from '@/lib/supabase';
import { offlineStorage, STORES, PendingAction } from '@/lib/services/offline-storage';
import { requestBackgroundSync } from '@/lib/services/background-sync';
import { offlineSync } from '@/lib/services/offline-sync';
import { fetchAllRows } from '@/lib/utils/fetch-all';

/** Table this repository owns. Also the entity name the sync engine writes back to. */
const ENTITY = 'products';

/**
 * Local-only marker recording that a row has not reached the server yet. Stored on the
 * cached copy so the UI can badge it, and stripped from anything sent to Supabase.
 */
export const PENDING_FLAG = '__pendingSync';

export type PendingKind = 'create' | 'update' | 'delete';

export interface ProductRow {
  id: string;
  seller_id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  price?: number | null;
  stock_available?: number | null;
  unit?: string | null;
  min_order_quantity?: number | null;
  status?: string | null;
  is_active?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
  [key: string]: any;
}

export type CachedProduct = ProductRow & { [PENDING_FLAG]?: PendingKind };

/** Fields a caller must supply to create a product; the rest are filled in here. */
export interface NewProductInput {
  seller_id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  price?: number | null;
  stock_available?: number | null;
  unit?: string | null;
  min_order_quantity?: number | null;
  status?: string | null;
  is_active?: boolean | null;
  [key: string]: any;
}

/**
 * The generated `Database` types in `types/database.ts` do not describe the deployed
 * `products` table, so the typed client resolves its row type to `never` and rejects
 * every payload. Until those types are regenerated from the live schema, this table is
 * addressed through an untyped handle rather than scattering casts at each call site.
 */
function productsTable(): any {
  return (createClient() as any).from('products');
}

export interface WriteResult {
  /** The row as the UI should now display it. */
  product: CachedProduct;
  /** True when the write was queued locally instead of reaching the server. */
  queued: boolean;
}

/**
 * A rejection from Postgres, preserving the fields callers branch on.
 *
 * Supabase returns errors as plain objects rather than throwing, so flattening them to
 * `new Error(message)` would lose the code and cost callers their specific messages for
 * unique-violation and not-null-violation.
 */
export class DatabaseError extends Error {
  code?: string;
  details?: string;
  hint?: string;

  constructor(error: any) {
    super(error?.message || 'Database request failed');
    this.name = 'DatabaseError';
    this.code = error?.code;
    this.details = error?.details;
    this.hint = error?.hint;
  }
}

/** Remove local-only fields so only real columns are ever sent to Postgres. */
function toDbRow(product: CachedProduct): ProductRow {
  const clean: any = { ...product };
  delete clean[PENDING_FLAG];
  return clean as ProductRow;
}

/**
 * Distinguish "the request never made it out" from "the database rejected it".
 *
 * Only the former may be queued. A row Postgres refused (bad column, constraint
 * violation, RLS denial) would fail identically on every retry, so queueing it would
 * spin forever and hide the real error from the user.
 */
function isOfflineLikeFailure(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /failed to fetch|network|load failed|timeout|offline|err_internet|connection/i.test(
    message
  );
}

function nowIso(): string {
  return new Date().toISOString();
}

/** Client-side id so offline rows can be referenced before the server sees them. */
function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback for older browsers: RFC4122-shaped v4.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function assumeOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/* ------------------------------------------------------------------ *
 * Pending-queue helpers
 * ------------------------------------------------------------------ */

/** The queued action for this product id, if one is still waiting to sync. */
async function findQueuedAction(productId: string): Promise<PendingAction | null> {
  const queue = await offlineStorage.getSyncQueue();
  const match = queue.find(
    (item) =>
      (item.status === 'pending' || item.status === 'failed') &&
      item.action.entity === ENTITY &&
      item.action.data?.id === productId
  );
  return match ? match.action : null;
}

/** Drop a queued action from both the action store and the sync queue. */
async function removeQueuedAction(actionId: string): Promise<void> {
  await offlineStorage.delete(STORES.PENDING_ACTIONS, actionId);
  await offlineStorage.delete(STORES.SYNC_QUEUE, actionId);
}

/** Replace a queued action's payload in place, keeping its queue position. */
async function replaceQueuedAction(action: PendingAction): Promise<void> {
  await offlineStorage.put(STORES.PENDING_ACTIONS, action.id, action);
  const existing = await offlineStorage.get<any>(STORES.SYNC_QUEUE, action.id);
  await offlineStorage.put(STORES.SYNC_QUEUE, action.id, {
    id: action.id,
    action,
    status: 'pending',
    lastAttempt: existing?.data?.lastAttempt,
  });
}

async function enqueue(type: PendingKind, data: any): Promise<void> {
  await offlineStorage.addPendingAction({ type, entity: ENTITY, data });
  // Ask the browser to fire a Background Sync, so a backgrounded tab still drains without
  // waiting to be refocused. No-op where unsupported.
  void requestBackgroundSync();
}

/* ------------------------------------------------------------------ *
 * Reads
 * ------------------------------------------------------------------ */

/**
 * Fetch this seller's products from Supabase. Used as the online source for
 * `useOfflineProducts`, which also refreshes the IndexedDB copy with whatever comes back.
 */
export async function fetchProductsOnline(sellerId: string): Promise<ProductRow[]> {
  const supabase = createClient();
  // Paged: PostgREST caps one response at 1,000 rows.
  try {
    return await fetchAllRows<ProductRow>(() =>
      supabase
        .from('products')
        .select('*')
        .eq('seller_id', sellerId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
    );
  } catch (error) {
    throw new DatabaseError(error);
  }
}

/**
 * Locally cached products for a seller, newest first.
 *
 * Rows are filtered by seller here rather than through an IndexedDB index: the products
 * store is indexed on `data.company_id`, and adding a seller index would require a
 * database version bump plus an upgrade path for existing installs.
 */
export async function getCachedProducts(sellerId: string): Promise<CachedProduct[]> {
  const cached = await offlineStorage.getAll<CachedProduct>(STORES.PRODUCTS);
  return cached
    .map((entry) => entry.data)
    .filter((row) => row && row.seller_id === sellerId)
    .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
}

/** Number of product writes still waiting to reach the server. */
export async function getPendingProductCount(): Promise<number> {
  const queue = await offlineStorage.getSyncQueue();
  return queue.filter(
    (item) =>
      (item.status === 'pending' || item.status === 'failed') && item.action.entity === ENTITY
  ).length;
}

/**
 * Map of product id to the operation still queued for it.
 *
 * Callers merging server rows with local state need this: a row with a queued delete is
 * still returned by the server until the queue drains, and must be hidden rather than
 * resurrected.
 */
export async function getPendingProductOps(): Promise<Map<string, PendingKind>> {
  const queue = await offlineStorage.getSyncQueue();
  const ops = new Map<string, PendingKind>();
  for (const item of queue) {
    if (item.status !== 'pending' && item.status !== 'failed') continue;
    if (item.action.entity !== ENTITY) continue;

    // PendingAction.type also covers 'rpc' now, which carries a queued Postgres
    // command rather than a row diff and has no product id to map. This repository
    // only ever enqueues row diffs, so narrow rather than cast.
    const kind = item.action.type;
    if (kind !== 'create' && kind !== 'update' && kind !== 'delete') continue;

    const id = item.action.data?.id;
    if (id) ops.set(id, kind);
  }
  return ops;
}

/** Drop cached rows for this seller that the server no longer has and nothing is queued for. */
export async function pruneCachedProducts(
  sellerId: string,
  serverIds: Set<string>,
  pendingIds: Set<string>
): Promise<void> {
  const cached = await getCachedProducts(sellerId);
  await Promise.all(
    cached
      .filter((row) => !serverIds.has(row.id) && !pendingIds.has(row.id))
      .map((row) => offlineStorage.delete(STORES.PRODUCTS, row.id))
  );
}

/** Replace the cached copies of this seller's products with what the server returned. */
export async function cacheProducts(rows: ProductRow[]): Promise<void> {
  if (rows.length === 0) return;
  await offlineStorage.putBulk(
    STORES.PRODUCTS,
    rows.map((row) => ({ id: row.id, data: row }))
  );
}

/* ------------------------------------------------------------------ *
 * Writes
 * ------------------------------------------------------------------ */

/**
 * Create a product.
 *
 * The id is generated client-side so the row is addressable offline — it can be edited
 * or deleted before it has ever reached Postgres, and re-running the queue cannot
 * produce a duplicate because the insert carries a fixed primary key.
 */
export async function createProduct(input: NewProductInput): Promise<WriteResult> {
  const timestamp = nowIso();
  const row: ProductRow = {
    ...input,
    id: newId(),
    created_at: timestamp,
    updated_at: timestamp,
  };

  if (!assumeOffline()) {
    try {
      const { error } = await productsTable().insert(row);
      if (error) throw new DatabaseError(error);

      await offlineStorage.put(STORES.PRODUCTS, row.id, row);
      return { product: row, queued: false };
    } catch (error) {
      // A rejection from Postgres is not something a retry can fix.
      if (!isOfflineLikeFailure(error)) throw error;
    }
  }

  const optimistic: CachedProduct = { ...row, [PENDING_FLAG]: 'create' };
  await offlineStorage.put(STORES.PRODUCTS, row.id, optimistic);
  await enqueue('create', row);
  return { product: optimistic, queued: true };
}

/**
 * Update a product.
 *
 * When the row itself is still queued as an unsynced create, the patch is folded into
 * that queued insert instead of being queued as a separate update — the server has no
 * such row yet, so an UPDATE would match zero rows and be lost.
 */
export async function updateProduct(
  id: string,
  patch: Partial<ProductRow>
): Promise<WriteResult> {
  const cachedEntry = await offlineStorage.get<CachedProduct>(STORES.PRODUCTS, id);
  const existing = cachedEntry?.data;
  const changes: Partial<ProductRow> = { ...patch, updated_at: nowIso() };

  if (!assumeOffline()) {
    try {
      const { error } = await productsTable().update(changes).eq('id', id);
      if (error) throw new DatabaseError(error);

      const merged: ProductRow = toDbRow({ ...(existing || { id }), ...changes } as CachedProduct);
      await offlineStorage.put(STORES.PRODUCTS, id, merged);
      return { product: merged, queued: false };
    } catch (error) {
      if (!isOfflineLikeFailure(error)) throw error;
    }
  }

  const queued = await findQueuedAction(id);

  if (queued && queued.type === 'create') {
    // Fold into the pending insert so a single create carries the final values.
    queued.data = { ...queued.data, ...changes };
    await replaceQueuedAction(queued);
    const optimistic: CachedProduct = { ...(existing || {}), ...queued.data, [PENDING_FLAG]: 'create' };
    await offlineStorage.put(STORES.PRODUCTS, id, optimistic);
    return { product: optimistic, queued: true };
  }

  if (queued && queued.type === 'update') {
    // Collapse consecutive edits into the one queued update.
    queued.data = { ...queued.data, ...changes, id };
    await replaceQueuedAction(queued);
    const optimistic: CachedProduct = { ...(existing || {}), ...queued.data, [PENDING_FLAG]: 'update' };
    await offlineStorage.put(STORES.PRODUCTS, id, optimistic);
    return { product: optimistic, queued: true };
  }

  const optimistic: CachedProduct = {
    ...(existing || ({ id } as ProductRow)),
    ...changes,
    [PENDING_FLAG]: 'update',
  };
  await offlineStorage.put(STORES.PRODUCTS, id, optimistic);
  await enqueue('update', { ...changes, id });
  return { product: optimistic, queued: true };
}

/**
 * Delete a product.
 *
 * If the row was created offline and never synced, its queued insert is dropped and the
 * local copy removed. Nothing about it ever reached the server, so queueing a DELETE
 * would target a row that does not exist and fail on every retry.
 */
export async function deleteProduct(id: string): Promise<{ queued: boolean }> {
  if (!assumeOffline()) {
    try {
      const { error } = await productsTable().delete().eq('id', id);
      if (error) throw new DatabaseError(error);

      await offlineStorage.delete(STORES.PRODUCTS, id);
      return { queued: false };
    } catch (error) {
      if (!isOfflineLikeFailure(error)) throw error;
    }
  }

  const queued = await findQueuedAction(id);

  if (queued && queued.type === 'create') {
    await removeQueuedAction(queued.id);
    await offlineStorage.delete(STORES.PRODUCTS, id);
    return { queued: false };
  }

  if (queued) {
    // A pending update is superseded by the delete.
    await removeQueuedAction(queued.id);
  }

  await offlineStorage.delete(STORES.PRODUCTS, id);
  await enqueue('delete', { id });
  return { queued: true };
}
