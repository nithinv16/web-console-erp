# Inventory Transaction System - Quick Start Guide

## Overview
The Inventory Transaction System provides comprehensive stock management with real-time balance calculations, automated triggers, and user-friendly interfaces for stock adjustments and transfers.

## Quick Setup

### 1. Apply Database Migrations
```bash
# Run the inventory triggers SQL script
psql -h your-host -U your-user -d your-db -f sql/inventory_triggers.sql

# Or using Supabase CLI
supabase db push
```

### 2. Import Components
```typescript
import { InventoryService } from '@/lib/services/inventory'
import StockAdjustment from '@/components/inventory/StockAdjustment'
import StockTransfer from '@/components/inventory/StockTransfer'
import { createClient } from '@/lib/supabase'
```

## Common Use Cases

### 1. Record Stock Receipt (Purchase Order)
```typescript
const supabase = createClient()
const inventoryService = new InventoryService(supabase)

// When goods are received from supplier
const transaction = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: 'product-uuid',
    warehouse_id: 'warehouse-uuid',
    transaction_type: 'in',
    quantity: 100,
    unit_cost: 45.50,
    reference_type: 'purchase_order',
    reference_id: 'PO-001',
    batch_number: 'BATCH-2024-001',
    expiry_date: '2025-12-31'
  },
  userId
)
```

### 2. Record Stock Shipment (Sales Order)
```typescript
// When goods are shipped to customer
const transaction = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: 'product-uuid',
    warehouse_id: 'warehouse-uuid',
    transaction_type: 'out',
    quantity: 25,
    reference_type: 'sales_order',
    reference_id: 'SO-001'
  },
  userId
)
```

### 3. Stock Adjustment with UI
```typescript
'use client'

import { useState } from 'react'
import { Button } from '@mui/material'
import StockAdjustment from '@/components/inventory/StockAdjustment'

export default function InventoryPage() {
  const [adjustmentOpen, setAdjustmentOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setAdjustmentOpen(true)}>
        Adjust Stock
      </Button>

      <StockAdjustment
        open={adjustmentOpen}
        onClose={() => setAdjustmentOpen(false)}
        companyId={companyId}
        userId={userId}
        onSuccess={() => {
          // Refresh inventory data
          console.log('Stock adjusted successfully')
        }}
      />
    </>
  )
}
```

### 4. Stock Transfer Between Warehouses
```typescript
'use client'

import { useState } from 'react'
import { Button } from '@mui/material'
import StockTransfer from '@/components/inventory/StockTransfer'

export default function InventoryPage() {
  const [transferOpen, setTransferOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setTransferOpen(true)}>
        Transfer Stock
      </Button>

      <StockTransfer
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        companyId={companyId}
        userId={userId}
        onSuccess={() => {
          // Refresh inventory data
          console.log('Stock transferred successfully')
        }}
      />
    </>
  )
}
```

### 5. Check Available Stock
```typescript
// Check if product is available before creating order
const available = await inventoryService.getAvailableQuantity(
  companyId,
  productId,
  warehouseId
)

if (available >= requestedQuantity) {
  // Proceed with order
} else {
  // Show insufficient stock message
}
```

### 6. Get Inventory Balances
```typescript
// Get all inventory balances
const balances = await inventoryService.getInventoryBalances(companyId)

// Get low stock items only
const lowStock = await inventoryService.getInventoryBalances(
  companyId,
  { low_stock: true }
)

// Get inventory for specific warehouse
const warehouseInventory = await inventoryService.getInventoryBalances(
  companyId,
  { warehouse_id: 'warehouse-uuid' }
)
```

### 7. Reserve Stock for Orders
```typescript
// When order is confirmed, reserve inventory
await inventoryService.reserveInventory(
  companyId,
  productId,
  warehouseId,
  quantity
)

// When order is cancelled, release reservation
await inventoryService.releaseReservedInventory(
  companyId,
  productId,
  warehouseId,
  quantity
)
```

### 8. View Transaction History
```typescript
// Get transaction history for a product
const { transactions, total } = await inventoryService.getTransactionHistory(
  companyId,
  productId,
  {
    warehouse_id: 'warehouse-uuid',
    transaction_type: 'in',
    start_date: '2024-01-01',
    end_date: '2024-12-31',
    limit: 50,
    offset: 0
  }
)
```

### 9. Calculate Inventory Value
```typescript
// Get total inventory valuation
const { total_value, total_quantity } = await inventoryService.getInventoryValuation(
  companyId
)

console.log(`Total inventory value: $${total_value}`)
console.log(`Total units: ${total_quantity}`)
```

## Reason Codes for Adjustments

When recording stock adjustments, use these standard reason codes:

| Code | Description | Use Case |
|------|-------------|----------|
| `damaged` | Damaged Goods | Products damaged during handling |
| `expired` | Expired Products | Products past expiry date |
| `theft` | Theft/Loss | Missing inventory |
| `found` | Found Items | Discovered during count |
| `cycle_count` | Cycle Count Adjustment | Physical count variance |
| `return` | Customer Return | Returned by customer |
| `quality_issue` | Quality Issue | Failed quality check |
| `system_error` | System Error Correction | Fixing data errors |
| `other` | Other | Other reasons |

## Database Views

### Query Inventory Summary
```sql
-- Get inventory summary by product
SELECT * FROM v_inventory_summary 
WHERE company_id = 'company-uuid' 
  AND is_low_stock = true;
```

### Query Inventory by Warehouse
```sql
-- Get detailed inventory for a warehouse
SELECT * FROM v_inventory_by_warehouse 
WHERE company_id = 'company-uuid' 
  AND warehouse_id = 'warehouse-uuid';
```

### Query Expiring Batches
```sql
-- Get batches expiring soon
SELECT * FROM v_expiring_batches 
WHERE company_id = 'company-uuid' 
  AND alert_level IN ('critical', 'warning')
ORDER BY expiry_date;
```

## Error Handling

```typescript
import { ApiError, ErrorCode } from '@/lib/utils/errors'

try {
  await inventoryService.recordTransaction(...)
} catch (error) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case ErrorCode.VALIDATION_ERROR:
        // Handle validation errors
        console.error('Validation error:', error.message)
        break
      case ErrorCode.DATABASE_ERROR:
        // Handle database errors
        console.error('Database error:', error.message)
        break
      default:
        console.error('Error:', error.message)
    }
  }
}
```

## Best Practices

1. **Always link transactions** - Use reference_type and reference_id to link to source documents
2. **Use reason codes** - Always specify reason codes for adjustments
3. **Track batches** - Use batch tracking for products with expiry dates
4. **Reserve inventory** - Reserve stock when orders are confirmed
5. **Monitor low stock** - Set reorder points and monitor alerts
6. **Regular cycle counts** - Perform physical counts and adjust as needed
7. **Audit trail** - All transactions are logged automatically

## Integration with Other Modules

### Purchase Orders
```typescript
// When goods are received
const transaction = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: item.product_id,
    warehouse_id: po.warehouse_id,
    transaction_type: 'in',
    quantity: item.quantity_received,
    unit_cost: item.unit_price,
    reference_type: 'purchase_order',
    reference_id: po.id
  },
  userId
)
```

### Sales Orders
```typescript
// When goods are shipped
const transaction = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: item.product_id,
    warehouse_id: so.warehouse_id,
    transaction_type: 'out',
    quantity: item.quantity,
    reference_type: 'sales_order',
    reference_id: so.id
  },
  userId
)
```

## Troubleshooting

### Insufficient Stock Error
```typescript
// Error: Insufficient inventory available
// Solution: Check available quantity before transaction
const available = await inventoryService.getAvailableQuantity(
  companyId,
  productId,
  warehouseId
)
```

### Transaction Not Updating Balance
```typescript
// Ensure database triggers are installed
// Run: sql/inventory_triggers.sql
```

### Negative Inventory
```typescript
// Validation prevents negative inventory
// Check reserved quantity if issues persist
```

## Next Steps

1. ✅ Set up database triggers
2. ✅ Configure product tracking methods
3. ✅ Set reorder points for products
4. ✅ Train users on adjustment reason codes
5. ✅ Integrate with purchase/sales orders
6. ✅ Set up low stock alerts
7. ✅ Schedule regular cycle counts

## Support

For detailed documentation, see:
- `lib/services/INVENTORY_MODULE_README.md` - Complete API reference
- `TASK_10_COMPLETION_SUMMARY.md` - Implementation details
- `sql/inventory_triggers.sql` - Database schema

## Example: Complete Workflow

```typescript
// 1. Receive goods from supplier
const receipt = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    transaction_type: 'in',
    quantity: 100,
    unit_cost: 50.00,
    reference_type: 'purchase_order',
    reference_id: poId,
    batch_number: 'BATCH-001'
  },
  userId
)

// 2. Reserve for customer order
await inventoryService.reserveInventory(
  companyId,
  productId,
  warehouseId,
  25
)

// 3. Ship to customer
const shipment = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    transaction_type: 'out',
    quantity: 25,
    reference_type: 'sales_order',
    reference_id: soId
  },
  userId
)

// 4. Check remaining stock
const remaining = await inventoryService.getAvailableQuantity(
  companyId,
  productId,
  warehouseId
)
console.log(`Remaining stock: ${remaining}`) // 75 units
```

That's it! You're ready to use the Inventory Transaction System. 🎉
