# Dashboard Custom Hooks

This directory contains custom React hooks for managing dashboard data fetching with caching, pagination, and performance optimizations.

## Hooks Overview

### `useDashboardData`

Custom hook for fetching and managing essential dashboard data (business statistics and recent orders).

**Features:**
- Automatic data fetching on mount
- Client-side caching with 5-minute TTL
- Loading and error states
- Background prefetching of Quick Add products
- Manual refresh capability
- Parallel data fetching for optimal performance

**Requirements Addressed:** 1.1, 1.5, 5.1, 6.1

**Usage:**

```typescript
import { useDashboardData } from '@/hooks/useDashboardData';

function DashboardPage() {
  const { stats, recentOrders, loading, error, refresh } = useDashboardData();

  if (loading) return <DashboardSkeleton />;
  if (error) return <ErrorMessage error={error} onRetry={refresh} />;

  return (
    <div>
      <StatsCards stats={stats} />
      <RecentOrdersList orders={recentOrders} />
      <Button onClick={refresh}>Refresh</Button>
    </div>
  );
}
```

**Return Values:**

| Property | Type | Description |
|----------|------|-------------|
| `stats` | `BusinessStats \| null` | Business statistics including orders, revenue, products, and customers |
| `recentOrders` | `Order[]` | Array of the 5 most recent orders |
| `loading` | `boolean` | Loading state indicator |
| `error` | `Error \| null` | Error object if fetch failed |
| `refresh` | `() => Promise<void>` | Function to manually refresh data (bypasses cache) |

---

### `useQuickAddProducts`

Custom hook for fetching and managing paginated Quick Add products with search and filtering capabilities.

**Features:**
- Pagination state management
- Infinite scroll support
- Debounced search (300ms delay)
- Category filtering
- Automatic pagination reset on filter changes
- Client-side caching per page/filter combination
- Error handling with user feedback

**Requirements Addressed:** 2.1, 2.2, 2.3, 7.3

**Usage:**

```typescript
import { useQuickAddProducts } from '@/hooks/useQuickAddProducts';

function QuickAddModal() {
  const {
    products,
    loading,
    hasMore,
    loadMore,
    search,
    filterByCategory,
    total,
    error
  } = useQuickAddProducts();

  return (
    <Dialog>
      <DialogTitle>Quick Add Products ({total})</DialogTitle>
      <DialogContent>
        <SearchBar onChange={search} />
        <CategoryFilter onChange={filterByCategory} />
        
        <ProductList products={products} />
        
        {loading && <LoadingSpinner />}
        
        {hasMore && (
          <InfiniteScrollTrigger onVisible={loadMore} />
        )}
        
        {!hasMore && <Typography>No more products</Typography>}
      </DialogContent>
    </Dialog>
  );
}
```

**Return Values:**

| Property | Type | Description |
|----------|------|-------------|
| `products` | `QuickAddProduct[]` | Array of products (accumulated across pages) |
| `loading` | `boolean` | Loading state indicator |
| `hasMore` | `boolean` | Whether more products are available to load |
| `loadMore` | `() => Promise<void>` | Function to load next page of products |
| `search` | `(query: string) => void` | Debounced search function (300ms delay) |
| `filterByCategory` | `(category: string \| null) => void` | Function to filter by category |
| `total` | `number` | Total number of products matching current filters |
| `error` | `Error \| null` | Error object if fetch failed |

---

## Implementation Details

### Caching Strategy

Both hooks use the `DashboardDataService` singleton which implements client-side caching:

- **Cache TTL:** 5 minutes
- **Cache Keys:** Based on parameters (page, search query, category)
- **Cache Invalidation:** Automatic on data modifications or manual refresh

### Performance Optimizations

1. **Parallel Fetching:** `useDashboardData` fetches stats and orders in parallel using `Promise.all`
2. **Background Prefetching:** Quick Add products are prefetched in the background after initial dashboard load
3. **Debounced Search:** Search input is debounced by 300ms to reduce unnecessary API calls
4. **Pagination:** Products are loaded in chunks of 50 to minimize initial load time
5. **Memoization:** Service instances are memoized to prevent recreation on re-renders

### Error Handling

Both hooks implement comprehensive error handling:

- Errors are caught and stored in state
- User-friendly error messages are displayed via toast notifications
- Console logging for debugging
- Retry capability through refresh functions

### Loading States

Loading states are managed carefully to prevent race conditions:

- `isLoadingRef` in `useQuickAddProducts` prevents duplicate requests
- Loading state is set before async operations and cleared in finally blocks
- Separate loading indicators for initial load vs. pagination

---

### `useDashboardCacheInvalidation`

Custom hook for invalidating dashboard cache when data-modifying actions occur.

**Features:**
- Invalidate specific cache entries (stats, orders, products)
- Clear all cached data
- Convenient helper methods for common operations
- Integrates seamlessly with `useDashboardData`

**Requirements Addressed:** 3.4

**Usage:**

```typescript
import { useDashboardCacheInvalidation } from '@/hooks/useDashboardCacheInvalidation';
import { useDashboardData } from '@/hooks/useDashboardData';

function ProductManagement() {
  const { refresh } = useDashboardData();
  const { invalidateProducts, invalidateStats } = useDashboardCacheInvalidation();

  const handleAddProduct = async (productData) => {
    await addProduct(productData);
    
    // Invalidate relevant caches
    invalidateProducts();
    invalidateStats();
    
    // Optionally refresh immediately
    await refresh();
  };

  return (
    <Button onClick={handleAddProduct}>Add Product</Button>
  );
}
```

**Return Values:**

| Property | Type | Description |
|----------|------|-------------|
| `invalidateCache` | `(keys: CacheKey[]) => void` | Invalidate specific cache entries |
| `clearAllCache` | `() => void` | Clear all cached data |
| `invalidateStats` | `() => void` | Invalidate business statistics cache |
| `invalidateOrders` | `() => void` | Invalidate recent orders cache |
| `invalidateProducts` | `() => void` | Invalidate Quick Add products cache |

**See:** `hooks/CACHE_INVALIDATION_README.md` for detailed usage examples and best practices.

---

## Integration with Dashboard Service

These hooks are thin wrappers around the `DashboardDataService` class, which handles:

- Data fetching via optimized Supabase queries
- Client-side caching with TTL
- Cache invalidation logic
- Prefetching strategies

See `lib/services/dashboard-data.ts` for service implementation details.

---

## Testing

To test these hooks:

```typescript
import { renderHook, waitFor } from '@testing-library/react';
import { useDashboardData } from './useDashboardData';

test('fetches dashboard data on mount', async () => {
  const { result } = renderHook(() => useDashboardData());
  
  expect(result.current.loading).toBe(true);
  
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
    expect(result.current.stats).toBeDefined();
  });
});
```

---

## Performance Targets

Based on requirements:

- **Initial Dashboard Load:** < 2 seconds
- **Quick Add Modal Open:** < 500ms (with prefetch)
- **Pagination Load:** < 300ms per page
- **Search Debounce:** 300ms delay

---

## Related Files

- `lib/services/dashboard-data.ts` - Data service with caching
- `lib/services/dashboard-queries.ts` - Optimized database queries
- `sql/dashboard_optimization_migration.sql` - Database optimizations
- `.kiro/specs/page-loading-fix/design.md` - Design documentation
- `.kiro/specs/page-loading-fix/requirements.md` - Requirements specification
