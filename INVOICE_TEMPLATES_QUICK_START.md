# Invoice Templates Quick Start Guide

This guide helps you quickly implement and use the B2B and B2C invoice templates in your application.

## Overview

The invoice template system provides production-ready templates for:
- **B2B Invoices**: Detailed tax invoices with HSN codes and CGST/SGST/IGST breakup
- **B2C Invoices**: Simplified receipts for retail transactions
- **PDF Generation**: Convert invoices to PDF for printing and email

## Quick Start

### 1. Create a B2B Invoice

```typescript
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';

// Create B2B invoice with GSTIN validation
const invoice = await b2bInvoiceWorkflowService.createB2BInvoice({
  company_id: 'company-uuid',
  customer_id: 'customer-uuid',
  customer_gstin: '27AABCU9603R1ZM', // Mandatory for B2B
  place_of_supply: '27', // State code
  invoice_date: '2024-11-24',
  payment_terms_days: 30,
  interest_rate: 18, // Annual interest rate for overdue
  items: [
    {
      product_id: 'product-uuid',
      description: 'Product Name',
      quantity: 10,
      unit_price: 1000,
      tax_rate: 18,
      tax_amount: 1800,
      total_amount: 11800,
    }
  ],
  created_by: 'user-uuid',
});
```

### 2. Create a B2C Invoice

```typescript
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';

// Create B2C invoice with instant payment
const invoice = await b2cInvoiceWorkflowService.createB2CInvoice({
  company_id: 'company-uuid',
  customer_id: 'customer-uuid',
  invoice_date: '2024-11-24',
  payment_method: 'upi', // cash, upi, card, or credit
  payment_amount: 1180, // For instant payment
  payment_reference: 'UPI123456789', // Optional
  items: [
    {
      description: 'Product Name',
      quantity: 1,
      unit_price: 1000,
      tax_rate: 18,
      tax_amount: 180,
      total_amount: 1180,
    }
  ],
  created_by: 'user-uuid',
});
```

### 3. Display Invoice Template

```tsx
import { B2BInvoiceTemplate, B2CInvoiceTemplate } from '@/components/invoices';

// For B2B Invoice
<B2BInvoiceTemplate
  invoice={b2bInvoice}
  company={{
    name: 'Your Company Name',
    address: '123 Business Street, City, State - 400001',
    phone: '+91 98765 43210',
    email: 'info@company.com',
    gst_number: '27AABCU9603R1ZM',
    bank_name: 'HDFC Bank',
    bank_account: '1234567890',
    bank_ifsc: 'HDFC0001234',
  }}
  customer={{
    name: 'Customer Name',
    address: '456 Customer Road, City, State - 400002',
    phone: '+91 98765 43211',
    email: 'customer@email.com',
    gst_number: '27AABCU9603R1ZN',
  }}
/>

// For B2C Invoice
<B2CInvoiceTemplate
  invoice={b2cInvoice}
  company={{
    name: 'Your Store Name',
    address: '123 Store Street, City',
    phone: '+91 98765 43210',
    email: 'store@email.com',
  }}
  customer={{
    name: 'Customer Name',
    phone: '+91 98765 43211',
  }}
/>
```

### 4. Generate PDF

```typescript
import { invoicePDFGenerator } from '@/lib/services/invoice-pdf-generator';

// Generate B2B invoice PDF
const b2bPdf = await invoicePDFGenerator.generateB2BInvoicePDF(
  invoice,
  companyDetails,
  customerDetails,
  { format: 'A4', orientation: 'portrait' }
);

// Generate B2C invoice PDF (receipt format)
const b2cPdf = await invoicePDFGenerator.generateB2CInvoicePDF(
  invoice,
  companyDetails,
  customerDetails,
  { format: 'Receipt' }
);

// Save or send PDF
// ... implementation depends on your use case
```

### 5. Download PDF via API

```typescript
// Client-side code to download invoice PDF
const downloadInvoicePDF = async (invoiceId: string) => {
  try {
    const response = await fetch(`/api/invoices/${invoiceId}/pdf`);
    
    if (!response.ok) {
      throw new Error('Failed to generate PDF');
    }
    
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${invoiceId}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error downloading PDF:', error);
  }
};

// Usage
downloadInvoicePDF('invoice-uuid');
```

## Key Features

### B2B Invoice Features

✅ **GSTIN Validation**
- Real-time validation against GST portal
- Format validation
- Status check (Active/Cancelled/Suspended)

✅ **Tax Breakup**
- Automatic CGST/SGST for intrastate
- Automatic IGST for interstate
- Cess calculation support

✅ **Payment Terms**
- Credit days tracking
- Due date calculation
- Overdue alerts
- Interest calculation on overdue amounts

✅ **Professional Format**
- Company logo and branding
- Detailed line items with HSN codes
- Bank details for payment
- Authorized signatory section

### B2C Invoice Features

✅ **Simplified Format**
- Compact receipt layout
- Quick transaction recording
- Minimal required fields

✅ **Instant Payment**
- Cash, UPI, Card support
- Automatic receipt generation
- Payment method tracking

✅ **Thermal Printer Ready**
- 80mm width format
- Monospace font
- Dashed line separators

✅ **Mobile Friendly**
- Responsive design
- Touch-friendly interface
- Quick access to key information

## Common Use Cases

### Use Case 1: Retail Store (B2C)

```typescript
// Quick sale with cash payment
const invoice = await b2cInvoiceWorkflowService.createB2CInvoice({
  company_id: storeId,
  customer_id: walkInCustomerId,
  invoice_date: new Date().toISOString(),
  payment_method: 'cash',
  payment_amount: totalAmount,
  items: cartItems,
  created_by: cashierId,
});

// Print receipt
const pdf = await invoicePDFGenerator.generateB2CInvoicePDF(
  invoice,
  storeDetails,
  { name: 'Walk-in Customer' }
);
// Send to thermal printer
```

