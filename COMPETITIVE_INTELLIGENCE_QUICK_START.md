# Competitive Intelligence - Quick Start Guide

## Overview

The Competitive Intelligence system helps Indian MSMEs identify market opportunities, benchmark performance, and make data-driven strategic decisions. This guide will help you get started quickly.

## What You Can Do

✅ **Identify Emerging Trends** - Find fast-growing product categories  
✅ **Benchmark Performance** - Compare against industry averages  
✅ **Find New Opportunities** - Discover underserved markets  
✅ **Geographic Expansion** - Identify promising regions  
✅ **Product Suggestions** - Get recommendations for new categories  

## Quick Start (5 Minutes)

### Step 1: Import the Service

```typescript
import { competitiveIntelligence } from '@/lib/services/ai/competitive-intelligence';
```

### Step 2: Analyze Your Trends

```typescript
// Get your sales data (last 90 days minimum)
const salesData = await getSalesHistory();

// Identify emerging trends
const trends = await competitiveIntelligence.identifyEmergingTrends(
  salesData,
  'monthly'
);

// Show emerging categories
console.log('🚀 Emerging Categories:');
trends
  .filter(t => t.trend === 'emerging')
  .forEach(t => {
    console.log(`${t.category}: ${(t.growthRate * 100).toFixed(1)}% growth`);
  });
```

### Step 3: Benchmark Your Performance

```typescript
// Your current metrics
const yourMetrics = {
  gross_margin: 28,
  inventory_turnover: 7,
  revenue_per_customer: 65000
};

// Compare with industry
const benchmarks = await competitiveIntelligence.benchmarkPerformance(
  'retail', // Your business type
  'Maharashtra', // Your region
  yourMetrics
);

// Show your rankings
console.log('📊 Your Performance:');
benchmarks.forEach(b => {
  console.log(`${b.metric}: ${b.percentile}th percentile`);
});
```

### Step 4: Get Actionable Insights

```typescript
// Generate comprehensive insights
const insights = await competitiveIntelligence.generateOpportunityInsights(
  salesData,
  'retail',
  'Maharashtra'
);

// Show top 5 opportunities
console.log('💡 Top Opportunities:');
insights.slice(0, 5).forEach(insight => {
  console.log(`${insight.title}`);
  console.log(`Impact: ₹${insight.impact.toLocaleString('en-IN')}`);
  console.log(`Action: ${insight.recommendedAction}\n`);
});
```

## Common Use Cases

### 1. Monthly Business Review

```typescript
// Run this at the start of each month
async function monthlyReview() {
  const salesData = await getSalesHistory(90); // Last 90 days
  
  // Get trends
  const trends = await competitiveIntelligence.identifyEmergingTrends(
    salesData,
    'monthly'
  );
  
  // Get insights
  const insights = await competitiveIntelligence.detectGrowthPatterns(salesData);
  
  // Generate report
  console.log('📈 Monthly Market Analysis');
  console.log(`Emerging Categories: ${trends.filter(t => t.trend === 'emerging').length}`);
  console.log(`Declining Categories: ${trends.filter(t => t.trend === 'declining').length}`);
  console.log(`Opportunities Found: ${insights.length}`);
  
  return { trends, insights };
}
```

### 2. Expansion Planning

```typescript
// Identify where to expand
async function planExpansion() {
  const salesData = await getSalesHistory();
  const currentRegions = ['Maharashtra', 'Gujarat'];
  
  // Find new regions
  const geoOpportunities = await competitiveIntelligence.identifyGeographicOpportunities(
    salesData,
    currentRegions
  );
  
  // Find new segments
  const segments = await competitiveIntelligence.identifyUnderservedSegments(
    salesData,
    'Maharashtra'
  );
  
  console.log('🗺️ Expansion Opportunities');
  console.log(`New Regions: ${geoOpportunities.length}`);
  console.log(`Underserved Segments: ${segments.length}`);
  
  return { geoOpportunities, segments };
}
```


### 3. Product Portfolio Optimization

```typescript
// Optimize your product mix
async function optimizePortfolio() {
  const salesData = await getSalesHistory();
  
  // Find new categories to add
  const newCategories = await competitiveIntelligence.suggestNewProductCategories(
    salesData,
    'grocery'
  );
  
  // Find cross-sell opportunities
  const insights = await competitiveIntelligence.generateOpportunityInsights(
    salesData,
    'retail',
    'Maharashtra'
  );
  
  const crossSellOpps = insights.filter(i => i.type === 'opportunity');
  
  console.log('🛍️ Product Portfolio Recommendations');
  console.log(`New Categories to Consider: ${newCategories.length}`);
  console.log(`Cross-Sell Opportunities: ${crossSellOpps.length}`);
  
  return { newCategories, crossSellOpps };
}
```

### 4. Performance Gap Analysis

