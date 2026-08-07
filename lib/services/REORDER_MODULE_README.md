# Stock Reorder Management Module

## Overview

The Stock Reorder Management module provides comprehensive functionality for monitoring inventory levels, generating reorder alerts, and automating purchase requisition creation when stock falls below defined thresholds.

## Features

### 1. Automatic Reorder Point Monitoring
- Continuously monitors inventory levels across all warehouses
- Compares current stock against reorder points and minimum stock levels
- Calculates severity levels (low, medium, high, critical) based on stock status

### 2. Reorder Alerts
- Generates alerts when products fall below reorder points
- Three alert types:
  - **Out of Stock**: Product quantity is zero
  - **Below Min Stock**: Product is below minimum stock level
  - **Below Reorder Point**: Product is below reorder point
- Alert acknowledgment system to track which alerts have been addressed
- Real-time alert dashboard with filtering capabilities

### 3. Purchase Requisition Generation
- Manual creation of purchase requisitions from reorder items
- Bulk creation of requisitions for multiple products
- Automatic calculation of suggested order quantities
- Priority-based requisition management (low, medium, high, urgent)
- Integration with supplier information for informed purchasing

### 4. Intelligent Order Quantity Calculation
- If max stock level is defined: Orders up to maximum capacity
- If no max stock level: Orders to bring stock to 2x reorder point or 3x minimum stock level
- Considers current quantity, reserved quantity, and available quantity

## Database Schema

### Tables

#### purchase_requisitions
Stores purchase requisitions for products that need reordering.

**Columns:**
- `id`: UUID primary key
- `company_id`: Reference to company
- `requisition_number`: Unique requisition number (e.g., PR-000001)
- `product_id`: Reference to product
- `warehouse_id`: Reference to warehouse
- `quantity`: Quantity to order
- `estimated_cost`: Estimated total cost
- `priority`: Priority level (low, medium, high, urgent)
- `status`: Status (draft, pending_approval, approved, converted, cancelled)
- `notes`: Additional notes
- `created_by`: User who created the requisition
- `approved_by`: User who approved (if applicable)
- `approved_at`: Approval timestamp
- `converted_to_po_id`: Reference to purchase order if converted
- `converted_at`: Conversion timestamp
- `created_at`, `updated_at`: Timestamps

#### reorder_alerts
Stores alerts for products that have fallen below reorder points.

**Columns:**
- `id`: UUID primary key
- `company_id`: Reference to company
- `product_id`: Reference to product
- `warehouse_id`: Reference to warehouse
- `alert_type`: Type of alert (below_reorder_point, below_min_stock, out_of_stock)
- `current_quantity`: Current stock quantity
- `threshold_quantity`: Threshold that triggered the alert
- `severity`: Severity level (low, medium, high, critical)
- `is_acknowledged`: Whether alert has been acknowledged
- `acknowledged_by`: User who acknowledged
- `acknowledged_at`: Acknowledgment timestamp
- `created_at`, `updated_at`: Timestamps

### Database Functions

#### check_reorder_needed(product_id, warehouse_id)
Checks if a product needs reordering and calculates suggested quantity.

**Returns:**
- `needs_reorder`: Boolean indicating if reorder is needed
- `current_qty`: Current quantity in stock
- `reorder_point`: Product's reorder point
- `min_stock`: Product's minimum stock level
- `suggested_qty`: Suggested order quantity

#### auto_generate_purchase_requisitions(company_id, created_by)
Automatically generates purchase requisitions for all low stock items in a company.

**Returns:**
- Table of created requisitions with product_id, warehouse_id, and quantity

## Service API

### ReorderService

#### getReorderItems(companyId, filters?)
Gets all products that need reordering.

**Parameters:**
- `companyId`: Company ID
- `filters`: Optional filters
  - `warehouse_id`: Filter by warehouse
  - `severity`: Filter by severity level

**Returns:** Array of `ReorderItem` objects

#### createPurchaseRequisition(companyId, requisitionData, userId)
Creates a single purchase requisition.

**Parameters:**
- `companyId`: Company ID
- `requisitionData`: Requisition details
  - `product_id`: Product to order
  - `warehouse_id`: Destination warehouse
  - `quantity`: Quantity to order
  - `estimated_cost`: Estimated cost
  - `priority`: Priority level (optional)
  - `notes`: Additional notes (optional)
