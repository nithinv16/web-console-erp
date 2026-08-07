# Invoice Templates

This directory contains invoice template components for B2B and B2C transactions, along with PDF generation utilities.

## Overview

The invoice template system provides:
- **B2B Invoice Template**: Detailed template with HSN codes, tax breakup (CGST/SGST/IGST), payment terms, and bank details
- **B2C Invoice Template**: Simplified receipt-style template optimized for quick transactions
- **PDF Generation**: Utilities to convert templates to PDF format for printing and email

## Requirements

Implements the following requirements from the production readiness specification:
- **Requirement 2.2**: B2B invoice with GSTIN validation, detailed format with HSN and tax breakup
- **Requirement 2.3**: B2C invoice with optional GSTIN and simplified format
- **Requirement 2.8**: PDF generation for both invoice formats

## Components

### B2BInvoiceTemplate

Detailed invoice template for B2B transactions.

**Features:**
- Company and customer details with GSTIN
- HSN/SAC codes for each line item
- Detailed tax breakup (CGST, SGST, IGST, Cess)
- Payment terms and due dates
- Overdue indicators with interest calculation
- Bank details for payment
- Professional layout suitable for A4 printing

**Usage:**
```tsx
import { B2BInvoiceTemplate } from '@/components/invoices';

<B2BInvoiceTemplate
  invoice={b2bInvoiceDetails}
  company={companyDetails}
  customer={customerDetails}
/>
```

**Props:**
- `invoice`: B2BInvoiceDetails - Complete B2B invoice data
- `company`: CompanyDetails - Company information including bank details
- `customer`: CustomerDetails - Customer information including GSTIN

### B2CInvoiceTemplate

Simplified invoice template for B2C transactions.

**Features:**
- Compact receipt-style layout
- Simple line items without HSN codes
- Payment method and status
- Receipt number for paid invoices
- Optimized for 80mm thermal printers
- Mobile-friendly design

**Usage:**
```tsx
import { B2CInvoiceTemplate } from '@/components/invoices';

<B2CInvoiceTemplate
  invoice={b2cInvoiceDetails}
  company={companyDetails}
  customer={customerDetails}
/>
```

**Props:**
- `invoice`: B2CInvoiceDetails - Complete B2C invoice data
- `company`: CompanyDetails - Basic company information
- `customer`: CustomerDetails - Customer name and phone

## PDF Generation

### InvoicePDFGenerator Service

Service for generating PDF documents from invoice templates.

**Features:**
- HTML-based PDF generation
- Support for both B2B (A4) and B2C (80mm receipt) formats
- Configurable page size and margins
- Proper formatting for printing

**Usage:**
```typescript
import { invoicePDFGenerator } from '@/lib/services/invoice-pdf-generator';

// Generate B2B invoice PDF
const pdfBuffer = await invoicePDFGenerator.generateB2BInvoicePDF(
  invoice,
  company,
  customer,
  { format: 'A4', orientation: 'portrait' }
);

// Generate B2C invoice PDF
const pdfBuffer = await invoicePDFGenerator.generateB2CInvoicePDF(
  invoice,
  company,
  customer,
  { format: 'Receipt' }
);
```

### API Endpoint

**GET /api/invoices/[id]/pdf**

Generates and downloads PDF for an invoice.

**Response:**
- Content-Type: application/pdf
- Content-Disposition: attachment with filename
- PDF binary data

**Example:**
```typescript
// Download invoice PDF
const response = await fetch(`/api/invoices/${invoiceId}/pdf`);
const blob = await response.blob();
const url = window.URL.createObjectURL(blob);
window.open(url);
```

## Invoice Types

### B2B Invoice

**When to use:**
- Customer is a registered business
- GSTIN is mandatory
- Detailed tax breakup required
- Credit terms apply
- E-invoice generation needed (for amounts above threshold)

**Key Fields:**
- Customer GSTIN (mandatory)
- Place of Supply
- HSN/SAC codes
- Tax breakup (CGST/SGST/IGST/Cess)
- Payment terms and due date
- Interest on overdue amounts

### B2C Invoice

**When to use:**
- Customer is an individual consumer
- GSTIN is optional
- Immediate payment expected
- Simplified format preferred
- Receipt generation needed

**Key Fields:**
- Customer name and phone
- Payment method (cash/UPI/card)
- Receipt number (for paid invoices)
- Simple tax calculation
- Instant payment recording

## Tax Calculation

### Intrastate (Same State)
- CGST (Central GST) = Tax Amount / 2
- SGST (State GST) = Tax Amount / 2
- IGST = 0