```typescript
// Identify areas needing improvement
async function analyzeGaps() {
  const yourMetrics = {
    gross_margin: 22,
    inventory_turnover: 5,
    revenue_per_customer: 45000,
    customer_retention_rate: 65
  };
  
  // Find performance gaps
  const gaps = await competitiveIntelligence.identifyPerformanceGaps(
    'retail',
    'Maharashtra',
    yourMetrics
  );
  
  console.log('⚠️ Performance Gaps');
  gaps.forEach(gap => {
    console.log(`${gap.title}`);
    console.log(`Action: ${gap.recommendedAction}\n`);
  });
  
  return gaps;
}
```

## Understanding the Results

### Trend Types

- **Emerging** (>30% growth): High-growth categories worth investing in
- **Growing** (10-30% growth): Steady performers to maintain
- **Stable** (-10% to 10%): Mature categories, focus on efficiency
- **Declining** (<-10% growth): Consider clearance or discontinuation

### Percentile Rankings

- **Top 10%** (90-100): Excellent, maintain leadership
- **Top 25%** (75-89): Good, push for top 10%
- **Above Average** (50-74): Solid, room for improvement
- **Below Average** (25-49): Focus area, implement improvements
- **Bottom 25%** (0-24): Critical, urgent action needed

### Confidence Scores

- **80-100%**: High confidence, act on these insights
- **60-79%**: Moderate confidence, validate before acting
- **Below 60%**: Low confidence, gather more data

## Integration Examples

### With Dashboard

```typescript
// app/ai/competitive-intelligence/page.tsx
import { competitiveIntelligence } from '@/lib/services/ai/competitive-intelligence';

export default async function CompetitiveIntelligencePage() {
  const salesData = await getSalesHistory();
  
  const [trends, insights, benchmarks] = await Promise.all([
    competitiveIntelligence.identifyEmergingTrends(salesData, 'monthly'),
    competitiveIntelligence.generateOpportunityInsights(salesData, 'retail', 'Maharashtra'),
    competitiveIntelligence.benchmarkPerformance('retail', 'Maharashtra', yourMetrics)
  ]);
  
  return (
    <div>
      <TrendsChart trends={trends} />
      <InsightsPanel insights={insights} />
      <BenchmarkTable benchmarks={benchmarks} />
    </div>
  );
}
```

### With Notifications

```typescript
// Send alerts for important insights
async function checkAndNotify() {
  const insights = await competitiveIntelligence.generateOpportunityInsights(
    salesData,
    'retail',
    'Maharashtra'
  );
  
  // Alert on high-impact opportunities
  const highImpact = insights.filter(i => i.impact > 100000 && i.confidence > 75);
  
  for (const insight of highImpact) {
    await sendNotification({
      title: insight.title,
      message: insight.description,
      action: insight.recommendedAction
    });
  }
}
```

## Best Practices

### 1. Data Requirements

- **Minimum**: 30 days of sales data
- **Recommended**: 90+ days for accurate trends
- **Ideal**: 12+ months for seasonal patterns

### 2. Update Frequency

- **Trends**: Analyze monthly
- **Benchmarks**: Review quarterly
- **Opportunities**: Check weekly

### 3. Action Planning

1. Review insights weekly
2. Prioritize by impact and confidence
3. Implement top 3 recommendations
4. Track results monthly
5. Adjust strategy based on outcomes

## Troubleshooting

### "Insufficient data for trend analysis"

**Solution**: Ensure you have at least 30 days of sales data

```typescript
const salesData = await getSalesHistory(30); // Minimum 30 days
```

### Low confidence scores

**Solution**: Collect more data or increase time period

```typescript
// Use longer timeframe for better confidence
const trends = await competitiveIntelligence.identifyEmergingTrends(
  salesData,
  'quarterly' // Instead of 'monthly'
);
```

### No opportunities found

**Solution**: Check if you're already performing well or expand search criteria

```typescript
// Try different regions or business types
const insights = await competitiveIntelligence.generateOpportunityInsights(
  salesData,
  'wholesale', // Try different business type
  'All India' // Expand region
);
```

## Next Steps

1. ✅ Run your first trend analysis
2. ✅ Compare your performance with benchmarks
3. ✅ Identify top 3 opportunities
4. ✅ Create action plan for improvements
5. ✅ Set up monthly review process

## Related Features

- **Business Intelligence Dashboard**: Overall business insights
- **Smart Pricing Engine**: Optimize pricing based on market trends
- **Inventory Intelligence**: Forecast demand for emerging categories
- **Supply Chain Optimizer**: Find better suppliers for new products

## Support

For detailed documentation, see:
- `lib/services/ai/COMPETITIVE_INTELLIGENCE_README.md`
- `lib/services/ai/base-ai-service.ts`

For issues:
- Check error logs in browser console
- Review sales data format
- Ensure minimum data requirements are met

---

**Pro Tip**: Run competitive intelligence analysis at the start of each month to stay ahead of market trends and identify opportunities early! 🚀
