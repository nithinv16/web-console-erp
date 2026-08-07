# Invoice Management Module

## Overview

The Invoice Management module provides comprehensive functionality for creating, managing, and tracking both sales and purchase invoices. It includes features for PDF generation with company branding, email sending, credit notes, and payment tracking.

**Requirements Fulfilled:**
- 5.7: Generate invoices from sales orders, PDF generation, email sending
- 8.1: Customer invoice management and payment tracking
- 8.2: Supplier invoice management

## Features

### Core Functionality

1. **Invoice Creation**
   - Create sales invoices from sales orders
   - Create purchase invoices from purchase orders
   - Create manual invoices with line items
   - Automatic invoice number generation
   - Support for discounts and taxes

2. **Invoice Management**
   - View all invoices with filtering
   - Update draft invoices
   - Send invoices to customers/suppliers
   - Cancel invoices
   - Track invoice status (draft, sent, partial, paid, overdue, cancelled)

3. **PDF Generation**
   - Generate professional PDFs with company branding
   - Include company logo and details
   - Itemized invoice with totals
   - Terms and conditions
   - Print-friendly format

4. **Email Functionality**
   - Send invoices via email
   - Customizable email templates
   - Attach PDF automatically
   - Support for CC recipients

5. **Credit Notes**
   - Create credit notes for returns/adjustments
   - Partial or full credit
   - Automatic balance adjustment
   - Link to original invoice

6. **Payment Tracking**
   - Record payments against invoices
   - Track paid amount and balance
   - Update invoice status automatically
   - Support multiple payment methods
   - Payment history

## Database Schema

### invoices Table
```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key)
- invoice_number: VARCHAR (Unique per company)
- invoice_type: ENUM ('sales', 'purchase')
- customer_id: UUID (Foreign Key, nullable)
- supplier_id: UUID (Foreign Key, nullable)
- sales_order_id: UUID (Foreign Key, nullable)
- purchase_order_id: UUID (Foreign Key, nullable)
- invoice_date: DATE
- due_date: DATE (nullable)
- subtotal: DECIMAL
- tax_amount: DECIMAL
- discount_amount: DECIMAL
- total_amount: DECIMAL
- paid_amount: DECIMAL
- balance_amount: DECIMAL
- status: ENUM ('draft', 'sent', 'partial', 'paid', 'overdue', 'cancelled')
- notes: TEXT (nullable)
- terms_and_conditions: TEXT (nullable)
- created_by: UUID
- created_at: TIMESTAMP
- updated_at: TIMESTAMP
```

### invoice_items Table
```sql
- id: UUID (Primary Key)
- invoice_id: UUID (Foreign Key)
- product_id: UUID (Foreign Key, nullable)
- description: TEXT
- quantity: DECIMAL
- unit_price: DECIMAL
- discount_percentage: DECIMAL
- discount_amount: DECIMAL
- tax_rate: DECIMAL
- tax_amount: DECIMAL
- total_amount: DECIMAL
- created_at: TIMESTAMP
- updated_at: TIMESTAMP
```

## API Reference

### InvoiceService

#### getInvoices(companyId, filters?)
Get all invoices with optional filters.

**Parameters:**
- `companyId`: string - Company ID
- `filters`: InvoiceFilters (optional)
  - `invoice_type`: 'sales' | 'purchase'
  - `status`: string
  - `customer_id`: string
  - `supplier_id`: string
  - `from_date`: string
  - `to_date`: string
  - `overdue`: boolean

**Returns:** Promise<Invoice[]>

#### getInvoiceById(id)
Get a single invoice by ID with items.

**Parameters:**
- `id`: string - Invoice ID

**Returns:** Promise<Invoice | null>

#### createInvoiceFromSalesOrder(request)
Create an invoice from a sales order.

**Parameters:**
- `request`: Object
  - `company_id`: string
  - `sales_order_id`: string
  - `invoice_date`: string
  - `due_date`: string (optional)
  - `notes`: string (optional)
  - `created_by`: string

**Returns:** Promise<Invoice>

