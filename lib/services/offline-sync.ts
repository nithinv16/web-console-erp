/**
 * Offline Sync Service
 * Handles synchronization of offline data with the server
 */

import { offlineStorage, STORES, PendingAction, SyncQueueItem, StoreName } from './offline-storage';
import { createClient } from '@/lib/supabase';

/* ------------------------------------------------------------------ *
 * Error classification
 * ------------------------------------------------------------------ */

/**
 * A failed replay, carrying what the classifier needs. Supabase returns errors as plain
 * objects; flattening them to `new Error(message)` lost the SQLSTATE, which is why every
 * deterministic rejection used to be retried on every reconnect forever.
 */
export class SyncActionError extends Error {
  code?: string;
  status?: number;
  details?: string;
  hint?: string;

  constructor(message: string, source?: any) {
    super(message);
    this.name = 'SyncActionError';
    this.code = source?.code ? String(source.code) : undefined;
    this.status = typeof source?.status === 'number' ? source.status : undefined;
    this.details = source?.details;
    this.hint = source?.hint;
  }
}

export type SyncErrorKind = 'transient' | 'permanent';

/** SQLSTATE classes that are a property of the request itself: retrying cannot help. */
const PERMANENT_SQLSTATE_CLASSES = new Set(['22', '23', '42', 'P0', '2B', '21', '44']);

/** SQLSTATE classes that describe the server's momentary state: retry later. */
const TRANSIENT_SQLSTATE_CLASSES = new Set(['08', '40', '53', '55', '57', '58', 'XX']);

const NETWORK_MESSAGE =
  /failed to fetch|network|load failed|timed? ?out|timeout|offline|err_internet|connection|socket|aborted|ECONN|ENOTFOUND|EAI_AGAIN|fetch failed/i;

/**
 * Decide whether a failed replay is worth retrying.
 *
 * transient: the request may succeed later — no response at all (fetch failed), HTTP 5xx,
 *   408/429, timeouts, connection/serialization/deadlock SQLSTATEs (08, 40, 53, 57 ...),
 *   expired JWT (PGRST301/28000: a refreshed session fixes it).
 * permanent: Postgres or PostgREST rejected the request deterministically — SQLSTATE class
 *   22 (data exception), 23 (integrity violation), 42 (syntax / undefined / privilege),
 *   P0 (RAISE EXCEPTION), or a PostgREST request error (PGRST1xx/2xx). Replaying would fail
 *   the same way forever.
 *
 * Anything unrecognised is treated as transient so a write is never dead-lettered by
 * mistake; the user can still discard it manually.
 */
export function classifySyncError(error: any): SyncErrorKind {
  if (!error) return 'transient';

  const code = String(error.code ?? error?.originalError?.code ?? '').trim().toUpperCase();
  const status = typeof error.status === 'number' ? error.status : undefined;

  if (code) {
    if (code.startsWith('PGRST')) {
      // PGRST3xx: JWT/auth problems that a token refresh resolves.
      if (/^PGRST3/.test(code)) return 'transient';
      return 'permanent';
    }

    if (/^[0-9A-Z]{5}$/.test(code)) {
      if (code === '28000' || code === '28P01') return 'transient';
      const cls = code.slice(0, 2);
      if (TRANSIENT_SQLSTATE_CLASSES.has(cls)) return 'transient';
      if (PERMANENT_SQLSTATE_CLASSES.has(cls)) return 'permanent';
    }
  }

  if (status !== undefined) {
    if (status === 0 || status >= 500 || status === 408 || status === 429) return 'transient';
  }

  const message = String(error.message ?? error ?? '');
  if (NETWORK_MESSAGE.test(message)) return 'transient';

  // A 4xx with no code is still a deterministic rejection by PostgREST.
  if (status !== undefined && status >= 400 && status < 500 && status !== 401) return 'permanent';

  return 'transient';
}

/* ------------------------------------------------------------------ *
 * Invoice reconciliation bookkeeping
 * ------------------------------------------------------------------ */

const INVOICE_COMMANDS = new Set(['erp_create_invoice', 'erp_create_pos_sale']);
const NUMBER_MISMATCH_KEY = 'invoice-number-mismatches';

/**
 * A bill printed with one number but recorded by the server under another. Happens when an
 * online request committed but its response was lost, the device then queued the same
 * request (same p_request_id) with a locally allocated number, and the replay returned the
 * original server-numbered invoice.
 */
