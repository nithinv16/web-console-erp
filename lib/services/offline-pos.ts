// @ts-nocheck
/**
 * Offline POS Service
 * Work during internet outages and auto-sync when connection restored
 * 
 * Requirements: 8.10
 */

export interface OfflineTransaction {
  id: string;
  type: 'SALE' | 'PAYMENT' | 'EXPENSE';
  data: any;
  timestamp: Date;
  synced: boolean;
  syncAttempts: number;
  lastSyncAttempt?: Date;
  error?: string;
}

export interface OfflineStatus {
  isOnline: boolean;
  pendingTransactions: number;
  lastSyncTime?: Date;
  syncInProgress: boolean;
}

export class OfflinePOSService {
  private readonly STORAGE_KEY = 'pos_offline_transactions';
  private readonly PRODUCTS_CACHE_KEY = 'pos_products_cache';
  private readonly CUSTOMERS_CACHE_KEY = 'pos_customers_cache';
  private isOnline: boolean = true;
  private syncInProgress: boolean = false;
  private onlineListeners: ((online: boolean) => void)[] = [];

  constructor() {
    if (typeof window !== 'undefined') {
      this.initializeOnlineDetection();
    }
  }

  /**
   * Initialize online/offline detection
   */
  private initializeOnlineDetection(): void {
    this.isOnline = navigator.onLine;

    window.addEventListener('online', () => {
      this.isOnline = true;
      this.notifyListeners(true);
      this.syncPendingTransactions();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.notifyListeners(false);
    });
  }

  /**
   * Add online status listener
   */
  addOnlineListener(callback: (online: boolean) => void): void {
    this.onlineListeners.push(callback);
  }

  /**
   * Remove online status listener
   */
  removeOnlineListener(callback: (online: boolean) => void): void {
    this.onlineListeners = this.onlineListeners.filter(cb => cb !== callback);
  }

  /**
   * Notify listeners of online status change
   */
  private notifyListeners(online: boolean): void {
    this.onlineListeners.forEach(callback => callback(online));
  }

  /**
   * Check if online
   */
  isOnlineStatus(): boolean {
    return this.isOnline;
  }

  /**
   * Save transaction offline
   */
  async saveOfflineTransaction(type: 'SALE' | 'PAYMENT' | 'EXPENSE', data: any): Promise<string> {
    const transaction: OfflineTransaction = {
      id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      data,
      timestamp: new Date(),
      synced: false,
      syncAttempts: 0
    };

    const transactions = this.getOfflineTransactions();
    transactions.push(transaction);
    this.saveToLocalStorage(this.STORAGE_KEY, transactions);

    return transaction.id;
  }

  /**
   * Get offline transactions
   */
  getOfflineTransactions(): OfflineTransaction[] {
    return this.getFromLocalStorage(this.STORAGE_KEY) || [];
  }

  /**
   * Get pending transactions count
   */
  getPendingTransactionsCount(): number {
    return this.getOfflineTransactions().filter(t => !t.synced).length;
  }

  /**
   * Sync pending transactions
   */
  async syncPendingTransactions(): Promise<{ success: number; failed: number }> {
    if (!this.isOnline || this.syncInProgress) {
      return { success: 0, failed: 0 };
    }

    this.syncInProgress = true;
    const transactions = this.getOfflineTransactions().filter(t => !t.synced);
    let successCount = 0;
    let failedCount = 0;

    for (const transaction of transactions) {
      try {
        await this.syncTransaction(transaction);
        transaction.synced = true;
        successCount++;
      } catch (error) {
        transaction.syncAttempts++;
        transaction.lastSyncAttempt = new Date();
        transaction.error = error instanceof Error ? error.message : 'Sync failed';
        failedCount++;
      }
    }

    // Update storage
    const allTransactions = this.getOfflineTransactions();
    this.saveToLocalStorage(this.STORAGE_KEY, allTransactions);

    // Clean up old synced transactions (keep last 100)
    this.cleanupSyncedTransactions();

    this.syncInProgress = false;
    return { success: successCount, failed: failedCount };
  }

