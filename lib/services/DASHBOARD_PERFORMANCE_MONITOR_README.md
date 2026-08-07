# Dashboard Performance Monitor

## Overview

The Dashboard Performance Monitor provides comprehensive performance tracking and analysis for dashboard operations. It measures async operations, tracks cache hit rates, and logs performance metrics to help identify bottlenecks and optimize dashboard loading times.

## Features

- **Automatic Performance Tracking**: Wraps async operations to automatically measure execution time
- **Cache Metrics**: Tracks cache hits and misses to calculate cache efficiency
- **Performance Thresholds**: Warns when operations exceed predefined performance targets
- **Historical Metrics**: Maintains a rolling window of the last 100 performance measurements
- **Performance Summary**: Provides aggregated statistics for key dashboard operations

## Usage

### Basic Tracking

```typescript
import { DashboardPerformanceMonitor } from './dashboard-performance-monitor';

// Track a simple metric
DashboardPerformanceMonitor.trackMetric('myOperation', 150);
```

### Measuring Async Operations

```typescript
// Wrap an async function to automatically track its performance
const result = await DashboardPerformanceMonitor.measureAsync(
  'fetchData',
  async () => {
    return await fetchDataFromAPI();
  }
);
```

### Cache Tracking

```typescript
// Track cache hits
if (cachedData) {
  DashboardPerformanceMonitor.trackCacheHit();
  return cachedData;
}

// Track cache misses
DashboardPerformanceMonitor.trackCacheMiss();
const freshData = await fetchFreshData();
```

### Getting Performance Summary

```typescript
// Get performance summary
const summary = DashboardPerformanceMonitor.getSummary();
console.log('Initial Load Time:', summary.initialLoadTime);
console.log('Cache Hit Rate:', summary.cacheHitRate);

// Or log the full summary
DashboardPerformanceMonitor.logSummary();
```

## Tracked Metrics

The following metrics are automatically tracked in the dashboard:

### Core Metrics

- **initialLoadTime**: Time to fetch essential dashboard data (stats + recent orders)
- **statsQueryTime**: Time to fetch business statistics
- **ordersQueryTime**: Time to fetch recent orders
- **quickAddFirstPageTime**: Time to fetch first page of Quick Add products
- **cacheHitRate**: Percentage of requests served from cache

### Performance Thresholds

The monitor warns when operations exceed these thresholds:

- `fetchEssentialData`: 2000ms (2 seconds)
- `fetchQuickAddProducts`: 500ms
- `fetchBusinessStats`: 1000ms (1 second)
- `fetchRecentOrders`: 1000ms (1 second)

## Integration

The performance monitor is integrated into the following services:

### DashboardDataService

All data fetching methods are wrapped with performance monitoring:

```typescript
public async fetchEssentialData(userId: string) {
  return DashboardPerformanceMonitor.measureAsync('fetchEssentialData', async () => {
    // Fetch logic with cache tracking
    if (cachedData) {
      DashboardPerformanceMonitor.trackCacheHit();
    } else {
      DashboardPerformanceMonitor.trackCacheMiss();
    }
    // ...
  });
}
```

## API Reference

### Methods

#### `trackMetric(name: string, duration: number): void`
Manually track a performance metric.

#### `measureAsync<T>(name: string, fn: () => Promise<T>): Promise<T>`
Wrap an async function to automatically measure and track its execution time.

#### `trackCacheHit(): void`
Record a cache hit event.

#### `trackCacheMiss(): void`
Record a cache miss event.

#### `getCacheHitRate(): number`
Get the cache hit rate as a percentage (0-100).

#### `getMetrics(): PerformanceMetric[]`
Get all tracked metrics.

#### `getAverageMetric(name: string): number`
Get the average duration for a specific metric name.

#### `getSummary(): DashboardMetrics`
Get a summary of all key dashboard performance metrics.

#### `logSummary(): void`
Log the performance summary to the console.

#### `reset(): void`
Reset all metrics and cache statistics.

## Console Output

The monitor logs performance information to the console:

```
[Performance] fetchEssentialData: 1234.56ms
[Performance] fetchBusinessStats: 456.78ms
[Performance] fetchRecentOrders: 234.56ms
[Performance Warning] fetchEssentialData took 2500.00ms (threshold: 2000ms)
```

## Performance Summary Example

```
=== Dashboard Performance Summary ===
Initial Load Time: 1234.56ms
Stats Query Time: 456.78ms
Orders Query Time: 234.56ms
Quick Add First Page: 123.45ms
Cache Hit Rate: 75.50%
====================================
```

## Best Practices

1. **Use measureAsync for all async operations**: This ensures consistent tracking across the codebase
2. **Track cache hits/misses**: This helps optimize caching strategies
3. **Monitor the summary regularly**: Use `logSummary()` to identify performance trends
4. **Set appropriate thresholds**: Adjust thresholds based on your performance requirements
5. **Reset metrics when needed**: Use `reset()` to clear metrics between test runs

## Performance Targets

Based on requirements, the dashboard should meet these targets:

- Initial dashboard load: < 2 seconds
- Quick Add modal open (with prefetch): < 500ms
- Pagination load: < 300ms per page
- Cache hit rate: > 70% for optimal performance

## Troubleshooting

### High Load Times

If you see consistently high load times:

1. Check the cache hit rate - low rates indicate caching issues
2. Review database query performance
3. Check network latency
4. Verify database indexes are in place

### Low Cache Hit Rate

If cache hit rate is below 50%:

1. Verify cache TTL is appropriate (default: 5 minutes)
2. Check if cache is being invalidated too frequently
3. Review cache key generation logic
4. Ensure prefetching is working correctly

## Related Documentation

- [Dashboard Data Service](./DASHBOARD_DATA_SERVICE_README.md)
- [Dashboard Queries](./DASHBOARD_QUERIES_README.md)
- [Dashboard Error Handler](./DASHBOARD_ERROR_HANDLER_README.md)
