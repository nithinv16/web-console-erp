# OCR Infrastructure Setup Guide

This guide explains how to set up and configure the OCR (Optical Character Recognition) infrastructure for automated invoice data extraction.

## Overview

The OCR system supports multiple providers with automatic fallback:

1. **Google Cloud Document AI** (Recommended for Indian invoices)
2. **Azure Form Recognizer** (Good for structured forms)
3. **AWS Textract** (Good for tables and key-value pairs)
4. **Tesseract** (Free, local fallback)

## Requirements

### System Requirements

- Node.js 18+ or 20+
- Minimum 2GB RAM
- Internet connection for cloud providers

### Dependencies

Install the required packages based on your chosen provider(s):

```bash
# Google Cloud Document AI
npm install @google-cloud/documentai

# Azure Form Recognizer
npm install @azure/ai-form-recognizer

# AWS Textract
npm install @aws-sdk/client-textract

# Tesseract (local OCR)
npm install tesseract.js

# Image processing (required for all)
npm install sharp
```

## Provider Setup

### 1. Google Cloud Document AI (Recommended)

**Why Google?** Best accuracy for Indian invoice formats, supports regional languages, and has specialized processors for invoices.

#### Setup Steps:

1. **Create Google Cloud Project**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select existing
   - Note your Project ID

2. **Enable Document AI API**
   ```bash
   gcloud services enable documentai.googleapis.com
   ```

3. **Create Invoice Processor**
   - Go to Document AI > Processors
   - Click "Create Processor"
   - Select "Invoice Parser"
   - Choose location: `us` or `eu`
   - Note the Processor ID

4. **Create Service Account**
   ```bash
   gcloud iam service-accounts create ocr-service \
     --display-name="OCR Service Account"
   
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:ocr-service@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/documentai.apiUser"
   
   gcloud iam service-accounts keys create credentials.json \
     --iam-account=ocr-service@YOUR_PROJECT_ID.iam.gserviceaccount.com
   ```

5. **Configure Environment Variables**
   ```env
   GOOGLE_CLOUD_OCR_ENABLED=true
   GOOGLE_CLOUD_OCR_PRIORITY=1
   GOOGLE_CLOUD_PROJECT_ID=your-project-id
   GOOGLE_CLOUD_LOCATION=us
   GOOGLE_CLOUD_PROCESSOR_ID=your-processor-id
   GOOGLE_CLOUD_CREDENTIALS={"client_email":"...","private_key":"..."}
   ```

