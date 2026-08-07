# Dashboard Hooks - Quick Start Guide

## Overview

Custom React hooks for optimized dashboard data fetching with caching, pagination, and performance enhancements.

---

## Installation

The hooks are already installed in your project at:
- `hooks/useDashboardData.ts`
- `hooks/useQuickAddProducts.ts`

No additional dependencies required beyond existing project dependencies.

---

## Quick Start

### 1. Dashboard Data Hook

Fetch essential dashboard data (stats + recent orders) with automatic caching:

```typescript
import { useDashboardData } from '@/hooks/useDashboardData';

function Dashboard() {
  const { stats, recentOrders, loading, error, refresh } = useDashboardData();

  if (loading) return <Skeleton />;
  if (error) return <Error onRetry={refresh} />;

  return (
    <>
      <Stats data={stats} />
      <Orders data={recentOrders} />
    </>
  );
}
```

### 2. Quick Add Products Hook

Fetch paginated products with search and filtering:

```typescript
import { useQuickAddProducts } from '@/hooks/useQuickAddProducts';

function ProductModal() {
  const { products, loading, hasMore, loadMore, search, filterByCategory, total } 
    = useQuickAddProducts();

  return (
    <Dialog>
      <SearchBar onChange={search} />
      <CategoryFilter onChange={filterByCategory} />
      <ProductList products={products} />
      {hasMore && <Button onClick={loadMore}>Load More</Button>}
    </Dialog>
  );
}
```

---

## Features

### ✅ Automatic Caching
- 5-minute TTL on all data
- Per-page/filter caching for products
- Automatic cache invalidation

### ✅ Performance Optimized
- Parallel data fetching
- Background prefetching
- Debounced search (300ms)
- Pagination (50 items per page)

### ✅ Error Handling
- User-friendly error messages
- Retry capability
- Console logging for debugging

### ✅ Loading States
- Granular loading indicators
- Race condition prevention
- Separate states for initial vs. pagination

---

## API Reference

### useDashboardData()

**Returns:**
```typescript
{
  stats: BusinessStats | null;        // Business statistics
  recentOrders: Order[];              // 5 most recent orders
  loading: boolean;                   // Loading state
  error: Error | null;                // Error if any
  refresh: () => Promise<void>;       // Manual refresh function
}
```

**Features:**
- Fetches on mount
- Uses cache when available
- Prefetches Quick Add products in background
- Provides manual refresh

---

### useQuickAddProducts()

**Returns:**
```typescript
{
  products: QuickAddProduct[];              // Product list (accumulated)
  loading: boolean;                         // Loading state
  hasMore: boolean;                         // More products available?
  loadMore: () => Promise<void>;            // Load next page
  search: (query: string) => void;          // Debounced search
  filterByCategory: (cat: string | null) => void;  // Category filter
  total: number;                            // Total matching products
  error: Error | null;                      // Error if any
}
```

**Features:**
- Infinite scroll support
- Debounced search (300ms)
- Category filtering
- Auto-reset pagination on filter change

---

## Common Patterns

### Infinite Scroll

```typescript
const { products, hasMore, loadMore, loading } = useQuickAddProducts();
const observerRef = useRef<HTMLDivElement>(null);

useEffect(() => {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting && hasMore && !loading) {
        loadMore();
      }
    },
    { threshold: 0.5 }
  );

  if (observerRef.current) {
    observer.observe(observerRef.current);
  }

  return () => observer.disconnect();
}, [hasMore, loading, loadMore]);

return (
  <>
    <ProductList products={products} />
    {hasMore && <div ref={observerRef} style={{ height: 20 }} />}
  </>
);
```

### Search with Debouncing

```typescript
const { search } = useQuickAddProducts();

// Search is automatically debounced by 300ms
<TextField 
  onChange={(e) => search(e.target.value)}
  placeholder="Search products..."
/>
```

### Manual Refresh

```typescript
const { refresh } = useDashboardData();

// Bypasses cache and fetches fresh data
<Button onClick={refresh}>
  Refresh Dashboard
</Button>
```

### Error Handling

```typescript
const { error, refresh } = useDashboardData();

if (error) {
  return (
    <Alert severity="error">
      Failed to load data: {error.message}
      <Button onClick={refresh}>Retry</Button>
    </Alert>
  );
}
```

---

## Performance Tips

### 1. Prefetching
Quick Add products are automatically prefetched after dashboard loads. No action needed!

### 2. Caching
Data is cached for 5 minutes. Use `refresh()` only when you need fresh data.

### 3. Pagination
Products load in chunks of 50. Use infinite scroll for best UX.

### 4. Search Optimization
Search is debounced by 300ms. No need to implement your own debouncing.

---

## Troubleshooting

### Products not loading?
- Check user authentication (hooks require logged-in user)
- Check browser console for errors
- Verify Supabase connection

### Cache not working?
- Cache is user-specific
- Cache clears on logout
- Use `refresh()` to bypass cache

### Search not working?
- Search is debounced by 300ms (wait for typing to finish)
- Search queries name, brand, and category fields
- Case-insensitive search

---

## Related Documentation

- **Full Documentation:** `hooks/DASHBOARD_HOOKS_README.md`
- **Service Layer:** `lib/services/DASHBOARD_DATA_SERVICE_README.md`
- **Query Optimization:** `lib/services/DASHBOARD_QUERIES_README.md`
- **Design Spec:** `.kiro/specs/page-loading-fix/design.md`
- **Requirements:** `.kiro/specs/page-loading-fix/requirements.md`

---

## Support

For issues or questions:
1. Check the full documentation in `hooks/DASHBOARD_HOOKS_README.md`
2. Review the design document for architecture details
3. Check console logs for error details
4. Verify user authentication and permissions

---

## Performance Targets

| Metric | Target | Status |
|--------|--------|--------|
| Initial Dashboard Load | < 2 seconds | ✅ |
| Quick Add Modal Open | < 500ms (with prefetch) | ✅ |
| Pagination Load | < 300ms per page | ✅ |
| Search Debounce | 300ms | ✅ |

---

**Last Updated:** November 11, 2025  
**Version:** 1.0.0  
**Status:** Production Ready
