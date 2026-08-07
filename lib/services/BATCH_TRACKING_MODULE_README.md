# Batch and Serial Number Tracking Module

## Overview

The Batch and Serial Number Tracking module provides comprehensive functionality for tracking products using batch/lot numbers and individual serial numbers. This is essential for industries requiring traceability, expiry management, warranty tracking, and quality control.

## Features

### Batch Tracking
- **Batch Number Management**: Create and manage unique batch/lot numbers per product per warehouse
- **FEFO Logic**: First Expiry First Out allocation for optimal inventory rotation
- **Expiry Management**: Track manufacturing and expiry dates with automatic status updates
- **Quantity Tracking**: Monitor batch quantities with automatic depletion status
- **Supplier Linkage**: Associate batches with suppliers and purchase orders

### Serial Number Tracking
- **Unique Serial Numbers**: Ensure company-wide uniqueness of serial numbers
- **Status Management**: Track serial number lifecycle (available, reserved, sold, defective, returned, scrapped)
- **Warranty Tracking**: Record and monitor warranty expiry dates
- **Customer Association**: Link sold serial numbers to customers
- **Batch Association**: Optionally link serial numbers to batch numbers

### History & Audit Trail
- **Complete History**: Track all movements and status changes
- **Transaction Logging**: Record received, issued, transferred, adjusted, returned, and scrapped transactions
- **Reference Tracking**: Link history to purchase orders, sales orders, and transfers

## Database Schema

### Tables

#### batch_tracking
Stores batch/lot number information:
- `id`: UUID primary key
- `company_id`: Reference to company
- `product_id`: Reference to product
- `warehouse_id`: Reference to warehouse
- `batch_number`: Unique batch identifier
- `quantity`: Current quantity in batch
- `manufacturing_date`: Date of manufacture
- `expiry_date`: Expiration date
- `supplier_id`: Reference to supplier
- `purchase_order_id`: Reference to purchase order
- `notes`: Additional notes
- `status`: active, expired, recalled, depleted
- `created_at`, `updated_at`: Timestamps

#### serial_tracking
Stores individual serial number information:
- `id`: UUID primary key
- `company_id`: Reference to company
- `product_id`: Reference to product
- `warehouse_id`: Reference to warehouse
- `serial_number`: Unique serial identifier
- `batch_number`: Optional batch association
- `status`: available, reserved, sold, defective, returned, scrapped
- `purchase_order_id`: Reference to purchase order
- `sales_order_id`: Reference to sales order
- `customer_id`: Reference to customer
- `warranty_expiry_date`: Warranty expiration date
- `notes`: Additional notes
- `created_at`, `updated_at`: Timestamps

#### batch_serial_history
Audit trail for all batch and serial movements:
- `id`: UUID primary key
- `company_id`: Reference to company
- `tracking_type`: 'batch' or 'serial'
- `tracking_id`: Reference to batch or serial
- `transaction_type`: received, issued, transferred, adjusted, returned, scrapped
- `quantity`: Quantity (for batch transactions)
- `from_warehouse_id`, `to_warehouse_id`: Warehouse references
- `reference_type`, `reference_id`: Transaction references
- `notes`: Additional notes
- `created_by`: User who created the transaction
- `created_at`: Timestamp

### Database Functions

#### get_available_batches(company_id, product_id, warehouse_id)
Returns available batches sorted by FEFO logic:
1. Non-expiring items last
2. Earliest expiry first
3. Oldest manufacturing first

#### get_available_serial_numbers(company_id, product_id, warehouse_id)
Returns available serial numbers sorted by FIFO (First In First Out).

## Service API

### BatchTrackingService

#### Batch Operations

```typescript
// Create a new batch
await batchService.createBatch(companyId, {
  product_id: 'product-uuid',
  warehouse_id: 'warehouse-uuid',
  batch_number: 'BATCH-001',
  quantity: 100,
  manufacturing_date: '2024-01-01',
  expiry_date: '2025-01-01',
  supplier_id: 'supplier-uuid',
  notes: 'First batch'
}, userId)

// Update batch quantity
await batchService.updateBatchQuantity(
  companyId,
  batchId,
  -10, // Negative for reduction
  'issued',
  'sales_order',
  salesOrderId,
  'Issued for SO-001',
  userId
)

// Get available batches (FEFO sorted)
const batches = await batchService.getAvailableBatches(
  companyId,
  productId,
  warehouseId
)

// Auto-allocate batches using FEFO
const allocations = await batchService.allocateBatches(
  companyId,
  productId,
  warehouseId,
  50 // Required quantity
)
// Returns: [{ batch_id, batch_number, quantity }, ...]

// Get batch details
const batch = await batchService.getBatchDetails(companyId, batchId)

// Validate batch for transaction
const validation = await batchService.validateBatch(
  companyId,
  productId,
  warehouseId,
  'BATCH-001',
  10 // Required quantity
)
// Returns: { valid: boolean, batch?: BatchTracking, error?: string }

// Get batch history
const history = await batchService.getBatchHistory(companyId, batchId)
```

