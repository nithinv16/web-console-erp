# Quality Control Module - Quick Start Guide

## Overview

The Quality Control module provides comprehensive quality management capabilities including inspection checklists, defect recording, quarantine functionality, and quality metrics tracking.

**Requirements Fulfilled:** 9.7

## Features

### 1. Quality Check Templates
- Create reusable inspection checklists
- Define check points with specifications
- Support for different measurement types (pass/fail, numeric, visual, measurement)
- Critical and required check points
- Tolerance ranges for numeric measurements

### 2. Quality Checks
- Perform quality inspections using templates
- Support for different check types:
  - Incoming inspection
  - In-process inspection
  - Final inspection
  - Random inspection
- Record inspection results
- Automatic pass/fail determination
- Complete checks with overall result (passed/failed/conditional)

### 3. Defect Recording
- Record defects found during inspections
- Categorize defects (critical, major, minor)
- Track defect types (dimensional, visual, functional, material, packaging)
- Root cause analysis
- Corrective and preventive actions
- Cost impact tracking

### 4. Quarantine Management
- Automatically quarantine failed items
- Track quarantined inventory
- Disposition options (release, scrap, rework, return to supplier)
- Location tracking in warehouse
- Release or scrap quarantined items

### 5. Quality Metrics
- Automatic calculation of quality metrics
- Pass rate tracking
- Defect count by category
- Quarantine statistics
- Cost of quality
- Metrics by product and date

## Database Schema

### Tables Created
- `quality_check_templates` - Inspection checklist templates
- `quality_check_items` - Individual check points in templates
- `quality_checks` - Quality inspection records
- `quality_check_results` - Results of individual check points
- `defects` - Defect records
- `quarantine_records` - Quarantined inventory
- `quality_metrics` - Aggregated quality metrics

### Key Features
- Row Level Security (RLS) enabled on all tables
- Automatic number generation for checks, defects, and quarantine records
- Triggers for automatic metrics calculation
- Indexes for performance optimization

## Installation

### 1. Run Database Migration

```bash
# Apply the quality control migration
psql -h your-supabase-host -U postgres -d postgres -f sql/quality_control_migration.sql
```

Or use Supabase Dashboard:
1. Go to SQL Editor
2. Copy contents of `sql/quality_control_migration.sql`
3. Execute the script

### 2. Verify Installation

Check that all tables are created:
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name LIKE 'quality%'
ORDER BY table_name;
```

Expected tables:
- quality_check_templates
- quality_check_items
- quality_checks
- quality_check_results
- defects
- quarantine_records
- quality_metrics

## Usage

### Creating a Quality Check Template

1. Navigate to Manufacturing > Quality Control
2. Click on "Templates" tab (future enhancement)
3. Click "New Template"
4. Fill in template details:
   - Template name
   - Check type (incoming, in_process, final, random)
   - Applicable to (product, material, process)
5. Add check items:
   - Check point name
   - Measurement type
   - Specification
   - Tolerance range (for numeric measurements)
   - Mark as critical if needed
6. Save template

### Performing a Quality Check

1. Navigate to Manufacturing > Quality Control
2. Click "New Quality Check"
3. Select check type and template (optional)
4. Enter basic information:
   - Batch/serial number
   - Quantity inspected
   - Inspector name
   - Inspection date
5. Complete the inspection checklist:
   - For pass/fail checks: Select passed or failed
   - For numeric checks: Enter measured value (auto-calculates pass/fail)
   - For visual checks: Enter observations
   - Add notes for each check point
6. Review summary (total, passed, failed)
7. Save or complete the check:
   - Save: Keep as draft for later completion
   - Complete as Passed: Mark all items passed
   - Complete as Failed: Mark as failed and auto-create quarantine record

### Recording a Defect

1. During quality check, identify defect
2. System automatically creates defect record for failed checks
3. Or manually create defect:
   - Navigate to Defects tab
   - Click "New Defect"
   - Enter defect details:
     - Defect type and category
     - Description
     - Quantity affected
     - Root cause
     - Corrective action
     - Preventive action
     - Cost impact
4. Track defect status (open, investigating, resolved, closed)

### Managing Quarantine

1. Failed quality checks automatically create quarantine records
2. View quarantined items in Quarantine tab
3. For each quarantine record:
   - View details (product, quantity, reason)
   - Set physical location in warehouse
   - Choose disposition:
     - Release: Return to available inventory
     - Scrap: Write off as scrap
     - Rework: Send for rework
     - Return to Supplier: Return to vendor
4. Process disposition:
   - Enter quantity to release/scrap
   - Add disposition notes
   - Confirm action

### Viewing Quality Metrics

1. Navigate to Metrics tab
2. View aggregated quality metrics:
   - Pass rate trends
   - Defect counts by category
   - Quarantine statistics
   - Cost of quality
3. Filter by:
   - Date range
   - Product
   - Check type
4. Export metrics for reporting

## API Usage

### Quality Service

```typescript
import { qualityService } from '@/lib/services/quality';

