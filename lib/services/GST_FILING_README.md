# GST Filing Service

Automated GST return preparation and filing service for Indian businesses.

## Features

### 1. GSTR-1 Auto-Preparation (Requirement 5.1)
- Automatically prepares GSTR-1 by 5th of every month
- Includes all B2B, B2C, exports, and amendments
- Validates all mandatory fields
- Generates HSN summary
- Document summary with invoice ranges

### 2. GSTR-2A/2B Reconciliation (Requirement 5.2)
- Fetches GSTR-2A data from GST portal
- Matches with purchase invoices
- Flags mismatches within 24 hours
- Categorizes mismatches (amount, rate, date, invoice number)
- Provides reconciliation summary with match percentage

### 3. GSTR-3B Auto-Preparation (Requirement 5.3)
- Auto-calculates tax liability
- Calculates ITC available from reconciliation
- Shows payment due
- Validates tax calculations

### 4. File-for-Me Service (Requirements 5.4, 5.5)
- Routes to assigned CA partner within 2 hours
- CA approval workflow
- File on GST portal with OTP verification
- Maintains audit trail

### 5. Filing Status Tracking (Requirement 5.6)
- Tracks: draft, under review, filed, rejected
- Shows reasons for rejection
- Complete status history

### 6. Filing Deadline Alerts (Requirement 5.7)
- Alerts 7, 3, and 1 day before deadlines
- Shows return status
- Tracks overdue returns

### 7. ITC Mismatch Alerts (Requirement 5.8)
- Alerts when mismatch exceeds ₹10,000
- Suggests contacting supplier
- Tracks resolution status

### 8. Annual Return Generation (Requirement 5.9)
- GSTR-9 (annual return)
- GSTR-9C (reconciliation statement)
- CA certification support

### 9. GST Audit Trail (Requirement 5.10)
- Maintains all filed returns
- Stores acknowledgements and payment challans
- Retains for 7 years

## Usage

```typescript
import { gstFilingService } from '@/lib/services/gst-filing';

// Prepare GSTR-1
const gstr1 = await gstFilingService.prepareGSTR1(companyId, '2024-01-01');

// Reconcile GSTR-2A
const reconciliation = await gstFilingService.reconcileGSTR2A(companyId, '2024-01-01');

// Prepare GSTR-3B
const gstr3b = await gstFilingService.prepareGSTR3B(companyId, '2024-01-01');

// Submit for CA review
const reviewed = await gstFilingService.submitForCAReview(returnId, userId);

// CA approves return
const approved = await gstFilingService.approveReturn(returnId, caId, 'Approved');

// File return on GST portal
const filed = await gstFilingService.fileReturn(returnId, otp);

// Get filing deadlines
const deadlines = await gstFilingService.getFilingDeadlines(companyId);

// Check ITC mismatches
const alerts = await gstFilingService.checkITCMismatches(companyId, '2024-01-01');
```

## Database Schema

### gst_returns
- Stores all GST return data
- Supports GSTR-1, GSTR-2A, GSTR-2B, GSTR-3B, GSTR-9, GSTR-9C
- Tracks status: draft, under_review, filed, rejected
- Stores validation errors
- Links to CA for review

### itc_mismatch_alerts
- Tracks ITC mismatches exceeding ₹10,000
- Suggests corrective actions
- Tracks resolution status

### v_filing_deadlines (View)
- Shows upcoming and overdue deadlines
- Calculates days remaining
- Shows filing status

## API Routes

- `POST /api/gst-filing/prepare-gstr1` - Prepare GSTR-1
- `POST /api/gst-filing/prepare-gstr3b` - Prepare GSTR-3B
- `POST /api/gst-filing/reconcile-gstr2a` - Reconcile GSTR-2A
- `POST /api/gst-filing/submit-for-review` - Submit for CA review
- `POST /api/gst-filing/approve` - CA approves return
- `POST /api/gst-filing/reject` - CA rejects return
- `POST /api/gst-filing/file` - File on GST portal
- `GET /api/gst-filing/deadlines` - Get filing deadlines
- `GET /api/gst-filing/itc-alerts` - Get ITC mismatch alerts
- `GET /api/gst-filing/returns` - Get all returns
- `GET /api/gst-filing/returns/[id]` - Get specific return

## Scheduled Tasks

### Automatic Preparation
- GSTR-1: Prepared on 5th of every month for previous month
- GSTR-3B: Prepared on 15th of every month for previous month

### Deadline Alerts
- Sent 7, 3, and 1 day before deadlines
- Email, SMS, and in-app notifications

### ITC Reconciliation
- Runs daily to check for new GSTR-2A data
- Flags mismatches exceeding ₹10,000

## Integration Points

### GST Portal API
- Fetch GSTR-2A/2B data
- File returns with OTP verification
- Get acknowledgement numbers

### CA Partner Portal
- Route returns for review
- CA approval workflow
- Comments and corrections

### Notification Service
- Deadline alerts
- ITC mismatch alerts
- Filing status updates

## Validation Rules

### GSTR-1
- Valid GSTIN format (15 characters)
- Invoice number required
- At least one item per invoice
- HSN code minimum 4 digits
- Valid place of supply

### GSTR-3B
- Output tax >= ITC claimed
- Valid tax calculations
- All mandatory fields filled

## Error Handling

- Validation errors stored with severity (error/warning)
- External API errors handled gracefully
- Retry logic for GST portal calls
- Fallback to manual entry if API fails

## Security

- RLS policies for multi-tenant data isolation
- CA can only access assigned returns
- Audit trail for all changes
- Secure storage of GST portal credentials

## Performance

- Indexed on company_id, return_type, tax_period
- Efficient reconciliation with Map-based matching
- Batch processing for large datasets
- Async preparation for heavy operations

## Testing

```bash
# Run tests
npm test lib/services/__tests__/gst-filing.test.ts

# Test GSTR-1 preparation
# Test GSTR-2A reconciliation
# Test GSTR-3B calculation
# Test CA workflow
# Test deadline alerts
```

## Deployment

1. Run migration: `sql/gst_filing_migration.sql`
2. Configure GST portal credentials
3. Set up scheduled tasks for automatic preparation
4. Configure notification channels
5. Test with sandbox GST portal

## Monitoring

- Track preparation success rate
- Monitor reconciliation match percentage
- Alert on filing failures
- Track CA review turnaround time
- Monitor ITC mismatch trends

## Future Enhancements

- AI-powered anomaly detection
- Predictive tax liability
- Automated correction suggestions
- Integration with more GST portals
- Mobile app for CA review
- WhatsApp notifications
