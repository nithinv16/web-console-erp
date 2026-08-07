# Image Enhancement for OCR - Quick Start Guide

## Overview

The image enhancement feature improves OCR accuracy for poor quality images by applying preprocessing techniques like denoising, sharpening, contrast enhancement, and binarization.

**Task:** 21.9 - Add image enhancement  
**Requirements:** 22.8

## Features

✅ **Automatic Enhancement** - Intelligently applies optimal enhancements  
✅ **Denoising** - Removes noise from scanned documents  
✅ **Sharpening** - Enhances text edges for better recognition  
✅ **Contrast Enhancement** - Improves text visibility  
✅ **Deskewing** - Corrects rotated/skewed images  
✅ **Binarization** - Converts to black and white for optimal OCR  
✅ **Upscaling** - Increases resolution of low-quality images  
✅ **Quality Scoring** - Provides quality metrics for enhanced images  

## Installation

Install the required dependency:

```bash
npm install sharp
```

## Quick Start

### 1. Basic Usage with OCR Service

```typescript
import { InvoiceOCRService } from './lib/services/migration/invoice-ocr-service';
import * as fs from 'fs';

const ocrService = new InvoiceOCRService();

// Read invoice image
const imageBuffer = fs.readFileSync('invoice.jpg');

// Extract with automatic enhancement
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true  // Enable image enhancement
});

console.log('Vendor:', result.data.vendorName);
console.log('Invoice #:', result.data.invoiceNumber);
console.log('Total:', result.data.totalAmount);
console.log('Confidence:', result.data.confidence.overall);
```

### 2. Direct Image Enhancement

```typescript
import { imageEnhancer } from './lib/services/ocr/image-enhancer';

// Auto-enhance (recommended)
const enhanced = await imageEnhancer.autoEnhance(imageBuffer);

console.log('Applied enhancements:', enhanced.appliedEnhancements);
console.log('Quality score:', enhanced.qualityScore);

// Save enhanced image
fs.writeFileSync('invoice-enhanced.jpg', enhanced.buffer);
```

### 3. Custom Enhancement Options

```typescript
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true,
  enhancementOptions: {
    denoise: true,
    sharpen: true,
    contrast: true,
    deskew: true,
    binarize: false  // Only for very poor quality
  }
});
```

## When to Use Image Enhancement

### ✅ Use Enhancement For:

- **Scanned documents** with noise or artifacts
- **Photos of documents** taken with mobile phones
- **Low-resolution images** (<300 DPI)
- **Faded or old documents** with poor contrast
- **Skewed or rotated images**
- **Images with uneven lighting**

### ❌ Skip Enhancement For:

- **High-quality digital documents** (already clear)
- **Clean scans** at 300+ DPI
- **Images that are already processed**

## Enhancement Strategies

### For Scanned Documents

```typescript
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true,
  enhancementOptions: {
    denoise: true,
    sharpen: true,
    contrast: true,
    binarize: false  // Usually not needed for good scans
  }
});
```

### For Mobile Photos

```typescript
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true,
  enhancementOptions: {
    denoise: true,
    sharpen: true,
    contrast: true,
    deskew: true,     // Photos often have skew
    binarize: true    // Helps with uneven lighting
  }
});
```

### For Low-Quality Images

```typescript
// Use auto-enhancement - it will detect and apply optimal settings
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true  // Auto-enhancement enabled
});
```

## Quality Monitoring

### Check Quality Score

```typescript
import { imageEnhancer } from './lib/services/ocr/image-enhancer';

const enhanced = await imageEnhancer.autoEnhance(imageBuffer);

if (enhanced.qualityScore < 50) {
  console.warn('Low quality - manual review recommended');
} else if (enhanced.qualityScore >= 80) {
  console.log('High quality - OCR should be accurate');
}
```

### Get Enhancement Recommendations

```typescript
const { recommended, reasons } = await imageEnhancer.getRecommendations(imageBuffer);

console.log('Recommended enhancements:', recommended);
console.log('Reasons:', reasons);

// Apply recommendations
const enhanced = await imageEnhancer.enhance(imageBuffer, recommended);
```

## API Examples

### Batch Processing

```typescript
const invoiceFiles = ['invoice1.jpg', 'invoice2.jpg', 'invoice3.jpg'];

for (const file of invoiceFiles) {
  const buffer = fs.readFileSync(file);
  
  const result = await ocrService.extractFromImage(buffer, {
    enhance: true
  });
  
  console.log(`${file}: ${result.data.invoiceNumber} - ${result.data.totalAmount}`);
}
```

### PDF Processing with Enhancement

```typescript
const pdfBuffer = fs.readFileSync('invoices.pdf');

// PDF extraction automatically enhances each page
const result = await ocrService.extractFromPDF(pdfBuffer);
```

### Validation Before Processing

```typescript
import { imageEnhancer } from './lib/services/ocr/image-enhancer';

const validation = await imageEnhancer.validate(imageBuffer);

if (!validation.valid) {
  console.error('Invalid image:', validation.errors);
  return;
}

if (validation.warnings.length > 0) {
  console.warn('Warnings:', validation.warnings);
}

// Proceed with OCR
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true
});
```

## Performance Tips

### 1. Cache Enhanced Images

```typescript
const cacheKey = `enhanced-${invoiceId}`;
let enhancedBuffer = await cache.get(cacheKey);

if (!enhancedBuffer) {
  const enhanced = await imageEnhancer.autoEnhance(imageBuffer);
  enhancedBuffer = enhanced.buffer;
  await cache.set(cacheKey, enhancedBuffer, 3600); // Cache for 1 hour
}

const result = await ocrService.extractFromImage(enhancedBuffer);
```

### 2. Compress Large Images First

