# Examples

This directory contains example scripts demonstrating various features of the ERP system.

## Image Enhancement Demo

**File:** `image-enhancement-demo.ts`

Demonstrates the image enhancement feature for improving OCR accuracy on poor quality images.

### Usage

```bash
# With a specific image
npx ts-node examples/image-enhancement-demo.ts path/to/invoice.jpg

# The script will:
# 1. Validate the image
# 2. Analyze original image metadata
# 3. Get enhancement recommendations
# 4. Apply auto-enhancement
# 5. Compare before and after
# 6. Save enhanced image
# 7. Optionally run OCR comparison
```

### Example Output

```
============================================================
Image Enhancement Demo
============================================================

Processing: test-invoice.jpg

✓ Image loaded: 245.67 KB

Step 1: Validating image...
------------------------------------------------------------
✓ Image is valid
⚠ Warnings:
  - Low DPI: 150 (recommended: 300+)

Step 2: Analyzing original image...
------------------------------------------------------------
Dimensions: 1200 x 1600 px
Format: JPEG
Size: 245.67 KB
DPI: 150
Has Alpha: No

Step 3: Getting enhancement recommendations...
------------------------------------------------------------
Recommended enhancements:
  - grayscale: true
  - denoise: true
  - contrast: true
  - sharpen: true
Reasons:
  - Low DPI - enhancement recommended
  - Grayscale improves OCR accuracy
  - Denoising removes scan artifacts
  - Contrast enhancement improves text clarity

Step 4: Applying auto-enhancement...
------------------------------------------------------------
✓ Enhancement completed in 287ms

Applied enhancements:
  ✓ grayscale
  ✓ upscale(1.67x)
  ✓ denoise
  ✓ contrast
  ✓ sharpen

Quality Score: 82/100
  → Excellent quality - OCR should be very accurate

Step 5: Comparing before and after...
------------------------------------------------------------
Original:
  Size: 245.67 KB
  Dimensions: 1200 x 1600 px

Enhanced:
  Size: 312.45 KB
  Dimensions: 2000 x 2667 px

Size change: +27.2%

Step 6: Saving enhanced image...
------------------------------------------------------------
✓ Saved to: test-invoice-enhanced.jpg

============================================================
Summary
============================================================
✓ Image enhanced successfully
✓ Quality score: 82/100
✓ Applied 5 enhancements
✓ Output saved to: test-invoice-enhanced.jpg

Next steps:
  1. Compare original and enhanced images visually
  2. Test OCR accuracy on both versions
  3. Adjust enhancement options if needed
```

### Requirements

- Node.js 18+ or 20+
- TypeScript
- Sharp library (`npm install sharp`)

### Related Documentation

- [Image Enhancement API](../lib/services/ocr/IMAGE_ENHANCEMENT_README.md)
- [Quick Start Guide](../IMAGE_ENHANCEMENT_QUICK_START.md)
- [Task Completion Summary](../TASK_21.9_IMAGE_ENHANCEMENT_COMPLETION.md)

## OCR Accuracy Metrics Demo

**File:** `ocr-accuracy-metrics-demo.ts`

Demonstrates the OCR accuracy metrics system for tracking vendor-level accuracy and identifying vendors needing manual review.

### Usage

```bash
# Run all examples
npx ts-node examples/ocr-accuracy-metrics-demo.ts

# Or import specific examples in your code
import { 
  example1_calculateVendorAccuracy,
  example2_generateMonthlyReport,
  example3_vendorsNeedingReview 
} from './examples/ocr-accuracy-metrics-demo';

await example1_calculateVendorAccuracy();
```

### Examples Included

1. **Calculate Vendor Accuracy** - Get accuracy metrics for a specific vendor
2. **Generate Monthly Report** - Create comprehensive accuracy report
3. **Vendors Needing Review** - Identify low-performing vendors
4. **Accuracy Trend** - View accuracy trends over time
5. **Export to CSV** - Export reports in CSV format
6. **Monitor Vendor** - Track specific vendor performance
7. **Weekly Monitoring** - Complete weekly monitoring workflow

### Example Output

```
=== Example 1: Calculate Vendor Accuracy ===

Vendor: ABC Suppliers
GSTIN: 27AABCU9603R1ZM
Total Documents: 150
Documents with Corrections: 15
Accuracy Rate: 90.00%
Average Confidence: 87.50%
Needs Manual Review: No
Trend: improving

Field-Level Accuracy:
  vendorName: 96.67% (145/150)
  invoiceNumber: 98.67% (148/150)
  totalAmount: 94.00% (141/150)

=== Example 2: Generate Monthly Report ===

Overall Metrics:
  Total Documents: 1500
  Average Accuracy: 92.30%
  Average Confidence: 88.20%
  Documents Needing Review: 120

Vendors Analyzed: 45
Low-Performing Vendors: 5

Top 5 Low-Performing Vendors:
  1. XYZ Corp: 78.50%
  2. DEF Industries: 81.20%
  3. GHI Traders: 82.80%

Recommendations:
  1. Overall OCR accuracy is below 90%. Consider reviewing image quality guidelines.
  2. 5 vendor(s) have accuracy below threshold. Consider vendor-specific templates.
```

### Requirements

- Node.js 18+ or 20+
- TypeScript
- Supabase client configured
- OCR documents and corrections data in database

### Related Documentation

- [Accuracy Metrics API](../lib/services/ocr/ACCURACY_METRICS_README.md)
- [Quick Start Guide](../OCR_ACCURACY_METRICS_QUICK_START.md)
- [Task Completion Summary](../TASK_21.11_ACCURACY_METRICS_COMPLETION.md)

