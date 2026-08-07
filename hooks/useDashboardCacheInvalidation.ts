/**
 * useDashboardCacheInvalidation Hook
 * 
 * Custom hook for invalidating dashboard cache when data-modifying actions occur.
 * This ensures that cached data is refreshed after operations like:
 * - Adding/updating/deleting products
 * - Creating/updating orders
 * - Any other data modifications that affect dashboard stats
 * 
 * Requirements: 3.4
 */

import { useCallback, useMemo } from 'react';
import { getDashboardService } from '@/lib/services/dashboard-data';

// ============================================================================
// Types and Interfaces
// ============================================================================

export type CacheKey = 'stats' | 'recentOrders' | 'quickAddProducts';

export interface UseDashboardCacheInvalidationReturn {
  /**
   * Invalidate specific cache entries
   * @param keys - Array of cache keys to invalidate
   */
  invalidateCache: (keys: CacheKey[]) => void;
  
  /**
   * Clear all cached data
   */
  clearAllCache: () => void;
  
  /**
   * Invalidate stats cache (use after order/product modifications)
   */
  invalidateStats: () => void;
  
  /**
   * Invalidate orders cache (use after order modifications)
   */
  invalidateOrders: () => void;
  
  /**
   * Invalidate products cache (use after product modifications)
   */
  invalidateProducts: () => void;
}

// ============================================================================
// useDashboardCacheInvalidation Hook
// ============================================================================

/**
 * Hook for invalidating dashboard cache
 * 
 * Provides convenient methods to invalidate specific cache entries
 * when data-modifying actions occur in the application.
 * 
 * @example
 * ```tsx
 * const { invalidateStats, invalidateProducts } = useDashboardCacheInvalidation();
 * 
 * // After adding a product
 * await addProduct(productData);
 * invalidateProducts();
 * invalidateStats();
 * 
 * // After creating an order
 * await createOrder(orderData);
 * invalidateStats();
 * invalidateOrders();
 * ```
 * 
 * @returns Cache invalidation methods
 */
export function useDashboardCacheInvalidation(): UseDashboardCacheInvalidationReturn {
  // Get dashboard service instance (singleton)
  const dashboardService = useMemo(() => getDashboardService(), []);

  /**
   * Invalidate specific cache entries
   */
  const invalidateCache = useCallback((keys: CacheKey[]) => {
    dashboardService.invalidateCache(keys);
  }, [dashboardService]);

  /**
   * Clear all cached data
   */
  const clearAllCache = useCallback(() => {
    dashboardService.clearCache();
  }, [dashboardService]);

  /**
   * Invalidate stats cache
   * Use this after any operation that affects business statistics:
   * - Creating/updating/deleting orders
   * - Adding/removing products
   * - Customer changes
   */
  const invalidateStats = useCallback(() => {
    dashboardService.invalidateCache(['stats']);
  }, [dashboardService]);

  /**
   * Invalidate orders cache
   * Use this after any operation that affects recent orders:
   * - Creating new orders
   * - Updating order status
   * - Cancelling orders
   */
  const invalidateOrders = useCallback(() => {
    dashboardService.invalidateCache(['recentOrders']);
  }, [dashboardService]);

  /**
   * Invalidate products cache
   * Use this after any operation that affects the product catalog:
   * - Adding new products
   * - Updating product information
   * - Deleting products
   */
  const invalidateProducts = useCallback(() => {
    dashboardService.invalidateCache(['quickAddProducts']);
  }, [dashboardService]);

  return {
    invalidateCache,
    clearAllCache,
    invalidateStats,
    invalidateOrders,
    invalidateProducts
  };
}
