/**
 * Offline Storage Service
 * Handles IndexedDB operations for offline data caching
 */

const DB_NAME = 'dukaaon-erp-offline';

/**
 * v2 adds the `invoices` store and repairs `metadata`.
 *
 * `metadata` was created with `keyPath: 'entity'` while `put()` writes
 * `{ id, data, timestamp, ... }`, so the key was always undefined and EVERY write to
 * it was rejected — which is why `lib/services/offline-profile.ts` fell back to
 * localStorage for the cached auth profile. v2 recreates it keyed on `id`.
 *
 * `onupgradeneeded` guards each store with `objectStoreNames.contains`, so existing
 * installs upgrade in place without losing cached products.
 */
const DB_VERSION = 2;

// Store names
export const STORES = {
  PRODUCTS: 'products',
  CUSTOMERS: 'customers',
  SUPPLIERS: 'suppliers',
  ORDERS: 'orders',
  INVENTORY: 'inventory',
  INVOICES: 'invoices',
  PENDING_ACTIONS: 'pending_actions',
  SYNC_QUEUE: 'sync_queue',
  METADATA: 'metadata',
} as const;

export type StoreName = typeof STORES[keyof typeof STORES];

/**
 * A write waiting to reach the server.
 *
 * `create | update | delete` replay as a single-table insert/update/delete, which
 * cannot express a transaction. `rpc` replays a Postgres function call instead, and is
 * the only form that can carry a multi-table ERP command such as `erp_create_invoice`
 * (header + lines + stock movement + payment in one transaction).
 *
 * For `rpc`, `data` is `{ fn, args }` and `entity` is only a label for grouping and
 * badge counts. Idempotency is the function's own responsibility: every ERP command
 * takes a `p_request_id` and dedupes through `erp_operation_log`, so replaying a
 * queued call cannot double-post.
 */
export interface PendingAction {
  id: string;
  type: 'create' | 'update' | 'delete' | 'rpc';
  entity: string;
  data: any;
  timestamp: number;
  retryCount: number;
  error?: string;
}

/** Payload shape of a queued `rpc` action. */
export interface RpcActionData {
  fn: string;
  args: Record<string, any>;
}

/**
 * Queue item lifecycle.
 *
 * - `pending` / `failed`: picked up by the next sync. `failed` means a TRANSIENT failure
 *   (network, 5xx, timeout) that will be retried.
 * - `dead_letter`: the server deterministically rejected the action (a Postgres/PostgREST
 *   error with a SQLSTATE such as 23505 or P0001). Replaying it would fail identically
 *   forever, so it is parked, never auto-retried, and surfaced to the user, who can
 *   retry or discard it manually (see lib/services/offline-sync.ts).
 */
export type SyncQueueStatus = 'pending' | 'syncing' | 'failed' | 'completed' | 'dead_letter';

export interface SyncQueueItem {
  id: string;
  action: PendingAction;
  status: SyncQueueStatus;
  lastAttempt?: number;
  error?: string;
  /** SQLSTATE / PostgREST code of the rejection, for dead-letter items. */
  errorCode?: string;
}

export interface CachedData<T = any> {
  id: string;
  data: T;
  timestamp: number;
  expiresAt?: number;
  version: number;
}

export interface SyncMetadata {
  lastSync: number;
  entity: string;
  status: 'success' | 'failed' | 'in_progress';
  error?: string;
}

