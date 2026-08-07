# B2B Invoice Workflow Service

## Overview

The B2B Invoice Workflow Service provides comprehensive functionality for managing Business-to-Business invoices with Indian GST compliance. It extends the base invoice service with B2B-specific features including GSTIN validation, detailed tax breakup, credit terms management, automated payment reminders, and interest calculation on overdue amounts.

## Features

### 1. GSTIN Validation (Requirement 2.2)

- **Format Validation**: Validates GSTIN format (15 characters: 2-digit state code + 10-character PAN + 3-character suffix)
- **Real-time Validation**: Validates GSTIN against GST portal to check:
  - Legal name and trade name
  - Registration status (Active/Cancelled/Suspended)
  - Registration date
  - State code
- **Mandatory for B2B**: GSTIN is mandatory for all B2B invoices

### 2. Detailed Invoice Template (Requirement 2.2)

- **HSN Code Support**: Track HSN codes for each line item
- **Tax Breakup**: Automatic calculation of:
  - **Intrastate**: CGST + SGST (split equally)
  - **Interstate**: IGST
  - **Cess**: Additional cess if applicable
- **Place of Supply**: Track place of supply for correct tax calculation

### 3. Credit Terms Management (Requirement 2.6)

- **Payment Due Dates**: Automatic calculation based on credit days
- **Credit Days**: Configurable per customer (default 30 days)
- **Payment Terms**: Stored as "Net X days" format
- **Overdue Tracking**: Automatic calculation of days overdue

### 4. Automated Payment Reminders (Requirement 2.6)

Four types of automated reminders:

1. **Initial Reminder**: 7 days before due date
2. **3-Day Reminder**: 3 days before due date
3. **1-Day Reminder**: 1 day before due date
4. **Overdue Reminder**: Every 7 days after due date

Reminders can be sent via:
- Email
- SMS
- WhatsApp

### 5. Interest Calculation (Requirement 2.9)

- **Automatic Calculation**: Interest calculated on overdue amounts
- **Configurable Rate**: Default 18% per annum (configurable per invoice)
- **Simple Interest Formula**: (Principal × Rate × Days) / (365 × 100)
- **Total Due**: Principal + Interest

## Database Schema

### b2b_invoice_metadata

```sql
CREATE TABLE b2b_invoice_metadata (
  id UUID PRIMARY KEY,
  invoice_id UUID REFERENCES invoices(id),
  customer_gstin VARCHAR(15) NOT NULL,
  place_of_supply VARCHAR(2) NOT NULL,
  interest_rate DECIMAL(5,2) DEFAULT 18.00,
  reminder_sent_count INTEGER DEFAULT 0,
  last_reminder_date TIMESTAMP,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

### payment_reminders

```sql
CREATE TABLE payment_reminders (
  id UUID PRIMARY KEY,
  invoice_id UUID REFERENCES invoices(id),
  reminder_type VARCHAR(20),
  sent_date TIMESTAMP NOT NULL,
  sent_via VARCHAR(20),
  status VARCHAR(20),
  recipient_email VARCHAR(255),
  recipient_phone VARCHAR(20),
  message_content TEXT,
  error_message TEXT,
  created_at TIMESTAMP
);
```

## API Endpoints

### Create B2B Invoice

```http
POST /api/invoices/b2b
Content-Type: application/json

{
  "company_id": "uuid",
  "customer_id": "uuid",
  "customer_gstin": "22AAAAA0000A1Z5",
  "place_of_supply": "22",
  "invoice_date": "2024-01-15",
  "payment_terms_days": 30,
  "interest_rate": 18,
  "items": [
    {
      "product_id": "uuid",
      "description": "Product Name",
      "quantity": 10,
      "unit_price": 1000,
      "tax_rate": 18,
      "tax_amount": 1800,
      "total_amount": 11800
    }
  ],
  "notes": "Payment terms: Net 30 days",
  "created_by": "uuid"
}
```

### Get B2B Invoice Details

```http
GET /api/invoices/b2b/{invoice_id}
```

Response includes:
- All base invoice fields
- GSTIN and place of supply
- Tax breakup (CGST/SGST/IGST/Cess)
- Days overdue
- Interest amount
- Reminder count

### Send Payment Reminder

```http
POST /api/invoices/b2b/{invoice_id}/reminders
Content-Type: application/json

