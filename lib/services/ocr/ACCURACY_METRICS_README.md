# OCR Accuracy Metrics

## Overview

The OCR Accuracy Metrics system tracks OCR extraction accuracy per vendor and identifies vendors requiring manual review. It provides comprehensive analytics to help improve OCR performance over time.

**Task:** 21.11 - Add accuracy metrics  
**Requirements:** 22.10

## Features

### 1. Vendor-Level Accuracy Tracking

Track OCR accuracy for each vendor individually:
- Overall accuracy rate (% of documents without corrections)
- Average confidence scores
- Field-level accuracy breakdown
- Trend analysis (improving/stable/declining)
- Automatic flagging of vendors needing manual review

### 2. Comprehensive Reporting

Generate detailed accuracy reports including:
- Overall system metrics
- Per-vendor performance
- Field-level accuracy
- Low-performing vendors
- Actionable recommendations

### 3. Trend Analysis

Monitor accuracy trends over time:
- Daily accuracy trends
- Confidence score trends
- Document processing volume
- Vendor-specific or system-wide trends

### 4. Manual Review Identification

Automatically identify vendors requiring manual review based on:
- Accuracy below 85% threshold
- Confidence below 80% threshold
- Declining accuracy trends
- High correction rates

## Database Schema

### ocr_documents

Stores processed OCR documents with vendor information:

```sql
CREATE TABLE ocr_documents (
  id UUID PRIMARY KEY,
  vendor_id UUID REFERENCES vendors(id),
  document_type TEXT,
  extracted_data JSONB,
  confidence_scores JSONB,
  processing_status TEXT,
  needs_manual_review BOOLEAN,
  created_at TIMESTAMP
);
```

### vendor_accuracy_cache

Caches vendor accuracy metrics for performance:

```sql
CREATE TABLE vendor_accuracy_cache (
  id UUID PRIMARY KEY,
  vendor_id UUID,
  period_start DATE,
  period_end DATE,
  total_documents INTEGER,
  accuracy_rate DECIMAL,
  average_confidence DECIMAL,
  needs_manual_review BOOLEAN,
  field_accuracy JSONB,
  trend TEXT
);
```

### accuracy_reports

Stores generated accuracy reports:

```sql
CREATE TABLE accuracy_reports (
  id UUID PRIMARY KEY,
  report_type TEXT,
  period_start DATE,
  period_end DATE,
  report_data JSONB,
  generated_by UUID,
  generated_at TIMESTAMP
);
```

## API Endpoints

### Get Vendor Accuracy

```http
GET /api/ocr/accuracy/vendor/{vendorId}?startDate=2024-01-01&endDate=2024-01-31
```

**Response:**
```json
{
  "vendorId": "uuid",
  "vendorName": "ABC Suppliers",
  "vendorGSTIN": "27AABCU9603R1ZM",
  "totalDocuments": 150,
  "documentsWithCorrections": 15,
  "accuracyRate": 0.90,
  "averageConfidence": 0.87,
  "fieldAccuracy": {
    "vendorName": {
      "totalExtractions": 150,
      "correctExtractions": 145,
      "accuracyRate": 0.97,
      "averageConfidence": 0.92
    },
    "invoiceNumber": {
      "totalExtractions": 150,
      "correctExtractions": 148,
      "accuracyRate": 0.99,
      "averageConfidence": 0.95
    }
  },
  "needsManualReview": false,
  "trend": "improving"
}
```

### Generate Accuracy Report

```http
GET /api/ocr/accuracy/report?startDate=2024-01-01&endDate=2024-01-31&format=json
```

**Response:**
```json
{
  "generatedAt": "2024-01-31T10:00:00Z",
  "period": {
    "startDate": "2024-01-01",
    "endDate": "2024-01-31"
  },
  "overallMetrics": {
    "totalDocuments": 1500,
    "averageAccuracy": 0.92,
    "averageConfidence": 0.88,
    "documentsNeedingReview": 120
  },
  "vendorMetrics": [...],
  "fieldMetrics": [...],
  "lowPerformingVendors": [...],
  "recommendations": [
    "Overall OCR accuracy is below 90%. Consider reviewing image quality guidelines.",
    "5 vendor(s) have accuracy below threshold. Consider vendor-specific templates."
  ]
}
```

### Get Vendors Needing Review

```http
GET /api/ocr/accuracy/needs-review?startDate=2024-01-01&endDate=2024-01-31
```

**Response:**
```json
{
  "count": 5,
  "vendors": [
    {
      "vendorId": "uuid",
      "vendorName": "XYZ Corp",
      "vendorGSTIN": "27AABCU9603R1ZM",
      "totalDocuments": 50,
      "accuracyRate": 0.78,
      "averageConfidence": 0.75,
      "needsManualReview": true,
      "trend": "declining"
    }
  ]
}
```

### Get Accuracy Trend

```http
GET /api/ocr/accuracy/trend?days=30&vendorId=uuid
```

**Response:**
```json
{
  "days": 30,
  "vendorId": "uuid",
  "trend": [
    {
      "date": "2024-01-01",
      "accuracy": 0.85,
      "confidence": 0.82,
      "documentsProcessed": 45
    },
    {
      "date": "2024-01-02",
      "accuracy": 0.87,
      "confidence": 0.84,
      "documentsProcessed": 52
    }
  ]
}
```

## Usage Examples

### Calculate Vendor Accuracy

