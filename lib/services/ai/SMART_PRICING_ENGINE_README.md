# Smart Pricing Engine Service

## Overview

The Smart Pricing Engine provides AI-powered dynamic pricing recommendations for Indian MSMEs. It analyzes cost, margin, demand, competition, and inventory levels to suggest optimal pricing strategies that maximize profitability while staying competitive.

## Features

### 1. Pricing Recommendations (Requirements 6.1, 6.2)
- **Cost-based pricing**: Ensures minimum margins above cost price
- **Competitor-based pricing**: Analyzes competitor prices to stay competitive
- **Demand-based pricing**: Uses demand elasticity to optimize price points
- **Inventory-based pricing**: Adjusts prices based on stock levels
- **Channel-specific pricing**: Different pricing for B2B, B2C, online, and retail channels

### 2. Dynamic Pricing Rules (Requirements 6.3, 6.4)
- **High stock discounts**: Automatically reduce prices when inventory is high
- **Low stock premiums**: Increase prices when stock is scarce
- **Seasonal adjustments**: Peak season premiums and off-season discounts
- **Competitor response**: Adjust prices when competitors change theirs
- **Margin protection**: Enforce minimum margin constraints
- **Discount limits**: Cap maximum discounts to prevent losses

### 3. Promotional Pricing (Requirement 6.5)
- **Optimal discount calculation**: Calculate discounts needed to achieve target turnover
- **Sales impact prediction**: Estimate sales increase from promotions
- **Revenue impact analysis**: Predict revenue changes from promotional pricing
- **Profitability checks**: Ensure promotions maintain minimum margins
- **Time-bound promotions**: Set start and end dates for promotional pricing

### 4. Competitor Price Tracking (Requirement 6.6)
- **Manual price entry**: Add competitor prices through UI
- **Price trend analysis**: Track competitor pricing trends over time
- **Competitive positioning**: Understand if you're premium, competitive, or discount
- **Price gap analysis**: Calculate percentage difference from competitors
- **Actionable insights**: Get recommendations based on competitive position

## Usage Examples

### Basic Pricing Recommendation

```typescript
import { smartPricingEngine } from '@/lib/services/ai';

// Get pricing recommendation for a product
const recommendation = await smartPricingEngine.recommendPrice(
  'product-id-123',
  'b2c' // or 'b2b'
);

console.log(`Current Price: ₹${recommendation.currentPrice}`);
console.log(`Recommended Price: ₹${recommendation.recommendedPrice}`);
console.log(`Expected Margin: ${recommendation.expectedMargin}%`);
console.log(`Reasoning: ${recommendation.reasoning}`);
```

### Apply Dynamic Pricing Rules

```typescript
// Define pricing rules
const rules: DynamicPricingRule[] = [
  {
    id: 'high-stock-discount',
    name: 'High Stock Clearance',
    condition: 'high_stock',
    priceAdjustment: -10, // 10% discount
    maxDiscount: 25,
    minMargin: 10,
    enabled: true,
    priority: 1
  },
  {
    id: 'low-stock-premium',
    name: 'Low Stock Premium',
    condition: 'low_stock',
    priceAdjustment: 5, // 5% increase
    maxDiscount: 0,
    minMargin: 15,
    enabled: true,
    priority: 2
  }
];

// Apply rules to all products
const updates = await smartPricingEngine.applyDynamicPricing(rules);

console.log(`Updated ${updates.length} product prices`);
updates.forEach(update => {
  console.log(`${update.productId}: ₹${update.oldPrice} → ₹${update.newPrice}`);
  console.log(`Reason: ${update.reason}`);
});
```

### Calculate Promotional Pricing

```typescript
// Calculate promotional pricing to clear 100 units
const promotion = await smartPricingEngine.calculatePromotionalPricing(
  'product-id-123',
  100 // target turnover
);

console.log(`Original Price: ₹${promotion.originalPrice}`);
console.log(`Promotional Price: ₹${promotion.promotionalPrice}`);
console.log(`Discount: ${promotion.discountPercentage}%`);
console.log(`Expected Sales Increase: ${promotion.expectedSalesIncrease}%`);
console.log(`Revenue Impact: ₹${promotion.expectedRevenueImpact}`);
console.log(`Profitable: ${promotion.profitabilityCheck ? 'Yes' : 'No'}`);
```

### Track Competitor Prices

```typescript
// Add competitor price
await smartPricingEngine.addCompetitorPrice({
  productId: 'product-id-123',
  competitorName: 'Competitor A',
  price: 499,
  source: 'manual',
  url: 'https://competitor.com/product'
});

// Get competitive insights
const insights = await smartPricingEngine.generateCompetitiveInsights('product-id-123');

console.log(`Market Position: ${insights.position}`);
console.log(`Price Gap: ${insights.priceGap}%`);
console.log(`Recommendation: ${insights.recommendation}`);

// Track trends
const trends = await smartPricingEngine.trackCompetitorTrends('product-id-123');

console.log(`Average Competitor Price: ₹${trends.averagePrice}`);
console.log(`Price Range: ₹${trends.minPrice} - ₹${trends.maxPrice}`);
console.log(`Trend: ${trends.trend}`);
```

### Comprehensive Pricing Analysis

