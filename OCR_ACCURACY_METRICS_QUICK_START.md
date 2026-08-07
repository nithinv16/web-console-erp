# OCR Accuracy Metrics - Quick Start Guide

## Overview

Track OCR accuracy per vendor, identify vendors needing manual review, and generate comprehensive accuracy reports.

**Task:** 21.11 - Add accuracy metrics  
**Requirements:** 22.10

## Quick Setup

### 1. Run Database Migration

```bash
# Apply the accuracy metrics migration
psql -d your_database -f sql/ocr_accuracy_metrics_migration.sql
```

### 2. Import the Service

```typescript
import { accuracyMetricsService } from '@/lib/services/ocr/accuracy-metrics';
```

## Common Use Cases

### Track Vendor Accuracy

```typescript
// Get accuracy for a specific vendor
const metrics = await accuracyMetricsService.calculateVendorAccuracy(
  'vendor-uuid',
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

console.log(`Vendor: ${metrics.vendorName}`);
console.log(`Accuracy: ${(metrics.accuracyRate * 100).toFixed(2)}%`);
console.log(`Needs Review: ${metrics.needsManualReview ? 'Yes' : 'No'}`);
```

### Generate Monthly Report

```typescript
// Generate report for current month
const startOfMonth = new Date();
startOfMonth.setDate(1);

const report = await accuracyMetricsService.generateAccuracyReport(
  startOfMonth,
  new Date()
);

console.log(`Total Documents: ${report.overallMetrics.totalDocuments}`);
console.log(`Average Accuracy: ${(report.overallMetrics.averageAccuracy * 100).toFixed(2)}%`);
console.log(`Vendors Needing Review: ${report.lowPerformingVendors.length}`);
```

### Identify Vendors Needing Review

```typescript
// Get vendors with low accuracy
const vendors = await accuracyMetricsService.getVendorsNeedingReview(
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

console.log(`${vendors.length} vendors need manual review:`);
vendors.forEach(v => {
  console.log(`- ${v.vendorName}: ${(v.accuracyRate * 100).toFixed(2)}%`);
});
```

### View Accuracy Trend

```typescript
// Get 30-day accuracy trend
const trend = await accuracyMetricsService.getAccuracyTrend(30);

console.log('Accuracy trend (last 30 days):');
trend.forEach(point => {
  console.log(`${point.date.toLocaleDateString()}: ${(point.accuracy * 100).toFixed(2)}%`);
});
```

### Export Report to CSV

```typescript
// Generate and export report
const report = await accuracyMetricsService.generateAccuracyReport(
  new Date('2024-01-01'),
  new Date('2024-01-31')
);

const csv = await accuracyMetricsService.exportReportToCSV(report);

// Download via API
// GET /api/ocr/accuracy/report?startDate=2024-01-01&endDate=2024-01-31&format=csv
```

## API Endpoints

### Get Vendor Accuracy

```bash
curl "http://localhost:3000/api/ocr/accuracy/vendor/VENDOR_ID?startDate=2024-01-01&endDate=2024-01-31"
```

### Generate Report

```bash
# JSON format
curl "http://localhost:3000/api/ocr/accuracy/report?startDate=2024-01-01&endDate=2024-01-31"

# CSV format
curl "http://localhost:3000/api/ocr/accuracy/report?startDate=2024-01-01&endDate=2024-01-31&format=csv" \
  -o accuracy-report.csv
```

### Get Vendors Needing Review

```bash
curl "http://localhost:3000/api/ocr/accuracy/needs-review?startDate=2024-01-01&endDate=2024-01-31"
```

### Get Accuracy Trend

```bash
# Overall trend
curl "http://localhost:3000/api/ocr/accuracy/trend?days=30"

# Vendor-specific trend
curl "http://localhost:3000/api/ocr/accuracy/trend?days=30&vendorId=VENDOR_ID"
```

## Key Metrics

### Accuracy Rate

Percentage of documents that didn't require corrections:

```
Accuracy Rate = (Total Documents - Documents with Corrections) / Total Documents
```

### Confidence Score

Average confidence score from OCR extraction (0-1 scale).

### Needs Manual Review

Vendor flagged for manual review if:
- Accuracy < 85%
- Confidence < 80%

### Trend

- **Improving:** Accuracy increased by >5% compared to previous period
- **Stable:** Accuracy change within ±5%
- **Declining:** Accuracy decreased by >5%