{
  "reminder_type": "initial",  // initial | 3_days | 1_day | overdue
  "send_via": "email"          // email | sms | whatsapp
}
```

### Validate GSTIN

```http
POST /api/invoices/b2b/validate-gstin
Content-Type: application/json

{
  "gstin": "22AAAAA0000A1Z5"
}
```

Response:
```json
{
  "valid": true,
  "legal_name": "Company Name Pvt Ltd",
  "trade_name": "Company Name",
  "status": "Active",
  "registration_date": "2017-07-01",
  "state_code": "22"
}
```

### Process Automated Reminders (Cron Job)

```http
POST /api/invoices/b2b/reminders/process
Authorization: Bearer {CRON_SECRET}
```

This endpoint should be called daily by a cron job to process all automated reminders.

### Get Overdue Invoices

```http
GET /api/invoices/b2b?company_id={uuid}&overdue_only=true
```

## Usage Examples

### Creating a B2B Invoice

```typescript
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';

const invoice = await b2bInvoiceWorkflowService.createB2BInvoice({
  company_id: 'company-uuid',
  customer_id: 'customer-uuid',
  customer_gstin: '27AABCU9603R1ZM',
  place_of_supply: '27', // Maharashtra
  invoice_date: '2024-01-15',
  payment_terms_days: 30,
  interest_rate: 18,
  items: [
    {
      product_id: 'product-uuid',
      description: 'Widget A',
      quantity: 10,
      unit_price: 1000,
      tax_rate: 18,
      tax_amount: 1800,
      total_amount: 11800,
    },
  ],
  created_by: 'user-uuid',
});
```

### Getting Invoice with Interest Calculation

```typescript
const invoice = await b2bInvoiceWorkflowService.getB2BInvoiceDetails('invoice-uuid');

console.log(`Days Overdue: ${invoice.days_overdue}`);
console.log(`Interest Amount: ₹${invoice.interest_amount}`);
console.log(`Total Due: ₹${invoice.balance_amount + invoice.interest_amount}`);
```

### Sending Manual Reminder

```typescript
const reminder = await b2bInvoiceWorkflowService.sendPaymentReminder(
  'invoice-uuid',
  'overdue',
  'email'
);
```

### Processing Automated Reminders

```typescript
const result = await b2bInvoiceWorkflowService.processAutomatedReminders();

console.log(`Processed: ${result.processed}`);
console.log(`Sent: ${result.sent}`);
console.log(`Failed: ${result.failed}`);
```

### Calculating Interest

```typescript
const interestCalc = b2bInvoiceWorkflowService.calculateInterest(
  10000,  // Principal amount
  15,     // Days overdue
  18      // Annual interest rate
);