```typescript
import { imageEnhancer } from './lib/services/ocr/image-enhancer';

// Compress if image is very large
const metadata = await imageEnhancer.getMetadata(imageBuffer);

if (metadata.size > 5 * 1024 * 1024) { // > 5MB
  imageBuffer = await imageEnhancer.compress(imageBuffer, 85);
}

const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true
});
```

### 3. Skip Enhancement for High-Quality Images

```typescript
const metadata = await imageEnhancer.getMetadata(imageBuffer);

// Skip enhancement if already high quality
const shouldEnhance = metadata.dpi ? metadata.dpi < 300 : true;

const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: shouldEnhance
});
```

## Troubleshooting

### Issue: "Sharp not installed"

**Solution:**
```bash
npm install sharp
```

### Issue: Low OCR accuracy after enhancement

**Solutions:**
1. Try different enhancement options
2. Check original image quality
3. Adjust binarization threshold
4. Use auto-enhancement instead of custom options

```typescript
// Try auto-enhancement
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true  // Uses intelligent defaults
});
```

### Issue: Slow processing

**Solutions:**
1. Reduce image size before enhancement
2. Disable unnecessary enhancements
3. Use batch processing

```typescript
// Resize large images first
const metadata = await imageEnhancer.getMetadata(imageBuffer);

if (metadata.width > 3000) {
  const resized = await imageEnhancer.enhance(imageBuffer, {
    resize: {
      width: 2000,
      fit: 'inside'
    }
  });
  imageBuffer = resized.buffer;
}
```

### Issue: Over-sharpened or over-processed images

**Solution:** Use gentler enhancement settings

```typescript
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true,
  enhancementOptions: {
    denoise: true,
    sharpen: false,  // Disable sharpening
    contrast: true,
    binarize: false
  }
});
```

## Configuration

### Environment Variables

```env
# OCR Enhancement Settings
OCR_ENHANCE_IMAGES=true
OCR_ENHANCEMENT_QUALITY=95
OCR_MIN_DPI=300
OCR_MAX_FILE_SIZE=10485760  # 10MB
```

### Default Enhancement Options

The service uses these defaults when `enhance: true` is specified:

- **Grayscale**: Always enabled
- **Denoise**: Enabled
- **Sharpen**: Enabled
- **Contrast**: Enabled
- **Deskew**: Auto-detected
- **Binarize**: Only for low-quality images

## Best Practices

### 1. Always Validate First

```typescript
const validation = await imageEnhancer.validate(imageBuffer);
if (!validation.valid) {
  throw new Error(`Invalid image: ${validation.errors.join(', ')}`);
}
```

### 2. Use Auto-Enhancement for Unknown Images

```typescript
// Let the system decide optimal enhancements
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true
});
```

### 3. Monitor Quality Scores

```typescript
const enhanced = await imageEnhancer.autoEnhance(imageBuffer);

if (enhanced.qualityScore < 60) {
  // Route to human verification
  console.warn('Low quality - manual review recommended');
}
```

### 4. Save Enhanced Images for Review

```typescript
const enhanced = await imageEnhancer.autoEnhance(imageBuffer);

// Save for manual review if needed
if (enhanced.qualityScore < 70) {
  fs.writeFileSync(`enhanced-${invoiceId}.jpg`, enhanced.buffer);
}
```

## Integration with Existing Workflow

### Before (Without Enhancement)

```typescript
const result = await ocrService.extractFromImage(imageBuffer);
```

### After (With Enhancement)

```typescript
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true  // Just add this option!
});
```

That's it! The enhancement is automatically applied.

## Testing

### Test Enhancement

```bash
# Create test script
cat > test-enhancement.ts << 'EOF'
import { imageEnhancer } from './lib/services/ocr/image-enhancer';
import * as fs from 'fs';

async function test() {
  const buffer = fs.readFileSync('test-invoice.jpg');
  
  console.log('Original image:');
  const original = await imageEnhancer.getMetadata(buffer);
  console.log('  Size:', (original.size / 1024).toFixed(2), 'KB');
  console.log('  Dimensions:', original.width, 'x', original.height);
  console.log('  DPI:', original.dpi || 'unknown');
  
  console.log('\nEnhancing...');
  const enhanced = await imageEnhancer.autoEnhance(buffer);
  
  console.log('\nEnhanced image:');
  console.log('  Applied:', enhanced.appliedEnhancements);
  console.log('  Quality score:', enhanced.qualityScore);
  console.log('  Size:', (enhanced.metadata.size / 1024).toFixed(2), 'KB');
  console.log('  Dimensions:', enhanced.metadata.width, 'x', enhanced.metadata.height);
  
  fs.writeFileSync('test-invoice-enhanced.jpg', enhanced.buffer);
  console.log('\nSaved to: test-invoice-enhanced.jpg');
}

test().catch(console.error);
EOF

# Run test
npx ts-node test-enhancement.ts
```

## Next Steps

1. ✅ Image enhancement implemented
2. ⏭️ Test with various invoice formats
3. ⏭️ Monitor OCR accuracy improvements
4. ⏭️ Tune enhancement parameters based on results
5. ⏭️ Implement task 21.10: Email integration

## Related Documentation

- [Image Enhancement API Reference](./lib/services/ocr/IMAGE_ENHANCEMENT_README.md)
- [OCR Infrastructure Setup](./lib/services/ocr/README.md)
- [Invoice Data Extraction](./lib/services/ocr/invoice-data-extractor.ts)

## Support

For issues or questions:
1. Check this guide
2. Review the API documentation
3. Check application logs
4. Contact support team

---

**Task Status:** ✅ Completed  
**Requirements:** 22.8 - Handle poor quality images by applying image enhancement before OCR processing