class OfflineStorageService {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  /**
   * Initialize IndexedDB
   */
  async initialize(): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        reject(new Error('IndexedDB not supported'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        console.error('[OfflineStorage] Failed to open database:', request.error);
        reject(request.error);
      };

      request.onsuccess = () => {
        this.db = request.result;
        console.log('[OfflineStorage] Database opened successfully');
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        console.log('[OfflineStorage] Upgrading database schema');

        // Create object stores
        if (!db.objectStoreNames.contains(STORES.PRODUCTS)) {
          const productsStore = db.createObjectStore(STORES.PRODUCTS, { keyPath: 'id' });
          productsStore.createIndex('timestamp', 'timestamp', { unique: false });
          productsStore.createIndex('company_id', 'data.company_id', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.CUSTOMERS)) {
          const customersStore = db.createObjectStore(STORES.CUSTOMERS, { keyPath: 'id' });
          customersStore.createIndex('timestamp', 'timestamp', { unique: false });
          customersStore.createIndex('company_id', 'data.company_id', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.SUPPLIERS)) {
          const suppliersStore = db.createObjectStore(STORES.SUPPLIERS, { keyPath: 'id' });
          suppliersStore.createIndex('timestamp', 'timestamp', { unique: false });
          suppliersStore.createIndex('company_id', 'data.company_id', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.ORDERS)) {
          const ordersStore = db.createObjectStore(STORES.ORDERS, { keyPath: 'id' });
          ordersStore.createIndex('timestamp', 'timestamp', { unique: false });
          ordersStore.createIndex('company_id', 'data.company_id', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.INVENTORY)) {
          const inventoryStore = db.createObjectStore(STORES.INVENTORY, { keyPath: 'id' });
          inventoryStore.createIndex('timestamp', 'timestamp', { unique: false });
          inventoryStore.createIndex('warehouse_id', 'data.warehouse_id', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.PENDING_ACTIONS)) {
          const actionsStore = db.createObjectStore(STORES.PENDING_ACTIONS, { keyPath: 'id' });
          actionsStore.createIndex('timestamp', 'timestamp', { unique: false });
          actionsStore.createIndex('entity', 'entity', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
          const syncStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id' });
          syncStore.createIndex('status', 'status', { unique: false });
          syncStore.createIndex('timestamp', 'action.timestamp', { unique: false });
        }

        // Invoices raised on this device. Needed so an invoice created offline can be
        // listed and reprinted before it has ever reached the server.
        //
        // Indexed on `data.seller_id`, unlike the older stores above which index
        // `data.company_id` — a column the deployed schema does not have on these
        // tables. See the comment in lib/repositories/products-repository.ts:213.
        if (!db.objectStoreNames.contains(STORES.INVOICES)) {
          const invoicesStore = db.createObjectStore(STORES.INVOICES, { keyPath: 'id' });
          invoicesStore.createIndex('timestamp', 'timestamp', { unique: false });
          invoicesStore.createIndex('seller_id', 'data.seller_id', { unique: false });
        }

        // METADATA repair. It was created with keyPath 'entity', but put() writes
        // { id, data, timestamp, ... } — so the key resolved to undefined and every
        // write was rejected. Its 'lastSync' index pointed at a top-level field that
        // does not exist either. Recreate it keyed on 'id'.
        //
        // Dropping it loses only sync bookkeeping (last-synced timestamps), which is
        // recomputed on the next sync. No business data lives here — nothing could
        // ever be written to it.
        if (db.objectStoreNames.contains(STORES.METADATA)) {
          const upgradeTx = (event.target as IDBOpenDBRequest).transaction;
          const existing = upgradeTx?.objectStore(STORES.METADATA);
          if (existing && existing.keyPath !== 'id') {
            db.deleteObjectStore(STORES.METADATA);
          }
        }

        if (!db.objectStoreNames.contains(STORES.METADATA)) {
          const metadataStore = db.createObjectStore(STORES.METADATA, { keyPath: 'id' });
          metadataStore.createIndex('lastSync', 'data.lastSync', { unique: false });
        }
      };
    });