#### Serial Number Operations

```typescript
// Create a single serial number
await batchService.createSerial(companyId, {
  product_id: 'product-uuid',
  warehouse_id: 'warehouse-uuid',
  serial_number: 'SN-001',
  batch_number: 'BATCH-001',
  warranty_expiry_date: '2026-01-01',
  notes: 'First serial'
}, userId)

// Create multiple serial numbers
await batchService.createSerialsBulk(companyId, [
  { product_id, warehouse_id, serial_number: 'SN-001' },
  { product_id, warehouse_id, serial_number: 'SN-002' },
  { product_id, warehouse_id, serial_number: 'SN-003' },
], userId)

// Update serial status
await batchService.updateSerialStatus(
  companyId,
  serialId,
  'sold',
  salesOrderId,
  customerId,
  'Sold to customer',
  userId
)

// Get available serial numbers
const serials = await batchService.getAvailableSerials(
  companyId,
  productId,
  warehouseId
)

// Auto-allocate serial numbers
const allocations = await batchService.allocateSerials(
  companyId,
  productId,
  warehouseId,
  5 // Required quantity
)
// Returns: [{ serial_id, serial_number }, ...]

// Get serial details
const serial = await batchService.getSerialDetails(companyId, serialId)

// Search for a serial number
const serial = await batchService.searchSerial(companyId, 'SN-001')

// Validate serial for transaction
const validation = await batchService.validateSerial(
  companyId,
  productId,
  warehouseId,
  'SN-001'
)
// Returns: { valid: boolean, serial?: SerialTracking, error?: string }

// Get serial history
const history = await batchService.getSerialHistory(companyId, serialId)
```

## React Components

### BatchSelector

Dialog component for selecting batches during inventory transactions.

**Props:**
- `open`: boolean - Dialog open state
- `onClose`: () => void - Close handler
- `onSelect`: (allocations: BatchAllocation[]) => void - Selection handler
- `companyId`: string - Company ID
- `productId`: string - Product ID
- `productName`: string - Product name for display
- `warehouseId`: string - Warehouse ID
- `requiredQuantity`: number - Quantity needed
- `mode`: 'auto' | 'manual' - Auto uses FEFO, manual allows user selection

**Usage:**
```tsx
<BatchSelector
  open={showBatchSelector}
  onClose={() => setShowBatchSelector(false)}
  onSelect={(allocations) => {
    // allocations: [{ batch_id, batch_number, quantity }, ...]
    console.log('Selected batches:', allocations)
  }}
  companyId={companyId}
  productId={productId}
  productName="Product Name"
  warehouseId={warehouseId}
  requiredQuantity={50}
  mode="auto" // or "manual"
/>
```

**Features:**
- FEFO automatic allocation
- Manual batch selection
- Expiry date warnings
- Batch status indicators
- Available quantity display
- Validation before confirmation

### SerialNumberEntry

Dialog component for entering or selecting serial numbers during inventory transactions.

**Props:**
- `open`: boolean - Dialog open state
- `onClose`: () => void - Close handler
- `onConfirm`: (serialNumbers: string[]) => void - Confirmation handler
- `companyId`: string - Company ID
- `productId`: string - Product ID
- `productName`: string - Product name for display
- `warehouseId`: string - Warehouse ID
- `requiredQuantity`: number - Number of serials needed
- `mode`: 'select' | 'create' - Select from existing or create new
- `batchNumber`: string (optional) - Batch to associate with serials

**Usage:**
```tsx
<SerialNumberEntry
  open={showSerialEntry}
  onClose={() => setShowSerialEntry(false)}
  onConfirm={(serialNumbers) => {
    // serialNumbers: ['SN-001', 'SN-002', ...]
    console.log('Selected serials:', serialNumbers)
  }}
  companyId={companyId}
  productId={productId}
  productName="Product Name"
  warehouseId={warehouseId}
  requiredQuantity={5}
  mode="select" // or "create"
  batchNumber="BATCH-001"
/>
```

**Features:**
- Auto-select available serials
- Manual serial entry
- Barcode scanning support (UI ready)
- Real-time validation
- Duplicate detection
- Batch association display
- Warranty information display

## Integration with Inventory Transactions

### Receiving Goods (Purchase Order)

