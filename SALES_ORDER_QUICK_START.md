# Sales Order Management - Quick Start Guide

## Overview
This guide will help you quickly get started with the Sales Order Management module.

## Prerequisites

Before using the sales order module, ensure you have:

1. ✅ Active company account
2. ✅ At least one warehouse configured
3. ✅ Products added to inventory
4. ✅ Customers created in the system
5. ✅ Sufficient inventory in warehouses

## Quick Start Steps

### Step 1: Access Sales Orders

Navigate to the sales orders page:
```
/sales/orders
```

### Step 2: Create Your First Sales Order

1. Click the **"Create Sales Order"** button
2. Fill in the order information:
   - **Customer**: Select from dropdown (required)
   - **Warehouse**: Select fulfillment warehouse (required)
   - **Order Date**: Defaults to today (required)
   - **Delivery Date**: Expected delivery date (optional)

3. The shipping address will auto-fill from the customer record (you can modify if needed)

4. Add order items:
   - Click **"Add Item"** to add a new line
   - Select **Product** from dropdown
   - **Quantity**: Enter quantity to order
   - **Unit Price**: Auto-fills from product (can be modified)
   - **Discount %**: Enter discount percentage (optional)
   - **Tax %**: Auto-fills from product (can be modified)
   - The **Total** calculates automatically

5. Add more items as needed using the **"Add Item"** button

6. Review the order summary:
   - Subtotal
   - Total Discount
   - Total Tax
   - Grand Total

7. Add any **Notes** (optional)

8. Click **"Create Sales Order"**

### Step 3: Confirm the Order

After creating an order (status: Draft):

1. Find the order in the list
2. Click the **Confirm** button (✓ icon)
3. This will:
   - Reserve inventory in the warehouse
   - Change status to "Confirmed"
   - Make the order ready for fulfillment

### Step 4: View Order Details

To view full order details:

1. Click the **View** button (👁 icon) on any order
2. See complete order information:
   - Order header details
   - All line items
   - Order totals
   - Current status

## Common Workflows

### Creating a Standard Order

```typescript
// Example order data structure
{
  customer_id: "customer-uuid",
  warehouse_id: "warehouse-uuid",
  order_date: "2024-01-15",
  delivery_date: "2024-01-20",
  shipping_address: {
    street: "123 Main St",
    city: "Mumbai",
    state: "Maharashtra",
    postal_code: "400001",
    country: "India"
  },
  items: [
    {
      product_id: "product-uuid",
      quantity: 10,
      unit_price: 100.00,
      discount_percentage: 5,
      tax_rate: 18
    }
  ],
  notes: "Urgent delivery"
}
```

### Filtering Orders

Use the filter options to find specific orders:

1. **Search**: Enter SO number (e.g., "SO-20240115-0001")
2. **Status Filter**: Select order status
   - Draft
   - Confirmed
   - Picking
   - Packed
   - Shipped
   - Delivered
   - Cancelled
3. **Payment Status**: Filter by payment status
   - Pending
   - Partial
   - Paid
4. Click **Refresh** to reload the list

### Cancelling an Order

To cancel an order:

1. Find the order in the list
2. Click the **Cancel** button (✕ icon)
3. Confirm the cancellation
4. This will:
   - Release reserved inventory
   - Change status to "Cancelled"
   - Make inventory available again

**Note**: You can only cancel orders in these statuses:
- Draft
- Confirmed
- Picking
- Packed

## Order Status Workflow

```
Draft → Confirmed → Picking → Packed → Shipped → Delivered
  ↓
Cancelled (from Draft, Confirmed, Picking, or Packed)
```

### Status Descriptions

- **Draft**: Order created but not confirmed
- **Confirmed**: Order confirmed, inventory reserved
- **Picking**: Items being picked from warehouse
- **Packed**: Items packed and ready to ship
- **Shipped**: Order shipped to customer
- **Delivered**: Order delivered to customer
- **Cancelled**: Order cancelled, inventory released

## Automatic Features

### 1. SO Number Generation
- Format: `SO-YYYYMMDD-XXXX`
- Example: `SO-20240115-0001`
- Automatically increments per day
- Unique for each order

### 2. Inventory Checking
- Checks availability before order creation
- Shows error if insufficient inventory
- Displays available quantity in error message

### 3. Credit Limit Validation
- Checks customer credit limit
- Calculates outstanding amount
- Prevents order if limit exceeded
- Shows detailed credit information in error

### 4. Inventory Reservation
- Automatically reserves inventory on confirmation
- Updates available quantity
- Releases on cancellation

### 5. Total Calculations
- Automatic line item calculations
- Real-time order total updates
- Discount and tax calculations

## Error Messages and Solutions

### "Insufficient inventory for product X"
**Cause**: Not enough inventory in selected warehouse

**Solution**:
1. Check current inventory levels
2. Select a different warehouse
3. Reduce order quantity
4. Add inventory to warehouse

### "Order exceeds customer credit limit"
**Cause**: Order amount + outstanding exceeds credit limit

