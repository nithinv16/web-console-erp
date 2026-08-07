# Smart Pricing Engine - Quick Start Guide

## Overview

The Smart Pricing Engine helps Indian MSMEs optimize their product pricing using AI-powered recommendations. It analyzes costs, competition, demand, and inventory to suggest the best prices for maximum profitability.

## Key Features

✅ **Intelligent Price Recommendations** - Get optimal prices based on multiple factors  
✅ **Dynamic Pricing Rules** - Automatically adjust prices based on stock and season  
✅ **Promotional Pricing** - Calculate discounts that drive sales while maintaining profit  
✅ **Competitor Tracking** - Monitor competitor prices and stay competitive  
✅ **Multi-Channel Pricing** - Different prices for B2B, B2C, online, and retail  

## Quick Setup (5 Minutes)

### Step 1: Database Setup

Run the migration to create the competitor_prices table:

```sql
-- Create competitor prices table
CREATE TABLE IF NOT EXISTS competitor_prices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  competitor_name TEXT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  source TEXT CHECK (source IN ('manual', 'automated')),
  url TEXT,
  recorded_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_competitor_prices_product ON competitor_prices(product_id);
CREATE INDEX IF NOT EXISTS idx_competitor_prices_date ON competitor_prices(recorded_at);
```

### Step 2: Import the Service

```typescript
import { smartPricingEngine } from '@/lib/services/ai';
```

### Step 3: Get Your First Pricing Recommendation

```typescript
// Get pricing recommendation for a product
const recommendation = await smartPricingEngine.recommendPrice(
  'your-product-id',
  'b2c' // or 'b2b' for wholesale
);

console.log(`Recommended Price: ₹${recommendation.recommendedPrice}`);
console.log(`Expected Margin: ${recommendation.expectedMargin}%`);
```

## Common Use Cases

### 1. Get Pricing Recommendation

**When to use**: Before setting or updating product prices

```typescript
const recommendation = await smartPricingEngine.recommendPrice(productId, 'b2c');

// Show to user
alert(`Recommended Price: ₹${recommendation.recommendedPrice}
Current Price: ₹${recommendation.currentPrice}
Min Price: ₹${recommendation.minPrice}
Max Price: ₹${recommendation.maxPrice}
Expected Margin: ${recommendation.expectedMargin}%

Reasoning: ${recommendation.reasoning}`);
```

### 2. Set Up Dynamic Pricing Rules

**When to use**: To automatically adjust prices based on conditions

```typescript
// Define your pricing rules
const rules = [
  {
    id: 'clearance-sale',
    name: 'High Stock Clearance',
    condition: 'high_stock',
    priceAdjustment: -15, // 15% discount
    maxDiscount: 30,
    minMargin: 10,
    enabled: true,
    priority: 1
  },
  {
    id: 'festival-premium',
    name: 'Festival Season Premium',
    condition: 'seasonal_peak',
    priceAdjustment: 10, // 10% increase
    maxDiscount: 0,
    minMargin: 20,
    enabled: true,
    priority: 2
  }
];

// Apply rules
const updates = await smartPricingEngine.applyDynamicPricing(rules);

// Update product prices in database
for (const update of updates) {
  await updateProductPrice(update.productId, update.newPrice);
  console.log(`Updated ${update.productId}: ₹${update.oldPrice} → ₹${update.newPrice}`);
}
```

### 3. Plan a Promotional Sale

**When to use**: To clear inventory or boost sales

```typescript
// Calculate promotional pricing to sell 100 units
const promotion = await smartPricingEngine.calculatePromotionalPricing(
  productId,
  100 // target quantity to sell
);

if (promotion.profitabilityCheck) {
  console.log(`
    Promotional Sale Plan:
    Original Price: ₹${promotion.originalPrice}
    Sale Price: ₹${promotion.promotionalPrice}
    Discount: ${promotion.discountPercentage}%
    Expected Sales Increase: ${promotion.expectedSalesIncrease}%
    Revenue Impact: ₹${promotion.expectedRevenueImpact}
    Duration: ${promotion.startDate} to ${promotion.endDate}
  `);
} else {
  console.log('Promotion would not be profitable at this discount level');
}
```

### 4. Track Competitor Prices

**When to use**: To stay competitive in the market

```typescript
// Add competitor price (do this regularly)
await smartPricingEngine.addCompetitorPrice({
  productId: 'your-product-id',
  competitorName: 'Big Bazaar',
  price: 499,
  source: 'manual',
  url: 'https://bigbazaar.com/product'
});

// Get competitive insights
const insights = await smartPricingEngine.generateCompetitiveInsights(productId);

console.log(`
  Your Market Position: ${insights.position}
  Price Gap: ${insights.priceGap}%
  Recommendation: ${insights.recommendation}
`);

// Track trends over time
const trends = await smartPricingEngine.trackCompetitorTrends(productId);
console.log(`
  Average Competitor Price: ₹${trends.averagePrice}
  Price Range: ₹${trends.minPrice} - ₹${trends.maxPrice}
  Trend: ${trends.trend}
`);
```

### 5. Analyze Product Pricing

**When to use**: For comprehensive pricing review

```typescript
const analysis = await smartPricingEngine.analyzePricing(productId);

console.log(`
  Product Pricing Analysis:
  Cost: ₹${analysis.costPrice}
  Current Price: ₹${analysis.currentPrice}
  Margin: ${analysis.currentMargin}%
  Market Position: ${analysis.marketPosition}
  Stock Level: ${analysis.stockLevel}
  
  Recommendations:
  ${analysis.recommendations.map(r => `  • ${r}`).join('\n')}
`);
```

### 6. Find Pricing Opportunities

**When to use**: To identify products that need price adjustments

