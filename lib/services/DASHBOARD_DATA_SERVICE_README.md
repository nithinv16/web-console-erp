# Dashboard Data Service

## Overview

The Dashboard Data Service provides optimized data fetching and caching for dashboard components. It implements client-side caching with a 5-minute TTL (Time To Live) to improve performance and reduce unnecessary database queries.

## Features

- **Client-side caching**: Reduces redundant API calls with intelligent cache management
- **Parallel data fetching**: Fetches stats and orders simultaneously for faster load times
- **Pagination support**: Efficiently loads large product catalogs in chunks
- **Background prefetching**: Preloads data before users need it
- **Cache invalidation**: Smart cache clearing when data is modified
- **Error handling**: Graceful error handling with silent prefetch failures

## Installation

The service is already integrated into the project. Import it in your components:

```typescript
import { getDashboardService } from '@/lib/services/dashboard-data';
```

## Usage

### Basic Usage

```typescript
import { getDashboardService } from '@/lib/services/dashboard-data';

const dashboardService = getDashboardService();

// Fetch essential dashboard data
const { stats, recentOrders } = await dashboardService.fetchEssentialData(userId);

// Fetch paginated products
const result = await dashboardService.fetchQuickAddProducts({
  page: 0,
  pageSize: 50,
  searchQuery: 'milk',
  category: 'Dairy Products'
});

// Prefetch products in background
await dashboardService.prefetchQuickAddProducts(userId);
```

### Cache Management

```typescript
// Invalidate specific cache entries
dashboardService.invalidateCache(['stats', 'recentOrders']);

// Clear all cache
dashboardService.clearCache();
```

## API Reference

### `fetchEssentialData(userId: string)`

Fetches business statistics and recent orders in parallel. Uses cached data if available and valid.

**Parameters:**
- `userId` (string): The seller's user ID

**Returns:**
```typescript
Promise<{
  stats: BusinessStats;
  recentOrders: Order[];
}>
```

**Example:**
```typescript
const { stats, recentOrders } = await dashboardService.fetchEssentialData(user.id);
console.log(`Total Orders: ${stats.totalOrders}`);
console.log(`Recent Orders: ${recentOrders.length}`);
```

### `fetchQuickAddProducts(params: PaginationParams)`

Fetches paginated products from the master catalog with optional search and category filters.

**Parameters:**
```typescript
interface PaginationParams {
  page: number;          // Zero-based page number
  pageSize: number;      // Number of items per page
  searchQuery?: string;  // Optional search term
  category?: string;     // Optional category filter
}
```

**Returns:**
```typescript
Promise<{
  products: QuickAddProduct[];
  hasMore: boolean;
  total: number;
}>
```

**Example:**
```typescript
const result = await dashboardService.fetchQuickAddProducts({
  page: 0,
  pageSize: 50,
  searchQuery: 'nestle',
  category: 'Food & Beverages'
});

console.log(`Loaded ${result.products.length} of ${result.total} products`);
console.log(`Has more: ${result.hasMore}`);
```

### `prefetchQuickAddProducts(userId: string)`

Prefetches the first page of products in the background. Errors are handled silently to avoid blocking the main flow.

**Parameters:**
- `userId` (string): The seller's user ID

**Returns:**
```typescript
Promise<void>
```

**Example:**
```typescript
// Trigger prefetch after dashboard loads
useEffect(() => {
  if (user) {
    dashboardService.prefetchQuickAddProducts(user.id);
  }
}, [user]);
```

### `invalidateCache(keys: Array<'stats' | 'recentOrders' | 'quickAddProducts'>)`

Invalidates specific cache entries, forcing fresh data fetch on next request.

**Parameters:**
- `keys`: Array of cache keys to invalidate

**Example:**
```typescript
// After adding products, invalidate relevant caches
dashboardService.invalidateCache(['stats', 'quickAddProducts']);
```

### `clearCache()`

Clears all cached data.

**Example:**
```typescript
// On manual refresh
dashboardService.clearCache();
await fetchDashboardData();
```

## Data Types

### BusinessStats

```typescript
interface BusinessStats {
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
```

### Order

```typescript
interface Order {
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
```

### QuickAddProduct

```typescript
interface QuickAddProduct {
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
```

## Caching Strategy

### Cache TTL

The service uses a 5-minute (300,000ms) TTL for all cached data. After this period, data is considered stale and will be refetched.

### Cache Keys

- **stats**: Business statistics
- **recentOrders**: Recent 5 orders
- **quickAddProducts**: Map of paginated product results, keyed by `page-pageSize-searchQuery-category`

