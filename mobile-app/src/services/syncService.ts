/**
 * Sync Service for Offline-First Architecture
 * Handles synchronization between local SQLite and remote server
 */

import { database } from '../database/database';
import { apiClient } from './apiClient';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface SyncQueueItem {
  id: string;
  entity_type: 'order' | 'visit' | 'photo';
  entity_id: string;
  action: 'create' | 'update' | 'delete';
  payload: string;
  retry_count: number;
  last_attempt: string | null;
  error_message: string | null;
  created_at: string;
}

interface SyncResult {
  success: boolean;
  synced: number;
  failed: number;
  errors: Array<{ entity_id: string; error: string }>;
}

class SyncService {
  private isSyncing = false;
  private readonly MAX_RETRIES = 3;
  private readonly SYNC_BATCH_SIZE = 10;

  /**
   * Check if device is online
   */
  async isOnline(): Promise<boolean> {
    try {
      const response = await fetch('https://www.google.com', {
        method: 'HEAD',
        mode: 'no-cors'
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Add item to sync queue
   */
  async addToSyncQueue(
    entityType: 'order' | 'visit' | 'photo',
    entityId: string,
    action: 'create' | 'update' | 'delete',
    payload: any
  ): Promise<void> {
    const id = `${entityType}_${entityId}_${Date.now()}`;
    await database.execute(
      `INSERT INTO sync_queue (id, entity_type, entity_id, action, payload, retry_count, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
      [id, entityType, entityId, action, JSON.stringify(payload), new Date().toISOString()]
    );
  }

  /**
   * Sync all pending items
   */
  async syncAll(): Promise<SyncResult> {
    if (this.isSyncing) {
      console.log('Sync already in progress');
      return { success: false, synced: 0, failed: 0, errors: [] };
    }

    const online = await this.isOnline();
    if (!online) {
      console.log('Device is offline, skipping sync');
      return { success: false, synced: 0, failed: 0, errors: [] };
    }

    this.isSyncing = true;
    const result: SyncResult = {
      success: true,
      synced: 0,
      failed: 0,
      errors: []
    };

    try {
      // Get pending items from sync queue
      const pendingItems = await database.query<SyncQueueItem>(
        `SELECT * FROM sync_queue 
         WHERE retry_count < ? 
         ORDER BY created_at ASC 
         LIMIT ?`,
        [this.MAX_RETRIES, this.SYNC_BATCH_SIZE]
      );

      console.log(`Syncing ${pendingItems.length} items...`);

      for (const item of pendingItems) {
        try {
          await this.syncItem(item);
          result.synced++;
          
          // Remove from sync queue on success
          await database.execute('DELETE FROM sync_queue WHERE id = ?', [item.id]);
        } catch (error) {
          result.failed++;
          result.errors.push({
            entity_id: item.entity_id,
            error: error instanceof Error ? error.message : 'Unknown error'
          });

          // Update retry count and error message
          await database.execute(
            `UPDATE sync_queue 
             SET retry_count = retry_count + 1, 
                 last_attempt = ?, 
                 error_message = ?
             WHERE id = ?`,
            [new Date().toISOString(), error instanceof Error ? error.message : 'Unknown error', item.id]
          );
        }
      }

      // Update last sync time
      await AsyncStorage.setItem('last_sync_time', new Date().toISOString());

      console.log(`Sync completed: ${result.synced} synced, ${result.failed} failed`);
    } catch (error) {
      console.error('Sync error:', error);
      result.success = false;
    } finally {
      this.isSyncing = false;
    }

    return result;
  }

  /**
   * Sync a single item
   */
  private async syncItem(item: SyncQueueItem): Promise<void> {
    const payload = JSON.parse(item.payload);

    switch (item.entity_type) {
      case 'order':
        await this.syncOrder(item.action, item.entity_id, payload);
        break;
      case 'visit':
        await this.syncVisit(item.action, item.entity_id, payload);
        break;
      case 'photo':
        await this.syncPhoto(item.action, item.entity_id, payload);
        break;
      default:
        throw new Error(`Unknown entity type: ${item.entity_type}`);
    }
  }

  /**
   * Sync order to server
   */
  private async syncOrder(action: string, orderId: string, payload: any): Promise<void> {
    if (action === 'create') {
      const response = await apiClient.post('/api/mobile/orders', payload);
      
      // Update local order with server ID and mark as synced
      await database.execute(
        `UPDATE orders 
         SET status = 'synced', synced_at = ?, sync_error = NULL 
         WHERE id = ?`,
        [new Date().toISOString(), orderId]
      );
    } else if (action === 'update') {
      await apiClient.put(`/api/mobile/orders/${orderId}`, payload);
    } else if (action === 'delete') {
      await apiClient.delete(`/api/mobile/orders/${orderId}`);
    }
  }

  /**
   * Sync visit to server
   */
  private async syncVisit(action: string, visitId: string, payload: any): Promise<void> {
    if (action === 'create') {
      await apiClient.post('/api/mobile/visits', payload);
      
      // Update local visit status
      await database.execute(
        `UPDATE visits 
         SET status = 'synced', synced_at = ? 
         WHERE id = ?`,
        [new Date().toISOString(), visitId]
      );
    } else if (action === 'update') {
      await apiClient.put(`/api/mobile/visits/${visitId}`, payload);
    }
  }

  /**
   * Sync photo to server
   */
  private async syncPhoto(action: string, photoId: string, payload: any): Promise<void> {
    if (action === 'create') {
      // Upload photo file
      const formData = new FormData();
      formData.append('file', {
        uri: payload.local_uri,
        type: 'image/jpeg',
        name: `photo_${photoId}.jpg`
      } as any);
      formData.append('type', payload.type);
      formData.append('caption', payload.caption || '');
      
      if (payload.visit_id) {
        formData.append('visit_id', payload.visit_id);
      }
      if (payload.order_id) {
        formData.append('order_id', payload.order_id);
      }

      const response = await apiClient.post('/api/mobile/photos', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      // Update local photo with remote URL
      await database.execute(
        `UPDATE photos 
         SET uploaded = 1, remote_url = ?, upload_error = NULL 
         WHERE id = ?`,
        [response.data.url, photoId]
      );
    }
  }

  /**
   * Download master data from server
   */
  async downloadMasterData(): Promise<void> {
    console.log('Downloading master data...');

    try {
      // Download products
      const products = await apiClient.get('/api/mobile/products');
      await this.saveProducts(products.data);

      // Download customers
      const customers = await apiClient.get('/api/mobile/customers');
      await this.saveCustomers(customers.data);

      // Download price lists
      const priceLists = await apiClient.get('/api/mobile/price-lists');
      await this.savePriceLists(priceLists.data);

      // Download schemes
      const schemes = await apiClient.get('/api/mobile/schemes');
      await this.saveSchemes(schemes.data);

      await AsyncStorage.setItem('last_master_data_sync', new Date().toISOString());
      console.log('Master data downloaded successfully');
    } catch (error) {
      console.error('Failed to download master data:', error);
      throw error;
    }
  }

  /**
   * Save products to local database
   */
  private async saveProducts(products: any[]): Promise<void> {
    const statements = products.map(product => ({
      sql: `INSERT OR REPLACE INTO products 
            (id, name, sku, description, hsn_code, unit, mrp, retail_price, 
             wholesale_price, distributor_price, stock_quantity, image_url, 
             category, is_active, last_synced)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        product.id,
        product.name,
        product.sku,
        product.description,
        product.hsn_code,
        product.unit,
        product.mrp,
        product.retail_price,
        product.wholesale_price,
        product.distributor_price,
        product.stock_quantity,
        product.image_url,
        product.category,
        product.is_active ? 1 : 0,
        new Date().toISOString()
      ]
    }));

    await database.transaction(statements);
  }

  /**
   * Save customers to local database
   */
  private async saveCustomers(customers: any[]): Promise<void> {
    const statements = customers.map(customer => ({
      sql: `INSERT OR REPLACE INTO customers 
            (id, name, type, gstin, phone, email, address, city, state, pincode,
             credit_limit, outstanding_balance, price_list_id, latitude, longitude, last_synced)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        customer.id,
        customer.name,
        customer.type,
        customer.gstin,
        customer.phone,
        customer.email,
        customer.address,
        customer.city,
        customer.state,
        customer.pincode,
        customer.credit_limit,
        customer.outstanding_balance,
        customer.price_list_id,
        customer.latitude,
        customer.longitude,
        new Date().toISOString()
      ]
    }));

    await database.transaction(statements);
  }

  /**
   * Save price lists to local database
   */
  private async savePriceLists(priceLists: any[]): Promise<void> {
    const priceListStatements = priceLists.map(priceList => ({
      sql: `INSERT OR REPLACE INTO price_lists 
            (id, name, effective_from, effective_to, last_synced)
            VALUES (?, ?, ?, ?, ?)`,
      params: [
        priceList.id,
        priceList.name,
        priceList.effective_from,
        priceList.effective_to,
        new Date().toISOString()
      ]
    }));

    const priceStatements = priceLists.flatMap(priceList =>
      (priceList.prices || []).map((price: any) => ({
        sql: `INSERT OR REPLACE INTO product_prices 
              (product_id, price_list_id, price, min_quantity)
              VALUES (?, ?, ?, ?)`,
        params: [price.product_id, priceList.id, price.price, price.min_quantity]
      }))
    );

    await database.transaction([...priceListStatements, ...priceStatements]);
  }

  /**
   * Save schemes to local database
   */
  private async saveSchemes(schemes: any[]): Promise<void> {
    const statements = schemes.map(scheme => ({
      sql: `INSERT OR REPLACE INTO schemes 
            (id, name, type, start_date, end_date, rules, is_active, last_synced)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        scheme.id,
        scheme.name,
        scheme.type,
        scheme.start_date,
        scheme.end_date,
        JSON.stringify(scheme.rules),
        scheme.is_active ? 1 : 0,
        new Date().toISOString()
      ]
    }));

    await database.transaction(statements);
  }

  /**
   * Get sync status
   */
  async getSyncStatus(): Promise<{
    lastSyncTime: string | null;
    lastMasterDataSync: string | null;
    pendingItems: number;
    failedItems: number;
  }> {
    const [lastSyncTime, lastMasterDataSync] = await Promise.all([
      AsyncStorage.getItem('last_sync_time'),
      AsyncStorage.getItem('last_master_data_sync')
    ]);

    const [pending, failed] = await Promise.all([
      database.queryOne<{ count: number }>(
        'SELECT COUNT(*) as count FROM sync_queue WHERE retry_count < ?',
        [this.MAX_RETRIES]
      ),
      database.queryOne<{ count: number }>(
        'SELECT COUNT(*) as count FROM sync_queue WHERE retry_count >= ?',
        [this.MAX_RETRIES]
      )
    ]);

    return {
      lastSyncTime,
      lastMasterDataSync,
      pendingItems: pending?.count || 0,
      failedItems: failed?.count || 0
    };
  }
}

export const syncService = new SyncService();
