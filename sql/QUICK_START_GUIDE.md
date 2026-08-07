# Quick Start Guide - Database Schema Enhancement

## 🚀 Get Started in 5 Minutes

This guide will help you quickly deploy and test the database schema enhancement.

---

## Step 1: Run the Migration (Choose One Method)

### Method A: Supabase Dashboard (Recommended for First-Time)

1. Open your Supabase project dashboard
2. Go to **SQL Editor**
3. Click **New Query**
4. Copy the entire contents of `sql/01_rbac_and_foundation_migration.sql`
5. Paste into the editor
6. Click **Run** (or press Ctrl+Enter)
7. Wait for completion (should take 10-30 seconds)

### Method B: Command Line (For Automation)

```bash
# Using psql
psql $DATABASE_URL -f sql/01_rbac_and_foundation_migration.sql

# Or using Supabase CLI
supabase db push --file sql/01_rbac_and_foundation_migration.sql
```

### Method C: Node.js Script

Create `scripts/run-migration.js`:

```javascript
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

async function runMigration() {
  console.log('Starting migration...')
  const sql = fs.readFileSync('./sql/01_rbac_and_foundation_migration.sql', 'utf8')
  
  // Split by semicolons and execute
  const statements = sql.split(';').filter(s => s.trim())
  
  for (const statement of statements) {
    if (statement.trim()) {
      const { error } = await supabase.rpc('exec_sql', { 
        sql_query: statement + ';' 
      })
      if (error) {
        console.error('Error:', error)
        break
      }
    }
  }
  
  console.log('Migration completed!')
}

runMigration()
```

Run with: `node scripts/run-migration.js`

---

## Step 2: Validate the Migration

Run the validation script:

```sql
-- Copy and run sql/test_migration.sql in SQL Editor
-- You should see all ✓ marks
```

Expected output:
```
✓ All tables created successfully
✓ All profile columns added successfully
✓ All erp_products columns added successfully
✓ Key indexes created successfully
✓ All functions created successfully
✓ All views created successfully
✓ RLS enabled on all required tables
✓ Functions are executable
```

---

## Step 3: Create Your First Company with Roles

```sql
-- 1. Create a company
INSERT INTO companies (name, gst_number, email)
VALUES ('My Company', 'GST123456789', 'admin@mycompany.com')
RETURNING id;
-- Note the returned ID

-- 2. Verify default roles were created
SELECT code, name, is_system_role
FROM roles
WHERE company_id = 'your-company-id-here';

-- You should see 6 roles:
-- super_admin, manager, sales_rep, warehouse_staff, accountant, viewer
```

---

## Step 4: Assign a Role to a User

```sql
-- Get your user ID
SELECT id FROM auth.users WHERE email = 'your-email@example.com';

-- Assign super_admin role
INSERT INTO user_roles (user_id, role_id, company_id)
SELECT 
    'your-user-id',
    r.id,
    'your-company-id'
FROM roles r
WHERE r.code = 'super_admin' 
AND r.company_id = 'your-company-id';

-- Verify assignment
SELECT 
    u.email,
    r.name as role_name,
    ur.is_active
FROM user_roles ur
JOIN auth.users u ON u.id = ur.user_id
JOIN roles r ON r.id = ur.role_id
WHERE ur.user_id = 'your-user-id';
```

---

## Step 5: Test Inventory Tracking

```sql
-- 1. Create a warehouse
INSERT INTO warehouses (company_id, name, code)
VALUES ('your-company-id', 'Main Warehouse', 'WH-001')
RETURNING id;

-- 2. Create a product with batch tracking
INSERT INTO erp_products (
    company_id, sku, name, 
    tracking_method, batch_enabled, expiry_enabled,
    reorder_point, min_stock_level
)
VALUES (
    'your-company-id', 'PROD-001', 'Test Product',
    'batch', true, true,
    50, 20
)
RETURNING id;

-- 3. Add inventory with batch
INSERT INTO inventory_transactions (
    company_id, product_id, warehouse_id,
    transaction_type, quantity, unit_cost,
    batch_number, expiry_date,
    created_by
)
VALUES (
    'your-company-id',
    'your-product-id',
    'your-warehouse-id',
    'in',
    100,
    10.50,
    'BATCH-2024-001',
    '2025-12-31',
    auth.uid()
);

-- 4. Check current inventory (auto-updated by trigger)
SELECT * FROM current_inventory
WHERE product_id = 'your-product-id'
AND warehouse_id = 'your-warehouse-id';

-- 5. Check batch tracking (auto-updated by trigger)
SELECT * FROM batch_tracking
WHERE product_id = 'your-product-id'
AND batch_number = 'BATCH-2024-001';
```

