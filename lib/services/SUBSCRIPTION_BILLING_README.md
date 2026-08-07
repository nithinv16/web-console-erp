# Subscription Billing Service

## Overview

The Subscription Billing Service provides automated recurring billing functionality for subscription-based businesses. It handles automatic invoice generation, payment processing, plan changes, and subscription metrics tracking.

**Requirements:** 18.1-18.10

## Features

### 1. Automatic Invoice Generation (18.2)

The system automatically generates invoices for subscriptions on their billing date:

- **Daily Processing**: Run via cron job to check for subscriptions due for billing
- **Invoice Creation**: Creates both subscription invoice record and main invoice
- **Customer Notification**: Sends invoice to customer via email/WhatsApp
- **Next Billing Date**: Automatically calculates and updates next billing date

### 2. Subscription Plans (18.1)

Support for multiple billing cycles:
- Monthly
- Quarterly  
- Annual

Features:
- Trial periods
- Custom pricing
- Feature lists
- Active/inactive status

### 3. Payment Processing (18.4, 18.5)

- **Auto-charge**: Automatically charge saved payment methods
- **Retry Logic**: Retry failed payments 3 times over 7 days
- **Suspension**: Suspend subscription after 3 failed payment attempts
- **Payment Tracking**: Track payment attempts and failure reasons

### 4. Plan Changes (18.7)

- **Upgrades/Downgrades**: Change subscription plans with prorated billing
- **Prorated Charges**: Calculate prorated amount based on days remaining
- **Change History**: Track all plan changes with reasons

### 5. Subscription Metrics (18.6, 18.10)

Track key subscription metrics:
- **MRR** (Monthly Recurring Revenue)
- **ARR** (Annual Recurring Revenue)
- **Active Subscriptions**: Count of active subscriptions
- **New Subscriptions**: New subscriptions per day
- **Cancelled Subscriptions**: Cancellations per day
- **Churn Rate**: Percentage of cancelled subscriptions
- **Customer Lifetime Value**: Average value per customer

### 6. Payment Reminders (18.3)

- Send reminder 7 days before billing date
- Send reminder on billing date
- Track reminder delivery status

### 7. Promotional Features (18.8)

- Trial periods
- Promotional pricing
- Coupon codes
- Discount types: percentage or fixed amount

### 8. Renewal Management (18.9)

- Send renewal reminders 30 days before expiry
- Include renewal link
- Track renewal rate

## Database Schema

### Tables

1. **subscription_plans**: Plan definitions with pricing and features
2. **customer_subscriptions**: Active customer subscriptions
3. **subscription_invoices**: Auto-generated invoices
4. **subscription_changes**: History of plan changes
5. **subscription_metrics**: Daily metrics for analytics
6. **subscription_promo_codes**: Promotional codes
7. **subscription_usage**: Usage tracking for usage-based billing

## API Endpoints

### Subscriptions

- `GET /api/subscriptions` - List subscriptions
- `POST /api/subscriptions` - Create subscription
- `GET /api/subscriptions/[id]` - Get subscription details
- `PATCH /api/subscriptions/[id]` - Update subscription
- `DELETE /api/subscriptions/[id]` - Cancel subscription
- `POST /api/subscriptions/[id]/change-plan` - Change subscription plan

### Billing

- `POST /api/subscriptions/process-billing` - Process daily billing (cron job)

### Metrics

- `GET /api/subscriptions/metrics` - Get subscription metrics
- `POST /api/subscriptions/metrics` - Calculate metrics

## Usage

### Creating a Subscription

```typescript
const response = await fetch('/api/subscriptions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    company_id: 'company-uuid',
    customer_id: 'customer-uuid',
    plan_id: 'plan-uuid',
    start_date: '2024-01-01',
    billing_day: 1, // Optional: specific day of month
    auto_renew: true,
    payment_method_id: 'pm_xxx' // Optional: saved payment method
  })
});
```

### Processing Daily Billing

Set up a cron job to run daily:

```bash
# Vercel Cron (vercel.json)
{
  "crons": [{
    "path": "/api/subscriptions/process-billing",
    "schedule": "0 0 * * *"
  }]
}

# Or use external cron service
curl -X POST https://your-domain.com/api/subscriptions/process-billing \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

### Changing Subscription Plan

```typescript
const response = await fetch('/api/subscriptions/sub-uuid/change-plan', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    new_plan_id: 'new-plan-uuid',
    effective_date: '2024-02-01' // Optional, defaults to today
  })
});
```

### Getting Subscription Metrics

```typescript
const response = await fetch(
  '/api/subscriptions/metrics?company_id=company-uuid&start_date=2024-01-01&end_date=2024-01-31'
);

