# Dashboard Performance Monitoring - Quick Start Guide

## Overview

The Dashboard Performance Monitoring system tracks and analyzes performance metrics for dashboard operations, helping identify bottlenecks and optimize loading times.

## Quick Start

### 1. View Performance Metrics

Performance metrics are automatically logged to the browser console when you use the dashboard:

```
[Performance] fetchEssentialData: 1234.56ms
[Performance] fetchBusinessStats: 456.78ms
[Performance] fetchRecentOrders: 234.56ms
[Performance] fetchQuickAddProducts: 123.45ms
```

### 2. View Performance Summary

Open the browser console and run:

```javascript
// Import the monitor (if in a component)
import { DashboardPerformanceMonitor } from '@/lib/services/dashboard-performance-monitor';

// Log the performance summary
DashboardPerformanceMonitor.logSummary();
```

Output:
```
=== Dashboard Performance Summary ===
Initial Load Time: 1234.56ms
Stats Query Time: 456.78ms
Orders Query Time: 234.56ms
Quick Add First Page: 123.45ms
Cache Hit Rate: 75.50%
====================================
```

### 3. Get Programmatic Access to Metrics

```typescript
import { DashboardPerformanceMonitor } from '@/lib/services/dashboard-performance-monitor';

// Get summary object
const summary = DashboardPerformanceMonitor.getSummary();
console.log('Cache Hit Rate:', summary.cacheHitRate);

// Get specific metric average
const avgLoadTime = DashboardPerformanceMonitor.getAverageMetric('fetchEssentialData');

// Get cache hit rate
const hitRate = DashboardPerformanceMonitor.getCacheHitRate();
```

## What's Being Tracked

### Automatic Tracking

The following operations are automatically tracked:

1. **fetchEssentialData**: Initial dashboard load (stats + recent orders)
2. **fetchBusinessStats**: Business statistics query
3. **fetchRecentOrders**: Recent orders query
4. **fetchQuickAddProducts**: Quick Add products pagination

### Cache Metrics

- Cache hits and misses are tracked automatically
- Cache hit rate is calculated as a percentage
- Helps identify caching effectiveness

## Performance Thresholds

The system warns when operations exceed these thresholds:

| Operation | Threshold | Target |
|-----------|-----------|--------|
| Initial Load | 2000ms | < 2 seconds |
| Quick Add Products | 500ms | < 500ms |
| Stats Query | 1000ms | < 1 second |
| Orders Query | 1000ms | < 1 second |

Warnings appear in the console:
```
[Performance Warning] fetchEssentialData took 2500.00ms (threshold: 2000ms)
```

## Understanding the Metrics

### Initial Load Time
- Time to fetch and display essential dashboard data
- **Target**: < 2 seconds
- **Includes**: Stats query + Orders query + cache checks

### Cache Hit Rate
- Percentage of requests served from cache
- **Target**: > 70%
- **Formula**: (hits / (hits + misses)) × 100

### Query Times
- Individual query execution times
- **Target**: < 1 second each
- **Helps identify**: Slow database queries

## Optimization Tips

### If Initial Load is Slow (> 2 seconds)

1. **Check cache hit rate**: Should be > 70%
2. **Verify database indexes**: Run the migration script
3. **Check network latency**: Use browser DevTools Network tab
4. **Review query complexity**: Check DashboardQueries implementation

### If Cache Hit Rate is Low (< 50%)

1. **Increase cache TTL**: Default is 5 minutes
2. **Reduce cache invalidation**: Only invalidate when data changes
3. **Enable prefetching**: Hover over "Browse Products" button
4. **Check cache key generation**: Ensure consistent keys

### If Quick Add is Slow (> 500ms)

1. **Verify prefetching works**: Should prefetch on dashboard load
2. **Check pagination size**: Default is 50 products
3. **Review search filters**: Complex filters may slow queries
4. **Verify database indexes**: Especially for search queries

## Testing Performance

### Manual Testing

1. Open the dashboard
2. Open browser console (F12)
3. Refresh the page
4. Observe performance logs
5. Run `DashboardPerformanceMonitor.logSummary()`

### Automated Testing

```typescript
import { DashboardPerformanceMonitor } from '@/lib/services/dashboard-performance-monitor';

// Reset metrics before test
DashboardPerformanceMonitor.reset();

// Perform operations
await dashboardService.fetchEssentialData(userId);

// Check metrics
const summary = DashboardPerformanceMonitor.getSummary();
expect(summary.initialLoadTime).toBeLessThan(2000);
expect(summary.cacheHitRate).toBeGreaterThan(70);
```

## Monitoring in Production

### Enable Performance Logging

Performance metrics are logged to console by default. In production, you may want to:

1. **Send to analytics**: Integrate with your analytics service
2. **Set up alerts**: Alert when thresholds are exceeded
3. **Track trends**: Monitor performance over time
4. **User segmentation**: Track performance by user type

### Example: Send to Analytics

```typescript
// Modify trackMetric in dashboard-performance-monitor.ts
static trackMetric(name: string, duration: number): void {
  // ... existing code ...
  
  // Send to analytics
  if (typeof window !== 'undefined' && window.analytics) {
    window.analytics.track('Dashboard Performance', {
      metric: name,
      duration,
      timestamp: Date.now()
    });
  }
}
```

## Troubleshooting

### No Metrics Appearing

1. Check browser console is open
2. Verify you're on the dashboard page
3. Ensure performance monitoring is imported
4. Check for JavaScript errors

### Inconsistent Metrics

1. Clear cache and reload
2. Reset metrics: `DashboardPerformanceMonitor.reset()`
3. Check network conditions
4. Verify database is responsive

### High Variance in Metrics

1. **Cold start**: First load is always slower
2. **Network conditions**: Variable network speeds
3. **Database load**: High database load affects queries
4. **Cache state**: Cache misses are slower

## Best Practices

1. **Monitor regularly**: Check performance summary weekly
2. **Set baselines**: Establish baseline metrics for comparison
3. **Test with real data**: Use production-like datasets
4. **Consider user context**: Mobile vs desktop, network speed
5. **Track trends**: Monitor performance over time, not just snapshots

## Related Documentation

- [Dashboard Optimization Guide](./DASHBOARD_OPTIMIZATION_QUICK_START.md)
- [Dashboard Data Service](./lib/services/DASHBOARD_DATA_SERVICE_README.md)
- [Performance Monitor API](./lib/services/DASHBOARD_PERFORMANCE_MONITOR_README.md)

## Support

For issues or questions:
1. Check the [Dashboard Performance Monitor README](./lib/services/DASHBOARD_PERFORMANCE_MONITOR_README.md)
2. Review console logs for warnings
3. Verify database migrations are applied
4. Check cache configuration