```typescript
// Get complete pricing analysis
const analysis = await smartPricingEngine.analyzePricing('product-id-123');

console.log(`Cost Price: ₹${analysis.costPrice}`);
console.log(`Current Price: ₹${analysis.currentPrice}`);
console.log(`Current Margin: ${analysis.currentMargin}%`);
console.log(`Market Position: ${analysis.marketPosition}`);
console.log(`Stock Level: ${analysis.stockLevel}`);
console.log(`Recommendations:`);
analysis.recommendations.forEach(rec => console.log(`  - ${rec}`));
```

### Channel-Specific Pricing

```typescript
// Get pricing for different channels
const channelPricing = await smartPricingEngine.calculateChannelPricing('product-id-123');

channelPricing.forEach(channel => {
  console.log(`${channel.channel.toUpperCase()}:`);
  console.log(`  Base Price: ₹${channel.basePrice}`);
  console.log(`  Discount: ${channel.discount}%`);
  console.log(`  Final Price: ₹${channel.finalPrice}`);
  
  if (channel.volumeDiscounts) {
    console.log(`  Volume Discounts:`);
    channel.volumeDiscounts.forEach(vd => {
      console.log(`    ${vd.minQuantity}-${vd.maxQuantity} units: ${vd.discountPercentage}% off`);
    });
  }
});
```

### Identify Pricing Opportunities

```typescript
// Find products with pricing opportunities
const opportunities = await smartPricingEngine.identifyPricingOpportunities('electronics');

console.log(`Found ${opportunities.length} pricing opportunities:`);
opportunities.forEach(opp => {
  console.log(`${opp.productName}:`);
  console.log(`  Opportunity: ${opp.opportunity}`);
  console.log(`  Potential Impact: ₹${opp.potentialImpact.toFixed(2)}`);
});
```

## Pricing Algorithm

The Smart Pricing Engine uses a multi-factor weighted algorithm:

1. **Competitor Pricing (40% weight)**: Analyzes average competitor prices
2. **Demand Elasticity (30% weight)**: Considers price sensitivity
3. **Stock Level (20% weight)**: Adjusts for inventory position
4. **Target Margin (10% weight)**: Ensures profitability goals

### Price Bounds
- **Minimum Price**: Cost + Minimum Margin (10% B2B, 15% B2C)
- **Maximum Price**: Average Competitor Price × 1.15

### Demand Elasticity Calculation
- Uses historical sales data to calculate price-demand relationship
- Formula: Elasticity = (% Change in Quantity) / (% Change in Price)
- Typical values: -1.0 to -2.0 (elastic goods), -0.5 to -1.0 (inelastic goods)

## Dynamic Pricing Rules

### Rule Conditions
1. **high_stock**: Quantity > Reorder Point × 5
2. **low_stock**: Quantity < Reorder Point
3. **seasonal_peak**: October-February (Diwali, Wedding season)
4. **seasonal_low**: June-August (Monsoon season)
5. **competitor_change**: Price difference > 10% from competitors

### Rule Constraints
- **minMargin**: Minimum profit margin percentage
- **maxDiscount**: Maximum discount percentage allowed
- **priority**: Rules are applied in priority order (lower number = higher priority)

## Database Schema

### competitor_prices Table
```sql
CREATE TABLE competitor_prices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID REFERENCES products(id),
  competitor_name TEXT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  source TEXT CHECK (source IN ('manual', 'automated')),
  url TEXT,
  recorded_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_competitor_prices_product ON competitor_prices(product_id);
CREATE INDEX idx_competitor_prices_date ON competitor_prices(recorded_at);
```

## Best Practices

### 1. Regular Price Reviews
- Review pricing recommendations weekly
- Update competitor prices regularly
- Monitor margin trends

### 2. Seasonal Adjustments
- Enable seasonal rules before peak seasons
- Plan promotions for slow seasons
- Track seasonal demand patterns

### 3. Competitor Monitoring
- Add competitor prices at least monthly
- Track 3-5 key competitors
- Focus on direct competitors in your market

### 4. Margin Protection
- Set minimum margins based on business needs
- Review cost prices regularly
- Factor in all costs (GST, shipping, etc.)

### 5. Testing and Validation
- Test price changes on small product sets first
- Monitor sales impact after price changes
- A/B test different pricing strategies

## Integration with Other Services

### Inventory Intelligence
- Uses stock levels for pricing decisions
- Coordinates with reorder point calculations
- Considers demand forecasts

### Sales Analytics
- Analyzes historical sales data
- Calculates demand elasticity
- Tracks pricing effectiveness

### GST Engine
- Ensures prices include GST correctly
- Maintains tax compliance
- Calculates net margins after tax

## Error Handling

The service includes comprehensive error handling:
- Product not found errors
- Insufficient data warnings
- Calculation errors with fallbacks
- Database connection issues

All errors are logged with context for debugging.

## Performance Considerations

- Competitor price queries are limited to last 30 days by default
- Pricing calculations are cached for 1 hour
- Bulk operations process products in batches
- Database queries use appropriate indexes

## Future Enhancements

1. **Machine Learning Models**: Train ML models on historical pricing data
2. **Automated Competitor Tracking**: Web scraping for competitor prices
3. **Real-time Price Optimization**: Dynamic pricing based on real-time demand
4. **Customer Segmentation**: Different pricing for customer segments
5. **Bundle Pricing**: Optimize pricing for product bundles
6. **Geographic Pricing**: Location-based pricing strategies

## Support

For issues or questions:
- Check the error logs in the service
- Review the requirements document (6.1-6.6)
- Consult the design document for architecture details
