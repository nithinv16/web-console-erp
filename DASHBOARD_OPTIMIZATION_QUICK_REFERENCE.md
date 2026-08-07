# Dashboard Optimization - Quick Reference

## 🚀 Quick Start

### Check Migration Status
```bash
node scripts/test-dashboard-migration.js
```

### Use Optimized Functions

#### Get Order Statistics
```typescript
const { data } = await supabase
  .rpc('get_order_stats', { seller_id: userId });

// Returns:
// {
//   total: number,
//   pending: number,
//   today_revenue: number,
//   month_revenue: number,
//   year_revenue: number,
//   unique_customers: number,
//   new_customers: number,
//   repeat_customers: number
// }
```

#### Get Product Statistics
```typescript
const { data } = await supabase
  .rpc('get_product_stats', { seller_id: userId });

// Returns:
// {
//   total: number,
//   low_stock: number
// }
```

## 📊 Performance Targets

| Metric | Before | After | Target |
|--------|--------|-------|--------|
| Dashboard Load | 5-10s | <2s | ✅ 2s |
| Quick Add Modal | 3-5s | <500ms | ✅ 500ms |
| Stats Query | Multiple | Single | ✅ 1 query |
| Pagination | N/A | 50 items | ✅ 50/page |

## 🔍 Available Indexes

### Master Products
- `idx_master_products_search` - Full-text search (GIN)
- `idx_master_products_category` - Category filter
- `idx_master_products_name` - Alphabetical sort

### Orders
- `idx_orders_seller_created` - Recent orders
- `idx_orders_seller_status` - Status filter
- `idx_orders_seller_date_amount` - Revenue calc
- `idx_orders_seller_retailer` - Customer stats

### Products
- `idx_products_seller_stock` - Low stock queries

## 💡 Usage Examples

### Dashboard Stats (Optimized)
```typescript
// OLD WAY (Multiple queries)
const orders = await supabase.from('orders').select('*');
const pending = orders.filter(o => o.status === 'pending');
const revenue = orders.reduce((sum, o) => sum + o.total_amount, 0);

// NEW WAY (Single RPC call)
const { data: stats } = await supabase
  .rpc('get_order_stats', { seller_id: userId });
// All stats in one query! 🚀
```

### Quick Add Products (Paginated)
```typescript
// With pagination and search
const { data, count } = await supabase
  .from('master_products')
  .select('*', { count: 'exact' })
  .or('name.ilike.%search%,brand.ilike.%search%')
  .range(0, 49) // First 50 items
  .order('name');
```

### Recent Orders (Indexed)
```typescript
// Uses idx_orders_seller_created for fast retrieval
const { data } = await supabase
  .from('orders')
  .select('id, total_amount, status, created_at')
  .eq('seller_id', userId)
  .order('created_at', { ascending: false })
  .limit(5);
```

## 🛠️ Troubleshooting

### Function Not Found
```bash
# Check if migration applied
node scripts/test-dashboard-migration.js

# If not, apply migration via Supabase Dashboard
# See: DASHBOARD_MIGRATION_GUIDE.md
```

### Slow Queries
```sql
-- Check index usage
SELECT indexname, idx_scan
FROM pg_stat_user_indexes
WHERE indexname LIKE 'idx_%'
ORDER BY idx_scan DESC;

-- Analyze tables
ANALYZE orders;
ANALYZE products;
ANALYZE master_products;
```

### Cache Issues
```typescript
// Clear cache
dashboardService.clearCache();

// Invalidate specific cache
dashboardService.invalidateCache(['stats', 'quickAddProducts']);
```

## 📚 Documentation

- **Full Guide**: `DASHBOARD_MIGRATION_GUIDE.md`
- **Design Doc**: `.kiro/specs/page-loading-fix/design.md`
- **Requirements**: `.kiro/specs/page-loading-fix/requirements.md`
- **Migration SQL**: `sql/dashboard_optimization_migration.sql`

## ✅ Verification Checklist

- [ ] Migration applied successfully
- [ ] Test script passes all tests
- [ ] Functions return data correctly
- [ ] Indexes are being used
- [ ] Query performance meets targets
- [ ] Dashboard loads in <2 seconds
- [ ] Quick Add modal opens in <500ms

## 🎯 Next Tasks

1. ✅ Task 10: Database migrations (COMPLETE)
2. 🔄 Task 11: Test and validate performance
3. 🔄 Task 12: Update documentation

## 📞 Support

Run diagnostics:
```bash
node scripts/test-dashboard-migration.js
```

Check Supabase logs for detailed errors.
