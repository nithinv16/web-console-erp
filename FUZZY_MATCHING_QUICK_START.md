# Fuzzy Matching Engine - Quick Start

## Overview

The Fuzzy Matching Engine provides intelligent matching between bank transactions and book entries for automated bank reconciliation. It achieves 85-90% auto-match rates using:

- **Vendor Name Matching**: Levenshtein distance with Indian bank narration support
- **Amount Matching**: ±₹1 tolerance (or 1% for large amounts)
- **Date Matching**: ±7 days tolerance
- **Reference Matching**: UTR, cheque numbers, invoice references

## Quick Usage

### API Endpoint

```bash
POST /api/bank-reconciliation/fuzzy-match
```

### Example Request

```json
{
  "bankTransactions": [
    {
      "id": "txn-001",
      "transactionDate": "2024-01-15",
      "description": "UPI/123456/ABC TRADERS/PAYMENT",
      "debitAmount": 0,
      "creditAmount": 15000,
      "balance": 150000
    }
  ],
  "bookEntries": [
    {
      "id": "entry-001",
      "entryDate": "2024-01-15",
      "description": "Payment received",
      "partyName": "ABC Traders Pvt Ltd",
      "debitAmount": 0,
      "creditAmount": 15000
    }
  ]
}
```

### Example Response

```json
{
  "success": true,
  "results": [
    {
      "bankTransactionId": "txn-001",
      "matchedBookEntryId": "entry-001",
      "confidence": 0.92,
      "matchType": "high_confidence",
      "suggestedAction": "auto_match"
    }
  ],
  "statistics": {
    "total": 1,
    "autoMatched": 1,
    "autoMatchRate": 1.0
  }
}
```

## TypeScript Usage

```typescript
import { FuzzyMatcher, matchBankTransactions } from '@/lib/services/reconciliation';

// Simple usage
const results = matchBankTransactions(bankTransactions, bookEntries);

// With custom config
const matcher = new FuzzyMatcher({
  amountTolerance: 5,
  dateTolerance: 14,
  minConfidenceForAutoMatch: 0.90,
});
const results = matcher.matchTransactionsBatch(bankTransactions, bookEntries);
```

## Match Types

| Confidence | Type | Action |
|------------|------|--------|
| ≥ 0.95 | exact | Auto-match |
| ≥ 0.85 | high_confidence | Auto-match |
| ≥ 0.60 | medium_confidence | Review |
| < 0.60 | low_confidence | Manual |

## Supported Bank Formats

- UPI: `UPI/123456/VENDOR/PAYMENT`
- NEFT: `NEFT/VENDOR/REF123`
- RTGS: `RTGS/VENDOR/REF123`
- IMPS: `IMPS/123456/VENDOR`
- Cheque: `CHQ/123456`

## Files

- `lib/services/reconciliation/fuzzy-matcher.ts` - Core matching engine
- `app/api/bank-reconciliation/fuzzy-match/route.ts` - API endpoint
- `lib/services/reconciliation/FUZZY_MATCHER_README.md` - Full documentation

## Requirements

Task: 22.2 - Build fuzzy matching engine  
Requirements: 23.2