## Thresholds

| Metric | Threshold | Action |
|--------|-----------|--------|
| Accuracy Rate | < 85% | Flag for manual review |
| Confidence Score | < 80% | Flag for manual review |
| Documents for Trend | < 10 | Show "stable" trend |
| Trend Change | ±5% | Classify as improving/declining |

## Monitoring Dashboard

### Weekly Review Checklist

- [ ] Generate weekly accuracy report
- [ ] Review vendors with declining trends
- [ ] Address vendors needing manual review
- [ ] Check field-level accuracy for problem areas
- [ ] Review and implement recommendations

### Monthly Tasks

- [ ] Generate comprehensive monthly report
- [ ] Export report to CSV for stakeholders
- [ ] Analyze accuracy trends
- [ ] Update vendor-specific extraction rules
- [ ] Review and update quality guidelines

## Troubleshooting

### Low Accuracy for Vendor

**Problem:** Vendor accuracy consistently below 85%

**Solutions:**
1. Check image quality of vendor invoices
2. Review field-level accuracy to identify problem fields
3. Create vendor-specific extraction template
4. Enable mandatory manual review for this vendor

### Declining Accuracy Trend

**Problem:** Overall accuracy declining over time

**Solutions:**
1. Check for recent invoice format changes
2. Review image quality of recent uploads
3. Analyze correction patterns
4. Trigger model retraining with feedback data

### High Manual Review Volume

**Problem:** Too many documents flagged for review

**Solutions:**
1. Improve image quality guidelines
2. Add more training data for problematic fields
3. Lower confidence threshold temporarily
4. Consider vendor-specific models

## Integration Examples

### With Feedback Loop

```typescript
// When user makes a correction
await feedbackLoopService.collectCorrection({
  documentId: 'doc-uuid',
  userId: 'user-uuid',
  correctionType: 'FIELD_VALUE',
  fieldName: 'invoiceNumber',
  originalValue: '12345',
  correctedValue: '12346',
  confidence: 0.75,
});

// Accuracy metrics automatically updated
const metrics = await accuracyMetricsService.calculateVendorAccuracy(
  vendorId,
  startDate,
  endDate
);
```

### With Alert System

```typescript
// Check accuracy and send alerts
const vendors = await accuracyMetricsService.getVendorsNeedingReview(
  startDate,
  endDate
);

if (vendors.length > 0) {
  await sendAlert({
    type: 'VENDORS_NEED_REVIEW',
    count: vendors.length,
    vendors: vendors.map(v => v.vendorName),
  });
}
```

### With Dashboard

```typescript
// Display in admin dashboard
const report = await accuracyMetricsService.generateAccuracyReport(
  startOfMonth(new Date()),
  new Date()
);

return (
  <Dashboard>
    <MetricCard
      title="Overall Accuracy"
      value={`${(report.overallMetrics.averageAccuracy * 100).toFixed(1)}%`}
      trend={report.overallMetrics.averageAccuracy > 0.90 ? 'up' : 'down'}
    />
    <MetricCard
      title="Vendors Needing Review"
      value={report.lowPerformingVendors.length}
      alert={report.lowPerformingVendors.length > 5}
    />
  </Dashboard>
);
```

## Best Practices

1. **Monitor Weekly:** Generate and review accuracy reports weekly
2. **Act on Trends:** Address declining trends proactively
3. **Quality Guidelines:** Share image quality guidelines with users
4. **Vendor Templates:** Create custom templates for low-accuracy vendors
5. **Continuous Improvement:** Use feedback loop to improve models
6. **Document Changes:** Track changes to invoice formats

## Next Steps

1. Set up automated weekly reports
2. Configure alerts for low accuracy
3. Create vendor-specific extraction rules
4. Integrate with feedback loop system
5. Build accuracy dashboard for admins

## Related Documentation

- [Full Documentation](./lib/services/ocr/ACCURACY_METRICS_README.md)
- [OCR Infrastructure](./lib/services/ocr/README.md)
- [Feedback Loop](./lib/services/ocr/FEEDBACK_LOOP_README.md)
- [Invoice Data Extraction](./lib/services/ocr/INVOICE_EXTRACTION_QUICK_START.md)

## Support

For issues or questions:
- Check the [troubleshooting section](#troubleshooting)
- Review the [full documentation](./lib/services/ocr/ACCURACY_METRICS_README.md)
- Contact the development team
