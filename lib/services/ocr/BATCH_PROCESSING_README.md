# OCR Batch Processing

## Overview

The batch processing system allows processing multiple invoices simultaneously with:
- Concurrent processing with configurable limits
- Progress tracking and real-time updates
- Automatic retry on failures
- Support for multiple upload sources (web, mobile, email)
- Error handling and reporting

## Features

### 1. Concurrent Processing
- Process multiple invoices in parallel
- Configurable concurrency limit (default: 3)
- Optimized for different sources (web: 3, mobile: 2)

### 2. Progress Tracking
- Real-time progress updates
- Per-item completion callbacks
- Overall batch progress reporting
- Percentage completion tracking

### 3. Automatic Retry
- Retry failed items automatically
- Exponential backoff strategy
- Configurable retry attempts (default: 2)
- Per-item retry tracking

### 4. Multiple Upload Sources
- **Web Upload**: Standard browser upload
- **Mobile Upload**: Optimized for mobile networks
- **Email Upload**: Process email attachments

### 5. Error Handling
- Graceful error handling per item
- Detailed error messages
- Failed items don't block batch
- Error callbacks for monitoring

## Usage

### Basic Batch Processing

```typescript
import { BatchProcessor } from '@/lib/services/ocr/batch-processor';

const processor = new BatchProcessor({
  maxConcurrency: 3,
  retryFailures: true,
  maxRetries: 2,
  onProgress: (progress) => {
    console.log(`Progress: ${progress.percentage}%`);
    console.log(`Completed: ${progress.completed}/${progress.total}`);
  },
  onItemComplete: (result) => {
    if (result.success) {
      console.log(`✓ ${result.filename} processed successfully`);
    } else {
      console.log(`✗ ${result.filename} failed: ${result.error}`);
    }
  },
});

const items = [
  {
    id: '1',
    file: buffer1,
    filename: 'invoice1.jpg',
    source: 'web',
  },
  {
    id: '2',
    file: buffer2,
    filename: 'invoice2.pdf',
    source: 'web',
  },
];

const result = await processor.processBatch(items);

console.log(`Batch completed: ${result.successCount}/${result.totalItems} successful`);
```

### Web Upload

```typescript
const result = await processor.processWebUpload(
  [
    { id: '1', buffer: file1Buffer, filename: 'invoice1.jpg' },
    { id: '2', buffer: file2Buffer, filename: 'invoice2.pdf' },
  ],
  'user-123',
  {
    onProgress: (progress) => {
      updateUI(progress);
    },
  }
);
```

### Mobile Upload

```typescript
const result = await processor.processMobileUpload(
  [
    { id: '1', buffer: photo1Buffer, filename: 'photo1.jpg' },
    { id: '2', buffer: photo2Buffer, filename: 'photo2.jpg' },
  ],
  {
    onProgress: (progress) => {
      sendProgressToMobile(progress);
    },
  }
);
```

### Email Attachments

```typescript
const result = await processor.processEmailAttachments(
  [
    {
      id: '1',
      buffer: attachment1Buffer,
      filename: 'invoice.pdf',
      emailFrom: 'vendor@example.com',
      emailSubject: 'Invoice #12345',
    },
  ],
  {
    onProgress: (progress) => {
      logProgress(progress);
    },
  }
);
```

## API Endpoints

### POST /api/ocr/batch/upload

Upload multiple invoices for batch processing.

**Request:**
```typescript
FormData {
  files: File[],
  source: 'web' | 'mobile',
  userId: string
}
```

**Response:**
```typescript
{
  success: true,
  batchId: string,
  totalItems: number,
  successCount: number,
  failureCount: number,
  processingTime: number,
  results: Array<{
    id: string,
    filename: string,
    success: boolean,
    error?: string,
    confidence?: number,
    needsVerification?: boolean
  }>
}
```

**Example:**
```typescript
const formData = new FormData();
files.forEach(file => formData.append('files', file));
formData.append('source', 'web');
formData.append('userId', 'user-123');

const response = await fetch('/api/ocr/batch/upload', {
  method: 'POST',
  body: formData,
});

const data = await response.json();
console.log(`Processed ${data.successCount}/${data.totalItems} invoices`);
```

### POST /api/ocr/batch/mobile

Mobile-optimized batch upload.

**Request:**
```typescript
FormData {
  files: File[],
  deviceId: string,
  userId: string
}
```

