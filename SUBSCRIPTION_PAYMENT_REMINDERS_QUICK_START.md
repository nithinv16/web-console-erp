# Subscription Payment Reminders - Quick Start Guide

## Overview

Automated payment reminders for subscription billing to reduce churn and improve payment collection rates.

**Requirements:** 18.3

## Features

- **7 Days Before Billing**: Advance notice reminder
- **On Billing Date**: Same-day reminder
- **Multi-Channel**: WhatsApp + Email notifications
- **Smart Messaging**: Different messages for auto-pay vs manual payment
- **Configurable**: Enable/disable specific reminder types
- **Analytics**: Track delivery rates and effectiveness

## How It Works

### Reminder Schedule

```
Day -7: "Your subscription renews in 7 days"
Day 0:  "Your subscription is being renewed today"
```

### Message Variations

**For customers with saved payment method:**
- Confirms auto-charge will occur
- Reminds them to update payment method if needed

**For customers without saved payment method:**
- Includes payment link
- Urges immediate action

## Setup

### 1. Run Database Migration

```bash
psql -d your_database -f sql/subscription_payment_reminders_migration.sql
```

This creates:
- `subscription_payment_reminders` table
- `subscription_config` table
- Helper functions and views
- RLS policies

### 2. Configure Cron Job

Set up a daily cron job to process reminders:

**Using Vercel Cron:**

```json
// vercel.json
{
  "crons": [
    {
      "path": "/api/subscriptions/payment-reminders/process",
      "schedule": "0 9 * * *"
    }
  ]
}
```

**Using GitHub Actions:**

```yaml
# .github/workflows/subscription-reminders.yml
name: Process Subscription Payment Reminders
on:
  schedule:
    - cron: '0 9 * * *'  # 9 AM daily
jobs:
  process:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger reminder processing
        run: |
          curl -X POST \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}" \
            https://yourdomain.com/api/subscriptions/payment-reminders/process
```

### 3. Set Environment Variables

```bash
# .env.local
CRON_SECRET=your-secure-random-string
NEXT_PUBLIC_APP_URL=https://yourdomain.com
```

## API Endpoints

### Process Reminders (Cron)

```bash
POST /api/subscriptions/payment-reminders/process
Authorization: Bearer YOUR_CRON_SECRET

Response:
{
  "success": true,
  "processed": 45,
  "sent": 43,
  "failed": 2,
  "errors": []
}
```

### Get Configuration

```bash
GET /api/subscriptions/payment-reminders/config

Response:
{
  "enabled": true,
  "sevenDaysBefore": true,
  "onBillingDate": true,
  "sendTime": "09:00",
  "includePaymentLink": true
}
```

### Update Configuration

```bash
PUT /api/subscriptions/payment-reminders/config
Content-Type: application/json

{
  "enabled": true,
  "sevenDaysBefore": true,
  "onBillingDate": false,
  "sendTime": "10:00",
  "includePaymentLink": true
}
```

### Get Statistics

```bash
GET /api/subscriptions/payment-reminders/stats?startDate=2024-01-01&endDate=2024-01-31

Response:
{
  "total": 150,
  "sent": 145,
  "failed": 5,
  "byType": {
    "seven_days_before": 75,
    "on_billing_date": 75
  }
}
```

## Usage Examples

### Programmatic Usage

```typescript
import { subscriptionPaymentRemindersService } from '@/lib/services/subscription-payment-reminders';

// Process all pending reminders
const result = await subscriptionPaymentRemindersService.processReminders();
console.log(`Sent ${result.sent} reminders`);

// Get statistics
const stats = await subscriptionPaymentRemindersService.getReminderStats(
  '2024-01-01',
  '2024-01-31'
);
console.log(`Success rate: ${(stats.sent / stats.total * 100).toFixed(1)}%`);

// Update configuration
await subscriptionPaymentRemindersService.updateReminderConfig({
  enabled: true,
  sevenDaysBefore: true,
  onBillingDate: true,
  sendTime: '09:00',
  includePaymentLink: true
});
```

### Database Queries

```sql
-- Get upcoming reminders
SELECT * FROM get_upcoming_subscription_reminders(7);

-- Check if reminder was sent
SELECT is_subscription_reminder_sent(
  'subscription-uuid',
  'seven_days_before'
);

-- View reminder analytics
SELECT * FROM subscription_reminder_analytics
WHERE reminder_date >= CURRENT_DATE - INTERVAL '30 days'
ORDER BY reminder_date DESC;

-- Get failed reminders
SELECT 
  spr.*,
  cs.next_billing_date,
  c.name AS customer_name,
  c.phone AS customer_phone
FROM subscription_payment_reminders spr
JOIN customer_subscriptions cs ON cs.id = spr.subscription_id
JOIN customers c ON c.id = cs.customer_id
WHERE spr.status = 'failed'
  AND DATE(spr.sent_at) = CURRENT_DATE;
```

## Message Templates

### 7 Days Before (With Auto-Pay)

```
Hi John Doe,

Your Premium Plan subscription (Monthly) will renew on Jan 15, 2024.

Amount: ₹999.00

Your saved payment method will be charged automatically. If you wish to update your payment method or cancel, please do so before the billing date.

Thank you for your continued subscription!
```

### 7 Days Before (Without Auto-Pay)

```
Hi John Doe,

Your Premium Plan subscription (Monthly) will renew on Jan 15, 2024.

Amount: ₹999.00

Please ensure payment is ready. Pay now: https://yourdomain.com/subscriptions/xxx/pay

Thank you for your continued subscription!
```

