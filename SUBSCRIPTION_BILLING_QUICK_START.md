# Subscription Billing - Quick Start Guide

## Overview

This guide helps you quickly set up and use the automatic subscription billing system.

**Task:** 18.2 Implement automatic invoice generation  
**Requirements:** 18.1-18.10

## Setup

### 1. Run Database Migration

```bash
# Apply the subscription billing schema
psql -h your-db-host -U your-user -d your-database -f sql/subscription_billing_migration.sql
```

Or using Supabase:

```sql
-- Run the contents of sql/subscription_billing_migration.sql in Supabase SQL Editor
```

### 2. Configure Environment Variables

Add to your `.env.local`:

```env
# Cron job authentication
CRON_SECRET=your-random-secret-key

# Payment gateway (optional, for auto-charge)
PAYMENT_GATEWAY_API_KEY=your-api-key
PAYMENT_GATEWAY_SECRET=your-secret
```

### 3. Set Up Cron Job

#### Option A: Vercel Cron

Add to `vercel.json`:

```json
{
  "crons": [{
    "path": "/api/subscriptions/process-billing",
    "schedule": "0 0 * * *"
  }]
}
```

#### Option B: External Cron Service

Use a service like cron-job.org or EasyCron:

```bash
# Daily at midnight
0 0 * * * curl -X POST https://your-domain.com/api/subscriptions/process-billing \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

## Usage

### Step 1: Create Subscription Plans

```typescript
// Create a monthly plan
const monthlyPlan = await fetch('/api/subscription-plans', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    company_id: 'your-company-id',
    name: 'Basic Monthly',
    description: 'Basic plan billed monthly',
    billing_cycle: 'monthly',
    price: 999.00,
    currency: 'INR',
    trial_days: 14,
    features: ['Feature 1', 'Feature 2', 'Feature 3'],
    is_active: true
  })
});

// Create an annual plan
const annualPlan = await fetch('/api/subscription-plans', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    company_id: 'your-company-id',
    name: 'Premium Annual',
    description: 'Premium plan billed annually',
    billing_cycle: 'annual',
    price: 9999.00,
    currency: 'INR',
    trial_days: 30,
    features: ['All Features', 'Priority Support', 'Custom Integrations'],
    is_active: true
  })
});
```

### Step 2: Subscribe Customers

```typescript
// Subscribe a customer to a plan
const subscription = await fetch('/api/subscriptions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    company_id: 'your-company-id',
    customer_id: 'customer-id',
    plan_id: 'plan-id',
    start_date: '2024-01-01',
    billing_day: 1, // Bill on 1st of each month
    auto_renew: true,
    payment_method_id: 'pm_xxx', // Optional: for auto-charge
    metadata: {
      source: 'website',
      campaign: 'new-year-2024'
    }
  })
});
```

### Step 3: Automatic Invoice Generation

The system will automatically:

1. **Check Daily**: At midnight, check for subscriptions due for billing
2. **Generate Invoices**: Create invoices for due subscriptions
3. **Send to Customers**: Email/WhatsApp invoice to customers
4. **Update Billing Date**: Calculate and set next billing date
5. **Attempt Payment**: If payment method saved, attempt auto-charge
6. **Retry Failed Payments**: Retry failed payments 3 times over 7 days
7. **Suspend on Failure**: Suspend subscription after 3 failed attempts

### Step 4: Monitor Subscriptions

```typescript
// Get all active subscriptions
const subscriptions = await fetch(
  '/api/subscriptions?company_id=your-company-id&status=active'
);

// Get subscription details
const subscription = await fetch('/api/subscriptions/subscription-id');

// Get subscription metrics
const metrics = await fetch(
  '/api/subscriptions/metrics?company_id=your-company-id'
);

const { current, history } = await metrics.json();
console.log('MRR:', current.mrr);
console.log('ARR:', current.arr);
console.log('Active Subscriptions:', current.active_subscriptions);
console.log('Churn Rate:', current.churn_rate);
```

## Common Operations

### Upgrade/Downgrade Subscription

```typescript
// Change to a different plan
const change = await fetch('/api/subscriptions/sub-id/change-plan', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    new_plan_id: 'new-plan-id',
    effective_date: '2024-02-01' // Optional
  })
});

