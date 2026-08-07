# B2B Invoice Workflow - Quick Start Guide

## Overview

The B2B Invoice Workflow provides comprehensive functionality for managing Business-to-Business invoices with Indian GST compliance, including GSTIN validation, automated payment reminders, and interest calculation on overdue amounts.

## Quick Setup

### 1. Run Database Migration

```bash
psql -U postgres -d your_database -f sql/b2b_invoice_workflow_migration.sql
```

This creates:
- `b2b_invoice_metadata` table
- `payment_reminders` table
- Indexes and RLS policies

### 2. Environment Variables

Add to your `.env.local`:

```env
# Optional: For cron job authentication
CRON_SECRET=your-secret-key-here

# Optional: For GST portal integration (future)
GST_PORTAL_API_KEY=your-api-key
GST_PORTAL_API_SECRET=your-api-secret
```

### 3. Mark Customers as B2B

Ensure customers have `customer_type` set to 'B2B':

```sql
UPDATE customers 
SET customer_type = 'B2B' 
WHERE gst_number IS NOT NULL;
```

## Basic Usage

### Create a B2B Invoice

```typescript
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';

const invoice = await b2bInvoiceWorkflowService.createB2BInvoice({
  company_id: 'your-company-id',
  customer_id: 'customer-id',
  customer_gstin: '27AABCU9603R1ZM', // Mandatory
  place_of_supply: '27', // State code
  invoice_date: '2024-01-15',
  payment_terms_days: 30, // Optional, defaults to customer's credit_days
  interest_rate: 18, // Optional, defaults to 18%
  items: [
    {
      product_id: 'product-id',
      description: 'Product Name',
      quantity: 10,
      unit_price: 1000,
      tax_rate: 18,
      tax_amount: 1800,
      total_amount: 11800,
    },
  ],
  created_by: 'user-id',
});

console.log('Invoice created:', invoice.invoice_number);
console.log('Due date:', invoice.payment_due_date);
console.log('Tax breakup:', invoice.tax_breakup);
```

### Validate GSTIN Before Creating Invoice

```typescript
const validation = await b2bInvoiceWorkflowService.validateGSTINRealTime(
  '27AABCU9603R1ZM'
);

if (!validation.valid) {
  console.error('Invalid GSTIN:', validation.error);
  return;
}

if (validation.status !== 'Active') {
  console.error('GSTIN is not active:', validation.status);
  return;
}

console.log('Valid GSTIN for:', validation.legal_name);
```

### Get Invoice with Interest Calculation

```typescript
const invoice = await b2bInvoiceWorkflowService.getB2BInvoiceDetails('invoice-id');

if (invoice.days_overdue > 0) {
  console.log(`Invoice is ${invoice.days_overdue} days overdue`);
  console.log(`Interest amount: ₹${invoice.interest_amount}`);
  console.log(`Total due: ₹${invoice.balance_amount + invoice.interest_amount}`);
}
```

### Send Payment Reminder

```typescript
// Manual reminder
const reminder = await b2bInvoiceWorkflowService.sendPaymentReminder(
  'invoice-id',
  'overdue', // initial | 3_days | 1_day | overdue
  'email'    // email | sms | whatsapp
);

console.log('Reminder sent:', reminder.sent_date);
```

### Get All Overdue Invoices

```typescript
const overdueInvoices = await b2bInvoiceWorkflowService.getOverdueInvoices('company-id');

overdueInvoices.forEach(invoice => {
  console.log(`${invoice.invoice_number}: ${invoice.days_overdue} days overdue`);
  console.log(`Interest: ₹${invoice.interest_amount}`);
});
```

## API Endpoints

### Create B2B Invoice

```bash
curl -X POST http://localhost:3000/api/invoices/b2b \
  -H "Content-Type: application/json" \
  -d '{
    "company_id": "uuid",
    "customer_id": "uuid",
    "customer_gstin": "27AABCU9603R1ZM",
    "place_of_supply": "27",
    "invoice_date": "2024-01-15",
    "items": [
      {
        "product_id": "uuid",
        "quantity": 10,
        "unit_price": 1000,
        "tax_rate": 18,
        "tax_amount": 1800
      }
    ],
    "created_by": "uuid"
  }'
```

### Validate GSTIN

```bash
curl -X POST http://localhost:3000/api/invoices/b2b/validate-gstin \
  -H "Content-Type: application/json" \
  -d '{"gstin": "27AABCU9603R1ZM"}'
```

### Get Invoice Details

```bash
curl http://localhost:3000/api/invoices/b2b/{invoice-id}
```

### Send Reminder

```bash
curl -X POST http://localhost:3000/api/invoices/b2b/{invoice-id}/reminders \
  -H "Content-Type: application/json" \
  -d '{
    "reminder_type": "overdue",
    "send_via": "email"
  }'
```

### Get Overdue Invoices

