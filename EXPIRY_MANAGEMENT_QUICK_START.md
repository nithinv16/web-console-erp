# Expiry Date Management - Quick Start Guide

## Overview

The Expiry Date Management module provides comprehensive tracking and alerting for products with expiry dates. It implements FEFO (First Expiry First Out) picking logic to ensure products are used before they expire, reducing waste and maintaining product quality.

## Features Implemented

### 1. Expiry Date Tracking
- Track expiry dates on inventory transactions
- Automatic expiry date validation
- Integration with batch tracking system
- Support for products with expiry tracking enabled

### 2. Expiry Alerts Service (`lib/services/expiry-alerts.ts`)
- Get items expiring in 30, 15, and 7 days
- Get expired items
- Generate expiry statistics
- Automated alert generation (ready for scheduled jobs)
- Bulk mark expired batches

### 3. FEFO (First Expiry First Out) Logic
- Automatic batch allocation based on expiry dates
- Prioritize batches with earliest expiry dates
- Ensure optimal stock rotation
- Minimize product waste

### 4. Expiring Items Dashboard (`app/inventory/expiring/page.tsx`)
- Visual dashboard with expiry statistics
- Tabbed interface for different time periods (30, 15, 7 days, expired)
- Warehouse filtering
- Export to CSV functionality
- Real-time alerts for urgent items
- Color-coded status indicators

## Usage Examples

### Using the Expiry Alerts Service

```typescript
import { createClient } from '@/lib/supabase'
import { ExpiryAlertsService } from '@/lib/services/expiry-alerts'

const supabase = createClient()
const expiryService = new ExpiryAlertsService(supabase)

// Get items expiring in 30 days
const expiring30 = await expiryService.getItemsExpiring30Days(companyId, warehouseId)

// Get items expiring in 15 days
const expiring15 = await expiryService.getItemsExpiring15Days(companyId, warehouseId)

// Get items expiring in 7 days
const expiring7 = await expiryService.getItemsExpiring7Days(companyId, warehouseId)

// Get expired items
const expired = await expiryService.getExpiredItems(companyId, warehouseId)

// Get expiry statistics
const stats = await expiryService.getExpiryStatistics(companyId, warehouseId)
console.log(`Total expiring items: ${stats.total_expiring_items}`)
console.log(`Total expiring value: ${stats.total_expiring_value}`)
```

### FEFO Batch Allocation

```typescript
// Get batches sorted by expiry date (FEFO)
const batches = await expiryService.getBatchesByFEFO(
  companyId,
  productId,
  warehouseId
)

// Allocate batches using FEFO logic
const allocations = await expiryService.allocateBatchesFEFO(
  companyId,
  productId,
  warehouseId,
  requiredQuantity
)

// Use allocations in your transaction
for (const allocation of allocations) {
  console.log(`Batch: ${allocation.batch_number}`)
  console.log(`Quantity: ${allocation.quantity}`)
  console.log(`Expiry: ${allocation.expiry_date}`)
}
```

### Recording Transactions with Expiry Dates

```typescript
import { InventoryService } from '@/lib/services/inventory'

const inventoryService = new InventoryService(supabase)

// Record inventory transaction with expiry date
await inventoryService.recordTransaction(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    transaction_type: 'in',
    quantity: 100,
    unit_cost: 50.00,
    batch_number: 'BATCH-001',
    expiry_date: '2024-12-31',
    notes: 'Received from supplier'
  },
  userId
)
```

### Marking Expired Batches

```typescript
// Mark a single batch as expired
await expiryService.markBatchAsExpired(companyId, batchId, userId)

// Bulk mark all expired batches (for scheduled jobs)
const markedCount = await expiryService.markExpiredBatches(companyId, userId)
console.log(`Marked ${markedCount} batches as expired`)
```

## Dashboard Access

Navigate to `/inventory/expiring` to access the Expiring Items Dashboard.

### Dashboard Features:
- **Statistics Cards**: Quick overview of items expiring in 30, 15, 7 days and expired items
- **Alert Banners**: Urgent notifications for expired items and items expiring within 7 days
- **Warehouse Filter**: Filter items by specific warehouse or view all warehouses
- **Tabbed View**: Separate tabs for different expiry periods
- **Export**: Download expiring items data as CSV
- **Refresh**: Manual refresh to get latest data
- **Color-coded Status**: Visual indicators for urgency level

## Integration with Batch Tracking

The expiry management system is fully integrated with the batch tracking module:

