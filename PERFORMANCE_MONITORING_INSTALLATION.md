# Performance Monitoring Installation Guide

## Quick Installation

Follow these steps to install and configure the performance monitoring system.

### Step 1: Run Database Migration

```bash
# Connect to your database and run the migration
psql -h your-db-host -U your-user -d your-database -f sql/performance_monitoring_migration.sql
```

Or if using Supabase:
1. Open Supabase Dashboard
2. Go to SQL Editor
3. Copy contents of `sql/performance_monitoring_migration.sql`
4. Execute the SQL

### Step 2: Verify Installation

Check that tables were created:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_name IN (
  'performance_metrics',
  'slow_query_logs',
  'performance_alerts',
  'session_recordings',
  'performance_thresholds'
);
```

You should see all 5 tables listed.

### Step 3: Enable Performance Monitoring (Optional)

Add to your root layout for automatic tracking:

```typescript
// app/layout.tsx
'use client'

import { usePerformanceMonitoring } from '@/hooks/usePerformanceMonitoring'

export default function RootLayout({ children }) {
  usePerformanceMonitoring({
    enabled: process.env.NODE_ENV === 'production', // Enable in production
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

### Step 4: Access Dashboard

Navigate to `/settings/performance` to view the performance dashboard.

## Configuration

### Adjust Thresholds

```typescript
import { PerformanceMonitoringService } from '@/lib/services/performance-monitoring'

// Update thresholds based on your needs
PerformanceMonitoringService.updateThreshold('page_load', {
  warning_threshold: 2500,
  critical_threshold: 6000,
  enabled: true
})
```

### Set Up Maintenance Tasks

Create a cron job or scheduled task:

```bash
# Refresh dashboard every hour
0 * * * * psql -c "SELECT refresh_performance_dashboard();"

# Clean up old data daily (keep 30 days)
0 0 * * * psql -c "SELECT cleanup_old_performance_data(30);"
```

## Verification

1. ✅ Navigate through your application
2. ✅ Check `/settings/performance` dashboard
3. ✅ Verify metrics are being collected
4. ✅ Test slow query logging (run a slow query)
5. ✅ Check alerts are created when thresholds exceeded

## Troubleshooting

**No data appearing:**
- Check browser console for errors
- Verify migration completed successfully
- Ensure RLS policies allow data insertion

**Dashboard is slow:**
- Run: `SELECT refresh_performance_dashboard();`
- Clean up old data: `SELECT cleanup_old_performance_data(30);`

**Too many alerts:**
- Adjust thresholds to more realistic values
- Review and optimize slow queries

## Next Steps

1. Read [Quick Start Guide](PERFORMANCE_MONITORING_QUICK_START.md)
2. Review [Full Documentation](lib/services/PERFORMANCE_MONITORING_README.md)
3. Configure thresholds for your application
4. Set up automated maintenance tasks
5. Monitor and optimize based on collected data

## Support

For detailed usage examples and API reference, see:
- [Quick Start Guide](PERFORMANCE_MONITORING_QUICK_START.md)
- [Service README](lib/services/PERFORMANCE_MONITORING_README.md)
- [Completion Summary](TASK_90_COMPLETION_SUMMARY.md)
