// @ts-nocheck
/**
 * Offline Manager Service
 * Comprehensive offline-first functionality with data compression and smart sync
 * Requirements: 25.1, 25.2, 25.3, 25.4, 25.5, 25.6, 25.7
 */

import { offlineStorage, STORES, StoreName, PendingAction, SyncQueueItem } from '../offline-storage';
import { offlineSync, SyncOptions, SyncResult, ConflictData } from '../offline-sync';

export interface SyncItem {
  id: string;
  type: 'invoice' | 'payment' | 'product' | 'customer' | 'supplier' | 'order' | 'inventory';
  operation: 'create' | 'update' | 'delete';
  data: any;
  timestamp: Date;
  priority: 'critical' | 'high' | 'medium' | 'low';
  synced: boolean;
  compressed?: boolean;
}

export interface ConflictResolution {
  itemId: string;
  localVersion: any;
  serverVersion: any;
  resolution: 'local' | 'server' | 'merge' | 'manual';
  resolvedData: any;
  timestamp: Date;
}

export interface OfflineStats {
  totalSize: number;
  itemCount: number;
  pendingSync: number;
  lastSync: Date | null;
  compressionRatio: number;
}

export interface CompressionOptions {
  enabled: boolean;
  threshold: number; // Minimum size in bytes to compress
  level: number; // 1-9, higher = better compression but slower
}

// Sync priorities for different data types
const SYNC_PRIORITIES: Record<string, SyncItem['priority']> = {
  invoice: 'critical',
  payment: 'critical',
  customer: 'high',
  supplier: 'high',
  order: 'high',
  product: 'medium',
  inventory: 'medium',
  report: 'low',
};

// Default compression options
const DEFAULT_COMPRESSION: CompressionOptions = {
  enabled: true,
  threshold: 1024, // 1KB
  level: 6, // Balanced compression
};

class OfflineManager {
  private compressionOptions: CompressionOptions = DEFAULT_COMPRESSION;
  private syncInProgress = false;
  private autoSyncEnabled = true;
  private autoSyncInterval: NodeJS.Timeout | null = null;

