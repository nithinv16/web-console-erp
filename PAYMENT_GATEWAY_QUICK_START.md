# Payment Gateway Integration - Quick Start Guide

## Overview

The payment gateway integration provides a unified interface for accepting digital payments through popular Indian payment gateways including Razorpay, Paytm, PhonePe, and UPI.

## ✅ What's Implemented

### Database Schema (Complete)
- ✅ Payment gateway configuration tables
- ✅ Payment transaction tracking
- ✅ Payment link generation
- ✅ Refund management
- ✅ Settlement reconciliation
- ✅ Automatic triggers for invoice updates
- ✅ Row-level security policies

### Core Services (Complete)
- ✅ Payment Gateway Adapter service
- ✅ Multi-gateway support (Razorpay, Paytm, PhonePe, UPI)
- ✅ Payment link generation
- ✅ Payment verification
- ✅ Refund initiation
- ✅ Settlement reporting

### Features
- ✅ Automatic invoice status updates on payment
- ✅ Exponential backoff retry for failed payments
- ✅ Net amount calculation (amount - fees - GST)
- ✅ Payment reminder scheduling
- ✅ QR code generation for UPI payments
- ✅ Split payment support

## 🚧 What's Pending

### Gateway SDK Integration (TODO)
- ⏳ Razorpay SDK integration
- ⏳ Paytm SDK integration
- ⏳ PhonePe SDK integration
- ⏳ Actual API calls to gateways

### API Routes (TODO)
- ⏳ `/api/payments/gateways` - Gateway configuration CRUD
- ⏳ `/api/payments/links` - Payment link generation
- ⏳ `/api/payments/webhooks/[provider]` - Webhook handlers
- ⏳ `/api/payments/reconcile` - Reconciliation endpoints
- ⏳ `/api/payments/refunds` - Refund management

### UI Components (TODO)
- ⏳ Payment gateway configuration page
- ⏳ Payment link generation interface
- ⏳ Payment reconciliation dashboard
- ⏳ Settlement reports
- ⏳ Refund management UI

## Quick Setup

### 1. Run Database Migration

```bash
# Apply the payment gateway migration
psql -U postgres -d your_database -f sql/payment_gateway_migration.sql
```

This creates:
- `payment_gateways` - Gateway configurations
- `payment_transactions` - Transaction records
- `payment_links` - Generated payment links
- `payment_reminders` - Scheduled reminders
- `payment_refunds` - Refund records
- `gateway_settlements` - Settlement data

### 2. Configure Payment Gateway

```typescript
import { createClient } from '@/lib/supabase';

const supabase = createClient();

// Add Razorpay gateway
const { data: gateway } = await supabase
  .from('payment_gateways')
  .insert({
    company_id: 'your-company-id',
    provider: 'razorpay',
    display_name: 'Razorpay',
    is_active: true,
    is_default: true,
    config: {
      apiKey: process.env.RAZORPAY_KEY_ID,
      apiSecret: process.env.RAZORPAY_KEY_SECRET,
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
    },
  })
  .select()
  .single();
```

### 3. Create Payment Link

```typescript
import { paymentGatewayAdapter } from '@/lib/services/payment-gateway-adapter';

// Generate payment link for an invoice
const paymentLink = await paymentGatewayAdapter.createPaymentLink(companyId, {
  invoiceId: invoice.id,
  customerId: customer.id,
  amount: 10000, // ₹10,000
  currency: 'INR',
  description: `Payment for Invoice #${invoice.invoice_number}`,
  expiresIn: 24, // 24 hours
  notifyCustomer: true,
});

// Share with customer
console.log('Payment Link:', paymentLink.shortUrl);
console.log('QR Code:', paymentLink.qrCodeUrl);
```

### 4. Handle Webhook (Example)

```typescript
// app/api/payments/webhooks/razorpay/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { paymentGatewayAdapter } from '@/lib/services/payment-gateway-adapter';

export async function POST(request: NextRequest) {
  const body = await request.json();
  
  // Verify webhook signature (implement this)
  // ...
  
  if (body.event === 'payment.captured') {
    const payment = body.payload.payment.entity;
    
    // Verify and update payment status
    await paymentGatewayAdapter.verifyPayment(
      companyId,
      payment.id
    );
  }
  
  return NextResponse.json({ status: 'ok' });
}
```

## Environment Variables

Add these to your `.env.local`:

```bash
# Razorpay
RAZORPAY_KEY_ID=rzp_test_xxxxx
RAZORPAY_KEY_SECRET=your_secret_key
RAZORPAY_WEBHOOK_SECRET=whsec_xxxxx

# Paytm
PAYTM_MERCHANT_ID=MERCHANT_ID
PAYTM_MERCHANT_KEY=merchant_key
PAYTM_WEBSITE=WEBSTAGING
PAYTM_INDUSTRY_TYPE=Retail
PAYTM_CHANNEL_ID=WEB

# PhonePe
PHONEPE_MERCHANT_ID=merchant_id
PHONEPE_SALT_KEY=salt_key
PHONEPE_SALT_INDEX=1
PHONEPE_ENVIRONMENT=SANDBOX

