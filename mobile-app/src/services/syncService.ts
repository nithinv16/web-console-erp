/**
 * Sync Service for Offline-First Architecture
 * Handles synchronization between local SQLite and remote server
 */

import { database } from '../database/database';
import { apiClient } from './apiClient';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 4xx answers that will not change on retry (validation, unsupported status, line edits,
 * wrong file type, not a seller). 401 (refresh handled by apiClient), 404 (the parent
 * record may still be queued), 408 and 429 stay retryable.
 */
const PERMANENT_STATUSES = new Set([400, 403, 409, 413, 415, 422]);

/** A queued item the server can never accept as it stands (e.g. a photo with no visit). */
class PermanentSyncError extends Error {}

function httpStatus(error: unknown): number | null {
  const status = (error as { response?: { status?: unknown } })?.response?.status;
  return typeof status === 'number' ? status : null;
}

function errorMessage(error: unknown): string {
  const body = (error as { response?: { data?: { error?: unknown; code?: unknown } } })?.response?.data;
  if (body && typeof body.error === 'string') {
    return typeof body.code === 'string' ? `${body.code}: ${body.error}` : body.error;
  }
  return error instanceof Error ? error.message : 'Unknown error';
}

/** Page through a list endpoint that returns an array body plus an X-Next-Cursor header. */
async function fetchAllPages<T>(path: string, pageSize = 500): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 1000; page++) {
    const query = `limit=${pageSize}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const response = await apiClient.get<T[]>(`${path}?${query}`);
    if (Array.isArray(response.data)) rows.push(...response.data);
    cursor = response.headers['x-next-cursor'] || undefined;
    if (!cursor) break;
  }
  return rows;
}

/** customers.address is JSON on the server; the local table wants flat strings. */
function addressParts(address: unknown): { line: string; city: string; state: string; pincode: string } {
  if (typeof address === 'string') return { line: address, city: '', state: '', pincode: '' };
  const a = (address && typeof address === 'object' ? address : {}) as Record<string, unknown>;
  const str = (...keys: string[]) => {
    for (const key of keys) {
      const value = a[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (typeof value === 'number') return String(value);
    }
    return '';
  };
  const line = [str('line1', 'address_line1', 'street', 'address'), str('line2', 'address_line2', 'area', 'locality')]
    .filter(Boolean)
    .join(', ');
  return {
    line,
    city: str('city', 'district', 'town'),
    state: str('state', 'state_name'),
    pincode: str('pincode', 'postal_code', 'zip', 'pin'),
  };
}

const INACTIVE_PRODUCT_STATUSES = new Set(['inactive', 'discontinued', 'deleted', 'archived']);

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
          const message = errorMessage(error);
          result.errors.push({
            entity_id: item.entity_id,
            error: message
          });

          // A rejection that cannot succeed on retry is parked at MAX_RETRIES at once
          // (it stays visible as a failed item instead of burning retries).
          const status = httpStatus(error);
          const permanent =
            error instanceof PermanentSyncError || (status !== null && PERMANENT_STATUSES.has(status));
          await database.execute(
            `UPDATE sync_queue 
             SET retry_count = ${permanent ? '?' : 'retry_count + 1'}, 
                 last_attempt = ?, 
                 error_message = ?
             WHERE id = ?`,
            permanent
              ? [this.MAX_RETRIES, new Date().toISOString(), message, item.id]
              : [new Date().toISOString(), message, item.id]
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
    // The server addresses orders by this device id too (stored as the sales order's
    // reference number), and uses it as the idempotency key: retries never duplicate.
    const path = `/api/mobile/orders/${encodeURIComponent(orderId)}`;
    if (action === 'create') {
      await apiClient.post('/api/mobile/orders', { ...payload, id: payload?.id ?? orderId });
      
      // Mark the local order as synced
      await database.execute(
        `UPDATE orders 
         SET status = 'synced', synced_at = ?, sync_error = NULL 
         WHERE id = ?`,
        [new Date().toISOString(), orderId]
      );
    } else if (action === 'update') {
      // Server accepts notes / delivery_date / status 'cancelled'; other statuses and
      // line edits are rejected (permanent failure).
      await apiClient.put(path, payload);
    } else if (action === 'delete') {
      await apiClient.delete(path);
    }
  }

  /**
   * Sync visit to server
   */
  private async syncVisit(action: string, visitId: string, payload: any): Promise<void> {
    if (action === 'create') {
      // client_visit_id makes the server upsert idempotent across retries.
      await apiClient.post('/api/mobile/visits', { ...payload, client_visit_id: visitId });
      
      // Update local visit status
      await database.execute(
        `UPDATE visits 
         SET status = 'synced', synced_at = ? 
         WHERE id = ?`,
        [new Date().toISOString(), visitId]
      );
    } else if (action === 'update') {
      // 404 until the create has synced; the queue retries it.
      await apiClient.put(`/api/mobile/visits/${encodeURIComponent(visitId)}`, payload);
    }
  }

  /**
   * Sync photo to server
   */
  private async syncPhoto(action: string, photoId: string, payload: any): Promise<void> {
    if (action === 'create') {
      // Payloads come from cameraService (PhotoMetadata: localPath, uri, type, relatedId,
      // timestamp, latitude, longitude, notes) and older screens (local_uri / photo_uri /
      // photo_type / caption / visit_id). Normalise both.
      const uri: string | undefined =
        payload.local_uri || payload.localPath || payload.uri || payload.photo_uri;
      const visitId: string | undefined = payload.visit_id || payload.visitId;
      if (!uri) throw new PermanentSyncError('Photo file is missing on the device');
      if (!visitId) {
        // The server stores photos against visits only; surfaces as a failed item.
        throw new PermanentSyncError('Photo is not attached to a visit');
      }

      const formData = new FormData();
      formData.append('file', {
        uri,
        // The server detects the real type from the file content.
        type: 'image/jpeg',
        name: `photo_${photoId}.jpg`
      } as any);
      formData.append('visit_id', String(visitId));
      formData.append('client_photo_id', String(payload.id || photoId));
      formData.append('type', String(payload.type || payload.photo_type || 'visit'));
      formData.append('caption', String(payload.caption || payload.notes || ''));
      const takenAt = payload.timestamp || payload.taken_at;
      if (takenAt) formData.append('taken_at', new Date(takenAt).toISOString());
      if (payload.latitude != null) formData.append('latitude', String(payload.latitude));
      if (payload.longitude != null) formData.append('longitude', String(payload.longitude));
      if (payload.order_id) formData.append('order_id', String(payload.order_id));

      await apiClient.post('/api/mobile/photos', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      // The bucket is private: the local copy stays the one the app displays.
      await database.execute(
        `UPDATE photos SET sync_status = 'synced' WHERE id = ?`,
        [photoId]
      );
    }
  }

  /**
   * Download master data from server
   */
  async downloadMasterData(): Promise<void> {
    console.log('Downloading master data...');

    // Server shapes (app/api/mobile/*): products and customers are the seller's real rows
    // (single `price`, `stock_available`, `address` JSON), paged with X-Next-Cursor; they
    // are mapped onto the local SQLite columns in saveProducts / saveCustomers.
    // Price lists and schemes are not configured on the server yet and come back empty
    // (X-Feature-Status: not-configured).
    try {
      const products = await fetchAllPages<any>('/api/mobile/products');
      await this.saveProducts(products);

      const customers = await fetchAllPages<any>('/api/mobile/customers');
      await this.saveCustomers(customers);

      const priceLists = await apiClient.get<any[]>('/api/mobile/price-lists');
      if (Array.isArray(priceLists.data) && priceLists.data.length > 0) {
        await this.savePriceLists(priceLists.data);
      }

      const schemes = await apiClient.get<any[]>('/api/mobile/schemes');
      if (Array.isArray(schemes.data) && schemes.data.length > 0) {
        await this.saveSchemes(schemes.data);
      }

      await AsyncStorage.setItem('last_master_data_sync', new Date().toISOString());
      console.log('Master data downloaded successfully');
    } catch (error) {
      console.error('Failed to download master data:', errorMessage(error));
      throw error;
    }
  }

  /**
   * Save products to local database.
   * Server row: { id, name, price, mrp, unit, hsn_code, tax_rate, tax_inclusive, barcode,
   * stock_available, category, status, image_url }. The local table still has the old
   * multi-price columns; they all get the one real `price`.
   */
  private async saveProducts(products: any[]): Promise<void> {
    if (products.length === 0) return;
    const now = new Date().toISOString();
    const statements = products.map(product => {
      const price = Number(product.price) || 0;
      return {
        sql: `INSERT OR REPLACE INTO products 
              (id, name, sku, description, hsn_code, unit, mrp, retail_price, 
               wholesale_price, distributor_price, stock_quantity, image_url, 
               category, is_active, last_synced)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          product.id,
          product.name || '',
          // sku is NOT NULL UNIQUE locally; the server has barcode (unique per seller) or the id.
          product.barcode || product.id,
          product.description ?? null,
          product.hsn_code ?? null,
          product.unit || 'pcs',
          product.mrp != null ? Number(product.mrp) : price,
          price,
          price,
          price,
          Number(product.stock_available) || 0,
          product.image_url ?? null,
          product.category ?? null,
          INACTIVE_PRODUCT_STATUSES.has(String(product.status || '').toLowerCase()) ? 0 : 1,
          now
        ]
      };
    });

    await database.transaction(statements);
  }

  /**
   * Save customers to local database.
   * Server row: { id, business_name, owner_name, phone_number, email, gst_number,
   * state_code, address (JSON) }.
   */
  private async saveCustomers(customers: any[]): Promise<void> {
    if (customers.length === 0) return;
    const now = new Date().toISOString();
    const statements = customers.map(customer => {
      const address = addressParts(customer.address);
      return {
        sql: `INSERT OR REPLACE INTO customers 
              (id, name, type, gstin, phone, email, address, city, state, pincode,
               credit_limit, outstanding_balance, price_list_id, latitude, longitude, last_synced)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          customer.id,
          customer.business_name || customer.owner_name || customer.phone_number || 'Customer',
          customer.gst_number ? 'B2B' : 'B2C',
          customer.gst_number ?? null,
          customer.phone_number || '',
          customer.email ?? null,
          address.line,
          address.city,
          address.state || customer.state_code || '',
          address.pincode,
          0,
          0,
          null,
          null,
          null,
          now
        ]
      };
    });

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
