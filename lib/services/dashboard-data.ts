// @ts-nocheck
/**
 * Dashboard Data Service
 * 
 * Provides caching and data fetching for dashboard components.
 * Implements client-side caching with TTL to improve performance.
 */

import { createClient } from '../supabase';
import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/database';
import { DashboardQueries } from './dashboard-queries';
import { DashboardErrorHandler } from './dashboard-error-handler';
import { DashboardPerformanceMonitor } from './dashboard-performance-monitor';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface BusinessStats {
  totalOrders: number;
  pendingOrders: number;
  revenue: {
    today: number;
    thisMonth: number;
    thisYear: number;
  };
  totalProducts: number;
  lowStockProducts: number;
  customers: {
    total: number;
    new: number;
    repeat: number;
  };
}

export interface Order {
  id: string;
  order_number: string;
  retailer_id: string;
  seller_id: string;
  total_amount: number;
  status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
  created_at: string;
  retailer?: {
    business_name: string;
  };
}

export interface QuickAddProduct {
  id: string;
  name: string;
  brand: string;
  category: string;
  subcategory: string;
  minQty: string;
  selected: boolean;
  price: string;
  stock: string;
  unit: string;
}

export interface PaginationParams {
  page: number;
  pageSize: number;
  searchQuery?: string;
  category?: string;
}

export interface PaginatedResult<T> {
  products: T[];
  hasMore: boolean;
  total: number;
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

interface DashboardCache {
  stats: CacheEntry<BusinessStats> | null;
  recentOrders: CacheEntry<Order[]> | null;
  quickAddProducts: Map<string, CacheEntry<PaginatedResult<QuickAddProduct>>>;
}

// ============================================================================
// Dashboard Data Service Class
// ============================================================================

export class DashboardDataService {
  private cache: DashboardCache;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes in milliseconds
  private supabase: SupabaseClient<Database>;

  constructor() {
    this.cache = {
      stats: null,
      recentOrders: null,
      quickAddProducts: new Map()
    };
    this.supabase = createClient();
  }

  // ==========================================================================
  // Cache Management Methods
  // ==========================================================================

  /**
   * Check if cached data is still valid based on TTL
   */
  private isCacheValid(timestamp: number): boolean {
    return Date.now() - timestamp < this.CACHE_TTL;
  }

  /**
   * Invalidate specific cache entries
   * 
   * Call this method when data-modifying actions occur to ensure
   * cached data is refreshed on next fetch.
   * 
   * @param keys - Array of cache keys to invalidate
   * 
   * @example
   * ```typescript
   * // After adding products
   * dashboardService.invalidateCache(['stats', 'quickAddProducts']);
   * 
   * // After creating an order
   * dashboardService.invalidateCache(['stats', 'recentOrders']);
   * ```
   */
  public invalidateCache(keys: Array<keyof Omit<DashboardCache, 'quickAddProducts'> | 'quickAddProducts'>): void {
    keys.forEach(key => {
      if (key === 'quickAddProducts') {
        this.cache.quickAddProducts.clear();
      } else {
        this.cache[key] = null;
      }
    });
  }

  /**
   * Clear all cached data
   */
  public clearCache(): void {
    this.cache = {
      stats: null,
      recentOrders: null,
      quickAddProducts: new Map()
    };
  }

  // ==========================================================================
  // Data Fetching Methods
  // ==========================================================================

