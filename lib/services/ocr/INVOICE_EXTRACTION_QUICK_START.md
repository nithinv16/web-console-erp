# Invoice Data Extraction - Quick Start Guide

## Overview

The Invoice Data Extraction system automatically extracts structured data from invoice images and PDFs. It supports multiple OCR providers and provides confidence scoring for quality assessment.

## Basic Usage

### 1. Extract from Image

```typescript
import { InvoiceOCRService } from './lib/services/migration/invoice-ocr-service';
import * as fs from 'fs';

const ocrService = new InvoiceOCRService();

// Read invoice image
const imageBuffer = fs.readFileSync('invoice.jpg');

// Extract data
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true,  // Enable image enhancement
  provider: 'google'  // Use Google Document AI
});

// Access extracted data
console.log('Vendor:', result.data.vendorName);
console.log('GSTIN:', result.data.vendorGSTIN);
console.log('Invoice #:', result.data.invoiceNumber);
console.log('Date:', result.data.invoiceDate);
console.log('Total:', result.data.totalAmount);
console.log('Line Items:', result.data.lineItems.length);

// Check if verification needed
if (result.needsVerification) {
  console.log('Fields needing verification:', result.verificationFields);
}
```

### 2. Extract from PDF

```typescript
const pdfBuffer = fs.readFileSync('invoice.pdf');

const result = await ocrService.extractFromPDF(pdfBuffer);

// Multi-page PDFs are automatically merged
console.log('Total line items:', result.data.lineItems.length);
```

### 3. Batch Processing

```typescript
const invoiceFiles = ['inv1.jpg', 'inv2.jpg', 'inv3.jpg'];

for (const file of invoiceFiles) {
  const buffer = fs.readFileSync(file);
  const result = await ocrService.extractFromImage(buffer);
  
  // Process each result
  await saveToDatabase(result.data);
}
```

## Extracted Data Structure

```typescript
interface OCRInvoiceData {
  // Vendor Information
  vendorName?: string;
  vendorGSTIN?: string;
  vendorAddress?: string;
  vendorPhone?: string;
  vendorEmail?: string;
  
  // Invoice Details
  invoiceNumber?: string;
  invoiceDate?: Date;
  dueDate?: Date;
  poNumber?: string;
  
  // Line Items
  lineItems: OCRLineItem[];
  
  // Amounts
  subtotal?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  cess?: number;
  totalAmount?: number;
  amountInWords?: string;
  
  // Bank Details
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
  };
  
  // Confidence Scores
  confidence: {
    overall: number;
    vendorName: number;
    vendorGSTIN: number;
    invoiceNumber: number;
    invoiceDate: number;
    lineItems: number;
    amounts: number;
  };
}
```

## Confidence Scoring

The system provides confidence scores for each extracted field:

```typescript
const result = await ocrService.extractFromImage(buffer);

// Overall confidence
console.log('Overall confidence:', result.data.confidence.overall);

// Field-specific confidence
if (result.data.confidence.vendorGSTIN < 0.85) {
  console.log('GSTIN needs verification');
}

// Fields needing verification
if (result.needsVerification) {
  console.log('Review these fields:', result.verificationFields);
}
```

## Error Handling

```typescript
try {
  const result = await ocrService.extractFromImage(buffer);
  
  // Check for errors
  if (result.errors.length > 0) {
    for (const error of result.errors) {
      console.log(`${error.type}: ${error.field} - ${error.message}`);
    }
  }
  
  // Check for suggestions
  if (result.suggestions.length > 0) {
    for (const suggestion of result.suggestions) {
      console.log(`Suggestion for ${suggestion.field}: ${suggestion.suggestedValue}`);
    }
  }
} catch (error) {
  console.error('OCR failed:', error.message);
}
```

## Configuration

### Set Confidence Threshold

```typescript
// Default is 0.85
ocrService.setConfidenceThreshold(0.90);
```

### Choose OCR Provider

```typescript
// Set preferred provider
ocrService.setOCRProvider('google');  // 'google', 'azure', 'aws', 'tesseract'

// Or specify per request
const result = await ocrService.extractFromImage(buffer, {
  provider: 'azure'
});
```

### Enable Image Enhancement

```typescript
const result = await ocrService.extractFromImage(buffer, {
  enhance: true,
  enhancementOptions: {
    denoise: true,
    sharpen: true,
    contrast: true,
    deskew: true,
    binarize: true
  }
});
```

## Common Patterns

### 1. Verify and Save