```typescript
// Find opportunities in electronics category
const opportunities = await smartPricingEngine.identifyPricingOpportunities('electronics');

console.log(`Found ${opportunities.length} pricing opportunities:`);
opportunities.forEach(opp => {
  console.log(`
    ${opp.productName}
    Opportunity: ${opp.opportunity}
    Potential Revenue Impact: ₹${opp.potentialImpact.toFixed(2)}
  `);
});
```

## Pricing Strategy Tips

### For Retailers (B2C)

1. **Monitor Competitors Weekly**
   - Add competitor prices every week
   - Focus on 3-5 direct competitors
   - Track both online and offline prices

2. **Use Seasonal Rules**
   - Enable festival premium pricing (Diwali, Eid, etc.)
   - Offer monsoon discounts for slow-moving items
   - Plan clearance sales before new stock arrives

3. **Maintain Healthy Margins**
   - Set minimum margin at 15-20% for B2C
   - Factor in all costs (rent, staff, utilities)
   - Don't compete only on price

### For Wholesalers (B2B)

1. **Volume-Based Pricing**
   - Offer tiered discounts for bulk orders
   - 10% off for 10-49 units
   - 15% off for 50-99 units
   - 20% off for 100+ units

2. **Relationship Pricing**
   - Better prices for regular customers
   - Early payment discounts (2/10 net 30)
   - Loyalty rewards for high-value customers

3. **Competitive Positioning**
   - Stay within 5-10% of market average
   - Highlight value-adds (delivery, credit terms)
   - Don't be the cheapest or most expensive

## Integration Examples

### In Product Form Component

```typescript
// components/products/ProductForm.tsx
import { smartPricingEngine } from '@/lib/services/ai';

function ProductForm() {
  const [product, setProduct] = useState({});
  const [recommendation, setRecommendation] = useState(null);

  const getPriceRecommendation = async () => {
    if (product.id) {
      const rec = await smartPricingEngine.recommendPrice(product.id, 'b2c');
      setRecommendation(rec);
    }
  };

  return (
    <div>
      <input 
        type="number" 
        value={product.selling_price}
        onChange={(e) => setProduct({...product, selling_price: e.target.value})}
      />
      
      <button onClick={getPriceRecommendation}>
        Get AI Recommendation
      </button>

      {recommendation && (
        <div className="recommendation">
          <p>Recommended: ₹{recommendation.recommendedPrice}</p>
          <p>Margin: {recommendation.expectedMargin}%</p>
          <p>{recommendation.reasoning}</p>
        </div>
      )}
    </div>
  );
}
```

### In Pricing Dashboard

```typescript
// app/pricing/dashboard/page.tsx
import { smartPricingEngine } from '@/lib/services/ai';

export default async function PricingDashboard() {
  // Find pricing opportunities
  const opportunities = await smartPricingEngine.identifyPricingOpportunities();

  return (
    <div>
      <h1>Pricing Opportunities</h1>
      {opportunities.map(opp => (
        <div key={opp.productId} className="opportunity-card">
          <h3>{opp.productName}</h3>
          <p>{opp.opportunity}</p>
          <p>Potential Impact: ₹{opp.potentialImpact.toFixed(2)}</p>
          <button>Apply Recommendation</button>
        </div>
      ))}
    </div>
  );
}
```

### Scheduled Price Updates

```typescript
// lib/jobs/update-prices.ts
import { smartPricingEngine } from '@/lib/services/ai';

export async function scheduledPriceUpdate() {
  // Define your dynamic pricing rules
  const rules = [
    {
      id: 'high-stock',
      name: 'High Stock Discount',
      condition: 'high_stock',
      priceAdjustment: -10,
      maxDiscount: 25,
      minMargin: 10,
      enabled: true,
      priority: 1
    }
  ];

  // Apply rules
  const updates = await smartPricingEngine.applyDynamicPricing(rules);

  // Update prices in database
  for (const update of updates) {
    await updateProductPrice(update.productId, update.newPrice);
    
    // Log the change
    await logPriceChange({
      productId: update.productId,
      oldPrice: update.oldPrice,
      newPrice: update.newPrice,
      reason: update.reason,
      timestamp: new Date()
    });
  }

  console.log(`Updated ${updates.length} product prices`);
}

// Run daily at 2 AM
// Add to your cron job or scheduler
```

## Troubleshooting

### Issue: "Product not found"
**Solution**: Ensure the product ID exists in the products table

### Issue: No competitor prices available
**Solution**: Add competitor prices manually using `addCompetitorPrice()`

### Issue: Recommendations seem off
**Solution**: 
- Check if cost_price is set correctly
- Verify inventory levels are accurate
- Add more competitor price data
- Review historical sales data

### Issue: Dynamic rules not applying
**Solution**:
- Check if rules are enabled
- Verify rule conditions match product state
- Ensure minMargin and maxDiscount constraints are reasonable

## Next Steps

1. ✅ Set up database table
2. ✅ Get first pricing recommendation
3. ✅ Add competitor prices
4. ✅ Create dynamic pricing rules
5. ✅ Plan promotional campaigns
6. ✅ Monitor pricing performance

## Support & Documentation

- **Full Documentation**: `lib/services/ai/SMART_PRICING_ENGINE_README.md`
- **Requirements**: See requirements 6.1-6.6 in `.kiro/specs/ai-integration/requirements.md`
- **Design Details**: See `.kiro/specs/ai-integration/design.md`

## Tips for Success

💡 **Start Simple**: Begin with basic recommendations, then add rules gradually  
💡 **Monitor Results**: Track sales and margins after price changes  
💡 **Stay Competitive**: Update competitor prices regularly  
💡 **Protect Margins**: Always set minimum margin constraints  
💡 **Test First**: Try price changes on a few products before bulk updates  

Happy Pricing! 🎯