  /**
   * Fetch essential dashboard data (stats and recent orders) in parallel
   * Uses cache if valid, otherwise fetches fresh data
   */
  public async fetchEssentialData(userId: string): Promise<{
    stats: BusinessStats;
    recentOrders: Order[];
  }> {
    return DashboardPerformanceMonitor.measureAsync('fetchEssentialData', async () => {
      // Check cache first
      const cachedStats = this.cache.stats;
      const cachedOrders = this.cache.recentOrders;

      const statsValid = cachedStats && this.isCacheValid(cachedStats.timestamp);
      const ordersValid = cachedOrders && this.isCacheValid(cachedOrders.timestamp);

      // Track cache hits/misses
      if (statsValid) {
        DashboardPerformanceMonitor.trackCacheHit();
      } else {
        DashboardPerformanceMonitor.trackCacheMiss();
      }

      if (ordersValid) {
        DashboardPerformanceMonitor.trackCacheHit();
      } else {
        DashboardPerformanceMonitor.trackCacheMiss();
      }

      // If both are cached and valid, return cached data
      if (statsValid && ordersValid) {
        return {
          stats: cachedStats.data,
          recentOrders: cachedOrders.data
        };
      }

      // Fetch fresh data in parallel
      const [stats, recentOrders] = await Promise.all([
        statsValid ? Promise.resolve(cachedStats.data) : this.fetchBusinessStats(userId),
        ordersValid ? Promise.resolve(cachedOrders.data) : this.fetchRecentOrders(userId)
      ]);

      // Cache the results
      const timestamp = Date.now();
      if (!statsValid) {
        this.cache.stats = { data: stats, timestamp };
      }
      if (!ordersValid) {
        this.cache.recentOrders = { data: recentOrders, timestamp };
      }

      return { stats, recentOrders };
    });
  }

  /**
   * Fetch business statistics using optimized queries
   */
  private async fetchBusinessStats(userId: string): Promise<BusinessStats> {
    return DashboardPerformanceMonitor.measureAsync('fetchBusinessStats', async () => {
      return DashboardQueries.getBusinessStats(this.supabase, userId);
    });
  }

  /**
   * Fetch recent orders with retailer information using optimized queries
   */
  private async fetchRecentOrders(userId: string): Promise<Order[]> {
    return DashboardPerformanceMonitor.measureAsync('fetchRecentOrders', async () => {
      return DashboardQueries.getRecentOrders(this.supabase, userId);
    });
  }

  /**
   * Fetch paginated Quick Add products with optional filters
   * Implements caching per page/filter combination
   */
  public async fetchQuickAddProducts(
    params: PaginationParams
  ): Promise<PaginatedResult<QuickAddProduct>> {
    return DashboardPerformanceMonitor.measureAsync('fetchQuickAddProducts', async () => {
      const { page, pageSize, searchQuery, category } = params;
      
      // Create cache key based on parameters
      const cacheKey = `${page}-${pageSize}-${searchQuery || ''}-${category || ''}`;
      
      // Check cache
      const cached = this.cache.quickAddProducts.get(cacheKey);
      if (cached && this.isCacheValid(cached.timestamp)) {
        DashboardPerformanceMonitor.trackCacheHit();
        return cached.data;
      }

      DashboardPerformanceMonitor.trackCacheMiss();

      // Use optimized query builder
      const offset = page * pageSize;
      const result = await DashboardQueries.getQuickAddProducts(this.supabase, {
        userId: '', // Not needed for master_products query
        limit: pageSize,
        offset,
        filters: {
          searchQuery,
          category
        }
      });

      // Cache the result
      this.cache.quickAddProducts.set(cacheKey, {
        data: result,
        timestamp: Date.now()
      });

      return result;
    });
  }

  /**
   * Prefetch first page of Quick Add products in background
   * Handles errors silently to avoid blocking main flow
   * Uses retry logic for better reliability
   */
  public async prefetchQuickAddProducts(userId: string): Promise<void> {
    try {
      // Use retry logic but with fewer attempts since this is non-critical
      await DashboardErrorHandler.retryWithBackoff(
        () => this.fetchQuickAddProducts({
          page: 0,
          pageSize: 50
        }),
        {
          maxRetries: 2,
          baseDelay: 500
        }
      );
    } catch (error) {
      // Silently handle errors - prefetch is non-critical
      // Don't show user-facing errors for prefetch failures
      console.warn('Prefetch failed (non-critical):', error);
    }
  }
}

// Export singleton instance
let dashboardServiceInstance: DashboardDataService | null = null;

export const getDashboardService = (): DashboardDataService => {
  if (!dashboardServiceInstance) {
    dashboardServiceInstance = new DashboardDataService();
  }
  return dashboardServiceInstance;
};
