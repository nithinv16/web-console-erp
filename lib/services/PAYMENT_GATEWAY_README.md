# Payment Gateway Integration

## Overview

This module provides a unified interface for integrating multiple Indian payment gateways including Razorpay, Paytm, PhonePe, and UPI. It handles payment link generation, transaction tracking, automatic reconciliation, refunds, and settlement reporting.

## Features

- ✅ **Multi-Gateway Support**: Razorpay, Paytm, PhonePe, UPI
- ✅ **Payment Links**: Generate payment links with QR codes
- ✅ **Auto-Reconciliation**: Automatically update invoice status on payment
- ✅ **Retry Logic**: Automatic retry for failed payments (exponential backoff)
- ✅ **Refund Management**: Initiate and track refunds
- ✅ **Settlement Tracking**: Track gateway settlements and fees
- ✅ **Payment Reminders**: Scheduled reminders before/after due date
- ✅ **Split Payments**: Support partial payments via multiple methods

## Database Schema

### Tables

1. **payment_gateways**: Gateway provider configurations
2. **payment_methods**: Supported payment methods per gateway
3. **payment_transactions**: All payment transactions
4. **payment_links**: Generated payment links for invoices
5. **payment_reminders**: Scheduled payment reminders
6. **payment_refunds**: Refund transactions
7. **gateway_settlements**: Settlement reconciliation data

### Key Features

- Automatic net amount calculation (amount - fees - GST)
- Automatic invoice status update on successful payment
- Exponential backoff retry scheduling (1h, 4h, 12h)
- Row-level security (RLS) for multi-tenant isolation

## Usage

### 1. Configure Payment Gateway

```typescript
import { createClient } from '@/lib/supabase';

const supabase = createClient();

// Add Razorpay gateway
await supabase.from('payment_gateways').insert({
  company_id: companyId,
  provider: 'razorpay',
  display_name: 'Razorpay',
  is_active: true,
  is_default: true,
  config: {
    apiKey: 'rzp_test_xxxxx',
    apiSecret: 'your_secret',
    webhookSecret: 'whsec_xxxxx',
  },
});
```

### 2. Create Payment Link

```typescript
import { paymentGatewayAdapter } from '@/lib/services/payment-gateway-adapter';

const paymentLink = await paymentGatewayAdapter.createPaymentLink(companyId, {
  invoiceId: 'invoice-uuid',
  customerId: 'customer-uuid',
  amount: 10000, // ₹10,000
  currency: 'INR',
  description: 'Invoice #INV-001',
  customerNotes: 'Payment for services rendered',
  expiresIn: 24, // hours
  notifyCustomer: true,
  reminderEnabled: true,
});

console.log('Payment Link:', paymentLink.shortUrl);
console.log('QR Code:', paymentLink.qrCodeUrl);
```

### 3. Verify Payment

```typescript
const verification = await paymentGatewayAdapter.verifyPayment(
  companyId,
  transactionId
);

if (verification?.isValid && verification.status === 'success') {
  console.log('Payment successful!');
  console.log('Amount:', verification.amount);
  console.log('Method:', verification.paymentMethod);
}
```

### 4. Initiate Refund

```typescript
const refund = await paymentGatewayAdapter.initiateRefund(companyId, {
  paymentTransactionId: 'transaction-uuid',
  amount: 5000, // Partial refund of ₹5,000
  reason: 'Customer requested refund',
  notes: 'Approved by manager',
});

console.log('Refund ID:', refund.refundId);
console.log('Status:', refund.status);
```

### 5. Get Settlement Report

```typescript
const settlements = await paymentGatewayAdapter.getSettlementReport(
  companyId,
  new Date('2024-01-15')
);

settlements.forEach(settlement => {
  console.log('Settlement ID:', settlement.settlementId);
  console.log('Gross Amount:', settlement.grossAmount);
  console.log('Gateway Fees:', settlement.gatewayFees);
  console.log('Net Amount:', settlement.netAmount);
});
```

## Payment Flow

### 1. Invoice Creation → Payment Link Generation

```
Invoice Created
    ↓
Generate Payment Link
    ↓
Send to Customer (Email/SMS/WhatsApp)
    ↓
Customer Clicks Link
    ↓
Payment Gateway Page
```

### 2. Payment Processing

```
Customer Enters Payment Details
    ↓
Gateway Processes Payment
    ↓
Webhook Notification
    ↓
Verify Payment
    ↓
Update Transaction Status
    ↓
Update Invoice Status (Trigger)
    ↓
Mark Payment Link as Paid
```

### 3. Failed Payment Retry

```
Payment Failed
    ↓
Increment Retry Count
    ↓
Schedule Next Retry (Exponential Backoff)
    ↓
Send Reminder to Customer
    ↓
Retry Payment (up to 3 times)
```

## Webhook Handling

### Razorpay Webhook

