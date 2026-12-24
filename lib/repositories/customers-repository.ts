/**
 * Customers repository — offline-capable read/write layer.
 *
 * Writes go through `erp_upsert_customer`
 * (supabase/migrations/20260916000004_customer_phone_identity.sql), which is idempotent
 * on a client-generated id and resolves an existing customer by
 * (seller_id, phone_number) before inserting. That resolution is what lets two devices
 * add the same walk-in offline without producing duplicates — and it is why the
 * canonical id can differ from the one this device generated.
 *
 * Mirrors lib/repositories/products-repository.ts: optimistic local write, enqueue only
 * when the request never left the device, and let
 * components/common/GlobalSyncStatus.tsx drain the queue on reconnect.
 *
 * Column names here are the DEPLOYED ones: business_name (not name) and phone_number
 * (not phone). Several existing paths — app/api/erp/invoices/route.ts:321 and
 * lib/services/invoice.ts:200 among them — select name/phone/gst_number and fail
 * because of it.
 */

import { createClient } from '@/lib/supabase';
import { offlineStorage, STORES } from '@/lib/services/offline-storage';
import { requestBackgroundSync } from '@/lib/services/background-sync';
import { stateCodeFromGstin } from '@/lib/services/invoice-totals';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const ENTITY = 'customers';
const RPC = 'erp_upsert_customer';

/** Marks a locally cached customer that has not reached the server yet. */
export const PENDING_FLAG = '__pendingSync';

export interface CustomerRow {
  id: string;
  seller_id: string;
  business_name: string;
  phone_number: string;
  owner_name?: string | null;
  email?: string | null;
  gst_number?: string | null;
  state_code?: string | null;
  address?: Record<string, any> | null;
  customer_type?: string | null;
  status?: string | null;
  credit_limit?: number | null;
  payment_terms?: string | null;
  discount_percentage?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  [key: string]: any;
}

export type CachedCustomer = CustomerRow & { [PENDING_FLAG]?: boolean };

export interface UpsertCustomerInput {
  seller_id: string;
  business_name: string;
  /** Required. It is the identity key, and a customer without one cannot be found again. */
  phone_number: string;
  /** Omit to create. Supply to edit an existing customer. */
  id?: string;
  owner_name?: string | null;
  email?: string | null;
  gst_number?: string | null;
  state_code?: string | null;
  address?: Record<string, any> | null;
}

export interface UpsertCustomerResult {
  customer: CachedCustomer;
  /** True when the write was queued locally instead of reaching the server. */
  queued: boolean;
  /**
   * True when the server matched an existing customer by phone, so `customer.id` is not
   * the id this device generated. Always false on the offline path — resolution happens
   * server-side and is only known once the queue drains.
   */
  resolvedByPhone: boolean;
}

export class CustomerCommandError extends Error {
  code?: string;
  details?: string;
  hint?: string;

