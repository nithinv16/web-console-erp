'use client';

/**
 * Cache-first product list with correct handling of writes that have not synced yet.
 *
 * This does not use the generic `useOfflineList` from `hooks/useOfflineData.ts`, for three
 * reasons specific to this data:
 *
 *   1. It reads the whole object store with `getAll` and cannot scope to a seller — the
 *      products store is indexed on `data.company_id`, not `seller_id`.
 *   2. Its loader is a `useCallback` keyed on the `fetchOnline` function identity, so
 *      passing an inline arrow re-runs the fetch on every render.
 *   3. On a successful online fetch it replaces state with the server response outright.
 *      A product created offline and still queued would disappear from the list before it
 *      synced, and an offline edit would appear to revert to the stale server values.
 *
 * The merge below keeps local intent authoritative until the queue actually drains.
 */

import { useCallback, useEffect, useState } from 'react';
import { pwaService } from '@/lib/services/pwa';
import { offlineSync } from '@/lib/services/offline-sync';
import {
  CachedProduct,
  PENDING_FLAG,
  ProductRow,
  cacheProducts,
  fetchProductsOnline,
  getCachedProducts,
  getPendingProductOps,
  pruneCachedProducts,
} from '@/lib/repositories/products-repository';

export interface UseOfflineProductsResult {
  products: CachedProduct[];
  loading: boolean;
  /** Browser reports a network connection. */
  isOnline: boolean;
  /** The list currently comes from the local cache rather than a fresh server read. */
  usingCache: boolean;
  /** Product writes still waiting to reach the server. */
  pendingCount: number;
  reload: () => Promise<void>;
}

/**
 * Combine the server's rows with local rows the server has not seen yet.
 *
 * - a row with a queued delete is hidden, because the server still returns it
 * - a row with a queued create or update shows the local copy, not the stale server one
 * - a row created offline and absent from the server is appended
 */
function mergeWithPending(
  serverRows: ProductRow[],
  cachedRows: CachedProduct[],
  pendingOps: Map<string, string>
): CachedProduct[] {
  const localById = new Map(cachedRows.map((row) => [row.id, row]));
  const serverIds = new Set(serverRows.map((row) => row.id));

  const merged: CachedProduct[] = [];

  for (const row of serverRows) {
    const op = pendingOps.get(row.id);
    if (op === 'delete') continue;
    const local = localById.get(row.id);
    merged.push(op && local ? local : row);
  }

  for (const [id, op] of Array.from(pendingOps.entries())) {
    if (op === 'delete' || serverIds.has(id)) continue;
    const local = localById.get(id);
    if (local) merged.push(local);
  }

  return merged.sort((a, b) =>
    String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))
  );
}

export function useOfflineProducts(sellerId?: string | null): UseOfflineProductsResult {
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [usingCache, setUsingCache] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  const load = useCallback(async () => {
    if (!sellerId) {
      setProducts([]);
      setLoading(false);
      return;
    }

    try {
      const cached = await getCachedProducts(sellerId);
      const pendingOps = await getPendingProductOps();
      setPendingCount(pendingOps.size);

      // Paint the cached copy immediately so the list is usable before any network work.
      if (cached.length > 0) {
        setProducts(
          cached
            .filter((row) => pendingOps.get(row.id) !== 'delete')
            .sort((a, b) =>
              String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))
            )
        );
        setUsingCache(true);
        setLoading(false);
      }

      const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (!online) {
        setUsingCache(true);
        return;
      }

      try {
        const serverRows = await fetchProductsOnline(sellerId);

        await cacheProducts(serverRows);
        await pruneCachedProducts(
          sellerId,
          new Set(serverRows.map((row) => row.id)),
          new Set(Array.from(pendingOps.keys()))
        );

        setProducts(mergeWithPending(serverRows, cached, pendingOps));
        setUsingCache(false);
      } catch {
        // Network read failed; the cached copy already on screen stands.
        setUsingCache(true);
      }
    } catch (error) {
      console.error('[useOfflineProducts] Failed to load products:', error);
    } finally {
      setLoading(false);
    }
  }, [sellerId]);

  useEffect(() => {
    load();
  }, [load]);

  // Track connectivity and re-read once a connection returns.
  //
  // Draining the queue is deliberately not done here. `GlobalSyncStatus` is mounted in the
  // root layout and already syncs on reconnect for every page; triggering it from here too
  // made the two race, and the loser reported "Sync already in progress" to the user.
  useEffect(() => {
    return pwaService.onOnlineStatusChange((online) => {
      setIsOnline(online);
      if (online) load();
    });
  }, [load]);

  // Re-read once the queue drains so pending badges clear and server values take over.
  useEffect(() => {
    return offlineSync.onSyncStatusChange((status) => {
      if (status.status === 'completed' || status.status === 'error') {
        load();
      }
    });
  }, [load]);

  return { products, loading, isOnline, usingCache, pendingCount, reload: load };
}

export { PENDING_FLAG };
