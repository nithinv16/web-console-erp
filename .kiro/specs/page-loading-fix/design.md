# Dashboard Performance Fix - Design Document

## Overview

This design document outlines the technical approach to optimize the dashboard loading performance by implementing pagination, caching, lazy loading, and query optimization. The solution focuses on reducing initial load time from potentially 10+ seconds to under 2 seconds while maintaining a smooth user experience.

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Dashboard Component                      │
│  ┌────────────────┐  ┌──────────────┐  ┌─────────────────┐ │
│  │ Stats Section  │  │ Orders List  │  │ Quick Add Modal │ │
│  │ (Immediate)    │  │ (Immediate)  │  │ (Lazy Loaded)   │ │
│  └────────────────┘  └──────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                   Dashboard Data Service                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ Cache Layer  │  │ Query Builder│  │ Prefetch Manager │  │
│  └──────────────┘  └──────────────┘  └──────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    Supabase Client Layer                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ Optimized    │  │ Pagination   │  │ Aggregation      │  │
│  │ Queries      │  │ Queries      │  │ Queries          │  │
│  └──────────────┘  └──────────────┘  └──────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Initial Load**: Dashboard loads → Fetch essential data (stats + recent orders) in parallel
2. **Background Prefetch**: After initial render → Prefetch first page of Quick Add products
3. **Modal Open**: User opens Quick Add → Use prefetched data or fetch if not available
4. **Pagination**: User scrolls → Load next page of products
5. **Cache**: All fetched data cached with 5-minute TTL

## Components and Interfaces

### 1. Dashboard Data Service (`lib/services/dashboard-data.ts`)

```typescript
interface DashboardCache {
  stats: { data: BusinessStats; timestamp: number } | null;
  recentOrders: { data: Order[]; timestamp: number } | null;
  quickAddProducts: { 
    data: QuickAddProduct[]; 
    page: number;
    hasMore: boolean;
    timestamp: number;
  } | null;
}

interface PaginationParams {
  page: number;
  pageSize: number;
  searchQuery?: string;
  category?: string;
}

class DashboardDataService {
  private cache: DashboardCache;
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes
  
  // Fetch essential dashboard data in parallel
  async fetchEssentialData(userId: string): Promise<{
    stats: BusinessStats;
    recentOrders: Order[];
  }>;
  
  // Fetch paginated Quick Add products
  async fetchQuickAddProducts(
    params: PaginationParams
  ): Promise<{
    products: QuickAddProduct[];
    hasMore: boolean;
    total: number;
  }>;
  
  // Prefetch first page of Quick Add products
  async prefetchQuickAddProducts(userId: string): Promise<void>;
  
  // Check if cached data is valid
  private isCacheValid(timestamp: number): boolean;
  
  // Invalidate specific cache entries
  invalidateCache(keys: Array<keyof DashboardCache>): void;
  
  // Clear all cache
  clearCache(): void;
}
```

### 2. Optimized Query Builder (`lib/services/dashboard-queries.ts`)

```typescript
interface QueryOptions {
  userId: string;
  limit?: number;
  offset?: number;
  filters?: Record<string, any>;
}

class DashboardQueries {
  // Optimized stats query using aggregation
  static async getBusinessStats(supabase: SupabaseClient, userId: string): Promise<BusinessStats> {
    // Use COUNT and SUM aggregations instead of fetching all records
    const [ordersStats, productsStats] = await Promise.all([
      supabase.rpc('get_order_stats', { seller_id: userId }),
      supabase.rpc('get_product_stats', { seller_id: userId })
    ]);
    
    return {
      totalOrders: ordersStats.total,
      pendingOrders: ordersStats.pending,
      revenue: {
        today: ordersStats.today_revenue,
        thisMonth: ordersStats.month_revenue,
        thisYear: ordersStats.year_revenue
      },
      totalProducts: productsStats.total,
      lowStockProducts: productsStats.low_stock,
      customers: {
        total: ordersStats.unique_customers,
        new: ordersStats.new_customers,
        repeat: ordersStats.repeat_customers
      }
    };
  }
  
  // Optimized recent orders query with specific columns
  static async getRecentOrders(supabase: SupabaseClient, userId: string): Promise<Order[]> {
    const { data } = await supabase
      .from('orders')
      .select('id, total_amount, status, created_at, retailer:retailer_id(business_name)')
      .eq('seller_id', userId)
      .order('created_at', { ascending: false })
      .limit(5);
    
    return data || [];
  }
  
  // Paginated Quick Add products query
  static async getQuickAddProducts(
    supabase: SupabaseClient,
    options: QueryOptions
  ): Promise<{ products: QuickAddProduct[]; total: number }> {
    const { limit = 50, offset = 0, filters } = options;
    
    let query = supabase
      .from('master_products')
      .select('id, name, brand, category, subcategory, min_qty, unit', { count: 'exact' });
    
    // Apply filters
    if (filters?.searchQuery) {
      query = query.or(`name.ilike.%${filters.searchQuery}%,brand.ilike.%${filters.searchQuery}%,category.ilike.%${filters.searchQuery}%`);
    }
    
    if (filters?.category) {
      query = query.eq('category', filters.category);
    }
    
    const { data, count } = await query
      .range(offset, offset + limit - 1)
      .order('name');
    
    return {
      products: data?.map(p => ({
        id: p.id.toString(),
        name: p.name,
        brand: p.brand,
        category: p.category,
        subcategory: p.subcategory,
        minQty: p.min_qty?.toString() || '1',
        selected: false,
        price: '0',
        stock: '0',
        unit: p.unit || 'pcs'
      })) || [],
      total: count || 0
    };
  }
}
```

