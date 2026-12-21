/**
 * API Layer Usage Examples
 * 
 * This file demonstrates how to use the API layer components
 * in various scenarios.
 */

import {
  getApiClient,
  withInterceptors,
  cache,
  CacheTTL,
  CacheKeyBuilder,
  withRetry,
  getCircuitBreaker
} from './index'

/**
 * Example 1: Simple authenticated request
 */
export async function example1_SimpleRequest() {
  const apiClient = getApiClient()
  
  const products = await apiClient.authenticatedRequest(async (client) => {
    const { data, error } = await client
      .from('erp_products')
      .select('*')
      .limit(10)
    
    if (error) throw error
    return data
  })
  
  return products
}

/**
 * Example 2: Request with caching
 */
export async function example2_CachedRequest(scope: string) {
  const apiClient = getApiClient()
  // Always scope cache keys by tenant/user id.
  const cacheKey = CacheKeyBuilder.list(scope, 'products', 1, 10)
  
  const products = await cache.getOrSet(
    cacheKey,
    async () => {
      return await apiClient.authenticatedRequest(async (client) => {
        const { data, error } = await client
          .from('erp_products')
          .select('*')
          .limit(10)
        
        if (error) throw error
        return data
      })
    },
    CacheTTL.MEDIUM
  )
  
  return products
}

/**
 * Example 3: Request with retry logic
 */
export async function example3_RetryRequest() {
  const apiClient = getApiClient()
  
  const products = await withRetry(
    async () => {
      return await apiClient.authenticatedRequest(async (client) => {
        const { data, error } = await client
          .from('erp_products')
          .select('*')
          .limit(10)
        
        if (error) throw error
        return data
      })
    },
    {
      maxRetries: 3,
      onRetry: (attempt, error) => {
        console.log(`Retry attempt ${attempt}:`, error)
      }
    }
  )
  
  return products
}

/**
 * Example 4: Request with interceptors
 */
export async function example4_InterceptedRequest() {
  const apiClient = getApiClient()
  
  const products = await withInterceptors(
    'GET',
    '/products',
    async () => {
      return await apiClient.authenticatedRequest(async (client) => {
        const { data, error } = await client
          .from('erp_products')
          .select('*')
          .limit(10)
        
        if (error) throw error
        return data
      })
    },
    { limit: 10 }
  )
  
  return products
}

/**
 * Example 5: Complete robust request (all features combined)
 */
export async function example5_RobustRequest(scope: string, filters?: { status?: string }) {
  const apiClient = getApiClient()
  const cacheKey = CacheKeyBuilder.query(scope, 'products', filters)
  
  return await cache.getOrSet(
    cacheKey,
    async () => {
      return await withRetry(async () => {
        return await withInterceptors(
          'GET',
          '/products',
          async () => {
            return await apiClient.authenticatedRequest(async (client) => {
              let query = client
                .from('erp_products')
                .select('*')
              
              if (filters?.status) {
                query = query.eq('status', filters.status)
              }
              
              const { data, error } = await query
              
              if (error) throw error
              return data
            })
          },
          filters
        )
      })
    },
    CacheTTL.MEDIUM
  )
}

/**
 * Example 6: Mutation with cache invalidation
 */
export async function example6_MutationWithCacheInvalidation(productData: any) {
  const apiClient = getApiClient()
  
  const newProduct = await withRetry(async () => {
    return await withInterceptors(
      'POST',
      '/products',
      async () => {
        return await apiClient.authenticatedRequest(async (client) => {
          const { data, error } = await client
            .from('erp_products')
            .insert(productData)
            .select()
            .single()
          
          if (error) throw error
          return data
        })
      },
      productData
    )
  })
  
  // Invalidate all product-related cache entries
  cache.invalidatePattern(/^products:/)
  
  return newProduct
}

/**
 * Example 7: Circuit breaker pattern
 */
export async function example7_CircuitBreaker() {
  const apiClient = getApiClient()
  const breaker = getCircuitBreaker(5, 60000) // 5 failures, 1 minute timeout
  
  try {
    const products = await breaker.execute(async () => {
      return await apiClient.authenticatedRequest(async (client) => {
        const { data, error } = await client
          .from('erp_products')
          .select('*')
          .limit(10)
        
        if (error) throw error
        return data
      })
    })
    
    return products
  } catch (error) {
    const state = breaker.getState()
    console.log('Circuit breaker state:', state)
    throw error
  }
}

/**
 * Example 8: Paginated request with caching
 */
export async function example8_PaginatedRequest(scope: string, page: number = 1, limit: number = 20) {
  const apiClient = getApiClient()
  const cacheKey = CacheKeyBuilder.list(scope, 'products', page, limit)
  
  return await cache.getOrSet(
    cacheKey,
    async () => {
      return await apiClient.authenticatedRequest(async (client) => {
        const from = (page - 1) * limit
        const to = from + limit - 1
        
        const { data, error, count } = await client
          .from('erp_products')
          .select('*', { count: 'exact' })
          .range(from, to)
          .order('created_at', { ascending: false })
        
        if (error) throw error
        
        return {
          data,
          pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
          }
        }
      })
    },
    CacheTTL.SHORT // Shorter TTL for paginated data
  )
}

/**
 * Example 9: Batch operations with retry
 */
export async function example9_BatchOperation(productIds: string[]) {
  const apiClient = getApiClient()
  
  return await withRetry(async () => {
    return await apiClient.authenticatedRequest(async (client) => {
      const { data, error } = await client
        .from('erp_products')
        .select('*')
        .in('id', productIds)
      
      if (error) throw error
      return data
    })
  })
}

/**
 * Example 10: Connection validation
 */
export async function example10_ValidateConnection() {
  const apiClient = getApiClient()
  const status = await apiClient.validateConnection()
  
  console.log('Connection status:', status)
  // {
  //   success: true,
  //   message: 'Successfully connected to Supabase',
  //   latency: 45,
  //   serverTime: '2025-10-10T...'
  // }
  
  return status
}

/**
 * Example 11: Cache statistics monitoring
 */
export function example11_CacheStats() {
  const stats = cache.getStats()
  
  console.log('Cache Statistics:')
  console.log('- Hits:', stats.hits)
  console.log('- Misses:', stats.misses)
  console.log('- Size:', stats.size)
  console.log('- Hit Rate:', (stats.hitRate * 100).toFixed(2) + '%')
  
  return stats
}

/**
 * Example 12: Manual cache management
 */
export function example12_ManualCacheManagement() {
  // Set cache entry
  cache.set('my-key', { data: 'value' }, CacheTTL.HOUR)
  
  // Get cache entry
  const value = cache.get('my-key')
  
  // Check if exists
  const exists = cache.has('my-key')
  
  // Invalidate specific key
  cache.invalidate('my-key')
  
  // Invalidate by pattern
  cache.invalidatePattern(/^products:/)
  
  // Clear all cache
  cache.clear()
  
  // Manual cleanup of expired entries
  const removed = cache.cleanup()
  console.log('Removed expired entries:', removed)
}