```typescript
const result = await ocrService.extractFromImage(buffer);

if (result.needsVerification) {
  // Route to human verification queue
  await addToVerificationQueue({
    invoiceData: result.data,
    fieldsToVerify: result.verificationFields,
    rawText: result.rawText
  });
} else {
  // Auto-save to database
  await saveInvoice(result.data);
}
```

### 2. Match with Existing Vendors

```typescript
const result = await ocrService.extractFromImage(buffer);

if (result.data.vendorGSTIN) {
  // Try to match with existing vendor
  const vendor = await findVendorByGSTIN(result.data.vendorGSTIN);
  
  if (vendor) {
    result.data.vendorId = vendor.id;
  } else {
    // Suggest creating new vendor
    console.log('New vendor detected:', result.data.vendorName);
  }
}
```

### 3. Validate Extracted Data

```typescript
const result = await ocrService.extractFromImage(buffer);

// Validate GSTIN
if (result.data.vendorGSTIN && !isValidGSTIN(result.data.vendorGSTIN)) {
  console.log('Invalid GSTIN format');
}

// Validate amounts
if (result.data.subtotal && result.data.totalAmount) {
  const calculatedTotal = result.data.subtotal + 
    (result.data.cgst || 0) + 
    (result.data.sgst || 0) + 
    (result.data.igst || 0);
  
  if (Math.abs(calculatedTotal - result.data.totalAmount) > 1) {
    console.log('Amount mismatch detected');
  }
}
```

### 4. Handle Low Quality Images

```typescript
const result = await ocrService.extractFromImage(buffer, {
  enhance: true,  // Enable all enhancements
  provider: 'google'  // Use best provider
});

if (result.data.confidence.overall < 0.70) {
  console.log('Image quality too low, request better scan');
}
```

## API Integration Example

```typescript
// Express.js endpoint
app.post('/api/invoices/upload', upload.single('invoice'), async (req, res) => {
  try {
    const result = await ocrService.extractFromImage(req.file.buffer, {
      enhance: true
    });
    
    if (result.needsVerification) {
      // Return for user verification
      res.json({
        status: 'needs_verification',
        data: result.data,
        fieldsToVerify: result.verificationFields
      });
    } else {
      // Auto-save
      const invoice = await saveInvoice(result.data);
      res.json({
        status: 'success',
        invoiceId: invoice.id
      });
    }
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
});
```

## Performance Tips

1. **Use Image Enhancement Selectively**
   - Only enable for poor quality images
   - Adds 1-2 seconds processing time

2. **Choose Right Provider**
   - Google: Best for Indian invoices
   - Azure: Good for structured forms
   - AWS: Good for tables
   - Tesseract: Free fallback

3. **Batch Processing**
   - Process multiple invoices in parallel
   - Use queue system for large volumes

4. **Cache Results**
   - Cache OCR results by file hash
   - Avoid reprocessing same invoice

## Troubleshooting

### Low Confidence Scores

```typescript
if (result.data.confidence.overall < 0.85) {
  // Try with image enhancement
  const enhanced = await ocrService.extractFromImage(buffer, {
    enhance: true
  });
  
  // Try different provider
  const alternative = await ocrService.extractFromImage(buffer, {
    provider: 'google'
  });
}
```

### Missing Fields

```typescript
if (!result.data.vendorGSTIN) {
  // Check raw text
  console.log('Raw OCR text:', result.rawText);
  
  // Manual extraction
  const gstin = extractGSTINManually(result.rawText);
}
```

### Incorrect Line Items

```typescript
if (result.data.lineItems.length === 0) {
  // Check if table was detected
  console.log('Raw text:', result.rawText);
  
  // May need custom table detection
}
```

## Next Steps

1. **Implement Verification UI** (Task 21.3)
   - Show extracted data for review
   - Allow field corrections
   - Track correction patterns

2. **Add Feedback Loop** (Task 21.4)
   - Collect user corrections
   - Improve extraction patterns
   - Train custom models

3. **Batch Processing** (Task 21.5)
   - Email integration
   - Mobile app upload
   - Bulk processing

## Support

For issues or questions:
1. Check OCR provider logs
2. Review confidence scores
3. Examine raw OCR text
4. Test with different providers

## References

- [OCR Infrastructure Setup](./README.md)
- [Google Document AI](https://cloud.google.com/document-ai/docs)
- [Azure Form Recognizer](https://docs.microsoft.com/en-us/azure/applied-ai-services/form-recognizer/)
- [AWS Textract](https://docs.aws.amazon.com/textract/)
