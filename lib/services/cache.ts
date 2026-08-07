// @ts-nocheck
/**
 * Cache Service
 * 
 * Provides caching utilities for the ERP system including:
 * - React Query configuration
 * - Cache invalidation strategies
 * - Cache warming for common queries
 * - Stale-while-revalidate patterns
 * - Cache monitoring and metrics
 */

// Optional import - only used if @tanstack/react-query is installed
// Type only import to avoid runtime errors if package is missing
type QueryClient = any
type QueryKey = any
type UseQueryOptions<T> = any

// Try to import react-query if available, otherwise use type-only
let QueryClientClass: any
let reactQueryAvailable = false
try {
  const reactQuery = require('@tanstack/react-query')
  QueryClientClass = reactQuery.QueryClient
  reactQueryAvailable = true
} catch {
  // React Query not installed, using fallback
  QueryClientClass = class QueryClient {}
  reactQueryAvailable = false
}

// Cache configuration constants
export const CACHE_CONFIG = {
  // Default stale times for different data types
  STALE_TIME: {
    STATIC: 1000 * 60 * 60, // 1 hour - for rarely changing data (settings, roles)
    REFERENCE: 1000 * 60 * 30, // 30 minutes - for reference data (products, customers)
    TRANSACTIONAL: 1000 * 60 * 5, // 5 minutes - for transactional data (orders, inventory)
    REALTIME: 1000 * 30, // 30 seconds - for real-time data (notifications, dashboard)
  },
  // Cache time - how long to keep unused data in cache
  CACHE_TIME: 1000 * 60 * 60 * 24, // 24 hours
  // Retry configuration
  RETRY: {
    attempts: 3,
    delay: (attemptIndex: number) => Math.min(1000 * 2 ** attemptIndex, 30000),
  },
}

// Cache key factories for consistent cache key generation
export const cacheKeys = {
  // Company related
  companies: ['companies'] as const,
  company: (id: string) => ['companies', id] as const,
  companySettings: (id: string) => ['companies', id, 'settings'] as const,
  
  // Warehouse related
  warehouses: (companyId: string) => ['warehouses', companyId] as const,
  warehouse: (id: string) => ['warehouses', id] as const,
  
  // Product related
  products: (companyId: string, filters?: any) => 
    ['products', companyId, filters] as const,
  product: (id: string) => ['products', id] as const,
  productCategories: (companyId: string) => ['product-categories', companyId] as const,
  
  // Inventory related
  inventory: (companyId: string, warehouseId?: string) => 
    ['inventory', companyId, warehouseId] as const,
  inventoryTransactions: (companyId: string, filters?: any) => 
    ['inventory-transactions', companyId, filters] as const,
  
  // Customer related
  customers: (companyId: string, filters?: any) => 
    ['customers', companyId, filters] as const,
  customer: (id: string) => ['customers', id] as const,
  
  // Supplier related
  suppliers: (companyId: string, filters?: any) => 
    ['suppliers', companyId, filters] as const,
  supplier: (id: string) => ['suppliers', id] as const,
  
  // Order related
  salesOrders: (companyId: string, filters?: any) => 
    ['sales-orders', companyId, filters] as const,
  salesOrder: (id: string) => ['sales-orders', id] as const,
  purchaseOrders: (companyId: string, filters?: any) => 
    ['purchase-orders', companyId, filters] as const,
  purchaseOrder: (id: string) => ['purchase-orders', id] as const,
  
  // Financial related
  accounts: (companyId: string) => ['accounts', companyId] as const,
  invoices: (companyId: string, filters?: any) => 
    ['invoices', companyId, filters] as const,
  invoice: (id: string) => ['invoices', id] as const,
  
  // Dashboard and analytics
  dashboard: (type: string, companyId: string, period?: string) => 
    ['dashboard', type, companyId, period] as const,
  analytics: (type: string, companyId: string, filters?: any) => 
    ['analytics', type, companyId, filters] as const,
  
  // Settings and configuration
  settings: (companyId: string) => ['settings', companyId] as const,
  roles: ['roles'] as const,
  permissions: ['permissions'] as const,
  
  // User related
  user: (id: string) => ['user', id] as const,
  userPermissions: (id: string) => ['user', id, 'permissions'] as const,
}

