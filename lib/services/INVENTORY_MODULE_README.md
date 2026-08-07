# Inventory Transaction System

## Overview

The Inventory Transaction System provides comprehensive inventory management with real-time balance calculations, stock movements, and automated triggers. It supports multiple transaction types, batch/serial tracking, and warehouse transfers.

## Features

### Transaction Types

1. **IN** - Receiving stock (purchases, returns, adjustments)
2. **OUT** - Issuing stock (sales, consumption, adjustments)
3. **TRANSFER** - Moving stock between warehouses
4. **ADJUSTMENT** - Manual stock corrections with reason codes

### Key Capabilities

- ✅ Real-time inventory balance updates
- ✅ Automatic available quantity calculation
- ✅ Stock reservation for orders
- ✅ Batch and serial number tracking
- ✅ Expiry date management
- ✅ Warehouse utilization tracking
- ✅ Low stock alerts
- ✅ Transaction history and audit trail
- ✅ Inventory valuation (weighted average cost)
- ✅ Multi-warehouse support

## Service API

### InventoryService

```typescript
import { InventoryService } from '@/lib/services/inventory'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const inventoryService = new InventoryService(supabase)
```

#### Record Transaction

```typescript
// Record an inventory transaction
const transaction = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: 'product-uuid',
    warehouse_id: 'warehouse-uuid',
    transaction_type: 'in', // 'in' | 'out' | 'transfer' | 'adjustment'
    quantity: 100,
    unit_cost: 50.00,
    reference_type: 'purchase_order',
    reference_id: 'PO-001',
    batch_number: 'BATCH-2024-001',
    expiry_date: '2025-12-31',
    notes: 'Received from supplier'
  },
  userId
)
```

#### Stock Adjustment

```typescript
// Record stock adjustment with reason code
const adjustment = await inventoryService.recordStockAdjustment(
  companyId,
  {
    product_id: 'product-uuid',
    warehouse_id: 'warehouse-uuid',
    quantity: -5, // Negative for decrease, positive for increase
    reason_code: 'damaged',
    notes: 'Found damaged during inspection',
    batch_number: 'BATCH-2024-001'
  },
  userId
)
```

#### Stock Transfer

```typescript
// Transfer stock between warehouses
const { outTransaction, inTransaction } = await inventoryService.recordStockTransfer(
  companyId,
  {
    product_id: 'product-uuid',
    from_warehouse_id: 'warehouse-1-uuid',
    to_warehouse_id: 'warehouse-2-uuid',
    quantity: 50,
    notes: 'Rebalancing stock',
    batch_number: 'BATCH-2024-001'
  },
  userId
)
```

#### Get Available Quantity

```typescript
// Check available quantity for a product in a warehouse
const available = await inventoryService.getAvailableQuantity(
  companyId,
  productId,
  warehouseId
)
```

#### Get Inventory Balances

```typescript
// Get inventory balances with optional filters
const balances = await inventoryService.getInventoryBalances(
  companyId,
  {
    warehouse_id: 'warehouse-uuid', // Optional
    product_id: 'product-uuid', // Optional
    low_stock: true // Optional: filter for low stock items
  }
)
```

#### Transaction History

```typescript
// Get transaction history for a product
const { transactions, total } = await inventoryService.getTransactionHistory(
  companyId,
  productId,
  {
    warehouse_id: 'warehouse-uuid', // Optional
    transaction_type: 'in', // Optional
    start_date: '2024-01-01', // Optional
    end_date: '2024-12-31', // Optional
    limit: 50,
    offset: 0
  }
)
```

#### Reserve Inventory

```typescript
// Reserve inventory for an order
await inventoryService.reserveInventory(
  companyId,
  productId,
  warehouseId,
  quantity
)

// Release reserved inventory
await inventoryService.releaseReservedInventory(
  companyId,
  productId,
  warehouseId,
  quantity
)
```

#### Inventory Valuation

```typescript
// Get total inventory value
const { total_value, total_quantity } = await inventoryService.getInventoryValuation(
  companyId,
  warehouseId // Optional: specific warehouse
)
```

## Components

### StockAdjustment

Dialog component for recording stock adjustments with reason codes.

```typescript
import StockAdjustment from '@/components/inventory/StockAdjustment'

<StockAdjustment
  open={open}
  onClose={() => setOpen(false)}
  companyId={companyId}
  userId={userId}
  onSuccess={() => {
    // Refresh inventory data
  }}
  preselectedProductId={productId} // Optional
  preselectedWarehouseId={warehouseId} // Optional
/>
```

**Features:**
- Product and warehouse selection
- Current stock display
- Positive/negative quantity adjustment
- Reason code selection (damaged, expired, theft, etc.)
- Batch/serial/expiry tracking support
- Notes field for additional details

### StockTransfer

Dialog component for transferring stock between warehouses.

```typescript
import StockTransfer from '@/components/inventory/StockTransfer'

<StockTransfer
  open={open}
  onClose={() => setOpen(false)}
  companyId={companyId}
  userId={userId}
  onSuccess={() => {
    // Refresh inventory data
  }}
  preselectedProductId={productId} // Optional
  preselectedFromWarehouseId={warehouseId} // Optional
/>
```

**Features:**
- Product selection
- Source and destination warehouse selection
- Stock level display for both warehouses
- Quantity validation
- Batch/serial/expiry tracking support
- Transfer notes

## Database Triggers

The system includes automatic triggers for:

### 1. Calculate Available Quantity
Automatically calculates `available_quantity = quantity - reserved_quantity`

