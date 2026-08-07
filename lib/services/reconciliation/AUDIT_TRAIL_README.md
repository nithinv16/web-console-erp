# Reconciliation Audit Trail

Complete audit trail system for all reconciliation operations including auto-matches, manual matches, confidence scores, and CA reviews.

**Task:** 22.10 - Maintain audit trail  
**Requirements:** 23.10

## Features

✅ **Comprehensive Logging**
- Log all auto-match operations with confidence scores
- Record manual match corrections and overrides
- Track unmatch operations with reasons
- Log all corrections and state changes

✅ **CA Review Workflow**
- Request CA review for uncertain matches
- Track review status (pending, approved, rejected)
- Record CA decisions and notes
- Priority-based review queue

✅ **Audit Queries**
- Query by reconciliation type, action, date range
- Filter by confidence scores
- Search by user, review status
- Get transaction-specific audit trail

✅ **Compliance & Reporting**
- Export audit trail in JSON or CSV format
- Generate summary statistics
- Track auto-match rates and confidence
- Maintain complete history for 7+ years

## Architecture

### Database Tables

1. **reconciliation_audit_log** - Main audit log
   - All reconciliation operations
   - Match details and confidence scores
   - User actions and timestamps
   - Review status tracking

2. **ca_review_queue** - CA review queue
   - Pending review items
   - Priority and assignment
   - Transaction details for quick access

3. **reconciliation_audit_stats** - Performance statistics
   - Aggregated metrics by period
   - Auto-match rates
   - Review statistics

### Service Layer

**ReconciliationAuditTrailService** (`reconciliation-audit-trail.ts`)
- `logAutoMatch()` - Log auto-match with confidence
- `logManualMatch()` - Log manual match
- `logUnmatch()` - Log unmatch operation
- `logCorrection()` - Log correction applied
- `requestCAReview()` - Request CA review
- `recordCAReview()` - Record CA decision
- `queryAuditLog()` - Query audit entries
- `getAuditSummary()` - Get summary statistics
- `getCAReviewQueue()` - Get review queue
- `getTransactionAuditTrail()` - Get transaction history
- `exportAuditLog()` - Export for compliance

## API Endpoints

### Query Audit Log
```
GET /api/reconciliation/audit-trail
Query Parameters:
  - companyId (required)
  - reconciliationType (bank|gst|payment|inventory)
  - action (auto_match|manual_match|unmatch|review_requested|etc.)
  - startDate, endDate
  - performedBy (user ID)
  - reviewStatus (pending|approved|rejected)
  - minConfidence, maxConfidence
  - limit, offset
```

### Log Audit Entry
```
POST /api/reconciliation/audit-trail
Body:
  {
    "action": "manual_match|unmatch|correction",
    "reconciliationType": "bank|gst|payment|inventory",
    "sourceTransactionId": "...",
    "targetTransactionId": "...",
    "companyId": "...",
    "performedBy": "...",
    "reason": "...",
    "notes": "..."
  }
```

### Get Audit Summary
```
GET /api/reconciliation/audit-trail/summary
Query Parameters:
  - companyId (required)
  - startDate, endDate (optional)

Response:
  {
    "totalEntries": 1250,
    "byAction": {
      "auto_match": 1050,
      "manual_match": 150,
      "unmatch": 30,
      "correction_applied": 20
    },
    "autoMatchRate": 0.84,
    "averageConfidence": 0.89,
    "reviewPending": 15,
    "reviewApproved": 45,
    "reviewRejected": 5
  }
```

### Get Transaction Audit Trail
```
GET /api/reconciliation/audit-trail/transaction/[transactionId]
Query Parameters:
  - companyId (required)
  - transactionType (required)

Response: Array of audit entries for the transaction
```

### CA Review Queue
```
GET /api/reconciliation/ca-review
Query Parameters:
  - companyId (required)
  - status (pending|approved|rejected)
  - assignedTo (user ID)
  - priority (high|medium|low)
  - limit

POST /api/reconciliation/ca-review
Body:
  {
    "reconciliationType": "bank|gst",
    "sourceTransactionId": "...",
    "targetTransactionId": "...",
    "confidence": 0.75,
    "matchFactors": [...],
    "companyId": "...",
    "performedBy": "...",
    "reason": "...",
    "priority": "high|medium|low",
    "assignedTo": "..." (optional)
  }
```

### Record CA Review Decision
```
POST /api/reconciliation/ca-review/[reviewId]
Body:
  {
    "auditLogId": "...",
    "decision": "approved|rejected|needs_correction",
    "reviewedBy": "...",
    "reviewNotes": "..."
  }
```

### Export Audit Trail
```
GET /api/reconciliation/audit-trail/export
Query Parameters:
  - companyId (required)
  - startDate (required)
  - endDate (required)
  - format (json|csv, default: json)

Response: File download (JSON or CSV)
```

## Usage Examples

### 1. Log Auto-Match

```typescript
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';

// After auto-matching a bank transaction
const auditEntry = await reconciliationAuditTrail.logAutoMatch({
  reconciliationType: 'bank',
  sourceTransactionId: bankTransaction.id,
  sourceTransactionType: 'bank_transaction',
  targetTransactionId: bookEntry.id,
  targetTransactionType: 'book_entry',
  confidence: 0.92,
  matchFactors: [
    { factor: 'amount', score: 0.95, weight: 0.35, details: 'Exact match' },
    { factor: 'date', score: 0.90, weight: 0.20, details: '1 day difference' },
    { factor: 'reference', score: 0.88, weight: 0.25, details: 'Fuzzy match' },
  ],
  matchAlgorithm: 'fuzzy_matcher_v1',
  companyId: user.companyId,
  performedBy: user.id,
  taxPeriod: '2024-01-01',
});
```