export interface InvoiceNumberMismatch {
  localId: string;
  invoiceId: string;
  printedAs: string;
  recordedAs: string;
  at: number;
}

/** Human description of a queued action, for sync UI and toasts. */
export function describeQueuedAction(action: PendingAction): string {
  const fn = action?.data?.fn;
  const number = action?.data?.args?.p_invoice_number;
  if (action?.type === 'rpc' && INVOICE_COMMANDS.has(fn)) {
    return number ? `Invoice ${number}` : 'Invoice';
  }
  if (action?.type === 'rpc') return String(fn || 'Command');
  return `${action?.type ?? 'change'} ${action?.entity ?? ''}`.trim();
}

export interface DeadLetterEvent {
  item: SyncQueueItem;
  label: string;
  reason: string;
}

export type ConflictResolutionStrategy = 'server-wins' | 'client-wins' | 'manual' | 'merge';

export interface SyncOptions {
  conflictResolution?: ConflictResolutionStrategy;
  batchSize?: number;
  retryAttempts?: number;
  retryDelay?: number; // Initial delay in ms
  exponentialBackoff?: boolean; // Use exponential backoff for retries
}

export interface SyncResult {
  success: boolean;
  synced: number;
  failed: number;
  conflicts: number;
  /** Items moved to dead_letter during this sync. */
  deadLettered?: number;
  errors: Array<{ id: string; error: string }>;
}

export interface ConflictData {
  id: string;
  entity: string;
  localData: any;
  serverData: any;
  timestamp: number;
}

/** A 'syncing' item older than this was orphaned (tab closed mid-sync). */
const STALE_SYNCING_MS = 2 * 60 * 1000;

/** Strip the PL/pgSQL CONTEXT suffix so the message shown to the user stays readable. */
function cleanDbMessage(message: any): string {
  return String(message ?? '')
    .split('\nCONTEXT:')[0]
    .replace(/^ERROR:\s*/, '')
    .trim();
}

class OfflineSyncService {
  private isSyncing = false;
  private syncListeners: Array<(status: SyncStatus) => void> = [];
  private conflictListeners: Array<(conflict: ConflictData) => void> = [];
  private deadLetterListeners: Array<(event: DeadLetterEvent) => void> = [];
  private mismatchListeners: Array<(entry: InvoiceNumberMismatch) => void> = [];

