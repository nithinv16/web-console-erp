# OCR Batch Processing - Quick Start Guide

## Overview

Process multiple invoices simultaneously with automatic OCR extraction. Upload from web, mobile app, or email and get structured invoice data in minutes.

## Quick Start

### 1. Web Upload (Browser)

```typescript
// Using the React component
import { BatchUpload } from '@/components/ocr/BatchUpload';

function MyPage() {
  return (
    <BatchUpload
      maxFiles={50}
      onComplete={(results) => {
        console.log(`Processed ${results.successCount} invoices`);
      }}
    />
  );
}
```

### 2. Mobile Upload (API)

```typescript
// From mobile app
const formData = new FormData();
photos.forEach(photo => {
  formData.append('files', photo);
});
formData.append('deviceId', deviceId);
formData.append('userId', userId);

const response = await fetch('/api/ocr/batch/mobile', {
  method: 'POST',
  body: formData,
});

const results = await response.json();
```

### 3. Email Processing (Webhook)

```typescript
// Email webhook
app.post('/webhook/email', async (req, res) => {
  const response = await fetch('/api/ocr/batch/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: req.body.from,
      subject: req.body.subject,
      attachments: req.body.attachments,
    }),
  });
  
  const results = await response.json();
  res.json({ success: true });
});
```

## Features

✅ **Concurrent Processing** - Process 3-5 invoices simultaneously  
✅ **Automatic Retry** - Retry failed items automatically  
✅ **Progress Tracking** - Real-time progress updates  
✅ **Multiple Sources** - Web, mobile, email support  
✅ **Error Handling** - Graceful error handling per item  
✅ **Confidence Scores** - Know which items need verification  

## Limits

| Source | Max Files | Max Size | Concurrency |
|--------|-----------|----------|-------------|
| Web    | 50        | 10MB     | 3           |
| Mobile | 20        | 10MB     | 2           |
| Email  | Unlimited | 10MB     | 3           |

## API Endpoints

### POST /api/ocr/batch/upload
Upload multiple invoices from web browser.

**Request:**
```bash
curl -X POST /api/ocr/batch/upload \
  -F "files=@invoice1.jpg" \
  -F "files=@invoice2.pdf" \
  -F "source=web" \
  -F "userId=user-123"
```

**Response:**
```json
{
  "success": true,
  "batchId": "batch_1234567890_abc123",
  "totalItems": 2,
  "successCount": 2,
  "failureCount": 0,
  "processingTime": 8500,
  "results": [
    {
      "id": "1",
      "filename": "invoice1.jpg",
      "success": true,
      "confidence": 0.95,
      "needsVerification": false
    },
    {
      "id": "2",
      "filename": "invoice2.pdf",
      "success": true,
      "confidence": 0.82,
      "needsVerification": true
    }
  ]
}
```

### POST /api/ocr/batch/mobile
Mobile-optimized batch upload.

### POST /api/ocr/batch/email
Process email attachments.

### GET /api/ocr/batch/[batchId]/status
Get batch processing status.

## Configuration

### Environment Variables

```env
# Enable batch processing
OCR_BATCH_ENABLED=true

# Limits
OCR_BATCH_MAX_SIZE=50
OCR_BATCH_CONCURRENCY=3

# Retry
OCR_BATCH_RETRY_ENABLED=true
OCR_BATCH_MAX_RETRIES=2
```

### Runtime Configuration

```typescript
import { BatchProcessor } from '@/lib/services/ocr/batch-processor';

const processor = new BatchProcessor({
  maxConcurrency: 3,
  retryFailures: true,
  maxRetries: 2,
});

// Update settings
processor.setMaxConcurrency(5);
processor.setRetryConfig(true, 3);
```

## Progress Tracking

```typescript
const processor = new BatchProcessor({
  onProgress: (progress) => {
    console.log(`Progress: ${progress.percentage}%`);
    console.log(`Completed: ${progress.completed}/${progress.total}`);
    console.log(`Failed: ${progress.failed}`);
  },
  onItemComplete: (result) => {
    if (result.success) {
      console.log(`✓ ${result.filename}`);
    } else {
      console.log(`✗ ${result.filename}: ${result.error}`);
    }
  },
});
```

## Error Handling

### Common Errors

**File Too Large:**
```json
{
  "error": "File size exceeds 10MB limit",
  "filename": "large-invoice.pdf"
}
```

