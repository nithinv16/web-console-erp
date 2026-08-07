# Trend Analysis Service

## Overview

The Trend Analysis Service provides comprehensive period-over-period comparison capabilities for reports, enabling businesses to track performance trends and make data-driven decisions.

**Requirements:** 16.7

## Features

### 1. Multiple Comparison Types

- **Previous Period**: Compare with the immediately preceding period of equal duration
- **Same Period Last Year**: Year-over-year comparison for seasonal analysis
- **Budget**: Compare actual performance against budgeted targets

### 2. Automatic Variance Calculation

- Absolute variance (difference in values)
- Percentage variance (% change)
- Trend direction (up/down/neutral)

### 3. Intelligent Insights

Automatically generates insights based on trend analysis:
- Significant increases or decreases
- Year-over-year growth patterns
- Budget performance (over/under)

## Usage

### Basic Trend Analysis

```typescript
import { trendAnalysisService } from '@/lib/services/reports/trend-analysis'

const result = await trendAnalysisService.analyzeTrends({
  reportId: 'sales-summary',
  companyId: 'company-123',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-01-31'),
  comparisonTypes: ['previous_period', 'same_period_last_year', 'budget'],
  metrics: ['total_sales', 'total_quantity', 'profit_margin']
})

console.log(result.insights)
// ["Total Sales increased by 15.3% compared to previous period"]
```

### API Endpoint

```bash
POST /api/reports/trend-analysis
Content-Type: application/json

{
  "reportId": "sales-summary",
  "companyId": "company-123",
  "startDate": "2024-01-01T00:00:00.000Z",
  "endDate": "2024-01-31T23:59:59.999Z",
  "comparisonTypes": ["previous_period", "same_period_last_year"],
  "metrics": ["total_sales", "order_count", "average_order_value"]
}
```

### React Component

```tsx
import TrendAnalysis from '@/components/reports/TrendAnalysis'

function SalesReport() {
  return (
    <TrendAnalysis
      reportId="sales-summary"
      companyId="company-123"
      startDate={new Date('2024-01-01')}
      endDate={new Date('2024-01-31')}
      metrics={['total_sales', 'order_count', 'average_order_value']}
    />
  )
}
```

## Response Format

```typescript
{
  current: {
    period: 'current',
    startDate: Date,
    endDate: Date,
    metrics: {
      total_sales: 1500000,
      order_count: 450,
      average_order_value: 3333.33
    }
  },
  comparisons: [
    {
      type: 'previous_period',
      data: {
        period: 'previous_period',
        startDate: Date,
        endDate: Date,
        metrics: {
          total_sales: 1300000,
          order_count: 420,
          average_order_value: 3095.24
        }
      },
      variance: {
        total_sales: {
          absolute: 200000,
          percentage: 15.38,
          trend: 'up'
        },
        order_count: {
          absolute: 30,
          percentage: 7.14,
          trend: 'up'
        },
        average_order_value: {
          absolute: 238.09,
          percentage: 7.69,
          trend: 'up'
        }
      }
    }
  ],
  insights: [
    "Total Sales increased by 15.4% compared to previous period",
    "Order Count grew 7.1% compared to previous period",
    "Average Order Value increased by 7.7% compared to previous period"
  ]
}
```

## Period Calculation Logic

### Previous Period

The previous period is calculated by:
1. Determining the duration of the current period
2. Moving back by that duration
3. Example: Jan 1-31 → Previous period is Dec 1-31

### Same Period Last Year

The same period last year is calculated by:
1. Subtracting exactly 1 year from both start and end dates
2. Example: Jan 1-31, 2024 → Jan 1-31, 2023

### Budget Comparison

Budget data is fetched from the `budgets` table for the specified period and metrics.

## Supported Metrics

Common metrics include:
- `total_sales` - Total sales amount
- `total_quantity` - Total quantity sold
- `order_count` - Number of orders
- `average_order_value` - Average value per order
- `profit_margin` - Profit margin percentage
- `customer_count` - Number of unique customers
- `revenue` - Total revenue
- `cost` - Total cost

## Trend Indicators

- **Up (↑)**: Metric increased by more than 0.5%
- **Down (↓)**: Metric decreased by more than 0.5%
- **Neutral (→)**: Metric changed by less than 0.5%

## Integration with Reports

The trend analysis service integrates with existing reports:

1. **Sales Reports**: Compare sales performance across periods
2. **Purchase Reports**: Track procurement trends
3. **Inventory Reports**: Monitor stock movement patterns
4. **Financial Reports**: Analyze revenue and expense trends
5. **Customer Reports**: Track customer acquisition and retention

## Database Requirements

### Budgets Table

```sql
CREATE TABLE budgets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id),
  metric_name TEXT NOT NULL,
  budgeted_amount DECIMAL(15, 2) NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_budgets_company_period 
ON budgets(company_id, period_start, period_end);
```

## Best Practices

1. **Choose Appropriate Comparison Types**
   - Use previous period for short-term trends
   - Use same period last year for seasonal businesses
   - Use budget for performance tracking

2. **Select Relevant Metrics**
   - Focus on 3-5 key metrics per analysis
   - Ensure metrics are meaningful for comparison

3. **Consider Seasonality**
   - Year-over-year comparisons account for seasonal variations
   - Previous period may not be suitable for seasonal businesses

4. **Budget Accuracy**
   - Ensure budget data is up-to-date
   - Review budget vs actual regularly

## Error Handling

The service handles various error scenarios:
- Missing or invalid date ranges
- No data available for comparison periods
- Missing budget data (returns empty comparison)
- Database connection errors

## Performance Considerations

- Trend analysis queries are optimized with appropriate indexes
- Large date ranges may take longer to process
- Consider caching results for frequently accessed periods

## Future Enhancements

- Multi-year trend analysis
- Forecasting based on historical trends
- Anomaly detection
- Custom comparison periods
- Trend visualization charts
