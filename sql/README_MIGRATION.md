# ERP Database Migration Guide

## Overview

This directory contains SQL migration scripts for the comprehensive ERP system. The migrations are designed to be run in sequence to build up the complete database schema.

## Migration Files

### 01_rbac_and_foundation_migration.sql

**Purpose:** Foundation and RBAC (Role-Based Access Control) setup

**What it creates:**
1. **RBAC Tables**
   - `roles` - System and custom roles
   - `user_roles` - User-role assignments

2. **Enhanced Profiles**
   - Adds `department_id`, `employee_id`, `permissions`, `is_active`, `last_login`, `last_activity` to profiles table

3. **Inventory Tracking Tables**
   - `batch_tracking` - Batch/lot number tracking
   - `serial_tracking` - Serial number tracking
   - `expiry_alerts` - Automated expiry alerts
   - `reorder_alerts` - Low stock alerts

4. **Performance Indexes**
   - Comprehensive indexes on all tables for optimal query performance

5. **Row Level Security (RLS)**
   - Company-based data isolation policies
   - User-based access control

6. **Database Functions**
   - `calculate_current_inventory()` - Real-time inventory calculations
   - `update_current_inventory()` - Automatic inventory updates
   - `update_batch_tracking()` - Batch quantity management
   - `generate_expiry_alerts()` - Automated expiry alert generation
   - `generate_reorder_alerts()` - Automated reorder alert generation
   - `get_inventory_valuation()` - Inventory value calculations
   - `has_permission()` - Permission checking
   - `create_default_roles()` - Default role creation

7. **Triggers**
   - Automatic inventory updates on transactions
   - Batch tracking updates
   - Timestamp management
   - Default role creation for new companies

8. **Default System Roles**
   - Super Administrator
   - Manager
   - Sales Representative
   - Warehouse Staff
   - Accountant
   - Viewer

9. **Helper Views**
   - `user_permissions_view` - Denormalized permissions
   - `inventory_with_batches` - Inventory with batch details
   - `products_needing_reorder` - Low stock products
   - `expiring_products` - Products approaching expiry

## How to Run Migrations

### Option 1: Using Supabase Dashboard

1. Log in to your Supabase project dashboard
2. Navigate to the SQL Editor
3. Copy the contents of `01_rbac_and_foundation_migration.sql`
4. Paste into the SQL Editor
5. Click "Run" to execute

### Option 2: Using Supabase CLI

```bash
# Make sure you're in the project root
supabase db push --file sql/01_rbac_and_foundation_migration.sql
```

### Option 3: Using Node.js Script

```javascript
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

async function runMigration() {
  const sql = fs.readFileSync('./sql/01_rbac_and_foundation_migration.sql', 'utf8')
  const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql })
  
  if (error) {
    console.error('Migration failed:', error)
  } else {
    console.log('Migration completed successfully')
  }
}

runMigration()
```

## Post-Migration Steps

### 1. Create Default Roles for Existing Companies

If you have existing companies in your database, run:

```sql
SELECT create_default_roles(id) FROM companies;
```

### 2. Assign Roles to Users

```sql
-- Example: Assign super_admin role to a user
INSERT INTO user_roles (user_id, role_id, company_id)
SELECT 
    'user-uuid-here',
    r.id,
    'company-uuid-here'
FROM roles r
WHERE r.code = 'super_admin' 
AND r.company_id = 'company-uuid-here';
```

### 3. Set Up Scheduled Jobs (Optional)

For automated alert generation, set up cron jobs or scheduled functions:

```sql
-- Run daily to generate expiry alerts
SELECT generate_expiry_alerts();

-- Run hourly to generate reorder alerts
SELECT generate_reorder_alerts();
```

## Verification

After running the migration, verify the setup:

```sql
-- Check if tables were created
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('roles', 'user_roles', 'batch_tracking', 'serial_tracking');

-- Check if indexes were created
SELECT indexname 
FROM pg_indexes 
WHERE schemaname = 'public' 
AND indexname LIKE 'idx_%';

-- Check if functions were created
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_type = 'FUNCTION';

-- Check if default roles were created
SELECT company_id, code, name 
FROM roles 
WHERE is_system_role = true;
```

## Rollback (If Needed)

If you need to rollback this migration:

```sql
-- Drop tables (in reverse order of dependencies)
DROP TABLE IF EXISTS reorder_alerts CASCADE;
DROP TABLE IF EXISTS expiry_alerts CASCADE;
DROP TABLE IF EXISTS serial_tracking CASCADE;
DROP TABLE IF EXISTS batch_tracking CASCADE;
DROP TABLE IF EXISTS user_roles CASCADE;
DROP TABLE IF EXISTS roles CASCADE;

-- Remove columns from profiles
ALTER TABLE profiles DROP COLUMN IF EXISTS department_id;
ALTER TABLE profiles DROP COLUMN IF EXISTS employee_id;
ALTER TABLE profiles DROP COLUMN IF EXISTS permissions;
ALTER TABLE profiles DROP COLUMN IF EXISTS is_active;
ALTER TABLE profiles DROP COLUMN IF EXISTS last_login;
ALTER TABLE profiles DROP COLUMN IF EXISTS last_activity;

-- Remove columns from erp_products
ALTER TABLE erp_products DROP COLUMN IF EXISTS tracking_method;
ALTER TABLE erp_products DROP COLUMN IF EXISTS batch_enabled;
ALTER TABLE erp_products DROP COLUMN IF EXISTS serial_enabled;
ALTER TABLE erp_products DROP COLUMN IF EXISTS expiry_enabled;

-- Drop functions
DROP FUNCTION IF EXISTS calculate_current_inventory;
DROP FUNCTION IF EXISTS update_current_inventory;
DROP FUNCTION IF EXISTS update_batch_tracking;
DROP FUNCTION IF EXISTS generate_expiry_alerts;
DROP FUNCTION IF EXISTS generate_reorder_alerts;
DROP FUNCTION IF EXISTS get_inventory_valuation;
DROP FUNCTION IF EXISTS has_permission;
DROP FUNCTION IF EXISTS create_default_roles;

-- Drop views
DROP VIEW IF EXISTS user_permissions_view;
DROP VIEW IF EXISTS inventory_with_batches;
DROP VIEW IF EXISTS products_needing_reorder;
DROP VIEW IF EXISTS expiring_products;
```

## Troubleshooting

### Issue: Foreign key constraint errors

**Solution:** Ensure that the base ERP schema (companies, departments, employees, etc.) exists before running this migration.

### Issue: Permission denied errors

**Solution:** Make sure you're using a service role key or have sufficient database permissions.

### Issue: Function already exists errors

**Solution:** The script uses `CREATE OR REPLACE FUNCTION` so this shouldn't happen. If it does, manually drop the function first.

## Next Steps

After completing this migration:

1. Proceed to Task 2: TypeScript Type Definitions
2. Update your application code to use the new RBAC system
3. Implement permission checks in your API routes
4. Test the inventory tracking features
5. Set up automated alert generation

## Support

For issues or questions about this migration:
- Check the design document at `.kiro/specs/comprehensive-erp-system/design.md`
- Review the requirements at `.kiro/specs/comprehensive-erp-system/requirements.md`
- Consult the task list at `.kiro/specs/comprehensive-erp-system/tasks.md`