// Create and configure the query client
export function createQueryClient() {
  if (!reactQueryAvailable) {
    // Return a mock QueryClient if react-query is not installed
    return {
      invalidateQueries: async () => {},
      setQueryData: async () => {},
      getQueryData: () => null,
      clear: async () => {},
      getQueryCache: () => ({ getAll: () => [] }),
    } as any
  }
  return new QueryClientClass({
    defaultOptions: {
      queries: {
        staleTime: CACHE_CONFIG.STALE_TIME.TRANSACTIONAL,
        gcTime: CACHE_CONFIG.CACHE_TIME, // renamed from cacheTime in v5
        retry: CACHE_CONFIG.RETRY.attempts,
        retryDelay: CACHE_CONFIG.RETRY.delay,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        // Enable stale-while-revalidate pattern
        refetchOnMount: true,
      },
      mutations: {
        retry: 1,
      },
    },
  })
}

// Cache invalidation utilities
export class CacheInvalidator {
  constructor(private queryClient: QueryClient) {}

  /**
   * Invalidate all queries matching a key pattern
   */
  async invalidate(queryKey: QueryKey) {
    await this.queryClient.invalidateQueries({ queryKey })
  }

  /**
   * Invalidate product-related caches
   */
  async invalidateProducts(companyId: string, productId?: string) {
    if (productId) {
      await this.invalidate(cacheKeys.product(productId))
    }
    await this.invalidate(cacheKeys.products(companyId))
    await this.invalidate(cacheKeys.inventory(companyId))
  }

  /**
   * Invalidate inventory-related caches
   */
  async invalidateInventory(companyId: string, warehouseId?: string) {
    await this.invalidate(cacheKeys.inventory(companyId, warehouseId))
    await this.invalidate(cacheKeys.inventoryTransactions(companyId))
    await this.invalidate(cacheKeys.dashboard('inventory', companyId))
  }

  /**
   * Invalidate order-related caches
   */
  async invalidateSalesOrders(companyId: string, orderId?: string) {
    if (orderId) {
      await this.invalidate(cacheKeys.salesOrder(orderId))
    }
    await this.invalidate(cacheKeys.salesOrders(companyId))
    await this.invalidate(cacheKeys.dashboard('sales', companyId))
    await this.invalidate(cacheKeys.analytics('sales', companyId))
  }

  /**
   * Invalidate purchase order-related caches
   */
  async invalidatePurchaseOrders(companyId: string, orderId?: string) {
    if (orderId) {
      await this.invalidate(cacheKeys.purchaseOrder(orderId))
    }
    await this.invalidate(cacheKeys.purchaseOrders(companyId))
    await this.invalidate(cacheKeys.inventory(companyId))
  }

  /**
   * Invalidate customer-related caches
   */
  async invalidateCustomers(companyId: string, customerId?: string) {
    if (customerId) {
      await this.invalidate(cacheKeys.customer(customerId))
    }
    await this.invalidate(cacheKeys.customers(companyId))
  }

  /**
   * Invalidate supplier-related caches
   */
  async invalidateSuppliers(companyId: string, supplierId?: string) {
    if (supplierId) {
      await this.invalidate(cacheKeys.supplier(supplierId))
    }
    await this.invalidate(cacheKeys.suppliers(companyId))
  }

  /**
   * Invalidate financial-related caches
   */
  async invalidateFinancial(companyId: string) {
    await this.invalidate(cacheKeys.accounts(companyId))
    await this.invalidate(cacheKeys.invoices(companyId))
    await this.invalidate(cacheKeys.dashboard('financial', companyId))
    await this.invalidate(cacheKeys.analytics('financial', companyId))
  }

  /**
   * Invalidate all dashboard caches
   */
  async invalidateDashboards(companyId: string) {
    await this.invalidate(['dashboard', companyId])
    await this.invalidate(['analytics', companyId])
  }

  /**
   * Clear all caches (use sparingly)
   */
  async clearAll() {
    await this.queryClient.clear()
  }
}

// Cache warming utilities
export class CacheWarmer {
  constructor(private queryClient: QueryClient) {}

  /**
   * Prefetch common queries for a company
   */
  async warmCompanyCache(companyId: string, userId: string) {
    const prefetchPromises = [
      // Prefetch company settings
      this.queryClient.prefetchQuery({
        queryKey: cacheKeys.companySettings(companyId),
        staleTime: CACHE_CONFIG.STALE_TIME.STATIC,
      }),
      
      // Prefetch warehouses
      this.queryClient.prefetchQuery({
        queryKey: cacheKeys.warehouses(companyId),
        staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      }),
      
      // Prefetch product categories
      this.queryClient.prefetchQuery({
        queryKey: cacheKeys.productCategories(companyId),
        staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE,
      }),
      
      // Prefetch user permissions
      this.queryClient.prefetchQuery({
        queryKey: cacheKeys.userPermissions(userId),
        staleTime: CACHE_CONFIG.STALE_TIME.STATIC,
      }),
      
      // Prefetch roles
      this.queryClient.prefetchQuery({
        queryKey: cacheKeys.roles,
        staleTime: CACHE_CONFIG.STALE_TIME.STATIC,
      }),
    ]

    await Promise.allSettled(prefetchPromises)
  }

