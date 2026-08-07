# Working Capital AI Service

## Overview

The Working Capital AI service provides comprehensive AI-powered working capital optimization for Indian MSMEs. It helps businesses manage cash flow, optimize payment timing, accelerate collections, and track key working capital metrics.

## Features

### 1. Cash Flow Forecasting (Requirements 8.1, 8.2)
- **90-day rolling forecasts**: Prophet-inspired time series forecasting
- **Shortfall alerts**: 15-day advance warnings for cash shortfalls
- **Confidence scoring**: Each forecast includes confidence levels
- **Seasonal patterns**: Accounts for Indian business cycles and festivals

### 2. Payment Timing Optimization (Requirements 8.3, 8.4)
- **Optimal payment dates**: Maximize cash retention while maintaining supplier relationships
- **Early payment discounts**: Automatically evaluate 2/10 net 30 type discounts
- **Cash flow integration**: Ensures payments don't cause shortfalls
- **Supplier relationship management**: Balances cost savings with relationship quality

### 3. Collection Acceleration (Requirement 8.5)
- **Priority-based collections**: High/medium/low priority based on amount and aging
- **Action recommendations**: Call, email, WhatsApp, visit, or legal action
- **Collection probability**: ML-based prediction using payment history
- **Early payment incentives**: Suggests discounts to accelerate collections

### 4. Working Capital Metrics (Requirement 8.6)
- **DSO (Days Sales Outstanding)**: Track collection efficiency
- **DPO (Days Payable Outstanding)**: Monitor payment timing
- **Inventory Turnover**: Measure inventory efficiency
- **Cash Conversion Cycle**: Overall working capital efficiency
- **Industry Benchmarks**: Compare against Indian MSME averages

## Usage

### Basic Usage

```typescript
import { workingCapitalAI } from '@/lib/services/ai/working-capital-ai';

// Generate 90-day cash flow forecast
const forecasts = await workingCapitalAI.generateCashFlowForecast('company-id');

// Identify cash shortfalls
const alerts = await workingCapitalAI.identifyCashShortfall('company-id', 100000);

// Optimize payment timing
const paymentSchedule = await workingCapitalAI.recommendPaymentTiming(
  'company-id',
  payables
);

// Get collection recommendations
const collectionActions = await workingCapitalAI.suggestCollectionActions(
  'company-id',
  receivables
);

// Calculate working capital metrics
const metrics = await workingCapitalAI.calculateWorkingCapitalMetrics('company-id');
```


### Cash Flow Forecasting

```typescript
// Generate forecast with custom duration
const forecasts = await workingCapitalAI.generateCashFlowForecast('company-id', 60);

// Each forecast includes:
forecasts.forEach(forecast => {
  console.log(`Date: ${forecast.date}`);
  console.log(`Expected Inflow: ₹${forecast.expectedInflow}`);
  console.log(`Expected Outflow: ₹${forecast.expectedOutflow}`);
  console.log(`Net Cash Flow: ₹${forecast.netCashFlow}`);
  console.log(`Closing Balance: ₹${forecast.closingBalance}`);
  console.log(`Shortfall Risk: ${forecast.shortfallRisk * 100}%`);
  console.log(`Confidence: ${forecast.confidence * 100}%`);
});
```

### Cash Shortfall Alerts

```typescript
// Get alerts for balances below ₹1 lakh
const alerts = await workingCapitalAI.identifyCashShortfall('company-id', 100000);

alerts.forEach(alert => {
  console.log(`Severity: ${alert.severity}`);
  console.log(`Date: ${alert.date}`);
  console.log(`Shortfall Amount: ₹${alert.amount}`);
  console.log(`Days Until: ${alert.daysUntil}`);
  console.log('Recommendations:');
  alert.recommendations.forEach(rec => console.log(`  - ${rec}`));
});
```

### Payment Timing Optimization

```typescript
const payables = [
  {
    id: '1',
    supplierId: 's1',
    supplierName: 'Supplier A',
    amount: 100000,
    dueDate: new Date('2024-12-31'),
    invoiceDate: new Date('2024-12-01'),
    paymentTerms: 30,
    earlyPaymentDiscount: { percentage: 2, days: 10 }
  }
];

const schedules = await workingCapitalAI.recommendPaymentTiming('company-id', payables);

schedules.forEach(schedule => {
  console.log(`Supplier: ${schedule.supplierName}`);
  console.log(`Amount: ₹${schedule.amount}`);
  console.log(`Due Date: ${schedule.dueDate}`);
  console.log(`Recommended Date: ${schedule.recommendedPaymentDate}`);
  console.log(`Reasoning: ${schedule.reasoning}`);
  console.log(`Cash Savings: ₹${schedule.cashSavings}`);
});
```

### Collection Acceleration

```typescript
const receivables = [
  {
    id: '1',
    customerId: 'c1',
    customerName: 'ABC Traders',
    amount: 150000,
    dueDate: new Date('2024-11-30'),
    invoiceDate: new Date('2024-11-01'),
    paymentHistory: [
      { date: new Date('2024-10-15'), amount: 100000, daysLate: 5 }
    ]
  }
];

const actions = await workingCapitalAI.suggestCollectionActions('company-id', receivables);

actions.forEach(action => {
  console.log(`Customer: ${action.customerName}`);
  console.log(`Amount: ₹${action.amount}`);
  console.log(`Days Overdue: ${action.daysOverdue}`);
  console.log(`Priority: ${action.priority}`);
  console.log(`Recommended Action: ${action.recommendedAction}`);
  console.log(`Collection Probability: ${action.collectionProbability * 100}%`);
  console.log(`Reasoning: ${action.reasoning}`);
  if (action.suggestedDiscount) {
    console.log(`Suggested Discount: ${action.suggestedDiscount}%`);
  }
});
```