#### createInvoice(request)
Create a manual invoice.

**Parameters:**
- `request`: InvoiceCreateRequest
  - `company_id`: string
  - `invoice_type`: 'sales' | 'purchase'
  - `customer_id`: string (optional)
  - `supplier_id`: string (optional)
  - `invoice_date`: string
  - `due_date`: string (optional)
  - `items`: InvoiceItem[]
  - `notes`: string (optional)
  - `terms_and_conditions`: string (optional)
  - `created_by`: string

**Returns:** Promise<Invoice>

#### updateInvoice(id, updates, userId)
Update an existing invoice (only draft or sent status).

**Parameters:**
- `id`: string - Invoice ID
- `updates`: Partial<Invoice>
- `userId`: string

**Returns:** Promise<Invoice>

#### sendInvoice(id, userId)
Send invoice via email and update status to 'sent'.

**Parameters:**
- `id`: string - Invoice ID
- `userId`: string

**Returns:** Promise<void>

#### generateInvoicePDF(id)
Generate PDF data for an invoice.

**Parameters:**
- `id`: string - Invoice ID

**Returns:** Promise<InvoicePDFData>

#### createCreditNote(request)
Create a credit note for an invoice.

**Parameters:**
- `request`: CreditNoteRequest
  - `invoice_id`: string
  - `credit_date`: string
  - `reason`: string
  - `items`: Array<{ invoice_item_id, quantity, amount }>
  - `created_by`: string

**Returns:** Promise<Invoice>

#### recordPayment(invoiceId, amount, paymentDate, paymentMethod, referenceNumber?, userId?)
Record a payment against an invoice.

**Parameters:**
- `invoiceId`: string
- `amount`: number
- `paymentDate`: string
- `paymentMethod`: string
- `referenceNumber`: string (optional)
- `userId`: string (optional)

**Returns:** Promise<void>

#### cancelInvoice(id, reason, userId)
Cancel an invoice (only if no payments recorded).

**Parameters:**
- `id`: string - Invoice ID
- `reason`: string
- `userId`: string

**Returns:** Promise<void>

#### getInvoiceStats(companyId, invoiceType)
Get invoice statistics for a company.

**Parameters:**
- `companyId`: string
- `invoiceType`: 'sales' | 'purchase'

**Returns:** Promise<InvoiceStats>

## Usage Examples

### Creating a Sales Invoice from Sales Order

```typescript
import { invoiceService } from '@/lib/services/invoice';

const invoice = await invoiceService.createInvoiceFromSalesOrder({
  company_id: 'company-uuid',
  sales_order_id: 'sales-order-uuid',
  invoice_date: '2024-01-15',
  due_date: '2024-02-15',
  notes: 'Thank you for your business',
  created_by: 'user-uuid',
});
```

### Creating a Manual Invoice

```typescript
const invoice = await invoiceService.createInvoice({
  company_id: 'company-uuid',
  invoice_type: 'sales',
  customer_id: 'customer-uuid',
  invoice_date: '2024-01-15',
  due_date: '2024-02-15',
  items: [
    {
      product_id: 'product-uuid',
      description: 'Product Name',
      quantity: 10,
      unit_price: 100,
      discount_percentage: 5,
      discount_amount: 50,
      tax_rate: 18,
      tax_amount: 171,
      total_amount: 1121,
    },
  ],
  notes: 'Payment terms: Net 30',
  created_by: 'user-uuid',
});
```

### Generating and Downloading PDF

```typescript
const pdfData = await invoiceService.generateInvoicePDF('invoice-uuid');

// Use with InvoicePDF component
<InvoicePDF data={pdfData} />

// Or generate actual PDF with a library
import { generatePDFFromInvoice } from '@/components/finance/InvoicePDF';
await generatePDFFromInvoice(pdfData);
```

### Recording a Payment

```typescript
await invoiceService.recordPayment(
  'invoice-uuid',
  1000, // amount
  '2024-01-20', // payment date
  'bank_transfer', // payment method
  'TXN123456', // reference number
  'user-uuid'
);
```

