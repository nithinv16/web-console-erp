# Subscription Payment Failures - Quick Start Guide

## Overview

The subscription payment failure handling system automatically manages failed subscription payments with intelligent retry logic, customer notifications, and automatic suspension after maximum retry attempts.

**Requirements:** 18.5

## Features

### 1. Automatic Retry Logic
- **3 retry attempts** over 7 days
- **Retry schedule:**
  - Attempt 1: 1 day after failure
  - Attempt 2: 3 days after failure  
  - Attempt 3: 7 days after failure (final)

### 2. Customer Notifications
- Sent via WhatsApp and Email
- Different messages for retry vs. final attempt
- Includes payment update links
- Success notifications after successful retry

### 3. Automatic Suspension
- Subscription suspended after 3 failed attempts
- Customer notified of suspension
- Can be reactivated after payment method update

### 4. Comprehensive Tracking
- All failures logged with reasons
- Retry history maintained
- Statistics and analytics available

## Database Schema

### Tables Created

```sql
-- Payment failures tracking
payment_failures (
  id,
  subscription_invoice_id,
  subscription_id,
  customer_id,
  attempt_number (1-3),
  failure_reason,
  next_retry_date,
  status (pending_retry | max_retries_reached | resolved)
)

-- Configuration
subscription_config (
  payment_retry_enabled,
  max_retry_attempts,
  retry_schedule,
  auto_suspend_after_max_retries
)
```

### Views

- `pending_payment_retries` - All failures pending retry
- `payment_failure_stats` - Daily failure statistics

## Setup

### 1. Run Database Migration

```bash
# Apply the migration
psql -d your_database -f sql/subscription_payment_failures_migration.sql
```

### 2. Configure Environment Variables

```env
# Cron job secret for API security
CRON_SECRET=your-secure-random-string

# App URL for payment links
NEXT_PUBLIC_APP_URL=https://yourdomain.com
```

### 3. Set Up Cron Job

Configure a daily cron job to process payment retries:

```bash
# Run daily at 9:00 AM
0 9 * * * curl -X POST https://yourdomain.com/api/subscriptions/payment-failures/retry \
  -H "Authorization: Bearer ${CRON_SECRET}"
```

Or use Vercel Cron:

```json
// vercel.json
{
  "crons": [
    {
      "path": "/api/subscriptions/payment-failures/retry",
      "schedule": "0 9 * * *"
    }
  ]
}
```

## Usage

### Handling Payment Failures

When a payment fails, the system automatically:

```typescript
import { subscriptionPaymentFailureHandler } from '@/lib/services/subscription-payment-failure-handler';

// Handle payment failure
const result = await subscriptionPaymentFailureHandler.handlePaymentFailure(
  subscriptionInvoiceId,
  'Card declined'
);

console.log(result);
// {
//   success: true,
//   nextRetryDate: Date,
//   willSuspend: false,
//   message: 'Payment retry scheduled for Jan 15, 2024'
// }
```

### Processing Scheduled Retries

```typescript
// Run daily via cron
const results = await subscriptionPaymentFailureHandler.processScheduledRetries();

console.log(results);
// {
//   processed: 10,
//   successful: 7,
//   failed: 2,
//   suspended: 1
// }
```

### Getting Failure Statistics

```typescript
const stats = await subscriptionPaymentFailureHandler.getFailureStats(
  companyId,
  '2024-01-01',
  '2024-01-31'
);

console.log(stats);
// {
//   totalFailures: 25,
//   pendingRetries: 5,
//   resolved: 18,
//   suspended: 2,
//   failuresByReason: {
//     'Card declined': 15,
//     'Insufficient funds': 8,
//     'Expired card': 2
//   },
//   averageRetriesToSuccess: 1.8
// }
```

### Reactivating Suspended Subscription

```typescript
const result = await subscriptionPaymentFailureHandler.reactivateSubscription(
  subscriptionId
);

if (result.success) {
  console.log('Subscription reactivated!');
}
```

## API Endpoints

### POST /api/subscriptions/payment-failures/retry
Process scheduled payment retries (called by cron)

**Headers:**
```
Authorization: Bearer {CRON_SECRET}
```

**Response:**
```json
{
  "success": true,
  "message": "Payment retries processed successfully",
  "results": {
    "processed": 10,
    "successful": 7,
    "failed": 2,
    "suspended": 1
  }
}
```

### GET /api/subscriptions/payment-failures/stats
Get payment failure statistics

**Query Parameters:**
- `company_id` (required)
- `start_date` (optional, defaults to 30 days ago)
- `end_date` (optional, defaults to today)

**Response:**
```json
{
  "success": true,
  "stats": {
    "totalFailures": 25,
    "pendingRetries": 5,
    "resolved": 18,
    "suspended": 2,
    "failuresByReason": {
      "Card declined": 15,
      "Insufficient funds": 8
    },
    "averageRetriesToSuccess": 1.8
  },
  "period": {
    "start_date": "2024-01-01",
    "end_date": "2024-01-31"
  }
}
```

