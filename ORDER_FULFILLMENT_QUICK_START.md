# Order Fulfillment Quick Start Guide

## Overview
This guide will help you quickly get started with the Order Fulfillment module in the ERP system.

## Prerequisites
- Sales order in 'confirmed' status
- Products in inventory
- Warehouse configured
- User with appropriate permissions

## Quick Start: Complete Fulfillment Workflow

### Step 1: Start Picking
```typescript
import { OrderFulfillmentService } from '@/lib/services/order-fulfillment'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const fulfillmentService = new OrderFulfillmentService(supabase)

// Start picking process
await fulfillmentService.startPicking(
  companyId,
  orderId,
  userId
)
// Order status: confirmed → picking
```

### Step 2: Use Picking List Component
```typescript
import PickingList from '@/components/sales/PickingList'

function PickingPage() {
  const handlePickingComplete = async (pickedItems) => {
    await fulfillmentService.completePicking(
      companyId,
      orderId,
      pickedItems,
      userId
    )
    // Order status: picking → packed
  }

  return (
    <PickingList
      salesOrder={order}
      products={products}
      onComplete={handlePickingComplete}
      onCancel={handleCancel}
      enableBarcodeScanning={true}
    />
  )
}
```

### Step 3: Generate Packing Slip
```typescript
import PackingSlip from '@/components/sales/PackingSlip'

function PackingPage() {
  const handlePackingComplete = async (packingData) => {
    await fulfillmentService.completePacking(
      companyId,
      orderId,
      packingData,
      userId
    )
    // Packing information recorded
  }

  return (
    <PackingSlip
      salesOrder={order}
      customer={customer}
      company={company}
      products={products}
      pickedItems={pickedItems}
      onComplete={handlePackingComplete}
      onCancel={handleCancel}
    />
  )
}
```

### Step 4: Create Shipment
```typescript
import ShipmentTracking from '@/components/sales/ShipmentTracking'

function ShipmentPage() {
  const handleCreateShipment = async (shipmentData) => {
    await fulfillmentService.createShipment(
      companyId,
      orderId,
      shipmentData,
      userId
    )
    // Order status: packed → shipped
    // Inventory updated automatically
  }

  return (
    <ShipmentTracking
      salesOrder={order}
      onCreateShipment={handleCreateShipment}
      onCancel={handleCancel}
    />
  )
}
```

### Step 5: Generate Delivery Note
```typescript
import DeliveryNote from '@/components/sales/DeliveryNote'

function DeliveryPage() {
  const handleDeliveryComplete = async (deliveryData) => {
    await fulfillmentService.markAsDelivered(
      companyId,
      orderId,
      deliveryData,
      userId
    )
    // Order status: shipped → delivered
  }

  return (
    <DeliveryNote
      salesOrder={order}
      customer={customer}
      company={company}
      products={products}
      shipmentInfo={shipmentInfo}
      onComplete={handleDeliveryComplete}
      onCancel={handleCancel}
    />
  )
}
```

## Common Use Cases

### Use Case 1: Barcode Scanning During Picking
```typescript
// In PickingList component
// 1. Click scan icon for an item
// 2. Scan barcode or enter manually
// 3. System verifies product
// 4. Quantity incremented automatically
// 5. For serial items, serial number added to list
```

### Use Case 2: Batch Tracking
```typescript
// When picking batch-tracked products
const pickedItems = [
  {
    sales_order_item_id: 'item-123',
    product_id: 'prod-456',
    quantity_picked: 100,
    batch_number: 'BATCH-2024-001', // Enter batch number
    location: 'A-12-3',
  }
]
```

### Use Case 3: Serial Number Tracking
```typescript
// When picking serial-tracked products
const pickedItems = [
  {
    sales_order_item_id: 'item-123',
    product_id: 'prod-456',
    quantity_picked: 5,
    serial_numbers: [
      'SN001',
      'SN002',
      'SN003',
      'SN004',
      'SN005'
    ], // Scan each serial number
    location: 'B-05-2',
  }
]
```

### Use Case 4: Partial Picking
```typescript
// Pick less than ordered quantity
const pickedItems = [
  {
    sales_order_item_id: 'item-123',
    product_id: 'prod-456',
    quantity_picked: 80, // Ordered: 100, Picked: 80
    notes: 'Remaining 20 units out of stock',
  }
]
// Note: Component validates and prevents completion if not all items picked
```

### Use Case 5: Multi-Box Shipment
```typescript
// In PackingSlip component
const packingData = {
  packing_slip_number: 'PS-20241210-0001',
  packed_by: 'John Doe',
  packing_date: '2024-12-10',
  number_of_boxes: 3, // Multiple boxes
  total_weight: 45.5, // Total weight in kg
  carrier: 'Blue Dart',
  tracking_number: 'BD123456789',
  notes: 'Fragile items in box 2',
}
```

## Integration Examples

