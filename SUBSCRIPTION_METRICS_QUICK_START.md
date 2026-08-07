# Subscription Metrics - Quick Start Guide

## Overview

The Subscription Metrics feature provides comprehensive tracking and analysis of subscription business KPIs including:
- **MRR (Monthly Recurring Revenue)**: Normalized monthly revenue from all active subscriptions
- **ARR (Annual Recurring Revenue)**: Annualized recurring revenue (MRR × 12)
- **Churn Rate**: Percentage of customers who cancelled in a period
- **Customer Lifetime Value (CLV)**: Predicted total revenue from a customer
- **MRR Breakdown**: New, expansion, contraction, and churned MRR
- **Cohort Analysis**: Customer retention by signup cohort

## Features

### 1. Real-time Metrics Dashboard
- Current MRR, ARR, active subscriptions, and churn rate
- Growth rate compared to previous period
- Visual trend charts and breakdowns

### 2. MRR Tracking
- Daily MRR calculation with automatic normalization
- 12-month trend visualization
- MRR breakdown by type (new, expansion, contraction, churned)

### 3. Churn Analysis
- Customer churn rate calculation
- Revenue churn tracking
- Retention rate monitoring
- Period-over-period comparison

### 4. Customer Lifetime Value
- Individual customer CLV calculation
- Average CLV across all customers
- Churn probability scoring
- Top customers by lifetime value

### 5. Cohort Analysis
- Retention tracking by signup month
- 12-month retention curves
- Cohort comparison

## API Endpoints

### Get Current Metrics
```bash
GET /api/subscriptions/metrics?type=current
```

Response:
```json
{
  "metric_date": "2024-01-15",
  "mrr": 150000,
  "arr": 1800000,
  "active_subscriptions": 45,
  "new_subscriptions": 5,
  "cancelled_subscriptions": 2,
  "churn_rate": 4.44,
  "avg_customer_lifetime_value": 250000,
  "growth_rate": 8.5,
  "retention_rate": 95.56
}
```

### Get MRR Trend
```bash
GET /api/subscriptions/metrics?type=trend&months=12
```

Response:
```json
[
  {
    "date": "2024-01-01",
    "mrr": 150000,
    "arr": 1800000
  },
  ...
]
```

### Get MRR Breakdown
```bash
GET /api/subscriptions/metrics?type=breakdown&month=2024-01-01
```

Response:
```json
{
  "date": "Jan 2024",
  "new_mrr": 25000,
  "expansion_mrr": 5000,
  "contraction_mrr": 2000,
  "churned_mrr": 8000,
  "net_new_mrr": 20000,
  "total_mrr": 150000
}
```

### Get Churn Analysis
```bash
GET /api/subscriptions/metrics?type=churn&period=month
```

Response:
```json
{
  "period": "Jan 01, 2024 - Jan 31, 2024",
  "total_customers_start": 45,
  "new_customers": 5,
  "churned_customers": 2,
  "total_customers_end": 48,
  "churn_rate": 4.44,
  "retention_rate": 95.56,
  "revenue_churn": 8000
}
```

### Get Customer Lifetime Values
```bash
GET /api/subscriptions/metrics?type=clv
```

Response:
```json
[
  {
    "customer_id": "uuid",
    "customer_name": "ABC Corp",
    "total_revenue": 120000,
    "subscription_months": 12,
    "avg_monthly_revenue": 10000,
    "lifetime_value": 240000,
    "churn_probability": 0.1
  },
  ...
]
```

### Get Cohort Analysis
```bash
GET /api/subscriptions/metrics?type=cohort&cohort_month=2023-06-01
```

Response:
```json
{
  "cohort_month": "Jun 2023",
  "initial_customers": 10,
  "retention_by_month": [
    {
      "month": 1,
      "retained": 9,
      "retention_rate": 90
    },
    ...
  ]
}
```

## Usage Examples

### Calculate Daily Metrics (Automated)
```typescript
import { subscriptionMetricsService } from '@/lib/services/subscription-metrics';

// Run this daily via cron job
const metrics = await subscriptionMetricsService.calculateDailyMetrics(companyId);
console.log(`MRR: ${metrics.mrr}, Churn: ${metrics.churn_rate}%`);
```

