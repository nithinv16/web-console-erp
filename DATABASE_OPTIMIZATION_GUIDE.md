# Database Query Optimization Guide

## Overview

This guide documents the database query optimization implementation for the ERP system. The optimization focuses on improving query performance, reducing response times, and ensuring the system can scale to handle large data volumes.

## Implementation Summary

### 1. Composite Indexes

Composite indexes have been created for common query patterns that filter on multiple columns:

- **Inventory Queries**: `(company_id, product_id, warehouse_id)`
- **Order Queries**: `(company_id, status, order_date)`
- **Invoice Queries**: `(company_id, status, due_date)`
- **Transaction Queries**: `(company_id, created_at)`

### 2. Partial Indexes

Partial indexes are created for specific conditions to reduce index size and improve performance:

- Active products only: `WHERE status = 'active'`
- Pending approvals: `WHERE status = 'pending'`
- Overdue invoices: `WHERE status = 'overdue'`
- Low stock items: `WHERE quantity <= 10`

### 3. Covering Indexes

Covering indexes include all columns needed for common queries to avoid table lookups:

- Product list: `(company_id, status, name, sku, selling_price, category_id)`
- Customer list: `(company_id, status, name, email, phone, customer_code)`
- Supplier list: `(company_id, status, name, email, phone, supplier_code)`

### 4. Materialized Views

Materialized views cache expensive aggregation queries:

#### mv_inventory_valuation
- Caches inventory value calculations
- Includes profit margins and potential revenue
- Refresh: Hourly or on-demand

#### mv_sales_analytics
- Monthly sales metrics by customer
- Includes order count, revenue, and discounts
- Refresh: Daily

#### mv_purchase_analytics
- Monthly purchase metrics by supplier
- Includes spend and lead time analysis
- Refresh: Daily

#### mv_product_performance
- Product sales performance metrics
- Revenue and quantity sold by month
- Refresh: Daily

#### mv_customer_aging
- Accounts receivable aging analysis
- Categorized by 30/60/90 day buckets
- Refresh: Daily

### 5. Query Monitoring Functions

#### get_slow_queries(min_duration_ms)
Returns queries exceeding the specified duration threshold.

```sql
SELECT * FROM get_slow_queries(1000); -- Queries over 1 second
```

#### get_table_sizes()
Returns size information for all tables including row counts and disk usage.

```sql
SELECT * FROM get_table_sizes();
```

#### get_index_usage()
Returns index usage statistics to identify unused indexes.

```sql
SELECT * FROM get_index_usage();
```

#### find_missing_indexes()
Identifies tables that might benefit from additional indexes.

```sql
SELECT * FROM find_missing_indexes();
```

### 6. Maintenance Functions

#### refresh_all_materialized_views()
Refreshes all materialized views concurrently.

```sql
SELECT refresh_all_materialized_views();
```

#### refresh_materialized_view(view_name)
Refreshes a specific materialized view.

```sql
SELECT refresh_materialized_view('mv_inventory_valuation');
```

#### perform_database_maintenance()
Runs VACUUM ANALYZE on all tables to update statistics and reclaim space.

```sql
SELECT perform_database_maintenance();
```

## Usage

### Applying the Optimization Script

Run the optimization script on your database:

```bash
psql -U your_user -d your_database -f sql/database_query_optimization.sql
```

Or using Supabase CLI:

```bash
supabase db push
```

### Using the Query Optimization Service

```typescript
import { QueryOptimizationService } from '@/lib/services/query-optimization'

// Refresh materialized views
await QueryOptimizationService.refreshAllMaterializedViews()

// Get slow queries
const slowQueries = await QueryOptimizationService.getSlowQueries(1000)

// Get optimization recommendations
const recommendations = await QueryOptimizationService.getOptimizationRecommendations()

// Get inventory valuation (from materialized view)
const valuation = await QueryOptimizationService.getInventoryValuation(companyId)

// Get sales analytics (from materialized view)
const sales = await QueryOptimizationService.getSalesAnalytics(companyId, '2024-01-01', '2024-12-31')
```

### Accessing the Admin Dashboard

Navigate to `/settings/database-optimization` to access the database optimization dashboard where you can:

- View slow queries
- Monitor table sizes
- Check index usage
- Identify missing indexes
- View connection statistics
- Refresh materialized views
- Run database maintenance

## Performance Recommendations

### 1. Connection Pooling

Configure connection pooling in your Supabase project settings:

- **Pool Size**: 15-20 connections for production
- **Pool Timeout**: 30 seconds
- **Idle Timeout**: 10 minutes

### 2. Query Caching

Use React Query or SWR for client-side caching:

```typescript
import { useQuery } from '@tanstack/react-query'

const { data } = useQuery({
  queryKey: ['inventory', companyId],
  queryFn: () => QueryOptimizationService.getInventoryValuation(companyId),
  staleTime: 5 * 60 * 1000, // 5 minutes
  cacheTime: 10 * 60 * 1000, // 10 minutes
})
```

### 3. Materialized View Refresh Schedule

Set up a cron job or scheduled task to refresh materialized views:

**Hourly** (for frequently changing data):
- `mv_inventory_valuation`

**Daily** (for analytical data):
- `mv_sales_analytics`
- `mv_purchase_analytics`
- `mv_product_performance`
- `mv_customer_aging`

