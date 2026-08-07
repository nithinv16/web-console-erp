# Dynamic Pricing Rules - Quick Start Guide

## Overview

Dynamic Pricing Rules automatically adjust product prices based on business conditions like stock levels, seasons, and competition. This helps you maximize profits while staying competitive.

**Requirements:** 6.3, 6.4

## What are Dynamic Pricing Rules?

Dynamic pricing rules automatically change product prices when certain conditions are met:

- **High Stock:** Lower prices to clear excess inventory
- **Low Stock:** Raise prices on scarce items
- **Festival Season:** Increase prices during peak demand (Diwali, weddings)
- **Monsoon Season:** Offer discounts during slow periods
- **Competition:** Match competitor prices

## Quick Setup (5 Minutes)

### Step 1: Initialize Default Rules

```typescript
import { smartPricingEngine } from '@/lib/services/ai/smart-pricing-engine';

// Set up 5 default rules optimized for Indian retail
await smartPricingEngine.initializeDefaultRules();
```

This creates:
1. High Stock Clearance (-10% when stock is high)
2. Low Stock Premium (+5% when stock is low)
3. Seasonal Peak Pricing (+8% during Oct-Feb)
4. Monsoon Discount (-5% during Jun-Aug)
5. Competitive Adjustment (-3% to match competition)

### Step 2: Review Rules

```typescript
const rules = await smartPricingEngine.getDynamicPricingRules();

rules.forEach(rule => {
  console.log(`${rule.name}: ${rule.enabled ? '✓ Enabled' : '✗ Disabled'}`);
  console.log(`  Adjustment: ${rule.priceAdjustment}%`);
  console.log(`  Min Margin: ${rule.minMargin}%`);
});
```

### Step 3: Apply Rules

```typescript
// Preview impact first
const updates = await smartPricingEngine.applyDynamicPricing();
console.log(`Will update ${updates.length} products`);

// Execute if satisfied
const result = await smartPricingEngine.executePriceUpdates(updates);
console.log(`✓ Updated ${result.successful} products`);
```

## Common Use Cases

### 1. Clear Excess Inventory

**Scenario:** You have 500 units of a product, but reorder point is 50.

**Solution:** High Stock Clearance rule automatically applies 10% discount.

```typescript
// The rule automatically detects high stock and applies discount
// No manual intervention needed!

// Check what would happen
const update = await smartPricingEngine.applyDynamicPricingToProduct(productId);
console.log(`Price: ₹${update.oldPrice} → ₹${update.newPrice}`);
console.log(`Reason: ${update.reason}`);
```

### 2. Maximize Margins on Scarce Items

**Scenario:** Stock is running low (below reorder point).

**Solution:** Low Stock Premium rule adds 5% to price.

```typescript
// Automatically increases price when stock is low
// Helps maximize profit on remaining units
```

### 3. Festival Season Pricing

**Scenario:** Diwali is approaching (October-November).

**Solution:** Seasonal Peak Pricing adds 8% premium.

```typescript
// Automatically activates during Oct-Feb
// Capitalizes on high demand during festivals
```

### 4. Monsoon Discounts

**Scenario:** Sales are slow during monsoon (June-August).

**Solution:** Monsoon Discount applies 5% discount.

```typescript
// Automatically activates during Jun-Aug
// Maintains sales during slow season
```

### 5. Stay Competitive

**Scenario:** Competitors are selling at lower prices.

**Solution:** Competitive Adjustment reduces price by 3%.

```typescript
// First, add competitor prices
await smartPricingEngine.addCompetitorPrice({
  productId: 'product-uuid',
  competitorName: 'Competitor Shop',
  price: 299,
  source: 'manual'
});

// Then enable competitive rule
await smartPricingEngine.updateDynamicPricingRule('rule-uuid', {
  enabled: true
});
```

## Safety Features

### 1. Minimum Margin Protection

Rules won't apply if they would reduce your margin below the minimum:

```typescript
// Example: Product costs ₹100, selling at ₹150 (33% margin)
// Rule wants to discount to ₹105 (5% margin)
// But minMargin is 10%
// Result: Rule is NOT applied ✓
```

### 2. Maximum Discount Limit

Rules won't apply discounts exceeding the maximum:

```typescript
// Example: Rule wants 30% discount
// But maxDiscount is 25%
// Result: Rule is NOT applied ✓
```

### 3. Priority System

Only the highest priority matching rule applies:

```typescript
// Product matches both "High Stock" (Priority 1) and "Seasonal Low" (Priority 4)
// Result: Only "High Stock" rule applies ✓
```

## Customizing Rules

### Create a Custom Rule

```typescript
const customRule = await smartPricingEngine.createDynamicPricingRule({
  name: 'Weekend Special',
  condition: 'seasonal_low', // Reuse existing condition
  priceAdjustment: -15, // 15% discount
  maxDiscount: 20, // Don't exceed 20%
  minMargin: 8, // Maintain 8% minimum margin
  enabled: true,
  priority: 3
});
```

### Modify Existing Rule

