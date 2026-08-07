# Batch and Serial Number Tracking - Quick Start Guide

## Overview
This guide will help you quickly get started with the batch and serial number tracking functionality in the ERP system.

## Setup

### 1. Run Database Migration
Execute the migration to create the necessary tables:

```bash
# Using psql
psql -d your_database -f sql/batch_serial_tracking_migration.sql

# Or copy the SQL and run in Supabase SQL Editor
```

### 2. Configure Products for Tracking
Update your products to enable batch or serial tracking:

```typescript
// Enable batch tracking
await productService.update(companyId, productId, {
  tracking_method: 'batch',
  batch_enabled: true,
  expiry_enabled: true, // Optional
})

// Enable serial tracking
await productService.update(companyId, productId, {
  tracking_method: 'serial',
  serial_enabled: true,
})
```

## Common Use Cases

### Use Case 1: Receiving Goods with Batch Numbers

```typescript
import { BatchTrackingService } from '@/lib/services/batch-tracking'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const batchService = new BatchTrackingService(supabase)

// Create a batch when receiving goods
const batch = await batchService.createBatch(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    batch_number: 'BATCH-2024-001',
    quantity: 100,
    manufacturing_date: '2024-01-15',
    expiry_date: '2025-01-15',
    supplier_id: supplierId,
    purchase_order_id: poId,
    notes: 'First batch of 2024',
  },
  userId
)

console.log('Batch created:', batch.id)
```

### Use Case 2: Receiving Goods with Serial Numbers

```typescript
// Create multiple serial numbers
const serials = await batchService.createSerialsBulk(
  companyId,
  [
    {
      product_id: productId,
      warehouse_id: warehouseId,
      serial_number: 'SN-2024-001',
      batch_number: 'BATCH-2024-001', // Optional
      warranty_expiry_date: '2026-01-15',
    },
    {
      product_id: productId,
      warehouse_id: warehouseId,
      serial_number: 'SN-2024-002',
      batch_number: 'BATCH-2024-001',
      warranty_expiry_date: '2026-01-15',
    },
    // ... more serials
  ],
  userId
)

console.log(`Created ${serials.length} serial numbers`)
```

### Use Case 3: Issuing Goods (Sales Order) with Batch Tracking

```typescript
// Automatically allocate batches using FEFO
const allocations = await batchService.allocateBatches(
  companyId,
  productId,
  warehouseId,
  50 // Required quantity
)

// Process each allocation
for (const allocation of allocations) {
  console.log(`Using batch ${allocation.batch_number}: ${allocation.quantity} units`)
  
  // Update batch quantity
  await batchService.updateBatchQuantity(
    companyId,
    allocation.batch_id,
    -allocation.quantity, // Negative for reduction
    'issued',
    'sales_order',
    salesOrderId,
    `Issued for SO-${soNumber}`,
    userId
  )
}
```

### Use Case 4: Issuing Goods with Serial Numbers

```typescript
// Automatically allocate serial numbers using FIFO
const serialAllocations = await batchService.allocateSerials(
  companyId,
  productId,
  warehouseId,
  5 // Required quantity
)

// Update each serial status
for (const allocation of serialAllocations) {
  console.log(`Using serial ${allocation.serial_number}`)
  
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

### Use Case 5: Using BatchSelector Component

```tsx
'use client'

import { useState } from 'react'
import { Button } from '@mui/material'
import BatchSelector from '@/components/inventory/BatchSelector'

export default function MyComponent() {
  const [showBatchSelector, setShowBatchSelector] = useState(false)

  const handleBatchSelection = (allocations) => {
    console.log('Selected batches:', allocations)
    // allocations = [
    //   { batch_id: 'uuid', batch_number: 'BATCH-001', quantity: 30 },
    //   { batch_id: 'uuid', batch_number: 'BATCH-002', quantity: 20 },
    // ]
    
    // Process the allocations...
  }

  return (
    <>
      <Button onClick={() => setShowBatchSelector(true)}>
        Select Batches
      </Button>

      <BatchSelector
        open={showBatchSelector}
        onClose={() => setShowBatchSelector(false)}
        onSelect={handleBatchSelection}
        companyId={companyId}
        productId={productId}
        productName="Product Name"
        warehouseId={warehouseId}
        requiredQuantity={50}
        mode="auto" // Uses FEFO logic
      />
    </>
  )
}
```

### Use Case 6: Using SerialNumberEntry Component

```tsx
'use client'

