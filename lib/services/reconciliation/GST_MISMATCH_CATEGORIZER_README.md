# GST Mismatch Categorizer

Task: 22.6 - Categorize GST mismatches
Requirements: 23.6

## Overview

The GST Mismatch Categorizer provides detailed categorization of mismatches between GSTR-2A/2B data from the GST portal and purchase invoices in the system. It helps businesses identify, prioritize, and resolve GST reconciliation issues efficiently.

## Features

### Mismatch Categories

| Category | Description |
|----------|-------------|
| `missing_invoice` | Invoice appears in GSTR but not recorded in books |
| `extra_invoice` | Invoice in books but not appearing in GSTR |
| `rate_difference` | Tax rate mismatch between GSTR and books |
| `amount_difference` | Invoice value mismatch |
| `taxable_value_diff` | Taxable value mismatch |
| `tax_amount_diff` | Tax amount mismatch |
| `date_difference` | Invoice date mismatch |
| `gstin_mismatch` | Supplier GSTIN discrepancy |
| `hsn_mismatch` | HSN code mismatch |
| `duplicate_entry` | Same invoice appearing multiple times |
| `cancelled_invoice` | Cancelled invoice appearing in GSTR |
| `reverse_charge_diff` | Reverse charge applicability mismatch |
| `place_of_supply_diff` | Place of supply mismatch |
| `itc_eligibility_diff` | ITC eligibility mismatch |
| `multiple_issues` | Multiple issues combined |

### Severity Levels

| Severity | Criteria | Action Required |
|----------|----------|-----------------|
| Critical | Amount > ₹50,000 or ITC impact > ₹10,000 | Immediate |
| High | Amount > ₹10,000 or ITC impact > ₹5,000 | Within 24 hours |
| Medium | Amount > ₹1,000 | Within 1 week |
| Low | Amount > ₹0 | When possible |
| Info | Informational only | No action needed |

## Usage

### Basic Usage

```typescript
import { 
  GSTMismatchCategorizer,
  categorizeMismatches,
  generateMismatchSummary 
} from '@/lib/services/reconciliation';

// Initialize categorizer
const categorizer = new GSTMismatchCategorizer();

// Categorize mismatches
const mismatches = categorizer.categorizeMismatches(
  gstrEntries,
  purchaseInvoices,
  matchedPairs,
  companyId,
  taxPeriod
);

// Generate summary
const summary = categorizer.generateSummary(mismatches);
```

### With Custom Configuration

```typescript
const categorizer = new GSTMismatchCategorizer({
  amountToleranceAbsolute: 5,      // ₹5 tolerance
  amountTolerancePercent: 0.02,    // 2% tolerance
  taxRateTolerance: 1,             // 1% rate tolerance
  dateToleranceDays: 14,           // 14 days date tolerance
  criticalAmountThreshold: 100000, // ₹1 lakh for critical
  highAmountThreshold: 25000,      // ₹25,000 for high
});
```

### Filtering Mismatches

```typescript
const filtered = categorizer.filterMismatches(mismatches, {
  categories: ['missing_invoice', 'rate_difference'],
  severities: ['critical', 'high'],
  statuses: ['pending'],
  minAmount: 10000,
  supplierGstin: '29AABCU9603R1ZM',
});
```

### Updating Resolution Status

```typescript
await categorizer.updateResolutionStatus(
  mismatchId,
  'resolved',
  'Verified with supplier - invoice date corrected',
  userId
);
```

### Exporting to CSV

```typescript
const csv = categorizer.exportToCSV(mismatches);
// Returns CSV string for download
```

## API Endpoints

### GET /api/gst-reconciliation/mismatches

Get categorized mismatches with filters.

**Query Parameters:**
- `companyId` (required): Company UUID
- `taxPeriod`: Tax period (e.g., "2024-01")
- `reconciliationId`: Specific reconciliation UUID
- `category`: Filter by category
- `severity`: Filter by severity
- `status`: Filter by resolution status
- `minAmount`: Minimum difference amount
- `maxAmount`: Maximum difference amount
- `supplierGstin`: Filter by supplier GSTIN
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 50)