---

## Step 6: Test Permission System

```sql
-- Check if user has permission
SELECT has_permission(
    auth.uid(),
    'your-company-id',
    'inventory',
    'create'
);
-- Should return true if user has super_admin role

-- Test with different permission
SELECT has_permission(
    auth.uid(),
    'your-company-id',
    'finance',
    'approve'
);
```

---

## Step 7: Generate Alerts

```sql
-- Generate expiry alerts
SELECT generate_expiry_alerts();
-- Returns count of alerts generated

-- View expiry alerts
SELECT * FROM expiring_products
WHERE company_id = 'your-company-id';

-- Generate reorder alerts
SELECT generate_reorder_alerts();

-- View reorder alerts
SELECT * FROM products_needing_reorder
WHERE company_id = 'your-company-id';
```

---

## Step 8: Test Inventory Valuation

```sql
-- Get inventory valuation for company
SELECT 
    product_name,
    quantity,
    average_cost,
    total_value
FROM get_inventory_valuation('your-company-id')
ORDER BY total_value DESC;

-- Get total inventory value
SELECT SUM(total_value) as total_inventory_value
FROM get_inventory_valuation('your-company-id');
```

---

## Common Tasks

### Add a Custom Role

```sql
INSERT INTO roles (company_id, code, name, description, permissions)
VALUES (
    'your-company-id',
    'custom_role',
    'Custom Role Name',
    'Description of the role',
    '{
        "inventory": ["read", "create"],
        "sales": ["read"]
    }'::jsonb
);
```

### Update Role Permissions

```sql
UPDATE roles
SET permissions = permissions || '{
    "reports": ["read", "export"]
}'::jsonb
WHERE code = 'sales_rep'
AND company_id = 'your-company-id';
```

### Remove Expired User Roles

```sql
UPDATE user_roles
SET is_active = false
WHERE expires_at < NOW()
AND is_active = true;
```

### View User Permissions

```sql
SELECT * FROM user_permissions_view
WHERE user_id = auth.uid()
AND company_id = 'your-company-id';
```

### Check Inventory with Batches

```sql
SELECT * FROM inventory_with_batches
WHERE company_id = 'your-company-id'
AND warehouse_id = 'your-warehouse-id';
```

---

## Troubleshooting

### Issue: "relation does not exist"

**Solution:** Make sure base tables (companies, warehouses, erp_products) exist first. Run the base ERP schema if needed.

### Issue: "permission denied"

**Solution:** Use service role key, not anon key, for migrations.

### Issue: "function already exists"

**Solution:** The script uses `CREATE OR REPLACE`, so this shouldn't happen. If it does, the function will be replaced.

### Issue: RLS blocking queries

**Solution:** 
```sql
-- Temporarily disable RLS for testing (dev only!)
ALTER TABLE roles DISABLE ROW LEVEL SECURITY;

-- Re-enable when done
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
```

---

## Next Steps

1. ✅ Migration complete
2. ✅ Validation passed
3. ✅ Test data created
4. 📝 Update TypeScript types (Task 2)
5. 🔧 Implement service layer (Task 3)
6. 🔐 Build RBAC UI (Task 4)

---

## Useful Queries

### System Health Check

```sql
-- Check table sizes
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- Check index usage
SELECT 
    schemaname,
    tablename,
    indexname,
    idx_scan as index_scans
FROM pg_stat_user_indexes
ORDER BY idx_scan DESC;
```

### Data Summary

```sql
-- Count records in new tables
SELECT 
    'roles' as table_name, COUNT(*) as count FROM roles
UNION ALL
SELECT 'user_roles', COUNT(*) FROM user_roles
UNION ALL
SELECT 'batch_tracking', COUNT(*) FROM batch_tracking
UNION ALL
SELECT 'serial_tracking', COUNT(*) FROM serial_tracking
UNION ALL
SELECT 'expiry_alerts', COUNT(*) FROM expiry_alerts
UNION ALL
SELECT 'reorder_alerts', COUNT(*) FROM reorder_alerts;
```

---

## 🎉 Congratulations!

You've successfully deployed the database schema enhancement. Your ERP system now has:

- ✅ Enterprise RBAC
- ✅ Advanced inventory tracking
- ✅ Automated alerts
- ✅ Performance optimization
- ✅ Secure multi-tenancy

Ready to build the application layer! 🚀
