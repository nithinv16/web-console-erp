# Credit Risk AI Service

## Overview

The Credit Risk AI Service provides comprehensive credit risk assessment and payment prediction capabilities for Indian MSMEs. It helps businesses make informed credit decisions, predict payment delays, and optimize collection efforts.

## Features

### 1. Credit Scoring (Requirements 5.1, 5.2)
- Calculate credit scores (0-100) for customers based on payment history
- Determine risk levels: low, medium, high, critical
- Recommend credit limits based on customer behavior
- Assess payment behavior: excellent, good, average, poor
- Calculate default probability

### 2. Payment Delay Prediction (Requirements 5.3, 5.4)
- Predict payment dates for invoices
- Calculate delay probability
- Estimate expected delay in days
- Prioritize collection efforts based on recovery probability

### 3. Credit Limit Management (Requirement 5.5)
- Recommend credit terms (payment days, discounts, penalties)
- Perform real-time credit checks
- Auto-approve/reject orders based on credit limits
- Track available credit vs. outstanding amounts

### 4. DSO Tracking (Requirement 5.6)
- Calculate Days Sales Outstanding (DSO)
- Track DSO trends over time
- Compare against industry benchmarks
- Generate alerts for deteriorating metrics

## Usage

### Calculate Credit Score

```typescript
import { creditRiskAI } from '@/lib/services/ai/credit-risk-ai';

// Calculate credit score for a customer
const creditScore = await creditRiskAI.calculateCreditScore(
  'customer-id',
  'company-id'
);

console.log(`Credit Score: ${creditScore.score}`);
console.log(`Risk Level: ${creditScore.riskLevel}`);
console.log(`Recommended Credit Limit: ₹${creditScore.recommendedCreditLimit}`);
console.log(`Payment Behavior: ${creditScore.paymentBehavior}`);
console.log(`DSO: ${creditScore.dso} days`);
console.log(`Default Probability: ${(creditScore.defaultProbability * 100).toFixed(1)}%`);
```

### Predict Payment Delay

```typescript
// Predict when an invoice will be paid
const prediction = await creditRiskAI.predictPaymentDelay(
  'invoice-id',
  'company-id'
);

console.log(`Predicted Payment Date: ${prediction.predictedPaymentDate.toLocaleDateString()}`);
console.log(`Delay Probability: ${(prediction.delayProbability * 100).toFixed(1)}%`);
console.log(`Expected Delay: ${prediction.expectedDelay} days`);
console.log(`Confidence: ${(prediction.confidence * 100).toFixed(1)}%`);
```

### Check Credit Limit

```typescript
// Perform real-time credit check before accepting an order
const creditCheck = await creditRiskAI.checkCreditLimit(
  'customer-id',
  50000, // Order value in INR
  'company-id'
);

if (creditCheck.approved) {
  console.log('Order approved!');
  console.log(`Available Credit: ₹${creditCheck.availableCredit}`);
} else {
  console.log(`Order rejected: ${creditCheck.reason}`);
}
```

### Recommend Credit Terms

```typescript
// Get recommended credit terms for a customer
const terms = await creditRiskAI.recommendCreditTerms(
  'customer-id',
  75000, // Order value
  'company-id'
);

console.log(`Credit Limit: ₹${terms.creditLimit}`);
console.log(`Payment Days: ${terms.paymentDays}`);
console.log(`Early Payment Discount: ${terms.earlyPaymentDiscount}%`);
console.log(`Late Payment Penalty: ${terms.latePaymentPenalty}% per month`);
console.log(`Requires Approval: ${terms.requiresApproval}`);
```

### Calculate DSO

```typescript
// Calculate Days Sales Outstanding for a customer
const dso = await creditRiskAI.calculateDSO(
  'customer-id',
  'company-id',
  90 // Last 90 days
);

console.log(`DSO: ${dso} days`);

// Get detailed DSO metrics with trend analysis
const dsoMetrics = await creditRiskAI.getDSOMetrics(
  'customer-id',
  'company-id'
);

console.log(`Current DSO: ${dsoMetrics.currentDSO} days`);
console.log(`Previous DSO: ${dsoMetrics.previousDSO} days`);
console.log(`Trend: ${dsoMetrics.trend}`);
console.log(`Industry Benchmark: ${dsoMetrics.industryBenchmark} days`);
console.log(`Alert Level: ${dsoMetrics.alertLevel}`);
```

### Prioritize Collections

```typescript
// Get prioritized list of invoices for collection
const prioritizedInvoices = await creditRiskAI.prioritizeCollections('company-id');

prioritizedInvoices.forEach(invoice => {
  console.log(`Customer: ${invoice.customerName}`);
  console.log(`Amount: ₹${invoice.amount}`);
  console.log(`Days Overdue: ${invoice.daysOverdue}`);
  console.log(`Recovery Probability: ${invoice.recoveryProbability}%`);
  console.log(`Priority Score: ${invoice.priority}`);
  console.log('---');
});
```

### Identify Default Risk

