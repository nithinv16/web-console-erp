# Warehouse Management Module

## Overview

The Warehouse Management Module provides comprehensive functionality for managing multiple warehouses within a company, including capacity tracking, utilization monitoring, and automated alerts.

## Features

### 1. Warehouse CRUD Operations
- Create, read, update, and delete warehouses
- Unique warehouse codes per company
- Address management with full location details
- Manager assignment
- Status management (active/inactive)

### 2. Capacity Management
- Set maximum capacity per warehouse
- Track current utilization in real-time
- Calculate utilization percentage
- Identify warehouses near capacity (>80%)
- Capacity validation on updates

### 3. Capacity Alerts
- Automatic alerts for warehouses at 80%+ capacity
- Critical alerts for warehouses at 95%+ capacity
- Alert level classification (warning/critical)
- Sorted by utilization percentage

### 4. Statistics & Analytics
- Total warehouse count
- Active vs inactive warehouses
- Total capacity across all warehouses
- Total utilization
- Average utilization percentage
- Count of warehouses near capacity

## Components

### WarehouseService (`lib/services/warehouse.ts`)

Main service class extending BaseService with warehouse-specific operations.

#### Key Methods

```typescript
// Get all warehouses for a company with utilization data
async getByCompany(companyId: string): Promise<WarehouseWithUtilization[]>

// Get only active warehouses
async getActiveByCompany(companyId: string): Promise<Warehouse[]>

// Get warehouse by code
async getByCode(companyId: string, code: string): Promise<Warehouse | null>

// Create new warehouse with validation
async createWarehouse(warehouse: WarehouseInsert): Promise<Warehouse>

// Update warehouse with validation
async updateWarehouse(id: string, updates: WarehouseUpdate): Promise<Warehouse>

// Update warehouse utilization
async updateUtilization(id: string, utilization: number): Promise<Warehouse>

// Get capacity alerts
async getCapacityAlerts(companyId: string): Promise<WarehouseCapacityAlert[]>

// Check if warehouse has capacity
async hasCapacity(id: string, additionalUnits: number): Promise<boolean>

// Deactivate/Activate warehouse
async deactivate(id: string): Promise<Warehouse>
async activate(id: string): Promise<Warehouse>

// Get warehouse statistics
async getStatistics(companyId: string)
```

### Warehouse List Page (`app/inventory/warehouses/page.tsx`)

Full-featured warehouse management interface with:
- Warehouse list table with sorting
- Statistics dashboard cards
- Capacity alerts
- Create/Edit/Delete operations
- Visual capacity indicators
- Status management

### WarehouseForm Component (`components/warehouse/WarehouseForm.tsx`)

Modal form for creating and editing warehouses with:
- Basic information (code, name, manager, status)
- Capacity management
- Full address fields
- Validation rules
- Current utilization display (edit mode)

### WarehouseSelector Component (`components/warehouse/WarehouseSelector.tsx`)

Reusable dropdown selector for warehouse selection with:
- Active/All warehouse filtering
- Capacity display option
- Near-capacity warnings
- Location information
- Loading states
- Empty state handling

## Usage Examples

### Using WarehouseService

```typescript
import { warehouseService } from '@/lib/services/warehouse'

// Get all warehouses for a company
const warehouses = await warehouseService.getByCompany(companyId)

// Create a new warehouse
const newWarehouse = await warehouseService.createWarehouse({
  company_id: companyId,
  code: 'WH-001',
  name: 'Main Warehouse',
  address: {
    street: '123 Main St',
    city: 'Mumbai',
    state: 'Maharashtra',
    postal_code: '400001',
    country: 'India'
  },
  capacity: 10000,
  current_utilization: 0,
  status: 'active'
})

// Update warehouse utilization
await warehouseService.updateUtilization(warehouseId, 7500)

// Check capacity alerts
const alerts = await warehouseService.getCapacityAlerts(companyId)
if (alerts.length > 0) {
  console.log('Warehouses near capacity:', alerts)
}

// Check if warehouse has capacity for new items
const hasSpace = await warehouseService.hasCapacity(warehouseId, 500)
if (!hasSpace) {
  console.log('Warehouse is at capacity')
}
```

### Using WarehouseSelector Component

```typescript
import { WarehouseSelector } from '@/components/warehouse/WarehouseSelector'

function MyComponent() {
  const [warehouseId, setWarehouseId] = useState('')

  return (
    <WarehouseSelector
      value={warehouseId}
      onChange={setWarehouseId}
      label="Select Warehouse"
      required
      showCapacity
      onlyActive
    />
  )
}
```

## Data Model

