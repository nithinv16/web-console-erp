'use client';

import { useState, useEffect, useCallback } from 'react';
import { offlineStorage, STORES, StoreName, CachedData } from '@/lib/services/offline-storage';
import { offlineSync } from '@/lib/services/offline-sync';
import { pwaService } from '@/lib/services/pwa';

export interface UseOfflineDataOptions<T> {
  storeName: StoreName;
  fetchOnline?: (id?: string) => Promise<T | T[]>;
  ttl?: number; // Time to live in milliseconds
  autoSync?: boolean;
}

export interface UseOfflineDataResult<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  isOnline: boolean;
  isCached: boolean;
  refresh: () => Promise<void>;
  save: (data: T, id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  addPendingAction: (type: 'create' | 'update' | 'delete', entity: string, data: any) => Promise<void>;
}

export function useOfflineData<T = any>(
  id: string | null,
  options: UseOfflineDataOptions<T>
): UseOfflineDataResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [isCached, setIsCached] = useState(false);

  const { storeName, fetchOnline, ttl, autoSync = true } = options;

  // Load data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      if (!id) {
        setData(null);
        setIsCached(false);
        return;
      }

      // Try to get from cache first
      const cachedData = await offlineStorage.get<T>(storeName, id);
      
      if (cachedData) {
        setData(cachedData.data);
        setIsCached(true);
      }

      // If online and fetchOnline is provided, fetch fresh data
      if (isOnline && fetchOnline) {
        try {
          const freshData = await fetchOnline(id);
          
          if (freshData && !Array.isArray(freshData)) {
            setData(freshData);
            setIsCached(false);
            
            // Update cache
            await offlineStorage.put(storeName, id, freshData, ttl);
          }
        } catch (fetchError) {
          console.error('[useOfflineData] Failed to fetch online data:', fetchError);
          
          // If we have cached data, use it
          if (cachedData) {
            setData(cachedData.data);
            setIsCached(true);
          } else {
            throw fetchError;
          }
        }
      } else if (!cachedData) {
        // Offline and no cache
        setData(null);
        setIsCached(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load data'));
      console.error('[useOfflineData] Error loading data:', err);
    } finally {
      setLoading(false);
    }
  }, [id, storeName, fetchOnline, ttl, isOnline]);

  // Refresh data
  const refresh = useCallback(async () => {
    await loadData();
  }, [loadData]);

  // Save data
  const save = useCallback(async (newData: T, dataId: string) => {
    try {
      await offlineStorage.put(storeName, dataId, newData, ttl);
      
      if (dataId === id) {
        setData(newData);
      }
    } catch (err) {
      console.error('[useOfflineData] Failed to save data:', err);
      throw err;
    }
  }, [storeName, ttl, id]);

  // Remove data
  const remove = useCallback(async (dataId: string) => {
    try {
      await offlineStorage.delete(storeName, dataId);
      
      if (dataId === id) {
        setData(null);
      }
    } catch (err) {
      console.error('[useOfflineData] Failed to remove data:', err);
      throw err;
    }
  }, [storeName, id]);

  // Add pending action
  const addPendingAction = useCallback(async (
    type: 'create' | 'update' | 'delete',
    entity: string,
    actionData: any
  ) => {
    try {
      await offlineStorage.addPendingAction({
        type,
        entity,
        data: actionData,
      });

      // Trigger sync if online and autoSync is enabled
      if (isOnline && autoSync && !offlineSync.isSyncInProgress()) {
        offlineSync.sync().catch((err) => {
          console.error('[useOfflineData] Auto-sync failed:', err);
        });
      }
    } catch (err) {
      console.error('[useOfflineData] Failed to add pending action:', err);
      throw err;
    }
  }, [isOnline, autoSync]);

  // Setup online status listener
  useEffect(() => {
    const unsubscribe = pwaService.onOnlineStatusChange((online) => {
      setIsOnline(online);
      
      // Reload data when coming back online
      if (online && autoSync) {
        loadData();
      }
    });

    return unsubscribe;
  }, [loadData, autoSync]);

  // Load data on mount and when dependencies change
  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    data,
    loading,
    error,
    isOnline,
    isCached,
    refresh,
    save,
    remove,
    addPendingAction,
  };
}

export interface UseOfflineListOptions<T> {
  storeName: StoreName;
  fetchOnline?: () => Promise<T[]>;
  ttl?: number;
  autoSync?: boolean;
  indexName?: string;
  indexValue?: any;
}

export interface UseOfflineListResult<T> {
  data: T[];
  loading: boolean;
  error: Error | null;
  isOnline: boolean;
  isCached: boolean;
  refresh: () => Promise<void>;
  saveBulk: (items: Array<{ id: string; data: T }>) => Promise<void>;
}

export function useOfflineList<T = any>(
  options: UseOfflineListOptions<T>
): UseOfflineListResult<T> {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [isCached, setIsCached] = useState(false);

  const { storeName, fetchOnline, ttl, autoSync = true, indexName, indexValue } = options;

  // Load data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Try to get from cache first
      let cachedData: CachedData<T>[];
      
      if (indexName && indexValue !== undefined) {
        cachedData = await offlineStorage.getByIndex<T>(storeName, indexName, indexValue);
      } else {
        cachedData = await offlineStorage.getAll<T>(storeName);
      }
      
      if (cachedData.length > 0) {
        setData(cachedData.map((item) => item.data));
        setIsCached(true);
      }

      // If online and fetchOnline is provided, fetch fresh data
      if (isOnline && fetchOnline) {
        try {
          const freshData = await fetchOnline();
          
          if (freshData && Array.isArray(freshData)) {
            setData(freshData);
            setIsCached(false);
            
            // Update cache
            const items = freshData.map((item: any) => ({
              id: item.id,
              data: item,
            }));
            await offlineStorage.putBulk(storeName, items, ttl);
          }
        } catch (fetchError) {
          console.error('[useOfflineList] Failed to fetch online data:', fetchError);
          
          // If we have cached data, use it
          if (cachedData.length > 0) {
            setData(cachedData.map((item) => item.data));
            setIsCached(true);
          } else {
            throw fetchError;
          }
        }
      } else if (cachedData.length === 0) {
        // Offline and no cache
        setData([]);
        setIsCached(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to load data'));
      console.error('[useOfflineList] Error loading data:', err);
    } finally {
      setLoading(false);
    }
  }, [storeName, fetchOnline, ttl, isOnline, indexName, indexValue]);

  // Refresh data
  const refresh = useCallback(async () => {
    await loadData();
  }, [loadData]);

  // Save bulk data
  const saveBulk = useCallback(async (items: Array<{ id: string; data: T }>) => {
    try {
      await offlineStorage.putBulk(storeName, items, ttl);
      await loadData();
    } catch (err) {
      console.error('[useOfflineList] Failed to save bulk data:', err);
      throw err;
    }
  }, [storeName, ttl, loadData]);

  // Setup online status listener
  useEffect(() => {
    const unsubscribe = pwaService.onOnlineStatusChange((online) => {
      setIsOnline(online);
      
      // Reload data when coming back online
      if (online && autoSync) {
        loadData();
      }
    });

    return unsubscribe;
  }, [loadData, autoSync]);

  // Load data on mount and when dependencies change
  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    data,
    loading,
    error,
    isOnline,
    isCached,
    refresh,
    saveBulk,
  };
}
