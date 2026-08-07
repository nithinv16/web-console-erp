# Accounts Receivable Module

## Overview

The Accounts Receivable module manages customer invoices, payments, aging reports, and automated payment reminders. It integrates seamlessly with the Sales Order module to generate invoices and track payment status.

**Requirements Fulfilled:**
- 8.1: Customer invoice generation and payment tracking
- 20.3: Automated payment reminders and aging reports

## Features

### 1. Customer Invoice Management
- **Generate from Sales Orders**: Automatically create invoices from confirmed sales orders
- **Manual Invoice Creation**: Create standalone invoices for services or ad-hoc sales
- **Invoice Status Tracking**: Draft, Sent, Partial, Paid, Overdue, Cancelled
- **Multi-line Items**: Support for multiple products/services per invoice
- **Tax and Discount Handling**: Automatic calculation of taxes and discounts

### 2. Payment Recording
- **Multiple Payment Methods**: Cash, Bank Transfer, Check, Credit Card, UPI
- **Payment Allocation**: Allocate payments to one or multiple invoices
- **Partial Payments**: Track partial payments and outstanding balances
- **Payment History**: Complete audit trail of all payments
- **Automatic Status Updates**: Invoice status updates based on payment

### 3. Aging Reports
- **Customer-wise Aging**: View outstanding amounts by customer
- **Aging Buckets**: Current, 1-30 days, 31-60 days, 61-90 days, 90+ days
- **Total Outstanding**: Quick view of total receivables
- **Overdue Tracking**: Identify overdue invoices and customers

### 4. Automated Reminders
- **Payment Reminders**: Send automated reminders 3 days before due date
- **Overdue Notifications**: Alert customers about overdue invoices
- **Bulk Operations**: Send reminders to multiple customers at once
- **Email Integration**: Ready for email service integration

## Database Schema

### Tables

#### customer_invoices
- Stores customer invoice headers
- Links to sales orders and customers
- Tracks payment status and amounts

#### customer_invoice_items
- Stores invoice line items
- Links to products
- Includes pricing, tax, and discount details

#### payments
- Unified payment table for both receivables and payables
- Tracks payment method and reference
- Links to bank accounts

#### payment_allocations
- Maps payments to invoices
- Supports partial allocations
- Tracks allocated amounts

### Views

#### accounts_receivable_aging
- Pre-calculated aging report
- Groups by customer
- Shows aging buckets

## API Reference

### AccountsReceivableService

#### getInvoices(companyId, filters?)
Get all customer invoices with optional filters.

```typescript
const invoices = await accountsReceivableService.getInvoices(companyId, {
  status: 'sent',
  customer_id: 'customer-uuid',
  from_date: '2024-01-01',
  to_date: '2024-12-31',
  overdue: true
});
```

#### getInvoiceById(id)
Get a single invoice by ID with items.

```typescript
const invoice = await accountsReceivableService.getInvoiceById(invoiceId);
```

#### createInvoiceFromSalesOrder(request)
Generate invoice from a sales order.

```typescript
const invoice = await accountsReceivableService.createInvoiceFromSalesOrder({
  company_id: companyId,
  sales_order_id: salesOrderId,
  invoice_date: '2024-01-15',
  due_date: '2024-02-15',
  payment_terms: 'Net 30',
  notes: 'Thank you for your business',
  created_by: userId
});
```

#### createInvoice(request)
Create a manual invoice.

```typescript
const invoice = await accountsReceivableService.createInvoice({
  company_id: companyId,
  customer_id: customerId,
  invoice_date: '2024-01-15',
  due_date: '2024-02-15',
  items: [
    {
      product_id: productId,
      description: 'Product Name',
      quantity: 10,
      unit_price: 100,
      discount_percentage: 5,
      discount_amount: 50,
      tax_rate: 18,
      tax_amount: 171
    }
  ],
  payment_terms: 'Net 30',
  created_by: userId
});
```

#### sendInvoice(id, userId)
Mark invoice as sent (ready for email integration).

```typescript
await accountsReceivableService.sendInvoice(invoiceId, userId);
```

#### recordPayment(request)
Record a payment against one or more invoices.

```typescript
const payment = await accountsReceivableService.recordPayment({
  company_id: companyId,
  customer_id: customerId,
  payment_date: '2024-01-20',
  amount: 1000,
  payment_method: 'bank_transfer',
  reference_number: 'TXN123456',
  invoice_allocations: [
    { invoice_id: invoice1Id, amount: 600 },
    { invoice_id: invoice2Id, amount: 400 }
  ],
  notes: 'Payment received',
  created_by: userId
});
```

#### getAgingReport(companyId)
Generate accounts receivable aging report.

```typescript
const agingReport = await accountsReceivableService.getAgingReport(companyId);
// Returns array of { customer_id, customer_name, current, days_30, days_60, days_90, days_90_plus, total }
```

#### sendPaymentReminders(companyId)
Send payment reminders for invoices due within 3 days.

