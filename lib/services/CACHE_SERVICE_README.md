# Cache Service Documentation

## Overview

The Cache Service provides a comprehensive caching layer for the ERP system using React Query (TanStack Query). It implements intelligent caching strategies, automatic invalidation, cache warming, and monitoring capabilities.

## Features

- ✅ **React Query Integration** - Powerful server state management
- ✅ **Smart Cache Keys** - Consistent key generation with factory functions
- ✅ **Automatic Invalidation** - Related caches invalidated on mutations
- ✅ **Cache Warming** - Prefetch common queries for better performance
- ✅ **Stale-While-Revalidate** - Show cached data while fetching fresh data
- ✅ **Cache Monitoring** - Real-time statistics and health metrics
- ✅ **Optimistic Updates** - Instant UI updates with rollback on error
- ✅ **Retry Logic** - Automatic retry with exponential backoff
- ✅ **Development Tools** - React Query Devtools integration

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Application Layer                        │
│  (Components using useProducts, useCustomers, etc.)         │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    React Query Hooks                         │
│  (hooks/useCache.ts - Custom hooks with caching)            │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                     Cache Service                            │
│  (lib/services/cache.ts - Core caching logic)               │
│  • Cache Keys Factory                                        │
│  • Cache Invalidator                                         │
│  • Cache Warmer                                              │
│  • Cache Monitor                                             │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    React Query Client                        │
│  (Query cache, mutation cache, default options)             │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      Supabase API                            │
│  (Database queries, real-time subscriptions)                │
└─────────────────────────────────────────────────────────────┘
```

## Components

### 1. Cache Configuration

Defines stale times and cache behavior for different data types:

```typescript
CACHE_CONFIG = {
  STALE_TIME: {
    STATIC: 1 hour,      // Settings, roles, permissions
    REFERENCE: 30 min,   // Products, customers, suppliers
    TRANSACTIONAL: 5 min, // Orders, inventory
    REALTIME: 30 sec,    // Notifications, dashboards
  },
  CACHE_TIME: 24 hours,
  RETRY: {
    attempts: 3,
    delay: exponential backoff
  }
}
```

### 2. Cache Keys Factory

Generates consistent cache keys for all queries:

```typescript
cacheKeys = {
  // Company
  company: (id) => ['companies', id],
  companySettings: (id) => ['companies', id, 'settings'],
  
  // Products
  products: (companyId, filters) => ['products', companyId, filters],
  product: (id) => ['products', id],
  
  // Inventory
  inventory: (companyId, warehouseId) => ['inventory', companyId, warehouseId],
  
  // Orders
  salesOrders: (companyId, filters) => ['sales-orders', companyId, filters],
  purchaseOrders: (companyId, filters) => ['purchase-orders', companyId, filters],
  
  // Dashboard
  dashboard: (type, companyId, period) => ['dashboard', type, companyId, period],
}
```

### 3. Cache Invalidator

Handles cache invalidation with smart related-data invalidation:

```typescript
class CacheInvalidator {
  // Invalidate product caches
  invalidateProducts(companyId, productId?)
  
  // Invalidate inventory caches
  invalidateInventory(companyId, warehouseId?)
  
  // Invalidate order caches
  invalidateSalesOrders(companyId, orderId?)
  invalidatePurchaseOrders(companyId, orderId?)
  
  // Invalidate customer/supplier caches
  invalidateCustomers(companyId, customerId?)
  invalidateSuppliers(companyId, supplierId?)
  
  // Invalidate financial caches
  invalidateFinancial(companyId)
  
  // Invalidate all dashboards
  invalidateDashboards(companyId)
  
  // Clear all caches
  clearAll()
}
```

### 4. Cache Warmer

Prefetches common queries to improve performance:

```typescript
class CacheWarmer {
  // Warm company cache on login
  warmCompanyCache(companyId, userId)
  // Prefetches: settings, warehouses, categories, permissions, roles
  
  // Warm dashboard cache
  warmDashboardCache(companyId, dashboardType)
  
  // Warm list cache with pagination
  warmListCache(queryKey, pages)
}
```

### 5. Cache Monitor

Monitors cache health and provides statistics:

```typescript
class CacheMonitor {
  // Get cache statistics
  getCacheStats() => {
    totalQueries,
    activeQueries,
    staleQueries,
    fetchingQueries,
    errorQueries,
    cacheSize
  }
  
  // Get queries by status
  getQueriesByStatus()
  
  // Log statistics to console
  logCacheStats()
  
  // Clear stale queries
  clearStaleQueries()
}
```

## Usage

### Basic Query

```typescript
import { useProducts } from '@/hooks/useCache'

function ProductList({ companyId }) {
  const { data, isLoading, error, refetch } = useProducts(companyId)
  
  if (isLoading) return <Loading />
  if (error) return <Error message={error.message} />
  
  return <ProductTable products={data} onRefresh={refetch} />
}
```

### Mutation with Cache Invalidation

```typescript
import { useMutation } from '@tanstack/react-query'
import { useInvalidateCache } from '@/hooks/useCache'

