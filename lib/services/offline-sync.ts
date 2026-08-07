// @ts-nocheck
/**
 * Offline Sync Service
 * Handles synchronization of offline data with the server
 */

import { offlineStorage, STORES, PendingAction, SyncQueueItem, StoreName } from './offline-storage';
import { createClient } from '@/lib/supabase';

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
  errors: Array<{ id: string; error: string }>;
}

export interface ConflictData {
  id: string;
  entity: string;
  localData: any;
  serverData: any;
  timestamp: number;
}

class OfflineSyncService {
  private isSyncing = false;
  private syncListeners: Array<(status: SyncStatus) => void> = [];
  private conflictListeners: Array<(conflict: ConflictData) => void> = [];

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
      const pendingItems = queue.filter((item) => item.status === 'pending' || item.status === 'failed');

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
   * Sync a single action
   */
  private async syncAction(
    item: SyncQueueItem,
    options: SyncOptions
  ): Promise<{ success: boolean; conflict?: boolean; error?: string }> {
    const { action } = item;
    const maxRetries = options.retryAttempts || 3;
    const baseDelay = options.retryDelay || 1000;
    const useExponentialBackoff = options.exponentialBackoff !== false;

    try {
      // Update status to syncing
      await offlineStorage.updateSyncQueueStatus(item.id, 'syncing');

      // Check for conflicts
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

      // Execute the action with retry logic
      let success = false;
      let lastError = '';

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          success = await this.executeAction(action);
          
          if (success) {
            await offlineStorage.updateSyncQueueStatus(item.id, 'completed');
            return { success: true };
          }
        } catch (error) {
          lastError = error instanceof Error ? error.message : 'Unknown error';
          console.error(`[OfflineSync] Attempt ${attempt + 1}/${maxRetries + 1} failed:`, lastError);
        }

        // If not successful and not last attempt, wait before retry
        if (!success && attempt < maxRetries) {
          const delay = useExponentialBackoff
            ? baseDelay * Math.pow(2, attempt) // Exponential backoff: 1s, 2s, 4s, 8s...
            : baseDelay;
          
          console.log(`[OfflineSync] Retrying in ${delay}ms...`);
          await this.sleep(delay);
          
          action.retryCount = attempt + 1;
          await offlineStorage.put(STORES.PENDING_ACTIONS, action.id, action);
          await offlineStorage.updateSyncQueueStatus(
            item.id,
            'failed',
            `Retry ${action.retryCount}/${maxRetries}`
          );
        }
      }

      // All retries exhausted
      await offlineStorage.updateSyncQueueStatus(
        item.id,
        'failed',
        `Max retries exceeded: ${lastError}`
      );
      return { success: false, error: lastError || 'Action execution failed' };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      await offlineStorage.updateSyncQueueStatus(item.id, 'failed', errorMessage);
      return { success: false, error: errorMessage };
    }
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
  private async executeAction(action: PendingAction): Promise<boolean> {
    try {
      const { entity, type, data } = action;

      switch (type) {
        case 'create':
          return await this.createEntity(entity, data);
        case 'update':
          return await this.updateEntity(entity, data);
        case 'delete':
          return await this.deleteEntity(entity, data.id);
        default:
          console.error('[OfflineSync] Unknown action type:', type);
          return false;
      }
    } catch (error) {
      console.error('[OfflineSync] Action execution failed:', error);
      return false;
    }
  }

  /**
   * Create entity on server
   */
  private async createEntity(entity: string, data: any): Promise<boolean> {
    const supabase = createClient();
    const { error } = await supabase.from(entity).insert(data);
    
    if (error) {
      console.error(`[OfflineSync] Failed to create ${entity}:`, error);
      return false;
    }

    return true;
  }

  /**
   * Update entity on server
   */
  private async updateEntity(entity: string, data: any): Promise<boolean> {
    const supabase = createClient();
    const { error } = await supabase
      .from(entity)
      .update(data)
      .eq('id', data.id);
    
    if (error) {
      console.error(`[OfflineSync] Failed to update ${entity}:`, error);
      return false;
    }

    return true;
  }

  /**
   * Delete entity on server
   */
  private async deleteEntity(entity: string, id: string): Promise<boolean> {
    const supabase = createClient();
    const { error } = await supabase
      .from(entity)
      .delete()
      .eq('id', id);
    
    if (error) {
      console.error(`[OfflineSync] Failed to delete ${entity}:`, error);
      return false;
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
}

export interface SyncStats {
  pending: number;
  syncing: number;
  failed: number;
  completed: number;
  total: number;
}

// Export singleton instance
export const offlineSync = new OfflineSyncService();