```typescript
import { BatchTrackingService } from '@/lib/services/batch-tracking'

const batchService = new BatchTrackingService(supabase)

// Create batch with expiry date
await batchService.createBatch(
  companyId,
  {
    product_id: productId,
    warehouse_id: warehouseId,
    batch_number: 'BATCH-001',
    quantity: 100,
    manufacturing_date: '2024-01-01',
    expiry_date: '2024-12-31',
    supplier_id: supplierId,
    notes: 'Fresh batch from supplier'
  },
  userId
)

// Get available batches (automatically sorted by FEFO)
const availableBatches = await batchService.getAvailableBatches(
  companyId,
  productId,
  warehouseId
)
```

## Automated Alerts (Scheduled Jobs)

The system supports automated alert generation that can be run as scheduled jobs:

```typescript
// Generate expiry alerts (run daily)
await expiryService.generateExpiryAlerts(companyId)

// Mark expired batches (run daily)
const markedCount = await expiryService.markExpiredBatches(companyId, 'system')
```

### Recommended Schedule:
- **Daily at midnight**: Run `markExpiredBatches()` to update batch statuses
- **Daily at 8 AM**: Run `generateExpiryAlerts()` to notify users
- **Weekly**: Generate expiry reports for management

## API Response Types

### ExpiringItem
```typescript
interface ExpiringItem {
  id: string
  product_id: string
  product_name: string
  product_sku: string
  warehouse_id: string
  warehouse_name: string
  batch_number: string
  quantity: number
  expiry_date: string
  days_until_expiry: number
  status: 'active' | 'expired' | 'recalled' | 'depleted'
}
```

### ExpiryStatistics
```typescript
interface ExpiryStatistics {
  total_expiring_items: number
  total_expiring_quantity: number
  total_expiring_value: number
  expiring_30_days: number
  expiring_15_days: number
  expiring_7_days: number
  expired: number
}
```

## Best Practices

### 1. Product Configuration
- Enable expiry tracking for products that have expiration dates
- Set appropriate tracking method in product settings
- Ensure all batches have expiry dates when receiving goods

### 2. FEFO Implementation
- Always use FEFO allocation when picking items
- Prioritize batches with earliest expiry dates
- Review expiring items dashboard regularly

### 3. Alert Management
- Check expiring items dashboard daily
- Take action on items expiring within 7 days
- Plan promotions or discounts for items expiring within 15-30 days
- Properly dispose of expired items

### 4. Reporting
- Export expiring items data regularly
- Share reports with procurement and sales teams
- Track expiry trends to optimize ordering quantities

### 5. Warehouse Operations
- Train staff on FEFO principles
- Implement physical FEFO in warehouse layout
- Use barcode scanning to enforce FEFO picking

## Error Handling

The service includes comprehensive error handling:

```typescript
try {
  const items = await expiryService.getItemsExpiring7Days(companyId)
} catch (error) {
  if (error instanceof ApiError) {
    console.error(`Error: ${error.message}`)
    console.error(`Code: ${error.code}`)
  }
}
```

## Performance Considerations

- Expiry queries are optimized with proper indexing
- Statistics are calculated efficiently using aggregation
- FEFO sorting is done at database level
- Dashboard uses pagination for large datasets

## Future Enhancements

Potential improvements for future iterations:
- Email/SMS notifications for expiring items
- Automated purchase order suggestions based on expiry patterns
- Integration with sales promotions for near-expiry items
- Expiry trend analysis and forecasting
- Mobile app for warehouse staff
- Barcode scanning for expiry date entry

## Troubleshooting

### Items not showing in dashboard
- Verify product has expiry tracking enabled
- Check that batches have expiry_date set
- Ensure batch status is 'active'
- Verify warehouse filter settings

### FEFO not working correctly
- Check that expiry dates are properly formatted (YYYY-MM-DD)
- Verify batch quantities are greater than 0
- Ensure batches are in 'active' status

### Statistics not accurate
- Refresh the dashboard
- Check for database synchronization issues
- Verify company_id and warehouse_id filters

## Related Documentation

- [Batch Tracking Quick Start](./BATCH_TRACKING_QUICK_START.md)
- [Inventory Transaction Quick Start](./INVENTORY_TRANSACTION_QUICK_START.md)
- [Product Module Quick Start](./PRODUCT_MODULE_QUICK_START.md)

## Support

For issues or questions:
1. Check the error logs in browser console
2. Verify database schema is up to date
3. Review the API error responses
4. Consult the main ERP documentation

---

**Module Status**: ✅ Complete and Ready for Use

**Last Updated**: 2024-10-10
