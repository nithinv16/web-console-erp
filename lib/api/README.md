# API Layer Foundation

This directory contains the foundational API layer for the ERP system, providing a robust, scalable, and maintainable interface for all API interactions.

## Overview

The API layer provides:
- **Configured Supabase clients** for both client-side and server-side usage
- **Request/Response interceptors** for logging and error handling
- **Client-side caching** with TTL-based invalidation
- **Automatic retry logic** with exponential backoff
- **Circuit breaker pattern** for preventing cascading failures

## Components

### 1. Client (`client.ts`)

Provides configured Supabase clients with enhanced functionality.

#### Usage

```typescript
import { getApiClient, createClient } from '@/lib/api/client'

// Get singleton instance
const apiClient = getApiClient()

// Execute authenticated request
const data = await apiClient.authenticatedRequest(async (client) => {
  const { data, error } = await client
    .from('products')
    .select('*')
  
  if (error) throw error
  return data
})

// Validate connection
const status = await apiClient.validateConnection()
console.log(status) // { success: true, latency: 45, serverTime: '...' }
```

#### Server-Side Usage

```typescript
import { getServerApiClient } from '@/lib/api/client'

// In Server Components or API routes
const apiClient = getServerApiClient()
const data = await apiClient.authenticatedRequest(async (client) => {
  // Your query here
})
```

### 2. Interceptors (`interceptors.ts`)

Handles request/response logging, timing, and error transformation.

#### Usage

```typescript
import { withInterceptors } from '@/lib/api/interceptors'

// Wrap API calls with interceptors
const products = await withInterceptors(
  'GET',
  '/products',
  async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
    
    if (error) throw error
    return data
  },
  { filters: { status: 'active' } } // Optional params for logging
)
```

#### Features

- **Request logging**: Logs all outgoing requests with sanitized parameters
- **Response timing**: Tracks and logs request duration
- **Error transformation**: Converts Supabase errors to standardized ApiError format
- **Sensitive data redaction**: Automatically removes passwords, tokens, etc. from logs

### 3. Cache (`cache.ts`)

Provides client-side caching with TTL-based expiration.

#### Basic Usage

```typescript
import { cache, CacheTTL, CacheKeyBuilder } from '@/lib/api/cache'

// Simple get/set
cache.set('products:list', products, CacheTTL.MEDIUM)
const cached = cache.get('products:list')

// Get or set pattern
const products = await cache.getOrSet(
  'products:active',
  async () => {
    // Fetch from API
    return await fetchProducts()
  },
  CacheTTL.MEDIUM
)

// Build cache keys
const key = CacheKeyBuilder.query('products', { status: 'active' })
const recordKey = CacheKeyBuilder.record('products', 123)
```

#### Cache Invalidation

```typescript
// Invalidate specific key
cache.invalidate('products:list')

// Invalidate by pattern
cache.invalidatePattern(/^products:/)

// Clear all cache
cache.clear()
```

#### Cache Statistics

```typescript
const stats = cache.getStats()
console.log(stats)
// {
//   hits: 150,
//   misses: 50,
//   size: 45,
//   hitRate: 0.75
// }
```

#### Predefined TTL Values

```typescript
CacheTTL.SHORT   // 1 minute
CacheTTL.MEDIUM  // 5 minutes
CacheTTL.LONG    // 15 minutes
CacheTTL.HOUR    // 1 hour
CacheTTL.DAY     // 24 hours
CacheTTL.NONE    // No caching
```

### 4. Retry (`retry.ts`)

Implements automatic retry logic with exponential backoff.

#### Basic Usage

```typescript
import { withRetry } from '@/lib/api/retry'

// Retry with default config (3 retries, exponential backoff)
const data = await withRetry(async () => {
  const { data, error } = await supabase
    .from('products')
    .select('*')
  
  if (error) throw error
  return data
})

// Custom retry config
const data = await withRetry(
  async () => {
    // Your API call
  },
  {
    maxRetries: 5,
    initialDelay: 2000,
    maxDelay: 60000,
    onRetry: (attempt, error) => {
      console.log(`Retry attempt ${attempt}:`, error)
    }
  }
)
```

#### Retry Decorator

```typescript
import { Retry } from '@/lib/api/retry'

class ProductService {
  @Retry({ maxRetries: 3 })
  async getProducts() {
    // This method will automatically retry on failure
    const { data, error } = await supabase
      .from('products')
      .select('*')
    
    if (error) throw error
    return data
  }
}
```

#### Circuit Breaker

Prevents cascading failures by opening the circuit after repeated failures.

```typescript
import { getCircuitBreaker } from '@/lib/api/retry'

const breaker = getCircuitBreaker(5, 60000) // 5 failures, 1 minute timeout

const data = await breaker.execute(async () => {
  // Your API call
  return await fetchData()
})

// Check circuit state
const state = breaker.getState()
console.log(state) // { state: 'closed', failures: 0 }
```

## Complete Example

Here's a complete example combining all components:

```typescript
import { 
  getApiClient, 
  withInterceptors, 
  cache, 
  CacheTTL, 
  CacheKeyBuilder,
  withRetry 
} from '@/lib/api'

async function getProducts(filters?: { status?: string }) {
  const apiClient = getApiClient()
  
  // Build cache key
  const cacheKey = CacheKeyBuilder.query('products', filters)
  
  // Try to get from cache
  return await cache.getOrSet(
    cacheKey,
    async () => {
      // Execute with retry logic
      return await withRetry(async () => {
        // Execute with interceptors
        return await withInterceptors(
          'GET',
          '/products',
          async () => {
            // Execute authenticated request
            return await apiClient.authenticatedRequest(async (client) => {
              const query = client.from('products').select('*')
              
              if (filters?.status) {
                query.eq('status', filters.status)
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

// Usage
const products = await getProducts({ status: 'active' })
```

## Service Integration

For use in service classes (recommended pattern):

```typescript
import { BaseService } from '@/lib/services/base'
import { withRetry, cache, CacheTTL } from '@/lib/api'

export class ProductService extends BaseService<Product> {
  constructor() {
    super('erp_products')
  }

  async getActiveProducts() {
    const cacheKey = 'products:active'
    
    return await cache.getOrSet(
      cacheKey,
      async () => {
        return await withRetry(async () => {
          return await this.query()
            .eq('status', 'active')
            .order('name')
        })
      },
      CacheTTL.MEDIUM
    )
  }

  async createProduct(product: Partial<Product>) {
    const result = await withRetry(async () => {
      return await this.create(product)
    })
    
    // Invalidate cache after mutation
    cache.invalidatePattern(/^products:/)
    
    return result
  }
}
```

## Configuration

### Environment Variables

The API layer uses standard Supabase environment variables:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### Default Configurations

#### Cache
- Default TTL: 5 minutes
- Max size: 100 entries
- Auto cleanup: Every 5 minutes

#### Retry
- Max retries: 3
- Initial delay: 1 second
- Max delay: 30 seconds
- Backoff multiplier: 2x

#### Circuit Breaker
- Failure threshold: 5
- Timeout: 1 minute

## Best Practices

1. **Use caching for read-heavy operations**
   ```typescript
   // Good: Cache frequently accessed data
   const products = await cache.getOrSet(key, fetchFn, CacheTTL.MEDIUM)
   ```

2. **Invalidate cache after mutations**
   ```typescript
   // After create/update/delete
   cache.invalidatePattern(/^products:/)
   ```

3. **Use retry for transient failures**
   ```typescript
   // Good: Retry network-related operations
   const data = await withRetry(fetchFn)
   ```

4. **Don't retry user errors**
   ```typescript
   // Bad: Don't retry validation errors
   // The retry logic automatically skips non-retryable errors
   ```

5. **Use interceptors for consistent logging**
   ```typescript
   // Good: Wrap all API calls
   const data = await withInterceptors('GET', '/resource', fetchFn)
   ```

6. **Combine patterns for robust operations**
   ```typescript
   // Best: Use cache + retry + interceptors
   const data = await cache.getOrSet(
     key,
     () => withRetry(() => withInterceptors('GET', '/resource', fetchFn)),
     CacheTTL.MEDIUM
   )
   ```

## Error Handling

All API errors are transformed into standardized `ApiError` format:

```typescript
interface ApiError {
  code: ErrorCode
  message: string
  details?: Record<string, any>
  timestamp: string
}
```

Error codes:
- `VALIDATION_ERROR`: Invalid input data
- `AUTHENTICATION_ERROR`: Auth failure
- `AUTHORIZATION_ERROR`: Permission denied
- `NOT_FOUND`: Resource not found
- `CONFLICT`: Duplicate or constraint violation
- `DATABASE_ERROR`: Database operation failed
- `EXTERNAL_SERVICE_ERROR`: External service failure
- `INTERNAL_ERROR`: Unexpected error

## Testing

```typescript
import { ApiCache, RetryManager } from '@/lib/api'

describe('API Cache', () => {
  it('should cache and retrieve data', () => {
    const cache = new ApiCache()
    cache.set('test', { data: 'value' })
    const result = cache.get('test')
    expect(result).toEqual({ data: 'value' })
  })
})

describe('Retry Manager', () => {
  it('should retry failed requests', async () => {
    const manager = new RetryManager({ maxRetries: 3 })
    let attempts = 0
    
    const result = await manager.execute(async () => {
      attempts++
      if (attempts < 3) throw new Error('Fail')
      return 'success'
    })
    
    expect(result).toBe('success')
    expect(attempts).toBe(3)
  })
})
```

## Performance Considerations

- **Cache size**: Monitor cache size and adjust `maxSize` if needed
- **TTL values**: Use shorter TTLs for frequently changing data
- **Retry delays**: Adjust delays based on your API's rate limits
- **Circuit breaker**: Tune threshold based on acceptable failure rate

## Monitoring

```typescript
// Cache statistics
const cacheStats = cache.getStats()
console.log('Cache hit rate:', cacheStats.hitRate)

// Circuit breaker state
const breakerState = breaker.getState()
console.log('Circuit state:', breakerState.state)
```

## Requirements Satisfied

This implementation satisfies the following requirements:

- **1.1**: Core system foundation with robust API layer
- **14.1**: RESTful API endpoints support
- **14.2**: API authentication and security
- **16.1**: Performance optimization with caching and retry logic
