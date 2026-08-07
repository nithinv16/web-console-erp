# Stock Reorder Management - Quick Start Guide

## Overview

The Stock Reorder Management module helps you monitor inventory levels and automatically generate purchase requisitions when stock falls below defined thresholds.

## Prerequisites

1. Database migration applied: `sql/reorder_management_migration.sql`
2. Products configured with reorder points and minimum stock levels
3. Warehouses set up and active
4. Current inventory data populated

## Quick Setup

### 1. Apply Database Migration

```bash
# Run the reorder management migration
psql -h your-db-host -U your-user -d your-database -f sql/reorder_management_migration.sql
```

This creates:
- `purchase_requisitions` table
- `reorder_alerts` table
- Helper functions for reorder calculations
- Automatic purchase requisition generation function

### 2. Configure Product Reorder Settings

For each product, set the following in the `erp_products` table:

```sql
UPDATE erp_products
SET 
  reorder_point = 50,        -- Alert when stock falls below this
  min_stock_level = 20,      -- Minimum acceptable stock
  max_stock_level = 200,     -- Maximum stock capacity (optional)
  lead_time_days = 7         -- Supplier lead time
WHERE sku = 'PROD-001';
```

**Recommended Settings:**
- **Reorder Point**: Lead time demand + safety stock
- **Min Stock Level**: Safety stock (buffer for unexpected demand)
- **Max Stock Level**: Storage capacity or economic order quantity
- **Lead Time**: Average supplier delivery time in days

## Using the Reorder Management System

### Access the Reorder Management Page

Navigate to: `/inventory/reorder`

### View Reorder Alerts

The page displays two main sections:

1. **Reorder Alerts Card** (Top)
   - Shows active alerts for products below reorder point
   - Color-coded by severity:
     - 🔴 Critical: Out of stock
     - 🟠 High: Below minimum stock
     - 🔵 Medium: Below 50% of reorder point
     - ⚪ Low: Below reorder point
   - Filter by All/Unacknowledged
   - Acknowledge alerts when addressed
   - Create requisitions directly from alerts

2. **Reorder Items Table** (Bottom)
   - Detailed list of all products needing reorder
   - Shows current quantity, reorder point, suggested order quantity
   - Displays supplier information and lead time
   - Estimated cost calculations
   - Bulk selection and requisition creation

### Create Purchase Requisitions

#### Method 1: From Alert
1. Click the shopping cart icon next to an alert
2. Review and adjust the suggested quantity
3. Set priority (low, medium, high, urgent)
4. Add notes if needed
5. Click "Create Requisition"

#### Method 2: From Reorder Items Table
1. Click the shopping cart icon next to a product
2. Customize quantity, cost, and priority
3. Add notes
4. Click "Create Requisition"

#### Method 3: Bulk Creation
1. Select multiple items using checkboxes
2. Click "Create Requisitions (X)" button
3. System creates requisitions with auto-calculated quantities

### Filter and Export

**Filter by Warehouse:**
- Use the warehouse dropdown to view items for specific locations

**Export to CSV:**
- Click "Export CSV" to download reorder data
- Includes product details, quantities, and supplier information

## Automated Workflows

### Automatic Alert Generation

Set up a scheduled job to generate alerts automatically:

```typescript
// Example: Run every hour
import { ReorderService } from '@/lib/services/reorder'
import { createClient } from '@/lib/supabase'

async function generateReorderAlerts() {
  const supabase = createClient()
  const reorderService = new ReorderService(supabase)
  
  // Get all companies
  const companies = await getAllCompanies()
  
  for (const company of companies) {
    const alertCount = await reorderService.generateReorderAlerts(company.id)
    console.log(`Generated ${alertCount} alerts for ${company.name}`)
  }
}
```

### Automatic Purchase Requisition Creation

Use the database function to auto-generate requisitions:

```sql
-- Run as a scheduled job (e.g., daily at 9 AM)
SELECT * FROM auto_generate_purchase_requisitions(
  'your-company-uuid',
  'system-user-uuid'
);
```

This automatically:
- Identifies all products below reorder point
- Calculates optimal order quantities
- Creates purchase requisitions with appropriate priority
- Skips products with existing pending requisitions

## Common Workflows

### Daily Reorder Review

1. **Morning Review**
   - Open `/inventory/reorder`
   - Review unacknowledged alerts
   - Check critical and high-severity items first

2. **Create Requisitions**
   - Select items to reorder
   - Use bulk creation for efficiency
   - Adjust quantities for special circumstances

3. **Acknowledge Alerts**
   - Mark alerts as acknowledged after creating requisitions
   - Keeps alert list clean and actionable

### Weekly Reorder Planning

1. **Export Data**
   - Export reorder items to CSV
   - Share with procurement team

2. **Supplier Coordination**
   - Review lead times
   - Check supplier availability
   - Negotiate bulk discounts

3. **Adjust Settings**
   - Update reorder points based on demand patterns
   - Modify min/max levels seasonally

## Understanding Severity Levels

The system calculates severity automatically:

- **Critical** (🔴): Current quantity = 0 (Out of stock)
- **High** (🟠): Current quantity < Min stock level
- **Medium** (🔵): Current quantity < 50% of reorder point
- **Low** (⚪): Current quantity ≤ Reorder point

## Suggested Order Quantity Calculation

The system calculates suggested quantities intelligently:

**If Max Stock Level is Set:**
```
Suggested Qty = Max Stock Level - Current Quantity
```

**If No Max Stock Level:**
```
Suggested Qty = MAX(Reorder Point × 2, Min Stock Level × 3) - Current Quantity
```