  /**
   * Initialize offline manager
   */
  async initialize(): Promise<void> {
    try {
      await offlineStorage.initialize();
      console.log('[OfflineManager] Initialized successfully');
      
      // Setup auto-sync if online
      if (typeof window !== 'undefined' && navigator.onLine) {
        this.startAutoSync();
      }

      // Listen for online/offline events
      if (typeof window !== 'undefined') {
        window.addEventListener('online', this.handleOnline);
        window.addEventListener('offline', this.handleOffline);
      }
    } catch (error) {
      console.error('[OfflineManager] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Save data offline with optional compression
   */
  async saveOffline(
    type: SyncItem['type'],
    data: any,
    operation: SyncItem['operation'] = 'create'
  ): Promise<string> {
    try {
      const id = data.id || `${type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const priority = SYNC_PRIORITIES[type] || 'medium';

      // Compress data if enabled and size exceeds threshold
      let processedData = data;
      let compressed = false;

      if (this.compressionOptions.enabled) {
        const dataSize = new Blob([JSON.stringify(data)]).size;
        
        if (dataSize >= this.compressionOptions.threshold) {
          processedData = await this.compressData(data);
          compressed = true;
          console.log(`[OfflineManager] Compressed ${type} data: ${dataSize} -> ${new Blob([processedData]).size} bytes`);
        }
      }

      const syncItem: SyncItem = {
        id,
        type,
        operation,
        data: processedData,
        timestamp: new Date(),
        priority,
        synced: false,
        compressed,
      };

      // Store in appropriate store
      const storeName = this.getStoreName(type);
      if (storeName) {
        await offlineStorage.put(storeName, id, compressed ? processedData : data);
      }

      // Add to pending actions
      await offlineStorage.addPendingAction({
        type: operation,
        entity: type,
        data: compressed ? { ...data, _compressed: true, _data: processedData } : data,
      });

      console.log(`[OfflineManager] Saved ${type} offline with priority ${priority}`);
      
      // Trigger sync if online and critical priority
      if (priority === 'critical' && navigator.onLine && !this.syncInProgress) {
        this.syncToServer().catch(console.error);
      }

      return id;
    } catch (error) {
      console.error('[OfflineManager] Failed to save offline:', error);
      throw error;
    }
  }

  /**
   * Sync data to server with prioritization
   */
  async syncToServer(options?: SyncOptions): Promise<SyncResult> {
    if (this.syncInProgress) {
      console.warn('[OfflineManager] Sync already in progress');
      return {
        success: false,
        synced: 0,
        failed: 0,
        conflicts: 0,
        errors: [{ id: 'sync', error: 'Sync already in progress' }],
      };
    }

    if (!navigator.onLine) {
      console.warn('[OfflineManager] Cannot sync while offline');
      return {
        success: false,
        synced: 0,
        failed: 0,
        conflicts: 0,
        errors: [{ id: 'network', error: 'No internet connection' }],
      };
    }

    this.syncInProgress = true;

    try {
      // Get pending items and prioritize
      const queue = await offlineStorage.getSyncQueue();
      const pendingItems = queue.filter(
        (item) => item.status === 'pending' || item.status === 'failed'
      );

      // Sort by priority
      const prioritizedItems = await this.prioritizeSyncItems(pendingItems);

      console.log(`[OfflineManager] Syncing ${prioritizedItems.length} items`);

      // Decompress data before syncing
      const decompressedItems = await Promise.all(
        prioritizedItems.map(async (item) => {
          if (item.action.data._compressed) {
            const decompressed = await this.decompressData(item.action.data._data);
            return {
              ...item,
              action: {
                ...item.action,
                data: decompressed,
              },
            };
          }
          return item;
        })
      );

      // Perform sync with retry logic and exponential backoff
      const result = await offlineSync.sync({
        ...options,
        retryAttempts: options?.retryAttempts || 3,
        retryDelay: options?.retryDelay || 1000,
      });

      console.log('[OfflineManager] Sync completed:', result);
      return result;
    } catch (error) {
      console.error('[OfflineManager] Sync failed:', error);
      return {
        success: false,
        synced: 0,
        failed: 0,
        conflicts: 0,
        errors: [
          {
            id: 'sync',
            error: error instanceof Error ? error.message : 'Unknown error',
          },
        ],
      };
    } finally {
      this.syncInProgress = false;
    }
  }

  /**
   * Resolve conflicts between local and server data
   */
  async resolveConflicts(conflicts: ConflictData[]): Promise<ConflictResolution[]> {
    const resolutions: ConflictResolution[] = [];

    for (const conflict of conflicts) {
      try {
        // Apply smart conflict resolution (most recent wins by default)
        const localTimestamp = new Date(conflict.localData.updated_at || conflict.localData.created_at).getTime();
        const serverTimestamp = conflict.timestamp;

        let resolution: ConflictResolution['resolution'] = 'server';
        let resolvedData = conflict.serverData;

        if (localTimestamp > serverTimestamp) {
          // Local data is more recent
          resolution = 'local';
          resolvedData = conflict.localData;
        } else if (localTimestamp === serverTimestamp) {
          // Same timestamp, merge data
          resolution = 'merge';
          resolvedData = this.mergeData(conflict.localData, conflict.serverData);
        }

        resolutions.push({
          itemId: conflict.id,
          localVersion: conflict.localData,
          serverVersion: conflict.serverData,
          resolution,
          resolvedData,
          timestamp: new Date(),
        });

        console.log(`[OfflineManager] Resolved conflict for ${conflict.id}: ${resolution}`);
      } catch (error) {
        console.error(`[OfflineManager] Failed to resolve conflict for ${conflict.id}:`, error);
        
        // Default to manual resolution
        resolutions.push({
          itemId: conflict.id,
          localVersion: conflict.localData,
          serverVersion: conflict.serverData,
          resolution: 'manual',
          resolvedData: conflict.serverData,
          timestamp: new Date(),
        });
      }
    }

    return resolutions;
  }

  /**
   * Get pending sync items
   */
  async getPendingSyncItems(): Promise<SyncItem[]> {
    try {
      const queue = await offlineStorage.getSyncQueue();
      const pendingItems = queue.filter(
        (item) => item.status === 'pending' || item.status === 'failed'
      );

      return pendingItems.map((item) => ({
        id: item.id,
        type: this.getTypeFromEntity(item.action.entity),
        operation: item.action.type,
        data: item.action.data,
        timestamp: new Date(item.action.timestamp),
        priority: SYNC_PRIORITIES[item.action.entity] || 'medium',
        synced: item.status === 'completed',
        compressed: item.action.data._compressed || false,
      }));
    } catch (error) {
      console.error('[OfflineManager] Failed to get pending items:', error);
      return [];
    }
  }

  /**
   * Compress data for efficient syncing
   */
  async compressDataForSync(items: SyncItem[]): Promise<Blob> {
    try {
      const jsonData = JSON.stringify(items);
      
      // Use CompressionStream API if available (modern browsers)
      if (typeof CompressionStream !== 'undefined') {
        const stream = new Blob([jsonData]).stream();
        const compressedStream = stream.pipeThrough(new CompressionStream('gzip'));
        const compressedBlob = await new Response(compressedStream).blob();
        return compressedBlob;
      }
      
      // Fallback to LZ-string compression
      const compressed = this.lzCompress(jsonData);
      return new Blob([compressed], { type: 'application/octet-stream' });
    } catch (error) {
      console.error('[OfflineManager] Compression failed:', error);
      throw error;
    }
  }

  /**
   * Prioritize sync items by priority and timestamp
   */
  async prioritizeSyncItems(items: SyncQueueItem[]): Promise<SyncQueueItem[]> {
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };

    return items.sort((a, b) => {
      const aPriority = SYNC_PRIORITIES[a.action.entity] || 'medium';
      const bPriority = SYNC_PRIORITIES[b.action.entity] || 'medium';

      // Sort by priority first
      const priorityDiff = priorityOrder[aPriority] - priorityOrder[bPriority];
      if (priorityDiff !== 0) return priorityDiff;

      // Then by timestamp (older first)
      return a.action.timestamp - b.action.timestamp;
    });
  }

  /**
   * Get offline statistics
   */
  async getOfflineStats(): Promise<OfflineStats> {
    try {
      const size = await offlineStorage.getSize();
      const queue = await offlineStorage.getSyncQueue();
      const pendingCount = queue.filter(
        (item) => item.status === 'pending' || item.status === 'failed'
      ).length;

      // Get last sync time
      const metadata = await offlineStorage.getSyncMetadata('global');
      const lastSync = metadata ? new Date(metadata.lastSync) : null;

      // Calculate compression ratio
      let compressionRatio = 1.0;
      const compressedItems = queue.filter((item) => item.action.data._compressed);
      if (compressedItems.length > 0) {
        // Estimate compression ratio from compressed items
        compressionRatio = 0.6; // Typical gzip compression ratio
      }

      return {
        totalSize: size,
        itemCount: queue.length,
        pendingSync: pendingCount,
        lastSync,
        compressionRatio,
      };
    } catch (error) {
      console.error('[OfflineManager] Failed to get stats:', error);
      return {
        totalSize: 0,
        itemCount: 0,
        pendingSync: 0,
        lastSync: null,
        compressionRatio: 1.0,
      };
    }
  }

  /**
   * Configure compression options
   */
  setCompressionOptions(options: Partial<CompressionOptions>): void {
    this.compressionOptions = {
      ...this.compressionOptions,
      ...options,
    };
    console.log('[OfflineManager] Compression options updated:', this.compressionOptions);
  }

  /**
   * Enable/disable auto-sync
   */
  setAutoSync(enabled: boolean, intervalMs: number = 5 * 60 * 1000): void {
    this.autoSyncEnabled = enabled;

    if (enabled) {
      this.startAutoSync(intervalMs);
    } else {
      this.stopAutoSync();
    }
  }

  /**
   * Start auto-sync
   */
  private startAutoSync(intervalMs: number = 5 * 60 * 1000): void {
    this.stopAutoSync();

    if (this.autoSyncEnabled && navigator.onLine) {
      this.autoSyncInterval = setInterval(() => {
        if (navigator.onLine && !this.syncInProgress) {
          this.syncToServer().catch(console.error);
        }
      }, intervalMs);

      console.log(`[OfflineManager] Auto-sync started (interval: ${intervalMs}ms)`);
    }
  }

  /**
   * Stop auto-sync
   */
  private stopAutoSync(): void {
    if (this.autoSyncInterval) {
      clearInterval(this.autoSyncInterval);
      this.autoSyncInterval = null;
      console.log('[OfflineManager] Auto-sync stopped');
    }
  }

  /**
   * Handle online event
   */
  private handleOnline = (): void => {
    console.log('[OfflineManager] Device is online');
    
    if (this.autoSyncEnabled) {
      this.startAutoSync();
      
      // Trigger immediate sync
      this.syncToServer().catch(console.error);
    }
  };

  /**
   * Handle offline event
   */
  private handleOffline = (): void => {
    console.log('[OfflineManager] Device is offline');
    this.stopAutoSync();
  };

  /**
   * Compress data using LZ-based compression
   */
  private async compressData(data: any): Promise<string> {
    try {
      const jsonData = JSON.stringify(data);
      return this.lzCompress(jsonData);
    } catch (error) {
      console.error('[OfflineManager] Data compression failed:', error);
      throw error;
    }
  }

  /**
   * Decompress data
   */
  private async decompressData(compressedData: string): Promise<any> {
    try {
      const decompressed = this.lzDecompress(compressedData);
      return JSON.parse(decompressed);
    } catch (error) {
      console.error('[OfflineManager] Data decompression failed:', error);
      throw error;
    }
  }

  /**
   * LZ-based compression (simple implementation)
   */
  private lzCompress(str: string): string {
    const dict: Record<string, number> = {};
    const data = (str + '').split('');
    const out: string[] = [];
    let currChar: string;
    let phrase = data[0];
    let code = 256;
    
    for (let i = 1; i < data.length; i++) {
      currChar = data[i];
      if (dict[phrase + currChar] != null) {
        phrase += currChar;
      } else {
        out.push(phrase.length > 1 ? String.fromCharCode(dict[phrase]) : phrase);
        dict[phrase + currChar] = code;
        code++;
        phrase = currChar;
      }
    }
    out.push(phrase.length > 1 ? String.fromCharCode(dict[phrase]) : phrase);
    
    // Convert to base64 for safe storage
    return btoa(out.join(''));
  }

  /**
   * LZ-based decompression
   */
  private lzDecompress(compressed: string): string {
    try {
      // Decode from base64
      const str = atob(compressed);
      const dict: Record<number, string> = {};
      const data = (str + '').split('');
      let currChar = data[0];
      let oldPhrase = currChar;
      const out = [currChar];
      let code = 256;
      let phrase: string;
      
      for (let i = 1; i < data.length; i++) {
        const currCode = data[i].charCodeAt(0);
        if (currCode < 256) {
          phrase = data[i];
        } else {
          phrase = dict[currCode] ? dict[currCode] : (oldPhrase + currChar);
        }
        out.push(phrase);
        currChar = phrase.charAt(0);
        dict[code] = oldPhrase + currChar;
        code++;
        oldPhrase = phrase;
      }
      
      return out.join('');
    } catch (error) {
      console.error('[OfflineManager] Decompression error:', error);
      return compressed; // Return original if decompression fails
    }
  }

  /**
   * Merge local and server data
   */
  private mergeData(localData: any, serverData: any): any {
    // Simple merge strategy: prefer local changes for user-editable fields
    return {
      ...serverData,
      ...localData,
      // Keep server's system fields
      id: serverData.id,
      created_at: serverData.created_at,
      updated_at: new Date().toISOString(),
    };
  }

  /**
   * Get store name for data type
   */
  private getStoreName(type: SyncItem['type']): StoreName | null {
    const mapping: Record<SyncItem['type'], StoreName> = {
      product: STORES.PRODUCTS,
      customer: STORES.CUSTOMERS,
      supplier: STORES.SUPPLIERS,
      order: STORES.ORDERS,
      invoice: STORES.ORDERS,
      payment: STORES.ORDERS,
      inventory: STORES.INVENTORY,
    };

    return mapping[type] || null;
  }

  /**
   * Get type from entity name
   */
  private getTypeFromEntity(entity: string): SyncItem['type'] {
    const mapping: Record<string, SyncItem['type']> = {
      erp_products: 'product',
      products: 'product',
      customers: 'customer',
      suppliers: 'supplier',
      sales_orders: 'order',
      orders: 'order',
      invoices: 'invoice',
      payments: 'payment',
      current_inventory: 'inventory',
      inventory: 'inventory',
    };

    return mapping[entity] || 'product';
  }

  /**
   * Clear all offline data
   */
  async clearAllData(): Promise<void> {
    try {
      await offlineStorage.clearAll();
      console.log('[OfflineManager] All offline data cleared');
    } catch (error) {
      console.error('[OfflineManager] Failed to clear data:', error);
      throw error;
    }
  }

  /**
   * Cleanup - remove event listeners
   */
  cleanup(): void {
    this.stopAutoSync();
    
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }

    offlineStorage.close();
    console.log('[OfflineManager] Cleanup completed');
  }
}

// Export singleton instance
export const offlineManager = new OfflineManager();

// Auto-initialize on client side
if (typeof window !== 'undefined') {
  offlineManager.initialize().catch((error) => {
    console.error('[OfflineManager] Auto-initialization failed:', error);
  });
}
