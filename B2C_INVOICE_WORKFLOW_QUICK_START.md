# B2C Invoice Workflow - Quick Start Guide

## Overview

The B2C Invoice Workflow provides a simplified invoicing system for Business-to-Consumer transactions with the following features:

- **Optional GSTIN**: GSTIN is optional for B2C customers (unlike B2B where it's mandatory)
- **Simplified Invoice Format**: Streamlined invoice template focused on essential information
- **Instant Payment Recording**: Support for cash, UPI, and card payments with immediate recording
- **Automatic Receipt Generation**: Receipts are automatically generated upon payment
- **Daily Sales Summary**: End-of-day reconciliation reports

## Requirements Addressed

- **Requirement 2.3**: Optional GSTIN for B2C, simplified invoice format, instant payment recording
- **Requirement 2.7**: Support cash/UPI/card payments with instant recording, automatic receipt generation

## Database Setup

Run the migration to create the required tables:

```bash
# Apply the B2C invoice workflow migration
psql -U your_user -d your_database -f sql/b2c_invoice_workflow_migration.sql
```

This creates:
- `b2c_invoice_metadata` - Stores B2C-specific invoice metadata
- `b2c_payment_records` - Tracks instant payments with receipt numbers

## API Endpoints

### 1. Create B2C Invoice

**POST** `/api/invoices/b2c`

Create a new B2C invoice with optional instant payment recording.

**Request Body:**
```json
{
  "company_id": "uuid",
  "customer_id": "uuid",
  "invoice_date": "2024-01-15",
  "due_date": "2024-01-15",
  "items": [
    {
      "product_id": "uuid",
      "description": "Product Name",
      "quantity": 2,
      "unit_price": 100.00,
      "tax_rate": 18,
      "tax_amount": 36.00,
      "total_amount": 236.00
    }
  ],
  "notes": "Thank you for your purchase",
  "created_by": "uuid",
  "customer_gstin": "22AAAAA0000A1Z5",
  "payment_method": "upi",
  "payment_amount": 236.00,
  "payment_reference": "UPI123456789"
}
```

**Optional Fields:**
- `customer_gstin` - Customer GSTIN (optional for B2C)
- `payment_method` - cash, upi, card, or credit
- `payment_amount` - Amount paid instantly
- `payment_reference` - UPI transaction ID, card reference, etc.

**Response:**
```json
{
  "id": "uuid",
  "invoice_number": "INV-2024-0001",
  "customer_id": "uuid",
  "invoice_date": "2024-01-15",
  "total_amount": 236.00,
  "paid_amount": 236.00,
  "balance_amount": 0.00,
  "status": "paid",
  "customer_gstin": "22AAAAA0000A1Z5",
  "simplified_format": true,
  "payment_method": "upi",
  "receipt_generated": true,
  "receipt_number": "RCP-2024-0001"
}
```

### 2. Get B2C Invoices

**GET** `/api/invoices/b2c?company_id=uuid&status=paid&payment_method=upi`

Retrieve B2C invoices with optional filters.

**Query Parameters:**
- `company_id` (required) - Company UUID
- `status` (optional) - Invoice status (draft, pending, paid, etc.)
- `from_date` (optional) - Start date (YYYY-MM-DD)
- `to_date` (optional) - End date (YYYY-MM-DD)
- `payment_method` (optional) - cash, upi, card, or credit

**Response:**
```json
[
  {
    "id": "uuid",
    "invoice_number": "INV-2024-0001",
    "customer_id": "uuid",
    "invoice_date": "2024-01-15",
    "total_amount": 236.00,
    "paid_amount": 236.00,
    "balance_amount": 0.00,
    "status": "paid",
    "customer_gstin": "22AAAAA0000A1Z5",
    "simplified_format": true,
    "payment_method": "upi",
    "receipt_generated": true,
    "receipt_number": "RCP-2024-0001"
  }
]
```

### 3. Get B2C Invoice Details

**GET** `/api/invoices/b2c/[id]`

Get detailed information for a specific B2C invoice.

**Response:**
```json
{
  "id": "uuid",
  "invoice_number": "INV-2024-0001",
  "customer_id": "uuid",
  "invoice_date": "2024-01-15",
  "total_amount": 236.00,
  "paid_amount": 236.00,
  "balance_amount": 0.00,
  "status": "paid",
  "items": [
    {
      "product_id": "uuid",
      "description": "Product Name",
      "quantity": 2,
      "unit_price": 100.00,
      "tax_amount": 36.00,
      "total_amount": 236.00
    }
  ],
  "customer_gstin": "22AAAAA0000A1Z5",
  "simplified_format": true,
  "payment_method": "upi",
  "receipt_generated": true,
  "receipt_number": "RCP-2024-0001"
}
```

### 4. Record Instant Payment

**POST** `/api/invoices/b2c/[id]/payment`

Record an instant payment for a B2C invoice (for invoices created without payment).

**Request Body:**
```json
{
  "payment_method": "cash",
  "payment_amount": 236.00,
  "payment_reference": "CASH-001",
  "payment_date": "2024-01-15",
  "recorded_by": "uuid"
}
```

**Response:**
```json
{
  "id": "uuid",
  "invoice_id": "uuid",
  "payment_method": "cash",
  "payment_amount": 236.00,
  "payment_reference": "CASH-001",
  "payment_date": "2024-01-15",
  "recorded_by": "uuid",
  "receipt_number": "RCP-2024-0001"
}
```

### 5. Get Payment Records

**GET** `/api/invoices/b2c/[id]/payment`

Get all payment records for a B2C invoice.

**Response:**
```json
[
  {
    "id": "uuid",
    "invoice_id": "uuid",
    "payment_method": "upi",
    "payment_amount": 236.00,
    "payment_reference": "UPI123456789",
    "payment_date": "2024-01-15",
    "receipt_number": "RCP-2024-0001"
  }
]
```

### 6. Generate Receipt

**GET** `/api/invoices/b2c/[id]/receipt`

Generate and retrieve receipt for a B2C invoice.

**Response:**
```json
{
  "receipt_number": "RCP-2024-0001",
  "invoice_id": "uuid",
  "invoice_number": "INV-2024-0001",
  "customer_name": "John Doe",
  "payment_date": "2024-01-15",
  "payment_method": "upi",
  "amount_paid": 236.00,
  "items_summary": "Product Name (2), Another Product (1)",
  "company_name": "My Company Pvt Ltd"
}
```

### 7. Daily Sales Summary

**GET** `/api/invoices/b2c/daily-summary?company_id=uuid&date=2024-01-15`

Get daily sales summary for B2C transactions (useful for end-of-day reconciliation).

**Query Parameters:**
- `company_id` (required) - Company UUID
- `date` (required) - Date in YYYY-MM-DD format

**Response:**
```json
{
  "total_invoices": 25,
  "total_amount": 15000.00,
  "cash_amount": 5000.00,
  "upi_amount": 8000.00,
  "card_amount": 2000.00,
  "credit_amount": 0.00,
  "receipts_generated": 25
}
```

## Usage Examples

### Example 1: Create B2C Invoice with Cash Payment

```typescript
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';

const invoice = await b2cInvoiceWorkflowService.createB2CInvoice({
  company_id: 'company-uuid',
  invoice_type: 'sales',
  customer_id: 'customer-uuid',
  invoice_date: '2024-01-15',
  items: [
    {
      product_id: 'product-uuid',
      description: 'Product Name',
      quantity: 2,
      unit_price: 100.00,
      tax_rate: 18,
      tax_amount: 36.00,
      total_amount: 236.00,
    },
  ],
  created_by: 'user-uuid',
  payment_method: 'cash',
  payment_amount: 236.00,
});

console.log('Invoice created:', invoice.invoice_number);
console.log('Receipt number:', invoice.receipt_number);
```

### Example 2: Create B2C Invoice with Credit (Pay Later)

```typescript
const invoice = await b2cInvoiceWorkflowService.createB2CInvoice({
  company_id: 'company-uuid',
  invoice_type: 'sales',
  customer_id: 'customer-uuid',
  invoice_date: '2024-01-15',
  due_date: '2024-01-30',
  items: [
    {
      description: 'Product Name',
      quantity: 1,
      unit_price: 500.00,
      tax_rate: 18,
      tax_amount: 90.00,
      total_amount: 590.00,
    },
  ],
  created_by: 'user-uuid',
  payment_method: 'credit',
});

console.log('Invoice created:', invoice.invoice_number);
console.log('Payment due date:', invoice.due_date);
```

### Example 3: Record Payment Later

```typescript
// For invoices created with credit, record payment when received
const paymentRecord = await b2cInvoiceWorkflowService.recordInstantPayment({
  invoice_id: 'invoice-uuid',
  payment_method: 'upi',
  payment_amount: 590.00,
  payment_reference: 'UPI987654321',
  payment_date: '2024-01-20',
  recorded_by: 'user-uuid',
});

console.log('Payment recorded:', paymentRecord.receipt_number);
```

### Example 4: Generate Receipt

```typescript
const receipt = await b2cInvoiceWorkflowService.generateReceipt('invoice-uuid');

console.log('Receipt:', receipt);
// Use receipt data to print or email to customer
```

### Example 5: Get Daily Sales Summary

```typescript
const summary = await b2cInvoiceWorkflowService.getDailySalesSummary(
  'company-uuid',
  '2024-01-15'
);

console.log('Total sales:', summary.total_amount);
console.log('Cash:', summary.cash_amount);
console.log('UPI:', summary.upi_amount);
console.log('Card:', summary.card_amount);
```

## Key Differences: B2B vs B2C

| Feature | B2B | B2C |
|---------|-----|-----|
| GSTIN | Mandatory | Optional |
| Invoice Format | Detailed with HSN codes | Simplified |
| Payment Terms | Credit terms (30-90 days) | Immediate or short credit |
| Payment Methods | Bank transfer, cheque | Cash, UPI, card |
| Receipt | Invoice serves as receipt | Separate receipt generated |
| E-Invoice | Required above threshold | Not required for small amounts |
| Interest on Overdue | Yes, calculated automatically | Not applicable |
| Payment Reminders | Automated reminders | Not applicable |

## Best Practices

1. **GSTIN Validation**: Always validate GSTIN format if provided, even though it's optional
2. **Instant Payment**: Record payments immediately for cash/UPI/card transactions
3. **Receipt Generation**: Ensure receipts are generated automatically for all paid invoices
4. **Daily Reconciliation**: Use daily sales summary for end-of-day cash reconciliation
5. **Payment References**: Always capture UPI transaction IDs and card references for audit trail
6. **Simplified Format**: Keep B2C invoices simple - avoid complex tax breakups unless GSTIN is provided

## Troubleshooting

### Issue: Receipt not generated
**Solution**: Check if payment was recorded. Receipts are only generated when payment is recorded.

### Issue: GSTIN validation fails
**Solution**: Verify GSTIN format (15 characters: 2 digits + 10 alphanumeric + 1 digit + 1 letter Z + 1 alphanumeric)

### Issue: Payment amount doesn't match invoice total
**Solution**: B2C allows partial payments. Record multiple payments if needed.

### Issue: Daily summary shows incorrect totals
**Solution**: Ensure all invoices have correct invoice_date and payment_method in metadata.

## Next Steps

1. **Integrate with POS**: Connect B2C workflow with Point of Sale system
2. **Receipt Printing**: Implement thermal printer integration for instant receipt printing
3. **WhatsApp Receipts**: Send receipts via WhatsApp to customers
4. **Analytics**: Build dashboards for B2C sales analytics
5. **Loyalty Programs**: Integrate with customer loyalty and rewards programs

## Related Documentation

- [B2B Invoice Workflow](./B2B_INVOICE_WORKFLOW_QUICK_START.md)
- [Invoice Service](./lib/services/invoice.ts)
- [Payment Gateway Integration](./PAYMENT_GATEWAY_INTEGRATION.md)
- [Receipt Templates](./RECEIPT_TEMPLATES.md)

## Support

For issues or questions:
- Check the [Troubleshooting](#troubleshooting) section
- Review the [API documentation](#api-endpoints)
- Contact the development team

---

**Version**: 1.0  
**Last Updated**: November 2024  
**Requirements**: 2.3, 2.7