### On Billing Date (With Auto-Pay)

```
Hi John Doe,

Your Premium Plan subscription has been renewed today.

Amount charged: ₹999.00

Your saved payment method has been charged. You will receive a payment confirmation shortly.

Thank you for your subscription!
```

### On Billing Date (Without Auto-Pay)

```
Hi John Doe,

Your Premium Plan subscription is due for renewal today.

Amount: ₹999.00

Please make payment to continue your subscription. Pay now: https://yourdomain.com/subscriptions/xxx/pay

Thank you!
```

## Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | boolean | `true` | Master switch for all reminders |
| `sevenDaysBefore` | boolean | `true` | Send 7-day advance reminder |
| `onBillingDate` | boolean | `true` | Send same-day reminder |
| `sendTime` | string | `"09:00"` | Time to send reminders (HH:MM) |
| `includePaymentLink` | boolean | `true` | Include payment link in messages |

## Best Practices

### 1. Timing

- **Morning sends**: 9-10 AM works best for business subscriptions
- **Avoid weekends**: Consider skipping Saturday/Sunday for B2B
- **Time zones**: Adjust send time based on customer location

### 2. Message Content

- **Be clear**: State amount and date prominently
- **Be helpful**: Include payment link for manual payments
- **Be respectful**: Don't over-remind (stick to 2 reminders max)

### 3. Monitoring

- **Track delivery**: Monitor failed sends daily
- **Analyze effectiveness**: Compare reminder vs no-reminder churn
- **Customer feedback**: Allow opt-out for customers who don't want reminders

### 4. Error Handling

```typescript
// Retry failed reminders
const failedReminders = await supabase
  .from('subscription_payment_reminders')
  .select('*')
  .eq('status', 'failed')
  .eq('DATE(sent_at)', new Date().toISOString().split('T')[0]);

for (const reminder of failedReminders.data || []) {
  // Retry logic here
}
```

## Troubleshooting

### Reminders Not Sending

**Check:**
1. Cron job is running: `GET /api/subscriptions/payment-reminders/process`
2. Configuration is enabled: `GET /api/subscriptions/payment-reminders/config`
3. Customers have WhatsApp enabled: `SELECT * FROM customers WHERE whatsapp_enabled = true`
4. Subscriptions are active: `SELECT * FROM customer_subscriptions WHERE status = 'active'`

### Duplicate Reminders

The system prevents duplicates using a unique constraint:
```sql
UNIQUE(subscription_id, reminder_type, DATE(sent_at))
```

If duplicates occur, check:
- Cron job isn't running multiple times
- Time zone settings are correct

### Failed Deliveries

Check the `error_message` field:
```sql
SELECT 
  subscription_id,
  reminder_type,
  error_message,
  sent_at
FROM subscription_payment_reminders
WHERE status = 'failed'
ORDER BY sent_at DESC
LIMIT 10;
```

Common causes:
- Invalid phone number
- WhatsApp API rate limits
- Customer blocked the business number

## Analytics & Reporting

### Success Rate

```sql
SELECT 
  reminder_type,
  COUNT(*) AS total,
  COUNT(*) FILTER (WHERE status = 'sent') AS sent,
  ROUND(
    COUNT(*) FILTER (WHERE status = 'sent')::NUMERIC / COUNT(*) * 100,
    2
  ) AS success_rate
FROM subscription_payment_reminders
WHERE sent_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY reminder_type;
```

### Daily Volume

```sql
SELECT 
  DATE(sent_at) AS date,
  COUNT(*) AS reminders_sent
FROM subscription_payment_reminders
WHERE status = 'sent'
  AND sent_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY DATE(sent_at)
ORDER BY date DESC;
```

### Impact on Churn

```sql
-- Compare churn rate with/without reminders
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM subscription_payment_reminders spr
      WHERE spr.subscription_id = cs.id
      AND spr.status = 'sent'
    ) THEN 'With Reminders'
    ELSE 'Without Reminders'
  END AS reminder_status,
  COUNT(*) AS total_subscriptions,
  COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
  ROUND(
    COUNT(*) FILTER (WHERE status = 'cancelled')::NUMERIC / COUNT(*) * 100,
    2
  ) AS churn_rate
FROM customer_subscriptions cs
WHERE created_at >= CURRENT_DATE - INTERVAL '90 days'
GROUP BY reminder_status;
```

## Integration with Other Systems

### Email Service

```typescript
// lib/services/subscription-payment-reminders.ts
private async sendEmailReminder(...) {
  await emailService.send({
    to: subscription.customer_email,
    subject: `Your ${subscription.plan_name} subscription renews soon`,
    template: 'subscription-reminder',
    data: {
      customerName: subscription.customer_name,
      planName: subscription.plan_name,
      amount,
      billingDate,
      paymentLink
    }
  });
}
```

### SMS Fallback

```typescript
// If WhatsApp fails, try SMS
if (!whatsappResult.success) {
  await smsService.send({
    to: subscription.customer_phone,
    message: this.createReminderMessage(...)
  });
}
```

## Related Features

- **Subscription Billing** (`lib/services/subscription-billing.ts`)
- **WhatsApp Integration** (`lib/services/whatsapp/`)
- **Payment Reminders** (`lib/services/whatsapp/payment-reminders.ts`) - For regular invoices

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review the error logs in `subscription_payment_reminders` table
3. Test manually: `POST /api/subscriptions/payment-reminders/process`

## Changelog

### v1.0.0 (2024-01-15)
- Initial release
- 7-day and same-day reminders
- WhatsApp + Email support
- Configuration API
- Analytics views
