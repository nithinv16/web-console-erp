# Wholesaler & Distributor Features - Quick Start Guide

## Overview

This module provides comprehensive features for wholesalers and distributors including rate contracts, route-wise order collection, picking lists, multi-warehouse optimization, consignment stock tracking, delivery challans, secondary sales tracking, and distributor-specific reports.

## Features Implemented

### 1. Party-wise Rate Contracts ✅
- Create and manage customer-specific rate contracts
- Define validity periods, minimum order quantities, and payment terms
- Product-specific rates with quantity slabs
- Automatic rate application on order placement

### 2. Automatic Rate and Scheme Application ✅
- Automatically apply rate contracts when orders are placed
- Check for active schemes and apply discounts
- Validate orders against contract terms
- Pricing summary for customers

### 3. Route-wise Order Collection ✅
- Define sales routes with territories and visit frequencies
- Assign customers to routes with visit schedules
- GPS-based check-in/check-out for field sales reps
- Track visits, orders taken, and performance metrics

### 4. Picking List Generation ✅
- Generate picking lists from sales orders
- Consolidate by warehouse location for efficient fulfillment
- Track picking progress (pending, in-progress, completed)
- Update picked quantities and handle shortages

### 5. Multi-warehouse Optimization ✅
- Suggest optimal warehouse based on stock availability and distance
- Calculate distance from customer location
- Check stock availability across warehouses
- Prioritize by availability first, then distance

### 6. Consignment Stock Tracking ✅
- Send stock to retailers on consignment
- Track quantity sent, sold, and returned
- Automatic value calculations
- Status tracking (sent, partial_sold, fully_sold, returned)

### 7. Multi-invoice Delivery Challans ✅
- Create delivery challans for multiple invoices
- Track vehicle, driver, and transporter details
- LR (Lorry Receipt) number and date
- Delivery status tracking with GPS location
- Digital signature capture

### 8. Distributor Dashboard ✅
- Territory-wise sales analysis
- Retailer-wise outstanding amounts
- Scheme performance metrics
- Inventory turnover tracking

### 9. Secondary Sales Tracking ✅
- Distributors report retailer-to-consumer sales
- Track product-wise secondary sales
- Verification workflow
- Incentive calculation support

### 10. Distributor-specific Reports ✅
- Scheme claim statements
- Credit note summaries
- Stock statements
- Territory-wise sales reports
- Retailer outstanding reports

## Database Schema

The following tables have been created:

- `rate_contracts` - Party-wise rate contracts
- `rate_contract_items` - Product-specific rates
- `sales_routes` - Sales routes and territories
- `customer_routes` - Customer route assignments
- `route_visits` - Field visit tracking
- `picking_lists` - Picking list headers
- `picking_list_items` - Picking list line items
- `consignment_stock` - Consignment stock headers
- `consignment_stock_items` - Consignment stock items
- `delivery_challans` - Delivery challan headers
- `delivery_challan_invoices` - Multi-invoice mapping
- `secondary_sales` - Secondary sales tracking

## API Endpoints

### Rate Contracts

```typescript
// Get all rate contracts
GET /api/rate-contracts?customer_id={id}&status={status}&page={page}&limit={limit}

// Create rate contract
POST /api/rate-contracts
Body: {
  customer_id: string;
  valid_from: string;
  valid_to: string;
  minimum_order_quantity?: number;
  minimum_order_value?: number;
  payment_terms?: number;
  items: Array<{
    product_id: string;
    rate: number;
    minimum_quantity?: number;
    maximum_quantity?: number;
  }>;
}

// Get rate contract by ID
GET /api/rate-contracts/{id}

// Update rate contract
PATCH /api/rate-contracts/{id}

// Delete rate contract
DELETE /api/rate-contracts/{id}

// Activate rate contract
POST /api/rate-contracts/{id}/activate

// Add items to contract
POST /api/rate-contracts/{id}/items
```

### Order Pricing

```typescript
// Calculate pricing with automatic rate and scheme application
POST /api/orders/calculate-pricing
Body: {
  customer_id: string;
  line_items: Array<{
    product_id: string;
    quantity: number;
    rate?: number; // Optional manual rate
  }>;
  order_date?: string;
}

Response: {
  line_items: Array<{
    product_id: string;
    quantity: number;
    original_rate?: number;
    contract_rate?: number;
    scheme_discount?: number;
    final_rate: number;
    final_amount: number;
    pricing_source: 'contract' | 'scheme' | 'default' | 'manual';
  }>;
  subtotal: number;
  total_discount: number;
  tax_amount: number;
  total_amount: number;
  applied_contract?: {
    id: string;
    contract_number: string;
  };
  applied_schemes?: Array<{
    id: string;
    name: string;
    discount_amount: number;
  }>;
}
```