### POST /api/subscriptions/[id]/reactivate
Reactivate a suspended subscription

**Response:**
```json
{
  "success": true,
  "message": "Subscription reactivated successfully"
}
```

## Customer Notifications

### Retry Notification (Attempts 1-2)

```
Hi John Doe,

We were unable to process payment for your Premium Plan subscription.

Amount: ₹999.00
Reason: Card declined
Attempt: 1 of 3

We will automatically retry the payment on Jan 15, 2024.

To avoid service interruption, please ensure your payment method is valid or update it here:
https://yourdomain.com/subscriptions/123/payment-method

Thank you!
```

### Final Notification (Attempt 3 - Suspension)

```
Hi John Doe,

We were unable to process payment for your Premium Plan subscription after 3 attempts.

Amount: ₹999.00
Reason: Card declined

Your subscription has been suspended. Please update your payment method to reactivate your subscription.

Update payment method: https://yourdomain.com/subscriptions/123/payment-method

If you have any questions, please contact our support team.
```

### Success Notification (After Successful Retry)

```
Hi John Doe,

Great news! Your payment for Premium Plan subscription has been processed successfully.

Amount: ₹999.00

Your subscription is now active. Thank you for your continued subscription!
```

## Configuration

### Customize Retry Schedule

Update the `subscription_config` table:

```sql
UPDATE subscription_config
SET retry_schedule = '[
  {"attempt": 1, "days_after_failure": 2},
  {"attempt": 2, "days_after_failure": 5},
  {"attempt": 3, "days_after_failure": 10}
]'::jsonb
WHERE id = 1;
```

### Disable Auto-Suspension

```sql
UPDATE subscription_config
SET auto_suspend_after_max_retries = false
WHERE id = 1;
```

### Change Max Retry Attempts

```sql
UPDATE subscription_config
SET max_retry_attempts = 5
WHERE id = 1;
```

## Monitoring

### Check Pending Retries

```sql
SELECT * FROM pending_payment_retries
WHERE next_retry_date <= CURRENT_DATE;
```

### View Failure Statistics

```sql
SELECT * FROM payment_failure_stats
WHERE company_id = 'your-company-id'
AND failure_date >= CURRENT_DATE - INTERVAL '30 days'
ORDER BY failure_date DESC;
```

### Find Suspended Subscriptions

```sql
SELECT 
  cs.*,
  c.name AS customer_name,
  sp.name AS plan_name
FROM customer_subscriptions cs
JOIN customers c ON cs.customer_id = c.id
JOIN subscription_plans sp ON cs.plan_id = sp.id
WHERE cs.status = 'suspended'
AND cs.metadata->>'suspension_reason' LIKE '%Payment failed%';
```

## Best Practices

1. **Monitor Failure Rates**: Track failure reasons to identify systemic issues
2. **Update Payment Methods**: Proactively reach out to customers with expiring cards
3. **Test Notifications**: Ensure WhatsApp and email notifications are working
4. **Review Retry Schedule**: Adjust based on your business needs and customer feedback
5. **Handle Edge Cases**: Consider holidays, weekends, and time zones
6. **Provide Self-Service**: Allow customers to update payment methods easily
7. **Track Metrics**: Monitor success rates, suspension rates, and reactivation rates

## Troubleshooting

### Retries Not Processing

1. Check cron job is running:
   ```bash
   curl -X POST https://yourdomain.com/api/subscriptions/payment-failures/retry \
     -H "Authorization: Bearer ${CRON_SECRET}"
   ```

2. Verify database records:
   ```sql
   SELECT * FROM pending_payment_retries;
   ```

3. Check logs for errors

### Notifications Not Sending

1. Verify WhatsApp API credentials
2. Check email service configuration
3. Verify customer has valid phone/email
4. Check notification logs

### Subscriptions Not Suspending

1. Check configuration:
   ```sql
   SELECT auto_suspend_after_max_retries FROM subscription_config;
   ```

2. Verify payment attempt count:
   ```sql
   SELECT payment_attempts FROM subscription_invoices WHERE id = 'invoice-id';
   ```

## Integration with Payment Gateways

The system is designed to work with any payment gateway. Implement the payment logic in:

```typescript
// lib/services/subscription-payment-failure-handler.ts
private async retryPayment(
  subscriptionInvoiceId: string,
  subscription: any
): Promise<{ success: boolean; error?: string }> {
  // TODO: Replace with actual payment gateway integration
  // Example with Razorpay:
  // const razorpay = new Razorpay({ ... });
  // const result = await razorpay.payments.create({ ... });
  
  // Example with Stripe:
  // const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  // const result = await stripe.paymentIntents.create({ ... });
}
```

## Support

For issues or questions:
- Check the logs: `payment_failures` table
- Review statistics: `/api/subscriptions/payment-failures/stats`
- Contact support with subscription ID and failure details

## Related Documentation

- [Subscription Billing Service](./lib/services/subscription-billing.ts)
- [Payment Reminders](./lib/services/subscription-payment-reminders.ts)
- [Database Schema](./sql/subscription_billing_migration.sql)