  /**
   * Sync individual transaction
   */
  private async syncTransaction(transaction: OfflineTransaction): Promise<void> {
    // This would call the actual API endpoints
    // For now, we'll simulate the sync
    console.log('Syncing transaction:', transaction);

    // TODO: Implement actual API calls based on transaction type
    switch (transaction.type) {
      case 'SALE':
        // await posInterfaceService.processBill(...)
        break;
      case 'PAYMENT':
        // await quickPaymentService.processPayment(...)
        break;
      case 'EXPENSE':
        // await cashDrawerService.recordExpense(...)
        break;
    }
  }

  /**
   * Cache products for offline use
   */
  async cacheProducts(products: any[]): Promise<void> {
    this.saveToLocalStorage(this.PRODUCTS_CACHE_KEY, {
      products,
      cachedAt: new Date().toISOString()
    });
  }

  /**
   * Get cached products
   */
  getCachedProducts(): any[] {
    const cache = this.getFromLocalStorage(this.PRODUCTS_CACHE_KEY);
    return cache?.products || [];
  }

  /**
   * Cache customers for offline use
   */
  async cacheCustomers(customers: any[]): Promise<void> {
    this.saveToLocalStorage(this.CUSTOMERS_CACHE_KEY, {
      customers,
      cachedAt: new Date().toISOString()
    });
  }

  /**
   * Get cached customers
   */
  getCachedCustomers(): any[] {
    const cache = this.getFromLocalStorage(this.CUSTOMERS_CACHE_KEY);
    return cache?.customers || [];
  }

  /**
   * Search cached products
   */
  searchCachedProducts(query: string): any[] {
    const products = this.getCachedProducts();
    const lowerQuery = query.toLowerCase();

    return products.filter(product =>
      product.name.toLowerCase().includes(lowerQuery) ||
      product.barcode?.toLowerCase().includes(lowerQuery)
    );
  }

  /**
   * Get offline status
   */
  getOfflineStatus(): OfflineStatus {
    const transactions = this.getOfflineTransactions();
    const syncedTransactions = transactions.filter(t => t.synced);
    const lastSyncTime = syncedTransactions.length > 0
      ? new Date(Math.max(...syncedTransactions.map(t => t.timestamp.getTime())))
      : undefined;

    return {
      isOnline: this.isOnline,
      pendingTransactions: this.getPendingTransactionsCount(),
      lastSyncTime,
      syncInProgress: this.syncInProgress
    };
  }

  /**
   * Clear all offline data
   */
  clearOfflineData(): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(this.STORAGE_KEY);
      localStorage.removeItem(this.PRODUCTS_CACHE_KEY);
      localStorage.removeItem(this.CUSTOMERS_CACHE_KEY);
    }
  }

  /**
   * Clean up old synced transactions
   */
  private cleanupSyncedTransactions(): void {
    const transactions = this.getOfflineTransactions();
    const synced = transactions.filter(t => t.synced);
    const unsynced = transactions.filter(t => !t.synced);

    // Keep only last 100 synced transactions
    const recentSynced = synced
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, 100);

    this.saveToLocalStorage(this.STORAGE_KEY, [...unsynced, ...recentSynced]);
  }

  /**
   * Save to local storage
   */
  private saveToLocalStorage(key: string, data: any): void {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(key, JSON.stringify(data));
      } catch (error) {
        console.error('Error saving to localStorage:', error);
      }
    }
  }

  /**
   * Get from local storage
   */
  private getFromLocalStorage(key: string): any {
    if (typeof window !== 'undefined') {
      try {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : null;
      } catch (error) {
        console.error('Error reading from localStorage:', error);
        return null;
      }
    }
    return null;
  }

  /**
   * Export offline data for backup
   */
  exportOfflineData(): string {
    const data = {
      transactions: this.getOfflineTransactions(),
      products: this.getCachedProducts(),
      customers: this.getCachedCustomers(),
      exportedAt: new Date().toISOString()
    };

    return JSON.stringify(data, null, 2);
  }

  /**
   * Import offline data from backup
   */
  importOfflineData(jsonData: string): boolean {
    try {
      const data = JSON.parse(jsonData);

      if (data.transactions) {
        this.saveToLocalStorage(this.STORAGE_KEY, data.transactions);
      }

      if (data.products) {
        this.cacheProducts(data.products);
      }

      if (data.customers) {
        this.cacheCustomers(data.customers);
      }

      return true;
    } catch (error) {
      console.error('Error importing offline data:', error);
      return false;
    }
  }
}

export const offlinePOSService = new OfflinePOSService();
