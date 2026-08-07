# Dashboard Performance Fix - Implementation Plan

- [x] 1. Create database optimization layer





  - Create SQL functions for aggregated statistics queries
  - Add database indexes for performance
  - Test query performance improvements
  - _Requirements: 1.4, 4.1, 4.5_


- [x] 1.1 Create SQL aggregation functions

  - Write `get_order_stats` function for order statistics
  - Write `get_product_stats` function for product statistics
  - Create migration file `sql/dashboard_optimization_migration.sql`
  - _Requirements: 4.1, 4.5_


- [x] 1.2 Add database indexes

  - Create index for master_products search (GIN index on name, brand, category)
  - Create index for master_products category filtering
  - Create composite index for orders queries (seller_id, created_at)
  - Create index for products stock queries (seller_id, stock_available)
  - _Requirements: 4.1_

- [x] 2. Implement dashboard data service with caching





  - Create DashboardDataService class with cache management
  - Implement cache validation and TTL logic
  - Add cache invalidation methods
  - _Requirements: 3.1, 3.2, 3.3, 3.4_


- [x] 2.1 Create DashboardDataService class

  - Implement cache storage structure
  - Add CACHE_TTL constant (5 minutes)
  - Create isCacheValid method
  - Implement clearCache and invalidateCache methods
  - _Requirements: 3.1, 3.2, 3.3_


- [ ] 2.2 Implement fetchEssentialData method
  - Fetch stats and recent orders in parallel using Promise.all
  - Cache results with timestamp
  - Return cached data if valid
  - _Requirements: 1.1, 1.5, 3.1_


- [ ] 2.3 Implement fetchQuickAddProducts with pagination
  - Add pagination parameters (page, pageSize, filters)
  - Implement LIMIT and OFFSET queries
  - Cache paginated results
  - Return hasMore flag and total count

  - _Requirements: 2.1, 2.2, 4.4_

- [ ] 2.4 Implement prefetchQuickAddProducts method
  - Prefetch first page of products in background
  - Store in cache for instant modal open
  - Handle errors silently without blocking
  - _Requirements: 6.1, 6.3, 6.4_
-

- [x] 3. Create optimized query builder



  - Implement DashboardQueries class with optimized database queries
  - Use specific column selection instead of SELECT *
  - Implement filter and pagination logic
  - _Requirements: 1.4, 4.2, 4.3, 4.4_

- [x] 3.1 Implement getBusinessStats query


  - Call SQL RPC functions for aggregated stats
  - Fetch order and product stats in parallel
  - Return formatted BusinessStats object
  - _Requirements: 1.4, 4.1, 4.5_



- [x] 3.2 Implement getRecentOrders query

  - Select only required columns (id, total_amount, status, created_at, retailer name)
  - Limit to 5 most recent orders
  - Order by created_at descending
  - _Requirements: 1.1, 4.2_




- [x] 3.3 Implement getQuickAddProducts query


  - Add pagination with LIMIT and OFFSET
  - Implement search filter using OR query on name, brand, category
  - Implement category filter
  - Return products array and total count
  - _Requirements: 2.1, 2.2, 2.3, 4.4_
- [x] 4. Create custom hooks for data fetching



- [ ] 4. Create custom hooks for data fetching

  - Implement useDashboardData hook
  - Implement useQuickAddProducts hook with infinite scroll
  - Add debouncing for search input
  - _Requirements: 1.1, 2.1, 2.2, 7.3_

- [x] 4.1 Create useDashboardData hook


  - Fetch essential data on mount
  - Implement loading and error states
  - Trigger background prefetch after initial load
  - Provide refresh function
  - _Requirements: 1.1, 1.5, 5.1, 6.1_

- [x] 4.2 Create useQuickAddProducts hook


  - Implement pagination state management
  - Add loadMore function for infinite scroll
  - Implement debounced search (300ms)
  - Add category filter function
  - Reset pagination on filter changes
  - _Requirements: 2.1, 2.2, 2.3, 7.3_

- [-] 5. Update dashboard component with optimizations



  - Refactor Dashboard component to use new hooks
  - Implement React.memo for expensive child components
  - Add useCallback for event handlers
  - Implement skeleton loaders
  - _Requirements: 1.1, 1.3, 5.1, 7.1, 7.2_

- [ ] 5.1 Refactor Dashboard component


  - Replace existing data fetching with useDashboardData hook
  - Remove fetchQuickAddProducts from useEffect
  - Add skeleton loader component for loading state
  - Memoize StatsCards and RecentOrdersList components
  - _Requirements: 1.1, 5.1, 7.1_

