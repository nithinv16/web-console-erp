# OCR Quick Start Guide

Get up and running with OCR in 5 minutes!

## Step 1: Choose Your Provider

For Indian businesses, we recommend **Google Cloud Document AI** for best accuracy with Indian invoice formats.

### Option A: Google Cloud (Recommended)

**Pros:**
- Best accuracy for Indian invoices
- Supports Hindi and regional languages
- 1,000 free pages/month
- Specialized invoice processor

**Setup Time:** 10 minutes

### Option B: Tesseract (Free Fallback)

**Pros:**
- Completely free
- Works offline
- No API limits

**Cons:**
- Lower accuracy
- Requires local installation

**Setup Time:** 5 minutes

## Step 2: Quick Setup

### Google Cloud Setup (10 minutes)

1. **Install SDK**
   ```bash
   npm install @google-cloud/documentai
   ```

2. **Create Google Cloud Account**
   - Go to https://console.cloud.google.com/
   - Create new project
   - Enable billing (free tier available)

3. **Enable Document AI**
   ```bash
   gcloud services enable documentai.googleapis.com
   ```

4. **Create Invoice Processor**
   - Go to Document AI > Processors
   - Click "Create Processor"
   - Select "Invoice Parser"
   - Choose location: "us"
   - Copy the Processor ID

5. **Create Service Account**
   ```bash
   # Create service account
   gcloud iam service-accounts create ocr-service

   # Grant permissions
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="serviceAccount:ocr-service@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
     --role="roles/documentai.apiUser"

   # Create key
   gcloud iam service-accounts keys create credentials.json \
     --iam-account=ocr-service@YOUR_PROJECT_ID.iam.gserviceaccount.com
   ```

6. **Configure Environment**
   ```bash
   # Copy example config
   cp .env.ocr.example .env.local

   # Edit .env.local
   GOOGLE_CLOUD_OCR_ENABLED=true
   GOOGLE_CLOUD_PROJECT_ID=your-project-id
   GOOGLE_CLOUD_LOCATION=us
   GOOGLE_CLOUD_PROCESSOR_ID=your-processor-id
   GOOGLE_CLOUD_CREDENTIALS='{"client_email":"...","private_key":"..."}'
   ```

### Tesseract Setup (5 minutes)

1. **Install Tesseract**
   
   **Ubuntu/Debian:**
   ```bash
   sudo apt-get install tesseract-ocr tesseract-ocr-hin
   ```

   **macOS:**
   ```bash
   brew install tesseract tesseract-lang
   ```

   **Windows:**
   - Download from https://github.com/UB-Mannheim/tesseract/wiki
   - Add to PATH

2. **Install Node Package**
   ```bash
   npm install tesseract.js
   ```

3. **Configure Environment**
   ```bash
   # Edit .env.local
   TESSERACT_OCR_PRIORITY=1
   TESSERACT_LANGUAGES=eng,hin
   ```

## Step 3: Test It!

Create a test file `test-ocr.ts`:

```typescript
import { InvoiceOCRService } from './lib/services/migration/invoice-ocr-service';
import * as fs from 'fs';

async function test() {
  const service = new InvoiceOCRService();
  
  // Set provider
  service.setOCRProvider('google'); // or 'tesseract'
  
  // Load test invoice
  const buffer = fs.readFileSync('test-invoice.jpg');
  
  // Extract data
  console.log('Processing invoice...');
  const result = await service.extractFromImage(buffer, {
    enhance: true
  });
  
  // Display results
  console.log('\n=== OCR Results ===');
  console.log('Vendor:', result.data.vendorName);
  console.log('GSTIN:', result.data.vendorGSTIN);
  console.log('Invoice #:', result.data.invoiceNumber);
  console.log('Date:', result.data.invoiceDate);
  console.log('Total:', result.data.totalAmount);
  console.log('Confidence:', (result.data.confidence.overall * 100).toFixed(1) + '%');
  
  if (result.needsVerification) {
    console.log('\n⚠️  Fields needing verification:');
    result.verificationFields.forEach(field => console.log('  -', field));
  }
  
  console.log('\n=== Line Items ===');
  result.data.lineItems.forEach((item, i) => {
    console.log(`${i + 1}. ${item.description} - ₹${item.amount}`);
  });
}

test().catch(console.error);
```