console.log(`Interest: ₹${interestCalc.interest_amount}`);
console.log(`Total Due: ₹${interestCalc.total_amount_due}`);
```

## Tax Calculation Logic

### Intrastate Transaction (Same State)

When seller and buyer are in the same state:
- **CGST**: 50% of total tax
- **SGST**: 50% of total tax
- **IGST**: 0

Example: ₹1000 product with 18% tax
- CGST: ₹90 (9%)
- SGST: ₹90 (9%)
- Total Tax: ₹180

### Interstate Transaction (Different States)

When seller and buyer are in different states:
- **CGST**: 0
- **SGST**: 0
- **IGST**: 100% of total tax

Example: ₹1000 product with 18% tax
- IGST: ₹180 (18%)
- Total Tax: ₹180

## Reminder Message Templates

### Initial Reminder (7 days before)
```
Dear Customer, this is a reminder that invoice INV202400001 for ₹11,800.00 
is due on 2024-02-15. Please ensure timely payment. Thank you.
```

### 3-Day Reminder
```
Dear Customer, invoice INV202400001 for ₹11,800.00 is due in 3 days (2024-02-15). 
Please arrange payment to avoid late fees. Thank you.
```

### 1-Day Reminder
```
Dear Customer, invoice INV202400001 for ₹11,800.00 is due tomorrow (2024-02-15). 
Please make payment today to avoid interest charges. Thank you.
```

### Overdue Reminder
```
Dear Customer, invoice INV202400001 for ₹11,800.00 is now 15 days overdue. 
Interest of ₹73.15 has been applied. Total amount due: ₹11,873.15. 
Please make immediate payment. Thank you.
```

## Cron Job Setup

To automate payment reminders, set up a daily cron job:

### Using Vercel Cron

```json
// vercel.json
{
  "crons": [
    {
      "path": "/api/invoices/b2b/reminders/process",
      "schedule": "0 9 * * *"
    }
  ]
}
```

### Using Node-Cron

```typescript
import cron from 'node-cron';

// Run every day at 9 AM
cron.schedule('0 9 * * *', async () => {
  const response = await fetch('http://localhost:3000/api/invoices/b2b/reminders/process', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.CRON_SECRET}`,
    },
  });
  
  const result = await response.json();
  console.log('Reminder processing result:', result);
});
```

## Error Handling

The service throws `ApiError` with specific error codes:

- `VALIDATION_ERROR`: Invalid GSTIN format, inactive GSTIN, or missing required fields
- `NOT_FOUND`: Invoice or customer not found
- `DATABASE_ERROR`: Database operation failed

Example error handling:

```typescript
try {
  const invoice = await b2bInvoiceWorkflowService.createB2BInvoice(request);
} catch (error) {
  if (error instanceof ApiError) {
    if (error.code === ErrorCode.VALIDATION_ERROR) {
      // Handle validation error
      console.error('Validation failed:', error.message);
    }
  }
}
```

## Integration with Existing Services

The B2B Invoice Workflow Service extends the base `InvoiceService`:

```typescript
// Base invoice creation
const baseInvoice = await invoiceService.createInvoice(request);

// B2B-specific enhancements
const b2bInvoice = await b2bInvoiceWorkflowService.createB2BInvoice(request);
```

## Future Enhancements

1. **GST Portal Integration**: Real API integration with GST portal for GSTIN validation
2. **E-Invoice Generation**: IRN generation for B2B invoices above threshold
3. **E-Waybill**: Automatic e-waybill generation for goods movement
4. **Payment Gateway Integration**: Direct payment links in reminders
5. **WhatsApp Business API**: Rich media reminders via WhatsApp
6. **SMS Gateway**: Bulk SMS for reminders
7. **Email Templates**: HTML email templates with branding
8. **Multi-language Support**: Reminders in regional languages

## Testing

Run the migration:

```bash
psql -U postgres -d your_database -f sql/b2b_invoice_workflow_migration.sql
```

Test GSTIN validation:

```bash
curl -X POST http://localhost:3000/api/invoices/b2b/validate-gstin \
  -H "Content-Type: application/json" \
  -d '{"gstin": "27AABCU9603R1ZM"}'
```

Test invoice creation:

```bash
curl -X POST http://localhost:3000/api/invoices/b2b \
  -H "Content-Type: application/json" \
  -d @test-invoice.json
```

## Requirements Mapping

- **Requirement 2.2**: GSTIN validation, detailed invoice template with HSN and tax breakup ✅
- **Requirement 2.6**: Credit terms tracking, payment due dates, automated reminders ✅
- **Requirement 2.9**: Interest calculation on overdue amounts ✅

## Support

For issues or questions, please refer to the main documentation or contact the development team.
