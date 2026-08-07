# Dynamic Pricing Rules - Smart Pricing Engine

## Overview

The Dynamic Pricing Rules system provides AI-powered automatic price adjustments based on various business conditions. This feature helps Indian MSMEs optimize pricing for stock levels, seasonality, and competition while maintaining minimum margins.

**Requirements:** 6.3, 6.4

## Features

### 1. Rule-Based Price Adjustments
- Automatic price changes based on predefined conditions
- Support for multiple rule types (stock, seasonal, competitive)
- Priority-based rule execution
- Margin and discount constraints

### 2. Stock-Based Pricing
- **High Stock:** Reduce prices to clear excess inventory
- **Low Stock:** Increase prices to maximize margins on scarce items

### 3. Seasonal Pricing
- **Seasonal Peak:** Increase prices during festivals (Diwali, weddings)
- **Seasonal Low:** Offer discounts during slow periods (monsoon)

### 4. Competitive Pricing
- Adjust prices based on competitor pricing data
- Maintain competitive positioning in the market

### 5. Safety Constraints
- Enforce minimum profit margins
- Limit maximum discounts
- Prevent loss-making prices

## Rule Conditions

### Available Conditions

1. **high_stock**
   - Triggers when inventory exceeds 5x reorder point
   - Typical adjustment: -5% to -15% discount
   - Use case: Clear slow-moving inventory

2. **low_stock**
   - Triggers when inventory falls below reorder point
   - Typical adjustment: +3% to +10% premium
   - Use case: Maximize margins on scarce items

3. **seasonal_peak**
   - Triggers during Oct-Feb (Diwali, wedding season)
   - Typical adjustment: +5% to +15% premium
   - Use case: Capitalize on high demand periods

4. **seasonal_low**
   - Triggers during Jun-Aug (monsoon season)
   - Typical adjustment: -5% to -10% discount
   - Use case: Maintain sales during slow periods

5. **competitor_change**
   - Triggers when price differs >10% from competitor average
   - Typical adjustment: -3% to -5% to match competition
   - Use case: Stay competitive in the market

## Usage Examples

### 1. Create a Dynamic Pricing Rule

```typescript
import { smartPricingEngine } from '@/lib/services/ai/smart-pricing-engine';

// Create a high stock clearance rule
const rule = await smartPricingEngine.createDynamicPricingRule({
  name: 'High Stock Clearance',
  condition: 'high_stock',
  priceAdjustment: -10, // 10% discount
  maxDiscount: 25, // Don't exceed 25% discount
  minMargin: 10, // Maintain at least 10% margin
  enabled: true,
  priority: 1 // Highest priority
});

console.log('Rule created:', rule.id);
```

### 2. Get All Pricing Rules

```typescript
const rules = await smartPricingEngine.getDynamicPricingRules();

console.log(`Total rules: ${rules.length}`);
rules.forEach(rule => {
  console.log(`${rule.name}: ${rule.enabled ? 'Enabled' : 'Disabled'}`);
});
```

### 3. Apply Dynamic Pricing to All Products

```typescript
// Apply all enabled rules
const updates = await smartPricingEngine.applyDynamicPricing();

console.log(`Generated ${updates.length} price updates`);

// Execute the updates
const result = await smartPricingEngine.executePriceUpdates(updates);
console.log(`Updated ${result.successful} products, ${result.failed} failed`);
```

### 4. Apply Pricing to a Specific Product

```typescript
const productId = 'product-uuid';
const update = await smartPricingEngine.applyDynamicPricingToProduct(productId);

if (update) {
  console.log(`Price change: ₹${update.oldPrice} → ₹${update.newPrice}`);
  console.log(`Reason: ${update.reason}`);
}
```

### 5. Preview Rule Impact

```typescript
const rule = {
  id: 'rule-uuid',
  name: 'Test Rule',
  condition: 'high_stock',
  priceAdjustment: -15,
  maxDiscount: 30,
  minMargin: 8,
  enabled: true,
  priority: 1
};

const preview = await smartPricingEngine.previewDynamicPricingRule(rule);

console.log(`Would affect ${preview.affectedProducts} products`);
console.log(`Estimated revenue: ₹${preview.estimatedRevenue}`);
console.log(`Average margin: ${preview.estimatedMargin}%`);
```

