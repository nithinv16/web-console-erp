# Pricing and Discount Engine - Quick Start Guide

## Overview

The Pricing and Discount Engine enables flexible pricing strategies including customer-specific pricing, volume discounts, promotional campaigns, and discount approval workflows.

## Setup

### 1. Run Database Migration

```bash
# Apply the pricing module migration
psql -h your-db-host -U your-user -d your-database -f sql/pricing_discount_migration.sql
```

Or using Supabase:

```bash
supabase db push
```

### 2. Import the Service

```typescript
import { PricingService } from '@/lib/services/pricing'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const pricingService = new PricingService(supabase)
```

## Common Use Cases

### 1. Set Up Customer-Specific Pricing

```typescript
// Give a VIP customer 15% discount on all products
const customerRule = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'customer_specific',
    name: 'VIP Customer - 15% Discount',
    description: 'Special pricing for VIP customers',
    priority: 100, // High priority
    status: 'active',
    valid_from: new Date().toISOString(),
    customer_id: vipCustomerId,
    discount_type: 'percentage',
    discount_value: 15,
    requires_approval: false,
  },
  userId
)
```

### 2. Create Volume-Based Discounts

```typescript
// Create tiered pricing for bulk purchases
const volumeRule = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'volume_based',
    name: 'Bulk Purchase Discount',
    priority: 75,
    status: 'active',
    valid_from: new Date().toISOString(),
    product_id: productId,
    discount_type: 'percentage',
    discount_value: 0,
    requires_approval: false,
  },
  userId
)

// Add discount tiers
await pricingService.createVolumeTiers(volumeRule.id, [
  { min_quantity: 10, max_quantity: 49, discount_type: 'percentage', discount_value: 5 },
  { min_quantity: 50, max_quantity: 99, discount_type: 'percentage', discount_value: 10 },
  { min_quantity: 100, max_quantity: null, discount_type: 'percentage', discount_value: 15 },
])
```

### 3. Run a Promotional Campaign

```typescript
// Create a time-limited promotion
const promotion = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'promotional',
    name: 'Summer Sale 2024',
    description: '20% off all products',
    priority: 50,
    status: 'active',
    valid_from: '2024-06-01T00:00:00Z',
    valid_until: '2024-08-31T23:59:59Z',
    discount_type: 'percentage',
    discount_value: 20,
    requires_approval: false,
  },
  userId
)
```

### 4. Calculate Price for an Order

```typescript
// Calculate final price with all applicable discounts
const priceResult = await pricingService.calculatePrice(companyId, {
  product_id: productId,
  customer_id: customerId,
  quantity: 75,
  base_price: 100.00,
  order_date: new Date().toISOString(),
})

console.log(`Base Price: $${priceResult.base_price}`)
console.log(`Discount: ${priceResult.discount_percentage}% ($${priceResult.discount_amount})`)
console.log(`Final Price: $${priceResult.final_price}`)
console.log(`Unit Price: $${priceResult.unit_price}`)
console.log(`Applied Rules:`, priceResult.applied_rules)
console.log(`Requires Approval:`, priceResult.requires_approval)
```

### 5. Handle Discount Approvals

```typescript
// Request approval for a large discount
const approval = await pricingService.requestDiscountApproval(
  companyId,
  'sales_order',
  salesOrderId,
  25, // 25% discount
  5000.00,
  userId
)

// Get pending approvals
const pendingApprovals = await pricingService.getPendingApprovals(companyId)

// Approve the discount
await pricingService.processDiscountApproval(
  companyId,
  approval.id,
  'approved',
  managerId,
  'Approved for strategic customer acquisition'
)
```

### 6. Track Price Changes

```typescript
// Record a price change
await pricingService.recordPriceChange(
  companyId,
  productId,
  100.00, // old price
  95.00,  // new price
  'Market competition adjustment',
  userId
)

// View price history
const history = await pricingService.getPriceHistory(
  companyId,
  productId,
  undefined, // all customers
  { limit: 10 }
)

history.forEach(change => {
  console.log(`${change.effective_date}: $${change.old_price} → $${change.new_price}`)
  console.log(`Reason: ${change.change_reason}`)
})
```

## Integration with Sales Orders

```typescript
import { SalesOrderService } from '@/lib/services/sales-order'

const salesOrderService = new SalesOrderService(supabase)

// Calculate prices for all order items
const orderItemsWithPricing = await Promise.all(
  cartItems.map(async (item) => {
    const pricing = await pricingService.calculatePrice(companyId, {
      product_id: item.product_id,
      customer_id: customerId,
      quantity: item.quantity,
      base_price: item.base_price,
    })

    return {
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: pricing.unit_price,
      discount_percentage: pricing.discount_percentage,
      tax_rate: item.tax_rate,
    }
  })
)

// Create sales order with calculated prices
const salesOrder = await salesOrderService.createSalesOrder(
  companyId,
  {
    customer_id: customerId,
    warehouse_id: warehouseId,
    order_date: new Date().toISOString(),
    items: orderItemsWithPricing,
    shipping_address: shippingAddress,
  },
  userId
)
```

## Pricing Rule Priority

Rules are applied in order of priority (highest first):

