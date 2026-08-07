# Credit Risk AI - Quick Start Guide

## Overview

The Credit Risk AI service helps you assess customer creditworthiness, predict payment delays, and optimize collection efforts. This guide will help you get started quickly.

## Quick Setup

The Credit Risk AI service is already integrated into your ERP system. No additional setup is required!

## Common Use Cases

### 1. Check Customer Credit Before Order

```typescript
import { creditRiskAI } from '@/lib/services/ai/credit-risk-ai';

// Before accepting a new order
async function validateOrder(customerId: string, orderValue: number, companyId: string) {
  const creditCheck = await creditRiskAI.checkCreditLimit(
    customerId,
    orderValue,
    companyId
  );

  if (!creditCheck.approved) {
    return {
      success: false,
      message: creditCheck.reason,
      availableCredit: creditCheck.availableCredit
    };
  }

  return { success: true };
}
```

### 2. View Customer Credit Score

```typescript
// Get comprehensive credit information
async function getCustomerCreditInfo(customerId: string, companyId: string) {
  const creditScore = await creditRiskAI.calculateCreditScore(customerId, companyId);

  return {
    score: creditScore.score,
    riskLevel: creditScore.riskLevel,
    creditLimit: creditScore.recommendedCreditLimit,
    paymentBehavior: creditScore.paymentBehavior,
    dso: creditScore.dso,
    defaultRisk: `${(creditScore.defaultProbability * 100).toFixed(1)}%`
  };
}
```

### 3. Predict Invoice Payment

```typescript
// Predict when an invoice will be paid
async function predictInvoicePayment(invoiceId: string, companyId: string) {
  const prediction = await creditRiskAI.predictPaymentDelay(invoiceId, companyId);

  return {
    expectedDate: prediction.predictedPaymentDate,
    willBeDelayed: prediction.delayProbability > 0.5,
    expectedDelay: prediction.expectedDelay,
    confidence: `${(prediction.confidence * 100).toFixed(0)}%`
  };
}
```

### 4. Get Collection Priority List

```typescript
// Get list of invoices to collect, sorted by priority
async function getCollectionList(companyId: string) {
  const invoices = await creditRiskAI.prioritizeCollections(companyId);

  // Take top 10 most urgent
  return invoices.slice(0, 10).map(inv => ({
    customer: inv.customerName,
    amount: `₹${inv.amount.toLocaleString('en-IN')}`,
    overdue: `${inv.daysOverdue} days`,
    priority: inv.priority,
    action: inv.daysOverdue > 60 ? 'Call immediately' : 'Send reminder'
  }));
}
```

### 5. Monitor DSO Trends

```typescript
// Track Days Sales Outstanding
async function monitorDSO(customerId: string, companyId: string) {
  const metrics = await creditRiskAI.getDSOMetrics(customerId, companyId);

  return {
    currentDSO: `${metrics.currentDSO} days`,
    trend: metrics.trend,
    status: metrics.alertLevel,
    benchmark: `${metrics.industryBenchmark} days`,
    message: metrics.alertLevel === 'critical' 
      ? '⚠️ Urgent: DSO is critically high!'
      : metrics.alertLevel === 'warning'
      ? '⚡ Warning: DSO is above normal'
      : '✅ DSO is healthy'
  };
}
```

### 6. Identify Risky Customers

```typescript
// Find customers at risk of default
async function getRiskyCustomers(companyId: string) {
  const riskyCustomers = await creditRiskAI.identifyDefaultRisk(companyId);

  return riskyCustomers.map(customer => ({
    name: customer.customerName,
    riskLevel: customer.riskLevel,
    outstanding: `₹${customer.outstandingAmount.toLocaleString('en-IN')}`,
    defaultRisk: `${(customer.defaultProbability * 100).toFixed(1)}%`,
    action: customer.recommendedAction
  }));
}
```

## Understanding Credit Scores

### Score Ranges

- **75-100 (Low Risk)**: Excellent customers
  - ✅ Approve orders up to ₹5,00,000
  - ✅ Offer 45-day payment terms
  - ✅ Give 2% early payment discount

- **50-74 (Medium Risk)**: Good customers
  - ⚡ Approve orders up to ₹2,00,000
  - ⚡ Offer 30-day payment terms
  - ⚡ Give 1.5% early payment discount

- **25-49 (High Risk)**: Risky customers
  - ⚠️ Approve orders up to ₹50,000
  - ⚠️ Offer 15-day payment terms
  - ⚠️ Give 1% early payment discount

- **0-24 (Critical Risk)**: Very risky customers
  - 🚫 Approve orders up to ₹10,000 only
  - 🚫 Cash on delivery only
  - 🚫 No discounts

### What Affects Credit Score?

1. **Payment History (40%)**: Do they pay on time?
2. **Delay Pattern (20%)**: How late are their payments?
3. **Order Frequency (15%)**: How often do they order?
4. **Order Value (15%)**: How much do they spend?
5. **Relationship Duration (10%)**: How long have they been a customer?

## Best Practices

### 1. Check Credit Before Every Order

```typescript
// Always check credit before confirming an order
if (orderValue > 10000) {
  const creditCheck = await creditRiskAI.checkCreditLimit(
    customerId,
    orderValue,
    companyId
  );
  
  if (!creditCheck.approved) {
    // Require advance payment or manager approval
    requireAdvancePayment = true;
  }
}
```

### 2. Monitor DSO Weekly

