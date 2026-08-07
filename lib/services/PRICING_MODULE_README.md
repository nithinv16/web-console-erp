# Pricing and Discount Engine Module

## Overview

The Pricing and Discount Engine provides comprehensive pricing management capabilities including customer-specific pricing, volume-based discounts, promotional pricing, and discount approval workflows. This module enables flexible pricing strategies while maintaining control through approval mechanisms.

## Features

### 1. Customer-Specific Pricing
- Set special prices for individual customers
- Define customer group pricing
- Override base pricing with customer-specific rules

### 2. Volume-Based Discounts
- Create tiered pricing based on quantity
- Define multiple discount tiers per product
- Automatic tier selection based on order quantity

### 3. Promotional Pricing
- Time-bound promotional campaigns
- Product or category-wide promotions
- Stackable or exclusive promotions

### 4. Discount Approval Workflow
- Configurable approval thresholds
- Track discount approval requests
- Approve or reject discounts with notes

### 5. Price History Tracking
- Complete audit trail of price changes
- Track who changed prices and why
- Historical price analysis

## Database Schema

### Tables

#### `pricing_rules`
Stores all pricing rules with the following key fields:
- `rule_type`: customer_specific, volume_based, promotional, base
- `priority`: Higher priority rules applied first
- `discount_type`: percentage or fixed_amount
- `discount_value`: Discount amount or percentage
- `special_price`: Override price (alternative to discount)
- `requires_approval`: Whether approval is needed
- `valid_from` / `valid_until`: Rule validity period

#### `volume_discount_tiers`
Defines quantity-based pricing tiers:
- `min_quantity` / `max_quantity`: Quantity range
- `discount_type` / `discount_value`: Tier discount
- `special_price`: Tier-specific price

#### `price_history`
Tracks all price changes:
- `old_price` / `new_price`: Price change
- `change_reason`: Why the price changed
- `changed_by`: Who made the change
- `effective_date`: When change takes effect

#### `discount_approvals`
Manages discount approval workflow:
- `reference_type` / `reference_id`: Document requiring approval
- `discount_percentage` / `discount_amount`: Discount details
- `status`: pending, approved, rejected
- `approved_by`: Who approved/rejected

## Usage Examples

### Creating a Customer-Specific Pricing Rule

```typescript
import { PricingService } from '@/lib/services/pricing'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const pricingService = new PricingService(supabase)

// Create customer-specific pricing
const rule = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'customer_specific',
    name: 'VIP Customer Discount',
    description: 'Special pricing for VIP customers',
    priority: 100,
    status: 'active',
    valid_from: new Date().toISOString(),
    customer_id: 'customer-uuid',
    discount_type: 'percentage',
    discount_value: 15, // 15% discount
    requires_approval: false,
  },
  userId
)
```

### Creating Volume-Based Pricing with Tiers

```typescript
// Create volume-based pricing rule
const volumeRule = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'volume_based',
    name: 'Bulk Purchase Discount',
    description: 'Tiered discounts for bulk orders',
    priority: 50,
    status: 'active',
    valid_from: new Date().toISOString(),
    product_id: 'product-uuid',
    discount_type: 'percentage',
    discount_value: 0, // Base value, tiers override
    requires_approval: false,
  },
  userId
)

// Create discount tiers
await pricingService.createVolumeTiers(volumeRule.id, [
  {
    min_quantity: 10,
    max_quantity: 49,
    discount_type: 'percentage',
    discount_value: 5, // 5% for 10-49 units
  },
  {
    min_quantity: 50,
    max_quantity: 99,
    discount_type: 'percentage',
    discount_value: 10, // 10% for 50-99 units
  },
  {
    min_quantity: 100,
    max_quantity: null, // No upper limit
    discount_type: 'percentage',
    discount_value: 15, // 15% for 100+ units
  },
])
```

### Creating Promotional Pricing

```typescript
// Create time-bound promotion
const promotion = await pricingService.createPricingRule(
  companyId,
  {
    rule_type: 'promotional',
    name: 'Summer Sale 2024',
    description: '20% off all products',
    priority: 75,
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

### Calculating Price with All Rules Applied

```typescript
// Calculate final price considering all applicable rules
const priceResult = await pricingService.calculatePrice(companyId, {
  product_id: 'product-uuid',
  customer_id: 'customer-uuid',
  quantity: 75,
  base_price: 100.00,
  order_date: new Date().toISOString(),
})

