# Database Functions Reference Guide

This document provides detailed information about all database functions created in the migration.

## Inventory Management Functions

### calculate_current_inventory

**Purpose:** Calculate real-time inventory levels for a product in a warehouse

**Signature:**
```sql
calculate_current_inventory(
    p_product_id UUID,
    p_warehouse_id UUID
) RETURNS TABLE (
    quantity INTEGER,
    reserved_quantity INTEGER,
    available_quantity INTEGER,
    average_cost DECIMAL(12,2)
)
```

**Usage Example:**
```sql
-- Get current inventory for a specific product in a warehouse
SELECT * FROM calculate_current_inventory(
    'product-uuid-here',
    'warehouse-uuid-here'
);
```

**Returns:**
- `quantity`: Total quantity in warehouse
- `reserved_quantity`: Quantity reserved for orders
- `available_quantity`: Quantity available for new orders
- `average_cost`: Weighted average cost per unit

---

### get_inventory_valuation

**Purpose:** Calculate total inventory value for a company or warehouse

**Signature:**
```sql
get_inventory_valuation(
    p_company_id UUID,
    p_warehouse_id UUID DEFAULT NULL
) RETURNS TABLE (
    product_id UUID,
    product_name VARCHAR(255),
    quantity INTEGER,
    average_cost DECIMAL(12,2),
    total_value DECIMAL(15,2)
)
```

**Usage Examples:**
```sql
-- Get inventory valuation for entire company
SELECT * FROM get_inventory_valuation('company-uuid-here');

-- Get inventory valuation for specific warehouse
SELECT * FROM get_inventory_valuation(
    'company-uuid-here',
    'warehouse-uuid-here'
);

-- Get total inventory value
SELECT SUM(total_value) as total_inventory_value
FROM get_inventory_valuation('company-uuid-here');
```

---

## Alert Generation Functions

### generate_expiry_alerts

**Purpose:** Generate alerts for products approaching expiry date (30, 15, 7 days)

**Signature:**
```sql
generate_expiry_alerts() RETURNS INTEGER
```

**Usage Example:**
```sql
-- Generate expiry alerts (returns count of alerts created)
SELECT generate_expiry_alerts();

-- Schedule to run daily
-- Add to cron job or scheduled function
```

**Alert Levels:**
- `critical`: 7 days or less to expiry
- `warning`: 8-15 days to expiry
- `info`: 16-30 days to expiry

---

### generate_reorder_alerts

**Purpose:** Generate alerts for products below reorder point

**Signature:**
```sql
generate_reorder_alerts() RETURNS INTEGER
```

**Usage Example:**
```sql
-- Generate reorder alerts (returns count of alerts created)
SELECT generate_reorder_alerts();

-- View generated alerts
SELECT 
    p.name,
    w.name as warehouse,
    ra.current_quantity,
    ra.reorder_point,
    ra.suggested_order_quantity
FROM reorder_alerts ra
JOIN erp_products p ON p.id = ra.product_id
JOIN warehouses w ON w.id = ra.warehouse_id
WHERE ra.alert_status = 'pending'
AND ra.is_acknowledged = false;
```

---

## Permission Management Functions

### has_permission

**Purpose:** Check if a user has a specific permission

**Signature:**
```sql
has_permission(
    p_user_id UUID,
    p_company_id UUID,
    p_module VARCHAR(50),
    p_action VARCHAR(50)
) RETURNS BOOLEAN
```

**Usage Examples:**
```sql
-- Check if user can create inventory records
SELECT has_permission(
    auth.uid(),
    'company-uuid-here',
    'inventory',
    'create'
);

-- Use in WHERE clause
SELECT * FROM erp_products
WHERE company_id = 'company-uuid-here'
AND has_permission(auth.uid(), company_id, 'inventory', 'read');

-- Use in application logic
DO $$
BEGIN
    IF has_permission(auth.uid(), 'company-uuid', 'sales', 'approve') THEN
        -- Approve sales order
        UPDATE sales_orders SET status = 'approved' WHERE id = 'order-uuid';
    ELSE
        RAISE EXCEPTION 'Permission denied';
    END IF;
END $$;
```

