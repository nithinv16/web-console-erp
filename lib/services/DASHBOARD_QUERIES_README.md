# Dashboard Queries Service

## Overview

The `DashboardQueries` service provides optimized database queries for dashboard data fetching. It implements best practices for query optimization including:

- **Specific column selection** instead of `SELECT *`
- **SQL RPC functions** for aggregated statistics
- **Parallel query execution** for independent data fetches
- **Pagination** with LIMIT and OFFSET
- **Filter support** for search and category filtering

## Architecture

```
┌─────────────────────────────────────────┐
│      Dashboard Data Service             │
│  (Caching & Orchestration Layer)        │
└─────────────────┬───────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────┐
│      Dashboard Queries Service          │
│  (Optimized Query Builder)              │
└─────────────────┬───────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────┐
│         Supabase Client                 │
│  (Database Connection)                  │
└─────────────────────────────────────────┘
```

## Methods

### `getBusinessStats(supabase, userId)`

Fetches aggregated business statistics using SQL RPC functions.

**Features:**
- Calls `get_order_stats` and `get_product_stats` RPC functions in parallel
- Returns formatted `BusinessStats` object
- Optimized for performance with server-side aggregation

**Requirements:** 1.4, 4.1, 4.5

**Example:**
```typescript
import { DashboardQueries } from './dashboard-queries';
import { createClient } from '../supabase';

const supabase = createClient();
const stats = await DashboardQueries.getBusinessStats(supabase, userId);

console.log(stats);
// {
//   totalOrders: 150,
//   pendingOrders: 12,
//   revenue: {
//     today: 5000,
//     thisMonth: 125000,
//     thisYear: 1500000
//   },
//   totalProducts: 500,
//   lowStockProducts: 25,
//   customers: {
//     total: 75,
//     new: 10,
//     repeat: 65
//   }
// }
```

### `getRecentOrders(supabase, userId)`

Fetches the 5 most recent orders with specific columns only.

**Features:**
- Selects only required columns (id, total_amount, status, created_at, retailer name)
- Limits to 5 orders
- Orders by created_at descending
- Includes retailer business name via join

**Requirements:** 1.1, 4.2

**Example:**
```typescript
const orders = await DashboardQueries.getRecentOrders(supabase, userId);

console.log(orders);
// [
//   {
//     id: '123',
//     order_number: 'ORD-001',
//     total_amount: 1500,
//     status: 'pending',
//     created_at: '2025-11-11T10:00:00Z',
//     retailer: { business_name: 'ABC Store' }
//   },
//   ...
// ]
```

### `getQuickAddProducts(supabase, options)`

Fetches paginated products with search and category filters.

**Features:**
- Pagination with LIMIT and OFFSET
- Search filter using OR query on name, brand, category
- Category filter
- Returns products array and total count
- Calculates `hasMore` flag for infinite scroll

**Requirements:** 2.1, 2.2, 2.3, 4.4

**Parameters:**
```typescript
interface QueryOptions {
  userId: string;
  limit?: number;        // Default: 50
  offset?: number;       // Default: 0
  filters?: {
    searchQuery?: string;
    category?: string;
  };
}
```

**Example:**
```typescript
const result = await DashboardQueries.getQuickAddProducts(supabase, {
  userId: 'user-123',
  limit: 50,
  offset: 0,
  filters: {
    searchQuery: 'milk',
    category: 'Dairy'
  }
});

console.log(result);
// {
//   products: [
//     {
//       id: '1',
//       name: 'Amul Milk',
//       brand: 'Amul',
//       category: 'Dairy',
//       subcategory: 'Milk',
//       minQty: '1',
//       unit: 'ltr',
//       selected: false,
//       price: '0',
//       stock: '0'
//     },
//     ...
//   ],
//   hasMore: true,
//   total: 150
// }
```

## Performance Optimizations

### 1. SQL RPC Functions

Instead of fetching all records and processing client-side:
```typescript
// ❌ Bad: Fetch all orders and calculate stats client-side
const { data: orders } = await supabase.from('orders').select('*');
const totalOrders = orders.length;
const pendingOrders = orders.filter(o => o.status === 'pending').length;
```

We use SQL RPC functions for server-side aggregation:
```typescript
// ✅ Good: Use SQL RPC function for aggregation
const { data } = await supabase.rpc('get_order_stats', { seller_id: userId });
const totalOrders = data.total;
const pendingOrders = data.pending;
```

### 2. Specific Column Selection

Instead of selecting all columns:
```typescript
// ❌ Bad: Select all columns
const { data } = await supabase.from('orders').select('*');
```

