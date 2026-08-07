# Reconciliation Audit Trail - Quick Start Guide

Complete audit trail for all reconciliation operations with confidence tracking and CA review workflow.

## Installation

### 1. Run Database Migration

```bash
# Apply the audit trail migration
psql -d your_database -f sql/reconciliation_audit_trail_migration.sql
```

This creates:
- `reconciliation_audit_log` table
- `ca_review_queue` table
- `reconciliation_audit_stats` table
- Database functions and triggers
- RLS policies

### 2. Verify Installation

```sql
-- Check tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_name IN ('reconciliation_audit_log', 'ca_review_queue', 'reconciliation_audit_stats');

-- Check functions exist
SELECT routine_name FROM information_schema.routines 
WHERE routine_name IN ('get_transaction_audit_trail', 'get_ca_review_queue_summary');
```

## Basic Usage

### Log Auto-Match

```typescript
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';

// After auto-matching transactions
await reconciliationAuditTrail.logAutoMatch({
  reconciliationType: 'bank',
  sourceTransactionId: 'bank_txn_123',
  sourceTransactionType: 'bank_transaction',
  targetTransactionId: 'book_entry_456',
  targetTransactionType: 'book_entry',
  confidence: 0.92,
  matchFactors: [
    { factor: 'amount', score: 0.95, weight: 0.35, details: 'Exact match' },
    { factor: 'date', score: 0.90, weight: 0.20, details: '1 day difference' },
  ],
  matchAlgorithm: 'fuzzy_matcher_v1',
  companyId: 'company_uuid',
  performedBy: 'user_uuid',
});
```

### Request CA Review

```typescript
// For uncertain matches (confidence 60-85%)
const { auditEntry, reviewItem } = await reconciliationAuditTrail.requestCAReview({
  reconciliationType: 'gst',
  sourceTransactionId: 'gstr_entry_123',
  sourceTransactionType: 'gstr_entry',
  targetTransactionId: 'purchase_invoice_456',
  targetTransactionType: 'purchase_invoice',
  confidence: 0.75,
  matchFactors: [...],
  companyId: 'company_uuid',
  performedBy: 'user_uuid',
  reason: 'Amount difference of ₹150 detected',
  priority: 'medium',
});
```

### Query Audit Log

```typescript
// Get all auto-matches for last month
const entries = await reconciliationAuditTrail.queryAuditLog({
  companyId: 'company_uuid',
  action: 'auto_match',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
  minConfidence: 0.85,
  limit: 100,
});
```

### Get Audit Summary

```typescript
const summary = await reconciliationAuditTrail.getAuditSummary(
  'company_uuid',
  '2024-01-01',
  '2024-01-31'
);

console.log(`Auto-match rate: ${(summary.autoMatchRate * 100).toFixed(1)}%`);
console.log(`Average confidence: ${(summary.averageConfidence * 100).toFixed(1)}%`);
```

## API Endpoints

### Query Audit Trail
```bash
GET /api/reconciliation/audit-trail?companyId=xxx&action=auto_match&startDate=2024-01-01
```

### Get Summary
```bash
GET /api/reconciliation/audit-trail/summary?companyId=xxx&startDate=2024-01-01&endDate=2024-01-31
```

### Get Transaction History
```bash
GET /api/reconciliation/audit-trail/transaction/txn_123?companyId=xxx&transactionType=bank_transaction
```

### CA Review Queue
```bash
GET /api/reconciliation/ca-review?companyId=xxx&status=pending&priority=high
```

### Export Audit Trail
```bash
GET /api/reconciliation/audit-trail/export?companyId=xxx&startDate=2024-01-01&endDate=2024-01-31&format=csv
```

## Integration with Reconciliation Services

### Auto-Matcher Integration

```typescript
// In your auto-matcher code
import { logAutoMatch } from '@/lib/services/reconciliation/reconciliation-audit-trail';

// After successful match
if (matchResult.confidence >= 0.85) {
  await logAutoMatch({
    reconciliationType: 'bank',
    sourceTransactionId: bankTxn.id,
    sourceTransactionType: 'bank_transaction',
    targetTransactionId: matchResult.bookEntry.id,
    targetTransactionType: 'book_entry',
    confidence: matchResult.confidence,
    matchFactors: matchResult.matchFactors,
    matchAlgorithm: 'fuzzy_matcher_v1',
    companyId: this.companyId,
    performedBy: this.userId,
  });
}
```

### GST Reconciliation Integration