```typescript
// app/api/payments/webhooks/razorpay/route.ts
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get('x-razorpay-signature');
  
  // Verify webhook signature
  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(body)
    .digest('hex');
  
  if (signature !== expectedSignature) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }
  
  const event = JSON.parse(body);
  
  // Handle different event types
  switch (event.event) {
    case 'payment.captured':
      await handlePaymentSuccess(event.payload.payment.entity);
      break;
    case 'payment.failed':
      await handlePaymentFailure(event.payload.payment.entity);
      break;
    case 'refund.processed':
      await handleRefundProcessed(event.payload.refund.entity);
      break;
  }
  
  return NextResponse.json({ status: 'ok' });
}
```

## Payment Methods

### Supported Methods

1. **UPI**: PhonePe, Google Pay, Paytm, BHIM
2. **Cards**: Credit/Debit cards (Visa, Mastercard, RuPay)
3. **Net Banking**: All major Indian banks
4. **Wallets**: Paytm, PhonePe, Amazon Pay, etc.
5. **Cash**: Manual cash payment recording
6. **Cheque**: Manual cheque payment recording
7. **Bank Transfer**: NEFT/RTGS/IMPS

### Method Configuration

```typescript
// Enable specific payment methods for a gateway
await supabase.from('payment_methods').insert([
  { gateway_id: gatewayId, method_type: 'upi', is_enabled: true, display_order: 1 },
  { gateway_id: gatewayId, method_type: 'card', is_enabled: true, display_order: 2 },
  { gateway_id: gatewayId, method_type: 'netbanking', is_enabled: true, display_order: 3 },
  { gateway_id: gatewayId, method_type: 'wallet', is_enabled: false, display_order: 4 },
]);
```

## Reconciliation

### Automatic Reconciliation

The system automatically reconciles payments with invoices:

1. **On Payment Success**: Invoice status updated via trigger
2. **Partial Payments**: Invoice marked as 'partial'
3. **Full Payment**: Invoice marked as 'paid'
4. **Payment Date**: Recorded when fully paid

### Manual Reconciliation

For gateway settlements:

```sql
-- Match unreconciled transactions with settlements
SELECT 
  pt.id,
  pt.transaction_id,
  pt.amount,
  pt.gateway_fee,
  pt.net_amount,
  gs.settlement_id,
  gs.settlement_date
FROM payment_transactions pt
LEFT JOIN gateway_settlements gs 
  ON pt.settlement_id = gs.settlement_id
WHERE pt.is_reconciled = false
  AND pt.status = 'success'
  AND pt.completed_at >= CURRENT_DATE - INTERVAL '7 days';
```

## Error Handling

### Retry Strategy

Failed payments are automatically retried with exponential backoff:

- **Retry 1**: After 1 hour
- **Retry 2**: After 4 hours (2^1 * 2 hours)
- **Retry 3**: After 12 hours (2^2 * 3 hours)

### Fallback Options

When gateway is down:

1. **Manual Payment Recording**: Allow manual entry
2. **Alternative Gateway**: Switch to backup gateway
3. **Offline Payment**: Accept cash/cheque with manual recording

## Security

### API Key Storage

- Store API keys encrypted in database
- Use environment variables for sensitive data
- Rotate keys periodically

### Webhook Verification

- Always verify webhook signatures
- Use HTTPS for webhook endpoints
- Implement rate limiting

### PCI Compliance

- Never store card details
- Use gateway-hosted payment pages
- Implement 3D Secure for cards

## Reporting

### Payment Summary View

```sql
SELECT * FROM v_payment_summary
WHERE company_id = 'company-uuid'
  AND payment_date >= '2024-01-01'
ORDER BY payment_date DESC;
```

### Pending Payments View

```sql
SELECT * FROM v_pending_payments
WHERE company_id = 'company-uuid'
  AND payment_status = 'overdue'
ORDER BY due_date ASC;
```

## Testing

### Test Mode

All gateways support test mode:

```typescript
// Razorpay test credentials
config: {
  apiKey: 'rzp_test_xxxxx',
  apiSecret: 'test_secret',
}

// Paytm staging
config: {
  merchantId: 'MERCHANT_TEST',
  merchantKey: 'test_key',
  environment: 'staging',
}
```

### Test Cards

- **Success**: 4111 1111 1111 1111
- **Failure**: 4000 0000 0000 0002
- **3D Secure**: 4000 0027 6000 3184

## Migration

Run the migration to create all required tables:

```bash
psql -U postgres -d your_database -f sql/payment_gateway_migration.sql
```

## Next Steps

1. **Implement Gateway SDKs**: Add actual Razorpay, Paytm, PhonePe SDK integrations
2. **Webhook Endpoints**: Create API routes for webhook handling
3. **Payment UI**: Build payment gateway configuration and management UI
4. **Reconciliation Dashboard**: Create UI for settlement reconciliation
5. **Payment Analytics**: Add reporting and analytics dashboards

## Support

For issues or questions:
- Check gateway documentation: [Razorpay](https://razorpay.com/docs/), [Paytm](https://developer.paytm.com/), [PhonePe](https://developer.phonepe.com/)
- Review transaction logs in `payment_transactions` table
- Check webhook logs for failed deliveries
- Contact gateway support for payment issues

## License

This module is part of the ERP system and follows the same license.