- [ ] 5.2 Implement prefetch on hover
  - Add onMouseEnter handler to "Browse Products" button
  - Trigger prefetch after 500ms hover
  - Clear timeout on mouse leave
  - _Requirements: 6.2, 6.3_

- [x] 5.3 Add skeleton loaders


  - Create DashboardSkeleton component
  - Show skeleton for stats cards
  - Show skeleton for recent orders list
  - Replace LinearProgress with skeleton loaders
  - _Requirements: 5.1_
-


- [x] 6. Implement Quick Add Modal with infinite scroll




  - Refactor Quick Add Modal to use useQuickAddProducts hook
  - Implement Intersection Observer for infinite scroll
  - Add loading indicators for pagination
  - Show "No more products" message when complete
  - _Requirements: 2.1, 2.2, 2.4, 5.2_

- [x] 6.1 Refactor Quick Add Modal


  - Replace existing product fetching with useQuickAddProducts hook
  - Remove manual pagination state management
  - Use products, loading, hasMore from hook
  - _Requirements: 2.1, 2.2_


- [x] 6.2 Implement Intersection Observer

  - Create observer ref for scroll trigger
  - Set up IntersectionObserver with 0.5 threshold
  - Trigger loadMore when observer target is visible
  - Clean up observer on unmount
  - _Requirements: 2.2, 2.4_


- [x] 6.3 Add pagination UI elements

  - Show loading spinner while fetching next page
  - Add invisible div as observer target at list bottom
  - Display "No more products" message when hasMore is false
  - Show total product count in modal title


  - _Requirements: 2.4, 2.5_


- [x] 7. Implement error handling and retry logic




  - Create DashboardErrorHandler class
  - Implement retry with exponential backoff
  - Add user-friendly error messages
  - Handle network and auth errors specifically
  - _Requirements: 5.3, 5.4, 5.5_


- [x] 7.1 Create DashboardErrorHandler class

  - Implement handleFetchError method with context-specific messages
  - Detect network errors and show appropriate message
  - Detect auth errors and redirect to login
  - Show generic error message for other errors
  - _Requirements: 5.3_


- [x] 7.2 Implement retry with backoff

  - Create retryWithBackoff method
  - Implement exponential backoff (2^n * 1000ms)
  - Limit to 3 retry attempts
  - Throw last error if all retries fail
  - _Requirements: 5.3_

- [x] 7.3 Add error states to hooks


  - Add error state to useDashboardData
  - Add error state to useQuickAddProducts

  - Display error messages using toast notifications

  - Provide retry option in 
error messages
  - _Requirements: 5.3, 5.5_
-

- [x] 8. Add performance monitoring




  - Create DashboardPerformanceMonitor class
  - Track key performance metrics
  - Log metrics to console (or analytics)
  - Measure async operations
  - _Requirements: 1.3_

- [x] 8.1 Create DashboardPerformanceMonitor class


  - Implement trackMetric method
  - Implement measureAsync wrapper
  - Track initialLoadTime, statsQueryTime, ordersQueryTime
  - Track quickAddFirstPageTime and cacheHitRate
  - _Requirements: 1.3_

- [x] 8.2 Integrate performance monitoring


  - Wrap fetchEssentialData with measureAsync
  - Wrap fetchQuickAddProducts with measureAsync
  - Track cache hit/miss ratio
  - Log performance metrics to console
  - _Requirements: 1.3_
-

- [x] 9. Update cache invalidation on data modifications




  - Invalidate stats cache when orders are modified
  - Invalidate products cache when products are added
  - Clear all cache on manual refresh
  - _Requirements: 3.4_


- [x] 9.1 Add cache invalidation to handleQuickAdd

  - Call invalidateCache(['stats', 'quickAddProducts']) after adding products
  - Refresh dashboard data after successful add
  - _Requirements: 3.4_


- [x] 9.2 Add cache invalidation hooks

  - Export invalidateCache function from DashboardDataService
  - Call invalidation when user performs data-modifying actions
  - _Requirements: 3.4_
-

- [x] 10. Run database migrations




  - Execute dashboard_optimization_migration.sql
  - Verify SQL functions are created
  - Verify indexes are created
  - Test query performance
  - _Requirements: 4.1, 4.5_



- [ ] 11. Test and validate performance improvements


  - Measure initial dashboard load time (target: < 2 seconds)
  - Measure Quick Add modal open time (target: < 500ms with prefetch)
  - Measure pagination load time (target: < 300ms per page)
  - Verify cache hit rate
  - Test with large datasets (10,000+ products)
  - _Requirements: 1.3, 2.3_

- [ ] 12. Update documentation
  - Document new DashboardDataService API
  - Document custom hooks usage
  - Add performance optimization notes
  - Update README with caching strategy
  - _Requirements: All_
