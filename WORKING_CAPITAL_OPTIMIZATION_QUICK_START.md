# Working Capital Optimization - Quick Start Guide

## Overview

The Working Capital AI service helps Indian MSMEs optimize cash flow, manage payments, accelerate collections, and track key financial metrics. This guide will help you get started quickly.

## What You Get

✅ **90-day cash flow forecasts** - Know your cash position in advance  
✅ **Shortfall alerts** - 15-day advance warnings for cash crunches  
✅ **Payment optimization** - When to pay suppliers for maximum savings  
✅ **Collection strategies** - Prioritized actions to collect faster  
✅ **Working capital metrics** - DSO, DPO, inventory turnover, and more  
✅ **Industry benchmarks** - Compare against Indian MSME averages  

## Quick Start (5 Minutes)

### Step 1: Import the Service

```typescript
import { workingCapitalAI } from '@/lib/services/ai/working-capital-ai';
```

### Step 2: Generate Cash Flow Forecast

```typescript
// Get 90-day forecast
const forecasts = await workingCapitalAI.generateCashFlowForecast('your-company-id');

// Check for shortfalls
const alerts = await workingCapitalAI.identifyCashShortfall('your-company-id', 100000);

if (alerts.length > 0) {
  console.log(`⚠️ ${alerts.length} cash shortfall(s) detected!`);
  alerts.forEach(alert => {
    console.log(`${alert.severity.toUpperCase()}: ₹${alert.amount} shortfall in ${alert.daysUntil} days`);
  });
}
```

### Step 3: Optimize Payments

```typescript
// Get your pending payables from database
const payables = await getPendingPayables('your-company-id');

// Get optimized payment schedule
const schedule = await workingCapitalAI.recommendPaymentTiming(
  'your-company-id',
  payables
);

schedule.forEach(payment => {
  console.log(`Pay ${payment.supplierName} on ${payment.recommendedPaymentDate}`);
  console.log(`Reason: ${payment.reasoning}`);
  if (payment.cashSavings > 0) {
    console.log(`💰 Save ₹${payment.cashSavings}`);
  }
});
```

### Step 4: Accelerate Collections

```typescript
// Get your pending receivables
const receivables = await getPendingReceivables('your-company-id');

// Get collection recommendations
const actions = await workingCapitalAI.suggestCollectionActions(
  'your-company-id',
  receivables
);

// Focus on high priority items
const highPriority = actions.filter(a => a.priority === 'high');

highPriority.forEach(action => {
  console.log(`🔴 HIGH PRIORITY: ${action.customerName}`);
  console.log(`Amount: ₹${action.amount} (${action.daysOverdue} days overdue)`);
  console.log(`Action: ${action.recommendedAction}`);
  console.log(`Collection probability: ${(action.collectionProbability * 100).toFixed(0)}%`);
});
```

### Step 5: Track Metrics

```typescript
// Get working capital metrics
const metrics = await workingCapitalAI.calculateWorkingCapitalMetrics('your-company-id');

console.log('📊 Working Capital Health:');
console.log(`DSO: ${metrics.dso} days (Target: ${metrics.industryBenchmarks.dso})`);
console.log(`DPO: ${metrics.dpo} days (Target: ${metrics.industryBenchmarks.dpo})`);
console.log(`Cash Conversion Cycle: ${metrics.cashConversionCycle} days`);
console.log(`Current Ratio: ${metrics.currentRatio} (Healthy: > 1.5)`);
```

## Common Use Cases

### Use Case 1: Daily Cash Flow Check

```typescript
// Run this every morning
async function dailyCashFlowCheck(companyId: string) {
  const forecasts = await workingCapitalAI.generateCashFlowForecast(companyId, 30);
  const alerts = await workingCapitalAI.identifyCashShortfall(companyId, 100000);
  
  if (alerts.length > 0) {
    // Send notification to owner
    await sendNotification({
      title: '⚠️ Cash Flow Alert',
      message: `${alerts.length} potential shortfall(s) in next 30 days`,
      priority: 'high'
    });
  }
  
  return { forecasts, alerts };
}
```

### Use Case 2: Weekly Payment Planning

```typescript
// Run this every Monday
async function weeklyPaymentPlanning(companyId: string) {
  const payables = await getPendingPayables(companyId);
  const schedule = await workingCapitalAI.recommendPaymentTiming(companyId, payables);
  
  // Filter payments due this week
  const thisWeek = schedule.filter(s => {
    const daysUntil = Math.floor(
      (s.recommendedPaymentDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
    );
    return daysUntil <= 7;
  });
  
  console.log(`📅 ${thisWeek.length} payments due this week`);
  return thisWeek;
}
```

### Use Case 3: Monthly Collections Review

