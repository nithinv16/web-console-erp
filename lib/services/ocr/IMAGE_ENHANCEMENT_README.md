# Image Enhancement for OCR

This module provides image preprocessing and enhancement capabilities to improve OCR accuracy for poor quality images, scanned documents, and photos.

## Overview

The Image Enhancement service applies various preprocessing techniques to optimize images before OCR processing:

- **Denoising**: Removes noise from scanned documents
- **Sharpening**: Enhances text edges for better recognition
- **Contrast Enhancement**: Improves text visibility
- **Deskewing**: Corrects rotated/skewed images
- **Binarization**: Converts to black and white for optimal OCR
- **Upscaling**: Increases resolution of low-quality images
- **Grayscale Conversion**: Reduces color noise

## Installation

The image enhancement service requires the `sharp` library:

```bash
npm install sharp
```

Sharp is a high-performance image processing library that uses libvips.

## Usage

### Basic Enhancement

```typescript
import { imageEnhancer } from './lib/services/ocr/image-enhancer';
import * as fs from 'fs';

// Read image
const imageBuffer = fs.readFileSync('invoice.jpg');

// Enhance with default settings
const result = await imageEnhancer.enhance(imageBuffer);

console.log('Applied enhancements:', result.appliedEnhancements);
console.log('Quality score:', result.qualityScore);
console.log('New dimensions:', result.metadata.width, 'x', result.metadata.height);

// Save enhanced image
fs.writeFileSync('invoice-enhanced.jpg', result.buffer);
```

### Auto Enhancement

The `autoEnhance` method automatically determines the best enhancements based on image characteristics:

```typescript
// Automatically apply optimal enhancements
const result = await imageEnhancer.autoEnhance(imageBuffer);

// Use enhanced image for OCR
const ocrResult = await ocrService.extractFromImage(result.buffer);
```

### Custom Enhancement Options

```typescript
const result = await imageEnhancer.enhance(imageBuffer, {
  denoise: true,           // Remove noise
  sharpen: true,           // Sharpen edges
  contrast: true,          // Enhance contrast
  deskew: true,            // Correct rotation
  binarize: true,          // Convert to B&W
  grayscale: true,         // Convert to grayscale
  resize: {                // Resize image
    width: 2000,
    height: 2000,
    fit: 'inside'
  },
  rotate: 90,              // Rotate degrees
  quality: 95              // JPEG quality
});
```

### Specific Enhancement Operations

#### Deskew (Correct Rotation)

```typescript
// Automatically detect and correct skew
const deskewed = await imageEnhancer.deskew(imageBuffer);
```

#### Remove Borders

```typescript
// Remove white borders and margins
const trimmed = await imageEnhancer.removeBorders(imageBuffer);
```

#### Enhance Contrast

```typescript
// Improve contrast for better text visibility
const enhanced = await imageEnhancer.enhanceContrast(imageBuffer);
```

#### Remove Noise

```typescript
// Remove noise from scanned documents
const denoised = await imageEnhancer.removeNoise(imageBuffer);
```

#### Binarize

```typescript
// Convert to pure black and white
const binarized = await imageEnhancer.binarize(imageBuffer, 128);

// Or use adaptive binarization for uneven lighting
const adaptive = await imageEnhancer.adaptiveBinarize(imageBuffer);
```

#### Upscale

```typescript
// Upscale to 300 DPI
const upscaled = await imageEnhancer.upscale(imageBuffer, 300);
```

#### Compress

```typescript
// Compress while maintaining quality
const compressed = await imageEnhancer.compress(imageBuffer, 85);
```

### Get Enhancement Recommendations

```typescript
// Analyze image and get recommendations
const { recommended, reasons } = await imageEnhancer.getRecommendations(imageBuffer);

console.log('Recommended enhancements:', recommended);
console.log('Reasons:', reasons);

// Apply recommended enhancements
const result = await imageEnhancer.enhance(imageBuffer, recommended);
```

### Validate Image

```typescript
// Check if image is suitable for processing
const validation = await imageEnhancer.validate(imageBuffer);

if (!validation.valid) {
  console.error('Validation errors:', validation.errors);
}

if (validation.warnings.length > 0) {
  console.warn('Warnings:', validation.warnings);
}
```

### Batch Enhancement