const { current, history } = await response.json();

console.log('Current MRR:', current.mrr);
console.log('Current ARR:', current.arr);
console.log('Churn Rate:', current.churn_rate);
```

## Service Methods

### SubscriptionBillingService

```typescript
import { subscriptionBillingService } from '@/lib/services/subscription-billing';

// Generate invoices for all due subscriptions
const results = await subscriptionBillingService.generateDueInvoices();

// Generate invoice for specific subscription
const invoice = await subscriptionBillingService.generateInvoiceForSubscription(subscription);

// Attempt automatic payment
const result = await subscriptionBillingService.attemptAutomaticPayment(invoiceId);

// Retry failed payments
const retryResults = await subscriptionBillingService.retryFailedPayments();

// Change subscription plan
const change = await subscriptionBillingService.changeSubscriptionPlan(
  subscriptionId,
  newPlanId,
  effectiveDate
);

// Calculate metrics
await subscriptionBillingService.calculateMetrics(companyId, date);

// Suspend subscription
await subscriptionBillingService.suspendSubscription(subscriptionId, reason);
```

## Configuration

### Environment Variables

```env
# Cron job authentication
CRON_SECRET=your-secret-key

# Payment gateway (to be integrated)
PAYMENT_GATEWAY_API_KEY=your-api-key
PAYMENT_GATEWAY_SECRET=your-secret
```

## Integration Points

### Payment Gateway Integration

The service includes placeholders for payment gateway integration:

```typescript
// In attemptAutomaticPayment method
const paymentResult = await paymentGateway.charge({
  amount: subscriptionInvoice.amount,
  payment_method: subscription.payment_method_id,
  description: `Subscription payment for invoice ${subscriptionInvoice.id}`
});
```

Integrate with:
- Razorpay
- Stripe
- PayPal
- Other payment gateways

### Email/WhatsApp Notifications

The service includes placeholders for sending notifications:

```typescript
// In sendInvoiceToCustomer method
await emailService.send({
  to: customer.email,
  subject: `Invoice ${invoice.invoice_number}`,
  template: 'subscription-invoice',
  data: { invoice, customer }
});

await whatsappService.send({
  to: customer.phone,
  template: 'invoice_share',
  data: { invoice, customer }
});
```

## Testing

### Manual Testing

```bash
# Test invoice generation
curl http://localhost:3000/api/subscriptions/process-billing

# Test metrics calculation
curl -X POST http://localhost:3000/api/subscriptions/metrics \
  -H "Content-Type: application/json" \
  -d '{"company_id":"company-uuid"}'
```

### Unit Tests

```typescript
import { subscriptionBillingService } from '@/lib/services/subscription-billing';

describe('SubscriptionBillingService', () => {
  it('should calculate next billing date correctly', () => {
    // Test monthly billing
    // Test quarterly billing
    // Test annual billing
  });

  it('should calculate prorated amount correctly', () => {
    const prorated = subscriptionBillingService.calculateProratedAmount(
      100, // old price
      150, // new price
      15,  // days remaining
      30   // total days
    );
    expect(prorated).toBe(25);
  });
});
```

## Monitoring

### Key Metrics to Monitor

1. **Invoice Generation Success Rate**: Track successful vs failed invoice generation
2. **Payment Success Rate**: Track successful vs failed automatic payments
3. **Retry Success Rate**: Track success rate of payment retries
4. **Suspension Rate**: Track subscriptions suspended due to payment failures
5. **MRR Growth**: Monitor monthly recurring revenue trends
6. **Churn Rate**: Monitor subscription cancellation rate

### Alerts

Set up alerts for:
- Failed invoice generation (>5% failure rate)
- Failed automatic payments (>10% failure rate)
- High churn rate (>5% monthly)
- MRR decline

## Future Enhancements

1. **Usage-Based Billing**: Track usage and bill based on consumption
2. **Dunning Management**: Advanced retry strategies for failed payments
3. **Customer Portal**: Self-service portal for customers to manage subscriptions
4. **Subscription Analytics**: Advanced analytics and forecasting
5. **Multi-Currency Support**: Support for international subscriptions
6. **Tax Calculation**: Automatic tax calculation based on customer location
7. **Webhook Events**: Emit events for subscription lifecycle changes

## Support

For issues or questions:
- Check the API documentation
- Review the database schema
- Check the service logs
- Contact the development team

## License

Internal use only - Part of the ERP system