### 3. Custom Hooks

#### `hooks/useDashboardData.ts`

```typescript
interface UseDashboardDataReturn {
  stats: BusinessStats | null;
  recentOrders: Order[];
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

export function useDashboardData(): UseDashboardDataReturn {
  const { user } = useAuth();
  const [stats, setStats] = useState<BusinessStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  
  const dashboardService = useMemo(() => new DashboardDataService(), []);
  
  const fetchData = useCallback(async () => {
    if (!user) return;
    
    try {
      setLoading(true);
      setError(null);
      
      const data = await dashboardService.fetchEssentialData(user.id);
      setStats(data.stats);
      setRecentOrders(data.recentOrders);
      
      // Prefetch Quick Add products in background
      dashboardService.prefetchQuickAddProducts(user.id);
    } catch (err) {
      setError(err as Error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [user, dashboardService]);
  
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  return { stats, recentOrders, loading, error, refresh: fetchData };
}
```

#### `hooks/useQuickAddProducts.ts`

```typescript
interface UseQuickAddProductsReturn {
  products: QuickAddProduct[];
  loading: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  search: (query: string) => void;
  filterByCategory: (category: string | null) => void;
  total: number;
}

export function useQuickAddProducts(): UseQuickAddProductsReturn {
  const [products, setProducts] = useState<QuickAddProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  
  const dashboardService = useMemo(() => new DashboardDataService(), []);
  
  // Debounced search
  const debouncedSearch = useMemo(
    () => debounce((query: string) => {
      setSearchQuery(query);
      setPage(0);
      setProducts([]);
    }, 300),
    []
  );
  
  const loadProducts = useCallback(async (pageNum: number) => {
    setLoading(true);
    
    try {
      const result = await dashboardService.fetchQuickAddProducts({
        page: pageNum,
        pageSize: 50,
        searchQuery,
        category: category || undefined
      });
      
      setProducts(prev => pageNum === 0 ? result.products : [...prev, ...result.products]);
      setHasMore(result.hasMore);
      setTotal(result.total);
    } catch (error) {
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, category, dashboardService]);
  
  const loadMore = useCallback(async () => {
    if (!loading && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      await loadProducts(nextPage);
    }
  }, [loading, hasMore, page, loadProducts]);
  
  useEffect(() => {
    loadProducts(0);
  }, [searchQuery, category]);
  
  return {
    products,
    loading,
    hasMore,
    loadMore,
    search: debouncedSearch,
    filterByCategory: (cat) => {
      setCategory(cat);
      setPage(0);
      setProducts([]);
    },
    total
  };
}
```

### 4. Optimized Dashboard Component