### 2. Update Inventory After Transaction
Updates `current_inventory` table when transactions are recorded:
- Increases quantity for 'in' transactions
- Decreases quantity for 'out' transactions
- Calculates weighted average cost

### 3. Validate Inventory Transaction
Validates transactions before recording:
- Ensures quantity is positive
- Checks sufficient inventory for outbound transactions

### 4. Check Low Stock Alert
Monitors inventory levels and creates alerts when below reorder point

### 5. Update Warehouse Utilization
Updates warehouse utilization based on total inventory

### 6. Track Batch Inventory
Maintains batch quantities in `batch_tracking` table

## Database Views

### v_inventory_summary
Summary of inventory across all warehouses by product
```sql
SELECT * FROM v_inventory_summary 
WHERE company_id = 'company-uuid' 
  AND is_low_stock = true;
```

### v_inventory_by_warehouse
Detailed inventory by warehouse with product information
```sql
SELECT * FROM v_inventory_by_warehouse 
WHERE company_id = 'company-uuid' 
  AND warehouse_id = 'warehouse-uuid';
```

### v_expiring_batches
Batches approaching expiry with alert levels
```sql
SELECT * FROM v_expiring_batches 
WHERE company_id = 'company-uuid' 
  AND alert_level IN ('critical', 'warning');
```

## Reason Codes

Standard reason codes for stock adjustments:

| Code | Description |
|------|-------------|
| `damaged` | Damaged Goods |
| `expired` | Expired Products |
| `theft` | Theft/Loss |
| `found` | Found Items |
| `cycle_count` | Cycle Count Adjustment |
| `return` | Customer Return |
| `quality_issue` | Quality Issue |
| `system_error` | System Error Correction |
| `other` | Other |

## Usage Examples

### Example 1: Receive Purchase Order

```typescript
// When goods are received from a purchase order
const transaction = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    transaction_type: 'in',
    quantity: 100,
    unit_cost: 45.50,
    reference_type: 'purchase_order',
    reference_id: purchaseOrderId,
    batch_number: 'BATCH-2024-001',
    expiry_date: '2025-12-31'
  },
  userId
)
```

### Example 2: Ship Sales Order

```typescript
// When goods are shipped for a sales order
const transaction = await inventoryService.recordTransaction(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    transaction_type: 'out',
    quantity: 25,
    reference_type: 'sales_order',
    reference_id: salesOrderId
  },
  userId
)
```

### Example 3: Cycle Count Adjustment

```typescript
// When physical count differs from system
const adjustment = await inventoryService.recordStockAdjustment(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    quantity: -3, // Found 3 units less than system
    reason_code: 'cycle_count',
    notes: 'Physical count: 97, System: 100'
  },
  userId
)
```

### Example 4: Rebalance Warehouses

```typescript
// Transfer stock to balance inventory
const transfer = await inventoryService.recordStockTransfer(
  companyId,
  {
    product_id: productId,
    from_warehouse_id: mainWarehouseId,
    to_warehouse_id: branchWarehouseId,
    quantity: 50,
    notes: 'Rebalancing for high demand at branch'
  },
  userId
)
```

## Error Handling

The service throws `ApiError` with specific error codes:

```typescript
try {
  await inventoryService.recordTransaction(...)
} catch (error) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case ErrorCode.VALIDATION_ERROR:
        // Handle validation errors (insufficient stock, etc.)
        break
      case ErrorCode.DATABASE_ERROR:
        // Handle database errors
        break
      default:
        // Handle other errors
    }
  }
}
```

## Best Practices

1. **Always use transactions** - Record all inventory movements through the service
2. **Provide reference information** - Link transactions to source documents (PO, SO, etc.)
3. **Use reason codes** - Always specify reason codes for adjustments
4. **Track batches/serials** - Use batch/serial tracking for regulated products
5. **Monitor low stock** - Set appropriate reorder points and monitor alerts
6. **Regular cycle counts** - Perform regular physical counts and adjust as needed
7. **Reserve inventory** - Reserve stock when orders are confirmed
8. **Audit trail** - All transactions are logged with user and timestamp

## Performance Considerations

- Indexes are created on frequently queried columns
- Views provide optimized queries for common reports
- Triggers execute efficiently with minimal overhead
- Use pagination for large transaction histories
- Cache frequently accessed inventory balances

## Security

- All operations require authentication
- Row-level security enforces company isolation
- Audit trail tracks all inventory changes
- User permissions control access to operations

## Migration

To apply the database triggers and views:

```bash
# Run the migration script
psql -h your-db-host -U your-user -d your-database -f sql/inventory_triggers.sql
```

Or use Supabase CLI:

```bash
supabase db push
```

## Testing

```typescript
// Example test
describe('InventoryService', () => {
  it('should record stock adjustment', async () => {
    const adjustment = await inventoryService.recordStockAdjustment(
      companyId,
      {
        product_id: productId,
        warehouse_id: warehouseId,
        quantity: 10,
        reason_code: 'found'
      },
      userId
    )
    
    expect(adjustment.quantity).toBe(10)
    expect(adjustment.transaction_type).toBe('in')
  })
})
```

## Support

For issues or questions:
1. Check the error messages and logs
2. Verify database triggers are installed
3. Ensure proper permissions are set
4. Review the transaction history for audit trail

## Related Modules

- **Product Management** - Product definitions and tracking methods
- **Warehouse Management** - Warehouse setup and capacity tracking
- **Purchase Orders** - Receiving goods from suppliers
- **Sales Orders** - Shipping goods to customers
- **Batch Tracking** - Batch and lot number management
- **Serial Tracking** - Individual serial number tracking
