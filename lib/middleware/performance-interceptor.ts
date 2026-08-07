/**
 * Performance Interceptor
 * 
 * Middleware to automatically track API call performance and log slow queries.
 */

import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'
import { SupabaseClient } from '@supabase/supabase-js'

// Threshold for slow query logging (in milliseconds)
const SLOW_QUERY_THRESHOLD = 1000

/**
 * Wrap Supabase client to track query performance
 */
export function wrapSupabaseWithPerformanceTracking(
  client: SupabaseClient,
  userId?: string,
  companyId?: string
): SupabaseClient {
  // Store original methods
  const originalFrom = client.from.bind(client)
  const originalRpc = client.rpc.bind(client)

  // Wrap from() method
  client.from = function (table: string) {
    const query = originalFrom(table)
    return wrapQueryBuilder(query, table, userId, companyId)
  }

  // Wrap rpc() method
  const wrappedRpc = async function (fn: string, params?: any, options?: any) {
    const startTime = performance.now()
    
    try {
      const result = await originalRpc(fn, params, options)
      const duration = performance.now() - startTime

      // Track RPC call
      await PerformanceMonitoringService.recordDatabaseQuery(
        `rpc_${fn}`,
        duration,
        {
          function: fn,
          params,
          userId,
          companyId
        }
      )

      // Log if slow
      if (duration > SLOW_QUERY_THRESHOLD) {
        await PerformanceMonitoringService.logSlowQuery({
          query: `RPC: ${fn}`,
          duration_ms: duration,
          operation_type: 'SELECT',
          user_id: userId,
          company_id: companyId
        })
      }

      return result
    } catch (error) {
      const duration = performance.now() - startTime
      
      // Track failed RPC call
      await PerformanceMonitoringService.recordDatabaseQuery(
        `rpc_${fn}_error`,
        duration,
        {
          function: fn,
          params,
          error: error instanceof Error ? error.message : 'Unknown error',
          userId,
          companyId
        }
      )

      throw error
    }
  }
  
  // Type assertion to match Supabase's rpc signature
  client.rpc = wrappedRpc as any

  return client
}

/**
 * Wrap query builder to track performance
 */
function wrapQueryBuilder(query: any, tableName: string, userId?: string, companyId?: string): any {
  const originalThen = query.then?.bind(query)
  
  if (originalThen) {
    query.then = async function (resolve: any, reject: any) {
      const startTime = performance.now()
      const queryString = getQueryString(query)
      const operationType = getOperationType(query)

      try {
        const result = await originalThen(resolve, reject)
        const duration = performance.now() - startTime

        // Track query performance
        await PerformanceMonitoringService.recordDatabaseQuery(
          `${tableName}_${operationType}`,
          duration,
          {
            table: tableName,
            operation: operationType,
            query: queryString,
            rowCount: result?.data?.length || 0,
            userId,
            companyId
          }
        )

        // Log if slow
        if (duration > SLOW_QUERY_THRESHOLD) {
          await PerformanceMonitoringService.logSlowQuery({
            query: queryString || `${operationType} on ${tableName}`,
            duration_ms: duration,
            table_name: tableName,
            operation_type: operationType as any,
            row_count: result?.data?.length || 0,
            user_id: userId,
            company_id: companyId
          })
        }

        return result
      } catch (error) {
        const duration = performance.now() - startTime

        // Track failed query
        await PerformanceMonitoringService.recordDatabaseQuery(
          `${tableName}_${operationType}_error`,
          duration,
          {
            table: tableName,
            operation: operationType,
            query: queryString,
            error: error instanceof Error ? error.message : 'Unknown error',
            userId,
            companyId
          }
        )

        throw error
      }
    }
  }

  return query
}

/**
 * Extract query string from query builder (best effort)
 */
function getQueryString(query: any): string {
  try {
    // Try to get the query string if available
    if (query.url) {
      return query.url.toString()
    }
    return JSON.stringify(query)
  } catch {
    return 'Unknown query'
  }
}

/**
 * Determine operation type from query builder
 */
function getOperationType(query: any): 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' {
  // This is a best-effort approach based on Supabase query builder structure
  if (query.method === 'POST') return 'INSERT'
  if (query.method === 'PATCH') return 'UPDATE'
  if (query.method === 'DELETE') return 'DELETE'
  return 'SELECT'
}

/**
 * Fetch interceptor for tracking API calls
 */
export function createPerformanceFetchInterceptor(
  userId?: string,
  companyId?: string
) {
  const originalFetch = window.fetch

  window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const startTime = performance.now()
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method || 'GET'

    try {
      const response = await originalFetch(input, init)
      const duration = performance.now() - startTime

      // Track API call
      await PerformanceMonitoringService.recordApiCall(
        `${method} ${url}`,
        duration,
        response.status,
        {
          method,
          url,
          userId,
          companyId
        }
      )

      return response
    } catch (error) {
      const duration = performance.now() - startTime

      // Track failed API call
      await PerformanceMonitoringService.recordApiCall(
        `${method} ${url}`,
        duration,
        0,
        {
          method,
          url,
          error: error instanceof Error ? error.message : 'Unknown error',
          userId,
          companyId
        }
      )

      throw error
    }
  }

  // Return cleanup function
  return () => {
    window.fetch = originalFetch
  }
}

/**
 * XMLHttpRequest interceptor for tracking API calls
 */
export function createPerformanceXHRInterceptor(
  userId?: string,
  companyId?: string
) {
  const originalOpen = XMLHttpRequest.prototype.open
  const originalSend = XMLHttpRequest.prototype.send

  XMLHttpRequest.prototype.open = function (method: string, url: string | URL) {
    (this as any)._performanceTracking = {
      method,
      url: url.toString(),
      startTime: 0
    }
    // Call original with proper arguments
    return originalOpen.apply(this, arguments as any)
  }

  XMLHttpRequest.prototype.send = function (...args: any[]) {
    const tracking = (this as any)._performanceTracking
    if (tracking) {
      tracking.startTime = performance.now()

      this.addEventListener('loadend', async () => {
        const duration = performance.now() - tracking.startTime

        await PerformanceMonitoringService.recordApiCall(
          `${tracking.method} ${tracking.url}`,
          duration,
          this.status,
          {
            method: tracking.method,
            url: tracking.url,
            userId,
            companyId
          }
        )
      })
    }

    return originalSend.call(this, ...args)
  }

  // Return cleanup function
  return () => {
    XMLHttpRequest.prototype.open = originalOpen
    XMLHttpRequest.prototype.send = originalSend
  }
}

/**
 * Initialize all performance interceptors
 */
export function initializePerformanceInterceptors(
  userId?: string,
  companyId?: string
) {
  if (typeof window === 'undefined') return () => {}

  const cleanupFetch = createPerformanceFetchInterceptor(userId, companyId)
  const cleanupXHR = createPerformanceXHRInterceptor(userId, companyId)

  return () => {
    cleanupFetch()
    cleanupXHR()
  }
}