- `userId`: User creating the requisition

**Returns:** Created `PurchaseRequisition` object

#### bulkCreatePurchaseRequisitions(companyId, items, userId)
Creates multiple purchase requisitions in bulk.

**Parameters:**
- `companyId`: Company ID
- `items`: Array of requisition data objects
- `userId`: User creating the requisitions

**Returns:** Object with `success` and `errors` arrays

#### getReorderAlerts(companyId, filters?)
Gets reorder alerts for a company.

**Parameters:**
- `companyId`: Company ID
- `filters`: Optional filters
  - `warehouse_id`: Filter by warehouse
  - `alert_type`: Filter by alert type
  - `severity`: Filter by severity
  - `is_acknowledged`: Filter by acknowledgment status

**Returns:** Array of `ReorderAlert` objects

#### createReorderAlert(companyId, alertData)
Creates or updates a reorder alert.

**Parameters:**
- `companyId`: Company ID
- `alertData`: Alert details
  - `product_id`: Product ID
  - `warehouse_id`: Warehouse ID
  - `alert_type`: Type of alert
  - `current_quantity`: Current quantity
  - `threshold_quantity`: Threshold quantity
  - `severity`: Severity level

**Returns:** Created/updated `ReorderAlert` object

#### acknowledgeAlert(alertId, userId)
Acknowledges a reorder alert.

**Parameters:**
- `alertId`: Alert ID
- `userId`: User acknowledging the alert

**Returns:** void

#### generateReorderAlerts(companyId)
Generates reorder alerts for all products that need reordering.

**Parameters:**
- `companyId`: Company ID

**Returns:** Number of alerts created

## Components

### ReorderAlerts
Displays reorder alerts with filtering and acknowledgment capabilities.

**Props:**
- `warehouseId?`: Optional warehouse filter
- `onCreateRequisition?`: Callback when creating requisition from alert

**Features:**
- Real-time alert display
- Filter by all/unacknowledged
- Severity indicators with icons
- Alert acknowledgment
- Refresh alerts button
- Create purchase requisition from alert

### Reorder Management Page
Full-featured page for managing stock reorders.

**Features:**
- Reorder alerts section
- Warehouse filtering
- Bulk selection of items
- Bulk purchase requisition creation
- Individual requisition creation with customization
- CSV export of reorder items
- Supplier information display
- Lead time tracking
- Estimated cost calculations

## Usage Examples

### Get Products Needing Reorder

```typescript
import { ReorderService } from '@/lib/services/reorder'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const reorderService = new ReorderService(supabase)

// Get all items needing reorder
const items = await reorderService.getReorderItems(companyId)

// Get critical items only
const criticalItems = await reorderService.getReorderItems(companyId, {
  severity: 'critical'
})

// Get items for specific warehouse
const warehouseItems = await reorderService.getReorderItems(companyId, {
  warehouse_id: warehouseId
})
```

### Create Purchase Requisition

```typescript
// Create single requisition
const requisition = await reorderService.createPurchaseRequisition(
  companyId,
  {
    product_id: 'product-uuid',
    warehouse_id: 'warehouse-uuid',
    quantity: 100,
    estimated_cost: 5000,
    priority: 'high',
    notes: 'Urgent restock needed'
  },
  userId
)

// Bulk create requisitions
const result = await reorderService.bulkCreatePurchaseRequisitions(
  companyId,
  [
    { product_id: 'prod1', warehouse_id: 'wh1', quantity: 100, estimated_cost: 5000 },
    { product_id: 'prod2', warehouse_id: 'wh1', quantity: 50, estimated_cost: 2500 }
  ],
  userId
)

console.log(`Created ${result.success.length} requisitions`)
console.log(`Failed ${result.errors.length} requisitions`)
```

### Manage Reorder Alerts

```typescript
// Generate alerts for all low stock items
const alertCount = await reorderService.generateReorderAlerts(companyId)
console.log(`Generated ${alertCount} alerts`)

// Get unacknowledged alerts
const alerts = await reorderService.getReorderAlerts(companyId, {
  is_acknowledged: false
})

// Acknowledge an alert
await reorderService.acknowledgeAlert(alertId, userId)

// Get critical alerts only
const criticalAlerts = await reorderService.getReorderAlerts(companyId, {
  severity: 'critical'
})
```

