# Dashboard Optimization Migration Guide

This guide explains how to apply the dashboard optimization migration to improve query performance.

## Overview

The migration creates:
- **SQL Functions**: Aggregated statistics queries for orders and products
- **Database Indexes**: Performance indexes for faster queries

## Prerequisites

- Access to Supabase Dashboard
- Service role key configured in `.env.local`
- Database backup (recommended)

## Migration Steps

### Option 1: Supabase Dashboard (Recommended)

1. **Open Supabase SQL Editor**
   - Navigate to: https://xcpznnkpjgyrpbvpnvit.supabase.co/project/_/sql
   - Or: Supabase Dashboard → SQL Editor

2. **Create New Query**
   - Click "New query" button

3. **Copy Migration SQL**
   - Open `sql/dashboard_optimization_migration.sql`
   - Copy entire contents

4. **Execute Migration**
   - Paste SQL into the editor
   - Click "Run" button
   - Wait for completion

5. **Verify Success**
   - Check for success messages in output
   - Should see: "Function get_order_stats created successfully"
   - Should see: "Function get_product_stats created successfully"
   - Should see: Multiple index creation confirmations

### Option 2: Supabase CLI

```bash
# Install Supabase CLI if not already installed
npm install -g supabase

# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref xcpznnkpjgyrpbvpnvit

# Apply migration
supabase db push --file sql/dashboard_optimization_migration.sql
```

### Option 3: Node.js Script

```bash
# Run the migration checker
node scripts/apply-dashboard-migration.js

# Follow the instructions provided by the script
```

## Verification

After applying the migration, verify it worked:

```bash
# Run the test script
node scripts/test-dashboard-migration.js
```

The test script will:
- ✅ Verify `get_order_stats` function exists
- ✅ Verify `get_product_stats` function exists
- ✅ Test database indexes
- ✅ Measure query performance

### Manual Verification

You can also verify manually in Supabase SQL Editor:

```sql
-- Check if functions exist
SELECT routine_name, routine_type 
FROM information_schema.routines 
WHERE routine_name IN ('get_order_stats', 'get_product_stats');

-- Check if indexes exist
SELECT indexname, tablename 
FROM pg_indexes 
WHERE indexname LIKE 'idx_%' 
  AND tablename IN ('master_products', 'orders', 'products');

-- Test get_order_stats function
SELECT * FROM get_order_stats('YOUR_SELLER_ID_HERE');

-- Test get_product_stats function
SELECT * FROM get_product_stats('YOUR_SELLER_ID_HERE');
```

## What Gets Created

### SQL Functions

#### 1. `get_order_stats(seller_id UUID)`
Returns aggregated order statistics:
- `total`: Total number of orders
- `pending`: Number of pending orders
- `today_revenue`: Revenue for today
- `month_revenue`: Revenue for current month
- `year_revenue`: Revenue for current year
- `unique_customers`: Total unique customers
- `new_customers`: New customers this month
- `repeat_customers`: Repeat customers

#### 2. `get_product_stats(seller_id UUID)`
Returns aggregated product statistics:
- `total`: Total number of products
- `low_stock`: Number of products with stock < 10

### Database Indexes

#### Master Products Table
- `idx_master_products_search`: Full-text search (GIN index)
- `idx_master_products_category`: Category filtering
- `idx_master_products_name`: Alphabetical sorting

#### Orders Table
- `idx_orders_seller_created`: Seller + date composite index
- `idx_orders_seller_status`: Seller + status index
- `idx_orders_seller_date_amount`: Revenue calculations
- `idx_orders_seller_retailer`: Customer statistics

#### Products Table
- `idx_products_seller_stock`: Low stock queries

## Performance Impact

### Before Migration
- Dashboard load time: 5-10 seconds
- Quick Add modal: 3-5 seconds
- Stats calculation: Multiple full table scans

### After Migration
- Dashboard load time: < 2 seconds (target)
- Quick Add modal: < 500ms (with prefetch)
- Stats calculation: Single aggregated query

### Expected Improvements
- **70-80% reduction** in dashboard load time
- **90% reduction** in database query count
- **Instant** cached responses after first load

## Troubleshooting

### Error: "function does not exist"
**Solution**: Migration not applied yet. Follow steps above to apply.

### Error: "permission denied"
**Solution**: Ensure you're using the service role key, not anon key.

### Error: "relation does not exist"
**Solution**: Required tables (orders, products, master_products) don't exist. Run base ERP migration first.

### Slow Performance After Migration
**Possible causes**:
1. Indexes still building (wait 5-10 minutes)
2. Database needs VACUUM ANALYZE
3. Insufficient data to benefit from indexes

**Solution**:
```sql
-- Analyze tables to update statistics
ANALYZE orders;
ANALYZE products;
ANALYZE master_products;

-- Check index usage
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE indexname LIKE 'idx_%'
ORDER BY idx_scan DESC;
```

## Rollback

If you need to rollback the migration:

```sql
-- Remove functions
DROP FUNCTION IF EXISTS get_order_stats(UUID);
DROP FUNCTION IF EXISTS get_product_stats(UUID);

-- Remove indexes
DROP INDEX IF EXISTS idx_master_products_search;
DROP INDEX IF EXISTS idx_master_products_category;
DROP INDEX IF EXISTS idx_master_products_name;
DROP INDEX IF EXISTS idx_orders_seller_created;
DROP INDEX IF EXISTS idx_orders_seller_status;
DROP INDEX IF EXISTS idx_products_seller_stock;
DROP INDEX IF EXISTS idx_orders_seller_date_amount;
DROP INDEX IF EXISTS idx_orders_seller_retailer;
```

## Next Steps

After successful migration:

1. ✅ Update dashboard components to use new RPC functions
2. ✅ Implement caching layer (DashboardDataService)
3. ✅ Add pagination to Quick Add modal
4. ✅ Monitor performance metrics
5. ✅ Adjust indexes based on actual usage patterns

## Support

If you encounter issues:
1. Check Supabase logs for detailed error messages
2. Verify environment variables are correct
3. Ensure database tables exist
4. Run test script for diagnostics

## References

- Migration file: `sql/dashboard_optimization_migration.sql`
- Test script: `scripts/test-dashboard-migration.js`
- Design document: `.kiro/specs/page-loading-fix/design.md`
- Requirements: `.kiro/specs/page-loading-fix/requirements.md`