### Example 1: Complete Page with All Steps
```typescript
'use client'

import { useState } from 'react'
import { OrderFulfillmentService } from '@/lib/services/order-fulfillment'
import PickingList from '@/components/sales/PickingList'
import PackingSlip from '@/components/sales/PackingSlip'
import ShipmentTracking from '@/components/sales/ShipmentTracking'
import DeliveryNote from '@/components/sales/DeliveryNote'

export default function OrderFulfillmentPage({ orderId }) {
  const [step, setStep] = useState<'picking' | 'packing' | 'shipping' | 'delivery'>('picking')
  const [pickedItems, setPickedItems] = useState([])
  const [shipmentInfo, setShipmentInfo] = useState(null)

  const fulfillmentService = new OrderFulfillmentService(supabase)

  const handlePickingComplete = async (items) => {
    await fulfillmentService.completePicking(companyId, orderId, items, userId)
    setPickedItems(items)
    setStep('packing')
  }

  const handlePackingComplete = async (packingData) => {
    await fulfillmentService.completePacking(companyId, orderId, packingData, userId)
    setStep('shipping')
  }

  const handleShipmentCreate = async (shipmentData) => {
    await fulfillmentService.createShipment(companyId, orderId, shipmentData, userId)
    setShipmentInfo(shipmentData)
    setStep('delivery')
  }

  const handleDeliveryComplete = async (deliveryData) => {
    await fulfillmentService.markAsDelivered(companyId, orderId, deliveryData, userId)
    // Redirect to order details or list
  }

  return (
    <div>
      {step === 'picking' && (
        <PickingList
          salesOrder={order}
          products={products}
          onComplete={handlePickingComplete}
          onCancel={() => router.back()}
        />
      )}
      {step === 'packing' && (
        <PackingSlip
          salesOrder={order}
          customer={customer}
          company={company}
          products={products}
          pickedItems={pickedItems}
          onComplete={handlePackingComplete}
          onCancel={() => setStep('picking')}
        />
      )}
      {step === 'shipping' && (
        <ShipmentTracking
          salesOrder={order}
          onCreateShipment={handleShipmentCreate}
          onCancel={() => setStep('packing')}
        />
      )}
      {step === 'delivery' && (
        <DeliveryNote
          salesOrder={order}
          customer={customer}
          company={company}
          products={products}
          shipmentInfo={shipmentInfo}
          onComplete={handleDeliveryComplete}
          onCancel={() => setStep('shipping')}
        />
      )}
    </div>
  )
}
```

### Example 2: Standalone Picking with Barcode Scanner
```typescript
import { useState } from 'react'
import PickingList from '@/components/sales/PickingList'

export default function WarehousePickingApp() {
  const [currentOrder, setCurrentOrder] = useState(null)

  return (
    <div>
      <h1>Warehouse Picking</h1>
      {currentOrder && (
        <PickingList
          salesOrder={currentOrder}
          products={products}
          onComplete={async (pickedItems) => {
            await completePicking(pickedItems)
            setCurrentOrder(null) // Move to next order
          }}
          onCancel={() => setCurrentOrder(null)}
          enableBarcodeScanning={true}
        />
      )}
    </div>
  )
}
```

## Tips & Best Practices

### Picking
1. ✅ Always use barcode scanning when available
2. ✅ Verify product before picking
3. ✅ Record batch/serial numbers for tracked items
4. ✅ Note the bin location for each item
5. ✅ Double-check quantities before completing

### Packing
1. ✅ Count boxes accurately
2. ✅ Weigh packages for accurate shipping costs
3. ✅ Print packing slip and include in shipment
4. ✅ Record carrier and tracking number
5. ✅ Note any special handling requirements

### Shipping
1. ✅ Verify carrier and tracking information
2. ✅ Update tracking number immediately
3. ✅ Print shipping labels
4. ✅ Confirm expected delivery date
5. ✅ Notify customer of shipment

### Delivery
1. ✅ Print delivery note
2. ✅ Get customer signature
3. ✅ Record receiver name
4. ✅ Note any delivery issues
5. ✅ Update system immediately

## Troubleshooting

### Issue: Cannot start picking
**Solution**: Verify order status is 'confirmed'

### Issue: Barcode not recognized
**Solution**: 
- Check product has barcode configured
- Verify barcode matches product
- Try entering SKU manually

### Issue: Insufficient inventory
**Solution**: 
- Check available quantity in warehouse
- Verify inventory not over-reserved
- Consider partial picking

### Issue: Cannot create shipment
**Solution**: 
- Verify order status is 'packed'
- Check all required fields filled
- Ensure carrier and tracking number entered

## API Reference

See `ORDER_FULFILLMENT_MODULE_README.md` for complete API documentation.

## Support

For issues or questions:
1. Check this quick start guide
2. Review the module README
3. Check component source code
4. Consult main ERP documentation

## Related Documentation

- `ORDER_FULFILLMENT_MODULE_README.md` - Complete module documentation
- `SALES_ORDER_QUICK_START.md` - Sales order management
- `INVENTORY_TRANSACTION_QUICK_START.md` - Inventory operations
- `BARCODE_IMPLEMENTATION.md` - Barcode scanning