function CreateProduct({ companyId }) {
  const { invalidateProducts } = useInvalidateCache()
  
  const mutation = useMutation({
    mutationFn: createProduct,
    onSuccess: (data) => {
      invalidateProducts(companyId, data.id)
      toast.success('Product created')
    },
    onError: (error) => {
      toast.error('Failed to create product')
    }
  })
  
  return <ProductForm onSubmit={mutation.mutate} loading={mutation.isLoading} />
}
```

### Optimistic Update

```typescript
import { useOptimisticUpdate } from '@/hooks/useCache'
import { useMutation } from '@tanstack/react-query'

function UpdateProduct({ productId }) {
  const queryKey = cacheKeys.product(productId)
  const optimistic = useOptimisticUpdate(queryKey, (old, updated) => ({
    ...old,
    ...updated
  }))
  
  const mutation = useMutation({
    mutationFn: updateProduct,
    ...optimistic
  })
  
  return <ProductForm onSubmit={mutation.mutate} />
}
```

### Prefetching

```typescript
import { useQueryClient } from '@tanstack/react-query'
import { cacheKeys } from '@/lib/services/cache'

function ProductListItem({ product }) {
  const queryClient = useQueryClient()
  
  return (
    <ListItem
      onMouseEnter={() => {
        queryClient.prefetchQuery({
          queryKey: cacheKeys.product(product.id),
        })
      }}
    >
      {product.name}
    </ListItem>
  )
}
```

### Cache Warming

```typescript
import { getCacheWarmer } from '@/lib/services/cache'

async function onUserLogin(companyId, userId) {
  const warmer = getCacheWarmer()
  
  // Prefetch common data
  await warmer.warmCompanyCache(companyId, userId)
  
  // Prefetch dashboard
  await warmer.warmDashboardCache(companyId, 'executive')
}
```

### Cache Monitoring

```typescript
import { getCacheMonitor } from '@/lib/services/cache'

function CacheStats() {
  const monitor = getCacheMonitor()
  const stats = monitor.getCacheStats()
  
  return (
    <div>
      <p>Total Queries: {stats.totalQueries}</p>
      <p>Active: {stats.activeQueries}</p>
      <p>Stale: {stats.staleQueries}</p>
      <p>Cache Size: {(stats.cacheSize / 1024).toFixed(2)} KB</p>
    </div>
  )
}
```

## Cache Invalidation Strategies

### Single Item Update

```typescript
// Update product
await updateProduct(productId, data)
invalidateProducts(companyId, productId)
// Invalidates:
// - cacheKeys.product(productId)
// - cacheKeys.products(companyId)
// - cacheKeys.inventory(companyId)
```

### List Update

```typescript
// Create customer
await createCustomer(data)
invalidateCustomers(companyId)
// Invalidates:
// - cacheKeys.customers(companyId)
```

### Related Data Update

```typescript
// Create sales order
await createSalesOrder(data)
invalidateSalesOrders(companyId, orderId)
// Invalidates:
// - cacheKeys.salesOrder(orderId)
// - cacheKeys.salesOrders(companyId)
// - cacheKeys.inventory(companyId) // Stock reserved
// - cacheKeys.dashboard('sales', companyId)
// - cacheKeys.analytics('sales', companyId)
```

### Cascade Invalidation

```typescript
// Receive goods
await receiveGoods(purchaseOrderId, data)
invalidatePurchaseOrders(companyId, purchaseOrderId)
invalidateInventory(companyId, warehouseId)
invalidateSuppliers(companyId, supplierId)
invalidateDashboards(companyId)
```

## Performance Optimization

### 1. Stale-While-Revalidate

Data is returned from cache immediately while fresh data is fetched in the background:

```typescript
{
  staleTime: 5 * 60 * 1000, // Consider fresh for 5 minutes
  refetchOnMount: 'always',  // Always check for updates
  refetchOnWindowFocus: false, // Don't refetch on window focus
  refetchOnReconnect: true,  // Refetch on reconnect
}
```

### 2. Automatic Retry

Failed queries are automatically retried with exponential backoff:

```typescript
{
  retry: 3,
  retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000)
  // Delays: 1s, 2s, 4s (max 30s)
}
```

### 3. Cache Deduplication

Multiple components requesting the same data trigger only one API call:

```typescript
// Both components use the same query
<ProductList companyId="123" />
<ProductCount companyId="123" />
// Only one API call is made
```

### 4. Pagination Support

Efficient pagination with prefetching:

```typescript
// Current page cached
const { data } = useProducts(companyId, { page: 1 })