  /**
   * Start synchronization
   */
  async sync(options: SyncOptions = {}): Promise<SyncResult> {
    if (this.isSyncing) {
      console.warn('[OfflineSync] Sync already in progress');
      return {
        success: false,
        synced: 0,
        failed: 0,
        conflicts: 0,
        errors: [{ id: 'sync', error: 'Sync already in progress' }],
      };
    }

    if (!navigator.onLine) {
      console.warn('[OfflineSync] Cannot sync while offline');
      return {
        success: false,
        synced: 0,
        failed: 0,
        conflicts: 0,
        errors: [{ id: 'network', error: 'No internet connection' }],
      };
    }

    this.isSyncing = true;
    this.notifySyncStatus({ status: 'syncing', progress: 0 });

    const result: SyncResult = {
      success: true,
      synced: 0,
      failed: 0,
      conflicts: 0,
      errors: [],
    };

    try {
      // Get pending actions
      const queue = await offlineStorage.getSyncQueue();
      // dead_letter items are never re-selected: they were rejected deterministically and
      // only a manual retry (retryDeadLetterItem) puts them back in play. A 'syncing' item
      // whose attempt is long past was orphaned by a closed tab, so it is picked up again —
      // safe because every replay is idempotent.
      const staleBefore = Date.now() - STALE_SYNCING_MS;
      const pendingItems = queue
        .filter(
          (item) =>
            item.status === 'pending' ||
            item.status === 'failed' ||
            (item.status === 'syncing' && (item.lastAttempt ?? 0) < staleBefore)
        )
        // Replay in the order the writes were made.
        .sort((a, b) => (a.action?.timestamp ?? 0) - (b.action?.timestamp ?? 0));

      if (pendingItems.length === 0) {
        console.log('[OfflineSync] No pending actions to sync');
        this.notifySyncStatus({ status: 'completed', progress: 100 });
        return result;
      }

      console.log(`[OfflineSync] Syncing ${pendingItems.length} pending actions`);

      const batchSize = options.batchSize || 10;
      const batches = this.createBatches(pendingItems, batchSize);

      for (let i = 0; i < batches.length; i++) {
        const batch = batches[i];
        const progress = Math.round(((i + 1) / batches.length) * 100);
        
        this.notifySyncStatus({ status: 'syncing', progress });

        const batchResults = await Promise.allSettled(
          batch.map((item) => this.syncAction(item, options))
        );

        batchResults.forEach((batchResult, index) => {
          const item = batch[index];
          
          if (batchResult.status === 'fulfilled') {
            if (batchResult.value.success) {
              result.synced++;
            } else if (batchResult.value.conflict) {
              result.conflicts++;
            } else if (batchResult.value.deadLetter) {
              result.failed++;
              result.deadLettered = (result.deadLettered ?? 0) + 1;
              result.errors.push({
                id: item.id,
                error: batchResult.value.error || 'Rejected by the server',
              });
            } else {
              result.failed++;
              result.errors.push({
                id: item.id,
                error: batchResult.value.error || 'Unknown error',
              });
            }
          } else {
            result.failed++;
            result.errors.push({
              id: item.id,
              error: batchResult.reason?.message || 'Unknown error',
            });
          }
        });
      }

      // Clean up completed actions
      await offlineStorage.removeCompletedActions();

      result.success = result.failed === 0;
      this.notifySyncStatus({ 
        status: result.success ? 'completed' : 'error', 
        progress: 100,
        synced: result.synced,
        failed: result.failed,
        conflicts: result.conflicts,
        deadLettered: result.deadLettered ?? 0,
      });

      console.log('[OfflineSync] Sync completed:', result);
    } catch (error) {
      console.error('[OfflineSync] Sync failed:', error);
      result.success = false;
      result.errors.push({
        id: 'sync',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      this.notifySyncStatus({ status: 'error', progress: 0 });
    } finally {
      this.isSyncing = false;
    }

    return result;
  }

  /**
   * Sync a single action.
   *
   * Transient failures (network, 5xx, timeouts) are retried here with exponential backoff
   * and, if still failing, left as 'failed' for the next sync. A permanent rejection is
   * moved to 'dead_letter' immediately: retrying a 23505 or a P0001 cannot succeed.
   */
  private async syncAction(
    item: SyncQueueItem,
    options: SyncOptions
  ): Promise<{ success: boolean; conflict?: boolean; deadLetter?: boolean; error?: string }> {
    const { action } = item;
    const maxRetries = options.retryAttempts ?? 3;
    const baseDelay = options.retryDelay || 1000;
    const useExponentialBackoff = options.exponentialBackoff !== false;

    try {
      // Update status to syncing
      await offlineStorage.updateSyncQueueStatus(item.id, 'syncing');

      // Check for conflicts.
      //
      // Deliberately skipped for 'rpc'. A command like erp_create_invoice is not a row
      // diff, so there is no server row to compare updated_at against — and it does not
      // need one: every ERP command carries p_request_id and dedupes through
      // erp_operation_log, so a replay returns the original result instead of
      // double-posting. Running the updated_at check here would compare against a row
      // that does not exist yet and stall the queue.
      if (action.type === 'update' || action.type === 'delete') {
        const conflict = await this.checkForConflict(action);
        if (conflict) {
          const resolution = await this.resolveConflict(
            conflict,
            options.conflictResolution || 'server-wins'
          );

          if (!resolution.resolved) {
            await offlineStorage.updateSyncQueueStatus(
              item.id,
              'failed',
              'Conflict not resolved'
            );
            return { success: false, conflict: true };
          }

          // Update action data with resolved data
          action.data = resolution.data;
        }
      }

      let lastError = '';

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const outcome = await this.executeAction(action);
          await this.afterSuccess(action, outcome);
          await offlineStorage.updateSyncQueueStatus(item.id, 'completed');
          return { success: true };
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error ?? 'Unknown error');

          if (classifySyncError(error) === 'permanent') {
            const code = (error as any)?.code;
            console.error(`[OfflineSync] ${describeQueuedAction(action)} rejected permanently:`, error);
            await offlineStorage.updateSyncQueueStatus(item.id, 'dead_letter', lastError, code);
            const updated: SyncQueueItem = {
              ...item,
              status: 'dead_letter',
              error: lastError,
              errorCode: code,
              lastAttempt: Date.now(),
            };
            this.notifyDeadLetter({
              item: updated,
              label: describeQueuedAction(action),
              reason: lastError,
            });
            return { success: false, deadLetter: true, error: lastError };
          }

          console.warn(
            `[OfflineSync] Attempt ${attempt + 1}/${maxRetries + 1} failed (transient):`,
            lastError
          );
        }

        // Dropped offline mid-sync: stop hammering, the next reconnect resumes.
        if (typeof navigator !== 'undefined' && navigator.onLine === false) break;

        if (attempt < maxRetries) {
          const delay = useExponentialBackoff
            ? baseDelay * Math.pow(2, attempt) // Exponential backoff: 1s, 2s, 4s, 8s...
            : baseDelay;

          await this.sleep(delay);

          action.retryCount = (action.retryCount ?? 0) + 1;
          await offlineStorage.put(STORES.PENDING_ACTIONS, action.id, action);
          await offlineStorage.updateSyncQueueStatus(
            item.id,
            'syncing',
            `Retry ${attempt + 1}/${maxRetries}: ${lastError}`
          );
        }
      }

      // Transient failure persisted: leave it for the next sync.
      await offlineStorage.updateSyncQueueStatus(
        item.id,
        'failed',
        `Will retry: ${lastError}`
      );
      return { success: false, error: lastError || 'Action execution failed' };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      await offlineStorage.updateSyncQueueStatus(item.id, 'failed', errorMessage);
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Post-replay bookkeeping. For a replayed invoice command, swap the optimistic local
   * copy (keyed by its local id) for the server's record, and remember when the number the
   * customer holds differs from the one the server recorded.
   */
  private async afterSuccess(action: PendingAction, outcome: any): Promise<void> {
    if (action.type !== 'rpc' || !INVOICE_COMMANDS.has(action.data?.fn)) return;

    const result = outcome && typeof outcome === 'object' ? outcome : null;
    const localId: string | undefined = action.data?.localId;
    if (!result?.invoice_id || !localId) return;

    try {
      const local = await offlineStorage.get<any>(STORES.INVOICES, localId);
      const localData = local?.data ?? null;
      const printedAs: string | undefined = localData?.invoice_number ?? action.data?.args?.p_invoice_number;
      const recordedAs: string | undefined = result.invoice_number;
      const mismatch = Boolean(printedAs && recordedAs && printedAs !== recordedAs);

      const cgst = Number(result.cgst_amount ?? localData?.cgst_amount ?? 0);
      const sgst = Number(result.sgst_amount ?? localData?.sgst_amount ?? 0);
      const igst = Number(result.igst_amount ?? localData?.igst_amount ?? 0);

      const reconciled = {
        ...(localData ?? {}),
        id: result.invoice_id,
        invoice_number: recordedAs ?? printedAs,
        printed_invoice_number: mismatch ? printedAs : undefined,
        customer_id: result.customer?.customer_id ?? localData?.customer_id ?? null,
        is_interstate: result.is_interstate ?? localData?.is_interstate,
        place_of_supply: result.place_of_supply ?? localData?.place_of_supply ?? null,
        supply_segment: result.supply_segment ?? localData?.supply_segment ?? null,
        taxable_amount: Number(result.taxable_amount ?? localData?.taxable_amount ?? 0),
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        tax_amount: cgst + sgst + igst,
        round_off: Number(result.round_off ?? localData?.round_off ?? 0),
        total_amount: Number(result.total_amount ?? localData?.total_amount ?? 0),
        status: result.status ?? localData?.status,
        __pendingSync: false,
      };

      if (localId !== result.invoice_id) {
        await offlineStorage.delete(STORES.INVOICES, localId);
      }
      await offlineStorage.put(STORES.INVOICES, result.invoice_id, reconciled);

      if (mismatch && result.idempotent_replay) {
        await this.recordNumberMismatch({
          localId,
          invoiceId: result.invoice_id,
          printedAs: printedAs as string,
          recordedAs: recordedAs as string,
          at: Date.now(),
        });
      }
    } catch (error) {
      // The server write succeeded; a local bookkeeping problem must not fail the sync.
      console.error('[OfflineSync] Could not reconcile the local invoice copy:', error);
    }
  }

  private async recordNumberMismatch(entry: InvoiceNumberMismatch): Promise<void> {
    const existing = await this.getInvoiceNumberMismatches();
    const next = [...existing.filter((m) => m.localId !== entry.localId), entry];
    await offlineStorage.put(STORES.METADATA, NUMBER_MISMATCH_KEY, next);
    this.mismatchListeners.forEach((listener) => listener(entry));
  }

  /** Bills whose printed number differs from the number the server recorded. */
  async getInvoiceNumberMismatches(): Promise<InvoiceNumberMismatch[]> {
    try {
      const entry = await offlineStorage.get<InvoiceNumberMismatch[]>(STORES.METADATA, NUMBER_MISMATCH_KEY);
      return Array.isArray(entry?.data) ? entry!.data : [];
    } catch {
      return [];
    }
  }

  /** Forget a mismatch once the user has acknowledged it. */
  async dismissInvoiceNumberMismatch(localId: string): Promise<void> {
    const existing = await this.getInvoiceNumberMismatches();
    await offlineStorage.put(
      STORES.METADATA,
      NUMBER_MISMATCH_KEY,
      existing.filter((m) => m.localId !== localId)
    );
  }

  /* ---------------- Dead letters ---------------- */

  /** Queue items the server rejected permanently. Never auto-retried. */
  async listDeadLetterItems(): Promise<SyncQueueItem[]> {
    const queue = await offlineStorage.getSyncQueue();
    return queue
      .filter((item) => item.status === 'dead_letter')
      .sort((a, b) => (a.action?.timestamp ?? 0) - (b.action?.timestamp ?? 0));
  }

  /**
   * Put a dead-letter item back in the queue (e.g. after fixing the product or customer it
   * referenced) and attempt a sync. The original p_request_id is kept, so it stays
   * idempotent.
   */
  async retryDeadLetterItem(id: string): Promise<SyncResult | null> {
    await offlineStorage.updateSyncQueueStatus(id, 'pending');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    if (this.isSyncing) return null;
    return this.sync();
  }

  /**
   * Drop a dead-letter item for good. For an invoice the local copy is kept (it was
   * printed) but flagged so it no longer shows as pending.
   */
  async discardDeadLetterItem(id: string): Promise<void> {
    const entry = await offlineStorage.get<SyncQueueItem>(STORES.SYNC_QUEUE, id);
    const localId = entry?.data?.action?.data?.localId;
    if (localId) {
      try {
        const local = await offlineStorage.get<any>(STORES.INVOICES, localId);
        if (local?.data) {
          await offlineStorage.put(STORES.INVOICES, localId, {
            ...local.data,
            __pendingSync: false,
            __syncDiscarded: true,
            sync_error: entry?.data?.error ?? null,
          });
        }
      } catch (error) {
        console.error('[OfflineSync] Could not flag the discarded local invoice:', error);
      }
    }
    await offlineStorage.removeQueuedAction(id);
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Execute an action against the server
   */
  /**
   * Execute an action against the server.
   *
   * Throws on failure — it used to catch and return false, which threw away the SQLSTATE
   * and made every deterministic rejection look like a network blip to be retried forever.
   * Resolves with the RPC payload for 'rpc' actions.
   */
  private async executeAction(action: PendingAction): Promise<any> {
    const { entity, type, data } = action;

    switch (type) {
      case 'rpc':
        return await this.callRpc(data);
      case 'create':
        return await this.createEntity(entity, data);
      case 'update':
        return await this.updateEntity(entity, data);
      case 'delete':
        return await this.deleteEntity(entity, data.id);
      default:
        // A malformed queue entry can never succeed.
        throw new SyncActionError(`Unknown action type: ${type}`, { code: '22023' });
    }
  }

  /**
   * Replay a queued Postgres function call.
   *
   * This is how a transactional ERP command survives being queued offline. The
   * single-table create/update/delete replays below cannot express an invoice — header,
   * lines, stock movement and payment have to land in one transaction or not at all.
   *
   * Safe to replay: every command takes `p_request_id` and records its result in
   * `erp_operation_log` under a unique (seller_id, operation, request_id), so a second
   * call returns the first result with `idempotent_replay: true` rather than creating a
   * duplicate. That is what makes an at-least-once queue acceptable here.
   */
  private async callRpc(data: any): Promise<any> {
    const fn = data?.fn;
    const args = data?.args ?? {};

    if (!fn) {
      throw new SyncActionError('Queued command has no function name', { code: '22023' });
    }

    const supabase = createClient();
    const response: any = await supabase.rpc(fn, args);
    const { data: result, error } = response ?? {};

    if (error) {
      // Thrown with its code and HTTP status so syncAction can tell a transient network
      // failure from a rejection the server will repeat forever.
      console.error(`[OfflineSync] rpc ${fn} failed:`, error);
      throw new SyncActionError(cleanDbMessage(error.message) || `${fn} failed`, {
        ...error,
        status: response?.status,
      });
    }

    return result ?? true;
  }

  /**
   * Create entity on server
   */
  private async createEntity(entity: string, data: any): Promise<boolean> {
    const supabase = createClient();
    const response: any = await supabase.from(entity).insert(data);
    const { error } = response ?? {};

    if (error) {
      console.error(`[OfflineSync] Failed to create ${entity}:`, error);
      throw new SyncActionError(cleanDbMessage(error.message) || `Could not create ${entity}`, {
        ...error,
        status: response?.status,
      });
    }

    return true;
  }

  /**
   * Update entity on server
   */
  private async updateEntity(entity: string, data: any): Promise<boolean> {
    const supabase = createClient();
    const response: any = await supabase
      .from(entity)
      .update(data)
      .eq('id', data.id);
    const { error } = response ?? {};

    if (error) {
      console.error(`[OfflineSync] Failed to update ${entity}:`, error);
      throw new SyncActionError(cleanDbMessage(error.message) || `Could not update ${entity}`, {
        ...error,
        status: response?.status,
      });
    }

    return true;
  }

  /**
   * Delete entity on server
   */
  private async deleteEntity(entity: string, id: string): Promise<boolean> {
    const supabase = createClient();
    const response: any = await supabase
      .from(entity)
      .delete()
      .eq('id', id);
    const { error } = response ?? {};

    if (error) {
      console.error(`[OfflineSync] Failed to delete ${entity}:`, error);
      throw new SyncActionError(cleanDbMessage(error.message) || `Could not delete ${entity}`, {
        ...error,
        status: response?.status,
      });
    }

    return true;
  }

  /**
   * Check for conflicts
   */
  private async checkForConflict(action: PendingAction): Promise<ConflictData | null> {
    try {
      const { entity, data } = action;
      const supabase = createClient();
      
      // Fetch current server data
      const { data: serverData, error } = await supabase
        .from(entity)
        .select('*')
        .eq('id', data.id)
        .single();

      if (error || !serverData) {
        return null;
      }

      // Check if server data has been modified since local change
      const serverTimestamp = new Date(serverData.updated_at || serverData.created_at).getTime();
      const localTimestamp = action.timestamp;

      if (serverTimestamp > localTimestamp) {
        return {
          id: data.id,
          entity,
          localData: data,
          serverData,
          timestamp: serverTimestamp,
        };
      }

      return null;
    } catch (error) {
      console.error('[OfflineSync] Conflict check failed:', error);
      return null;
    }
  }

  /**
   * Resolve conflict
   */
  private async resolveConflict(
    conflict: ConflictData,
    strategy: ConflictResolutionStrategy
  ): Promise<{ resolved: boolean; data?: any }> {
    switch (strategy) {
      case 'server-wins':
        // Server data takes precedence
        return { resolved: true, data: conflict.serverData };

      case 'client-wins':
        // Client data takes precedence
        return { resolved: true, data: conflict.localData };

      case 'merge':
        // Merge both datasets (simple merge, can be enhanced)
        const mergedData = { ...conflict.serverData, ...conflict.localData };
        return { resolved: true, data: mergedData };

      case 'manual':
        // Notify listeners for manual resolution
        this.notifyConflict(conflict);
        return { resolved: false };

      default:
        return { resolved: false };
    }
  }

  /**
   * Create batches from array
   */
  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * Sync specific entity data
   */
  async syncEntity(entity: string, companyId?: string): Promise<void> {
    try {
      await offlineStorage.updateSyncMetadata(entity, 'in_progress');

      const supabase = createClient();
      let query = supabase.from(entity).select('*');
      
      if (companyId) {
        query = query.eq('company_id', companyId);
      }

      const { data, error } = await query;

      if (error) {
        throw error;
      }

      if (data) {
        // Map entity to store
        const storeName = this.getStoreName(entity);
        if (storeName) {
          const items = data.map((item: any) => ({ id: item.id, data: item }));
          await offlineStorage.putBulk(storeName, items, 24 * 60 * 60 * 1000); // 24 hour TTL
        }
      }

      await offlineStorage.updateSyncMetadata(entity, 'success');
      console.log(`[OfflineSync] Synced ${entity} data`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      await offlineStorage.updateSyncMetadata(entity, 'failed', errorMessage);
      console.error(`[OfflineSync] Failed to sync ${entity}:`, error);
    }
  }

  /**
   * Get store name for entity
   */
  private getStoreName(entity: string): StoreName | null {
    const mapping: Record<string, StoreName> = {
      erp_products: STORES.PRODUCTS,
      products: STORES.PRODUCTS,
      customers: STORES.CUSTOMERS,
      suppliers: STORES.SUPPLIERS,
      sales_orders: STORES.ORDERS,
      orders: STORES.ORDERS,
      current_inventory: STORES.INVENTORY,
      inventory: STORES.INVENTORY,
    };

    return mapping[entity] || null;
  }

  /**
   * Check if syncing
   */
  isSyncInProgress(): boolean {
    return this.isSyncing;
  }

  /**
   * Subscribe to sync status changes
   */
  onSyncStatusChange(callback: (status: SyncStatus) => void): () => void {
    this.syncListeners.push(callback);
    
    // Return unsubscribe function
    return () => {
      this.syncListeners = this.syncListeners.filter((listener) => listener !== callback);
    };
  }

  /**
   * Subscribe to conflict notifications
   */
  onConflict(callback: (conflict: ConflictData) => void): () => void {
    this.conflictListeners.push(callback);
    
    // Return unsubscribe function
    return () => {
      this.conflictListeners = this.conflictListeners.filter((listener) => listener !== callback);
    };
  }

  /** Subscribe to permanent rejections (an item moved to dead_letter). */
  onDeadLetter(callback: (event: DeadLetterEvent) => void): () => void {
    this.deadLetterListeners.push(callback);
    return () => {
      this.deadLetterListeners = this.deadLetterListeners.filter((l) => l !== callback);
    };
  }

  /** Subscribe to "printed as X, recorded as Y" invoice reconciliations. */
  onInvoiceNumberMismatch(callback: (entry: InvoiceNumberMismatch) => void): () => void {
    this.mismatchListeners.push(callback);
    return () => {
      this.mismatchListeners = this.mismatchListeners.filter((l) => l !== callback);
    };
  }

  private notifyDeadLetter(event: DeadLetterEvent): void {
    this.deadLetterListeners.forEach((listener) => {
      try {
        listener(event);
      } catch (error) {
        console.error('[OfflineSync] dead-letter listener failed:', error);
      }
    });
  }

  /**
   * Notify sync status listeners
   */
  private notifySyncStatus(status: SyncStatus): void {
    this.syncListeners.forEach((listener) => listener(status));
  }

  /**
   * Notify conflict listeners
   */
  private notifyConflict(conflict: ConflictData): void {
    this.conflictListeners.forEach((listener) => listener(conflict));
  }

  /**
   * Get sync statistics
   */
  async getSyncStats(): Promise<SyncStats> {
    const queue = await offlineStorage.getSyncQueue();
    
    return {
      pending: queue.filter((item) => item.status === 'pending').length,
      syncing: queue.filter((item) => item.status === 'syncing').length,
      failed: queue.filter((item) => item.status === 'failed').length,
      completed: queue.filter((item) => item.status === 'completed').length,
      deadLetter: queue.filter((item) => item.status === 'dead_letter').length,
      total: queue.length,
    };
  }
}

export interface SyncStatus {
  status: 'syncing' | 'completed' | 'error' | 'idle';
  progress: number;
  synced?: number;
  failed?: number;
  conflicts?: number;
  /** Items moved to dead_letter during this sync. */
  deadLettered?: number;
}

export interface SyncStats {
  pending: number;
  syncing: number;
  failed: number;
  completed: number;
  /** Permanently rejected items awaiting a manual retry or discard. */
  deadLetter: number;
  total: number;
}

// Export singleton instance
export const offlineSync = new OfflineSyncService();

/** Permanently rejected queue items. */
export const listDeadLetterItems = () => offlineSync.listDeadLetterItems();
/** Re-queue a dead-letter item and attempt a sync. */
export const retryDeadLetterItem = (id: string) => offlineSync.retryDeadLetterItem(id);
/** Drop a dead-letter item for good. */
export const discardDeadLetterItem = (id: string) => offlineSync.discardDeadLetterItem(id);