```typescript
// Key optimizations in the component:
// 1. Use React.memo for expensive child components
// 2. Use useCallback for event handlers
// 3. Implement skeleton loaders
// 4. Lazy load Quick Add modal
// 5. Implement intersection observer for infinite scroll

const DashboardPage = React.memo(() => {
  const { stats, recentOrders, loading } = useDashboardData();
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  
  // Prefetch on hover
  const handleBrowseHover = useCallback(() => {
    const timer = setTimeout(() => {
      // Trigger prefetch
      dashboardService.prefetchQuickAddProducts(user.id);
    }, 500);
    
    return () => clearTimeout(timer);
  }, [user]);
  
  if (loading) {
    return <DashboardSkeleton />;
  }
  
  return (
    <MainLayout title="Dashboard">
      <StatsCards stats={stats} />
      <RecentOrdersList orders={recentOrders} />
      
      <Button
        onMouseEnter={handleBrowseHover}
        onClick={() => setShowQuickAddModal(true)}
      >
        Browse Products
      </Button>
      
      {showQuickAddModal && (
        <Suspense fallback={<LoadingSpinner />}>
          <QuickAddModal onClose={() => setShowQuickAddModal(false)} />
        </Suspense>
      )}
    </MainLayout>
  );
});

// Memoized child components
const StatsCards = React.memo(({ stats }: { stats: BusinessStats }) => {
  // Render stats cards
});

const RecentOrdersList = React.memo(({ orders }: { orders: Order[] }) => {
  // Render orders list
});
```

### 5. Quick Add Modal with Infinite Scroll

```typescript
const QuickAddModal = ({ onClose }: { onClose: () => void }) => {
  const {
    products,
    loading,
    hasMore,
    loadMore,
    search,
    filterByCategory,
    total
  } = useQuickAddProducts();
  
  const observerTarget = useRef<HTMLDivElement>(null);
  
  // Intersection observer for infinite scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          loadMore();
        }
      },
      { threshold: 0.5 }
    );
    
    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }
    
    return () => observer.disconnect();
  }, [hasMore, loading, loadMore]);
  
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Quick Add Products ({total})</DialogTitle>
      <DialogContent>
        <SearchBar onChange={search} />
        <CategoryFilter onChange={filterByCategory} />
        
        <ProductList products={products} />
        
        {loading && <LoadingSpinner />}
        
        {hasMore && <div ref={observerTarget} style={{ height: 20 }} />}
        
        {!hasMore && products.length > 0 && (
          <Typography>No more products</Typography>
        )}
      </DialogContent>
    </Dialog>
  );
};
```

## Data Models

### Cache Entry Model

```typescript
interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

interface DashboardCacheStore {
  stats: CacheEntry<BusinessStats> | null;
  recentOrders: CacheEntry<Order[]> | null;
  quickAddProducts: Map<string, CacheEntry<QuickAddProduct[]>>; // Key: page-search-category
}
```

### Pagination State Model

```typescript
interface PaginationState {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}
```

## Database Optimization

### SQL Functions for Aggregation

```sql
-- Function to get order statistics
CREATE OR REPLACE FUNCTION get_order_stats(seller_id UUID)
RETURNS TABLE (
  total BIGINT,
  pending BIGINT,
  today_revenue NUMERIC,
  month_revenue NUMERIC,
  year_revenue NUMERIC,
  unique_customers BIGINT,
  new_customers BIGINT,
  repeat_customers BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total,
    COUNT(*) FILTER (WHERE status = 'pending')::BIGINT as pending,
    COALESCE(SUM(total_amount) FILTER (WHERE DATE(created_at) = CURRENT_DATE), 0) as today_revenue,
    COALESCE(SUM(total_amount) FILTER (WHERE DATE_TRUNC('month', created_at) = DATE_TRUNC('month', CURRENT_DATE)), 0) as month_revenue,
    COALESCE(SUM(total_amount) FILTER (WHERE DATE_TRUNC('year', created_at) = DATE_TRUNC('year', CURRENT_DATE)), 0) as year_revenue,
    COUNT(DISTINCT retailer_id)::BIGINT as unique_customers,
    COUNT(DISTINCT retailer_id) FILTER (WHERE DATE_TRUNC('month', created_at) = DATE_TRUNC('month', CURRENT_DATE))::BIGINT as new_customers,
    (COUNT(DISTINCT retailer_id) - COUNT(DISTINCT retailer_id) FILTER (WHERE DATE_TRUNC('month', created_at) = DATE_TRUNC('month', CURRENT_DATE)))::BIGINT as repeat_customers
  FROM orders
  WHERE orders.seller_id = get_order_stats.seller_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get product statistics
CREATE OR REPLACE FUNCTION get_product_stats(seller_id UUID)
RETURNS TABLE (
  total BIGINT,
  low_stock BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total,
    COUNT(*) FILTER (WHERE stock_available < 10)::BIGINT as low_stock
  FROM products
  WHERE products.seller_id = get_product_stats.seller_id;
END;
$$ LANGUAGE plpgsql;
```

### Indexes for Performance

