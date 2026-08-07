# Dashboard Optimization Migration Guide

## Overview

This guide explains how to apply the dashboard optimization migration that includes:
- SQL aggregation functions for order and product statistics
- Database indexes for improved query performance

## Migration File

**Location:** `sql/dashboard_optimization_migration.sql`

## What This Migration Creates

### 1. SQL Functions

#### `get_order_stats(seller_id UUID)`
Aggregates order statistics for a seller including:
- Total orders count
- Pending orders count
- Revenue metrics (today, this month, this year)
- Customer counts (unique, new, repeat)

**Usage Example:**
```sql
SELECT * FROM get_order_stats('your-seller-uuid-here');
```

#### `get_product_stats(seller_id UUID)`
Aggregates product statistics for a seller including:
- Total products count
- Low stock products count (stock < 10)

**Usage Example:**
```sql
SELECT * FROM get_product_stats('your-seller-uuid-here');
```

### 2. Database Indexes

The migration creates the following indexes for performance optimization:

| Index Name | Table | Columns | Purpose |
|------------|-------|---------|---------|
| `idx_master_products_search` | master_products | Full-text (name, brand, category) | Quick Add modal search |
| `idx_master_products_category` | master_products | category | Category filtering |
| `idx_master_products_name` | master_products | name | Alphabetical sorting |
| `idx_orders_seller_created` | orders | seller_id, created_at DESC | Recent orders query |
| `idx_orders_seller_status` | orders | seller_id, status | Pending orders count |
| `idx_products_seller_stock` | products | seller_id, stock_available | Low stock alerts |
| `idx_orders_seller_date_amount` | orders | seller_id, created_at, total_amount | Revenue calculations |
| `idx_orders_seller_retailer` | orders | seller_id, retailer_id, created_at | Customer statistics |

## How to Apply the Migration

### Method 1: Supabase Dashboard (Recommended)

1. **Open Supabase Dashboard**
   - Navigate to your Supabase project: https://app.supabase.com
   - Select your project

2. **Open SQL Editor**
   - Click on "SQL Editor" in the left sidebar
   - Click "New query"

3. **Copy Migration SQL**
   - Open the file `sql/dashboard_optimization_migration.sql`
   - Copy the entire contents

4. **Execute Migration**
   - Paste the SQL into the SQL Editor
   - Click "Run" or press `Ctrl+Enter` (Windows) / `Cmd+Enter` (Mac)

5. **Verify Success**
   - Check the output panel for success messages
   - Look for "Function created successfully" and "Index created successfully" messages

### Method 2: Supabase CLI

If you have the Supabase CLI installed:

```bash
# Navigate to project root
cd /path/to/your/project

# Apply the migration
supabase db push --file sql/dashboard_optimization_migration.sql
```

### Method 3: Manual Execution via psql

If you have direct PostgreSQL access:

```bash
psql -h your-db-host -U postgres -d postgres -f sql/dashboard_optimization_migration.sql
```

## Verification

After running the migration, verify that everything was created successfully:

### Check Functions

```sql
-- List the new functions
SELECT 
  routine_name,
  routine_type,
  data_type
FROM information_schema.routines 
WHERE routine_schema = 'public' 
  AND routine_name IN ('get_order_stats', 'get_product_stats');
```

Expected output: 2 functions

### Check Indexes

```sql
-- List the new indexes
SELECT 
  indexname,
  tablename,
  indexdef
FROM pg_indexes 
WHERE schemaname = 'public' 
  AND indexname LIKE 'idx_%'
  AND (
    indexname LIKE '%master_products%' OR
    indexname LIKE '%orders_seller%' OR
    indexname LIKE '%products_seller%'
  )
ORDER BY tablename, indexname;
```

Expected output: 8 indexes

### Test Functions

```sql
-- Test get_order_stats (replace with actual seller_id)
SELECT * FROM get_order_stats('00000000-0000-0000-0000-000000000000');

-- Test get_product_stats (replace with actual seller_id)
SELECT * FROM get_product_stats('00000000-0000-0000-0000-000000000000');
```

## Performance Testing

After applying the migration, you can test query performance improvements:

### Before Optimization (Example)
```sql
-- Old approach: Fetch all orders and count in application
SELECT * FROM orders WHERE seller_id = 'your-uuid';
-- Then count and aggregate in JavaScript
```

### After Optimization
```sql
-- New approach: Use aggregation function
SELECT * FROM get_order_stats('your-uuid');
-- Returns pre-aggregated statistics in milliseconds
```

### Measure Query Performance

```sql
-- Enable timing
\timing on

-- Test order stats query
EXPLAIN ANALYZE SELECT * FROM get_order_stats('your-seller-uuid');

-- Test product stats query
EXPLAIN ANALYZE SELECT * FROM get_product_stats('your-seller-uuid');

-- Test master products search with index
EXPLAIN ANALYZE 
SELECT * FROM master_products 
WHERE to_tsvector('english', name || ' ' || brand || ' ' || category) 
  @@ to_tsquery('english', 'search_term')
LIMIT 50;
```

## Expected Performance Improvements

| Query Type | Before | After | Improvement |
|------------|--------|-------|-------------|
| Dashboard initial load | 5-10s | <2s | 60-80% faster |
| Order statistics | 2-3s | <100ms | 95% faster |
| Product statistics | 1-2s | <50ms | 97% faster |
| Quick Add search | 1-2s | <300ms | 85% faster |
| Recent orders | 500ms | <100ms | 80% faster |

## Rollback

If you need to rollback this migration, run:

```sql
-- Drop functions
DROP FUNCTION IF EXISTS get_order_stats(UUID);
DROP FUNCTION IF EXISTS get_product_stats(UUID);

-- Drop indexes
DROP INDEX IF EXISTS idx_master_products_search;
DROP INDEX IF EXISTS idx_master_products_category;
DROP INDEX IF EXISTS idx_master_products_name;
DROP INDEX IF EXISTS idx_orders_seller_created;
DROP INDEX IF EXISTS idx_orders_seller_status;
DROP INDEX IF EXISTS idx_products_seller_stock;
DROP INDEX IF EXISTS idx_orders_seller_date_amount;
DROP INDEX IF EXISTS idx_orders_seller_retailer;
```

## Troubleshooting

### Issue: "permission denied for function"

**Solution:** Ensure you're running the migration with sufficient privileges (service role or postgres user).

### Issue: "relation does not exist"

**Solution:** Verify that the required tables (orders, products, master_products) exist in your database.

### Issue: "index already exists"

**Solution:** The migration uses `CREATE INDEX IF NOT EXISTS`, so this shouldn't happen. If it does, the index already exists and you can safely ignore the error.

### Issue: Functions return no data

**Solution:** This is normal if you don't have any data in the tables yet. The functions will return zeros/nulls for empty tables.

## Next Steps

After successfully applying this migration:

1. ✅ Proceed to Task 2: Implement dashboard data service with caching
2. ✅ Update dashboard queries to use the new SQL functions
3. ✅ Test the performance improvements
4. ✅ Monitor query execution times in production

## Support

For issues or questions:
- Review the design document: `.kiro/specs/page-loading-fix/design.md`
- Check the requirements: `.kiro/specs/page-loading-fix/requirements.md`
- Consult the task list: `.kiro/specs/page-loading-fix/tasks.md`

## Related Files

- Migration SQL: `sql/dashboard_optimization_migration.sql`
- Migration runner script: `scripts/run-dashboard-migration.js`
- Design document: `.kiro/specs/page-loading-fix/design.md`