```typescript
// Set up weekly DSO monitoring
async function weeklyDSOCheck(companyId: string) {
  const customers = await getActiveCustomers(companyId);
  
  for (const customer of customers) {
    const metrics = await creditRiskAI.getDSOMetrics(customer.id, companyId);
    
    if (metrics.alertLevel === 'critical') {
      // Send alert to collections team
      await sendAlert({
        type: 'critical_dso',
        customer: customer.name,
        dso: metrics.currentDSO
      });
    }
  }
}
```

### 3. Prioritize Collections Daily

```typescript
// Daily collection prioritization
async function dailyCollectionRoutine(companyId: string) {
  const prioritized = await creditRiskAI.prioritizeCollections(companyId);
  
  // Focus on top 20% (80/20 rule)
  const topPriority = prioritized.slice(0, Math.ceil(prioritized.length * 0.2));
  
  // Send to collections team
  await sendToCollectionsTeam(topPriority);
}
```

### 4. Review Risky Customers Monthly

```typescript
// Monthly risk review
async function monthlyRiskReview(companyId: string) {
  const riskyCustomers = await creditRiskAI.identifyDefaultRisk(companyId);
  
  // Generate report
  const report = {
    totalRisky: riskyCustomers.length,
    totalOutstanding: riskyCustomers.reduce((sum, c) => sum + c.outstandingAmount, 0),
    critical: riskyCustomers.filter(c => c.riskLevel === 'critical').length,
    high: riskyCustomers.filter(c => c.riskLevel === 'high').length
  };
  
  // Send to management
  await sendManagementReport(report);
}
```

## Integration Examples

### With Sales Order Creation

```typescript
// In your sales order creation flow
async function createSalesOrder(orderData: any) {
  // 1. Check credit
  const creditCheck = await creditRiskAI.checkCreditLimit(
    orderData.customerId,
    orderData.totalAmount,
    orderData.companyId
  );

  if (!creditCheck.approved) {
    throw new Error(`Credit check failed: ${creditCheck.reason}`);
  }

  // 2. Get recommended terms
  const terms = await creditRiskAI.recommendCreditTerms(
    orderData.customerId,
    orderData.totalAmount,
    orderData.companyId
  );

  // 3. Create order with recommended terms
  const order = await createOrder({
    ...orderData,
    paymentTerms: terms.paymentDays,
    earlyPaymentDiscount: terms.earlyPaymentDiscount,
    requiresApproval: terms.requiresApproval
  });

  return order;
}
```

### With Invoice Creation

```typescript
// In your invoice creation flow
async function createInvoice(invoiceData: any) {
  // Create invoice
  const invoice = await saveInvoice(invoiceData);

  // Get payment prediction
  const prediction = await creditRiskAI.predictPaymentDelay(
    invoice.id,
    invoiceData.companyId
  );

  // Set follow-up reminder
  if (prediction.delayProbability > 0.7) {
    await scheduleFollowUp({
      invoiceId: invoice.id,
      followUpDate: prediction.predictedPaymentDate,
      priority: 'high'
    });
  }

  return invoice;
}
```

### With Customer Dashboard

```typescript
// In your customer detail page
async function getCustomerDashboard(customerId: string, companyId: string) {
  const [creditScore, dsoMetrics] = await Promise.all([
    creditRiskAI.calculateCreditScore(customerId, companyId),
    creditRiskAI.getDSOMetrics(customerId, companyId)
  ]);

  return {
    creditInfo: {
      score: creditScore.score,
      riskLevel: creditScore.riskLevel,
      creditLimit: creditScore.recommendedCreditLimit,
      availableCredit: creditScore.recommendedCreditLimit - getCurrentOutstanding(customerId)
    },
    paymentInfo: {
      dso: dsoMetrics.currentDSO,
      trend: dsoMetrics.trend,
      alertLevel: dsoMetrics.alertLevel,
      paymentBehavior: creditScore.paymentBehavior
    }
  };
}
```

## Troubleshooting

### Low Credit Score for Good Customer

**Problem**: A customer who pays well has a low credit score.

**Solution**: 
- Check if they have enough transaction history (minimum 10 invoices recommended)
- New customers start with a neutral score (50) and improve over time
- Manually adjust credit limit if needed while score builds up

### Inaccurate Payment Predictions

**Problem**: Payment predictions are not accurate.

**Solution**:
- Ensure sufficient payment history (minimum 5 paid invoices)
- Check if customer payment patterns have changed recently
- Consider seasonal factors (quarter-end, festivals)

### DSO Seems Too High

**Problem**: DSO calculation seems incorrect.

**Solution**:
- Verify invoice dates and payment dates are correct
- Check if there are old unpaid invoices skewing the calculation
- DSO includes all invoices in the period, not just overdue ones

## Tips for Success

1. **Start with Credit Checks**: Always check credit before accepting large orders
2. **Monitor Regularly**: Review DSO and risky customers weekly
3. **Act on Alerts**: Follow up immediately on critical alerts
4. **Use Predictions**: Plan collection efforts based on payment predictions
5. **Track Trends**: Monitor how credit scores change over time

## Next Steps

1. ✅ Integrate credit checks into your order workflow
2. ✅ Set up daily collection prioritization
3. ✅ Create weekly DSO monitoring reports
4. ✅ Configure alerts for critical risk customers
5. ✅ Train your team on using credit scores

## Support

Need help? Check:
- Full documentation: `lib/services/ai/CREDIT_RISK_AI_README.md`
- Code examples: `lib/services/ai/credit-risk-ai.ts`
- Test cases: `lib/services/ai/__tests__/credit-risk-ai.test.ts`

---

**Remember**: Credit risk management is about balance - protect your business while maintaining good customer relationships!