import { useState } from 'react'
import { Button } from '@mui/material'
import SerialNumberEntry from '@/components/inventory/SerialNumberEntry'

export default function MyComponent() {
  const [showSerialEntry, setShowSerialEntry] = useState(false)

  const handleSerialConfirm = (serialNumbers) => {
    console.log('Selected serials:', serialNumbers)
    // serialNumbers = ['SN-001', 'SN-002', 'SN-003']
    
    // Process the serial numbers...
  }

  return (
    <>
      <Button onClick={() => setShowSerialEntry(true)}>
        Select Serial Numbers
      </Button>

      <SerialNumberEntry
        open={showSerialEntry}
        onClose={() => setShowSerialEntry(false)}
        onConfirm={handleSerialConfirm}
        companyId={companyId}
        productId={productId}
        productName="Product Name"
        warehouseId={warehouseId}
        requiredQuantity={5}
        mode="select" // or "create" for new serials
      />
    </>
  )
}
```

### Use Case 7: Checking Batch History

```typescript
// Get complete history for a batch
const history = await batchService.getBatchHistory(companyId, batchId)

history.forEach(entry => {
  console.log(`${entry.transaction_type}: ${entry.quantity} units`)
  console.log(`Date: ${entry.created_at}`)
  console.log(`Reference: ${entry.reference_type} ${entry.reference_id}`)
  console.log(`Notes: ${entry.notes}`)
})
```

### Use Case 8: Tracking Serial Number Lifecycle

```typescript
// Search for a serial number
const serial = await batchService.searchSerial(companyId, 'SN-2024-001')

if (serial) {
  console.log('Serial Status:', serial.status)
  console.log('Current Warehouse:', serial.warehouse_id)
  console.log('Customer:', serial.customer_id)
  console.log('Warranty Expires:', serial.warranty_expiry_date)
  
  // Get complete history
  const history = await batchService.getSerialHistory(companyId, serial.id)
  console.log('History:', history)
}
```

### Use Case 9: Validating Before Transaction

```typescript
// Validate batch availability
const batchValidation = await batchService.validateBatch(
  companyId,
  productId,
  warehouseId,
  'BATCH-2024-001',
  50 // Required quantity
)

if (batchValidation.valid) {
  console.log('Batch is valid and has sufficient quantity')
  // Proceed with transaction
} else {
  console.error('Validation failed:', batchValidation.error)
}

// Validate serial availability
const serialValidation = await batchService.validateSerial(
  companyId,
  productId,
  warehouseId,
  'SN-2024-001'
)

if (serialValidation.valid) {
  console.log('Serial is available')
  // Proceed with transaction
} else {
  console.error('Validation failed:', serialValidation.error)
}
```

### Use Case 10: Handling Returns

```typescript
// Return a batch
await batchService.updateBatchQuantity(
  companyId,
  batchId,
  10, // Positive for addition
  'returned',
  'sales_order',
  salesOrderId,
  'Customer return',
  userId
)

// Return a serial number
await batchService.updateSerialStatus(
  companyId,
  serialId,
  'returned',
  salesOrderId,
  customerId,
  'Defective unit returned',
  userId
)
```

## Best Practices

### 1. Always Use FEFO for Batches
```typescript
// ✅ Good - Uses FEFO logic
const allocations = await batchService.allocateBatches(...)

// ❌ Avoid - Manual selection without considering expiry
const batch = batches[0] // Don't do this
```

### 2. Validate Before Processing
```typescript
// ✅ Good - Validate first
const validation = await batchService.validateBatch(...)
if (validation.valid) {
  // Process transaction
}

// ❌ Avoid - Process without validation
await batchService.updateBatchQuantity(...) // Might fail
```

### 3. Use Bulk Operations for Serials
```typescript
// ✅ Good - Bulk create
await batchService.createSerialsBulk(companyId, serialDataArray, userId)

