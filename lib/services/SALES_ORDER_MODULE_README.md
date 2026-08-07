# Sales Order Management Module

## Overview

The Sales Order Management module provides comprehensive functionality for creating, managing, and tracking sales orders with integrated inventory management and customer credit limit validation.

## Features

### Core Functionality

1. **Sales Order Creation**
   - Create sales orders with multiple line items
   - Automatic SO number generation (format: SO-YYYYMMDD-XXXX)
   - Customer and warehouse selection
   - Shipping address management
   - Automatic calculation of subtotals, discounts, taxes, and totals

2. **Inventory Integration**
   - Real-time inventory availability checking
   - Automatic inventory reservation on order confirmation
   - Inventory release on order cancellation
   - Multi-warehouse support

3. **Credit Limit Validation**
   - Automatic customer credit limit checking
   - Outstanding amount calculation
   - Credit exposure validation
   - Blocked customer prevention

4. **Order Status Management**
   - Draft → Confirmed → Picking → Packed → Shipped → Delivered
   - Order cancellation with inventory release
   - Status-based workflow controls

5. **Payment Tracking**
   - Payment status: Pending, Partial, Paid
   - Integration ready for payment processing

## Architecture

### Service Layer (`lib/services/sales-order.ts`)

The `SalesOrderService` class provides all business logic for sales order management:

```typescript
class SalesOrderService {
  // Create new sales order
  createSalesOrder(companyId, orderData, userId): Promise<SalesOrder>
  
  // Confirm order and reserve inventory
  confirmSalesOrder(companyId, orderId, userId): Promise<SalesOrder>
  
  // Cancel order and release inventory
  cancelSalesOrder(companyId, orderId, userId): Promise<SalesOrder>
  
  // Get order by ID
  getSalesOrderById(companyId, orderId): Promise<SalesOrder | null>
  
  // Get orders with filters
  getSalesOrders(companyId, filters, options): Promise<{ orders, total }>
  
  // Update order
  updateSalesOrder(companyId, orderId, updateData, userId): Promise<SalesOrder>
  
  // Get statistics
  getSalesOrderStats(companyId, filters): Promise<Stats>
}
```

### UI Components

#### SalesOrderForm (`components/sales/SalesOrderForm.tsx`)

Comprehensive form for creating sales orders with:
- Customer selection with auto-fill shipping address
- Warehouse selection
- Dynamic line items with product selection
- Real-time total calculations
- Discount and tax management
- Validation and error handling

#### Sales Orders Page (`app/sales/orders/page.tsx`)

Main interface for managing sales orders:
- List view with filtering and search
- Status and payment status filters
- Order confirmation and cancellation
- Order details view
- Pagination support

## Database Schema

### sales_orders Table

