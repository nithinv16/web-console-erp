/**
 * Enhanced Offline Sync Manager
 * Provides advanced sync capabilities with conflict resolution,
 * real-time status updates, and manual sync triggers
 */

import { database } from '../database/database';
import { apiClient } from './apiClient';
import { syncService } from './syncService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';
export type ConflictResolutionStrategy = 'server_wins' | 'client_wins' | 'manual';

interface SyncStatusUpdate {
  status: SyncStatus;
  progress: number;
  message: string;
  timestamp: Date;
}

interface ConflictItem {
  id: string;
  entityType: string;
  entityId: string;
  localData: any;
  serverData: any;
  conflictType: 'update' | 'delete';
  timestamp: Date;
}

interface SyncConfig {
  autoSync: boolean;
  syncInterval: number; // minutes
  conflictResolution: ConflictResolutionStrategy;
  batchSize: number;
  maxRetries: number;
}

type SyncStatusListener = (update: SyncStatusUpdate) => void;

class OfflineSyncManager {
  private statusListeners: Set<SyncStatusListener> = new Set();
  private currentStatus: SyncStatus = 'idle';
  private syncProgress: number = 0;
  private autoSyncInterval: NodeJS.Timeout | null = null;
  private isOnline: boolean = false;

  private defaultConfig: SyncConfig = {
    autoSync: true,
    syncInterval: 5, // 5 minutes
    conflictResolution: 'server_wins',
    batchSize: 20,
    maxRetries: 3
  };

  constructor() {
    this.initializeNetworkListener();
  }

  /**
   * Initialize network status listener
   */
  private initializeNetworkListener(): void {
    NetInfo.addEventListener(state => {
      const wasOnline = this.isOnline;
      this.isOnline = state.isConnected ?? false;

      // Trigger sync when coming back online
      if (!wasOnline && this.isOnline) {
        console.log('Device came online, triggering sync...');
        this.triggerAutoSync();
      }
    });
  }

  /**
   * Start auto-sync with configured interval
   */
  async startAutoSync(): Promise<void> {
    const config = await this.getConfig();
    
    if (!config.autoSync) {
      console.log('Auto-sync is disabled');
      return;
    }

    // Clear existing interval
    if (this.autoSyncInterval) {
      clearInterval(this.autoSyncInterval);
    }

    // Set up new interval
    this.autoSyncInterval = setInterval(
      () => this.triggerAutoSync(),
      config.syncInterval * 60 * 1000
    );

    console.log(`Auto-sync started with ${config.syncInterval} minute interval`);
  }

  /**
   * Stop auto-sync
   */
  stopAutoSync(): void {
    if (this.autoSyncInterval) {
      clearInterval(this.autoSyncInterval);
      this.autoSyncInterval = null;
      console.log('Auto-sync stopped');
    }
  }

  /**
   * Trigger auto-sync if conditions are met
   */
  private async triggerAutoSync(): Promise<void> {
    if (!this.isOnline) {
      console.log('Device is offline, skipping auto-sync');
      return;
    }

    if (this.currentStatus === 'syncing') {
      console.log('Sync already in progress, skipping');
      return;
    }

    await this.performSync();
  }

  /**
   * Manual sync trigger
   */
  async manualSync(): Promise<void> {
    if (this.currentStatus === 'syncing') {
      throw new Error('Sync already in progress');
    }

    if (!this.isOnline) {
      throw new Error('Device is offline. Please check your internet connection.');
    }

    await this.performSync();
  }

  /**
   * Perform sync operation
   */
  private async performSync(): Promise<void> {
    this.updateStatus('syncing', 0, 'Starting sync...');

    try {
      // Step 1: Download master data (20% progress)
      this.updateStatus('syncing', 10, 'Downloading master data...');
      await syncService.downloadMasterData();
      this.updateStatus('syncing', 20, 'Master data downloaded');

      // Step 2: Sync pending items (60% progress)
      this.updateStatus('syncing', 30, 'Syncing local changes...');
      const syncResult = await syncService.syncAll();
      
      if (syncResult.failed > 0) {
        this.updateStatus('syncing', 80, `Synced ${syncResult.synced} items, ${syncResult.failed} failed`);
      } else {
        this.updateStatus('syncing', 80, `Synced ${syncResult.synced} items successfully`);
      }

      // Step 3: Handle conflicts (20% progress)
      this.updateStatus('syncing', 85, 'Checking for conflicts...');
      await this.handleConflicts();
      this.updateStatus('syncing', 95, 'Conflicts resolved');

      // Step 4: Complete
      this.updateStatus('success', 100, 'Sync completed successfully');
      
      // Save last successful sync time
      await AsyncStorage.setItem('last_successful_sync', new Date().toISOString());

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.updateStatus('error', this.syncProgress, `Sync failed: ${errorMessage}`);
      console.error('Sync error:', error);
      throw error;
    }
  }

