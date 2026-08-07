/**
 * API Layer Foundation
 * 
 * Central export point for all API layer components
 */

// Client exports
export {
  createClient,
  createServerClient,
  ApiClient,
  getApiClient,
  getServerApiClient,
  authenticatedRequest,
  validateConnection
} from './client'

// Interceptor exports
export {
  RequestInterceptor,
  ResponseInterceptor,
  getRequestInterceptor,
  getResponseInterceptor,
  withInterceptors
} from './interceptors'

export type {
  RequestInterceptorConfig,
  ResponseInterceptorConfig,
  RequestContext
} from './interceptors'

// Cache exports
export {
  ApiCache,
  CacheKeyBuilder,
  CacheTTL,
  getCache,
  cache
} from './cache'

export type {
  CacheConfig,
  CacheStats
} from './cache'

// Retry exports
export {
  RetryManager,
  CircuitBreaker,
  withRetry,
  Retry,
  getRetryManager,
  getCircuitBreaker
} from './retry'

export type {
  RetryConfig,
  RetryContext
} from './retry'