### 6. Update a Pricing Rule

```typescript
await smartPricingEngine.updateDynamicPricingRule('rule-uuid', {
  priceAdjustment: -12, // Change from -10% to -12%
  enabled: false // Disable the rule
});
```

### 7. Initialize Default Rules

```typescript
// Set up default rules for Indian MSMEs
await smartPricingEngine.initializeDefaultRules();
```

### 8. Get Rule Statistics

```typescript
const stats = await smartPricingEngine.getPricingRuleStats();

console.log(`Total rules: ${stats.totalRules}`);
console.log(`Enabled: ${stats.enabledRules}`);
console.log(`By condition:`, stats.rulesByCondition);
```

## Default Rules for Indian MSMEs

The system comes with 5 pre-configured rules optimized for Indian retail:

| Rule Name | Condition | Adjustment | Max Discount | Min Margin | Priority |
|-----------|-----------|------------|--------------|------------|----------|
| High Stock Clearance | high_stock | -10% | 25% | 10% | 1 |
| Low Stock Premium | low_stock | +5% | 0% | 15% | 2 |
| Seasonal Peak Pricing | seasonal_peak | +8% | 0% | 20% | 3 |
| Monsoon Discount | seasonal_low | -5% | 15% | 12% | 4 |
| Competitive Adjustment | competitor_change | -3% | 10% | 15% | 5 |

## Rule Priority System

Rules are evaluated in priority order (lower number = higher priority):

1. **Priority 1:** Highest priority, evaluated first
2. **Priority 2-4:** Medium priority
3. **Priority 5+:** Lower priority

**Important:** Only the highest priority matching rule is applied to each product.

## Safety Mechanisms

### 1. Minimum Margin Enforcement
```typescript
// Rule will not apply if resulting margin < minMargin
const margin = ((proposedPrice - costPrice) / proposedPrice) * 100;
if (margin < rule.minMargin) {
  // Skip this rule
}
```

### 2. Maximum Discount Limit
```typescript
// Rule will not apply if discount exceeds maxDiscount
const discount = ((currentPrice - proposedPrice) / currentPrice) * 100;
if (discount > rule.maxDiscount) {
  // Skip this rule
}
```

### 3. Price Bounds
- Minimum price = Cost + Minimum Margin
- Maximum price = Market ceiling (competitor avg × 1.15)

## Best Practices

### 1. Rule Configuration
- Start with conservative adjustments (±5%)
- Test rules with preview before enabling
- Monitor impact on margins and revenue
- Adjust based on business performance

### 2. Priority Management
- Assign higher priority to critical rules (stock clearance)
- Lower priority for experimental rules
- Review and adjust priorities quarterly

### 3. Seasonal Rules
- Enable seasonal rules 2-3 weeks before peak periods
- Disable after season ends
- Adjust multipliers based on historical data

### 4. Competitive Rules
- Requires regular competitor price updates
- Enable only when sufficient competitor data available
- Review competitor positioning monthly

### 5. Monitoring
- Track price changes daily
- Review margin impact weekly
- Analyze revenue trends monthly
- Adjust rules based on performance

## Integration with Other Features

### 1. Inventory Intelligence
```typescript
// Dynamic pricing works with inventory forecasting
const forecast = await inventoryIntelligence.generateDemandForecast(productId, 30);
const pricing = await smartPricingEngine.applyDynamicPricingToProduct(productId);
```

### 2. Competitor Tracking
```typescript
// Add competitor prices to inform pricing decisions
await smartPricingEngine.addCompetitorPrice({
  productId: 'product-uuid',
  competitorName: 'Competitor A',
  price: 299,
  source: 'manual'
});
```

### 3. Price History
```typescript
// All price changes are automatically logged
// Query price history for analysis
const supabase = createClient();
const { data } = await supabase
  .from('price_history')
  .select('*')
  .eq('product_id', productId)
  .order('changed_at', { ascending: false });
```

## API Reference

### Core Methods

#### `createDynamicPricingRule(rule)`
Create a new pricing rule.

**Parameters:**
- `rule`: Rule configuration (without id)