  /**
   * Handle conflicts between local and server data
   */
  private async handleConflicts(): Promise<void> {
    const config = await this.getConfig();
    const conflicts = await this.detectConflicts();

    if (conflicts.length === 0) {
      return;
    }

    console.log(`Found ${conflicts.length} conflicts`);

    for (const conflict of conflicts) {
      await this.resolveConflict(conflict, config.conflictResolution);
    }
  }

  /**
   * Detect conflicts between local and server data
   */
  private async detectConflicts(): Promise<ConflictItem[]> {
    const conflicts: ConflictItem[] = [];

    // Check for order conflicts
    const localOrders = await database.query(
      `SELECT * FROM orders WHERE status = 'draft' AND updated_at > synced_at`
    );

    for (const localOrder of localOrders) {
      try {
        const serverOrder = await apiClient.get(`/api/mobile/orders/${localOrder.id}`);
        
        if (serverOrder.data.updated_at > localOrder.updated_at) {
          conflicts.push({
            id: `order_${localOrder.id}`,
            entityType: 'order',
            entityId: localOrder.id,
            localData: localOrder,
            serverData: serverOrder.data,
            conflictType: 'update',
            timestamp: new Date()
          });
        }
      } catch (error) {
        // Order doesn't exist on server, no conflict
      }
    }

    return conflicts;
  }

  /**
   * Resolve a single conflict
   */
  private async resolveConflict(
    conflict: ConflictItem,
    strategy: ConflictResolutionStrategy
  ): Promise<void> {
    console.log(`Resolving conflict for ${conflict.entityType} ${conflict.entityId} using ${strategy}`);

    switch (strategy) {
      case 'server_wins':
        await this.applyServerData(conflict);
        break;
      
      case 'client_wins':
        await this.applyClientData(conflict);
        break;
      
      case 'manual':
        await this.saveConflictForManualResolution(conflict);
        break;
    }
  }

  /**
   * Apply server data (server wins strategy)
   */
  private async applyServerData(conflict: ConflictItem): Promise<void> {
    if (conflict.entityType === 'order') {
      await database.execute(
        `UPDATE orders SET 
         customer_id = ?, total_amount = ?, status = ?, 
         updated_at = ?, synced_at = ?
         WHERE id = ?`,
        [
          conflict.serverData.customer_id,
          conflict.serverData.total_amount,
          conflict.serverData.status,
          conflict.serverData.updated_at,
          new Date().toISOString(),
          conflict.entityId
        ]
      );
    }
  }

  /**
   * Apply client data (client wins strategy)
   */
  private async applyClientData(conflict: ConflictItem): Promise<void> {
    // Force sync local data to server
    await syncService.addToSyncQueue(
      conflict.entityType as any,
      conflict.entityId,
      'update',
      conflict.localData
    );
  }