**Response:**
```json
{
  "success": true,
  "data": {
    "mismatches": [...],
    "summary": {
      "totalMismatches": 45,
      "byCategory": {...},
      "bySeverity": {...},
      "totalITCImpact": 125000,
      "criticalCount": 3
    },
    "pagination": {
      "page": 1,
      "limit": 50,
      "total": 45,
      "totalPages": 1
    }
  }
}
```

### POST /api/gst-reconciliation/mismatches

Categorize mismatches from reconciliation.

**Request Body:**
```json
{
  "companyId": "uuid",
  "taxPeriod": "2024-01",
  "gstrType": "GSTR2B",
  "reconciliationId": "uuid",
  "config": {
    "amountToleranceAbsolute": 1
  }
}
```

### PATCH /api/gst-reconciliation/mismatches

Update mismatch resolution status.

**Request Body:**
```json
{
  "mismatchId": "missing-abc123",
  "status": "resolved",
  "notes": "Invoice created in books",
  "userId": "uuid"
}
```

### GET /api/gst-reconciliation/mismatches/export

Export mismatches to CSV.

**Query Parameters:**
- Same as GET endpoint
- `format`: "csv" or "json" (default: "csv")

## Database Schema

### gst_categorized_mismatches

| Column | Type | Description |
|--------|------|-------------|
| id | TEXT | Primary key |
| reconciliation_id | UUID | Reference to reconciliation |
| company_id | UUID | Company reference |
| tax_period | TEXT | Tax period |
| category | TEXT | Mismatch category |
| subcategories | TEXT[] | Additional categories |
| severity | TEXT | Severity level |
| gstr_entry_id | TEXT | GSTR entry reference |
| purchase_invoice_id | UUID | Purchase invoice reference |
| details | JSONB | Detailed mismatch info |
| total_difference | DECIMAL | Amount difference |
| itc_impact | DECIMAL | ITC impact amount |
| suggested_actions | JSONB | Suggested resolution actions |
| resolution_status | TEXT | Current status |
| resolution_notes | TEXT | Resolution notes |
| resolved_by | UUID | User who resolved |
| resolved_at | TIMESTAMPTZ | Resolution timestamp |

## Suggested Actions

Each mismatch includes suggested actions with:
- **action**: Action identifier
- **description**: Human-readable description
- **priority**: immediate, soon, or when_possible
- **automatable**: Whether action can be automated
- **estimatedEffort**: low, medium, or high

### Common Actions

| Action | Description |
|--------|-------------|
| `create_purchase_entry` | Create missing purchase entry |
| `contact_supplier` | Contact supplier for clarification |
| `verify_gstin` | Verify supplier GSTIN is active |
| `verify_hsn_classification` | Verify HSN code and tax rate |
| `verify_invoice_amount` | Verify amount with original document |
| `reverse_itc` | Consider reversing ITC if needed |
| `manual_review` | Review and update records manually |

## Integration with GST Reconciliation

The mismatch categorizer integrates with the GST reconciliation service:

```typescript
import { reconcileGST } from '@/lib/services/reconciliation';

// Run reconciliation
const result = await reconcileGST(companyId, taxPeriod, 'GSTR2B');

// Categorize mismatches from result
const categorized = categorizeMismatches(
  [...result.matched.map(m => m.gstrEntry), ...result.unmatchedGSTR],
  [...result.matched.map(m => m.purchaseInvoice), ...result.unmatchedPurchases],
  result.matched.map(m => ({ gstr: m.gstrEntry, purchase: m.purchaseInvoice })),
  companyId,
  taxPeriod
);
```

## Best Practices

1. **Regular Reconciliation**: Run reconciliation monthly before GST filing deadlines
2. **Priority Resolution**: Address critical and high severity mismatches first
3. **Supplier Communication**: Contact suppliers promptly for missing invoices
4. **Documentation**: Always add resolution notes for audit trail
5. **Threshold Configuration**: Adjust thresholds based on business volume

## Related Files

- `lib/services/reconciliation/gst-mismatch-categorizer.ts` - Main service
- `lib/services/reconciliation/gst-reconciliation.ts` - GST reconciliation service
- `app/api/gst-reconciliation/mismatches/route.ts` - API endpoints
- `sql/gst_mismatch_categorization_migration.sql` - Database migration