**Invalid File Type:**
```json
{
  "error": "Invalid file type. Only images and PDFs allowed",
  "filename": "document.docx"
}
```

**OCR Failed:**
```json
{
  "error": "OCR processing failed: Image quality too low",
  "filename": "blurry-invoice.jpg",
  "retryCount": 2
}
```

### Handling Errors

```typescript
const result = await processor.processBatch(items, {
  onItemError: (error) => {
    // Log error
    console.error(`Error processing ${error.filename}:`, error.error);
    
    // Notify user
    notifyUser(`Failed to process ${error.filename}`);
    
    // Track for analytics
    trackError(error);
  },
});

// Check results
result.results.forEach(item => {
  if (!item.success) {
    handleFailedItem(item);
  }
});
```

## Best Practices

### 1. Batch Size
- Keep batches under 50 files for web
- Keep batches under 20 files for mobile
- Split large batches into smaller chunks

### 2. File Quality
- Use images at least 300 DPI
- Ensure good lighting
- Avoid blurry or skewed images

### 3. Progress Updates
- Update UI frequently
- Show percentage completion
- Display item-level status

### 4. Error Handling
- Handle errors gracefully
- Provide clear error messages
- Allow retry for failed items

### 5. User Experience
- Show file preview
- Allow removing files
- Display clear results
- Highlight verification needs

## Examples

### Example 1: Simple Web Upload

```typescript
import { BatchProcessor } from '@/lib/services/ocr/batch-processor';

async function uploadInvoices(files: File[]) {
  const processor = new BatchProcessor();
  
  const fileBuffers = await Promise.all(
    files.map(async (file, i) => ({
      id: `${i}`,
      buffer: Buffer.from(await file.arrayBuffer()),
      filename: file.name,
    }))
  );
  
  const result = await processor.processWebUpload(
    fileBuffers,
    'user-123'
  );
  
  console.log(`Success: ${result.successCount}/${result.totalItems}`);
  return result;
}
```

### Example 2: Mobile Upload with Progress

```typescript
async function uploadFromMobile(photos: Photo[]) {
  const processor = new BatchProcessor({
    maxConcurrency: 2,
    onProgress: (progress) => {
      updateProgressBar(progress.percentage);
    },
  });
  
  const result = await processor.processMobileUpload(photos);
  
  // Save successful results
  result.results
    .filter(r => r.success)
    .forEach(r => saveToLocalDB(r.data));
  
  return result;
}
```

### Example 3: Email Processing

```typescript
async function processEmailInvoices(email: Email) {
  const processor = new BatchProcessor();
  
  const result = await processor.processEmailAttachments(
    email.attachments.map(att => ({
      id: att.id,
      buffer: Buffer.from(att.content, 'base64'),
      filename: att.filename,
      emailFrom: email.from,
      emailSubject: email.subject,
    }))
  );
  
  // Send confirmation email
  await sendEmail(
    email.from,
    'Invoice Processing Complete',
    `Processed ${result.successCount} invoices successfully`
  );
  
  return result;
}
```

## Troubleshooting

### Batch Processing Slow

**Problem:** Batch takes too long to process

**Solutions:**
- Reduce concurrency if server is overloaded
- Compress images before upload
- Use faster OCR provider (Google recommended)

### High Failure Rate

**Problem:** Many items failing

**Solutions:**
- Check image quality
- Enable image enhancement
- Configure fallback OCR providers

### Memory Issues

**Problem:** Server running out of memory

**Solutions:**
- Reduce concurrency
- Process in smaller batches
- Increase server memory

## Support

For help:
1. Check [Full Documentation](./lib/services/ocr/BATCH_PROCESSING_README.md)
2. Review [OCR Setup Guide](./lib/services/ocr/README.md)
3. Contact support team

## Next Steps

After batch processing:
1. ✅ Review results and confidence scores
2. ✅ Verify low-confidence items (Task 21.3)
3. ✅ Provide corrections for learning (Task 21.4)
4. ✅ Validate GSTIN numbers (Task 21.7)
5. ✅ Match products to catalog (Task 21.8)

## Related Documentation

- [OCR Infrastructure Setup](./lib/services/ocr/README.md)
- [Invoice Data Extraction](./TASK_21.2_INVOICE_DATA_EXTRACTION_COMPLETION.md)
- [Batch Processing Full Guide](./lib/services/ocr/BATCH_PROCESSING_README.md)