```typescript
const count = await accountsReceivableService.sendPaymentReminders(companyId);
console.log(`Sent ${count} reminders`);
```

#### markOverdueInvoices(companyId)
Mark invoices past due date as overdue.

```typescript
const count = await accountsReceivableService.markOverdueInvoices(companyId);
console.log(`Marked ${count} invoices as overdue`);
```

#### getCustomerOutstanding(companyId, customerId)
Get total outstanding balance for a customer.

```typescript
const outstanding = await accountsReceivableService.getCustomerOutstanding(
  companyId,
  customerId
);
```

## UI Components

### Receivables Page (`/finance/receivables`)
- **Summary Cards**: Total invoiced, paid, outstanding, overdue
- **Invoice List**: Filterable table of all invoices
- **Aging Report Tab**: Customer-wise aging analysis
- **Quick Actions**: Send invoice, record payment, send reminders
- **Filters**: Status, customer, date range

### Payment Dialog
- Record payments against invoices
- Select payment method and date
- Enter reference number
- Automatic balance calculation

## Integration Points

### Sales Order Module
- Invoices can be generated from sales orders
- Payment status updates reflected in sales orders
- Automatic linking of invoice to source order

### Journal Entry Module
- Payment receipts create journal entries
- Debit: Bank Account
- Credit: Accounts Receivable
- Integration ready (placeholder in code)

### Customer Module
- Invoice list per customer
- Outstanding balance tracking
- Credit limit validation

## Workflow

### Invoice Creation from Sales Order
1. Sales order is confirmed and shipped
2. User creates invoice from sales order
3. Invoice items copied from sales order
4. Invoice status: Draft
5. User reviews and sends invoice
6. Invoice status: Sent
7. Email sent to customer (when integrated)

### Payment Recording
1. Customer makes payment
2. User records payment with details
3. Payment allocated to invoice(s)
4. Invoice status updated (Partial/Paid)
5. Sales order payment status updated
6. Journal entry created (when integrated)

### Aging and Reminders
1. Scheduled job runs daily
2. Mark overdue invoices
3. Identify invoices due within 3 days
4. Send payment reminders
5. Generate aging reports

## Configuration

### Payment Terms
Common payment terms can be configured:
- Net 15
- Net 30
- Net 45
- Net 60
- Due on Receipt
- Custom terms

### Payment Methods
Supported payment methods:
- Cash
- Bank Transfer
- Check
- Credit Card
- UPI
- Custom methods

### Reminder Schedule
- Default: 3 days before due date
- Can be customized per company
- Multiple reminder levels possible

## Best Practices

### Invoice Numbering
- Format: INV{YEAR}{6-digit-sequence}
- Example: INV2024000001
- Unique per company
- Sequential numbering

### Payment Allocation
- Always allocate to oldest invoices first
- Partial payments allowed
- Track allocation history
- Prevent over-allocation

### Aging Reports
- Run daily to mark overdue
- Review weekly with management
- Follow up on 60+ day items
- Consider credit holds for 90+ days

### Data Integrity
- Invoice totals calculated automatically
- Balance updated on payment
- Status transitions validated
- Audit trail maintained

## Future Enhancements

### Planned Features
1. **Email Integration**: Send invoices and reminders via email
2. **PDF Generation**: Generate printable invoice PDFs
3. **Recurring Invoices**: Automatic invoice generation for subscriptions
4. **Credit Notes**: Issue credit notes for returns/adjustments
5. **Payment Plans**: Set up installment payment schedules
6. **Customer Portal**: Allow customers to view and pay invoices online
7. **Payment Gateway**: Integrate with Razorpay/Stripe for online payments
8. **Dunning Process**: Automated escalation for overdue accounts
9. **Cash Application**: Automatic matching of bank deposits to invoices
10. **Multi-currency**: Support for foreign currency invoices

### Integration Opportunities
- Accounting software (QuickBooks, Tally)
- Payment gateways (Razorpay, Stripe, PayU)
- Email services (SendGrid, AWS SES)
- SMS services (Twilio, AWS SNS)
- Document storage (AWS S3, Google Drive)

## Troubleshooting

### Common Issues

**Invoice not generating from sales order**
- Verify sales order is confirmed
- Check user permissions
- Ensure customer has valid details

**Payment not updating invoice**
- Verify payment amount doesn't exceed balance
- Check invoice allocation
- Ensure invoice is not cancelled

**Aging report showing incorrect amounts**
- Run mark overdue function
- Verify due dates are correct
- Check for cancelled invoices

**Reminders not sending**
- Verify email service is configured
- Check reminder schedule settings
- Ensure invoices have valid due dates

## Support

For issues or questions:
1. Check this documentation
2. Review the code comments
3. Check the database schema
4. Contact the development team

## Version History

- **v1.0.0** (2024-01-15): Initial implementation
  - Customer invoice management
  - Payment recording
  - Aging reports
  - Payment reminders