### Working Capital Metrics

```typescript
const metrics = await workingCapitalAI.calculateWorkingCapitalMetrics('company-id');

console.log('Working Capital Metrics:');
console.log(`DSO: ${metrics.dso} days (Industry: ${metrics.industryBenchmarks.dso} days)`);
console.log(`DPO: ${metrics.dpo} days (Industry: ${metrics.industryBenchmarks.dpo} days)`);
console.log(`Inventory Turnover: ${metrics.inventoryTurnover}x (Industry: ${metrics.industryBenchmarks.inventoryTurnover}x)`);
console.log(`Cash Conversion Cycle: ${metrics.cashConversionCycle} days (Industry: ${metrics.industryBenchmarks.cashConversionCycle} days)`);
console.log(`Working Capital Ratio: ${metrics.workingCapitalRatio}`);
console.log(`Current Ratio: ${metrics.currentRatio}`);
console.log(`Quick Ratio: ${metrics.quickRatio}`);
```

## Key Metrics Explained

### Days Sales Outstanding (DSO)
- **Formula**: Average Receivables / (Annual Sales / 365)
- **Meaning**: Average days to collect payment from customers
- **Target**: Lower is better (faster collections)
- **Indian MSME Average**: 45 days

### Days Payable Outstanding (DPO)
- **Formula**: Average Payables / (Annual Purchases / 365)
- **Meaning**: Average days to pay suppliers
- **Target**: Higher is better (retain cash longer)
- **Indian MSME Average**: 60 days

### Inventory Turnover
- **Formula**: Cost of Goods Sold / Average Inventory
- **Meaning**: How many times inventory is sold per year
- **Target**: Higher is better (less capital tied up)
- **Indian MSME Average**: 6 times per year

### Cash Conversion Cycle (CCC)
- **Formula**: DSO + Days Inventory Outstanding - DPO
- **Meaning**: Days from paying suppliers to collecting from customers
- **Target**: Lower is better (faster cash conversion)
- **Indian MSME Average**: 45 days

## Industry Benchmarks

The service uses the following benchmarks for Indian MSMEs:

| Metric | Retail | Wholesale | Manufacturing | Distribution |
|--------|--------|-----------|---------------|--------------|
| DSO | 30 days | 45 days | 60 days | 45 days |
| DPO | 45 days | 60 days | 75 days | 60 days |
| Inventory Turnover | 8x | 6x | 4x | 10x |
| CCC | 35 days | 45 days | 60 days | 40 days |

## Best Practices

### Cash Flow Management
1. **Monitor daily**: Check forecasts daily for early warning
2. **15-day buffer**: Maintain minimum 15 days of operating expenses
3. **Seasonal planning**: Plan for festival seasons (Diwali, Holi, etc.)
4. **Emergency fund**: Keep 1-2 months of expenses as buffer

### Payment Optimization
1. **Take discounts**: Always evaluate early payment discounts (2/10 net 30)
2. **Pay on time**: Maintain good supplier relationships
3. **Negotiate terms**: Request 45-60 day terms from suppliers
4. **Prioritize critical**: Pay critical suppliers first

### Collection Acceleration
1. **Invoice promptly**: Send invoices within 24 hours
2. **Follow up early**: Start follow-up 5 days before due date
3. **Offer incentives**: 2% discount for payment within 10 days
4. **Escalate systematically**: Email → Call → Visit → Legal

### Working Capital Optimization
1. **Reduce DSO**: Target 30-45 days for most businesses
2. **Extend DPO**: Negotiate 60-90 day terms where possible
3. **Optimize inventory**: Aim for 6-12 turns per year
4. **Monitor CCC**: Target 30-45 days for healthy cash flow

## Error Handling

The service includes comprehensive error handling:

```typescript
try {
  const forecasts = await workingCapitalAI.generateCashFlowForecast('company-id');
} catch (error) {
  console.error('Forecast generation failed:', error);
  // Service returns empty array on error
}
```

All methods return safe defaults on error:
- Arrays return `[]`
- Objects return default values
- Errors are logged for debugging

## Performance Considerations

- **Caching**: Forecasts are cached for 1 hour
- **Batch processing**: Process multiple items in parallel
- **Lazy loading**: Load historical data only when needed
- **Incremental updates**: Update forecasts incrementally

## Future Enhancements

1. **ML-based forecasting**: Implement Prophet or LSTM models
2. **Real-time updates**: WebSocket-based live forecasts
3. **Scenario analysis**: What-if analysis for different scenarios
4. **Integration**: Connect with bank accounts for real-time data
5. **Alerts**: Push notifications for critical events
6. **Reports**: PDF/Excel export of forecasts and metrics

## Related Services

- **Credit Risk AI**: Customer creditworthiness assessment
- **Inventory Intelligence**: Demand forecasting and optimization
- **Supply Chain Optimizer**: Supplier performance and logistics
- **Business Intelligence**: Overall business insights

## Support

For issues or questions:
- Check the Quick Start guide: `WORKING_CAPITAL_OPTIMIZATION_QUICK_START.md`
- Review examples in the codebase
- Contact the development team