```typescript
import { accuracyMetricsService } from '@/lib/services/ocr/accuracy-metrics';

const metrics = await accuracyMetricsService.calculateVendorAccuracy(
  'vendor-uuid',
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

console.log(`Accuracy: ${(metrics.accuracyRate * 100).toFixed(2)}%`);
console.log(`Needs Review: ${metrics.needsManualReview}`);
```

### Generate Accuracy Report

```typescript
const report = await accuracyMetricsService.generateAccuracyReport(
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

console.log(`Total Documents: ${report.overallMetrics.totalDocuments}`);
console.log(`Average Accuracy: ${(report.overallMetrics.averageAccuracy * 100).toFixed(2)}%`);
console.log(`Recommendations: ${report.recommendations.length}`);
```

### Export Report to CSV

```typescript
const report = await accuracyMetricsService.generateAccuracyReport(
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

const csv = await accuracyMetricsService.exportReportToCSV(report);

// Save to file or send via email
fs.writeFileSync('accuracy-report.csv', csv);
```

### Get Vendors Needing Review

```typescript
const vendors = await accuracyMetricsService.getVendorsNeedingReview(
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

console.log(`${vendors.length} vendors need manual review`);

for (const vendor of vendors) {
  console.log(`${vendor.vendorName}: ${(vendor.accuracyRate * 100).toFixed(2)}%`);
}
```

### Get Accuracy Trend

```typescript
const trend = await accuracyMetricsService.getAccuracyTrend(30, 'vendor-uuid');

console.log('Last 30 days accuracy trend:');
for (const point of trend) {
  console.log(`${point.date}: ${(point.accuracy * 100).toFixed(2)}%`);
}
```

## Thresholds and Configuration

### Accuracy Thresholds

- **Manual Review Threshold:** 85% accuracy
- **Low Confidence Threshold:** 80% confidence
- **Minimum Documents for Trend:** 10 documents

### Trend Calculation

Trends are calculated by comparing recent performance (last 30 days) with older performance (30-60 days ago):

- **Improving:** Accuracy increased by >5%
- **Declining:** Accuracy decreased by >5%
- **Stable:** Accuracy change within ±5%

## Performance Optimization

### Caching

Vendor accuracy metrics are cached in `vendor_accuracy_cache` table to improve performance:

```sql
-- Update cache for a vendor
SELECT update_vendor_accuracy_cache(
  'vendor-uuid',
  '2024-01-01'::DATE,
  '2024-01-31'::DATE
);
```

### Batch Processing

For large-scale reporting, process vendors in batches:

```typescript
const vendorIds = await getAllVendorIds();
const batchSize = 10;

for (let i = 0; i < vendorIds.length; i += batchSize) {
  const batch = vendorIds.slice(i, i + batchSize);
  await Promise.all(
    batch.map(id => accuracyMetricsService.calculateVendorAccuracy(id, start, end))
  );
}
```

## Integration with Feedback Loop

Accuracy metrics integrate with the feedback loop system:

1. User corrections are tracked in `ocr_corrections` table
2. Corrections are used to calculate accuracy rates
3. Low accuracy triggers model retraining
4. Improved models increase accuracy over time

## Monitoring and Alerts

### Set Up Alerts

Monitor accuracy metrics and alert when thresholds are breached:

```typescript
const report = await accuracyMetricsService.generateAccuracyReport(
  startDate,
  endDate
);

if (report.overallMetrics.averageAccuracy < 0.85) {
  await sendAlert({
    type: 'LOW_ACCURACY',
    message: `Overall accuracy dropped to ${(report.overallMetrics.averageAccuracy * 100).toFixed(2)}%`,
    recommendations: report.recommendations,
  });
}
```

### Dashboard Integration

Display accuracy metrics in admin dashboard:

```typescript
// Get current month metrics
const thisMonth = await accuracyMetricsService.generateAccuracyReport(
  startOfMonth(new Date()),
  new Date()
);

// Get trend
const trend = await accuracyMetricsService.getAccuracyTrend(30);

// Display in dashboard
<AccuracyDashboard
  overallAccuracy={thisMonth.overallMetrics.averageAccuracy}
  trend={trend}
  vendorsNeedingReview={thisMonth.lowPerformingVendors.length}
/>
```

## Best Practices

1. **Regular Monitoring:** Generate weekly accuracy reports
2. **Proactive Review:** Address vendors with declining trends early
3. **Quality Guidelines:** Share image quality guidelines with users
4. **Vendor Templates:** Create custom templates for low-accuracy vendors
5. **Continuous Improvement:** Use feedback loop to improve models
6. **Performance Tracking:** Monitor accuracy trends over time

## Troubleshooting

### Low Accuracy for Specific Vendor

1. Check image quality of vendor invoices
2. Review field-level accuracy to identify problem fields
3. Consider creating vendor-specific extraction rules
4. Enable manual review for this vendor

### Declining Accuracy Trend

1. Check for recent changes in invoice formats
2. Review image quality of recent uploads
3. Analyze correction patterns
4. Consider model retraining

### High Manual Review Volume

1. Lower confidence threshold temporarily
2. Improve image quality guidelines
3. Add more training data for problematic fields
4. Consider vendor-specific models

## Related Documentation

- [OCR Infrastructure](./README.md)
- [Feedback Loop](./FEEDBACK_LOOP_README.md)
- [Invoice Data Extraction](./INVOICE_EXTRACTION_QUICK_START.md)
- [GSTIN Validation](./GSTIN_VALIDATION_README.md)
