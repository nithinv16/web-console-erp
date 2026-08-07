// @ts-nocheck
/**
 * Offline Storage Service
 * Handles IndexedDB operations for offline data caching
 */

const DB_NAME = 'dukaaon-erp-offline';
const DB_VERSION = 1;

// Store names
export const STORES = {
  PRODUCTS: 'products',
  CUSTOMERS: 'customers',
  SUPPLIERS: 'suppliers',
  ORDERS: 'orders',
  INVENTORY: 'inventory',
  PENDING_ACTIONS: 'pending_actions',
  SYNC_QUEUE: 'sync_queue',
  METADATA: 'metadata',
} as const;

export type StoreName = typeof STORES[keyof typeof STORES];

export interface PendingAction {
  id: string;
  type: 'create' | 'update' | 'delete';
  entity: string;
  data: any;
  timestamp: number;
  retryCount: number;
  error?: string;
}

export interface SyncQueueItem {
  id: string;
  action: PendingAction;
  status: 'pending' | 'syncing' | 'failed' | 'completed';
  lastAttempt?: number;
  error?: string;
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

        if (!db.objectStoreNames.contains(STORES.METADATA)) {
          const metadataStore = db.createObjectStore(STORES.METADATA, { keyPath: 'entity' });
          metadataStore.createIndex('lastSync', 'lastSync', { unique: false });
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
    error?: string
  ): Promise<void> {
    const item = await this.get<SyncQueueItem>(STORES.SYNC_QUEUE, id);
    if (item) {
      const updatedItem: SyncQueueItem = {
        ...item.data,
        status,
        lastAttempt: Date.now(),
        error,
      };
      await this.put(STORES.SYNC_QUEUE, id, updatedItem);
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