```typescript
// Make high stock discount more aggressive
await smartPricingEngine.updateDynamicPricingRule('rule-uuid', {
  priceAdjustment: -15, // Change from -10% to -15%
  maxDiscount: 30 // Allow up to 30% discount
});
```

### Disable a Rule

```typescript
// Temporarily disable a rule
await smartPricingEngine.updateDynamicPricingRule('rule-uuid', {
  enabled: false
});
```

## Monitoring and Analytics

### View Price Changes

```typescript
// Get recent price changes
const supabase = createClient();
const { data: history } = await supabase
  .from('price_history')
  .select('*')
  .order('changed_at', { ascending: false })
  .limit(10);

history.forEach(change => {
  console.log(`${change.product_id}: ₹${change.old_price} → ₹${change.new_price}`);
  console.log(`Reason: ${change.reason}`);
});
```

### Rule Statistics

```typescript
const stats = await smartPricingEngine.getPricingRuleStats();

console.log(`Total Rules: ${stats.totalRules}`);
console.log(`Enabled: ${stats.enabledRules}`);
console.log(`Disabled: ${stats.disabledRules}`);
console.log('By Condition:', stats.rulesByCondition);
```

### Preview Before Applying

```typescript
// Test a rule without actually changing prices
const preview = await smartPricingEngine.previewDynamicPricingRule(rule);

console.log(`Would affect: ${preview.affectedProducts} products`);
console.log(`Estimated revenue: ₹${preview.estimatedRevenue}`);
console.log(`Average margin: ${preview.estimatedMargin}%`);

// Sample products that would be affected
preview.sampleUpdates.forEach(update => {
  console.log(`${update.productId}: ₹${update.oldPrice} → ₹${update.newPrice}`);
});
```

## Best Practices

### 1. Start Conservative
- Begin with small adjustments (±5%)
- Monitor impact for 1-2 weeks
- Gradually increase if results are positive

### 2. Test Before Deploying
- Always preview rule impact
- Check sample products
- Verify margins are acceptable

### 3. Monitor Regularly
- Review price changes daily
- Check margin impact weekly
- Adjust rules monthly based on performance

### 4. Seasonal Planning
- Enable seasonal rules 2-3 weeks before peak
- Disable after season ends
- Adjust based on historical performance

### 5. Competitive Intelligence
- Update competitor prices weekly
- Enable competitive rules only with sufficient data
- Review competitive positioning monthly

## Automation

### Scheduled Rule Application

```typescript
// Run daily at 2 AM
import cron from 'node-cron';

cron.schedule('0 2 * * *', async () => {
  console.log('Running daily dynamic pricing...');
  
  const updates = await smartPricingEngine.applyDynamicPricing();
  const result = await smartPricingEngine.executePriceUpdates(updates);
  
  console.log(`Updated ${result.successful} products`);
  
  // Send notification if many changes
  if (result.successful > 10) {
    // Send alert to admin
  }
});
```

## Troubleshooting

### Problem: No prices are changing

**Check:**
1. Are rules enabled?
   ```typescript
   const rules = await smartPricingEngine.getDynamicPricingRules();
   console.log('Enabled rules:', rules.filter(r => r.enabled).length);
   ```

2. Do products meet conditions?
   ```typescript
   // Check stock levels
   const { data: products } = await supabase
     .from('products')
     .select('*, inventory_items(*)');
   ```

3. Are constraints too strict?
   ```typescript
   // Lower minMargin or increase maxDiscount
   await smartPricingEngine.updateDynamicPricingRule('rule-uuid', {
     minMargin: 5, // Lower from 10%
     maxDiscount: 30 // Increase from 25%
   });
   ```

### Problem: Prices are too low

**Solution:**
1. Increase minimum margin
2. Reduce price adjustment percentage
3. Check product cost prices

### Problem: Rules conflict

**Solution:**
- Review rule priorities
- Only highest priority rule applies per product
- Adjust priorities to control which rule wins

## Hindi/English Terms

| English | Hindi | Description |
|---------|-------|-------------|
| High Stock | ज्यादा स्टॉक | Excess inventory |
| Low Stock | कम स्टॉक | Running low |
| Discount | छूट | Price reduction |
| Margin | मुनाफा | Profit percentage |
| Festival Season | त्योहार का मौसम | Peak demand period |
| Monsoon | बरसात | Rainy season |
| Competitor | प्रतिस्पर्धी | Other shops |

## Next Steps

1. ✓ Initialize default rules
2. ✓ Review and customize rules
3. ✓ Preview impact
4. ✓ Apply rules
5. ✓ Monitor results
6. ✓ Adjust based on performance

## Support

For help:
- Check [Full Documentation](./lib/services/ai/DYNAMIC_PRICING_RULES_README.md)
- Review code examples above
- Contact support team

## Related Features

- [Smart Pricing Engine](./SMART_PRICING_QUICK_START.md)
- [Inventory Intelligence](./INVENTORY_INTELLIGENCE_README.md)
- [Competitor Tracking](./SMART_PRICING_ENGINE_README.md#competitor-tracking)