**Response:**
```typescript
{
  success: true,
  batchId: string,
  totalItems: number,
  successCount: number,
  failureCount: number,
  results: Array<{
    id: string,
    filename: string,
    success: boolean,
    data?: {
      vendorName: string,
      invoiceNumber: string,
      totalAmount: number,
      confidence: number
    }
  }>
}
```

**Limits:**
- Maximum 20 files per batch
- Lower concurrency (2) for mobile networks
- More retries (3) for network issues

### POST /api/ocr/batch/email

Process email attachments.

**Request:**
```typescript
{
  from: string,
  subject: string,
  attachments: Array<{
    filename: string,
    content: string, // Base64
    contentType: string
  }>,
  receivedAt: string
}
```

**Response:**
```typescript
{
  success: true,
  batchId: string,
  emailFrom: string,
  emailSubject: string,
  totalAttachments: number,
  successCount: number,
  failureCount: number,
  results: Array<{
    id: string,
    filename: string,
    success: boolean,
    data?: {
      vendorName: string,
      vendorGSTIN: string,
      invoiceNumber: string,
      invoiceDate: Date,
      totalAmount: number,
      confidence: number,
      needsVerification: boolean
    }
  }>,
  summary: {
    successfulInvoices: number,
    failedInvoices: number,
    totalAmount: number
  }
}
```

### GET /api/ocr/batch/[batchId]/status

Get batch processing status.

**Response:**
```typescript
{
  batchId: string,
  status: 'processing' | 'completed' | 'failed',
  progress: {
    total: number,
    completed: number,
    failed: number,
    inProgress: number,
    percentage: number
  },
  startTime: string,
  estimatedCompletion: string
}
```

## React Component

### BatchUpload Component

```typescript
import { BatchUpload } from '@/components/ocr/BatchUpload';

function InvoiceUploadPage() {
  return (
    <BatchUpload
      maxFiles={50}
      source="web"
      onComplete={(results) => {
        console.log('Batch completed:', results);
        // Handle results...
      }}
    />
  );
}
```

**Props:**
- `maxFiles`: Maximum files allowed (default: 50)
- `source`: Upload source ('web' | 'mobile')
- `onComplete`: Callback when batch completes

**Features:**
- Drag and drop support
- File preview and management
- Real-time progress tracking
- Results display with confidence scores
- Error handling and display

## Configuration

### Environment Variables

```env
# Batch Processing
OCR_BATCH_ENABLED=true
OCR_BATCH_MAX_SIZE=50
OCR_BATCH_CONCURRENCY=3
OCR_BATCH_MOBILE_CONCURRENCY=2
OCR_BATCH_RETRY_ENABLED=true
OCR_BATCH_MAX_RETRIES=2

# Timeouts
OCR_BATCH_TIMEOUT=300000  # 5 minutes
OCR_BATCH_ITEM_TIMEOUT=30000  # 30 seconds per item
```

### Processor Configuration

```typescript
const processor = new BatchProcessor({
  maxConcurrency: 3,        // Process 3 items at a time
  retryFailures: true,      // Retry failed items
  maxRetries: 2,            // Retry up to 2 times
});

// Update configuration
processor.setMaxConcurrency(5);
processor.setRetryConfig(true, 3);
processor.setOCRProvider('google');
```

## Performance Considerations

### Concurrency Limits

**Web Upload:**
- Default: 3 concurrent items
- Recommended: 3-5 for good balance
- Maximum: 10 (may cause memory issues)

**Mobile Upload:**
- Default: 2 concurrent items
- Recommended: 2-3 for mobile networks
- Maximum: 5

**Email Processing:**
- Default: 3 concurrent items
- Recommended: 3-5
- Maximum: 10

### File Size Limits

- Maximum file size: 10MB per file
- Maximum batch size: 50 files (web), 20 files (mobile)
- Total batch size: 500MB recommended

### Processing Time

- Average: 2-5 seconds per invoice
- With retry: 5-10 seconds per invoice
- Batch of 10 invoices: 20-50 seconds
- Batch of 50 invoices: 2-5 minutes

## Error Handling

### Common Errors

**1. File Too Large**
```typescript
{
  error: 'File size exceeds 10MB limit',
  filename: 'large-invoice.pdf'
}
```

**2. Invalid File Type**
```typescript
{
  error: 'Invalid file type. Only images and PDFs allowed',
  filename: 'document.docx'
}
```