### Creating a Credit Note

```typescript
const creditNote = await invoiceService.createCreditNote({
  invoice_id: 'invoice-uuid',
  credit_date: '2024-01-20',
  reason: 'Product return - damaged goods',
  items: [
    {
      invoice_item_id: 'item-uuid',
      quantity: 2,
      amount: 200,
    },
  ],
  created_by: 'user-uuid',
});
```

## Components

### InvoiceForm
Form component for creating and editing invoices.

**Props:**
- `invoiceType`: 'sales' | 'purchase'
- `initialData`: Invoice (optional)
- `onSuccess`: () => void (optional)

### InvoicePDF
Component for rendering invoice in PDF format with company branding.

**Props:**
- `data`: InvoicePDFData

### InvoiceEmailDialog
Dialog for composing and sending invoice emails.

**Props:**
- `open`: boolean
- `invoice`: Invoice | null
- `onClose`: () => void
- `onSend`: (emailData: EmailData) => Promise<void>

### CreditNoteDialog
Dialog for creating credit notes.

**Props:**
- `open`: boolean
- `invoice`: Invoice | null
- `onClose`: () => void
- `onCreate`: (request: CreditNoteRequest) => Promise<void>

## Pages

### /finance/invoices
Main invoice list page with filtering and statistics.

Features:
- View all sales and purchase invoices
- Filter by status, date range, customer/supplier
- Display invoice statistics
- Quick actions (view, edit, send, PDF, payment)

### /finance/invoices/new
Create new invoice page.

Features:
- Tab selection for sales/purchase invoice
- Invoice form with line items
- Save as draft or save and send

## Invoice Number Format

- Sales Invoices: `INV{YEAR}{6-digit-sequence}`
  - Example: INV2024000001
- Purchase Invoices: `PINV{YEAR}{6-digit-sequence}`
  - Example: PINV2024000001
- Credit Notes: `CN{YEAR}{6-digit-sequence}` or `PCN{YEAR}{6-digit-sequence}`
  - Example: CN2024000001

## Invoice Status Flow

```
draft → sent → partial → paid
  ↓       ↓       ↓
cancelled  overdue
```

- **draft**: Invoice created but not sent
- **sent**: Invoice sent to customer/supplier
- **partial**: Partial payment received
- **paid**: Fully paid
- **overdue**: Past due date and not paid
- **cancelled**: Invoice cancelled (only if no payments)

## Integration Points

### Sales Orders
- Create invoices from sales orders
- Link invoice to sales order
- Update sales order payment status

### Purchase Orders
- Create invoices from purchase orders
- Link invoice to purchase order

### Customers/Suppliers
- Link invoices to customers or suppliers
- Track outstanding balances

### Payments
- Record payments against invoices
- Update invoice status automatically
- Track payment history

### Journal Entries
- Create accounting entries for invoices
- Create entries for payments
- Integration with chart of accounts

## Future Enhancements

1. **Recurring Invoices**
   - Set up recurring invoice schedules
   - Automatic generation and sending

2. **Invoice Templates**
   - Multiple PDF templates
   - Customizable layouts
   - Multi-language support

3. **Payment Gateway Integration**
   - Online payment links
   - Payment gateway webhooks
   - Automatic payment reconciliation

4. **Advanced Email Features**
   - Email tracking (opened, clicked)
   - Automated reminders
   - Email templates with variables

5. **Bulk Operations**
   - Bulk invoice creation
   - Bulk sending
   - Bulk payment recording

6. **Invoice Approval Workflow**
   - Multi-level approval for invoices
   - Approval notifications
   - Approval history

## Testing

The module includes comprehensive functionality that should be tested:

1. Invoice creation from sales orders
2. Manual invoice creation
3. Invoice updates and cancellation
4. Payment recording and status updates
5. Credit note creation and balance adjustment
6. PDF generation with company branding
7. Email sending functionality
8. Invoice statistics calculation

## Support

For issues or questions about the Invoice Management module, please refer to:
- Main ERP documentation
- Database schema documentation
- API reference documentation