### Get MRR Trend
```typescript
const trend = await subscriptionMetricsService.getMRRTrend(companyId, 12);
// Returns 12 months of MRR data
```

### Analyze Churn
```typescript
const churnAnalysis = await subscriptionMetricsService.analyzeChurn(
  companyId,
  new Date('2024-01-01'),
  new Date('2024-01-31')
);
console.log(`Churn Rate: ${churnAnalysis.churn_rate}%`);
```

### Calculate Customer Lifetime Values
```typescript
const clvs = await subscriptionMetricsService.calculateCustomerLifetimeValues(companyId);
// Returns CLV for all customers, sorted by lifetime value
```

## Dashboard Access

Navigate to `/subscriptions/metrics` to view the comprehensive metrics dashboard with:
- Key metric cards (MRR, ARR, Active Subscriptions, Churn Rate)
- MRR trend chart (12 months)
- MRR breakdown visualization
- Churn analysis table
- Top customers by CLV

## Automated Calculations

### Daily Metrics Calculation
Set up a cron job to calculate metrics daily:

```typescript
// In your cron job handler
import { subscriptionMetricsService } from '@/lib/services/subscription-metrics';

export async function calculateDailyMetrics() {
  const companies = await getAllCompanies();
  
  for (const company of companies) {
    await subscriptionMetricsService.calculateDailyMetrics(company.id);
  }
}
```

### Recommended Schedule
- **Daily**: Calculate current metrics (MRR, churn, active subscriptions)
- **Weekly**: Generate cohort analysis reports
- **Monthly**: Calculate detailed MRR breakdown and CLV updates

## Key Metrics Explained

### MRR (Monthly Recurring Revenue)
- Normalized monthly revenue from all active subscriptions
- Quarterly subscriptions: price / 3
- Annual subscriptions: price / 12
- Excludes one-time charges and usage-based fees

### Churn Rate
```
Churn Rate = (Cancelled Customers / Total Customers at Start) × 100
```

### Customer Lifetime Value (CLV)
```
CLV = Average Monthly Revenue × Average Customer Lifespan
```

### MRR Breakdown Components
- **New MRR**: Revenue from new subscriptions
- **Expansion MRR**: Revenue from upgrades
- **Contraction MRR**: Revenue lost from downgrades
- **Churned MRR**: Revenue lost from cancellations
- **Net New MRR**: New + Expansion - Contraction - Churned

## Best Practices

1. **Monitor Churn Rate**: Keep below 5% monthly for healthy SaaS business
2. **Track MRR Growth**: Aim for 10-20% month-over-month growth
3. **Focus on CLV**: Prioritize high-CLV customers for retention
4. **Analyze Cohorts**: Identify which cohorts have best retention
5. **Reduce Revenue Churn**: Focus on preventing downgrades and cancellations

## Troubleshooting

### Metrics Not Updating
- Ensure daily cron job is running
- Check subscription status is correctly set
- Verify plan prices are properly configured

### Incorrect MRR Calculation
- Verify billing_cycle is set correctly (monthly/quarterly/annual)
- Check that plan prices are in correct currency
- Ensure subscription status is 'active' for active subscriptions

### High Churn Rate
- Review cancellation reasons
- Analyze churned customer characteristics
- Implement retention campaigns for at-risk customers

## Integration with Other Features

- **Subscription Billing**: Metrics calculated from subscription data
- **Payment Reminders**: Target customers with high CLV for proactive engagement
- **Reporting**: Export metrics for executive dashboards
- **Analytics**: Use metrics for business intelligence and forecasting

## Requirements Validation

This implementation satisfies **Requirement 18.6**:
- ✅ Calculate MRR (Monthly Recurring Revenue)
- ✅ Track churn rate
- ✅ Calculate customer lifetime value
- ✅ Provide comprehensive metrics dashboard
- ✅ Support historical trend analysis
- ✅ Enable cohort analysis

## Next Steps

1. Set up automated daily metrics calculation
2. Configure alerts for high churn rates
3. Integrate metrics into executive dashboards
4. Use CLV data for customer segmentation
5. Implement predictive churn models based on metrics