### When to Invalidate Cache

Invalidate cache when:
- User adds products to inventory → `invalidateCache(['stats', 'quickAddProducts'])`
- User creates/updates orders → `invalidateCache(['stats', 'recentOrders'])`
- User manually refreshes → `clearCache()`

## Performance Considerations

### Parallel Fetching

The service fetches stats and orders in parallel using `Promise.all()`, reducing total load time:

```typescript
const [stats, recentOrders] = await Promise.all([
  this.fetchBusinessStats(userId),
  this.fetchRecentOrders(userId)
]);
```

### Pagination

Products are loaded in pages of 50 items by default, preventing large data transfers:

```typescript
// Load first page
const page1 = await fetchQuickAddProducts({ page: 0, pageSize: 50 });

// Load next page
const page2 = await fetchQuickAddProducts({ page: 1, pageSize: 50 });
```

### Background Prefetching

Prefetch products while the user views the dashboard:

```typescript
useEffect(() => {
  const loadData = async () => {
    // Load essential data first
    await dashboardService.fetchEssentialData(user.id);
    
    // Prefetch products in background
    dashboardService.prefetchQuickAddProducts(user.id);
  };
  
  loadData();
}, [user]);
```

## Error Handling

### Critical Errors

Errors in `fetchEssentialData` and `fetchQuickAddProducts` are thrown and should be handled by the caller:

```typescript
try {
  const data = await dashboardService.fetchEssentialData(userId);
} catch (error) {
  console.error('Failed to load dashboard:', error);
  toast.error('Failed to load dashboard data');
}
```

### Non-Critical Errors

Prefetch errors are handled silently to avoid disrupting the user experience:

```typescript
// Prefetch failures won't throw errors
await dashboardService.prefetchQuickAddProducts(userId);
// Continues execution even if prefetch fails
```

## Integration Example

### Complete Dashboard Component

```typescript
import { useEffect, useState } from 'react';
import { getDashboardService } from '@/lib/services/dashboard-data';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'react-hot-toast';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const dashboardService = getDashboardService();
  
  useEffect(() => {
    const loadData = async () => {
      if (!user) return;
      
      try {
        setLoading(true);
        
        // Fetch essential data
        const { stats, recentOrders } = await dashboardService.fetchEssentialData(user.id);
        setStats(stats);
        setOrders(recentOrders);
        
        // Prefetch products in background
        dashboardService.prefetchQuickAddProducts(user.id);
      } catch (error) {
        console.error('Error loading dashboard:', error);
        toast.error('Failed to load dashboard');
      } finally {
        setLoading(false);
      }
    };
    
    loadData();
  }, [user]);
  
  const handleRefresh = async () => {
    dashboardService.clearCache();
    // Reload data...
  };
  
  // Render dashboard...
}
```

## Testing

### Manual Testing

1. Load dashboard and verify data appears
2. Reload page within 5 minutes - should use cached data (faster load)
3. Wait 5+ minutes and reload - should fetch fresh data
4. Add products and verify cache invalidation works
5. Test pagination with large product catalogs

### Performance Metrics

Monitor these metrics:
- Initial load time: < 2 seconds
- Cached load time: < 500ms
- Pagination load time: < 300ms per page
- Cache hit rate: > 70%

## Troubleshooting

### Cache Not Working

If cache doesn't seem to work:
1. Check browser console for errors
2. Verify TTL hasn't expired (5 minutes)
3. Ensure you're using the singleton instance via `getDashboardService()`

### Stale Data

If data appears stale:
1. Call `clearCache()` to force refresh
2. Check if cache invalidation is called after data modifications
3. Verify TTL is appropriate for your use case

### Performance Issues

If performance is slow:
1. Check network tab for redundant requests
2. Verify parallel fetching is working
3. Consider reducing page size for pagination
4. Check database query performance

## Future Enhancements

Potential improvements:
- [ ] Add Redis/external cache for multi-user scenarios
- [ ] Implement cache warming strategies
- [ ] Add cache size limits
- [ ] Support custom TTL per cache entry
- [ ] Add cache statistics/monitoring
- [ ] Implement optimistic updates

## Related Documentation

- [Dashboard Optimization Quick Start](../../DASHBOARD_OPTIMIZATION_QUICK_START.md)
- [Dashboard Optimization Migration Guide](../../DASHBOARD_OPTIMIZATION_MIGRATION_GUIDE.md)
- [Performance Monitoring](./PERFORMANCE_MONITORING_README.md)
- [Cache Service](./CACHE_SERVICE_README.md)
