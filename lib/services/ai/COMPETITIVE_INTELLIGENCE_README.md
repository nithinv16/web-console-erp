# Competitive Intelligence Service

## Overview

The Competitive Intelligence Service provides market analysis, trend identification, and competitive benchmarking capabilities for Indian MSMEs. It helps businesses identify opportunities, understand market dynamics, and make data-driven strategic decisions.

## Features

### 1. Trend Analysis (Requirement 14.1, 14.2)

- **Emerging Category Detection**: Identifies product categories with >30% growth
- **Declining Segment Analysis**: Flags categories with negative growth trends
- **Growth Pattern Detection**: Analyzes sales patterns to identify opportunities
- **Seasonal Opportunity Identification**: Detects peak sales periods for planning

### 2. Benchmarking System (Requirement 14.3)

- **Industry Comparison**: Compare your metrics against MSME industry averages
- **Percentile Rankings**: See where you stand (Top 10%, Top 25%, etc.)
- **Performance Gap Analysis**: Identify areas needing improvement
- **Actionable Recommendations**: Get specific advice to improve performance

### 3. Market Opportunity Identifier (Requirement 14.4, 14.5)

- **Underserved Segments**: Find customer segments with low penetration
- **Geographic Expansion**: Identify promising regions for expansion
- **New Product Categories**: Discover complementary product opportunities
- **Cross-Sell Opportunities**: Identify products frequently bought together

## Usage Examples

### Identify Emerging Trends

```typescript
import { competitiveIntelligence } from '@/lib/services/ai/competitive-intelligence';

// Analyze sales data to find trends
const salesData = await getSalesHistory(); // Your sales data
const trends = await competitiveIntelligence.identifyEmergingTrends(
  salesData,
  'monthly'
);

// Display emerging categories
const emergingCategories = trends.filter(t => t.trend === 'emerging');
console.log('Emerging Categories:', emergingCategories);
```

### Benchmark Performance

```typescript
// Compare your metrics with industry
const yourMetrics = {
  gross_margin: 28,
  inventory_turnover: 7,
  revenue_per_customer: 65000,
  customer_retention_rate: 75,
  average_order_value: 6500
};

const benchmarks = await competitiveIntelligence.benchmarkPerformance(
  'retail',
  'Maharashtra',
  yourMetrics
);

// Show percentile rankings
benchmarks.forEach(b => {
  console.log(`${b.metric}: ${b.percentile}th percentile`);
  console.log(`Recommendation: ${b.recommendation}`);
});
```


### Identify Geographic Opportunities

```typescript
// Find new regions to expand into
const currentRegions = ['Maharashtra', 'Gujarat'];
const opportunities = await competitiveIntelligence.identifyGeographicOpportunities(
  salesData,
  currentRegions
);

// Display top 3 opportunities
opportunities.slice(0, 3).forEach(opp => {
  console.log(`${opp.state}: ₹${opp.opportunity.toLocaleString('en-IN')} opportunity`);
  console.log(`Competition: ${opp.competition}`);
  console.log(`Recommendations:`, opp.recommendations);
});
```

### Generate Market Insights

```typescript
// Get comprehensive market insights
const insights = await competitiveIntelligence.generateOpportunityInsights(
  salesData,
  'wholesale',
  'Maharashtra'
);

// Display actionable insights
insights
  .filter(i => i.actionable)
  .forEach(insight => {
    console.log(`${insight.title}`);
    console.log(`Impact: ₹${insight.impact.toLocaleString('en-IN')}`);
    console.log(`Action: ${insight.recommendedAction}`);
  });
```

### Identify Underserved Segments

```typescript
// Find customer segments with growth potential
const segments = await competitiveIntelligence.identifyUnderservedSegments(
  salesData,
  'Maharashtra'
);

// Display segments with <30% penetration
segments.forEach(seg => {
  console.log(`${seg.segmentName}`);
  console.log(`Current Penetration: ${seg.penetration.toFixed(1)}%`);
  console.log(`Opportunity: ₹${seg.opportunity.toLocaleString('en-IN')}`);
});
```

### Suggest New Product Categories

```typescript
// Get product category expansion suggestions
const suggestions = await competitiveIntelligence.suggestNewProductCategories(
  salesData,
  'grocery'
);

suggestions.forEach(suggestion => {
  console.log(`${suggestion.title}`);
  console.log(`Estimated Revenue: ₹${suggestion.impact.toLocaleString('en-IN')}`);
  console.log(`Confidence: ${suggestion.confidence}%`);
  console.log(`Action: ${suggestion.recommendedAction}`);
});
```

## Data Models

### MarketInsight

```typescript
interface MarketInsight {
  type: 'emerging_category' | 'declining_segment' | 'pricing_trend' | 'opportunity';
  title: string;
  description: string;
  impact: number; // Potential revenue impact in INR
  confidence: number; // 0-100
  actionable: boolean;
  recommendedAction?: string;
  data?: Record<string, any>;
  createdAt: Date;
}
```

