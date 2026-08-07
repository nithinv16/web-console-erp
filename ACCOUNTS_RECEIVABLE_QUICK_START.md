# Accounts Receivable - Quick Start Guide

## Overview

The Accounts Receivable module helps you manage customer invoices, track payments, and monitor outstanding balances. This guide will help you get started quickly.

## Prerequisites

1. Database migration applied: `sql/accounts_receivable_migration.sql`
2. Sales Order module configured (for invoice generation from orders)
3. Customer records created
4. User has appropriate permissions

## Setup Steps

### 1. Apply Database Migration

Run the SQL migration to create required tables:

```bash
# Using Supabase CLI
supabase db push

# Or apply the migration file directly
psql -h your-db-host -U your-user -d your-database -f sql/accounts_receivable_migration.sql
```

### 2. Verify Tables Created

Check that these tables exist:
- `customer_invoices`
- `customer_invoice_items`
- `payments`
- `payment_allocations`
- `supplier_invoices` (for accounts payable)
- `supplier_invoice_items`

### 3. Configure Payment Methods

The system supports these payment methods out of the box:
- Cash
- Bank Transfer
- Check
- Credit Card
- UPI

You can customize these in your application settings.

## Common Tasks

### Task 1: Create Invoice from Sales Order

```typescript
import { accountsReceivableService } from '@/lib/services/accounts-receivable';

// After a sales order is confirmed and shipped
const invoice = await accountsReceivableService.createInvoiceFromSalesOrder({
  company_id: 'your-company-id',
  sales_order_id: 'sales-order-id',
  invoice_date: '2024-01-15',
  due_date: '2024-02-15', // 30 days payment term
  payment_terms: 'Net 30',
  notes: 'Thank you for your business',
  created_by: 'user-id'
});

console.log('Invoice created:', invoice.invoice_number);
```

### Task 2: Create Manual Invoice

```typescript
const invoice = await accountsReceivableService.createInvoice({
  company_id: 'your-company-id',
  customer_id: 'customer-id',
  invoice_date: '2024-01-15',
  due_date: '2024-02-15',
  items: [
    {
      product_id: 'product-id',
      description: 'Consulting Services',
      quantity: 10,
      unit_price: 100,
      discount_percentage: 0,
      discount_amount: 0,
      tax_rate: 18,
      tax_amount: 180
    }
  ],
  payment_terms: 'Net 30',
  notes: 'Professional services rendered',
  created_by: 'user-id'
});
```

### Task 3: Send Invoice to Customer

```typescript
// Mark invoice as sent (ready for email)
await accountsReceivableService.sendInvoice(invoice.id, 'user-id');

// Status changes from 'draft' to 'sent'
```

### Task 4: Record Payment

```typescript
const payment = await accountsReceivableService.recordPayment({
  company_id: 'your-company-id',
  customer_id: 'customer-id',
  payment_date: '2024-01-20',
  amount: 1180, // Full amount including tax
  payment_method: 'bank_transfer',
  reference_number: 'TXN123456',
  invoice_allocations: [
    {
      invoice_id: invoice.id,
      amount: 1180
    }
  ],
  notes: 'Payment received via bank transfer',
  created_by: 'user-id'
});

// Invoice status automatically updates to 'paid'
```

### Task 5: Record Partial Payment

```typescript
const payment = await accountsReceivableService.recordPayment({
  company_id: 'your-company-id',
  customer_id: 'customer-id',
  payment_date: '2024-01-20',
  amount: 500, // Partial payment
  payment_method: 'cash',
  invoice_allocations: [
    {
      invoice_id: invoice.id,
      amount: 500
    }
  ],
  created_by: 'user-id'
});

// Invoice status updates to 'partial'
// Balance amount: 680 (1180 - 500)
```

### Task 6: View Aging Report

```typescript
const agingReport = await accountsReceivableService.getAgingReport('your-company-id');

agingReport.forEach(customer => {
  console.log(`Customer: ${customer.customer_name}`);
  console.log(`Current: $${customer.current}`);
  console.log(`1-30 days: $${customer.days_30}`);
  console.log(`31-60 days: $${customer.days_60}`);
  console.log(`61-90 days: $${customer.days_90}`);
  console.log(`90+ days: $${customer.days_90_plus}`);
  console.log(`Total Outstanding: $${customer.total}`);
  console.log('---');
});
```

### Task 7: Send Payment Reminders

```typescript
// Send reminders for invoices due within 3 days
const count = await accountsReceivableService.sendPaymentReminders('your-company-id');
console.log(`Sent ${count} payment reminders`);
```

### Task 8: Mark Overdue Invoices

```typescript
// Mark invoices past due date as overdue
const count = await accountsReceivableService.markOverdueInvoices('your-company-id');
console.log(`Marked ${count} invoices as overdue`);
```