```sql
-- Index for Quick Add products search
CREATE INDEX IF NOT EXISTS idx_master_products_search 
ON master_products USING gin(to_tsvector('english', name || ' ' || brand || ' ' || category));

-- Index for category filtering
CREATE INDEX IF NOT EXISTS idx_master_products_category 
ON master_products(category);

-- Composite index for orders queries
CREATE INDEX IF NOT EXISTS idx_orders_seller_created 
ON orders(seller_id, created_at DESC);

-- Index for products queries
CREATE INDEX IF NOT EXISTS idx_products_seller_stock 
ON products(seller_id, stock_available);
```

## Error Handling

### Error Recovery Strategy

```typescript
class DashboardErrorHandler {
  static async handleFetchError(error: Error, context: string): Promise<void> {
    console.error(`Dashboard error in ${context}:`, error);
    
    // Check if it's a network error
    if (error.message.includes('network') || error.message.includes('fetch')) {
      toast.error('Network error. Please check your connection.');
      return;
    }
    
    // Check if it's an auth error
    if (error.message.includes('auth') || error.message.includes('unauthorized')) {
      toast.error('Session expired. Please log in again.');
      // Redirect to login
      return;
    }
    
    // Generic error
    toast.error(`Failed to load ${context}. Please try again.`);
  }
  
  static async retryWithBackoff<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3
  ): Promise<T> {
    let lastError: Error;
    
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;
        if (i < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000));
        }
      }
    }
    
    throw lastError!;
  }
}
```

## Testing Strategy

### Unit Tests

1. **DashboardDataService Tests**
   - Cache validation logic
   - TTL expiration
   - Cache invalidation
   - Prefetch behavior

2. **Query Builder Tests**
   - Query construction
   - Filter application
   - Pagination logic

3. **Custom Hooks Tests**
   - Data fetching
   - State management
   - Error handling
   - Debouncing

### Integration Tests

1. **Dashboard Load Performance**
   - Measure initial load time
   - Verify parallel queries
   - Test cache hit/miss scenarios

2. **Pagination Tests**
   - Load more functionality
   - Search with pagination
   - Filter with pagination

3. **Prefetch Tests**
   - Background prefetch
   - Hover prefetch
   - Cache utilization

### Performance Benchmarks

```typescript
// Target metrics
const PERFORMANCE_TARGETS = {
  initialLoad: 2000, // 2 seconds
  quickAddModalOpen: 500, // 500ms (with prefetch)
  paginationLoad: 300, // 300ms per page
  searchDebounce: 300, // 300ms
};
```

## Performance Monitoring

### Metrics to Track

```typescript
interface DashboardMetrics {
  initialLoadTime: number;
  statsQueryTime: number;
  ordersQueryTime: number;
  quickAddFirstPageTime: number;
  cacheHitRate: number;
  averagePaginationTime: number;
}

class DashboardPerformanceMonitor {
  static trackMetric(name: string, duration: number): void {
    // Send to analytics
    console.log(`[Performance] ${name}: ${duration}ms`);
  }
  
  static async measureAsync<T>(
    name: string,
    fn: () => Promise<T>
  ): Promise<T> {
    const start = performance.now();
    try {
      return await fn();
    } finally {
      const duration = performance.now() - start;
      this.trackMetric(name, duration);
    }
  }
}
```

## Migration Strategy

### Phase 1: Backend Optimization (Day 1)
1. Create SQL functions for aggregation
2. Add database indexes
3. Implement DashboardQueries class

### Phase 2: Service Layer (Day 2)
1. Implement DashboardDataService with caching
2. Create custom hooks
3. Add error handling

### Phase 3: Component Updates (Day 3)
1. Update Dashboard component with new hooks
2. Implement skeleton loaders
3. Add prefetch logic

### Phase 4: Quick Add Modal (Day 4)
1. Implement pagination
2. Add infinite scroll
3. Optimize search and filters

### Phase 5: Testing & Optimization (Day 5)
1. Performance testing
2. Fix any issues
3. Monitor metrics

## Security Considerations

1. **Query Injection Prevention**: All user inputs sanitized before query construction
2. **Rate Limiting**: Implement rate limiting on pagination endpoints
3. **Cache Security**: Ensure cached data is user-specific and not shared across users
4. **Data Validation**: Validate all data before caching

## Rollback Plan

If performance issues arise:
1. Feature flag to toggle new implementation
2. Keep old implementation as fallback
3. Gradual rollout to monitor metrics
4. Quick rollback capability if needed