### TrendAnalysis

```typescript
interface TrendAnalysis {
  category: string;
  trend: 'emerging' | 'growing' | 'stable' | 'declining';
  growthRate: number; // Percentage
  currentVolume: number;
  projectedVolume: number;
  timeframe: string;
  confidence: number;
  factors: string[];
}
```

### BenchmarkData

```typescript
interface BenchmarkData {
  metric: string;
  yourValue: number;
  industryAverage: number;
  topPerformers: number;
  percentile: number; // 0-100
  gap: number;
  recommendation: string;
}
```


## Key Metrics Tracked

### Performance Metrics

1. **Gross Margin**: Profit as percentage of revenue
2. **Inventory Turnover**: How many times inventory is sold per year
3. **Revenue per Customer**: Average revenue generated per customer
4. **Customer Retention Rate**: Percentage of customers who return
5. **Average Order Value**: Average transaction size

### Trend Indicators

- **Growth Rate**: Percentage change in sales volume
- **Market Share**: Your position relative to competitors
- **Price Position**: Whether you're above/below market average
- **Category Performance**: Revenue and profit by product category

## Industry Benchmarks (Indian MSME)

### Retail Sector

- **Gross Margin**: 25% (average), 35% (top performers)
- **Inventory Turnover**: 6x/year (average), 10x/year (top performers)
- **Revenue per Customer**: ₹50,000 (average), ₹1,00,000 (top performers)
- **Customer Retention**: 70% (average), 85% (top performers)

### Wholesale Sector

- **Gross Margin**: 15% (average), 25% (top performers)
- **Inventory Turnover**: 8x/year (average), 12x/year (top performers)
- **Revenue per Customer**: ₹2,00,000 (average), ₹5,00,000 (top performers)
- **Customer Retention**: 75% (average), 90% (top performers)

## Configuration

### Trend Detection Thresholds

```typescript
// Emerging category threshold
GROWTH_THRESHOLD_EMERGING = 0.30; // 30% growth

// Declining category threshold
GROWTH_THRESHOLD_DECLINING = -0.10; // -10% growth

// Minimum data points for analysis
MIN_DATA_POINTS = 30; // 30 days of data
```

### Confidence Calculation

Confidence scores are calculated based on:
- **Data Points**: More data = higher confidence (max 50 points)
- **Consistency**: Lower variance in growth rates = higher confidence (max 50 points)

## Integration with Other Services

### Business Intelligence Dashboard

```typescript
import { competitiveIntelligence } from '@/lib/services/ai/competitive-intelligence';
import { businessIntelligence } from '@/lib/services/ai/business-intelligence';

// Combine insights from both services
const marketInsights = await competitiveIntelligence.generateOpportunityInsights(
  salesData,
  'retail',
  'Maharashtra'
);

const businessInsights = await businessIntelligence.generateInsights('monthly');

// Display all insights together
const allInsights = [...marketInsights, ...businessInsights];
```

### Smart Pricing Engine

```typescript
import { competitiveIntelligence } from '@/lib/services/ai/competitive-intelligence';
import { smartPricingEngine } from '@/lib/services/ai/smart-pricing-engine';

// Use competitor pricing trends for pricing decisions
const pricingTrend = await competitiveIntelligence.trackCompetitorPricing(
  'Electronics',
  competitorPrices
);

// Adjust your prices based on market position
if (pricingTrend.yourPosition === 'above_market') {
  // Consider price reduction
  const newPrice = await smartPricingEngine.recommendPrice(productId, 'b2c');
}
```

## Error Handling

The service includes comprehensive error handling:

```typescript
try {
  const trends = await competitiveIntelligence.identifyEmergingTrends(salesData);
} catch (error) {
  // Service logs errors and returns empty array
  console.error('Trend analysis failed:', error.message);
}
```

All methods return safe defaults on error:
- Arrays return `[]`
- Objects return empty objects with required fields
- Errors are logged for debugging

## Performance Considerations

- **Data Volume**: Optimized for up to 100,000 sales records
- **Response Time**: Typical analysis completes in <2 seconds
- **Memory Usage**: Efficient aggregation algorithms minimize memory footprint
- **Caching**: Results can be cached for 24 hours for frequently accessed data

## Future Enhancements

1. **Real-time Competitor Tracking**: Automated web scraping for competitor prices
2. **AI-Powered Predictions**: ML models for more accurate trend forecasting
3. **Social Media Integration**: Sentiment analysis from social platforms
4. **Market News Integration**: Incorporate industry news and events
5. **Collaborative Filtering**: Learn from similar businesses' success patterns

## Support

For issues or questions:
- Check the main AI services documentation
- Review error logs in the base AI service
- Contact the development team

## Related Services

- **Business Intelligence**: Overall business insights and analytics
- **Smart Pricing Engine**: Dynamic pricing recommendations
- **Inventory Intelligence**: Demand forecasting and stock optimization
- **Supply Chain Optimizer**: Supplier and logistics optimization