| Priority Range | Rule Type | Example |
|---------------|-----------|---------|
| 100+ | Customer-specific | VIP customer pricing |
| 75-99 | Volume-based | Bulk purchase discounts |
| 50-74 | Category/Product | Product line promotions |
| 25-49 | Promotional | Seasonal sales |
| 0-24 | Base | Default pricing |

## Common Scenarios

### Scenario 1: VIP Customer with Bulk Order

```typescript
// Customer gets both VIP discount (15%) and bulk discount (10%)
const result = await pricingService.calculatePrice(companyId, {
  product_id: productId,
  customer_id: vipCustomerId,
  quantity: 100,
  base_price: 100,
})

// Result: 
// - VIP discount applied first: $100 - 15% = $85
// - Bulk discount applied next: $85 - 10% = $76.50
// - Final unit price: $76.50
```

### Scenario 2: Promotional Campaign

```typescript
// Create a flash sale
const flashSale = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'promotional',
    name: '24-Hour Flash Sale',
    priority: 60,
    status: 'active',
    valid_from: new Date().toISOString(),
    valid_until: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    product_category_id: categoryId,
    discount_type: 'percentage',
    discount_value: 30,
    requires_approval: false,
  },
  userId
)
```

### Scenario 3: Special Price (Not Discount)

```typescript
// Set a fixed special price instead of a discount
const specialPriceRule = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'customer_specific',
    name: 'Contract Price - ABC Corp',
    priority: 100,
    status: 'active',
    valid_from: '2024-01-01T00:00:00Z',
    valid_until: '2024-12-31T23:59:59Z',
    customer_id: contractCustomerId,
    product_id: productId,
    special_price: 85.00, // Fixed price, not a discount
    discount_type: 'percentage',
    discount_value: 0,
    requires_approval: false,
  },
  userId
)
```

## Approval Workflow

### Configure Approval Thresholds

```typescript
// Set company-wide approval threshold
await supabase
  .from('erp_system_settings')
  .update({
    settings: {
      discount_approval_threshold: 10 // Require approval for >10% discount
    }
  })
  .eq('company_id', companyId)
```

### Check if Approval Needed

```typescript
const needsApproval = await pricingService.checkDiscountApprovalRequired(
  companyId,
  discountPercentage
)

if (needsApproval) {
  // Request approval before proceeding
  const approval = await pricingService.requestDiscountApproval(
    companyId,
    'sales_order',
    orderId,
    discountPercentage,
    discountAmount,
    userId
  )
  
  // Notify approvers
  // ... notification logic
}
```

## Best Practices

### 1. Use Clear Naming

```typescript
// Good: Descriptive names
name: 'VIP Customer - 15% Discount'
name: 'Bulk Purchase - Electronics Category'
name: 'Summer Sale 2024 - All Products'

// Bad: Vague names
name: 'Rule 1'
name: 'Discount'
```

### 2. Set Appropriate Priorities

```typescript
// Customer-specific should have highest priority
customer_specific: priority = 100

// Volume-based next
volume_based: priority = 75

// Promotions lower
promotional: priority = 50

// Base pricing lowest
base: priority = 0
```

### 3. Always Set End Dates for Promotions

```typescript
// Good: Clear end date
valid_until: '2024-08-31T23:59:59Z'

// Bad: Open-ended promotion
valid_until: null
```

### 4. Record Price Changes

```typescript
// Always record why prices changed
await pricingService.recordPriceChange(
  companyId,
  productId,
  oldPrice,
  newPrice,
  'Supplier cost increase of 5%', // Clear reason
  userId
)
```

## Troubleshooting

### Discount Not Applying

**Check:**
1. Rule status is 'active'
2. Current date is within valid_from/valid_until
3. Customer/product filters match
4. Quantity is within min/max range

```typescript
// Debug: Get all rules for a product
const rules = await pricingService.getPricingRules(companyId, {
  product_id: productId,
  status: 'active',
  active_on_date: new Date().toISOString()
})
console.log('Active rules:', rules)
```

### Wrong Discount Amount

**Check:**
1. Multiple rules may be stacking
2. Priority order may be incorrect
3. Discount type (percentage vs fixed)

```typescript
// Debug: See which rules were applied
const result = await pricingService.calculatePrice(companyId, params)
console.log('Applied rules:', result.applied_rules)
```

### Approval Not Required

**Check:**
1. Rule has `requires_approval = true`
2. Discount exceeds threshold
3. Company settings

```typescript
// Debug: Check approval requirement
const needsApproval = await pricingService.checkDiscountApprovalRequired(
  companyId,
  discountPercentage
)
console.log('Needs approval:', needsApproval)
```

## Next Steps

1. **Create UI Components**: Build forms for managing pricing rules
2. **Add Notifications**: Notify approvers of pending discount requests
3. **Build Reports**: Create pricing analytics and discount reports
4. **Integrate with Orders**: Use pricing in quotation and sales order flows
5. **Add Caching**: Cache frequently accessed pricing rules

## Related Documentation

- [Pricing Module README](lib/services/PRICING_MODULE_README.md) - Detailed documentation
- [Sales Order Module](lib/services/SALES_ORDER_MODULE_README.md) - Integration guide
- [Database Schema](sql/pricing_discount_migration.sql) - Table definitions

## Support

For questions or issues:
1. Review the detailed README
2. Check code comments in `lib/services/pricing.ts`
3. Review test cases for examples