**Returns:** Created rule with id

#### `getDynamicPricingRules()`
Get all pricing rules.

**Returns:** Array of rules

#### `updateDynamicPricingRule(ruleId, updates)`
Update an existing rule.

**Parameters:**
- `ruleId`: Rule UUID
- `updates`: Partial rule updates

#### `deleteDynamicPricingRule(ruleId)`
Delete a pricing rule.

**Parameters:**
- `ruleId`: Rule UUID

#### `applyDynamicPricing(rules?)`
Apply pricing rules to all products.

**Parameters:**
- `rules`: Optional array of rules (uses DB rules if not provided)

**Returns:** Array of price updates

#### `applyDynamicPricingToProduct(productId)`
Apply pricing rules to a specific product.

**Parameters:**
- `productId`: Product UUID

**Returns:** Price update or null

#### `previewDynamicPricingRule(rule)`
Preview rule impact without applying.

**Parameters:**
- `rule`: Rule to preview

**Returns:** Impact statistics

#### `executePriceUpdates(updates)`
Execute price updates in database.

**Parameters:**
- `updates`: Array of price updates

**Returns:** Execution results

## Database Schema

### dynamic_pricing_rules
```sql
CREATE TABLE dynamic_pricing_rules (
  id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  condition VARCHAR(50) NOT NULL,
  price_adjustment DECIMAL(5, 2) NOT NULL,
  max_discount DECIMAL(5, 2) NOT NULL,
  min_margin DECIMAL(5, 2) NOT NULL,
  enabled BOOLEAN NOT NULL,
  priority INTEGER NOT NULL,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  company_id UUID
);
```

### price_history
```sql
CREATE TABLE price_history (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL,
  old_price DECIMAL(15, 2) NOT NULL,
  new_price DECIMAL(15, 2) NOT NULL,
  reason TEXT,
  applied_rule VARCHAR(255),
  changed_at TIMESTAMP,
  company_id UUID
);
```

### competitor_prices
```sql
CREATE TABLE competitor_prices (
  id UUID PRIMARY KEY,
  product_id UUID NOT NULL,
  competitor_name VARCHAR(255) NOT NULL,
  price DECIMAL(15, 2) NOT NULL,
  source VARCHAR(50) NOT NULL,
  url TEXT,
  recorded_at TIMESTAMP,
  company_id UUID
);
```

## Troubleshooting

### Issue: Rules not applying
**Solution:**
1. Check if rules are enabled
2. Verify rule conditions are met
3. Check margin and discount constraints
4. Review rule priority order

### Issue: Prices too low
**Solution:**
1. Increase minMargin constraint
2. Reduce priceAdjustment percentage
3. Review cost prices in products

### Issue: No competitor-based adjustments
**Solution:**
1. Add competitor price data
2. Enable competitor_change rules
3. Verify competitor prices are recent (<30 days)

### Issue: Seasonal rules not triggering
**Solution:**
1. Check current month matches rule condition
2. Verify rule is enabled
3. Review rule priority

## Performance Considerations

- Rules are evaluated sequentially by priority
- Only one rule applies per product
- Database queries are optimized with indexes
- Batch processing for multiple products
- Price history logged asynchronously

## Security

- Row Level Security (RLS) enforced
- Only admins/managers can create/modify rules
- All users can view rules for their company
- Price changes logged with user attribution
- Audit trail maintained in price_history

## Future Enhancements

1. Machine learning-based rule optimization
2. A/B testing for pricing strategies
3. Real-time competitor price scraping
4. Customer segment-specific pricing
5. Time-of-day dynamic pricing
6. Demand-based dynamic adjustments

## Support

For issues or questions:
1. Check this documentation
2. Review code comments in smart-pricing-engine.ts
3. Check database logs for errors
4. Contact development team

## Related Documentation

- [Smart Pricing Engine README](./SMART_PRICING_ENGINE_README.md)
- [Inventory Intelligence](./INVENTORY_INTELLIGENCE_README.md)
- [AI Integration Requirements](../../../.kiro/specs/ai-integration/requirements.md)
- [AI Integration Design](../../../.kiro/specs/ai-integration/design.md)