### Interstate (Different States)
- CGST = 0
- SGST = 0
- IGST (Integrated GST) = Full Tax Amount

### Special Cases
- **Cess**: Additional cess (e.g., Kerala Flood Cess) added separately
- **Reverse Charge**: Handled in specific scenarios
- **SEZ**: Zero-rated supply rules apply

## Formatting

### Currency
All amounts are formatted in Indian Rupee format:
- Symbol: ₹
- Decimal places: 2
- Thousand separator: Comma (Indian numbering system)
- Example: ₹1,23,456.78

### Dates
Dates are formatted in Indian format:
- Format: DD-MMM-YYYY
- Example: 15-Nov-2024

### Time (B2C only)
Time is formatted in 12-hour format:
- Format: HH:MM AM/PM
- Example: 02:30 PM

## Styling

### B2B Invoice
- Professional business layout
- Blue color scheme (#1976d2)
- Clear section separation
- Suitable for A4 printing
- Margins: 20mm top/bottom, 15mm left/right

### B2C Invoice
- Compact receipt layout
- Monospace font for thermal printing
- Dashed line separators
- Optimized for 80mm width
- Minimal margins: 5mm all sides

## Integration

### With B2B Workflow
```typescript
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { B2BInvoiceTemplate } from '@/components/invoices';

// Create B2B invoice
const invoice = await b2bInvoiceWorkflowService.createB2BInvoice({
  customer_gstin: '27AABCU9603R1ZM',
  place_of_supply: '27',
  // ... other fields
});

// Render template
<B2BInvoiceTemplate invoice={invoice} company={company} customer={customer} />
```

### With B2C Workflow
```typescript
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { B2CInvoiceTemplate } from '@/components/invoices';

// Create B2C invoice with instant payment
const invoice = await b2cInvoiceWorkflowService.createB2CInvoice({
  payment_method: 'upi',
  payment_amount: 1500,
  // ... other fields
});

// Render template
<B2CInvoiceTemplate invoice={invoice} company={company} customer={customer} />
```

## Future Enhancements

### Planned Features
1. **QR Code Integration**: Add QR codes for UPI payments and e-invoice verification
2. **Multi-language Support**: Templates in Hindi and regional languages
3. **Custom Branding**: Allow customization of colors, fonts, and layout
4. **Email Templates**: HTML email versions of invoices
5. **WhatsApp Integration**: Send invoices via WhatsApp Business API
6. **E-Invoice Integration**: Automatic IRN and QR code attachment for B2B invoices

### PDF Generation Improvements
1. **Puppeteer Integration**: Use headless Chrome for high-quality PDF generation
2. **Template Caching**: Cache rendered templates for faster generation
3. **Batch Processing**: Generate multiple PDFs in parallel
4. **Cloud Storage**: Automatically upload PDFs to S3/Cloud Storage
5. **Digital Signatures**: Add digital signatures for legal compliance

## Testing

### Manual Testing
1. Create test invoices with various scenarios:
   - B2B with CGST/SGST (intrastate)
   - B2B with IGST (interstate)
   - B2C with cash payment
   - B2C with UPI payment
   - Invoices with discounts
   - Overdue invoices with interest

2. Verify PDF generation:
   - Download PDF via API
   - Check formatting and layout
   - Verify all data is present
   - Test printing on A4 and thermal printers

### Automated Testing
```typescript
// Test B2B invoice template rendering
describe('B2BInvoiceTemplate', () => {
  it('should render all required fields', () => {
    // Test implementation
  });

  it('should calculate tax breakup correctly', () => {
    // Test implementation
  });
});

// Test PDF generation
describe('InvoicePDFGenerator', () => {
  it('should generate valid PDF buffer', async () => {
    // Test implementation
  });
});
```

## Troubleshooting

### Common Issues

**Issue: PDF not generating**
- Check if invoice data is complete
- Verify company and customer details are present
- Ensure invoice type (B2B/B2C) is determined correctly

**Issue: Formatting issues in PDF**
- Check CSS styles in HTML template
- Verify page size and margins
- Test with different PDF generation libraries

**Issue: Missing tax breakup**
- Verify place of supply is set correctly
- Check if customer state matches company state
- Ensure tax amounts are calculated

**Issue: Receipt not printing on thermal printer**
- Verify 80mm width format
- Check printer settings
- Ensure monospace font is used

## Support

For issues or questions:
1. Check this README
2. Review the design document: `.kiro/specs/production-readiness/design.md`
3. Check requirements: `.kiro/specs/production-readiness/requirements.md`
4. Contact the development team

## License

Internal use only. Part of the ERP system production readiness implementation.