### 2. Request CA Review

```typescript
// For matches with medium confidence
if (confidence >= 0.60 && confidence < 0.85) {
  const { auditEntry, reviewItem } = await reconciliationAuditTrail.requestCAReview({
    reconciliationType: 'gst',
    sourceTransactionId: gstrEntry.id,
    sourceTransactionType: 'gstr_entry',
    targetTransactionId: purchaseInvoice.id,
    targetTransactionType: 'purchase_invoice',
    confidence: 0.75,
    matchFactors: matchFactors,
    companyId: user.companyId,
    performedBy: user.id,
    reason: 'Amount difference of ₹150 detected',
    priority: 'medium',
    assignedTo: caPartnerId,
  });
}
```

### 3. Record CA Review Decision

```typescript
// CA approves the match
await reconciliationAuditTrail.recordCAReview({
  auditLogId: reviewItem.auditLogId,
  reviewItemId: reviewItem.id,
  decision: 'approved',
  reviewedBy: caUser.id,
  reviewNotes: 'Amount difference is due to bank charges. Approved.',
});
```

### 4. Log Manual Match

```typescript
// User manually matches transactions
await reconciliationAuditTrail.logManualMatch({
  reconciliationType: 'bank',
  sourceTransactionId: bankTransaction.id,
  sourceTransactionType: 'bank_transaction',
  targetTransactionId: bookEntry.id,
  targetTransactionType: 'book_entry',
  companyId: user.companyId,
  performedBy: user.id,
  reason: 'Vendor name mismatch but invoice number matches',
  notes: 'Verified with supplier - same transaction',
});
```

### 5. Query Audit Trail

```typescript
// Get all auto-matches for last month
const entries = await reconciliationAuditTrail.queryAuditLog({
  companyId: user.companyId,
  action: 'auto_match',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
  minConfidence: 0.85,
  limit: 100,
});

// Get audit trail for specific transaction
const trail = await reconciliationAuditTrail.getTransactionAuditTrail({
  transactionId: 'txn_123',
  transactionType: 'bank_transaction',
  companyId: user.companyId,
});
```

### 6. Get Audit Summary

```typescript
// Get summary for current month
const summary = await reconciliationAuditTrail.getAuditSummary(
  user.companyId,
  '2024-01-01',
  '2024-01-31'
);

console.log(`Auto-match rate: ${(summary.autoMatchRate * 100).toFixed(1)}%`);
console.log(`Average confidence: ${(summary.averageConfidence * 100).toFixed(1)}%`);
console.log(`Pending reviews: ${summary.reviewPending}`);
```

### 7. Export for Compliance

```typescript
// Export audit trail for tax audit
const csvData = await reconciliationAuditTrail.exportAuditLog({
  companyId: user.companyId,
  startDate: '2023-04-01',
  endDate: '2024-03-31',
  format: 'csv',
});

// Save to file or send to auditor
```

## Integration with Reconciliation Services

### Auto-Matcher Integration

```typescript
// In auto-matcher.ts
import { logAutoMatch } from '@/lib/services/reconciliation/reconciliation-audit-trail';

// After successful auto-match
if (matchResult.confidence >= this.config.autoMatchThreshold) {
  // Log to audit trail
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
// In gst-reconciliation.ts
import { logAutoMatch, requestCAReview } from '@/lib/services/reconciliation/reconciliation-audit-trail';

// After matching GSTR entry with purchase invoice
if (confidence >= 0.85) {
  // Auto-match - log to audit trail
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
  // Medium confidence - request CA review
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
    reason: this.getReviewReason(matchFactors),
    priority: this.calculatePriority(gstrEntry, confidence),
  });
}
```

## Database Functions

### Get Transaction Audit Trail
```sql
SELECT * FROM get_transaction_audit_trail('txn_123', 'company_uuid');
```

### Get CA Review Queue Summary
```sql
SELECT * FROM get_ca_review_queue_summary('company_uuid');
```

## Performance Considerations

1. **Indexes** - All key columns are indexed for fast queries
2. **Batch Logging** - Consider batching audit logs for high-volume operations
3. **Stats Table** - Pre-aggregated statistics for dashboard performance
4. **Archival** - Archive old audit logs (>7 years) to separate table

## Compliance

- **Retention**: 7+ years as per Indian tax laws
- **Immutability**: Audit logs cannot be deleted, only new entries added
- **Completeness**: Every reconciliation operation is logged
- **Traceability**: Complete audit trail from auto-match to CA approval
- **Export**: CSV/JSON export for auditor review

## Security

- **RLS Policies**: Users can only access their company's audit logs
- **User Tracking**: All actions tracked with user ID and timestamp
- **Review Workflow**: CA review provides additional oversight
- **State Tracking**: Previous and new states recorded for corrections

## Monitoring

Track these metrics:
- Auto-match rate (target: 85-90%)
- Average confidence score
- Review queue size and age
- Correction frequency
- CA approval/rejection rates

## Future Enhancements

- [ ] Real-time notifications for CA review requests
- [ ] Automated anomaly detection in audit patterns
- [ ] Machine learning from CA review decisions
- [ ] Bulk review operations for CAs
- [ ] Advanced analytics dashboard
- [ ] Integration with external audit tools