// Prefetch next page
queryClient.prefetchQuery({
  queryKey: cacheKeys.products(companyId, { page: 2 })
})
```

## Monitoring and Debugging

### React Query Devtools

Available in development mode at bottom-right corner:

- View all queries and their state
- Inspect query data
- Manually refetch queries
- Clear cache
- View query timeline

### Cache Monitor Dashboard

Access at `/settings/cache-monitor`:

- Total queries in cache
- Active queries (in use)
- Stale queries (need refresh)
- Fetching queries (in progress)
- Error queries (failed)
- Cache size in KB
- Health score

### Console Logging

```typescript
import { getCacheMonitor } from '@/lib/services/cache'

const monitor = getCacheMonitor()
monitor.logCacheStats()
// Logs:
// 🗄️ Cache Statistics
// Total Queries: 45
// Active Queries: 12
// Stale Queries: 3
// Fetching Queries: 1
// Error Queries: 0
// Estimated Cache Size: 234.56 KB
```

## Best Practices

### 1. Use Consistent Cache Keys

Always use the cache key factory:

```typescript
// ✅ Good
const queryKey = cacheKeys.products(companyId, filters)

// ❌ Bad
const queryKey = ['products', companyId, filters]
```

### 2. Invalidate Related Caches

When updating data, invalidate all related caches:

```typescript
// ✅ Good
await createSalesOrder(data)
invalidateSalesOrders(companyId, orderId)
invalidateInventory(companyId) // Stock reserved
invalidateDashboards(companyId) // Update metrics

// ❌ Bad
await createSalesOrder(data)
invalidateSalesOrders(companyId, orderId)
// Missing inventory and dashboard invalidation
```

### 3. Use Appropriate Stale Times

Match stale time to data volatility:

```typescript
// ✅ Good
useQuery({
  queryKey: cacheKeys.settings(companyId),
  staleTime: CACHE_CONFIG.STALE_TIME.STATIC, // 1 hour
})

useQuery({
  queryKey: cacheKeys.dashboard('sales', companyId),
  staleTime: CACHE_CONFIG.STALE_TIME.REALTIME, // 30 seconds
})

// ❌ Bad
useQuery({
  queryKey: cacheKeys.dashboard('sales', companyId),
  staleTime: CACHE_CONFIG.STALE_TIME.STATIC, // Too long for real-time data
})
```

### 4. Implement Optimistic Updates

For better UX, update UI immediately:

```typescript
// ✅ Good
const mutation = useMutation({
  mutationFn: updateProduct,
  onMutate: async (newData) => {
    await queryClient.cancelQueries({ queryKey })
    const previous = queryClient.getQueryData(queryKey)
    queryClient.setQueryData(queryKey, newData)
    return { previous }
  },
  onError: (err, newData, context) => {
    queryClient.setQueryData(queryKey, context.previous)
  },
})

// ❌ Bad
const mutation = useMutation({
  mutationFn: updateProduct,
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey })
    // UI waits for refetch
  },
})
```

### 5. Prefetch on User Intent

Improve perceived performance:

```typescript
// ✅ Good
<Button
  onMouseEnter={() => {
    queryClient.prefetchQuery({
      queryKey: cacheKeys.product(productId),
    })
  }}
>
  View Details
</Button>

// ❌ Bad
<Button onClick={() => navigate(`/products/${productId}`)}>
  View Details
</Button>
// No prefetching, user waits for data
```

## Troubleshooting

### Issue: Cache Not Updating

**Symptoms:** Old data displayed after mutation

**Solution:**
```typescript
// Ensure invalidation is called
onSuccess: () => {
  invalidateProducts(companyId, productId)
}
```

### Issue: Too Many API Calls

**Symptoms:** Network tab shows repeated requests

**Solution:**
```typescript
// Increase stale time
staleTime: CACHE_CONFIG.STALE_TIME.REFERENCE // 30 minutes
```

### Issue: Stale Data

**Symptoms:** Data is outdated

**Solution:**
```typescript
// Reduce stale time or add refetch interval
staleTime: CACHE_CONFIG.STALE_TIME.REALTIME, // 30 seconds
refetchInterval: 60000, // Refetch every minute
```

### Issue: High Memory Usage

**Symptoms:** Browser becomes slow

**Solution:**
```typescript
// Reduce cache time
cacheTime: 1000 * 60 * 30, // 30 minutes instead of 24 hours

// Or clear unused queries
monitor.clearStaleQueries()
```

## API Reference

See [CACHING_STRATEGY_GUIDE.md](../../CACHING_STRATEGY_GUIDE.md) for complete API reference.

## Related Documentation

- [Caching Strategy Guide](../../CACHING_STRATEGY_GUIDE.md) - Complete guide
- [Caching Quick Start](../../CACHING_QUICK_START.md) - Quick start guide
- [React Query Docs](https://tanstack.com/query/latest) - Official documentation

## Support

For issues or questions:
1. Check React Query Devtools
2. Review cache statistics at `/settings/cache-monitor`
3. Check console for errors
4. Review this documentation