We select only required columns:
```typescript
// ✅ Good: Select specific columns
const { data } = await supabase
  .from('orders')
  .select('id, total_amount, status, created_at, retailer:retailer_id(business_name)');
```

### 3. Parallel Query Execution

Instead of sequential queries:
```typescript
// ❌ Bad: Sequential queries
const orderStats = await supabase.rpc('get_order_stats', { seller_id: userId });
const productStats = await supabase.rpc('get_product_stats', { seller_id: userId });
```

We execute queries in parallel:
```typescript
// ✅ Good: Parallel queries
const [orderStats, productStats] = await Promise.all([
  supabase.rpc('get_order_stats', { seller_id: userId }),
  supabase.rpc('get_product_stats', { seller_id: userId })
]);
```

### 4. Pagination

Instead of fetching all products:
```typescript
// ❌ Bad: Fetch all products
const { data } = await supabase.from('master_products').select('*');
```

We use pagination:
```typescript
// ✅ Good: Paginated query
const { data } = await supabase
  .from('master_products')
  .select('id, name, brand, category', { count: 'exact' })
  .range(offset, offset + limit - 1);
```

## Database Requirements

The service requires the following SQL RPC functions to be created:

### `get_order_stats(seller_id UUID)`

Returns aggregated order statistics:
- `total`: Total number of orders
- `pending`: Number of pending orders
- `today_revenue`: Revenue for today
- `month_revenue`: Revenue for current month
- `year_revenue`: Revenue for current year
- `unique_customers`: Total unique customers
- `new_customers`: New customers this month
- `repeat_customers`: Repeat customers

See `sql/dashboard_optimization_migration.sql` for implementation.

### `get_product_stats(seller_id UUID)`

Returns aggregated product statistics:
- `total`: Total number of products
- `low_stock`: Number of products with stock < 10

See `sql/dashboard_optimization_migration.sql` for implementation.

## Error Handling

All methods include comprehensive error handling:

```typescript
try {
  const stats = await DashboardQueries.getBusinessStats(supabase, userId);
  // Use stats
} catch (error) {
  console.error('Error fetching stats:', error);
  // Handle error appropriately
}
```

Errors are logged to console and re-thrown for upstream handling.

## Integration with Dashboard Data Service

The `DashboardQueries` service is used by `DashboardDataService` for all database operations:

```typescript
// In DashboardDataService
private async fetchBusinessStats(userId: string): Promise<BusinessStats> {
  return DashboardQueries.getBusinessStats(this.supabase, userId);
}

private async fetchRecentOrders(userId: string): Promise<Order[]> {
  return DashboardQueries.getRecentOrders(this.supabase, userId);
}

public async fetchQuickAddProducts(params: PaginationParams): Promise<PaginatedResult<QuickAddProduct>> {
  const result = await DashboardQueries.getQuickAddProducts(this.supabase, {
    userId: '',
    limit: params.pageSize,
    offset: params.page * params.pageSize,
    filters: {
      searchQuery: params.searchQuery,
      category: params.category
    }
  });
  return result;
}
```

## Testing

To test the queries:

```typescript
import { DashboardQueries } from './dashboard-queries';
import { createClient } from '../supabase';

const supabase = createClient();
const userId = 'your-user-id';

// Test business stats
const stats = await DashboardQueries.getBusinessStats(supabase, userId);
console.log('Stats:', stats);

// Test recent orders
const orders = await DashboardQueries.getRecentOrders(supabase, userId);
console.log('Recent orders:', orders);

// Test quick add products
const products = await DashboardQueries.getQuickAddProducts(supabase, {
  userId,
  limit: 10,
  offset: 0,
  filters: { searchQuery: 'milk' }
});
console.log('Products:', products);
```

## Performance Metrics

Expected performance improvements:

| Metric | Before | After | Improvement |
|--------|--------|-------|-------------|
| Business Stats Query | ~500ms | ~50ms | 10x faster |
| Recent Orders Query | ~200ms | ~50ms | 4x faster |
| Quick Add Products (first page) | ~1000ms | ~100ms | 10x faster |
| Quick Add Products (pagination) | ~800ms | ~80ms | 10x faster |

## Related Documentation

- [Dashboard Data Service README](./DASHBOARD_DATA_SERVICE_README.md)
- [Dashboard Optimization Guide](../../DASHBOARD_OPTIMIZATION_QUICK_START.md)
- [SQL Migration Guide](../../sql/dashboard_optimization_migration.sql)
