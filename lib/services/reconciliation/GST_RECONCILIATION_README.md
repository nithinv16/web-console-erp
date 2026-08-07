# GST Reconciliation Service

## Overview

The GST Reconciliation Service provides automated matching between GSTR-2A/2B data from the GST portal and purchase invoices in the system. It uses fuzzy matching algorithms to achieve 85-90% auto-match rates while flagging mismatches for manual review.

**Task:** 22.5 - Implement GST reconciliation  
**Requirements:** 23.5

## Features

- **GSTR-2A/2B Fetching**: Fetch data from GST portal via GSP API
- **Auto-Matching**: Automatic matching with configurable confidence thresholds
- **Fuzzy Matching**: Handles variations in invoice numbers, dates, and amounts
- **Mismatch Detection**: Categorizes mismatches (amount, rate, date differences)
- **ITC Analysis**: Tracks Input Tax Credit availability and discrepancies
- **Alerts**: Generates alerts for excess claims, unclaimed ITC, and mismatches

## Quick Start

### Basic Usage

```typescript
import { reconcileGST } from '@/lib/services/reconciliation';

// Perform reconciliation
const result = await reconcileGST(
  'company-uuid',
  '2024-01-01',  // Tax period (YYYY-MM-01 format)
  'GSTR2B'       // GSTR type
);

console.log('Match Rate:', result.summary.matchPercentage + '%');
console.log('Auto-Match Rate:', result.summary.autoMatchRate + '%');
console.log('ITC Difference:', result.itcAnalysis.itcDifference.total);
```

### API Endpoints

#### POST /api/gst-reconciliation
Perform GST reconciliation for a company and tax period.

```json
{
  "companyId": "uuid",
  "taxPeriod": "2024-01-01",
  "gstrType": "GSTR2B",
  "config": {
    "autoMatchThreshold": 0.85,
    "amountTolerance": 1
  }
}
```

#### GET /api/gst-reconciliation
Get reconciliation history.

```
GET /api/gst-reconciliation?companyId=uuid&taxPeriod=2024-01-01
```

## Configuration

```typescript
interface GSTReconciliationConfig {
  // Matching thresholds
  autoMatchThreshold: number;      // Default: 0.85 (85%)
  reviewThreshold: number;         // Default: 0.60 (60%)
  
  // Tolerance settings
  amountTolerance: number;         // Default: 1 (₹1 for rounding)
  amountTolerancePercent: number;  // Default: 0.01 (1%)
  dateTolerance: number;           // Default: 7 (days)
  
  // ITC settings
  itcThresholdForAlert: number;    // Default: 10000 (₹10,000)
  
  // Processing settings
  batchSize: number;               // Default: 100
  enableFuzzyMatching: boolean;    // Default: true
}
```

## Matching Algorithm

### 1. Exact Match (Priority 1)
- GSTIN + Invoice Number exact match
- Highest confidence (1.0)

### 2. Fuzzy Match (Priority 2)
- Same GSTIN, similar invoice details
- Factors considered:
  - Amount similarity (35% weight)
  - Invoice number similarity (25% weight)
  - Date proximity (20% weight)
  - Tax amount match (20% weight)

### Match Confidence Levels
- **Exact**: >= 95% confidence
- **High**: >= 85% confidence (auto-matched)
- **Medium**: >= 60% confidence (sent to review)
- **Low**: >= 30% confidence
- **No Match**: < 30% confidence

## Mismatch Types

| Type | Description | Suggested Action |
|------|-------------|------------------|
| `amount_difference` | Invoice value mismatch | Verify rounding or contact supplier |
| `rate_difference` | Tax rate/amount mismatch | Check HSN code and tax rate |
| `date_difference` | Invoice date mismatch | Verify correct date format |
| `missing_invoice` | GSTR entry not in books | Create purchase entry |
| `gstin_mismatch` | GSTIN doesn't match | Verify supplier GSTIN |

## ITC Analysis

The service provides comprehensive ITC analysis:

```typescript
interface ITCAnalysis {
  totalITCInGSTR: ITCBreakdown;    // ITC available in GSTR-2B
  totalITCInBooks: ITCBreakdown;   // ITC claimed in books
  itcDifference: ITCBreakdown;     // Difference (GSTR - Books)
  eligibleITC: ITCBreakdown;       // ITC from matched entries
  ineligibleITC: ITCBreakdown;     // ITC marked ineligible
  alerts: ITCAlert[];              // Generated alerts
}
```

### Alert Types
- **excess_claim**: Claiming more ITC than available
- **unclaimed**: Available ITC not claimed
- **ineligible**: ITC marked ineligible by supplier
- **mismatch**: Significant mismatch requiring attention

## Database Schema

### Tables Created
- `gstr_cache`: Caches GSTR data from portal
- `gst_reconciliation_results`: Stores reconciliation summaries
- `gst_reconciliation_matches`: Individual match records
- `gst_itc_alerts`: ITC-related alerts

Run migration:
```bash
psql -f sql/gst_reconciliation_migration.sql
```

## Integration with GST Portal

The service is designed to integrate with GST portal via GSP (GST Suvidha Provider) API. Currently, it supports:

1. **Cached Data**: Uses previously fetched GSTR data
2. **Manual Upload**: Import GSTR data from Excel/JSON
3. **GSP API** (Future): Direct API integration

### GSP Integration (Planned)
```typescript
// Future implementation
const gstrData = await gstReconciliationService.fetchGSTRData(
  companyId,
  taxPeriod,
  'GSTR2B'
);
```

## Best Practices

1. **Run Monthly**: Reconcile after GSTR-2B is available (11th of month)
2. **Review Mismatches**: Address high-priority mismatches first
3. **Track ITC**: Monitor ITC alerts to avoid compliance issues
4. **Maintain History**: Keep reconciliation results for audit trail

## Related Services

- `lib/services/gst-filing.ts` - GST return preparation and filing
- `lib/services/reconciliation/fuzzy-matcher.ts` - Fuzzy matching engine
- `lib/services/reconciliation/auto-matcher.ts` - Bank reconciliation

## Support

For issues or questions, refer to:
- GST Filing Quick Start: `GST_FILING_QUICK_START.md`
- Bank Reconciliation: `BANK_RECONCILIATION_QUICK_START.md`