# UPI
UPI_ID=merchant@upi
UPI_NAME=Your Business Name
```

## Usage Examples

### Example 1: Generate Payment Link for Invoice

```typescript
async function generateInvoicePaymentLink(invoiceId: string) {
  const supabase = createClient();
  
  // Get invoice details
  const { data: invoice } = await supabase
    .from('invoices')
    .select('*, customers(*)')
    .eq('id', invoiceId)
    .single();
  
  if (!invoice) return null;
  
  // Generate payment link
  const paymentLink = await paymentGatewayAdapter.createPaymentLink(
    invoice.company_id,
    {
      invoiceId: invoice.id,
      customerId: invoice.customer_id,
      amount: invoice.total_amount - (invoice.paid_amount || 0),
      description: `Payment for Invoice #${invoice.invoice_number}`,
      customerNotes: `Due Date: ${invoice.due_date}`,
      expiresIn: 72, // 3 days
      notifyCustomer: true,
    }
  );
  
  // Send to customer via email/SMS/WhatsApp
  await sendPaymentLinkToCustomer(invoice.customers, paymentLink);
  
  return paymentLink;
}
```

### Example 2: Check Payment Status

```typescript
async function checkPaymentStatus(transactionId: string) {
  const verification = await paymentGatewayAdapter.verifyPayment(
    companyId,
    transactionId
  );
  
  if (!verification) {
    console.error('Payment verification failed');
    return;
  }
  
  console.log('Payment Status:', verification.status);
  console.log('Amount:', verification.amount);
  console.log('Method:', verification.paymentMethod);
  
  if (verification.status === 'success') {
    // Payment successful - invoice already updated via trigger
    console.log('Payment successful!');
  } else if (verification.status === 'failed') {
    // Schedule retry or notify customer
    console.log('Payment failed - retry scheduled');
  }
}
```

### Example 3: Process Refund

```typescript
async function processRefund(paymentTransactionId: string, amount: number) {
  const refund = await paymentGatewayAdapter.initiateRefund(companyId, {
    paymentTransactionId,
    amount,
    reason: 'Customer requested refund',
    notes: 'Approved by manager on 2024-01-15',
  });
  
  if (!refund) {
    console.error('Refund initiation failed');
    return;
  }
  
  console.log('Refund ID:', refund.refundId);
  console.log('Status:', refund.status);
  
  // Notify customer about refund
  await notifyCustomerAboutRefund(refund);
}
```

### Example 4: Get Daily Settlement Report

```typescript
async function getDailySettlementReport(date: Date) {
  const settlements = await paymentGatewayAdapter.getSettlementReport(
    companyId,
    date
  );
  
  let totalGross = 0;
  let totalFees = 0;
  let totalNet = 0;
  
  settlements.forEach(settlement => {
    console.log('Settlement ID:', settlement.settlementId);
    console.log('Transactions:', settlement.transactionCount);
    console.log('Gross Amount:', settlement.grossAmount);
    console.log('Gateway Fees:', settlement.gatewayFees);
    console.log('GST on Fees:', settlement.gstOnFees);
    console.log('Net Amount:', settlement.netAmount);
    console.log('---');
    
    totalGross += settlement.grossAmount;
    totalFees += settlement.gatewayFees + settlement.gstOnFees;
    totalNet += settlement.netAmount;
  });
  
  console.log('Total Gross:', totalGross);
  console.log('Total Fees:', totalFees);
  console.log('Total Net:', totalNet);
}
```

## Database Queries

### Get Pending Payments

```sql
SELECT * FROM v_pending_payments
WHERE company_id = 'company-uuid'
  AND payment_status IN ('overdue', 'due_today', 'due_soon')
ORDER BY due_date ASC;
```

### Get Payment Summary by Gateway

```sql
SELECT * FROM v_payment_summary
WHERE company_id = 'company-uuid'
  AND payment_date >= CURRENT_DATE - INTERVAL '30 days'
ORDER BY payment_date DESC, gateway_name;
```

### Get Failed Payments for Retry

```sql
SELECT 
  pt.*,
  i.invoice_number,
  c.name as customer_name,
  c.email,
  c.phone
FROM payment_transactions pt
JOIN invoices i ON pt.invoice_id = i.id
JOIN customers c ON pt.customer_id = c.id
WHERE pt.status = 'failed'
  AND pt.retry_count < pt.max_retries
  AND pt.next_retry_at <= NOW()
ORDER BY pt.next_retry_at ASC;
```

## Testing

### Test with Razorpay Test Mode

```typescript
// Use test credentials
const testConfig = {
  apiKey: 'rzp_test_xxxxx',
  apiSecret: 'test_secret',
};

// Test cards
const testCards = {
  success: '4111 1111 1111 1111',
  failure: '4000 0000 0000 0002',
  '3d_secure': '4000 0027 6000 3184',
};
```

## Troubleshooting

### Payment Link Not Working
- Check gateway configuration is active
- Verify API keys are correct
- Check link expiry date
- Ensure customer has valid email/phone

### Payment Not Updating Invoice
- Check webhook is configured correctly
- Verify webhook signature validation
- Check database triggers are enabled
- Review payment_transactions table for status

### Refund Failed
- Verify original payment was successful
- Check refund amount doesn't exceed payment
- Ensure gateway supports refunds
- Check gateway account balance

## Next Steps

1. **Implement Gateway SDKs**: Add actual Razorpay, Paytm, PhonePe SDK calls
2. **Create API Routes**: Build webhook handlers and payment APIs
3. **Build UI Components**: Create payment management interfaces
4. **Add Payment Reminders**: Implement scheduled reminder system
5. **Setup Monitoring**: Add alerts for failed payments and settlements

## Support

- **Razorpay Docs**: https://razorpay.com/docs/
- **Paytm Docs**: https://developer.paytm.com/
- **PhonePe Docs**: https://developer.phonepe.com/
- **UPI Docs**: https://www.npci.org.in/what-we-do/upi

## Status Summary

✅ **Complete**: Database schema, core service, payment flow logic
⏳ **Pending**: Gateway SDK integration, API routes, UI components
🎯 **Next**: Implement Razorpay SDK and webhook handlers

---

**Task Status**: Subtask 4.1 Complete ✅
**Created**: 2024-01-15
**Last Updated**: 2024-01-15
