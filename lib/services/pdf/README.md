# Invoice PDF Generation Service

This service provides server-side PDF generation for invoices using PDFKit.

## Installation

The PDF generation service requires `pdfkit` which is listed in `optionalDependencies`. To install it:

```bash
npm install pdfkit @types/pdfkit
```

Or if you want to install all optional dependencies:

```bash
npm install --include=optional
```

## Usage

### API Endpoint

**GET** `/api/invoices/[id]/download?template=modern`

Downloads an invoice as a PDF file.

**Query Parameters:**
- `template` (optional): Template style - `modern`, `classic`, or `minimal` (default: `modern`)

**Example:**
```typescript
const response = await fetch('/api/invoices/123/download?template=modern')
const blob = await response.blob()
// Download the blob as PDF
```

### Service Usage

```typescript
import { InvoicePDFGenerator } from '@/lib/services/pdf/invoice-pdf-generator'

const pdfBuffer = await InvoicePDFGenerator.generatePDF(invoiceData, {
  template: 'modern',
  includeWatermark: false
})
```

## Features

- ✅ Server-side PDF generation (no browser dependency)
- ✅ Multiple template styles (Modern, Classic, Minimal)
- ✅ Professional formatting
- ✅ Automatic watermarking for draft invoices
- ✅ Proper authentication and authorization
- ✅ Company-level access control

## Templates

### Modern (Default)
- Clean, professional design
- Sans-serif fonts
- Gradient accents
- Modern layout

### Classic
- Traditional business layout
- Serif fonts
- Formal double borders
- Classic styling

### Minimal
- Minimalist design
- Clean lines
- Simple layout
- Focus on content

## Security

- All requests require authentication
- Company-level access control
- Invoice ownership verification
- No sensitive data exposure