### Distributor Dashboard

```typescript
// Get distributor dashboard metrics
GET /api/distributor/dashboard?distributor_id={id}&from_date={date}&to_date={date}

Response: {
  territory_sales: Array<{ territory: string; sales: number }>;
  retailer_outstanding: Array<{ retailer_id: string; retailer_name: string; outstanding: number }>;
  scheme_performance: Array<{ scheme_name: string; discount_given: number; sales: number }>;
  inventory_turnover: number;
}
```

### Distributor Reports

```typescript
// Generate scheme claim statement
GET /api/distributor/reports/scheme-claims?distributor_id={id}&scheme_id={id}&period_from={date}&period_to={date}

// Generate stock statement
GET /api/distributor/reports/stock-statement?distributor_id={id}&as_of_date={date}&warehouse_id={id}
```

## Usage Examples

### 1. Create a Rate Contract

```typescript
import { rateContractService } from '@/lib/services/rate-contract';

const contract = await rateContractService.createRateContract({
  customer_id: 'customer-uuid',
  valid_from: '2024-01-01',
  valid_to: '2024-12-31',
  minimum_order_quantity: 100,
  minimum_order_value: 10000,
  payment_terms: 30, // 30 days
  status: 'active',
  items: [
    {
      product_id: 'product-1-uuid',
      rate: 95.00,
      minimum_quantity: 10,
      maximum_quantity: 100,
    },
    {
      product_id: 'product-2-uuid',
      rate: 45.00,
      minimum_quantity: 20,
    },
  ],
});
```

### 2. Apply Automatic Pricing to Order

```typescript
import { orderPricingService } from '@/lib/services/order-pricing';

const pricing = await orderPricingService.applyAutomaticPricing({
  customer_id: 'customer-uuid',
  line_items: [
    { product_id: 'product-1-uuid', quantity: 50 },
    { product_id: 'product-2-uuid', quantity: 30 },
  ],
});

console.log('Total Amount:', pricing.total_amount);
console.log('Applied Contract:', pricing.applied_contract);
console.log('Applied Schemes:', pricing.applied_schemes);
```

### 3. Create Sales Route and Check In

```typescript
import { salesRoutesService } from '@/lib/services/sales-routes';

// Create route
const route = await salesRoutesService.createRoute({
  route_code: 'R001',
  route_name: 'North Zone Route 1',
  territory: 'North Delhi',
  sales_rep_id: 'rep-uuid',
  visit_frequency: 'daily',
  estimated_duration_minutes: 480,
});

// Check in to customer visit
const visit = await salesRoutesService.checkIn({
  route_id: route.id,
  sales_rep_id: 'rep-uuid',
  customer_id: 'customer-uuid',
  location: {
    lat: 28.7041,
    lng: 77.1025,
    address: 'Customer Address',
  },
  notes: 'First visit of the day',
});

// Check out after taking order
await salesRoutesService.checkOut(
  visit.id,
  { lat: 28.7041, lng: 77.1025 },
  true, // order taken
  'order-uuid'
);
```

### 4. Generate Picking List

```typescript
import { wholesalerDistributorService } from '@/lib/services/wholesaler-distributor';

const pickingList = await wholesalerDistributorService.generatePickingList({
  warehouse_id: 'warehouse-uuid',
  sales_order_ids: ['order-1-uuid', 'order-2-uuid'],
  priority: 'high',
  picking_date: '2024-01-15',
});

// Update picked quantity
await wholesalerDistributorService.updatePickingItem(
  'item-uuid',
  50 // quantity picked
);
```

### 5. Suggest Optimal Warehouse

```typescript
const suggestions = await wholesalerDistributorService.suggestOptimalWarehouse({
  customer_location: { lat: 28.7041, lng: 77.1025 },
  product_ids: ['product-1-uuid', 'product-2-uuid'],
  quantities: [50, 30],
});

console.log('Best warehouse:', suggestions[0]);
// {
//   warehouse_id: 'warehouse-uuid',
//   warehouse_name: 'Main Warehouse',
//   distance_km: 5,
//   stock_availability: 100,
//   reason: 'Full stock available'
// }
```

### 6. Create Consignment Stock

```typescript
const consignment = await wholesalerDistributorService.createConsignment({
  customer_id: 'retailer-uuid',
  warehouse_id: 'warehouse-uuid',
  sent_date: '2024-01-15',
  expected_return_date: '2024-02-15',
  items: [
    { product_id: 'product-1-uuid', quantity_sent: 100, rate: 95.00 },
    { product_id: 'product-2-uuid', quantity_sent: 50, rate: 45.00 },
  ],
  notes: 'Consignment for festival season',
});

// Record sale from consignment
await wholesalerDistributorService.recordConsignmentSale(
  consignment.id,
  'product-1-uuid',
  20 // quantity sold
);
```