  /**
   * Save conflict for manual resolution
   */
  private async saveConflictForManualResolution(conflict: ConflictItem): Promise<void> {
    await database.execute(
      `INSERT INTO sync_conflicts (id, entity_type, entity_id, local_data, server_data, conflict_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        conflict.id,
        conflict.entityType,
        conflict.entityId,
        JSON.stringify(conflict.localData),
        JSON.stringify(conflict.serverData),
        conflict.conflictType,
        conflict.timestamp.toISOString()
      ]
    );
  }

  /**
   * Get pending conflicts for manual resolution
   */
  async getPendingConflicts(): Promise<ConflictItem[]> {
    const conflicts = await database.query(
      `SELECT * FROM sync_conflicts WHERE resolved = 0 ORDER BY created_at DESC`
    );

    return conflicts.map(c => ({
      id: c.id,
      entityType: c.entity_type,
      entityId: c.entity_id,
      localData: JSON.parse(c.local_data),
      serverData: JSON.parse(c.server_data),
      conflictType: c.conflict_type,
      timestamp: new Date(c.created_at)
    }));
  }

  /**
   * Resolve conflict manually
   */
  async resolveConflictManually(
    conflictId: string,
    resolution: 'use_local' | 'use_server' | 'merge',
    mergedData?: any
  ): Promise<void> {
    const conflict = await database.queryOne(
      `SELECT * FROM sync_conflicts WHERE id = ?`,
      [conflictId]
    );

    if (!conflict) {
      throw new Error('Conflict not found');
    }

    const conflictItem: ConflictItem = {
      id: conflict.id,
      entityType: conflict.entity_type,
      entityId: conflict.entity_id,
      localData: JSON.parse(conflict.local_data),
      serverData: JSON.parse(conflict.server_data),
      conflictType: conflict.conflict_type,
      timestamp: new Date(conflict.created_at)
    };

    switch (resolution) {
      case 'use_local':
        await this.applyClientData(conflictItem);
        break;
      
      case 'use_server':
        await this.applyServerData(conflictItem);
        break;
      
      case 'merge':
        if (!mergedData) {
          throw new Error('Merged data required for merge resolution');
        }
        await this.applyMergedData(conflictItem, mergedData);
        break;
    }

    // Mark conflict as resolved
    await database.execute(
      `UPDATE sync_conflicts SET resolved = 1, resolved_at = ? WHERE id = ?`,
      [new Date().toISOString(), conflictId]
    );
  }

  /**
   * Apply merged data
   */
  private async applyMergedData(conflict: ConflictItem, mergedData: any): Promise<void> {
    // Update local database
    if (conflict.entityType === 'order') {
      await database.execute(
        `UPDATE orders SET 
         customer_id = ?, total_amount = ?, status = ?, 
         updated_at = ?
         WHERE id = ?`,
        [
          mergedData.customer_id,
          mergedData.total_amount,
          mergedData.status,
          new Date().toISOString(),
          conflict.entityId
        ]
      );
    }

    // Sync to server
    await syncService.addToSyncQueue(
      conflict.entityType as any,
      conflict.entityId,
      'update',
      mergedData
    );
  }

  /**
   * Update sync status and notify listeners
   */
  private updateStatus(status: SyncStatus, progress: number, message: string): void {
    this.currentStatus = status;
    this.syncProgress = progress;

    const update: SyncStatusUpdate = {
      status,
      progress,
      message,
      timestamp: new Date()
    };

    // Notify all listeners
    this.statusListeners.forEach(listener => {
      try {
        listener(update);
      } catch (error) {
        console.error('Error in status listener:', error);
      }
    });
  }

  /**
   * Subscribe to sync status updates
   */
  onStatusUpdate(listener: SyncStatusListener): () => void {
    this.statusListeners.add(listener);
    
    // Return unsubscribe function
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  /**
   * Get current sync status
   */
  getCurrentStatus(): { status: SyncStatus; progress: number } {
    return {
      status: this.currentStatus,
      progress: this.syncProgress
    };
  }

  /**
   * Get sync configuration
   */
  async getConfig(): Promise<SyncConfig> {
    const configStr = await AsyncStorage.getItem('sync_config');
    if (configStr) {
      return { ...this.defaultConfig, ...JSON.parse(configStr) };
    }
    return this.defaultConfig;
  }

  /**
   * Update sync configuration
   */
  async updateConfig(config: Partial<SyncConfig>): Promise<void> {
    const currentConfig = await this.getConfig();
    const newConfig = { ...currentConfig, ...config };
    await AsyncStorage.setItem('sync_config', JSON.stringify(newConfig));

    // Restart auto-sync if interval changed
    if (config.syncInterval !== undefined || config.autoSync !== undefined) {
      this.stopAutoSync();
      if (newConfig.autoSync) {
        await this.startAutoSync();
      }
    }
  }

  /**
   * Get sync statistics
   */
  async getSyncStats(): Promise<{
    lastSync: string | null;
    pendingItems: number;
    failedItems: number;
    conflictItems: number;
    totalSynced: number;
  }> {
    const status = await syncService.getSyncStatus();
    
    const conflicts = await database.queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM sync_conflicts WHERE resolved = 0'
    );

    const totalSynced = await database.queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM orders WHERE status = \'synced\''
    );

    return {
      lastSync: status.lastSyncTime,
      pendingItems: status.pendingItems,
      failedItems: status.failedItems,
      conflictItems: conflicts?.count || 0,
      totalSynced: totalSynced?.count || 0
    };
  }

  /**
   * Clear all sync data (for testing/reset)
   */
  async clearSyncData(): Promise<void> {
    await database.execute('DELETE FROM sync_queue');
    await database.execute('DELETE FROM sync_conflicts');
    await AsyncStorage.multiRemove([
      'last_sync_time',
      'last_successful_sync',
      'last_master_data_sync'
    ]);
    this.updateStatus('idle', 0, 'Sync data cleared');
  }

  /**
   * Force sync specific entity
   */
  async forceSyncEntity(entityType: string, entityId: string): Promise<void> {
    const entity = await database.queryOne(
      `SELECT * FROM ${entityType}s WHERE id = ?`,
      [entityId]
    );

    if (!entity) {
      throw new Error(`${entityType} not found`);
    }

    await syncService.addToSyncQueue(
      entityType as any,
      entityId,
      'update',
      entity
    );

    await this.performSync();
  }
}

export const offlineSyncManager = new OfflineSyncManager();