**3. OCR Processing Failed**
```typescript
{
  error: 'OCR processing failed: Image quality too low',
  filename: 'blurry-invoice.jpg',
  retryCount: 2
}
```

**4. Batch Size Exceeded**
```typescript
{
  error: 'Maximum 50 files allowed per batch',
  filesProvided: 75
}
```

### Retry Strategy

1. **First Attempt**: Process with default settings
2. **Second Attempt**: Wait 2 seconds, retry with enhanced image processing
3. **Third Attempt**: Wait 4 seconds, try alternative OCR provider
4. **Final**: Mark as failed, return error

## Monitoring

### Progress Tracking

```typescript
processor.processBatch(items, {
  onProgress: (progress) => {
    console.log(`
      Total: ${progress.total}
      Completed: ${progress.completed}
      Failed: ${progress.failed}
      In Progress: ${progress.inProgress}
      Percentage: ${progress.percentage}%
    `);
  },
});
```

### Item Tracking

```typescript
processor.processBatch(items, {
  onItemComplete: (result) => {
    if (result.success) {
      logSuccess(result);
      saveToDatabase(result.data);
    } else {
      logError(result);
      notifyUser(result.error);
    }
  },
  onItemError: (error) => {
    alertAdmin(error);
    logToMonitoring(error);
  },
});
```

## Best Practices

### 1. Batch Size
- Keep batches under 50 files for web
- Keep batches under 20 files for mobile
- Split large batches into smaller chunks

### 2. File Quality
- Ensure images are at least 300 DPI
- Use clear, well-lit photos
- Avoid blurry or skewed images

### 3. Error Handling
- Always handle errors gracefully
- Provide clear error messages to users
- Log errors for monitoring

### 4. Progress Updates
- Update UI frequently (every item)
- Show percentage completion
- Display estimated time remaining

### 5. User Experience
- Show file preview before upload
- Allow removing files from batch
- Display results clearly
- Highlight items needing verification

## Integration Examples

### With Mobile App

```typescript
// Mobile app captures photos
const photos = await captureInvoicePhotos();

// Upload to server
const formData = new FormData();
photos.forEach(photo => {
  formData.append('files', {
    uri: photo.uri,
    type: 'image/jpeg',
    name: photo.filename,
  });
});
formData.append('deviceId', deviceId);
formData.append('userId', userId);

const response = await fetch('/api/ocr/batch/mobile', {
  method: 'POST',
  body: formData,
});

const results = await response.json();
// Display results in mobile app
```

### With Email Integration

```typescript
// Email webhook receives invoice
app.post('/webhook/email', async (req, res) => {
  const { from, subject, attachments } = req.body;

  // Process attachments
  const response = await fetch('/api/ocr/batch/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      subject,
      attachments,
      receivedAt: new Date().toISOString(),
    }),
  });

  const results = await response.json();
  
  // Send confirmation email
  await sendEmail(from, 'Invoice Processing Complete', results);
  
  res.json({ success: true });
});
```

## Troubleshooting

### Batch Processing Slow

**Causes:**
- Too many concurrent items
- Large file sizes
- Slow OCR provider

**Solutions:**
- Reduce concurrency
- Compress images before upload
- Switch to faster OCR provider

### High Failure Rate

**Causes:**
- Poor image quality
- Unsupported formats
- OCR provider issues

**Solutions:**
- Enable image enhancement
- Validate file types before upload
- Configure fallback providers

### Memory Issues

**Causes:**
- Too many concurrent items
- Large batch sizes
- Memory leaks

**Solutions:**
- Reduce concurrency
- Process in smaller batches
- Monitor memory usage

## Future Enhancements

- [ ] WebSocket support for real-time progress
- [ ] Database persistence for batch status
- [ ] Batch cancellation support
- [ ] Priority queue for urgent batches
- [ ] Batch scheduling (process at specific time)
- [ ] Advanced retry strategies
- [ ] Batch analytics and reporting
- [ ] Multi-user batch management

## Support

For issues or questions:
1. Check this documentation
2. Review error logs
3. Test with sample invoices
4. Contact support team

## References

- [OCR Infrastructure Setup](./README.md)
- [Invoice Data Extraction](./INVOICE_EXTRACTION_README.md)
- [Feedback Loop](./FEEDBACK_LOOP_README.md)