### Use in React Component

```typescript
'use client'

import { useState, useEffect } from 'react'
import { ReorderService } from '@/lib/services/reorder'
import { createClient } from '@/lib/supabase'
import ReorderAlerts from '@/components/inventory/ReorderAlerts'

export default function InventoryPage() {
  const [reorderItems, setReorderItems] = useState([])
  const supabase = createClient()
  const reorderService = new ReorderService(supabase)

  useEffect(() => {
    loadReorderItems()
  }, [])

  const loadReorderItems = async () => {
    const items = await reorderService.getReorderItems(companyId)
    setReorderItems(items)
  }

  const handleCreateRequisition = async (productId, warehouseId) => {
    const item = reorderItems.find(
      i => i.product_id === productId && i.warehouse_id === warehouseId
    )
    
    if (item) {
      await reorderService.createPurchaseRequisition(
        companyId,
        {
          product_id: item.product_id,
          warehouse_id: item.warehouse_id,
          quantity: item.suggested_order_quantity,
          estimated_cost: item.estimated_order_value,
          priority: item.current_quantity === 0 ? 'urgent' : 'medium'
        },
        userId
      )
    }
  }

  return (
    <div>
      <ReorderAlerts onCreateRequisition={handleCreateRequisition} />
      {/* Rest of your component */}
    </div>
  )
}
```

## Automated Workflows

### Automatic Purchase Requisition Generation

The system can automatically generate purchase requisitions for low stock items:

```sql
-- Run this as a scheduled job (e.g., daily)
SELECT * FROM auto_generate_purchase_requisitions(
  'company-uuid',
  'system-user-uuid'
);
```

This function:
1. Identifies all products below reorder point
2. Calculates suggested order quantities
3. Creates purchase requisitions with appropriate priority
4. Skips products that already have pending requisitions

### Scheduled Alert Generation

Set up a scheduled job to generate alerts:

```typescript
// Run this periodically (e.g., every hour)
async function generateAlertsJob() {
  const companies = await getAllActiveCompanies()
  
  for (const company of companies) {
    try {
      const alertCount = await reorderService.generateReorderAlerts(company.id)
      console.log(`Generated ${alertCount} alerts for ${company.name}`)
    } catch (error) {
      console.error(`Failed to generate alerts for ${company.name}:`, error)
    }
  }
}
```

## Requirements Addressed

- **Requirement 3.3**: WHEN stock levels fall below reorder point THEN the system SHALL generate automatic reorder alerts
- **Requirement 20.2**: WHEN inventory falls below reorder point THEN the system SHALL automatically create purchase requisitions

## Best Practices

1. **Set Appropriate Reorder Points**: Configure reorder points based on lead time and demand patterns
2. **Define Min/Max Stock Levels**: Use min/max levels for better inventory control
3. **Regular Alert Review**: Review and acknowledge alerts regularly to maintain system hygiene
4. **Supplier Management**: Keep supplier information updated for accurate lead time calculations
5. **Bulk Operations**: Use bulk requisition creation for efficiency when processing multiple items
6. **Monitor Severity**: Prioritize critical and high-severity alerts
7. **Automated Jobs**: Set up scheduled jobs for alert generation and requisition creation

## Integration Points

- **Inventory Management**: Monitors current_inventory table for stock levels
- **Product Management**: Uses product reorder settings (reorder_point, min_stock_level, max_stock_level)
- **Warehouse Management**: Tracks reorders by warehouse
- **Purchase Order Management**: Requisitions can be converted to purchase orders
- **Supplier Management**: Links to preferred suppliers for each product
- **Notification System**: Can trigger notifications for low stock alerts

## Performance Considerations

- Indexes on company_id, product_id, warehouse_id for fast queries
- Materialized views can be used for frequently accessed reorder reports
- Batch processing for alert generation to avoid overwhelming the system
- Pagination for large result sets in the UI

## Future Enhancements

- Machine learning for demand forecasting
- Seasonal adjustment of reorder points
- Multi-supplier comparison for requisitions
- Automatic conversion of requisitions to purchase orders
- Integration with supplier portals for direct ordering
- Mobile app for on-the-go reorder management