// Get quality checks
const { data: checks } = await qualityService.getQualityChecks(
  companyId,
  {
    status: 'completed',
    date_from: '2024-01-01',
    date_to: '2024-12-31'
  }
);

// Create quality check
const { data: check } = await qualityService.createQualityCheck({
  company_id: companyId,
  check_number: '',
  check_type: 'final',
  quantity_inspected: 100,
  quantity_passed: 95,
  quantity_failed: 5,
  inspector_id: userId,
  inspector_name: 'John Doe',
  inspection_date: new Date().toISOString(),
  status: 'pending'
});

// Complete quality check
await qualityService.completeQualityCheck(
  checkId,
  'passed' // or 'failed' or 'conditional'
);

// Create defect
const { data: defect } = await qualityService.createDefect({
  company_id: companyId,
  defect_number: '',
  quality_check_id: checkId,
  product_id: productId,
  defect_type: 'dimensional',
  defect_category: 'major',
  defect_description: 'Dimension out of tolerance',
  quantity_affected: 5,
  detected_by: userId,
  detected_at: new Date().toISOString(),
  status: 'open',
  cost_impact: 500
});

// Create quarantine record
const { data: quarantine } = await qualityService.createQuarantineRecord({
  company_id: companyId,
  quarantine_number: '',
  product_id: productId,
  warehouse_id: warehouseId,
  quantity_quarantined: 5,
  quantity_released: 0,
  quantity_scrapped: 0,
  reason: 'Failed quality inspection',
  quality_check_id: checkId,
  quarantined_at: new Date().toISOString(),
  status: 'quarantined'
});

// Release quarantine
await qualityService.releaseQuarantine(
  quarantineId,
  5, // quantity to release
  userId,
  'Passed re-inspection'
);

// Get quality metrics
const { data: metrics } = await qualityService.getQualityMetrics(
  companyId,
  {
    date_from: '2024-01-01',
    date_to: '2024-12-31'
  }
);
```

## Integration Points

### With Production Orders
- Link quality checks to production orders
- Perform in-process and final inspections
- Quarantine defective finished goods

### With Purchase Orders
- Perform incoming inspections on received goods
- Quarantine defective materials
- Track supplier quality performance

### With Inventory
- Quarantine defective inventory
- Update inventory status
- Track quarantined quantities

## Best Practices

1. **Create Templates**
   - Define standard inspection checklists
   - Include critical check points
   - Set appropriate tolerance ranges

2. **Perform Regular Inspections**
   - Incoming inspection for all received materials
   - In-process inspection at key stages
   - Final inspection before shipment
   - Random inspections for quality assurance

3. **Document Defects**
   - Record all defects found
   - Perform root cause analysis
   - Implement corrective actions
   - Track preventive actions

4. **Manage Quarantine**
   - Immediately quarantine failed items
   - Clearly mark physical location
   - Process disposition promptly
   - Track quarantine costs

5. **Monitor Metrics**
   - Review quality metrics regularly
   - Track trends over time
   - Identify problem areas
   - Implement continuous improvement

## Troubleshooting

### Quality Check Not Saving
- Verify all required fields are filled
- Check that template items are loaded
- Ensure user has proper permissions

### Quarantine Not Created
- Verify quality check is completed as "failed"
- Check that quantity_failed > 0
- Ensure product_id is set

### Metrics Not Updating
- Check that triggers are enabled
- Verify quality checks are completed
- Run manual metrics calculation if needed

## Future Enhancements

1. **Statistical Process Control (SPC)**
   - Control charts
   - Capability analysis
   - Trend analysis

2. **Quality Certificates**
   - Generate certificates of analysis
   - Certificate templates
   - Digital signatures

3. **Supplier Quality**
   - Supplier quality ratings
   - Approved supplier lists
   - Supplier corrective action requests

4. **Quality Costs**
   - Prevention costs
   - Appraisal costs
   - Internal failure costs
   - External failure costs

5. **Mobile Quality Checks**
   - Mobile app for inspections
   - Offline capability
   - Photo attachments
   - Barcode scanning

## Support

For issues or questions:
1. Check this documentation
2. Review the code comments in `lib/services/quality.ts`
3. Check the database migration file for schema details
4. Contact the development team

## Related Documentation

- [Manufacturing Module](BOM_QUICK_START.md)
- [Production Orders](TASK_37_COMPLETION_SUMMARY.md)
- [Work Orders](TASK_38_COMPLETION_SUMMARY.md)
- [Production Completion](TASK_39_COMPLETION_SUMMARY.md)