    return this.initPromise;
  }

  /**
   * Ensure database is initialized
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.db) {
      await this.initialize();
    }
  }

  /**
   * Get data from store
   */
  async get<T = any>(storeName: StoreName, id: string): Promise<CachedData<T> | null> {
    await this.ensureInitialized();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(id);

      request.onsuccess = () => {
        const result = request.result as CachedData<T> | undefined;
        
        // Check if data has expired
        if (result && result.expiresAt && result.expiresAt < Date.now()) {
          this.delete(storeName, id); // Clean up expired data
          resolve(null);
        } else {
          resolve(result || null);
        }
      };

      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all data from store
   */
  async getAll<T = any>(storeName: StoreName): Promise<CachedData<T>[]> {
    await this.ensureInitialized();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();

      request.onsuccess = () => {
        const results = request.result as CachedData<T>[];
        
        // Filter out expired data
        const validResults = results.filter((item) => {
          if (item.expiresAt && item.expiresAt < Date.now()) {
            this.delete(storeName, item.id); // Clean up expired data
            return false;
          }
          return true;
        });
        
        resolve(validResults);
      };

      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get data by index
   */
  async getByIndex<T = any>(
    storeName: StoreName,
    indexName: string,
    value: any
  ): Promise<CachedData<T>[]> {
    await this.ensureInitialized();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], 'readonly');
      const store = transaction.objectStore(storeName);
      const index = store.index(indexName);
      const request = index.getAll(value);

      request.onsuccess = () => {
        const results = request.result as CachedData<T>[];
        
        // Filter out expired data
        const validResults = results.filter((item) => {
          if (item.expiresAt && item.expiresAt < Date.now()) {
            this.delete(storeName, item.id);
            return false;
          }
          return true;
        });
        
        resolve(validResults);
      };

      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Put data into store
   */
  async put<T = any>(
    storeName: StoreName,
    id: string,
    data: T,
    ttl?: number
  ): Promise<void> {
    await this.ensureInitialized();
    
    const cachedData: CachedData<T> = {
      id,
      data,
      timestamp: Date.now(),
      expiresAt: ttl ? Date.now() + ttl : undefined,
      version: 1,
    };

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(cachedData);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Put multiple items into store
   */
  async putBulk<T = any>(
    storeName: StoreName,
    items: Array<{ id: string; data: T }>,
    ttl?: number
  ): Promise<void> {
    await this.ensureInitialized();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);

      let completed = 0;
      let hasError = false;

      items.forEach((item) => {
        const cachedData: CachedData<T> = {
          id: item.id,
          data: item.data,
          timestamp: Date.now(),
          expiresAt: ttl ? Date.now() + ttl : undefined,
          version: 1,
        };

        const request = store.put(cachedData);

        request.onsuccess = () => {
          completed++;
          if (completed === items.length && !hasError) {
            resolve();
          }
        };

        request.onerror = () => {
          hasError = true;
          reject(request.error);
        };
      });

      if (items.length === 0) {
        resolve();
      }
    });
  }

  /**
   * Delete data from store
   */
  async delete(storeName: StoreName, id: string): Promise<void> {
    await this.ensureInitialized();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all data from store
   */
  async clear(storeName: StoreName): Promise<void> {
    await this.ensureInitialized();
    
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([storeName], 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all stores
   */
  async clearAll(): Promise<void> {
    await this.ensureInitialized();
    
    const storeNames = Object.values(STORES);
    await Promise.all(storeNames.map((storeName) => this.clear(storeName)));
  }

  /**
   * Get database size
   */
  async getSize(): Promise<number> {
    if (!('storage' in navigator && 'estimate' in navigator.storage)) {
      return 0;
    }

    const estimate = await navigator.storage.estimate();
    return estimate.usage || 0;
  }

  /**
   * Add action to pending queue
   */
  async addPendingAction(action: Omit<PendingAction, 'id' | 'timestamp' | 'retryCount'>): Promise<string> {
    const id = `action_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const pendingAction: PendingAction = {
      ...action,
      id,
      timestamp: Date.now(),
      retryCount: 0,
    };

    await this.put(STORES.PENDING_ACTIONS, id, pendingAction);

    // Also add to sync queue
    const queueItem: SyncQueueItem = {
      id,
      action: pendingAction,
      status: 'pending',
    };
    await this.put(STORES.SYNC_QUEUE, id, queueItem);

    return id;
  }

  /**
   * Get pending actions
   */
  async getPendingActions(): Promise<PendingAction[]> {
    const items = await this.getAll<PendingAction>(STORES.PENDING_ACTIONS);
    return items.map((item) => item.data);
  }

  /**
   * Get sync queue
   */
  async getSyncQueue(): Promise<SyncQueueItem[]> {
    const items = await this.getAll<SyncQueueItem>(STORES.SYNC_QUEUE);
    return items.map((item) => item.data);
  }

  /**
   * Update sync queue item status
   */
  async updateSyncQueueStatus(
    id: string,
    status: SyncQueueItem['status'],
    error?: string,
    errorCode?: string
  ): Promise<void> {
    const item = await this.get<SyncQueueItem>(STORES.SYNC_QUEUE, id);
    if (item) {
      const updatedItem: SyncQueueItem = {
        ...item.data,
        status,
        lastAttempt: Date.now(),
        error,
        errorCode,
      };
      await this.put(STORES.SYNC_QUEUE, id, updatedItem);
    }
  }

  /** Remove one queued action entirely (both the action and its queue entry). */
  async removeQueuedAction(id: string): Promise<void> {
    await this.delete(STORES.PENDING_ACTIONS, id);
    await this.delete(STORES.SYNC_QUEUE, id);
  }

  /**
   * Number of queued writes that have not reached the server and would be lost if local
   * data were cleared now (pending, transiently failed, in flight, or dead-lettered).
   */
  async countUnsyncedActions(): Promise<number> {
    try {
      const queue = await this.getSyncQueue();
      return queue.filter((item) => item.status !== 'completed').length;
    } catch {
      return 0;
    }
  }

  /**
   * Remove completed actions
   */
  async removeCompletedActions(): Promise<void> {
    const queue = await this.getSyncQueue();
    const completedIds = queue.filter((item) => item.status === 'completed').map((item) => item.id);

    await Promise.all(
      completedIds.map(async (id) => {
        await this.delete(STORES.PENDING_ACTIONS, id);
        await this.delete(STORES.SYNC_QUEUE, id);
      })
    );
  }

  /**
   * Update sync metadata
   */
  async updateSyncMetadata(entity: string, status: SyncMetadata['status'], error?: string): Promise<void> {
    const metadata: SyncMetadata = {
      entity,
      lastSync: Date.now(),
      status,
      error,
    };
    await this.put(STORES.METADATA, entity, metadata);
  }

  /**
   * Get sync metadata
   */
  async getSyncMetadata(entity: string): Promise<SyncMetadata | null> {
    const result = await this.get<SyncMetadata>(STORES.METADATA, entity);
    return result ? result.data : null;
  }

  /**
   * Close database connection
   */
  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.initPromise = null;
    }
  }
}

// Export singleton instance
export const offlineStorage = new OfflineStorageService();

// Auto-initialize on client side
if (typeof window !== 'undefined') {
  offlineStorage.initialize().catch((error) => {
    console.error('[OfflineStorage] Initialization failed:', error);
  });
}