Run the test:

```bash
npx ts-node test-ocr.ts
```

## Step 4: Integrate into Your App

### API Route Example

Create `app/api/ocr/extract/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { InvoiceOCRService } from '@/lib/services/migration/invoice-ocr-service';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }
    
    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer());
    
    // Extract data
    const ocrService = new InvoiceOCRService();
    const result = await ocrService.extractFromImage(buffer, {
      enhance: true
    });
    
    return NextResponse.json({
      success: true,
      data: result.data,
      needsVerification: result.needsVerification,
      verificationFields: result.verificationFields,
      confidence: result.data.confidence
    });
  } catch (error) {
    console.error('OCR extraction failed:', error);
    return NextResponse.json(
      { error: 'OCR extraction failed' },
      { status: 500 }
    );
  }
}
```

### Frontend Component Example

```typescript
'use client';

import { useState } from 'react';

export function InvoiceUpload() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/ocr/extract', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      setResult(data);
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <input
        type="file"
        accept="image/*,.pdf"
        onChange={handleUpload}
        disabled={loading}
      />

      {loading && <p>Processing invoice...</p>}

      {result && (
        <div>
          <h3>Extracted Data</h3>
          <p>Vendor: {result.data.vendorName}</p>
          <p>Invoice #: {result.data.invoiceNumber}</p>
          <p>Total: ₹{result.data.totalAmount}</p>
          <p>Confidence: {(result.confidence.overall * 100).toFixed(1)}%</p>

          {result.needsVerification && (
            <div>
              <h4>⚠️ Please verify:</h4>
              <ul>
                {result.verificationFields.map((field: string) => (
                  <li key={field}>{field}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

## Step 5: Monitor & Optimize

### Check Confidence Scores

```typescript
if (result.data.confidence.overall < 0.85) {
  // Route to human verification queue
  await addToVerificationQueue(result);
}
```

### Enable Caching

```env
OCR_CACHE_RESULTS=true
OCR_CACHE_TTL=3600
```

### Batch Processing

```typescript
const files = ['invoice1.jpg', 'invoice2.jpg', 'invoice3.jpg'];
const results = [];

for (const file of files) {
  const buffer = fs.readFileSync(file);
  const result = await ocrService.extractFromImage(buffer);
  results.push(result);
}
```

## Common Issues

### "SDK not installed"
```bash
npm install @google-cloud/documentai
```

### "Invalid credentials"
- Check `.env.local` configuration
- Verify service account permissions
- Ensure API is enabled

### Low accuracy
- Enable image enhancement: `enhance: true`
- Check image quality (min 300 DPI)
- Try different provider

### Timeout
- Increase timeout: `OCR_TIMEOUT=60000`
- Reduce image size
- Check network connection

## Next Steps

1. ✅ Set up OCR provider
2. ✅ Test with sample invoices
3. ⏭️ Implement verification workflow
4. ⏭️ Set up monitoring
5. ⏭️ Train custom models (optional)

## Cost Optimization Tips

1. **Use free tiers**
   - Google: 1,000 pages/month free
   - Process during off-peak hours

2. **Enable caching**
   - Avoid reprocessing same documents

3. **Optimize images**
   - Compress before upload
   - Remove unnecessary pages

4. **Use Tesseract for simple docs**
   - Good quality scans
   - Standard formats

## Support

Need help? Check:
- Full documentation: `lib/services/ocr/README.md`
- Provider docs: See links in README
- Application logs for errors

## Success! 🎉

You're now ready to extract invoice data automatically!

Try uploading an invoice and watch the magic happen. The system will:
- Extract vendor details
- Parse line items
- Calculate totals
- Validate GSTIN
- Flag low-confidence fields

Happy automating! 🚀