This ensures:
- Adequate stock to avoid immediate reorder
- Economic order quantities
- Buffer for demand variability

## Best Practices

### 1. Set Realistic Reorder Points

```
Reorder Point = (Average Daily Demand × Lead Time Days) + Safety Stock
```

Example:
- Average daily demand: 10 units
- Lead time: 7 days
- Safety stock: 20 units
- Reorder point: (10 × 7) + 20 = 90 units

### 2. Regular Review Cycle

- **Daily**: Review critical and high-severity alerts
- **Weekly**: Review all reorder items and adjust settings
- **Monthly**: Analyze reorder patterns and optimize settings

### 3. Acknowledge Alerts Promptly

- Acknowledge alerts after creating requisitions
- Keeps the system clean and actionable
- Helps track which items have been addressed

### 4. Use Bulk Operations

- Select multiple items for bulk requisition creation
- More efficient than creating one at a time
- Ensures consistent processing

### 5. Monitor Supplier Performance

- Track lead times
- Update product settings based on actual delivery times
- Adjust reorder points for unreliable suppliers

### 6. Seasonal Adjustments

- Increase reorder points before high-demand seasons
- Reduce for slow periods
- Update min/max levels accordingly

## Troubleshooting

### No Items Showing in Reorder List

**Check:**
1. Are reorder points configured for products?
2. Is current inventory below reorder points?
3. Are products marked as active?
4. Is the warehouse filter excluding items?

**Solution:**
```sql
-- Check product reorder settings
SELECT sku, name, reorder_point, min_stock_level
FROM erp_products
WHERE company_id = 'your-company-id'
  AND reorder_point IS NULL;

-- Update products without reorder points
UPDATE erp_products
SET reorder_point = 50, min_stock_level = 20
WHERE reorder_point IS NULL AND status = 'active';
```

### Alerts Not Generating

**Check:**
1. Is the alert generation function being called?
2. Are there products below reorder point?
3. Are alerts being created but already acknowledged?

**Solution:**
```typescript
// Manually generate alerts
const alertCount = await reorderService.generateReorderAlerts(companyId)
console.log(`Generated ${alertCount} alerts`)
```

### Requisitions Not Creating

**Check:**
1. User permissions for creating requisitions
2. Product and warehouse exist and are active
3. Quantity is greater than zero
4. Database constraints are satisfied

**Solution:**
```typescript
try {
  await reorderService.createPurchaseRequisition(companyId, data, userId)
} catch (error) {
  console.error('Requisition creation failed:', error)
  // Check error details for specific issue
}
```

### Incorrect Suggested Quantities

**Check:**
1. Product reorder settings (reorder_point, min_stock_level, max_stock_level)
2. Current inventory accuracy
3. Reserved quantity calculations

**Solution:**
```sql
-- Verify product settings
SELECT 
  p.sku,
  p.name,
  p.reorder_point,
  p.min_stock_level,
  p.max_stock_level,
  ci.quantity as current_qty,
  ci.reserved_quantity,
  ci.available_quantity
FROM erp_products p
LEFT JOIN current_inventory ci ON p.id = ci.product_id
WHERE p.id = 'product-uuid';
```

## API Reference

### Get Reorder Items

```typescript
const items = await reorderService.getReorderItems(companyId, {
  warehouse_id: 'optional-warehouse-id',
  severity: 'critical' // optional: 'low' | 'medium' | 'high' | 'critical'
})
```

### Create Purchase Requisition

```typescript
const requisition = await reorderService.createPurchaseRequisition(
  companyId,
  {
    product_id: 'product-uuid',
    warehouse_id: 'warehouse-uuid',
    quantity: 100,
    estimated_cost: 5000,
    priority: 'high', // 'low' | 'medium' | 'high' | 'urgent'
    notes: 'Optional notes'
  },
  userId
)
```

### Bulk Create Requisitions

```typescript
const result = await reorderService.bulkCreatePurchaseRequisitions(
  companyId,
  [
    { product_id: 'prod1', warehouse_id: 'wh1', quantity: 100, estimated_cost: 5000 },
    { product_id: 'prod2', warehouse_id: 'wh1', quantity: 50, estimated_cost: 2500 }
  ],
  userId
)
```

### Get Reorder Alerts

```typescript
const alerts = await reorderService.getReorderAlerts(companyId, {
  warehouse_id: 'optional-warehouse-id',
  alert_type: 'out_of_stock', // optional
  severity: 'critical', // optional
  is_acknowledged: false // optional
})
```

### Acknowledge Alert

```typescript
await reorderService.acknowledgeAlert(alertId, userId)
```

### Generate Alerts

```typescript
const alertCount = await reorderService.generateReorderAlerts(companyId)
```

## Next Steps

1. **Configure Products**: Set reorder points for all active products
2. **Test Workflow**: Create a test product with low stock and verify alerts
3. **Set Up Automation**: Schedule alert generation and requisition creation
4. **Train Users**: Show team how to use the reorder management page
5. **Monitor Performance**: Track reorder accuracy and adjust settings

## Support

For issues or questions:
- Check the detailed documentation: `lib/services/REORDER_MODULE_README.md`
- Review database schema: `sql/reorder_management_migration.sql`
- Examine service code: `lib/services/reorder.ts`

## Related Modules

- **Inventory Management**: Tracks current stock levels
- **Product Management**: Configures reorder settings
- **Purchase Order Management**: Converts requisitions to POs
- **Warehouse Management**: Manages warehouse locations
- **Supplier Management**: Maintains supplier information