  constructor(error: any) {
    super(error?.message || 'Customer command failed');
    this.name = 'CustomerCommandError';
    this.code = error?.code;
    this.details = error?.details;
    this.hint = error?.hint;
  }
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function assumeOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Distinguish "the request never made it out" from "the database rejected it".
 * Only the former may be queued: a command Postgres refused fails identically on every
 * retry, so queueing it would spin forever and hide the real error.
 */
function isOfflineLikeFailure(error: unknown): boolean {
  if (assumeOffline()) return true;
  if (error instanceof CustomerCommandError && error.code) return false;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /failed to fetch|network|load failed|timeout|offline|err_internet|connection/i.test(
    message
  );
}

/* ------------------------------------------------------------------ *
 * Reads
 * ------------------------------------------------------------------ */

export async function fetchCustomersOnline(sellerId: string): Promise<CustomerRow[]> {
  const supabase = createClient();
  // Paged: PostgREST caps one response at 1,000 rows.
  try {
    return await fetchAllRows<CustomerRow>(() =>
      supabase
        .from('customers')
        .select('*')
        .eq('seller_id', sellerId)
        .order('business_name', { ascending: true })
        .order('id', { ascending: true })
    );
  } catch (error) {
    throw new CustomerCommandError(error);
  }
}

/**
 * Locally cached customers for a seller.
 *
 * Filtered in JS rather than through an index: the customers store is indexed on
 * `data.company_id`, a column the deployed table does not have. Same situation
 * products-repository.ts documents at line 213.
 */
export async function getCachedCustomers(sellerId: string): Promise<CachedCustomer[]> {
  const cached = await offlineStorage.getAll<CachedCustomer>(STORES.CUSTOMERS);
  return cached
    .map((entry) => entry.data)
    .filter((row) => row && row.seller_id === sellerId)
    .sort((a, b) => String(a.business_name ?? '').localeCompare(String(b.business_name ?? '')));
}

export async function cacheCustomers(rows: CustomerRow[]): Promise<void> {
  if (rows.length === 0) return;
  await offlineStorage.putBulk(
    STORES.CUSTOMERS,
    rows.map((row) => ({ id: row.id, data: row }))
  );
}

/**
 * Drop cached customers the server no longer has and nothing is queued for.
 *
 * This is also what reconciles a phone-resolved id. When the server matched a queued
 * customer to an existing row, the id this device generated never existed server-side;
 * once the queue has drained, that local row is absent from `serverIds` and is removed
 * here. Without this the POS would keep offering a customer that cannot be billed.
 */
export async function pruneCachedCustomers(
  sellerId: string,
  serverIds: Set<string>,
  pendingIds: Set<string>
): Promise<void> {
  const cached = await getCachedCustomers(sellerId);
  await Promise.all(
    cached
      .filter((row) => !serverIds.has(row.id) && !pendingIds.has(row.id))
      .map((row) => offlineStorage.delete(STORES.CUSTOMERS, row.id))
  );
}

/** Local search over the cached list, so the counter can find a customer offline. */
export function searchCachedCustomers(
  customers: CachedCustomer[],
  query: string
): CachedCustomer[] {
  const term = query.trim().toLowerCase();
  if (!term) return customers;

  return customers.filter((row) => {
    return (
      String(row.business_name ?? '').toLowerCase().includes(term) ||
      String(row.phone_number ?? '').includes(term) ||
      String(row.owner_name ?? '').toLowerCase().includes(term) ||
      String(row.gst_number ?? '').toLowerCase().includes(term)
    );
  });
}

/** Ids of customers still waiting to reach the server. */
export async function getPendingCustomerIds(): Promise<Set<string>> {
  const queue = await offlineStorage.getSyncQueue();
  const ids = new Set<string>();

  for (const item of queue) {
    if (item.status !== 'pending' && item.status !== 'failed') continue;
    if (item.action.entity !== ENTITY) continue;
    const id = item.action.data?.args?.p_customer_id;
    if (id) ids.add(id);
  }

  return ids;
}

export async function getPendingCustomerCount(): Promise<number> {
  return (await getPendingCustomerIds()).size;
}

/* ------------------------------------------------------------------ *
 * Writes
 * ------------------------------------------------------------------ */

function buildArgs(input: UpsertCustomerInput, customerId: string): Record<string, any> {
  const gstin = input.gst_number?.trim() || null;

  return {
    p_seller_id: input.seller_id,
    p_customer_id: customerId,
    p_business_name: input.business_name.trim(),
    p_phone_number: input.phone_number.trim(),
    p_owner_name: input.owner_name?.trim() || null,
    p_email: input.email?.trim() || null,
    p_gst_number: gstin,
    // Derived here as well as server-side so the optimistic local copy carries it and
    // the offline invoice can resolve place of supply without a round trip.
    p_state_code: input.state_code?.trim() || stateCodeFromGstin(gstin),
    p_address: input.address ?? null,
    p_customer_type: null,
  };
}

/**
 * Create or update a customer.
 *
 * Online: one RPC; the returned id is canonical and may differ from the one generated
 * here if the server matched an existing customer by phone.
 *
 * Offline: cached optimistically under the locally generated id and the same call is
 * queued. The device keeps using its own id until the queue drains — which is safe,
 * because a POS sale queued in the same session passes the customer details inline via
 * `erp_create_pos_sale`, so the invoice and the customer resolve together in one
 * transaction rather than depending on sync order.
 */
export async function upsertCustomer(
  input: UpsertCustomerInput
): Promise<UpsertCustomerResult> {
  const name = input.business_name?.trim();
  const phone = input.phone_number?.trim();

  if (!name) throw new Error('Customer name is required');
  if (!phone) {
    throw new Error(
      'Phone number is required to save a customer. Bill an anonymous walk-in instead.'
    );
  }

  const customerId = input.id ?? newId();
  const args = buildArgs({ ...input, business_name: name, phone_number: phone }, customerId);

  if (!assumeOffline()) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(RPC, args);
      if (error) throw new CustomerCommandError(error);

      const result = (data || {}) as any;
      const canonicalId = result.customer_id ?? customerId;

      const row: CustomerRow = {
        id: canonicalId,
        seller_id: input.seller_id,
        business_name: result.business_name ?? name,
        phone_number: result.phone_number ?? phone,
        owner_name: input.owner_name ?? null,
        email: input.email ?? null,
        gst_number: result.gst_number ?? null,
        state_code: result.state_code ?? null,
        address: input.address ?? null,
      };

      await offlineStorage.put(STORES.CUSTOMERS, canonicalId, row);

      // The server matched an existing customer, so the id generated here was never
      // used. Drop the stale local copy if one was cached by an earlier attempt.
      if (canonicalId !== customerId) {
        await offlineStorage.delete(STORES.CUSTOMERS, customerId);
      }

      return {
        customer: row,
        queued: false,
        resolvedByPhone: Boolean(result.resolved_by_phone),
      };
    } catch (error) {
      if (!isOfflineLikeFailure(error)) throw error;
    }
  }

  /* ---- Offline path ---- */

  const existing = await offlineStorage.get<CachedCustomer>(STORES.CUSTOMERS, customerId);

  const optimistic: CachedCustomer = {
    ...(existing?.data ?? {}),
    id: customerId,
    seller_id: input.seller_id,
    business_name: name,
    phone_number: phone,
    owner_name: input.owner_name ?? existing?.data?.owner_name ?? null,
    email: input.email ?? existing?.data?.email ?? null,
    gst_number: args.p_gst_number,
    state_code: args.p_state_code,
    address: input.address ?? existing?.data?.address ?? null,
    status: 'active',
    [PENDING_FLAG]: true,
  };

  await offlineStorage.put(STORES.CUSTOMERS, customerId, optimistic);

  await offlineStorage.addPendingAction({
    type: 'rpc',
    entity: ENTITY,
    data: { fn: RPC, args },
  });

  // Wake a backgrounded tab to drain via Background Sync where supported.
  void requestBackgroundSync();

  return { customer: optimistic, queued: true, resolvedByPhone: false };
}
