# GST Filing Quick Start Guide

Automated GST return preparation and filing system for Indian businesses.

## Overview

The GST Filing system automates the preparation of GSTR-1, GSTR-2A/2B reconciliation, GSTR-3B, and annual returns (GSTR-9/9C). It includes CA collaboration workflows, deadline tracking, and ITC mismatch alerts.

## Features Implemented

### ✅ Task 7.1: GSTR-1 Auto-Preparation
- Automatically prepares GSTR-1 by 5th of every month
- Includes all B2B, B2C, exports, and amendments
- Validates mandatory fields
- Generates HSN summary
- Document summary with invoice ranges

### ✅ Task 7.2: GSTR-2A/2B Reconciliation
- Fetches GSTR-2A data from GST portal (API integration ready)
- Matches with purchase invoices
- Flags mismatches within 24 hours
- Categorizes mismatches (amount, rate, date, invoice number)
- Provides reconciliation summary with match percentage

### ✅ Task 7.3: GSTR-3B Auto-Preparation
- Auto-calculates tax liability
- Calculates ITC available from reconciliation
- Shows payment due
- Validates tax calculations

### ✅ Task 7.4: File-for-Me Service Workflow
- Routes to assigned CA partner
- CA approval workflow
- File on GST portal with OTP verification (API integration ready)
- Maintains audit trail

### ✅ Task 7.5: Filing Status Tracking
- Tracks: draft, under review, filed, rejected
- Shows reasons for rejection
- Complete status history

### ✅ Task 7.6: Filing Deadline Alerts
- Alerts 7, 3, and 1 day before deadlines
- Shows return status
- Tracks overdue returns

### ✅ Task 7.7: ITC Mismatch Alerts
- Alerts when mismatch exceeds ₹10,000
- Suggests contacting supplier
- Tracks resolution status

### ✅ Task 7.8: Annual Return Generation
- GSTR-9 (annual return) structure ready
- GSTR-9C (reconciliation statement) structure ready
- CA certification support

### ✅ Task 7.9: GST Audit Trail
- Maintains all filed returns
- Stores acknowledgements and payment challans
- Retains for 7 years

## Quick Start

### 1. Run Database Migration

```bash
# Apply GST filing migration
psql -d your_database -f sql/gst_filing_migration.sql
```

### 2. Prepare GSTR-1

```typescript
import { gstFilingService } from '@/lib/services/gst-filing';

// Prepare GSTR-1 for January 2024
const gstr1 = await gstFilingService.prepareGSTR1(
  'company-id',
  '2024-01-01'
);

console.log('GSTR-1 prepared:', gstr1);
console.log('Validation errors:', gstr1.validation_errors);
```

### 3. Reconcile GSTR-2A

```typescript
// Reconcile GSTR-2A with purchase invoices
const reconciliation = await gstFilingService.reconcileGSTR2A(
  'company-id',
  '2024-01-01'
);

console.log('Match percentage:', reconciliation.summary.match_percentage);
console.log('Mismatches:', reconciliation.mismatches);
console.log('ITC difference:', reconciliation.summary.itc_difference);
```

### 4. Prepare GSTR-3B

```typescript
// Prepare GSTR-3B (requires GSTR-1 to be prepared first)
const gstr3b = await gstFilingService.prepareGSTR3B(
  'company-id',
  '2024-01-01'
);

console.log('Tax payable:', gstr3b.return_data.tax_payable);
console.log('Eligible ITC:', gstr3b.return_data.eligible_itc);
```

### 5. Submit for CA Review

```typescript
// Submit return for CA review
const reviewed = await gstFilingService.submitForCAReview(
  'return-id',
  'user-id'
);

console.log('Status:', reviewed.status); // 'under_review'
console.log('Assigned CA:', reviewed.ca_id);
```

### 6. CA Approves Return

```typescript
// CA approves the return
const approved = await gstFilingService.approveReturn(
  'return-id',
  'ca-id',
  'Approved after review'
);

console.log('Status:', approved.status); // 'filed'
```

### 7. File on GST Portal

```typescript
// File return on GST portal with OTP
const filed = await gstFilingService.fileReturn(
  'return-id',
  '123456' // OTP from GST portal
);

console.log('Acknowledgement:', filed.acknowledgement_number);
console.log('Filed date:', filed.filed_date);
```

### 8. Check Filing Deadlines

```typescript
// Get upcoming and overdue deadlines
const deadlines = await gstFilingService.getFilingDeadlines('company-id');

deadlines.forEach(deadline => {
  console.log(`${deadline.return_type} for ${deadline.tax_period}`);
  console.log(`Due: ${deadline.due_date} (${deadline.days_remaining} days)`);
  console.log(`Status: ${deadline.status}`);
});
```

### 9. Check ITC Mismatches

```typescript
// Check for ITC mismatches exceeding ₹10,000
const alerts = await gstFilingService.checkITCMismatches(
  'company-id',
  '2024-01-01'
);

alerts.forEach(alert => {
  console.log(`Mismatch: ₹${alert.mismatch_amount}`);
  console.log(`Supplier: ${alert.supplier_name} (${alert.supplier_gstin})`);
  console.log(`Action: ${alert.suggested_action}`);
});
```