Example cron job:
```bash
# Refresh inventory valuation every hour
0 * * * * psql -U user -d db -c "SELECT refresh_materialized_view('mv_inventory_valuation');"

# Refresh analytics daily at 2 AM
0 2 * * * psql -U user -d db -c "SELECT refresh_all_materialized_views();"
```

### 4. Database Configuration

Recommended PostgreSQL configuration for production:

```conf
# Memory Settings
shared_buffers = 1GB                    # 25% of RAM for dedicated DB server
effective_cache_size = 4GB              # Total RAM available for caching
work_mem = 16MB                         # Per-operation memory
maintenance_work_mem = 256MB            # For VACUUM, CREATE INDEX

# Query Planning
random_page_cost = 1.1                  # For SSD storage
effective_io_concurrency = 200          # For SSD storage

# Write-Ahead Log
wal_buffers = 16MB
checkpoint_completion_target = 0.9

# Query Monitoring
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.track = all
pg_stat_statements.max = 10000

# Connection Settings
max_connections = 100
```

### 5. Query Optimization Best Practices

#### Use Indexes Effectively
```typescript
// Good: Uses index on (company_id, status, order_date)
const orders = await supabase
  .from('sales_orders')
  .select('*')
  .eq('company_id', companyId)
  .eq('status', 'confirmed')
  .order('order_date', { ascending: false })
  .limit(50)

// Bad: Full table scan
const orders = await supabase
  .from('sales_orders')
  .select('*')
  .ilike('notes', '%urgent%') // No index on notes
```

#### Use Materialized Views for Aggregations
```typescript
// Good: Uses pre-computed materialized view
const analytics = await supabase
  .from('mv_sales_analytics')
  .select('*')
  .eq('company_id', companyId)

// Bad: Expensive aggregation on every request
const analytics = await supabase
  .from('sales_orders')
  .select('customer_id, total_amount.sum(), id.count()')
  .eq('company_id', companyId)
  .group('customer_id')
```

#### Limit Result Sets
```typescript
// Good: Paginated results
const products = await supabase
  .from('erp_products')
  .select('*')
  .eq('company_id', companyId)
  .range(0, 49) // First 50 records

// Bad: Fetching all records
const products = await supabase
  .from('erp_products')
  .select('*')
  .eq('company_id', companyId)
```

#### Use Specific Column Selection
```typescript
// Good: Select only needed columns
const products = await supabase
  .from('erp_products')
  .select('id, name, sku, selling_price')
  .eq('company_id', companyId)

// Bad: Selecting all columns
const products = await supabase
  .from('erp_products')
  .select('*')
  .eq('company_id', companyId)
```

## Monitoring and Maintenance

### Daily Tasks
- Check slow query log
- Monitor connection pool usage
- Review error logs

### Weekly Tasks
- Analyze index usage statistics
- Check for missing indexes
- Review table sizes and growth

### Monthly Tasks
- Run database maintenance (VACUUM ANALYZE)
- Review and optimize slow queries
- Update table statistics
- Archive old data if needed

### Quarterly Tasks
- Review and update indexes based on usage patterns
- Optimize materialized view refresh schedules
- Capacity planning based on growth trends
- Performance testing under load

## Troubleshooting

### Slow Queries

1. Identify slow queries:
```sql
SELECT * FROM get_slow_queries(1000);
```

2. Analyze query execution plan:
```sql
EXPLAIN ANALYZE SELECT ...;
```

3. Check for missing indexes:
```sql
SELECT * FROM find_missing_indexes();
```

### High Memory Usage

1. Check work_mem settings
2. Review complex queries with large sorts/joins
3. Consider increasing shared_buffers

### Connection Pool Exhaustion

1. Check connection statistics:
```sql
SELECT * FROM connection_stats;
```

2. Increase pool size if needed
3. Review long-running queries
4. Implement connection timeout

### Materialized View Staleness

1. Check last refresh time
2. Increase refresh frequency if needed
3. Consider using triggers for real-time updates

## Performance Metrics

### Target Metrics

- **Query Response Time**: < 2 seconds for 95th percentile
- **Page Load Time**: < 3 seconds
- **API Response Time**: < 500ms for simple queries
- **Concurrent Users**: Support 100+ concurrent users
- **Database CPU**: < 70% average utilization
- **Connection Pool**: < 80% utilization

### Monitoring Tools

- Supabase Dashboard: Database metrics and logs
- pg_stat_statements: Query performance statistics
- Custom admin dashboard: `/settings/database-optimization`

## Additional Resources

- [PostgreSQL Performance Tuning](https://wiki.postgresql.org/wiki/Performance_Optimization)
- [Supabase Performance Guide](https://supabase.com/docs/guides/platform/performance)
- [Index Types in PostgreSQL](https://www.postgresql.org/docs/current/indexes-types.html)
- [Materialized Views](https://www.postgresql.org/docs/current/rules-materializedviews.html)

## Support

For issues or questions related to database optimization:

1. Check the slow query log
2. Review the optimization recommendations in the admin dashboard
3. Consult the PostgreSQL documentation
4. Contact the development team

---

**Last Updated**: Task 85 Implementation
**Version**: 1.0