console.log(priceResult)
// {
//   base_price: 7500.00,
//   discount_percentage: 25,
//   discount_amount: 1875.00,
//   final_price: 5625.00,
//   unit_price: 75.00,
//   applied_rules: [
//     {
//       rule_id: 'rule-uuid-1',
//       rule_name: 'VIP Customer Discount',
//       rule_type: 'customer_specific',
//       discount_value: 1125.00
//     },
//     {
//       rule_id: 'rule-uuid-2',
//       rule_name: 'Bulk Purchase Discount',
//       rule_type: 'volume_based',
//       discount_value: 750.00
//     }
//   ],
//   requires_approval: false
// }
```

### Recording Price Changes

```typescript
// Record a price change in history
await pricingService.recordPriceChange(
  companyId,
  productId,
  100.00, // old price
  95.00,  // new price
  'Market competition adjustment',
  userId,
  customerId, // optional - for customer-specific price
  new Date().toISOString() // effective date
)

// Get price history
const history = await pricingService.getPriceHistory(
  companyId,
  productId,
  customerId, // optional
  {
    start_date: '2024-01-01',
    limit: 10
  }
)
```

### Discount Approval Workflow

```typescript
// Request approval for a large discount
const approval = await pricingService.requestDiscountApproval(
  companyId,
  'sales_order',
  salesOrderId,
  25, // 25% discount
  5000.00, // discount amount
  userId
)

// Check if approval is required
const needsApproval = await pricingService.checkDiscountApprovalRequired(
  companyId,
  25 // 25% discount
)

// Get pending approvals
const pendingApprovals = await pricingService.getPendingApprovals(companyId)

// Approve or reject
await pricingService.processDiscountApproval(
  companyId,
  approval.id,
  'approved',
  approverId,
  'Approved for strategic customer'
)
```

## Pricing Rule Priority System

Rules are applied in priority order (highest to lowest):

1. **Priority 100+**: Customer-specific pricing (highest priority)
2. **Priority 50-99**: Volume-based and category pricing
3. **Priority 25-49**: Promotional pricing
4. **Priority 0-24**: Base pricing (lowest priority)

When multiple rules apply:
- Rules are sorted by priority (descending)
- Each rule's discount is calculated and applied sequentially
- The final price is the cumulative result of all applicable rules

## Approval Workflow

### When Approval is Required

Approval is required when:
1. A pricing rule has `requires_approval = true`
2. The discount exceeds the rule's `approval_threshold`
3. The discount exceeds the company's global threshold (default 10%)

### Approval Process

1. **Request**: System creates a discount approval record
2. **Notification**: Approvers are notified (via notification system)
3. **Review**: Approver reviews discount details
4. **Decision**: Approver approves or rejects with notes
5. **Action**: Order/quotation proceeds or is blocked based on decision

## Best Practices

### 1. Rule Organization

```typescript
// Use clear naming conventions
const ruleName = `${ruleType}_${target}_${description}`
// Example: "CUSTOMER_VIP_LOYALTY_DISCOUNT"

// Set appropriate priorities
const priorities = {
  customerSpecific: 100,
  volumeBased: 75,
  promotional: 50,
  base: 0
}
```

### 2. Volume Tier Design

```typescript
// Ensure no gaps or overlaps in tiers
const tiers = [
  { min: 1, max: 9, discount: 0 },     // Base price
  { min: 10, max: 49, discount: 5 },   // Small bulk
  { min: 50, max: 99, discount: 10 },  // Medium bulk
  { min: 100, max: null, discount: 15 } // Large bulk
]
```

### 3. Promotional Campaigns

```typescript
// Always set end dates for promotions
const promotion = {
  valid_from: campaignStart,
  valid_until: campaignEnd, // Don't leave open-ended
  status: 'active'
}

// Monitor and expire promotions
// Use the auto_expire_pricing_rules() function
```

### 4. Price History

```typescript
// Always record price changes with clear reasons
await pricingService.recordPriceChange(
  companyId,
  productId,
  oldPrice,
  newPrice,
  'Detailed reason for change', // Be specific
  userId
)
```

## Integration with Sales Orders

```typescript
import { SalesOrderService } from '@/lib/services/sales-order'
import { PricingService } from '@/lib/services/pricing'

