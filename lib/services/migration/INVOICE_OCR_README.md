# Invoice OCR Service

Extract line items from paper invoices using OCR. Tuned for Indian invoice formats with human verification queue for low confidence extractions.

## Features

- ✅ Extract vendor information (name, GSTIN, address, contact)
- ✅ Extract invoice details (number, date, PO number)
- ✅ Extract line items with HSN codes
- ✅ Extract tax breakup (CGST, SGST, IGST, Cess)
- ✅ Extract bank details
- ✅ Image enhancement for better OCR
- ✅ Confidence scoring for all fields
- ✅ Human verification queue for low confidence
- ✅ Support for multiple OCR providers
- ✅ Multi-page PDF support

## Supported OCR Providers

1. **Google Cloud Vision** (Recommended for production)
2. **Azure Form Recognizer** (Good for structured documents)
3. **AWS Textract** (Good for tables)
4. **Tesseract** (Free, local processing)

## Usage

### Basic Image OCR

```typescript
import { invoiceOCRService } from '@/lib/services/migration/invoice-ocr-service';
import fs from 'fs';

// Read image file
const imageBuffer = fs.readFileSync('invoice.jpg');

// Extract data
const result = await invoiceOCRService.extractFromImage(imageBuffer, {
  enhance: true, // Apply image enhancement
  provider: 'google', // Use Google Cloud Vision
});

// Check if verification is needed
if (result.needsVerification) {
  console.log('Fields needing verification:', result.verificationFields);
  console.log('Overall confidence:', result.data.confidence.overall);
}

// Access extracted data
console.log('Vendor:', result.data.vendorName);
console.log('GSTIN:', result.data.vendorGSTIN);
console.log('Invoice Number:', result.data.invoiceNumber);
console.log('Date:', result.data.invoiceDate);
console.log('Total:', result.data.totalAmount);
console.log('Line Items:', result.data.lineItems.length);
```

### PDF OCR

```typescript
// Read PDF file
const pdfBuffer = fs.readFileSync('invoice.pdf');

// Extract data from all pages
const result = await invoiceOCRService.extractFromPDF(pdfBuffer);

// Process results
console.log('Extracted from', result.data.lineItems.length, 'line items');
```

### With Image Enhancement

```typescript
const result = await invoiceOCRService.extractFromImage(imageBuffer, {
  enhance: true,
  enhancementOptions: {
    denoise: true,
    sharpen: true,
    contrast: true,
    deskew: true,
    binarize: true,
  },
});
```

### Handle Low Confidence Fields

```typescript
if (result.needsVerification) {
  // Queue for human verification
  await createVerificationTask({
    invoiceImage: imageBuffer,
    extractedData: result.data,
    fieldsToVerify: result.verificationFields,
    suggestions: result.suggestions,
    priority: result.data.confidence.overall < 0.5 ? 'HIGH' : 'MEDIUM',
  });
}
```

### Import Verified Data

```typescript
// After human verification
const verifiedData = await getVerifiedData(taskId);

// Create invoice
await createInvoice({
  vendorName: verifiedData.vendorName,
  vendorGSTIN: verifiedData.vendorGSTIN,
  invoiceNumber: verifiedData.invoiceNumber,
  invoiceDate: verifiedData.invoiceDate,
  lineItems: verifiedData.lineItems.map(item => ({
    description: item.description,
    hsnCode: item.hsnCode,
    quantity: item.quantity,
    rate: item.rate,
    amount: item.amount,
  })),
  cgst: verifiedData.cgst,
  sgst: verifiedData.sgst,
  igst: verifiedData.igst,
  totalAmount: verifiedData.totalAmount,
});

// Learn from corrections
await invoiceOCRService.learnFromCorrections({
  original: result.data,
  corrected: verifiedData,
  imageBuffer,
});
```

## Data Structures

### OCRResult

```typescript
interface OCRResult {
  data: OCRInvoiceData;
  rawText: string;
  needsVerification: boolean;
  verificationFields: string[];
  suggestions: OCRSuggestion[];
  errors: OCRError[];
}
```

### OCRInvoiceData

```typescript
interface OCRInvoiceData {
  vendorName?: string;
  vendorGSTIN?: string;
  vendorAddress?: string;
  vendorPhone?: string;
  vendorEmail?: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  dueDate?: Date;
  poNumber?: string;
  lineItems: OCRLineItem[];
  subtotal?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  cess?: number;
  totalAmount?: number;
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
  };
  confidence: OCRConfidence;
}
```

### OCRLineItem

```typescript
interface OCRLineItem {
  description: string;
  hsnCode?: string;
  quantity?: number;
  unit?: string;
  rate?: number;
  amount: number;
  taxRate?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  confidence: number;
}
```

### OCRConfidence

```typescript
interface OCRConfidence {
  overall: number;
  vendorName: number;
  vendorGSTIN: number;
  invoiceNumber: number;
  invoiceDate: number;
  lineItems: number;
  amounts: number;
}
```

## Confidence Scoring

The service calculates confidence scores for each field:

- **0.95+**: Very high confidence, auto-accept
- **0.85-0.95**: High confidence, minimal review
- **0.70-0.85**: Medium confidence, review recommended
- **Below 0.70**: Low confidence, human verification required

```typescript
// Set custom confidence threshold
invoiceOCRService.setConfidenceThreshold(0.90);
```

## Image Enhancement

The service can enhance images before OCR:

1. **Denoise**: Remove noise from scanned images
2. **Sharpen**: Enhance text edges
3. **Contrast**: Improve text visibility
4. **Deskew**: Correct rotation
5. **Binarize**: Convert to black and white

```typescript
const result = await invoiceOCRService.extractFromImage(imageBuffer, {
  enhance: true,
  enhancementOptions: {
    denoise: true,
    sharpen: true,
    contrast: true,
    deskew: true,
    binarize: true,
  },
});
```

## OCR Provider Configuration

### Google Cloud Vision

```typescript
// Set provider
invoiceOCRService.setOCRProvider('google');

// Configure credentials
process.env.GOOGLE_APPLICATION_CREDENTIALS = '/path/to/credentials.json';
```

### Azure Form Recognizer

```typescript
invoiceOCRService.setOCRProvider('azure');

process.env.AZURE_FORM_RECOGNIZER_ENDPOINT = 'https://your-resource.cognitiveservices.azure.com/';
process.env.AZURE_FORM_RECOGNIZER_KEY = 'your-key';
```

### AWS Textract

```typescript
invoiceOCRService.setOCRProvider('aws');

process.env.AWS_REGION = 'ap-south-1';
process.env.AWS_ACCESS_KEY_ID = 'your-key';
process.env.AWS_SECRET_ACCESS_KEY = 'your-secret';
```

### Tesseract (Local)

```typescript
invoiceOCRService.setOCRProvider('tesseract');

// No configuration needed - runs locally
```

## Error Handling

```typescript
const result = await invoiceOCRService.extractFromImage(imageBuffer);

if (result.errors.length > 0) {
  for (const error of result.errors) {
    console.error(`${error.type}: ${error.field} - ${error.message}`);
  }
}
```

## Suggestions

The service provides suggestions for corrections:

```typescript
for (const suggestion of result.suggestions) {
  console.log(`${suggestion.field}: ${suggestion.suggestedValue}`);
  console.log(`Confidence: ${suggestion.confidence}`);
  console.log(`Reason: ${suggestion.reason}`);
}
```

## Best Practices

1. **Use Image Enhancement**: Always enable for scanned documents
2. **Set Appropriate Threshold**: Adjust based on your accuracy requirements
3. **Queue Low Confidence**: Always verify fields below threshold
4. **Learn from Corrections**: Feed corrections back to improve accuracy
5. **Use Production Provider**: Use Google/Azure/AWS for production
6. **Validate GSTIN**: Always validate GSTIN against GST portal
7. **Match Products**: Match extracted items to existing catalog
8. **Batch Processing**: Process multiple invoices in parallel

## Performance

- **Image OCR**: 2-5 seconds per page
- **PDF OCR**: 2-5 seconds per page
- **Enhancement**: +1-2 seconds
- **Batch Processing**: Parallel processing supported

## Accuracy

Expected accuracy with good quality images:

- **Vendor Name**: 95%+
- **GSTIN**: 98%+ (with validation)
- **Invoice Number**: 95%+
- **Invoice Date**: 90%+
- **Line Items**: 85%+
- **Amounts**: 95%+

## Troubleshooting

### Low Accuracy

- Enable image enhancement
- Use higher quality scans (300 DPI+)
- Ensure good lighting and contrast
- Remove shadows and glare
- Use production OCR provider

### Missing Fields

- Check if field exists in invoice
- Review raw text output
- Adjust extraction patterns
- Add custom patterns for your format

### Wrong Amounts

- Verify decimal separators
- Check for currency symbols
- Review tax calculations
- Validate against totals

### GSTIN Validation Fails

- Check GSTIN format (15 characters)
- Verify against GST portal
- Handle OCR errors (0/O, 1/I confusion)

## Requirements

- Node.js 18+
- Optional: @google-cloud/vision (for Google OCR)
- Optional: @azure/ai-form-recognizer (for Azure OCR)
- Optional: @aws-sdk/client-textract (for AWS OCR)
- Optional: tesseract.js (for local OCR)
- Optional: sharp (for image enhancement)
- Optional: pdf-poppler or pdf2pic (for PDF conversion)

## Installation

```bash
# For Google Cloud Vision
npm install @google-cloud/vision

# For Azure Form Recognizer
npm install @azure/ai-form-recognizer

# For AWS Textract
npm install @aws-sdk/client-textract

# For Tesseract (local)
npm install tesseract.js

# For image enhancement
npm install sharp

# For PDF conversion
npm install pdf-poppler
```

## Related Documentation

- [Migration System README](./MIGRATION_SYSTEM_README.md)
- [Tally XML Parser](./tally-xml-parser.ts)
- [Bank Statement Parser](./bank-statement-parser.ts)

## Support

For issues or questions:
1. Check the error messages and confidence scores
2. Review the raw text output
3. Test with sample invoices
4. Contact support with sample image (anonymized)