```sql
CREATE TABLE sales_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id),
  so_number VARCHAR(50) NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES customers(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  order_date DATE NOT NULL,
  delivery_date DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  subtotal DECIMAL(15,2) NOT NULL,
  discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(15,2) NOT NULL,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending',
  shipping_address JSONB NOT NULL,
  notes TEXT,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### sales_order_items Table

```sql
CREATE TABLE sales_order_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sales_order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id),
  description TEXT,
  quantity DECIMAL(15,3) NOT NULL,
  unit_price DECIMAL(15,2) NOT NULL,
  discount_percentage DECIMAL(5,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_rate DECIMAL(5,2) NOT NULL,
  tax_amount DECIMAL(15,2) NOT NULL,
  total_amount DECIMAL(15,2) NOT NULL,
  shipped_quantity DECIMAL(15,3) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Usage Examples

### Creating a Sales Order

```typescript
import { SalesOrderService } from '@/lib/services/sales-order'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const salesOrderService = new SalesOrderService(supabase)

const orderData = {
  customer_id: 'customer-uuid',
  warehouse_id: 'warehouse-uuid',
  order_date: '2024-01-15',
  delivery_date: '2024-01-20',
  shipping_address: {
    street: '123 Main St',
    city: 'Mumbai',
    state: 'Maharashtra',
    postal_code: '400001',
    country: 'India'
  },
  items: [
    {
      product_id: 'product-uuid',
      description: 'Product Name',
      quantity: 10,
      unit_price: 100.00,
      discount_percentage: 5,
      tax_rate: 18
    }
  ],
  notes: 'Urgent delivery required'
}

const order = await salesOrderService.createSalesOrder(
  'company-uuid',
  orderData,
  'user-uuid'
)
```

### Confirming a Sales Order

```typescript
// This will reserve inventory
const confirmedOrder = await salesOrderService.confirmSalesOrder(
  'company-uuid',
  'order-uuid',
  'user-uuid'
)
```

### Cancelling a Sales Order

```typescript
// This will release reserved inventory
const cancelledOrder = await salesOrderService.cancelSalesOrder(
  'company-uuid',
  'order-uuid',
  'user-uuid'
)
```

### Fetching Orders with Filters

```typescript
const { orders, total } = await salesOrderService.getSalesOrders(
  'company-uuid',
  {
    status: 'confirmed',
    payment_status: 'pending',
    start_date: '2024-01-01',
    end_date: '2024-01-31'
  },
  {
    limit: 10,
    offset: 0
  }
)
```

## Business Rules

### Order Creation

1. **Validation**
   - At least one line item required
   - All items must have valid product, quantity > 0, and unit price > 0
   - Customer must exist and be active
   - Warehouse must exist and be active

2. **Credit Limit Check**
   - Calculates total outstanding amount for customer
   - Adds new order amount to outstanding
   - Prevents order if total exceeds credit limit
   - Blocks orders for customers with 'blocked' status

3. **Inventory Availability**
   - Checks available quantity for each product in selected warehouse
   - Prevents order creation if insufficient inventory
   - Provides detailed error with product name and available quantity

### Order Confirmation

1. **Prerequisites**
   - Order must be in 'draft' status
   - Inventory availability re-checked
   - Credit limit re-validated

2. **Inventory Reservation**
   - Reserves exact quantities for all order items
   - Updates current_inventory.reserved_quantity
   - Updates current_inventory.available_quantity
   - Atomic operation - all or nothing

3. **Status Update**
   - Changes status from 'draft' to 'confirmed'
   - Records confirmation timestamp

### Order Cancellation

1. **Allowed Statuses**
   - Can cancel: draft, confirmed, picking, packed
   - Cannot cancel: shipped, delivered, already cancelled

2. **Inventory Release**
   - Releases reserved inventory back to available
   - Only if order was confirmed or later
   - Updates inventory balances

## Error Handling

The service provides detailed error messages for common scenarios:

- **Insufficient Inventory**: Includes product name, SKU, available quantity, and requested quantity
- **Credit Limit Exceeded**: Shows credit limit, outstanding amount, order amount, and total exposure
- **Customer Blocked**: Clear message that customer account is blocked
- **Invalid Status Transition**: Explains which status transitions are allowed

## Integration Points

### With Inventory Module

- Real-time inventory availability checking
- Inventory reservation on confirmation
- Inventory release on cancellation
- Multi-warehouse support

### With Customer Module

- Customer credit limit validation
- Customer status checking
- Outstanding amount calculation
- Shipping address management

### With Product Module

- Product selection and pricing
- Tax rate application
- Product availability checking

## Future Enhancements

1. **Order Fulfillment**
   - Picking list generation
   - Packing slip creation
   - Shipment tracking integration
   - Delivery note generation

2. **Invoicing**
   - Automatic invoice generation from orders
   - Payment recording
   - Payment status updates

3. **Pricing Engine**
   - Customer-specific pricing
   - Volume discounts
   - Promotional pricing
   - Price history tracking

4. **Order Templates**
   - Save frequently ordered items
   - Quick reorder functionality
   - Subscription orders

5. **Advanced Features**
   - Partial shipments
   - Backorder management
   - Drop shipping support
   - Order splitting

## Testing

The module includes comprehensive validation and error handling. Test scenarios should cover:

1. **Happy Path**
   - Create order with valid data
   - Confirm order successfully
   - Cancel order successfully

2. **Validation Errors**
   - Empty items list
   - Invalid quantities or prices
   - Missing required fields

3. **Business Rule Violations**
   - Insufficient inventory
   - Credit limit exceeded
   - Blocked customer
   - Invalid status transitions

4. **Edge Cases**
   - Multiple concurrent orders for same inventory
   - Order confirmation with changed inventory
   - Cancellation of partially fulfilled orders

## Performance Considerations

1. **Database Queries**
   - Uses indexes on company_id, customer_id, warehouse_id
   - Pagination for large result sets
   - Efficient joins for related data

2. **Inventory Operations**
   - Atomic inventory updates
   - Transaction support for multi-step operations
   - Rollback on failures

3. **Caching Opportunities**
   - Customer credit limits
   - Product pricing
   - Warehouse locations

## Security

1. **Row Level Security**
   - All queries filtered by company_id
   - User permissions checked via RBAC
   - Audit trail for all operations

2. **Data Validation**
   - Input sanitization
   - Type checking
   - Business rule enforcement

3. **Authorization**
   - User must belong to company
   - Permission checks for create, update, cancel operations
   - Audit logging of all actions

## Monitoring and Logging

Key metrics to monitor:

1. **Order Metrics**
   - Orders created per day
   - Average order value
   - Order confirmation rate
   - Cancellation rate

2. **Performance Metrics**
   - Order creation time
   - Inventory check time
   - Credit limit validation time

3. **Error Rates**
   - Insufficient inventory errors
   - Credit limit exceeded errors
   - Failed confirmations

## Support and Troubleshooting

### Common Issues

1. **"Insufficient inventory" error**
   - Check current inventory levels
   - Verify reserved quantities
   - Check for pending orders

2. **"Credit limit exceeded" error**
   - Review customer credit limit
   - Check outstanding invoices
   - Verify payment status

3. **Order stuck in draft**
   - Check inventory availability
   - Verify customer status
   - Review error logs

### Debug Mode

Enable detailed logging by setting environment variable:
```
DEBUG_SALES_ORDERS=true
```

This will log:
- Inventory availability checks
- Credit limit calculations
- Status transitions
- Error details