```bash
curl "http://localhost:3000/api/invoices/b2b?company_id={uuid}&overdue_only=true"
```

## Automated Reminders

### Setup Cron Job

Add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/invoices/b2b/reminders/process",
      "schedule": "0 9 * * *"
    }
  ]
}
```

Or use a cron service to call:

```bash
curl -X POST http://localhost:3000/api/invoices/b2b/reminders/process \
  -H "Authorization: Bearer ${CRON_SECRET}"
```

### Reminder Schedule

- **7 days before due date**: Initial reminder
- **3 days before due date**: 3-day reminder
- **1 day before due date**: 1-day reminder
- **After due date**: Overdue reminder every 7 days

## Tax Calculation

### Intrastate (Same State)

Seller in Maharashtra (27), Buyer in Maharashtra (27):
- CGST: 9% (₹90 on ₹1000)
- SGST: 9% (₹90 on ₹1000)
- Total: 18% (₹180)

### Interstate (Different States)

Seller in Maharashtra (27), Buyer in Karnataka (29):
- IGST: 18% (₹180 on ₹1000)
- Total: 18% (₹180)

## Interest Calculation

Formula: `(Principal × Rate × Days) / (365 × 100)`

Example:
- Principal: ₹10,000
- Days Overdue: 15
- Interest Rate: 18% per annum
- Interest: ₹73.97
- Total Due: ₹10,073.97

## Common Workflows

### 1. Create Invoice with Validation

```typescript
// Step 1: Validate GSTIN
const validation = await b2bInvoiceWorkflowService.validateGSTINRealTime(gstin);
if (!validation.valid || validation.status !== 'Active') {
  throw new Error('Invalid or inactive GSTIN');
}

// Step 2: Create invoice
const invoice = await b2bInvoiceWorkflowService.createB2BInvoice({
  // ... invoice data
  customer_gstin: gstin,
});

// Step 3: Send initial notification (optional)
await b2bInvoiceWorkflowService.sendPaymentReminder(
  invoice.id,
  'initial',
  'email'
);
```

### 2. Check Overdue Invoices Daily

```typescript
// Get all overdue invoices
const overdueInvoices = await b2bInvoiceWorkflowService.getOverdueInvoices(companyId);

// Send reminders for invoices overdue by 7, 14, 21 days, etc.
for (const invoice of overdueInvoices) {
  if (invoice.days_overdue % 7 === 0) {
    await b2bInvoiceWorkflowService.sendPaymentReminder(
      invoice.id,
      'overdue',
      'email'
    );
  }
}
```

### 3. Generate Overdue Report

```typescript
const overdueInvoices = await b2bInvoiceWorkflowService.getOverdueInvoices(companyId);

const report = overdueInvoices.map(inv => ({
  invoice_number: inv.invoice_number,
  customer_name: inv.customer_name,
  amount: inv.balance_amount,
  days_overdue: inv.days_overdue,
  interest: inv.interest_amount,
  total_due: inv.balance_amount + inv.interest_amount,
}));

console.table(report);
```

## Troubleshooting

### GSTIN Validation Fails

**Problem**: GSTIN validation returns invalid

**Solutions**:
1. Check GSTIN format: 15 characters (e.g., 27AABCU9603R1ZM)
2. Verify state code matches (first 2 digits)
3. Check if GSTIN is active on GST portal

### Reminders Not Sending

**Problem**: Automated reminders not being sent

**Solutions**:
1. Verify cron job is running
2. Check `CRON_SECRET` environment variable
3. Review logs in `payment_reminders` table
4. Ensure customer has email/phone in database

### Interest Not Calculating

**Problem**: Interest amount shows as 0

**Solutions**:
1. Check if invoice is actually overdue (due_date < today)
2. Verify `interest_rate` in `b2b_invoice_metadata`
3. Ensure invoice status is not 'paid' or 'cancelled'

### Tax Breakup Incorrect

**Problem**: CGST/SGST/IGST not calculated correctly

**Solutions**:
1. Verify `place_of_supply` matches customer state
2. Check company address has correct state
3. Ensure customer address is populated

## Best Practices

1. **Always validate GSTIN** before creating B2B invoices
2. **Set up automated reminders** using cron jobs
3. **Monitor overdue invoices** daily
4. **Keep customer data updated** (email, phone, address)
5. **Review interest calculations** monthly
6. **Test in staging** before production deployment
7. **Log all reminder attempts** for audit trail
8. **Handle failed reminders** gracefully

## Next Steps

1. Set up email/SMS/WhatsApp integration for reminders
2. Integrate with GST portal API for real-time GSTIN validation
3. Add e-invoice generation for invoices above threshold
4. Implement payment gateway integration
5. Create dashboard for overdue invoice monitoring
6. Add reporting and analytics

## Support

For detailed documentation, see: `lib/services/B2B_INVOICE_WORKFLOW_README.md`

For issues or questions, contact the development team.