### Use Case 2: Wholesale Distributor (B2B)

```typescript
// Create invoice with credit terms
const invoice = await b2bInvoiceWorkflowService.createB2BInvoice({
  company_id: distributorId,
  customer_id: retailerId,
  customer_gstin: retailerGSTIN,
  place_of_supply: retailerState,
  invoice_date: new Date().toISOString(),
  payment_terms_days: 30, // Net 30 days
  interest_rate: 18, // 18% per annum on overdue
  items: orderItems,
  created_by: salesPersonId,
});

// Send invoice via email
const pdf = await invoicePDFGenerator.generateB2BInvoicePDF(
  invoice,
  distributorDetails,
  retailerDetails
);
// Email PDF to customer
```

### Use Case 3: Payment Reminders (B2B)

```typescript
// Send automated payment reminders
const overdueInvoices = await b2bInvoiceWorkflowService.getOverdueInvoices(companyId);

for (const invoice of overdueInvoices) {
  if (invoice.days_overdue === 3) {
    // Send 3-day reminder
    await b2bInvoiceWorkflowService.sendPaymentReminder(
      invoice.id,
      '3_days',
      'email'
    );
  }
}
```

### Use Case 4: Daily Sales Summary (B2C)

```typescript
// Get end-of-day summary
const summary = await b2cInvoiceWorkflowService.getDailySalesSummary(
  storeId,
  '2024-11-24'
);

console.log(`
  Total Invoices: ${summary.total_invoices}
  Total Amount: ₹${summary.total_amount}
  Cash: ₹${summary.cash_amount}
  UPI: ₹${summary.upi_amount}
  Card: ₹${summary.card_amount}
  Credit: ₹${summary.credit_amount}
  Receipts Generated: ${summary.receipts_generated}
`);
```

## Tax Calculation Examples

### Example 1: Intrastate Transaction (Same State)

```typescript
// Company in Maharashtra (27), Customer in Maharashtra (27)
// Tax Amount: ₹1,800

Tax Breakup:
- CGST (9%): ₹900
- SGST (9%): ₹900
- IGST: ₹0
- Total: ₹1,800
```

### Example 2: Interstate Transaction (Different States)

```typescript
// Company in Maharashtra (27), Customer in Karnataka (29)
// Tax Amount: ₹1,800

Tax Breakup:
- CGST: ₹0
- SGST: ₹0
- IGST (18%): ₹1,800
- Total: ₹1,800
```

### Example 3: With Cess

```typescript
// Company in Kerala (32), Customer in Kerala (32)
// Tax Amount: ₹1,800 + Cess: ₹100

Tax Breakup:
- CGST (9%): ₹900
- SGST (9%): ₹900
- IGST: ₹0
- Cess: ₹100
- Total: ₹1,900
```

## Best Practices

### 1. GSTIN Validation
Always validate GSTIN before creating B2B invoices:
```typescript
const validation = await b2bInvoiceWorkflowService.validateGSTINRealTime(gstin);
if (!validation.valid) {
  throw new Error(`Invalid GSTIN: ${validation.error}`);
}
```

### 2. Error Handling
Wrap invoice creation in try-catch blocks:
```typescript
try {
  const invoice = await b2bInvoiceWorkflowService.createB2BInvoice(request);
  // Success
} catch (error) {
  if (error instanceof ApiError) {
    // Handle specific error codes
    console.error(error.code, error.message);
  }
}
```

### 3. Payment Recording
Record payments immediately for B2C transactions:
```typescript
const invoice = await b2cInvoiceWorkflowService.createB2CInvoice({
  // ... invoice details
  payment_method: 'upi',
  payment_amount: totalAmount,
  payment_reference: upiTransactionId,
});
```

### 4. PDF Caching
Cache generated PDFs to avoid regeneration:
```typescript
// Check if PDF exists in cache/storage
const cachedPdf = await getPDFFromCache(invoiceId);
if (cachedPdf) {
  return cachedPdf;
}

// Generate and cache
const pdf = await invoicePDFGenerator.generateB2BInvoicePDF(...);
await savePDFToCache(invoiceId, pdf);
return pdf;
```

## Troubleshooting

### Issue: GSTIN validation fails
**Solution**: Check GSTIN format (15 characters) and ensure GST portal API is accessible

### Issue: Tax breakup incorrect
**Solution**: Verify place of supply and customer state are set correctly

### Issue: PDF not generating
**Solution**: Ensure all required fields (company, customer, items) are present

### Issue: Receipt not printing
**Solution**: Check thermal printer settings and use 80mm format for B2C invoices

## Next Steps

1. **E-Invoice Integration**: Add IRN generation for B2B invoices above threshold
2. **E-Waybill**: Implement e-waybill generation for goods movement
3. **WhatsApp Integration**: Send invoices via WhatsApp Business API
4. **Email Templates**: Create HTML email versions of invoices
5. **Multi-language**: Add support for Hindi and regional languages

## Support

For detailed documentation, see:
- Component README: `components/invoices/README.md`
- Design Document: `.kiro/specs/production-readiness/design.md`
- Requirements: `.kiro/specs/production-readiness/requirements.md`

## Related Services

- B2B Invoice Workflow: `lib/services/b2b-invoice-workflow.ts`
- B2C Invoice Workflow: `lib/services/b2c-invoice-workflow.ts`
- Invoice Service: `lib/services/invoice.ts`
- PDF Generator: `lib/services/invoice-pdf-generator.ts`
