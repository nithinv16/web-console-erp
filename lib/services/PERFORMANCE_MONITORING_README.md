## Performance Monitoring Service

Comprehensive performance monitoring system for tracking application performance, slow queries, alerts, and user sessions.

### Features

- **Automatic Metric Collection**: Track page loads, API calls, database queries, and memory usage
- **Slow Query Logging**: Automatically log queries exceeding thresholds
- **Performance Alerts**: Configurable alerts for performance degradation
- **Session Recording**: Track user sessions and interactions
- **Performance Dashboard**: Visual dashboard for monitoring system health
- **Trend Analysis**: Analyze performance trends over time

### Quick Start

#### 1. Run the Migration

```bash
# Apply the performance monitoring migration
psql -h your-db-host -U your-user -d your-database -f sql/performance_monitoring_migration.sql
```

#### 2. Enable Performance Monitoring in Your App

```typescript
// app/layout.tsx
import { usePerformanceMonitoring } from '@/hooks/usePerformanceMonitoring'

export default function RootLayout({ children }) {
  const { sessionId } = usePerformanceMonitoring({
    enabled: true,
    trackPageViews: true,
    trackMemory: true
  })

  return (
    <html>
      <body>{children}</body>
    </html>
  )
}
```

#### 3. Track API Calls Automatically

```typescript
// lib/supabase.ts
import { createClient } from '@supabase/supabase-js'
import { wrapSupabaseWithPerformanceTracking } from '@/lib/middleware/performance-interceptor'

export function createSupabaseClient() {
  const client = createClient(url, key)
  return wrapSupabaseWithPerformanceTracking(client, userId, companyId)
}
```

### Usage Examples

#### Track Custom Metrics

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

// Track a custom operation
const startTime = performance.now()
await heavyOperation()
const duration = performance.now() - startTime

await PerformanceMonitoringService.recordMetric({
  metric_type: 'custom',
  metric_name: 'heavy_operation',
  value: duration,
  unit: 'ms',
  metadata: { operation: 'data_processing' }
})
```

#### Track Component Render Time

```typescript
import { withPerformanceTracking } from '@/hooks/usePerformanceMonitoring'

const MyComponent = withPerformanceTracking(
  function MyComponent({ data }) {
    return <div>{data}</div>
  },
  'MyComponent'
)
```

#### Measure Async Operations

```typescript
import { usePerformanceTimer } from '@/hooks/usePerformanceMonitoring'

function MyComponent() {
  const { measureAsync } = usePerformanceTimer()

  const loadData = async () => {
    const data = await measureAsync(
      'load_products',
      () => fetchProducts(),
      { category: 'electronics' }
    )
    return data
  }

  return <button onClick={loadData}>Load Data</button>
}
```

#### Log Slow Queries

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

const startTime = performance.now()
const result = await supabase.from('products').select('*')
const duration = performance.now() - startTime

if (duration > 1000) {
  await PerformanceMonitoringService.logSlowQuery({
    query: 'SELECT * FROM products',
    duration_ms: duration,
    table_name: 'products',
    operation_type: 'SELECT',
    row_count: result.data?.length || 0
  })
}
```

#### Create Performance Alerts

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

await PerformanceMonitoringService.createAlert({
  alert_type: 'slow_page_load',
  severity: 'high',
  message: 'Dashboard page load time exceeded 3 seconds',
  metric_value: 3500,
  threshold_value: 3000,
  resolved: false
})
```

#### Get Performance Summary

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'
import { subDays } from 'date-fns'

const summary = await PerformanceMonitoringService.getPerformanceSummary(
  subDays(new Date(), 7).toISOString(),
  new Date().toISOString()
)

console.log('Average page load time:', summary.avgPageLoadTime)
console.log('Slow queries count:', summary.slowQueriesCount)
console.log('Active alerts:', summary.activeAlertsCount)
```

#### Get Performance Trends

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

const trends = await PerformanceMonitoringService.getMetricsTrend(
  startDate,
  endDate,
  'page_load',
  'day'
)

// trends = [
//   { period: '2024-01-01', avgValue: 1500, maxValue: 3000, count: 150 },
//   { period: '2024-01-02', avgValue: 1600, maxValue: 2800, count: 145 },
//   ...
// ]
```

#### Track User Sessions

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

// Start session
await PerformanceMonitoringService.startSession(
  sessionId,
  userId,
  companyId,
  { browser: 'Chrome', os: 'Windows' }
)

// Update session
await PerformanceMonitoringService.updateSession(sessionId, {
  page_views: 5,
  interactions: 12,
  errors: 0
})

// End session
await PerformanceMonitoringService.endSession(sessionId)
```