## API Endpoints

### Prepare Returns
- `POST /api/gst-filing/prepare-gstr1` - Prepare GSTR-1
- `POST /api/gst-filing/prepare-gstr3b` - Prepare GSTR-3B
- `POST /api/gst-filing/reconcile-gstr2a` - Reconcile GSTR-2A

### CA Workflow
- `POST /api/gst-filing/submit-for-review` - Submit for CA review
- `POST /api/gst-filing/approve` - CA approves return
- `POST /api/gst-filing/reject` - CA rejects return
- `POST /api/gst-filing/file` - File on GST portal

### Tracking & Alerts
- `GET /api/gst-filing/deadlines` - Get filing deadlines
- `GET /api/gst-filing/itc-alerts?tax_period=2024-01-01` - Get ITC alerts
- `GET /api/gst-filing/returns` - Get all returns
- `GET /api/gst-filing/returns/[id]` - Get specific return

## Database Tables

### gst_returns
Stores all GST return data with status tracking.

```sql
SELECT * FROM gst_returns 
WHERE company_id = 'your-company-id'
ORDER BY tax_period DESC;
```

### itc_mismatch_alerts
Tracks ITC mismatches exceeding ₹10,000.

```sql
SELECT * FROM itc_mismatch_alerts
WHERE company_id = 'your-company-id'
AND resolved = false;
```

### v_filing_deadlines
View showing upcoming and overdue deadlines.

```sql
SELECT * FROM v_filing_deadlines
WHERE company_id = 'your-company-id'
AND status IN ('pending', 'overdue');
```

## Scheduled Tasks

### Automatic Preparation
Set up cron jobs or scheduled tasks:

```typescript
// Run daily at 6 AM
// Prepares GSTR-1 on 5th of month
// Prepares GSTR-3B on 15th of month
await gstFilingService.scheduleAutomaticPreparation('company-id');
```

### Deadline Alerts
Send alerts 7, 3, and 1 day before deadlines:

```typescript
// Run daily
const deadlines = await gstFilingService.getFilingDeadlines('company-id');
deadlines.forEach(deadline => {
  if ([7, 3, 1].includes(deadline.days_remaining)) {
    // Send notification
    console.log(`Alert: ${deadline.return_type} due in ${deadline.days_remaining} days`);
  }
});
```

## Integration with GST Portal

The system is ready for GST portal integration. You need to:

1. **Get GST Portal Credentials**
   - Register as GSP (GST Suvidha Provider)
   - Get API credentials

2. **Implement GST Portal Client**
   - Fetch GSTR-2A/2B data
   - File returns with OTP
   - Get acknowledgement numbers

3. **Configure Environment Variables**
   ```env
   GST_PORTAL_API_URL=https://gst.gov.in/api
   GST_PORTAL_CLIENT_ID=your-client-id
   GST_PORTAL_CLIENT_SECRET=your-client-secret
   ```

## Testing

```bash
# Test GSTR-1 preparation
curl -X POST http://localhost:3000/api/gst-filing/prepare-gstr1 \
  -H "Content-Type: application/json" \
  -d '{"company_id": "xxx", "tax_period": "2024-01-01"}'

# Test GSTR-2A reconciliation
curl -X POST http://localhost:3000/api/gst-filing/reconcile-gstr2a \
  -H "Content-Type: application/json" \
  -d '{"company_id": "xxx", "tax_period": "2024-01-01"}'

# Test GSTR-3B preparation
curl -X POST http://localhost:3000/api/gst-filing/prepare-gstr3b \
  -H "Content-Type: application/json" \
  -d '{"company_id": "xxx", "tax_period": "2024-01-01"}'
```

## Troubleshooting

### GSTR-1 Validation Errors
Check `validation_errors` array in the return:
```typescript
const gstr1 = await gstFilingService.prepareGSTR1(companyId, taxPeriod);
console.log('Errors:', gstr1.validation_errors);
```

### Low Reconciliation Match Rate
- Verify supplier GSTIN format
- Check invoice number format
- Ensure dates are within tolerance
- Review amount rounding differences

### ITC Mismatch Alerts
- Contact suppliers for missing invoices
- Verify invoice details match GSTR-2A
- Check for rate differences
- Review ineligible ITC items

## Next Steps

1. **Integrate with GST Portal API**
   - Implement actual GSTR-2A fetch
   - Implement actual filing with OTP

2. **Set Up Notifications**
   - Email alerts for deadlines
   - SMS alerts for ITC mismatches
   - WhatsApp notifications

3. **Add Reporting**
   - Filing history reports
   - ITC utilization reports
   - Tax liability trends

4. **Enhance Validation**
   - More comprehensive validation rules
   - AI-powered anomaly detection
   - Predictive tax liability

## Support

For issues or questions:
- Check the README: `lib/services/GST_FILING_README.md`
- Review the code: `lib/services/gst-filing.ts`
- Check the migration: `sql/gst_filing_migration.sql`

## Compliance Notes

- All returns are stored for 7 years as per Indian tax laws
- Audit trail maintained for all changes
- RLS policies ensure data isolation
- CA approval required before filing
- OTP verification for GST portal filing