```typescript
// For batch-tracked products
const batchAllocations = [
  { batch_id: 'batch-1', batch_number: 'BATCH-001', quantity: 50 },
  { batch_id: 'batch-2', batch_number: 'BATCH-002', quantity: 30 },
]

// For serial-tracked products
const serialNumbers = ['SN-001', 'SN-002', 'SN-003']

// Record inventory transaction with batch/serial info
await inventoryService.recordTransaction(companyId, {
  product_id: productId,
  warehouse_id: warehouseId,
  transaction_type: 'in',
  quantity: 80,
  batch_number: 'BATCH-001', // For single batch
  // Or handle multiple batches separately
}, userId)
```

### Issuing Goods (Sales Order)

```typescript
// Get batch allocations using FEFO
const allocations = await batchService.allocateBatches(
  companyId,
  productId,
  warehouseId,
  requiredQuantity
)

// Process each batch allocation
for (const allocation of allocations) {
  await batchService.updateBatchQuantity(
    companyId,
    allocation.batch_id,
    -allocation.quantity,
    'issued',
    'sales_order',
    salesOrderId,
    `Issued for SO-${soNumber}`,
    userId
  )
}

// For serial-tracked products
const serialAllocations = await batchService.allocateSerials(
  companyId,
  productId,
  warehouseId,
  requiredQuantity
)

// Update each serial status
for (const allocation of serialAllocations) {
  await batchService.updateSerialStatus(
    companyId,
    allocation.serial_id,
    'sold',
    salesOrderId,
    customerId,
    `Sold via SO-${soNumber}`,
    userId
  )
}
```

## Best Practices

### Batch Tracking
1. **Always use FEFO**: Use `allocateBatches()` for automatic FEFO allocation
2. **Monitor expiry dates**: Set up alerts for batches expiring within 30 days
3. **Validate before transactions**: Use `validateBatch()` before processing
4. **Record history**: All batch movements are automatically logged
5. **Handle partial batches**: System supports splitting batches across multiple transactions

### Serial Number Tracking
1. **Ensure uniqueness**: System enforces company-wide unique serial numbers
2. **Use auto-allocation**: Use `allocateSerials()` for FIFO allocation
3. **Track warranty**: Always record warranty expiry dates for customer service
4. **Link to customers**: Update customer_id when serials are sold
5. **Handle returns**: Update status to 'returned' and process accordingly

### Performance
1. **Batch operations**: Use `createSerialsBulk()` for multiple serials
2. **Index usage**: Database indexes optimize batch/serial lookups
3. **Pagination**: For large lists, implement pagination in UI
4. **Caching**: Consider caching available batches/serials for frequently accessed products

## Error Handling

The service throws `ApiError` with specific error codes:

- `VALIDATION_ERROR`: Invalid input data
- `CONFLICT`: Duplicate batch/serial numbers
- `NOT_FOUND`: Batch/serial not found
- `DATABASE_ERROR`: Database operation failed
- `INTERNAL_ERROR`: Unexpected errors

Example:
```typescript
try {
  await batchService.createBatch(companyId, batchData, userId)
} catch (error) {
  if (error instanceof ApiError) {
    if (error.code === ErrorCode.CONFLICT) {
      // Handle duplicate batch number
    }
  }
}
```

## Testing

### Unit Tests
Test batch and serial operations:
```typescript
describe('BatchTrackingService', () => {
  it('should create batch with valid data', async () => {
    const batch = await batchService.createBatch(companyId, batchData, userId)
    expect(batch.batch_number).toBe('BATCH-001')
  })

  it('should allocate batches using FEFO', async () => {
    const allocations = await batchService.allocateBatches(
      companyId, productId, warehouseId, 50
    )
    expect(allocations[0].quantity).toBeLessThanOrEqual(50)
  })

  it('should validate serial uniqueness', async () => {
    await expect(
      batchService.createSerial(companyId, duplicateSerialData, userId)
    ).rejects.toThrow('Serial number already exists')
  })
})
```

## Migration

Run the migration script to create tables:
```bash
psql -d your_database -f sql/batch_serial_tracking_migration.sql
```

Or use Supabase dashboard to execute the SQL migration.

## Requirements Satisfied

This implementation satisfies the following requirements:

- **Requirement 3.2**: Batch/lot numbers, serial numbers, and expiry dates tracking
- **Requirement 18.6**: Batch/serial validation on transactions and history tracking

## Future Enhancements

1. **Barcode Integration**: Connect to actual barcode scanners
2. **Recall Management**: Add recall workflow for defective batches
3. **Batch Splitting**: Allow splitting batches into smaller batches
4. **Serial Pooling**: Group serials for bulk operations
5. **Advanced Analytics**: Batch turnover, serial lifecycle reports
6. **Mobile App**: Dedicated mobile app for warehouse operations
7. **IoT Integration**: Connect to IoT devices for automatic tracking