```typescript
// Enhance multiple images
const buffers = [buffer1, buffer2, buffer3];
const results = await imageEnhancer.enhanceBatch(buffers, {
  denoise: true,
  sharpen: true,
  contrast: true
});

for (const result of results) {
  console.log('Quality score:', result.qualityScore);
}
```

## Integration with OCR Service

### Before OCR Processing

```typescript
import { InvoiceOCRService } from './lib/services/migration/invoice-ocr-service';
import { imageEnhancer } from './lib/services/ocr/image-enhancer';

const ocrService = new InvoiceOCRService();

// Enhance image before OCR
const enhanced = await imageEnhancer.autoEnhance(imageBuffer);

// Extract data from enhanced image
const result = await ocrService.extractFromImage(enhanced.buffer);
```

### Automatic Enhancement in OCR Service

The OCR service can automatically enhance images when the `enhance` option is enabled:

```typescript
const result = await ocrService.extractFromImage(imageBuffer, {
  enhance: true,  // Enable automatic enhancement
  provider: 'google'
});
```

## Enhancement Strategies

### For Scanned Documents

```typescript
const result = await imageEnhancer.enhance(imageBuffer, {
  grayscale: true,
  denoise: true,
  contrast: true,
  sharpen: true,
  binarize: false  // Usually not needed for good scans
});
```

### For Photos of Documents

```typescript
const result = await imageEnhancer.enhance(imageBuffer, {
  grayscale: true,
  denoise: true,
  contrast: true,
  sharpen: true,
  deskew: true,     // Photos often have skew
  binarize: true    // Helps with uneven lighting
});
```

### For Low-Quality Images

```typescript
const result = await imageEnhancer.enhance(imageBuffer, {
  grayscale: true,
  denoise: true,
  contrast: true,
  sharpen: true,
  binarize: true,
  resize: {
    width: 2000,
    height: 2000,
    fit: 'inside'
  }
});
```

### For Faded/Old Documents

```typescript
const result = await imageEnhancer.enhance(imageBuffer, {
  grayscale: true,
  contrast: true,   // Boost contrast significantly
  sharpen: true,
  binarize: true    // Convert to pure B&W
});
```

## Quality Scoring

The enhancement service calculates a quality score (0-100) based on:

- **Resolution** (0-40 points): Higher resolution = better score
- **DPI** (0-30 points): 300+ DPI = maximum points
- **Enhancements Applied** (0-30 points): More enhancements = higher score

```typescript
const result = await imageEnhancer.enhance(imageBuffer);

if (result.qualityScore < 50) {
  console.warn('Low quality image - OCR accuracy may be reduced');
} else if (result.qualityScore >= 80) {
  console.log('High quality image - OCR should be accurate');
}
```

## Performance Considerations

### Image Size

- **Small images** (<1000px): Automatically upscaled
- **Large images** (>5000px): May be slow to process
- **Optimal size**: 1500-3000px width/height

### Processing Time

Typical processing times on modern hardware:

- **Small image** (800x600): ~100ms
- **Medium image** (2000x1500): ~300ms
- **Large image** (4000x3000): ~800ms

### Memory Usage

Sharp is memory-efficient, but very large images may require significant RAM:

- **2MP image**: ~20MB RAM
- **5MP image**: ~50MB RAM
- **10MP image**: ~100MB RAM

### Optimization Tips

1. **Resize before enhancement** if image is very large
2. **Use batch processing** for multiple images
3. **Enable caching** to avoid reprocessing
4. **Compress output** to reduce storage

## Troubleshooting

### Common Issues

#### 1. "Sharp not installed" Error

```bash
npm install sharp
```

#### 2. Low Quality Score

- Check original image resolution
- Ensure image is not too compressed
- Try different enhancement options

#### 3. Slow Processing

- Reduce image size before enhancement
- Disable unnecessary enhancements
- Use batch processing for multiple images

#### 4. Poor OCR Results After Enhancement

- Try different enhancement combinations
- Check if binarization threshold needs adjustment
- Ensure image is not over-sharpened

### Debug Mode

Enable detailed logging:

```typescript
const result = await imageEnhancer.enhance(imageBuffer, options);
console.log('Applied enhancements:', result.appliedEnhancements);
console.log('Quality score:', result.qualityScore);
console.log('Metadata:', result.metadata);
```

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
const result = await imageEnhancer.autoEnhance(imageBuffer);
```

### 3. Get Recommendations for Manual Control

```typescript
const { recommended, reasons } = await imageEnhancer.getRecommendations(imageBuffer);
// Review and adjust recommendations
const result = await imageEnhancer.enhance(imageBuffer, recommended);
```

### 4. Monitor Quality Scores

```typescript
const result = await imageEnhancer.enhance(imageBuffer);
if (result.qualityScore < 60) {
  // Route to human verification
  console.warn('Low quality - manual review recommended');
}
```

### 5. Cache Enhanced Images

```typescript
// Cache enhanced images to avoid reprocessing
const cacheKey = `enhanced-${imageHash}`;
const cached = await cache.get(cacheKey);

if (cached) {
  return cached;
}

const result = await imageEnhancer.enhance(imageBuffer);
await cache.set(cacheKey, result.buffer, 3600);
```

## API Reference

### ImageEnhancer Class

#### Methods

- `enhance(buffer, options)`: Apply enhancements with custom options
- `autoEnhance(buffer)`: Automatically apply optimal enhancements
- `deskew(buffer)`: Correct image rotation
- `removeBorders(buffer, threshold)`: Remove white borders
- `enhanceContrast(buffer)`: Improve contrast
- `removeNoise(buffer)`: Remove noise
- `binarize(buffer, threshold)`: Convert to B&W
- `adaptiveBinarize(buffer)`: Adaptive B&W conversion
- `upscale(buffer, targetDPI)`: Increase resolution
- `compress(buffer, quality)`: Compress image
- `getMetadata(buffer)`: Get image information
- `validate(buffer)`: Validate image
- `enhanceBatch(buffers, options)`: Enhance multiple images
- `getRecommendations(buffer)`: Get enhancement suggestions

### Types

```typescript
interface ImageEnhancementOptions {
  denoise?: boolean;
  sharpen?: boolean;
  contrast?: boolean;
  deskew?: boolean;
  binarize?: boolean;
  grayscale?: boolean;
  resize?: {
    width?: number;
    height?: number;
    fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
  };
  rotate?: number;
  quality?: number;
}

interface EnhancementResult {
  buffer: Buffer;
  metadata: ImageMetadata;
  appliedEnhancements: string[];
  qualityScore: number;
}

interface ImageMetadata {
  width: number;
  height: number;
  format: string;
  size: number;
  dpi?: number;
  hasAlpha: boolean;
}
```

## Examples

### Complete Workflow

```typescript
import { imageEnhancer } from './lib/services/ocr/image-enhancer';
import { InvoiceOCRService } from './lib/services/migration/invoice-ocr-service';
import * as fs from 'fs';

async function processInvoice(imagePath: string) {
  // 1. Read image
  const imageBuffer = fs.readFileSync(imagePath);
  
  // 2. Validate
  const validation = await imageEnhancer.validate(imageBuffer);
  if (!validation.valid) {
    throw new Error(`Invalid image: ${validation.errors.join(', ')}`);
  }
  
  // 3. Get recommendations
  const { recommended, reasons } = await imageEnhancer.getRecommendations(imageBuffer);
  console.log('Enhancement recommendations:', reasons);
  
  // 4. Enhance
  const enhanced = await imageEnhancer.enhance(imageBuffer, recommended);
  console.log('Quality score:', enhanced.qualityScore);
  console.log('Applied:', enhanced.appliedEnhancements);
  
  // 5. Save enhanced image (optional)
  fs.writeFileSync('enhanced.jpg', enhanced.buffer);
  
  // 6. Extract data with OCR
  const ocrService = new InvoiceOCRService();
  const result = await ocrService.extractFromImage(enhanced.buffer);
  
  console.log('Vendor:', result.data.vendorName);
  console.log('Total:', result.data.totalAmount);
  console.log('Confidence:', result.data.confidence.overall);
  
  return result;
}

processInvoice('invoice.jpg').catch(console.error);
```

## Related Documentation

- [OCR Infrastructure Setup](./README.md)
- [Invoice Data Extraction](./INVOICE_EXTRACTION_README.md)
- [Sharp Documentation](https://sharp.pixelplumbing.com/)

## Support

For issues or questions:

1. Check this README
2. Review Sharp documentation
3. Check application logs
4. Contact support team