// ❌ Avoid - Individual creates in loop
for (const serialData of serialDataArray) {
  await batchService.createSerial(companyId, serialData, userId) // Slow
}
```

### 4. Always Record Reference Information
```typescript
// ✅ Good - Include reference
await batchService.updateBatchQuantity(
  companyId, batchId, -10, 'issued',
  'sales_order', salesOrderId, // Reference info
  'Issued for SO-001', userId
)

// ❌ Avoid - No reference
await batchService.updateBatchQuantity(
  companyId, batchId, -10, 'issued',
  undefined, undefined, // No traceability
  'Issued', userId
)
```

### 5. Handle Errors Gracefully
```typescript
try {
  const batch = await batchService.createBatch(...)
} catch (error) {
  if (error instanceof ApiError) {
    if (error.code === ErrorCode.CONFLICT) {
      // Handle duplicate batch number
      console.error('Batch number already exists')
    } else if (error.code === ErrorCode.VALIDATION_ERROR) {
      // Handle validation error
      console.error('Invalid batch data:', error.message)
    }
  }
}
```

## Common Patterns

### Pattern 1: Goods Receipt with Batch
```typescript
async function receiveGoodsWithBatch(poItem, receivedQty, batchInfo) {
  // 1. Create batch
  const batch = await batchService.createBatch(companyId, {
    product_id: poItem.product_id,
    warehouse_id: warehouseId,
    batch_number: batchInfo.batch_number,
    quantity: receivedQty,
    expiry_date: batchInfo.expiry_date,
    purchase_order_id: poItem.purchase_order_id,
  }, userId)

  // 2. Record inventory transaction
  await inventoryService.recordTransaction(companyId, {
    product_id: poItem.product_id,
    warehouse_id: warehouseId,
    transaction_type: 'in',
    quantity: receivedQty,
    batch_number: batch.batch_number,
    reference_type: 'purchase_order',
    reference_id: poItem.purchase_order_id,
  }, userId)

  return batch
}
```

### Pattern 2: Sales Order Fulfillment with Serials
```typescript
async function fulfillOrderWithSerials(orderItem, customerId) {
  // 1. Allocate serials
  const allocations = await batchService.allocateSerials(
    companyId,
    orderItem.product_id,
    warehouseId,
    orderItem.quantity
  )

  // 2. Update each serial status
  for (const allocation of allocations) {
    await batchService.updateSerialStatus(
      companyId,
      allocation.serial_id,
      'sold',
      orderItem.sales_order_id,
      customerId,
      `Sold via SO-${orderItem.so_number}`,
      userId
    )
  }

  // 3. Record inventory transaction
  await inventoryService.recordTransaction(companyId, {
    product_id: orderItem.product_id,
    warehouse_id: warehouseId,
    transaction_type: 'out',
    quantity: orderItem.quantity,
    reference_type: 'sales_order',
    reference_id: orderItem.sales_order_id,
  }, userId)

  return allocations
}
```

## Troubleshooting

### Issue: "Batch number already exists"
**Solution**: Ensure batch numbers are unique per product per warehouse. Use a different batch number or check if the batch already exists.

### Issue: "Insufficient batch quantity"
**Solution**: Check available quantity before allocation. Use `getAvailableBatches()` to see what's available.

### Issue: "Serial number already exists"
**Solution**: Serial numbers must be unique company-wide. Use `searchSerial()` to check if it exists.

### Issue: "Batch is expired"
**Solution**: The system automatically marks batches as expired. Check expiry dates before allocation or use FEFO which handles this automatically.

## Next Steps

1. **Integrate with existing workflows**: Add batch/serial selection to your inventory transaction forms
2. **Set up alerts**: Create alerts for expiring batches (30, 15, 7 days)
3. **Generate reports**: Build reports for batch turnover and serial lifecycle
4. **Train users**: Ensure warehouse staff understand FEFO/FIFO concepts
5. **Test thoroughly**: Test all scenarios including returns, transfers, and adjustments

## Support

For detailed API documentation, see: `lib/services/BATCH_TRACKING_MODULE_README.md`

For implementation examples, check the component source code:
- `components/inventory/BatchSelector.tsx`
- `components/inventory/SerialNumberEntry.tsx`