### Warehouse Table Structure

```typescript
interface Warehouse {
  id: string
  company_id: string
  code: string                    // Unique per company
  name: string
  address: {
    street: string
    city: string
    state: string
    postal_code: string
    country: string
  }
  manager_id?: string             // Employee ID
  capacity?: number               // Maximum capacity in units
  current_utilization: number     // Current usage in units
  status: 'active' | 'inactive'
  created_at: string
  updated_at: string
}
```

### Extended Types

```typescript
interface WarehouseWithUtilization extends Warehouse {
  utilization_percentage: number  // Calculated: (current/capacity) * 100
  is_near_capacity: boolean       // True if utilization >= 80%
}

interface WarehouseCapacityAlert {
  warehouse_id: string
  warehouse_name: string
  current_utilization: number
  capacity: number
  utilization_percentage: number
  alert_level: 'warning' | 'critical'  // warning: 80-94%, critical: 95%+
}
```

## Validation Rules

### Warehouse Code
- Required
- Must be unique per company
- Format: Uppercase letters, numbers, and hyphens only
- Example: `WH-001`, `MAIN-WH`, `WAREHOUSE-A`

### Capacity
- Optional (unlimited if not set)
- Must be greater than 0 if provided
- Cannot be less than current utilization

### Address
- Street, city, state, postal code, and country are required
- Postal code must be 6 digits (Indian format)

### Status
- Must be either 'active' or 'inactive'
- Deactivation is a soft delete (data retained)

## Capacity Tracking

### How It Works

1. **Initial Setup**: Set warehouse capacity when creating
2. **Utilization Updates**: Update `current_utilization` when inventory changes
3. **Automatic Calculation**: System calculates utilization percentage
4. **Alert Generation**: Warehouses at 80%+ capacity trigger alerts
5. **Visual Indicators**: UI shows progress bars and warning icons

### Alert Levels

- **Warning (80-94%)**: Yellow indicator, suggests planning for expansion
- **Critical (95%+)**: Red indicator, immediate action required

### Best Practices

1. Set realistic capacity limits based on physical space
2. Update utilization after every inventory transaction
3. Monitor capacity alerts regularly
4. Plan warehouse expansion when consistently at 70%+ capacity
5. Use capacity checks before accepting new inventory

## Integration Points

### Inventory Management
- Check warehouse capacity before stock receipts
- Update utilization on inventory transactions
- Validate warehouse selection on transfers

### Purchase Orders
- Verify warehouse capacity before PO approval
- Alert if receiving warehouse is near capacity

### Sales Orders
- Select warehouse for order fulfillment
- Check stock availability by warehouse

## Error Handling

The service includes comprehensive error handling:

```typescript
try {
  await warehouseService.createWarehouse(data)
} catch (error) {
  if (error.code === ErrorCode.CONFLICT) {
    // Warehouse code already exists
  } else if (error.code === ErrorCode.VALIDATION_ERROR) {
    // Invalid data (e.g., negative capacity)
  } else if (error.code === ErrorCode.DATABASE_ERROR) {
    // Database operation failed
  }
}
```

## Performance Considerations

- Warehouse list is cached on the client
- Statistics are calculated on-demand
- Capacity alerts are computed from cached warehouse data
- Use `getActiveByCompany()` for dropdowns to reduce data transfer

## Future Enhancements

1. **Zone Management**: Divide warehouses into zones/aisles
2. **Bin Locations**: Track specific storage locations
3. **Temperature Zones**: Support for cold storage tracking
4. **Automated Rebalancing**: Suggest stock transfers between warehouses
5. **Capacity Forecasting**: Predict when warehouse will reach capacity
6. **3D Warehouse Visualization**: Visual representation of warehouse layout
7. **Integration with WMS**: Connect with Warehouse Management Systems

## Requirements Satisfied

This module satisfies the following requirements from the ERP specification:

- **Requirement 2.2**: Multi-warehouse management with location tracking
- **Requirement 2.6**: Warehouse capacity tracking and alerts
- **Requirement 3.4**: Real-time inventory tracking by warehouse

## Testing

To test the warehouse module:

1. Navigate to `/inventory/warehouses`
2. Create a new warehouse with capacity
3. Verify warehouse appears in list
4. Edit warehouse and update capacity
5. Test warehouse selector in other forms
6. Verify capacity alerts appear when utilization > 80%
7. Test deactivate/activate functionality

## Support

For issues or questions about the warehouse module, refer to:
- Database schema: `sql/company_management_migration.sql`
- Base service: `lib/services/base.ts`
- Type definitions: `types/database.ts`