```typescript
// In your GST reconciliation code
import { logAutoMatch, requestCAReview } from '@/lib/services/reconciliation/reconciliation-audit-trail';

if (confidence >= 0.85) {
  // Auto-match
  await logAutoMatch({
    reconciliationType: 'gst',
    sourceTransactionId: gstrEntry.id,
    sourceTransactionType: 'gstr_entry',
    targetTransactionId: invoice.id,
    targetTransactionType: 'purchase_invoice',
    confidence,
    matchFactors,
    matchAlgorithm: 'gst_fuzzy_matcher_v1',
    companyId,
    performedBy: userId,
    taxPeriod: gstrEntry.returnPeriod,
  });
} else if (confidence >= 0.60) {
  // Request CA review
  await requestCAReview({
    reconciliationType: 'gst',
    sourceTransactionId: gstrEntry.id,
    sourceTransactionType: 'gstr_entry',
    targetTransactionId: invoice.id,
    targetTransactionType: 'purchase_invoice',
    confidence,
    matchFactors,
    companyId,
    performedBy: userId,
    reason: 'Amount difference detected',
    priority: 'medium',
  });
}
```

## CA Review Workflow

### 1. Get Pending Reviews

```typescript
const queue = await reconciliationAuditTrail.getCAReviewQueue({
  companyId: 'company_uuid',
  status: 'pending',
  priority: 'high',
  limit: 50,
});
```

### 2. Review and Approve/Reject

```typescript
await reconciliationAuditTrail.recordCAReview({
  auditLogId: reviewItem.auditLogId,
  reviewItemId: reviewItem.id,
  decision: 'approved', // or 'rejected' or 'needs_correction'
  reviewedBy: 'ca_user_uuid',
  reviewNotes: 'Amount difference is due to bank charges. Approved.',
});
```

## Monitoring

### Key Metrics to Track

```typescript
const summary = await reconciliationAuditTrail.getAuditSummary(companyId);

// Monitor these:
console.log('Auto-match rate:', summary.autoMatchRate); // Target: 0.85-0.90
console.log('Average confidence:', summary.averageConfidence);
console.log('Pending reviews:', summary.reviewPending);
console.log('Corrections made:', summary.correctionsMade);
```

### Database Queries

```sql
-- Get CA review queue summary
SELECT * FROM get_ca_review_queue_summary('company_uuid');

-- Get transaction audit trail
SELECT * FROM get_transaction_audit_trail('txn_123', 'company_uuid');

-- Check auto-match rate for last month
SELECT 
  COUNT(*) FILTER (WHERE action = 'auto_match') * 100.0 / COUNT(*) as auto_match_rate,
  AVG(confidence) as avg_confidence
FROM reconciliation_audit_log
WHERE company_id = 'company_uuid'
  AND performed_at >= DATE_TRUNC('month', CURRENT_DATE - INTERVAL '1 month')
  AND performed_at < DATE_TRUNC('month', CURRENT_DATE);
```

## Export for Compliance

```typescript
// Export audit trail for tax audit
const csvData = await reconciliationAuditTrail.exportAuditLog({
  companyId: 'company_uuid',
  startDate: '2023-04-01',
  endDate: '2024-03-31',
  format: 'csv',
});

// Save to file
const fs = require('fs');
fs.writeFileSync('audit-trail-FY2023-24.csv', csvData);
```

## Troubleshooting

### Issue: Audit logs not appearing

**Check:**
1. Verify migration ran successfully
2. Check RLS policies allow access
3. Verify companyId matches user's company
4. Check performedBy user exists

```sql
-- Check if logs exist
SELECT COUNT(*) FROM reconciliation_audit_log WHERE company_id = 'your_company_uuid';

-- Check RLS policies
SELECT * FROM pg_policies WHERE tablename = 'reconciliation_audit_log';
```

### Issue: CA review queue empty

**Check:**
1. Verify matches with confidence 60-85% exist
2. Check if requestCAReview was called
3. Verify ca_review_queue table has data

```sql
-- Check review queue
SELECT * FROM ca_review_queue WHERE status = 'pending';

-- Check audit log for review requests
SELECT * FROM reconciliation_audit_log WHERE action = 'review_requested';
```

### Issue: Export fails

**Check:**
1. Verify date range is valid
2. Check if data exists for the period
3. Verify format is 'json' or 'csv'

## Best Practices

1. **Always log auto-matches** with confidence scores
2. **Request CA review** for confidence 60-85%
3. **Log manual corrections** with detailed reasons
4. **Monitor auto-match rate** (target: 85-90%)
5. **Review CA queue regularly** to prevent backlog
6. **Export periodically** for compliance
7. **Track corrections** to identify systematic issues

## Support

For detailed documentation, see:
- `lib/services/reconciliation/AUDIT_TRAIL_README.md`
- `TASK_22.10_AUDIT_TRAIL_COMPLETION.md`

For issues or questions, check the audit trail service code:
- `lib/services/reconciliation/reconciliation-audit-trail.ts`

