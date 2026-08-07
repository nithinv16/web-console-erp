# Trend Analysis - Quick Start Guide

## Overview

Trend Analysis allows you to compare report metrics across different time periods to identify growth patterns, seasonal trends, and performance against budgets.

**Feature:** Task 16.7 - Add trend analysis  
**Requirements:** 16.7

## What's Included

✅ **Previous Period Comparison** - Compare with the immediately preceding period  
✅ **Year-over-Year Comparison** - Compare with same period last year  
✅ **Budget Comparison** - Compare actual vs budgeted performance  
✅ **Automatic Variance Calculation** - Absolute and percentage changes  
✅ **Intelligent Insights** - Auto-generated insights from trends  
✅ **Visual Indicators** - Up/down/neutral trend indicators

## Quick Start

### 1. Using the API

```bash
curl -X POST http://localhost:3000/api/reports/trend-analysis \
  -H "Content-Type: application/json" \
  -d '{
    "reportId": "sales-summary",
    "companyId": "your-company-id",
    "startDate": "2024-01-01T00:00:00.000Z",
    "endDate": "2024-01-31T23:59:59.999Z",
    "comparisonTypes": ["previous_period", "same_period_last_year"],
    "metrics": ["total_sales", "order_count"]
  }'
```

### 2. Using the React Component

```tsx
import TrendAnalysis from '@/components/reports/TrendAnalysis'

export default function SalesReportPage() {
  return (
    <div>
      <h1>Sales Report</h1>
      <TrendAnalysis
        reportId="sales-summary"
        companyId="company-123"
        startDate={new Date('2024-01-01')}
        endDate={new Date('2024-01-31')}
        metrics={['total_sales', 'order_count', 'average_order_value']}
      />
    </div>
  )
}
```

### 3. Using the Service Directly

```typescript
import { trendAnalysisService } from '@/lib/services/reports/trend-analysis'

async function analyzeSalesTrends() {
  const result = await trendAnalysisService.analyzeTrends({
    reportId: 'sales-summary',
    companyId: 'company-123',
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-01-31'),
    comparisonTypes: ['previous_period', 'same_period_last_year', 'budget'],
    metrics: ['total_sales', 'total_quantity', 'profit_margin']
  })
  
  console.log('Current Period:', result.current.metrics)
  console.log('Insights:', result.insights)
  
  result.comparisons.forEach(comparison => {
    console.log(`\n${comparison.type}:`)
    console.log('Metrics:', comparison.data.metrics)
    console.log('Variance:', comparison.variance)
  })
}
```

## Common Use Cases

### 1. Monthly Sales Comparison

Compare current month sales with previous month and same month last year:

```typescript
const januaryTrends = await trendAnalysisService.analyzeTrends({
  reportId: 'sales-summary',
  companyId: 'company-123',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-31'),
  comparisonTypes: ['previous_period', 'same_period_last_year'],
  metrics: ['total_sales', 'order_count', 'average_order_value']
})
```

### 2. Quarterly Performance vs Budget

Compare Q1 actual performance against budget:

```typescript
const q1Performance = await trendAnalysisService.analyzeTrends({
  reportId: 'financial-summary',
  companyId: 'company-123',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-03-31'),
  comparisonTypes: ['budget'],
  metrics: ['revenue', 'expenses', 'profit']
})
```

### 3. Year-over-Year Growth

Analyze annual growth trends:

```typescript
const yearlyGrowth = await trendAnalysisService.analyzeTrends({
  reportId: 'annual-summary',
  companyId: 'company-123',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-12-31'),
  comparisonTypes: ['same_period_last_year'],
  metrics: ['total_sales', 'customer_count', 'market_share']
})
```

## Understanding the Results

### Variance Indicators

- **Positive Percentage (Green ↑)**: Metric increased
- **Negative Percentage (Red ↓)**: Metric decreased
- **Near Zero (Gray →)**: Metric remained stable (< 0.5% change)

### Example Output

```json
{
  "current": {
    "metrics": {
      "total_sales": 1500000
    }
  },
  "comparisons": [
    {
      "type": "previous_period",
      "variance": {
        "total_sales": {
          "absolute": 200000,
          "percentage": 15.38,
          "trend": "up"
        }
      }
    }
  ],
  "insights": [
    "Total Sales increased by 15.4% compared to previous period"
  ]
}
```

**Interpretation**: Sales grew by ₹2,00,000 (15.4%) compared to the previous period.

## Supported Metrics

### Sales Metrics
- `total_sales` - Total sales amount
- `order_count` - Number of orders
- `average_order_value` - Average value per order
- `customer_count` - Unique customers

### Financial Metrics
- `revenue` - Total revenue
- `expenses` - Total expenses
- `profit` - Net profit
- `profit_margin` - Profit margin %

### Inventory Metrics
- `stock_value` - Total stock value
- `stock_turnover` - Inventory turnover rate
- `items_sold` - Total items sold

### Purchase Metrics
- `total_purchases` - Total purchase amount
- `supplier_count` - Number of suppliers
- `average_purchase_value` - Average purchase value

## Tips for Effective Analysis

1. **Choose the Right Comparison**
   - Use **previous period** for immediate trends
   - Use **same period last year** for seasonal businesses
   - Use **budget** for performance tracking

2. **Select Meaningful Metrics**
   - Focus on 3-5 key metrics
   - Ensure metrics align with business goals

3. **Consider Context**
   - Account for external factors (holidays, events)
   - Review multiple comparison types for complete picture

4. **Act on Insights**
   - Investigate significant variances
   - Adjust strategies based on trends
   - Update budgets based on actuals

## Integration with Existing Reports

Trend analysis can be added to any existing report:

```tsx
// In your report page
import TrendAnalysis from '@/components/reports/TrendAnalysis'

<Card>
  <CardHeader title="Sales Report" />
  <CardContent>
    {/* Your existing report content */}
    
    <Divider sx={{ my: 3 }} />
    
    <Typography variant="h6" gutterBottom>
      Trend Analysis
    </Typography>
    <TrendAnalysis
      reportId={reportId}
      companyId={companyId}
      startDate={startDate}
      endDate={endDate}
      metrics={['total_sales', 'order_count']}
    />
  </CardContent>
</Card>
```

## Troubleshooting

### No Data for Comparison Period

If you see "No data available" for a comparison period:
- Ensure data exists for that period in the database
- Check date range calculations
- Verify company_id is correct

### Budget Comparison Not Showing

If budget comparison is empty:
- Ensure budget data is entered in the system
- Check that budget period matches report period
- Verify metric names match between budget and report

### Slow Performance

If trend analysis is slow:
- Reduce the number of metrics
- Ensure database indexes are in place
- Consider caching for frequently accessed periods

## Next Steps

- Explore the [full documentation](lib/services/reports/TREND_ANALYSIS_README.md)
- Set up budgets for budget comparison
- Integrate trend analysis into your reports
- Create custom metrics for your business needs

## Support

For issues or questions:
- Check the [README](lib/services/reports/TREND_ANALYSIS_README.md)
- Review API documentation
- Contact support team