const salesOrderService = new SalesOrderService(supabase)
const pricingService = new PricingService(supabase)

// Calculate prices for order items
const orderItems = await Promise.all(
  items.map(async (item) => {
    const priceResult = await pricingService.calculatePrice(companyId, {
      product_id: item.product_id,
      customer_id: customerId,
      quantity: item.quantity,
      base_price: item.base_price,
      order_date: orderDate,
    })

    return {
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: priceResult.unit_price,
      discount_percentage: priceResult.discount_percentage,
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
    order_date: orderDate,
    items: orderItems,
  },
  userId
)
```

## API Endpoints (Future)

When creating API endpoints, expose these operations:

```typescript
// GET /api/pricing/rules
// GET /api/pricing/rules/:id
// POST /api/pricing/rules
// PUT /api/pricing/rules/:id
// DELETE /api/pricing/rules/:id

// POST /api/pricing/calculate
// GET /api/pricing/history/:productId

// GET /api/pricing/approvals/pending
// POST /api/pricing/approvals/:id/approve
// POST /api/pricing/approvals/:id/reject
```

## Performance Considerations

### Caching

```typescript
// Cache frequently accessed pricing rules
const cacheKey = `pricing_rules_${companyId}_${productId}`
const cachedRules = await cache.get(cacheKey)

if (!cachedRules) {
  const rules = await pricingService.getPricingRules(companyId, {
    product_id: productId,
    status: 'active'
  })
  await cache.set(cacheKey, rules, 300) // 5 minutes
}
```

### Batch Calculations

```typescript
// Calculate prices for multiple items in parallel
const priceResults = await Promise.all(
  items.map(item => 
    pricingService.calculatePrice(companyId, {
      product_id: item.product_id,
      customer_id: customerId,
      quantity: item.quantity,
      base_price: item.base_price,
    })
  )
)
```

## Testing

```typescript
// Test pricing calculation
describe('PricingService', () => {
  it('should apply customer-specific pricing', async () => {
    const result = await pricingService.calculatePrice(companyId, {
      product_id: productId,
      customer_id: vipCustomerId,
      quantity: 10,
      base_price: 100,
    })
    
    expect(result.discount_percentage).toBeGreaterThan(0)
    expect(result.final_price).toBeLessThan(result.base_price)
  })

  it('should apply volume discounts correctly', async () => {
    const result = await pricingService.calculatePrice(companyId, {
      product_id: productId,
      quantity: 100, // Triggers highest tier
      base_price: 100,
    })
    
    expect(result.discount_percentage).toBe(15)
  })

  it('should require approval for large discounts', async () => {
    const result = await pricingService.calculatePrice(companyId, {
      product_id: productId,
      quantity: 1,
      base_price: 100,
    })
    
    if (result.discount_percentage > 10) {
      expect(result.requires_approval).toBe(true)
    }
  })
})
```

## Troubleshooting

### Issue: Rules not applying

**Check:**
1. Rule status is 'active'
2. Current date is within valid_from and valid_until
3. Rule priority is set correctly
4. Customer/product filters match

### Issue: Incorrect discount calculation

**Check:**
1. Multiple rules may be stacking
2. Volume tiers may overlap
3. Discount type (percentage vs fixed) is correct
4. Base price is accurate

### Issue: Approval not triggered

**Check:**
1. Rule has `requires_approval = true`
2. Discount exceeds `approval_threshold`
3. Company settings for approval threshold

## Migration

To apply the pricing module to your database:

```bash
# Run the migration
psql -h your-db-host -U your-user -d your-database -f sql/pricing_discount_migration.sql
```

Or use Supabase CLI:

```bash
supabase db push
```

## Related Modules

- **Sales Order Module**: Uses pricing for order calculations
- **Quotation Module**: Uses pricing for quote generation
- **Customer Module**: Customer-specific pricing rules
- **Product Module**: Product-based pricing rules
- **Approval Workflow**: Discount approval integration

## Support

For issues or questions:
1. Check this documentation
2. Review the code comments in `lib/services/pricing.ts`
3. Check the database schema in `sql/pricing_discount_migration.sql`
4. Review test cases for usage examples