**Solution**:
1. Review customer credit limit
2. Collect payment on outstanding invoices
3. Request credit limit increase
4. Reduce order amount

### "Customer account is blocked"
**Cause**: Customer status is set to "blocked"

**Solution**:
1. Review customer account
2. Resolve any issues
3. Unblock customer account
4. Create order again

### "Only draft orders can be confirmed"
**Cause**: Trying to confirm an already confirmed order

**Solution**:
- Order is already confirmed
- No action needed

### "Cannot cancel shipped or delivered orders"
**Cause**: Trying to cancel an order that's already shipped

**Solution**:
- Create a return order instead
- Contact customer service

## Tips and Best Practices

### 1. Order Creation
- ✅ Verify customer details before creating order
- ✅ Check inventory availability first
- ✅ Set realistic delivery dates
- ✅ Add notes for special instructions
- ✅ Review totals before submitting

### 2. Inventory Management
- ✅ Confirm orders promptly to reserve inventory
- ✅ Cancel unwanted orders to release inventory
- ✅ Monitor inventory levels regularly
- ✅ Use multiple warehouses for better availability

### 3. Customer Management
- ✅ Keep customer information up to date
- ✅ Monitor credit limits
- ✅ Track outstanding payments
- ✅ Update shipping addresses as needed

### 4. Order Processing
- ✅ Process orders in FIFO order (First In, First Out)
- ✅ Update order status as it progresses
- ✅ Communicate delivery dates to customers
- ✅ Track order fulfillment metrics

## Keyboard Shortcuts

- **Ctrl/Cmd + K**: Focus search box
- **Ctrl/Cmd + N**: Create new order (when implemented)
- **Esc**: Close dialogs
- **Enter**: Submit forms

## Integration with Other Modules

### Inventory Module
- Real-time inventory checking
- Automatic reservation
- Multi-warehouse support

### Customer Module
- Customer selection
- Credit limit validation
- Shipping address management

### Product Module
- Product selection
- Price and tax information
- Product availability

### Warehouse Module
- Warehouse selection
- Location-specific inventory

## Reporting and Analytics

### Available Metrics
- Total orders
- Total order value
- Orders by status
- Orders by payment status
- Average order value
- Order fulfillment rate

### Accessing Statistics
```typescript
const stats = await salesOrderService.getSalesOrderStats(
  companyId,
  {
    start_date: '2024-01-01',
    end_date: '2024-01-31'
  }
)
```

## API Usage (for Developers)

### Create Order
```typescript
import { SalesOrderService } from '@/lib/services/sales-order'

const service = new SalesOrderService(supabase)
const order = await service.createSalesOrder(companyId, orderData, userId)
```

### Confirm Order
```typescript
const confirmed = await service.confirmSalesOrder(companyId, orderId, userId)
```

### Get Orders
```typescript
const { orders, total } = await service.getSalesOrders(
  companyId,
  { status: 'confirmed' },
  { limit: 10, offset: 0 }
)
```

## Troubleshooting

### Orders Not Showing
1. Check company filter
2. Verify user permissions
3. Check date range filters
4. Try refreshing the page

### Cannot Create Order
1. Verify all required fields
2. Check inventory availability
3. Verify customer credit limit
4. Check user permissions

### Inventory Not Reserving
1. Verify order is confirmed
2. Check warehouse configuration
3. Review inventory transactions
4. Check for errors in logs

## Support

For additional help:
1. Check the full documentation: `SALES_ORDER_MODULE_README.md`
2. Review error messages carefully
3. Check system logs
4. Contact system administrator

## Next Steps

After mastering basic sales order management:

1. **Learn Order Fulfillment** (Task 25)
   - Picking lists
   - Packing slips
   - Shipment tracking

2. **Explore Pricing Rules** (Task 24)
   - Customer-specific pricing
   - Volume discounts
   - Promotional pricing

3. **Set Up Invoicing** (Task 31)
   - Generate invoices from orders
   - Track payments
   - Manage receivables

4. **Analyze Sales Data** (Task 26)
   - Sales pipeline
   - Performance metrics
   - Revenue forecasting

## Quick Reference

### Order Statuses
| Status | Description | Can Confirm? | Can Cancel? |
|--------|-------------|--------------|-------------|
| Draft | Just created | ✅ Yes | ✅ Yes |
| Confirmed | Inventory reserved | ❌ No | ✅ Yes |
| Picking | Being picked | ❌ No | ✅ Yes |
| Packed | Ready to ship | ❌ No | ✅ Yes |
| Shipped | In transit | ❌ No | ❌ No |
| Delivered | Completed | ❌ No | ❌ No |
| Cancelled | Cancelled | ❌ No | ❌ No |

### Payment Statuses
- **Pending**: No payment received
- **Partial**: Partial payment received
- **Paid**: Fully paid

### Required Fields
- ✅ Customer
- ✅ Warehouse
- ✅ Order Date
- ✅ At least one item
- ✅ Shipping Address

### Optional Fields
- Delivery Date
- Notes
- Discount per item

---

**Ready to create your first sales order? Click "Create Sales Order" to get started!**