```typescript
// Run this at month start
async function monthlyCollectionsReview(companyId: string) {
  const receivables = await getPendingReceivables(companyId);
  const actions = await workingCapitalAI.suggestCollectionActions(companyId, receivables);
  
  // Group by priority
  const byPriority = {
    high: actions.filter(a => a.priority === 'high'),
    medium: actions.filter(a => a.priority === 'medium'),
    low: actions.filter(a => a.priority === 'low')
  };
  
  console.log('📞 Collection Plan:');
  console.log(`High Priority: ${byPriority.high.length} customers (₹${sum(byPriority.high)})`);
  console.log(`Medium Priority: ${byPriority.medium.length} customers (₹${sum(byPriority.medium)})`);
  console.log(`Low Priority: ${byPriority.low.length} customers (₹${sum(byPriority.low)})`);
  
  return byPriority;
}
```

### Use Case 4: Quarterly Metrics Dashboard

```typescript
// Run this quarterly
async function quarterlyMetricsDashboard(companyId: string) {
  const metrics = await workingCapitalAI.calculateWorkingCapitalMetrics(companyId);
  
  // Compare with benchmarks
  const comparison = {
    dso: {
      actual: metrics.dso,
      target: metrics.industryBenchmarks.dso,
      status: metrics.dso <= metrics.industryBenchmarks.dso ? '✅' : '⚠️'
    },
    dpo: {
      actual: metrics.dpo,
      target: metrics.industryBenchmarks.dpo,
      status: metrics.dpo >= metrics.industryBenchmarks.dpo ? '✅' : '⚠️'
    },
    ccc: {
      actual: metrics.cashConversionCycle,
      target: metrics.industryBenchmarks.cashConversionCycle,
      status: metrics.cashConversionCycle <= metrics.industryBenchmarks.cashConversionCycle ? '✅' : '⚠️'
    }
  };
  
  return comparison;
}
```

## Understanding the Metrics

### Days Sales Outstanding (DSO)
**What it means**: Average days to collect payment from customers  
**Good**: 30-45 days  
**Action if high**: Focus on collections, offer early payment discounts

### Days Payable Outstanding (DPO)
**What it means**: Average days to pay suppliers  
**Good**: 60-90 days  
**Action if low**: Negotiate longer payment terms

### Cash Conversion Cycle (CCC)
**What it means**: Days from paying suppliers to collecting from customers  
**Good**: 30-45 days  
**Action if high**: Reduce DSO, increase DPO, improve inventory turnover

### Current Ratio
**What it means**: Current Assets / Current Liabilities  
**Good**: 1.5 - 2.0  
**Action if low**: Increase cash reserves, reduce short-term debt

## Tips for Success

### 1. Monitor Daily
- Check cash flow forecast every morning
- Review shortfall alerts immediately
- Update forecasts as transactions occur

### 2. Plan Weekly
- Review payment schedule every Monday
- Prioritize collections every week
- Adjust plans based on actual cash flow

### 3. Optimize Monthly
- Review working capital metrics
- Compare against industry benchmarks
- Identify improvement opportunities

### 4. Improve Continuously
- Track DSO, DPO, and CCC trends
- Set quarterly improvement targets
- Celebrate wins (e.g., DSO reduced by 5 days)

## Common Questions

**Q: How accurate are the forecasts?**  
A: Forecasts have 85% confidence based on historical patterns. Accuracy improves with more data.

**Q: Can I customize the forecast period?**  
A: Yes, pass the number of days as second parameter: `generateCashFlowForecast(companyId, 60)`

**Q: What if I don't have payment history?**  
A: The service uses default probabilities based on days overdue and industry averages.

**Q: How often should I check metrics?**  
A: Daily for forecasts, weekly for payments/collections, monthly for metrics.

**Q: What's a good cash conversion cycle?**  
A: For Indian MSMEs, 30-45 days is healthy. Below 30 is excellent, above 60 needs attention.

## Next Steps

1. ✅ Set up daily cash flow monitoring
2. ✅ Implement weekly payment planning
3. ✅ Create monthly collections process
4. ✅ Track quarterly metrics
5. ✅ Set improvement targets

## Need Help?

- 📖 Read the full documentation: `lib/services/ai/WORKING_CAPITAL_AI_README.md`
- 💡 Check code examples in the service file
- 🐛 Report issues to the development team

## Related Features

- **Credit Risk AI**: Assess customer creditworthiness
- **Inventory Intelligence**: Optimize inventory levels
- **Supply Chain Optimizer**: Improve supplier management
- **Business Intelligence**: Overall business insights

---

**Remember**: Good working capital management is the key to business survival and growth. Start monitoring today! 💪