**Available Modules:**
- `inventory`
- `sales`
- `purchase`
- `finance`
- `hr`
- `manufacturing`
- `crm`
- `settings`
- `reports`

**Available Actions:**
- `create`
- `read`
- `update`
- `delete`
- `approve`
- `export`

---

### create_default_roles

**Purpose:** Create default system roles for a company

**Signature:**
```sql
create_default_roles(p_company_id UUID) RETURNS VOID
```

**Usage Example:**
```sql
-- Create default roles for a new company
SELECT create_default_roles('company-uuid-here');

-- This is automatically called when a new company is created
-- via the trigger_company_default_roles trigger
```

**Default Roles Created:**
1. **super_admin** - Full system access
2. **manager** - Department manager with approval rights
3. **sales_rep** - Sales and CRM access
4. **warehouse_staff** - Inventory operations
5. **accountant** - Financial management
6. **viewer** - Read-only access

---

## Trigger Functions

### update_current_inventory

**Purpose:** Automatically update current_inventory table when inventory transactions occur

**Trigger:** Fires AFTER INSERT on inventory_transactions

**Behavior:**
- Calculates quantity change based on transaction type
- Updates or creates current_inventory record
- Recalculates average cost using weighted average method
- Updates last_updated timestamp

**No manual invocation needed** - automatically triggered

---

### update_batch_tracking

**Purpose:** Automatically update batch_tracking table when inventory transactions with batch numbers occur

**Trigger:** Fires AFTER INSERT on inventory_transactions

**Behavior:**
- Only processes transactions with batch_number
- Updates or creates batch_tracking record
- Tracks batch quantities and expiry dates
- Links to purchase orders when applicable

**No manual invocation needed** - automatically triggered

---

## Usage Patterns

### Complete Inventory Transaction Flow

```sql
-- 1. Insert inventory transaction
INSERT INTO inventory_transactions (
    company_id, product_id, warehouse_id,
    transaction_type, quantity, unit_cost,
    batch_number, expiry_date,
    reference_type, reference_id,
    created_by
) VALUES (
    'company-uuid',
    'product-uuid',
    'warehouse-uuid',
    'in',
    100,
    10.50,
    'BATCH-2024-001',
    '2025-12-31',
    'purchase',
    'po-uuid',
    auth.uid()
);

-- 2. Triggers automatically:
--    - update_current_inventory() updates current_inventory table
--    - update_batch_tracking() updates batch_tracking table

-- 3. Check updated inventory
SELECT * FROM calculate_current_inventory(
    'product-uuid',
    'warehouse-uuid'
);

-- 4. View batch details
SELECT * FROM batch_tracking
WHERE product_id = 'product-uuid'
AND warehouse_id = 'warehouse-uuid'
AND batch_number = 'BATCH-2024-001';
```

### Permission-Based Query

```sql
-- Get products user can view
SELECT p.*
FROM erp_products p
WHERE p.company_id IN (
    SELECT company_id FROM user_roles
    WHERE user_id = auth.uid()
    AND is_active = true
)
AND has_permission(auth.uid(), p.company_id, 'inventory', 'read');
```

### Daily Alert Generation

```sql
-- Run this daily (via cron or scheduled function)
DO $$
DECLARE
    expiry_count INTEGER;
    reorder_count INTEGER;
BEGIN
    -- Generate expiry alerts
    SELECT generate_expiry_alerts() INTO expiry_count;
    RAISE NOTICE 'Generated % expiry alerts', expiry_count;
    
    -- Generate reorder alerts
    SELECT generate_reorder_alerts() INTO reorder_count;
    RAISE NOTICE 'Generated % reorder alerts', reorder_count;
END $$;
```

## Performance Considerations

1. **Indexes**: All functions use indexed columns for optimal performance
2. **Caching**: Consider caching permission checks in application layer
3. **Batch Operations**: Use bulk inserts for inventory transactions when possible
4. **Alert Generation**: Run during off-peak hours if processing large datasets

## Security Notes

- All functions use `SECURITY DEFINER` to run with elevated privileges
- RLS policies still apply to underlying table access
- Permission checks should be done at application layer as well
- Audit all permission changes through erp_audit_logs table