  /**
   * Prefetch dashboard data
   */
  async warmDashboardCache(companyId: string, dashboardType: string) {
    await this.queryClient.prefetchQuery({
      queryKey: cacheKeys.dashboard(dashboardType, companyId),
      staleTime: CACHE_CONFIG.STALE_TIME.REALTIME,
    })
  }

  /**
   * Prefetch list data with pagination
   */
  async warmListCache(queryKey: QueryKey, pages: number = 3) {
    const prefetchPromises = []
    for (let page = 1; page <= pages; page++) {
      prefetchPromises.push(
        this.queryClient.prefetchQuery({
          queryKey: [...queryKey, { page }],
          staleTime: CACHE_CONFIG.STALE_TIME.TRANSACTIONAL,
        })
      )
    }
    await Promise.allSettled(prefetchPromises)
  }
}

// Cache monitoring utilities
export class CacheMonitor {
  constructor(private queryClient: QueryClient) {}

  /**
   * Get cache statistics
   */
  getCacheStats() {
    const cache = this.queryClient.getQueryCache()
    const queries = cache.getAll()

    const stats = {
      totalQueries: queries.length,
      activeQueries: queries.filter(q => q.getObserversCount() > 0).length,
      staleQueries: queries.filter(q => q.isStale()).length,
      fetchingQueries: queries.filter(q => q.state.isFetching).length,
      errorQueries: queries.filter(q => q.state.status === 'error').length,
      cacheSize: this.estimateCacheSize(queries),
    }

    return stats
  }

  /**
   * Estimate cache size in bytes
   */
  private estimateCacheSize(queries: any[]): number {
    let size = 0
    queries.forEach(query => {
      try {
        const data = query.state.data
        if (data) {
          size += JSON.stringify(data).length
        }
      } catch (e) {
        // Skip if data can't be stringified
      }
    })
    return size
  }

  /**
   * Get queries by status
   */
  getQueriesByStatus() {
    const cache = this.queryClient.getQueryCache()
    const queries = cache.getAll()

    return {
      success: queries.filter(q => q.state.status === 'success'),
      error: queries.filter(q => q.state.status === 'error'),
      loading: queries.filter(q => q.state.status === 'loading'),
    }
  }

  /**
   * Log cache statistics to console
   */
  logCacheStats() {
    const stats = this.getCacheStats()
    console.group('🗄️ Cache Statistics')
    console.log('Total Queries:', stats.totalQueries)
    console.log('Active Queries:', stats.activeQueries)
    console.log('Stale Queries:', stats.staleQueries)
    console.log('Fetching Queries:', stats.fetchingQueries)
    console.log('Error Queries:', stats.errorQueries)
    console.log('Estimated Cache Size:', `${(stats.cacheSize / 1024).toFixed(2)} KB`)
    console.groupEnd()
  }

  /**
   * Clear stale queries
   */
  async clearStaleQueries() {
    const cache = this.queryClient.getQueryCache()
    const staleQueries = cache.getAll().filter(q => q.isStale())
    
    for (const query of staleQueries) {
      await this.queryClient.invalidateQueries({ queryKey: query.queryKey })
    }
  }
}

// Export singleton instances
let queryClient: QueryClient | null = null
let cacheInvalidator: CacheInvalidator | null = null
let cacheWarmer: CacheWarmer | null = null
let cacheMonitor: CacheMonitor | null = null

export function getQueryClient(): QueryClient {
  if (!queryClient) {
    queryClient = createQueryClient()
  }
  return queryClient
}

export function getCacheInvalidator(): CacheInvalidator {
  if (!cacheInvalidator) {
    cacheInvalidator = new CacheInvalidator(getQueryClient())
  }
  return cacheInvalidator
}

export function getCacheWarmer(): CacheWarmer {
  if (!cacheWarmer) {
    cacheWarmer = new CacheWarmer(getQueryClient())
  }
  return cacheWarmer
}

export function getCacheMonitor(): CacheMonitor {
  if (!cacheMonitor) {
    cacheMonitor = new CacheMonitor(getQueryClient())
  }
  return cacheMonitor
}