### Task 9: Check Customer Outstanding

```typescript
const outstanding = await accountsReceivableService.getCustomerOutstanding(
  'your-company-id',
  'customer-id'
);

console.log(`Customer outstanding balance: $${outstanding}`);
```

### Task 10: Get Invoice Details

```typescript
const invoice = await accountsReceivableService.getInvoiceById('invoice-id');

if (invoice) {
  console.log('Invoice Number:', invoice.invoice_number);
  console.log('Customer:', invoice.customer_name);
  console.log('Total:', invoice.total_amount);
  console.log('Paid:', invoice.paid_amount);
  console.log('Balance:', invoice.balance_amount);
  console.log('Status:', invoice.status);
  
  console.log('\nItems:');
  invoice.items?.forEach(item => {
    console.log(`- ${item.description}: ${item.quantity} x $${item.unit_price}`);
  });
}
```

## Using the UI

### Access Receivables Page

Navigate to: `/finance/receivables`

### View Invoices

1. The main tab shows all invoices
2. Use filters to narrow down:
   - Status (Draft, Sent, Partial, Paid, Overdue)
   - Date range
   - Customer
3. Click on invoice number to view details

### Record Payment via UI

1. Find the invoice in the list
2. Click the payment icon (💳)
3. Enter payment details:
   - Payment date
   - Amount
   - Payment method
   - Reference number
4. Click "Record Payment"

### View Aging Report

1. Click the "Aging Report" tab
2. View customer-wise outstanding amounts
3. See aging buckets (Current, 30, 60, 90, 90+ days)
4. Export to Excel if needed

### Send Reminders

1. Click "Send Reminders" button
2. System sends reminders for invoices due within 3 days
3. Success message shows count of reminders sent

## Invoice Status Flow

```
Draft → Sent → Partial → Paid
  ↓       ↓       ↓
Cancelled  Overdue  Overdue
```

- **Draft**: Invoice created but not sent
- **Sent**: Invoice sent to customer
- **Partial**: Partial payment received
- **Paid**: Fully paid
- **Overdue**: Past due date with outstanding balance
- **Cancelled**: Invoice cancelled

## Payment Terms Examples

- **Net 15**: Payment due in 15 days
- **Net 30**: Payment due in 30 days
- **Net 45**: Payment due in 45 days
- **Net 60**: Payment due in 60 days
- **Due on Receipt**: Payment due immediately

## Best Practices

### Invoice Creation
1. Always verify customer details before creating invoice
2. Double-check amounts and tax calculations
3. Add clear payment terms
4. Include reference to sales order if applicable

### Payment Recording
1. Record payments promptly
2. Always include reference number
3. Allocate to oldest invoices first
4. Verify amount doesn't exceed balance

### Aging Management
1. Review aging report weekly
2. Follow up on 30+ day items
3. Consider credit hold for 60+ day items
4. Escalate 90+ day items to management

### Reminders
1. Send reminders 3 days before due date
2. Send overdue reminders weekly
3. Personalize reminder messages
4. Track reminder effectiveness

## Scheduled Tasks

Set up these scheduled tasks (cron jobs):

### Daily Tasks
```bash
# Mark overdue invoices (run at 1 AM)
0 1 * * * node scripts/mark-overdue-invoices.js

# Send payment reminders (run at 9 AM)
0 9 * * * node scripts/send-payment-reminders.js
```

### Weekly Tasks
```bash
# Generate aging report (run Monday 8 AM)
0 8 * * 1 node scripts/generate-aging-report.js

# Send overdue reminders (run Monday 10 AM)
0 10 * * 1 node scripts/send-overdue-reminders.js
```

## Troubleshooting

### Invoice not creating
- Check customer exists and is active
- Verify user has create permission
- Check sales order status if generating from order

### Payment not recording
- Verify payment amount is valid
- Check invoice is not cancelled
- Ensure invoice has outstanding balance

### Aging report empty
- Verify invoices exist with outstanding balance
- Check invoices are not all paid or cancelled
- Ensure company_id is correct

### Reminders not sending
- Check email service is configured
- Verify invoices have valid due dates
- Ensure customer has email address

## Next Steps

1. **Email Integration**: Set up email service for sending invoices and reminders
2. **PDF Generation**: Implement PDF generation for printable invoices
3. **Payment Gateway**: Integrate online payment options
4. **Reporting**: Create custom reports for management
5. **Automation**: Set up scheduled tasks for reminders and aging

## Support

For help:
- Check the full documentation: `lib/services/ACCOUNTS_RECEIVABLE_README.md`
- Review code examples in the service file
- Contact development team for technical issues

## Related Modules

- **Sales Orders**: Generate invoices from orders
- **Customers**: Manage customer information
- **Chart of Accounts**: Journal entry integration
- **Accounts Payable**: Similar workflow for supplier invoices