// The system will:
// 1. Calculate prorated amount
// 2. Generate prorated invoice if upgrade
// 3. Update subscription plan
// 4. Record change history
```

### Cancel Subscription

```typescript
// Cancel a subscription
const result = await fetch('/api/subscriptions/sub-id?reason=Customer%20requested', {
  method: 'DELETE'
});

// The subscription will be marked as cancelled
// No more invoices will be generated
```

### Pause/Resume Subscription

```typescript
// Pause subscription
await fetch('/api/subscriptions/sub-id', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    status: 'suspended'
  })
});

// Resume subscription
await fetch('/api/subscriptions/sub-id', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    status: 'active'
  })
});
```

### Update Payment Method

```typescript
// Update saved payment method
await fetch('/api/subscriptions/sub-id', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    payment_method_id: 'new-pm-id'
  })
});
```

## Testing

### Manual Test Invoice Generation

```bash
# Test the billing process manually
curl http://localhost:3000/api/subscriptions/process-billing

# Response:
{
  "success": true,
  "invoice_generation": {
    "success": 5,
    "failed": 0,
    "errors": []
  },
  "payment_retry": {
    "success": 2,
    "failed": 1
  },
  "timestamp": "2024-01-15T00:00:00.000Z"
}
```

### Test Subscription Creation

```bash
# Create a test subscription
curl -X POST http://localhost:3000/api/subscriptions \
  -H "Content-Type: application/json" \
  -d '{
    "company_id": "test-company",
    "customer_id": "test-customer",
    "plan_id": "test-plan",
    "start_date": "2024-01-01",
    "auto_renew": true
  }'
```

## Troubleshooting

### Invoices Not Generated

1. Check if cron job is running
2. Verify `next_billing_date` is today or earlier
3. Check subscription status is 'active'
4. Review logs for errors

### Payment Failures

1. Verify payment method is valid
2. Check payment gateway credentials
3. Review failure reasons in `subscription_invoices` table
4. Check if customer has sufficient balance

### Metrics Not Updating

1. Run metrics calculation manually:
```bash
curl -X POST http://localhost:3000/api/subscriptions/metrics \
  -H "Content-Type: application/json" \
  -d '{"company_id":"your-company-id"}'
```

2. Check if subscriptions exist
3. Verify company_id is correct

## Best Practices

1. **Trial Periods**: Always offer trial periods for new customers
2. **Payment Methods**: Collect payment method during trial
3. **Reminders**: Send payment reminders before billing date
4. **Grace Period**: Give 7-day grace period before suspension
5. **Communication**: Keep customers informed about billing
6. **Metrics**: Monitor MRR, churn rate, and payment success rate
7. **Testing**: Test billing process in staging before production

## Next Steps

1. Integrate payment gateway for auto-charge
2. Set up email/WhatsApp notifications
3. Create customer portal for self-service
4. Add usage-based billing if needed
5. Implement advanced analytics
6. Set up monitoring and alerts

## Support

For issues or questions:
- Check the detailed README: `lib/services/SUBSCRIPTION_BILLING_README.md`
- Review API documentation
- Check database schema
- Contact development team

## Files Created

- `sql/subscription_billing_migration.sql` - Database schema
- `lib/services/subscription-billing.ts` - Core service
- `app/api/subscriptions/process-billing/route.ts` - Cron endpoint
- `app/api/subscriptions/route.ts` - CRUD operations
- `app/api/subscriptions/[id]/route.ts` - Single subscription
- `app/api/subscriptions/[id]/change-plan/route.ts` - Plan changes
- `app/api/subscriptions/metrics/route.ts` - Metrics endpoint
- `lib/services/SUBSCRIPTION_BILLING_README.md` - Detailed documentation

## Task Completion

✅ Task 18.2: Implement automatic invoice generation

The system now:
- Generates invoices automatically on billing date
- Sends invoices to customers
- Tracks invoice status
- Handles payment retries
- Calculates subscription metrics
- Supports plan changes with prorated billing