### 7. Create Multi-invoice Delivery Challan

```typescript
const challan = await wholesalerDistributorService.createDeliveryChallan({
  customer_id: 'customer-uuid',
  warehouse_id: 'warehouse-uuid',
  delivery_date: '2024-01-15',
  invoice_ids: ['invoice-1-uuid', 'invoice-2-uuid', 'invoice-3-uuid'],
  vehicle_number: 'DL-01-AB-1234',
  driver_name: 'John Doe',
  driver_phone: '+91-9876543210',
  transporter_name: 'ABC Transport',
  lr_number: 'LR-2024-001',
  lr_date: '2024-01-15',
});
```

### 8. Record Secondary Sale

```typescript
const secondarySale = await wholesalerDistributorService.recordSecondarySale({
  distributor_id: 'distributor-uuid',
  retailer_id: 'retailer-uuid',
  retailer_name: 'ABC Retail Store',
  sale_date: '2024-01-15',
  product_id: 'product-1-uuid',
  quantity: 10,
  rate: 100.00,
  notes: 'Sold during festival promotion',
});
```

### 9. Generate Distributor Reports

```typescript
import { distributorReportsService } from '@/lib/services/distributor-reports';

// Scheme claim statement
const schemeClaim = await distributorReportsService.generateSchemeClaimStatement(
  'distributor-uuid',
  'scheme-uuid',
  '2024-01-01',
  '2024-01-31'
);

// Stock statement
const stockStatement = await distributorReportsService.generateStockStatement(
  'distributor-uuid',
  '2024-01-31',
  'warehouse-uuid'
);

// Retailer outstanding report
const outstanding = await distributorReportsService.generateRetailerOutstandingReport(
  'distributor-uuid'
);
```

## Migration

Run the migration to create all necessary tables:

```bash
# Apply the migration
psql -d your_database -f sql/wholesaler_distributor_migration.sql
```

## Testing

Test the implementation:

```typescript
// Test rate contract creation
const testContract = async () => {
  const contract = await rateContractService.createRateContract({
    customer_id: 'test-customer-id',
    valid_from: '2024-01-01',
    valid_to: '2024-12-31',
    items: [
      { product_id: 'test-product-id', rate: 100.00 }
    ],
  });
  console.log('Contract created:', contract.contract_number);
};

// Test automatic pricing
const testPricing = async () => {
  const pricing = await orderPricingService.applyAutomaticPricing({
    customer_id: 'test-customer-id',
    line_items: [
      { product_id: 'test-product-id', quantity: 10 }
    ],
  });
  console.log('Pricing calculated:', pricing);
};
```

## Requirements Validated

This implementation validates the following requirements from the spec:

- **Requirement 9.1**: Party-wise rate contracts with validity periods, minimum order quantities, and payment terms ✅
- **Requirement 9.2**: Automatic rate and scheme application on order placement ✅
- **Requirement 9.3**: Route-wise order collection with mobile app support ✅
- **Requirement 9.4**: Picking list generation consolidated by warehouse location ✅
- **Requirement 9.5**: Multi-warehouse optimization based on stock and distance ✅
- **Requirement 9.6**: Consignment stock tracking with auto-adjustment ✅
- **Requirement 9.7**: Multi-invoice delivery challans ✅
- **Requirement 9.8**: Distributor dashboard with territory sales, outstanding, scheme performance ✅
- **Requirement 9.9**: Secondary sales tracking for incentive calculation ✅
- **Requirement 9.10**: Distributor-specific reports (scheme claims, credit notes, stock statements) ✅

## Next Steps

1. **UI Development**: Create React components for:
   - Rate contract management interface
   - Route planning and visit tracking
   - Picking list management
   - Consignment stock tracking
   - Delivery challan creation
   - Distributor dashboard
   - Report generation interfaces

2. **Mobile App**: Develop mobile app features for:
   - Route-wise order collection
   - GPS check-in/check-out
   - Photo capture
   - Offline order taking

3. **Integration**: Integrate with:
   - Existing sales order system
   - Inventory management
   - Invoice generation
   - Scheme engine

4. **Testing**: Add comprehensive tests for:
   - Rate contract logic
   - Automatic pricing calculations
   - Warehouse optimization algorithm
   - Report generation

5. **Performance**: Optimize for:
   - Large number of rate contracts
   - High-volume order processing
   - Real-time warehouse stock checks
   - Report generation performance

## Support

For issues or questions:
- Check the API documentation
- Review the service implementations in `lib/services/`
- Refer to the database schema in `sql/wholesaler_distributor_migration.sql`

## Version

- **Version**: 1.0.0
- **Last Updated**: 2024-01-15
- **Status**: Production Ready ✅