```typescript
// Identify customers at risk of default
const riskyCustomers = await creditRiskAI.identifyDefaultRisk('company-id');

riskyCustomers.forEach(customer => {
  console.log(`Customer: ${customer.customerName}`);
  console.log(`Risk Level: ${customer.riskLevel}`);
  console.log(`Default Probability: ${(customer.defaultProbability * 100).toFixed(1)}%`);
  console.log(`Outstanding: ₹${customer.outstandingAmount}`);
  console.log(`Action: ${customer.recommendedAction}`);
  console.log('---');
});
```

## Credit Scoring Algorithm

The credit scoring algorithm uses a weighted approach based on multiple factors:

### Scoring Factors

1. **Payment History Score (40% weight)**
   - On-time payment rate
   - Late payment frequency
   - Very late payment frequency (>30 days)
   - Score: 100 - (late payments × 5) - (very late payments × 15)

2. **Order Frequency Score (15% weight)**
   - Orders per month
   - Consistency of ordering
   - Score: min(100, orders per month × 20)

3. **Order Value Score (15% weight)**
   - Average order value
   - Compared to ₹50,000 benchmark
   - Score: min(100, (avg order value / 50000) × 100)

4. **Delay Pattern Score (20% weight)**
   - Average payment delay
   - Score: max(0, 100 - (avg delay × 2))

5. **Relationship Duration Score (10% weight)**
   - Months since first order
   - Score: min(100, relationship months × 5)

### Risk Levels

- **Low Risk (75-100)**: Excellent payment history, reliable customer
  - Credit Limit: Up to ₹5,00,000
  - Payment Terms: 45 days
  - Early Payment Discount: 2%

- **Medium Risk (50-74)**: Good payment history with occasional delays
  - Credit Limit: Up to ₹2,00,000
  - Payment Terms: 30 days
  - Early Payment Discount: 1.5%

- **High Risk (25-49)**: Frequent payment delays
  - Credit Limit: Up to ₹50,000
  - Payment Terms: 15 days
  - Early Payment Discount: 1%

- **Critical Risk (0-24)**: Very poor payment history
  - Credit Limit: Up to ₹10,000
  - Payment Terms: Cash on delivery
  - Early Payment Discount: 0%

## Payment Prediction Algorithm

The payment prediction algorithm considers:

1. **Historical Delay Pattern**: Average delay from past invoices
2. **Customer Payment Behavior**: On-time payment rate
3. **Invoice Amount**: Larger invoices tend to be paid later
4. **Seasonal Factors**: Quarter-end payments are typically slower

### Prediction Confidence

Confidence is calculated based on:
- Data quality: Number of paid invoices (minimum 5 for high confidence)
- Sample size: Total number of invoices (minimum 10 for high confidence)

## DSO Calculation

Days Sales Outstanding (DSO) is calculated as:

```
DSO = Σ(Days Outstanding × Invoice Amount) / Σ(Invoice Amount)
```

### DSO Benchmarks (Indian MSMEs)

- **Excellent**: < 30 days
- **Good**: 30-45 days
- **Average**: 45-60 days (Industry benchmark: 52 days)
- **Poor**: 60-90 days (Warning level)
- **Critical**: > 90 days (Critical level)

### DSO Trends

- **Improving**: Current DSO is 5+ days better than previous period
- **Stable**: Current DSO is within ±5 days of previous period
- **Deteriorating**: Current DSO is 5+ days worse than previous period

## Collection Prioritization

Collections are prioritized using a weighted score:

- **Amount (30%)**: Larger amounts get higher priority
- **Days Overdue (40%)**: Older invoices get higher priority
- **Recovery Probability (30%)**: Higher recovery probability gets higher priority

### Recovery Probability

Recovery probability is based on:
- Customer credit score
- Days overdue:
  - 0-30 days: 100% of credit score
  - 30-60 days: 70% of credit score
  - 60-90 days: 50% of credit score
  - >90 days: 30% of credit score

## Integration with ERP

The Credit Risk AI service integrates with:

- **Customer Management**: Credit scores and limits
- **Sales Orders**: Real-time credit checks
- **Invoicing**: Payment predictions
- **Collections**: Prioritized collection lists
- **Financial Reports**: DSO tracking and trends

## Error Handling

The service includes comprehensive error handling:

- **Fallback Mechanism**: Rule-based scoring when ML fails
- **Retry Logic**: Automatic retry for transient failures
- **Logging**: All operations are logged for audit
- **Validation**: Input validation before processing

## Performance

- **Credit Score Calculation**: < 2 seconds
- **Payment Prediction**: < 1 second
- **Credit Check**: < 500ms (real-time)
- **DSO Calculation**: < 1 second
- **Collection Prioritization**: < 3 seconds (for 100 invoices)

## Future Enhancements

1. **Machine Learning Models**
   - Random Forest for credit scoring
   - LSTM for payment prediction
   - Gradient Boosting for default prediction

2. **External Data Integration**
   - Credit bureau data
   - Industry benchmarks
   - Economic indicators

3. **Advanced Analytics**
   - Customer segmentation
   - Churn prediction
   - Lifetime value calculation

4. **Automated Actions**
   - Automatic credit limit adjustments
   - Automated payment reminders
   - Dynamic pricing based on credit risk

## Support

For issues or questions:
- Check the inline code documentation
- Review the test cases in `__tests__/credit-risk-ai.test.ts`
- Contact the development team

## License

Internal use only - Part of the ERP system for Indian MSMEs