### Performance Thresholds

Default thresholds can be configured:

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

// Update threshold
PerformanceMonitoringService.updateThreshold('page_load', {
  warning_threshold: 2500,
  critical_threshold: 5000,
  enabled: true
})

// Get all thresholds
const thresholds = PerformanceMonitoringService.getThresholds()
```

### Database Functions

The migration creates several useful database functions:

#### Get Performance Summary

```sql
SELECT * FROM get_performance_summary(
  '2024-01-01'::timestamptz,
  '2024-01-31'::timestamptz,
  'company-id'::uuid
);
```

#### Get Top Slow Queries

```sql
SELECT * FROM get_top_slow_queries(
  '2024-01-01'::timestamptz,
  '2024-01-31'::timestamptz,
  10,  -- limit
  'company-id'::uuid
);
```

#### Get Performance Trends

```sql
SELECT * FROM get_performance_trends(
  'page_load',
  '2024-01-01'::timestamptz,
  '2024-01-31'::timestamptz,
  'day',
  'company-id'::uuid
);
```

#### Get Alert Statistics

```sql
SELECT * FROM get_alert_statistics(
  '2024-01-01'::timestamptz,
  '2024-01-31'::timestamptz,
  'company-id'::uuid
);
```

#### Clean Up Old Data

```sql
-- Clean up data older than 30 days
SELECT * FROM cleanup_old_performance_data(30);
```

#### Refresh Performance Dashboard

```sql
-- Refresh the materialized view
SELECT refresh_performance_dashboard();
```

### Performance Dashboard

Access the performance dashboard at `/settings/performance`:

- **Metrics Overview**: Summary of key performance indicators
- **Slow Queries**: List of queries exceeding thresholds
- **Alerts History**: Performance alerts and their status
- **Performance Trends**: Visual charts showing performance over time

### Best Practices

1. **Set Appropriate Thresholds**: Configure thresholds based on your application's requirements
2. **Regular Monitoring**: Check the dashboard regularly for performance issues
3. **Clean Up Old Data**: Run cleanup periodically to manage database size
4. **Investigate Slow Queries**: Optimize queries that consistently appear in slow query logs
5. **Resolve Alerts Promptly**: Address performance alerts to maintain system health
6. **Track Critical Paths**: Focus monitoring on critical user journeys
7. **Use Session Recording**: Analyze user sessions to understand performance impact

### Maintenance

#### Scheduled Tasks

Set up cron jobs or scheduled tasks for:

1. **Refresh Dashboard** (every hour):
   ```sql
   SELECT refresh_performance_dashboard();
   ```

2. **Clean Up Old Data** (daily):
   ```sql
   SELECT cleanup_old_performance_data(30);
   ```

3. **Generate Performance Reports** (weekly):
   ```typescript
   const summary = await PerformanceMonitoringService.getPerformanceSummary(
     startDate,
     endDate
   )
   // Send email report
   ```

#### Database Indexes

The migration creates indexes for optimal query performance:

- `idx_performance_metrics_type`: Fast filtering by metric type
- `idx_performance_metrics_timestamp`: Fast time-range queries
- `idx_slow_query_logs_duration`: Fast sorting by duration
- `idx_performance_alerts_active`: Fast retrieval of active alerts

### Troubleshooting

#### High Memory Usage

If memory usage is consistently high:

1. Check for memory leaks in components
2. Review large data structures in state
3. Implement pagination for large lists
4. Use virtual scrolling for long lists

#### Slow Page Loads

If page load times are high:

1. Check network tab for slow resources
2. Optimize images (use WebP, lazy loading)
3. Implement code splitting
4. Use CDN for static assets

#### Slow Database Queries

If queries are slow:

1. Review slow query logs
2. Add missing indexes
3. Optimize query structure
4. Use materialized views for complex queries

#### Too Many Alerts

If you're getting too many alerts:

1. Adjust thresholds to more realistic values
2. Investigate root causes
3. Implement performance optimizations
4. Consider alert aggregation

### API Reference

See the TypeScript interfaces in `lib/services/performance-monitoring.ts` for complete API documentation.

### Related Documentation

- [Frontend Performance Guide](../../../FRONTEND_PERFORMANCE_GUIDE.md)
- [Database Optimization Guide](../../../DATABASE_OPTIMIZATION_GUIDE.md)
- [Caching Strategy Guide](../../../CACHING_STRATEGY_GUIDE.md)