#### Pricing:
- First 1,000 pages/month: Free
- Additional pages: $1.50 per 1,000 pages
- [Pricing Details](https://cloud.google.com/document-ai/pricing)

---

### 2. Azure Form Recognizer

**Why Azure?** Excellent for structured forms, good table extraction, competitive pricing.

#### Setup Steps:

1. **Create Azure Account**
   - Go to [Azure Portal](https://portal.azure.com/)
   - Create subscription if needed

2. **Create Form Recognizer Resource**
   ```bash
   az cognitiveservices account create \
     --name ocr-form-recognizer \
     --resource-group your-resource-group \
     --kind FormRecognizer \
     --sku S0 \
     --location southindia \
     --yes
   ```

3. **Get Credentials**
   ```bash
   az cognitiveservices account keys list \
     --name ocr-form-recognizer \
     --resource-group your-resource-group
   ```

4. **Configure Environment Variables**
   ```env
   AZURE_OCR_ENABLED=true
   AZURE_OCR_PRIORITY=2
   AZURE_FORM_RECOGNIZER_ENDPOINT=https://your-resource.cognitiveservices.azure.com/
   AZURE_FORM_RECOGNIZER_KEY=your-api-key
   AZURE_FORM_RECOGNIZER_MODEL_ID=prebuilt-invoice
   ```

#### Pricing:
- Free tier: 500 pages/month
- Standard: $1.50 per 1,000 pages
- [Pricing Details](https://azure.microsoft.com/en-us/pricing/details/form-recognizer/)

---

### 3. AWS Textract

**Why AWS?** Good for tables, key-value extraction, integrates well with AWS ecosystem.

#### Setup Steps:

1. **Create AWS Account**
   - Go to [AWS Console](https://console.aws.amazon.com/)
   - Create IAM user for Textract

2. **Create IAM User**
   ```bash
   aws iam create-user --user-name ocr-textract-user
   
   aws iam attach-user-policy \
     --user-name ocr-textract-user \
     --policy-arn arn:aws:iam::aws:policy/AmazonTextractFullAccess
   
   aws iam create-access-key --user-name ocr-textract-user
   ```

3. **Configure Environment Variables**
   ```env
   AWS_OCR_ENABLED=true
   AWS_OCR_PRIORITY=3
   AWS_REGION=ap-south-1
   AWS_ACCESS_KEY_ID=your-access-key
   AWS_SECRET_ACCESS_KEY=your-secret-key
   AWS_TEXTRACT_FEATURES=TABLES,FORMS
   ```

#### Pricing:
- First 1,000 pages/month: Free (12 months)
- Additional pages: $1.50 per 1,000 pages
- [Pricing Details](https://aws.amazon.com/textract/pricing/)

---

### 4. Tesseract (Local Fallback)

**Why Tesseract?** Free, works offline, good fallback option.

#### Setup Steps:

1. **Install Tesseract**
   
   **Ubuntu/Debian:**
   ```bash
   sudo apt-get install tesseract-ocr
   sudo apt-get install tesseract-ocr-hin  # Hindi
   sudo apt-get install tesseract-ocr-tam  # Tamil
   ```

   **macOS:**
   ```bash
   brew install tesseract
   brew install tesseract-lang  # All languages
   ```

   **Windows:**
   - Download from [GitHub](https://github.com/UB-Mannheim/tesseract/wiki)
   - Add to PATH

2. **Configure Environment Variables**
   ```env
   TESSERACT_OCR_PRIORITY=99
   TESSERACT_LANGUAGES=eng,hin,tam,tel,ben,mar,guj
   TESSERACT_OEM=3
   TESSERACT_PSM=3
   ```

#### Pricing:
- Free and open source

---

## Configuration

### Environment Variables

Create a `.env.local` file with your configuration:

```env
# OCR General Settings
OCR_CONFIDENCE_THRESHOLD=0.85
OCR_MAX_RETRIES=3
OCR_TIMEOUT=30000
OCR_FALLBACK_ENABLED=true
OCR_ENHANCE_IMAGES=true
OCR_CACHE_RESULTS=true
OCR_CACHE_TTL=3600

# Batch Processing
OCR_BATCH_ENABLED=true
OCR_BATCH_MAX_SIZE=10
OCR_BATCH_CONCURRENCY=3

# Validation
OCR_VALIDATE_GSTIN=true
GSTIN_VALIDATION_API=https://api.gst.gov.in/

# Provider Configuration (see above for each provider)
```

### Priority System

Providers are tried in order of priority (lower number = higher priority):

1. Priority 1: Google Cloud Document AI (best accuracy)
2. Priority 2: Azure Form Recognizer (good alternative)
3. Priority 3: AWS Textract (another alternative)
4. Priority 99: Tesseract (free fallback)

If a provider fails or returns low confidence, the system automatically tries the next provider.

## Usage

### Basic Usage

```typescript
import { InvoiceOCRService } from './lib/services/migration/invoice-ocr-service';

const ocrService = new InvoiceOCRService();

// Set provider (optional, uses config priority by default)
ocrService.setOCRProvider('google');

// Extract from image
const imageBuffer = fs.readFileSync('invoice.jpg');
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true,
  provider: 'google'
});

console.log('Vendor:', result.data.vendorName);
console.log('Invoice #:', result.data.invoiceNumber);
console.log('Total:', result.data.totalAmount);
console.log('Confidence:', result.data.confidence.overall);

if (result.needsVerification) {
  console.log('Fields needing verification:', result.verificationFields);
}
```

### Batch Processing

```typescript
const files = ['invoice1.jpg', 'invoice2.jpg', 'invoice3.jpg'];
const buffers = files.map(f => fs.readFileSync(f));

// Process in batches of 3
for (const buffer of buffers) {
  const result = await ocrService.extractFromImage(buffer);
  // Process result...
}
```

### PDF Processing

```typescript
const pdfBuffer = fs.readFileSync('invoice.pdf');
const result = await ocrService.extractFromPDF(pdfBuffer);
```

## Testing

### Test OCR Setup

```typescript
import { ocrConfig, validateOCRConfig } from './lib/services/ocr/ocr-config';

// Validate configuration
const validation = validateOCRConfig(ocrConfig);
if (!validation.valid) {
  console.error('Configuration errors:', validation.errors);
}

// Test provider
import { GoogleDocumentAIProvider } from './lib/services/ocr/providers/google-document-ai';

const provider = new GoogleDocumentAIProvider(ocrConfig.providers[0]);
const isHealthy = await provider.healthCheck();
console.log('Provider healthy:', isHealthy);
```

### Sample Test

```bash
# Create test script
cat > test-ocr.ts << 'EOF'
import { InvoiceOCRService } from './lib/services/migration/invoice-ocr-service';
import * as fs from 'fs';

async function test() {
  const service = new InvoiceOCRService();
  const buffer = fs.readFileSync('test-invoice.jpg');
  
  const result = await service.extractFromImage(buffer, {
    enhance: true,
    provider: 'google'
  });
  
  console.log(JSON.stringify(result, null, 2));
}

test().catch(console.error);
EOF

# Run test
npx ts-node test-ocr.ts
```

## Performance Optimization

### Image Enhancement

Enable image enhancement for better accuracy:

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

### Caching

Results are cached by default to avoid reprocessing:

```env
OCR_CACHE_RESULTS=true
OCR_CACHE_TTL=3600  # 1 hour
```

### Batch Processing

Process multiple documents efficiently:

```env
OCR_BATCH_ENABLED=true
OCR_BATCH_MAX_SIZE=10
OCR_BATCH_CONCURRENCY=3
```

## Monitoring

### Confidence Scores

Monitor confidence scores to identify problematic documents:

```typescript
if (result.data.confidence.overall < 0.85) {
  // Route to human verification
  console.log('Low confidence, needs review');
}

// Check individual field confidence
if (result.data.confidence.vendorGSTIN < 0.85) {
  console.log('GSTIN needs verification');
}
```

### Error Handling

```typescript
try {
  const result = await ocrService.extractFromImage(buffer);
} catch (error) {
  if (error.message.includes('not installed')) {
    console.error('OCR provider SDK not installed');
  } else if (error.message.includes('credentials')) {
    console.error('Invalid credentials');
  } else {
    console.error('OCR failed:', error);
  }
}
```

## Troubleshooting

### Common Issues

1. **"SDK not installed" error**
   - Install the required package: `npm install @google-cloud/documentai`

2. **"Invalid credentials" error**
   - Check environment variables
   - Verify API keys/credentials
   - Ensure service account has correct permissions

3. **Low accuracy**
   - Enable image enhancement
   - Try different provider
   - Check image quality (min 300 DPI recommended)

4. **Timeout errors**
   - Increase timeout: `OCR_TIMEOUT=60000`
   - Reduce image size
   - Check network connection

5. **Rate limiting**
   - Implement exponential backoff
   - Use batch processing
   - Consider upgrading plan

### Debug Mode

Enable debug logging:

```env
DEBUG=ocr:*
LOG_LEVEL=debug
```

## Cost Optimization

### Tips to Reduce Costs

1. **Use Tesseract for simple documents**
   - Good quality scans
   - Standard formats
   - English text only

2. **Enable caching**
   - Avoid reprocessing same documents
   - Set appropriate TTL

3. **Batch processing**
   - Process multiple documents together
   - Reduces API calls

4. **Image optimization**
   - Compress images before upload
   - Remove unnecessary pages
   - Convert to grayscale

5. **Free tiers**
   - Google: 1,000 pages/month free
   - Azure: 500 pages/month free
   - AWS: 1,000 pages/month free (first year)

## Support

For issues or questions:

1. Check this README
2. Review provider documentation
3. Check application logs
4. Contact support team

## Next Steps

After setting up OCR infrastructure:

1. ✅ Configure at least one provider
2. ✅ Test with sample invoices
3. ✅ Set up monitoring
4. ⏭️ Implement task 21.2: Invoice data extraction
5. ⏭️ Implement task 21.3: Confidence scoring
6. ⏭️ Implement task 21.4: Feedback loop

## References

- [Google Cloud Document AI](https://cloud.google.com/document-ai/docs)
- [Azure Form Recognizer](https://docs.microsoft.com/en-us/azure/applied-ai-services/form-recognizer/)
- [AWS Textract](https://docs.aws.amazon.com/textract/)
- [Tesseract OCR](https://github.com/tesseract-ocr/tesseract)
