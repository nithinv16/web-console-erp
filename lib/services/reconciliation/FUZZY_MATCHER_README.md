# Fuzzy Matching Engine for Bank Reconciliation

## Overview

The Fuzzy Matching Engine provides intelligent matching between bank transactions and book entries for automated bank reconciliation. It uses multiple matching algorithms including Levenshtein distance for vendor names, configurable tolerance for amounts and dates, and confidence scoring.

**Task:** 22.2 - Build fuzzy matching engine  
**Requirements:** 23.2

## Features

- **Vendor Name Matching**: Uses Levenshtein distance algorithm with support for Indian bank narration formats (UPI, NEFT, RTGS, etc.)
- **Amount Matching**: Configurable tolerance (default ±₹1 or 1% for large amounts)
- **Date Matching**: Configurable tolerance (default ±7 days)
- **Reference Matching**: Matches reference numbers, cheque numbers, and UTR numbers
- **Confidence Scoring**: Weighted scoring system for match quality
- **Batch Processing**: Efficient matching of multiple transactions
- **Indian Bank Support**: Patterns for all major Indian banks

## Quick Start

```typescript
import { FuzzyMatcher, matchBankTransactions } from '@/lib/services/reconciliation';

// Simple usage with helper function
const results = matchBankTransactions(bankTransactions, bookEntries);

// Or with custom configuration
const matcher = new FuzzyMatcher({
  amountTolerance: 5,        // ₹5 tolerance
  dateTolerance: 14,         // 14 days tolerance
  minConfidenceForAutoMatch: 0.90,
});

const results = matcher.matchTransactionsBatch(bankTransactions, bookEntries);
```

## API Endpoint

### POST /api/bank-reconciliation/fuzzy-match

Match bank transactions with book entries.

**Request Body:**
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
  ],
  "config": {
    "amountTolerance": 1,
    "dateTolerance": 7
  }
}
```

**Response:**
```json
{
  "success": true,
  "results": [
    {
      "bankTransactionId": "txn-001",
      "matchedBookEntryId": "entry-001",
      "confidence": 0.92,
      "matchType": "high_confidence",
      "suggestedAction": "auto_match",
      "matchFactors": [
        { "factor": "amount", "score": 1.0, "weight": 0.4, "details": "Exact amount match" },
        { "factor": "date", "score": 1.0, "weight": 0.2, "details": "Same date" },
        { "factor": "vendorName", "score": 0.85, "weight": 0.25, "details": "Good vendor match" },
        { "factor": "reference", "score": 0.5, "weight": 0.15, "details": "No reference numbers" }
      ]
    }
  ],
  "statistics": {
    "total": 1,
    "autoMatched": 1,
    "needsReview": 0,
    "manual": 0,
    "noMatch": 0,
    "autoMatchRate": 1.0,
    "averageConfidence": 0.92
  }
}
```

## Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `amountTolerance` | 1 | Absolute amount tolerance in ₹ |
| `amountTolerancePercent` | 0.01 | Percentage tolerance for large amounts (1%) |
| `dateTolerance` | 7 | Date tolerance in days |
| `minConfidenceForAutoMatch` | 0.85 | Minimum confidence for auto-matching |
| `minConfidenceForReview` | 0.60 | Minimum confidence for review queue |
| `weights.amount` | 0.40 | Weight for amount matching |
| `weights.date` | 0.20 | Weight for date matching |
| `weights.vendorName` | 0.25 | Weight for vendor name matching |
| `weights.reference` | 0.15 | Weight for reference matching |

## Match Types

| Type | Confidence | Action |
|------|------------|--------|
| `exact` | ≥ 0.95 | Auto-match |
| `high_confidence` | ≥ 0.85 | Auto-match |
| `medium_confidence` | ≥ 0.60 | Review |
| `low_confidence` | < 0.60 | Manual |
| `no_match` | 0 | Create entry |

## Supported Bank Narration Formats

The engine recognizes these Indian bank transaction patterns:

- **UPI**: `UPI/123456/VENDOR NAME/PAYMENT`
- **NEFT**: `NEFT/VENDOR NAME/REF123`
- **RTGS**: `RTGS/VENDOR NAME/REF123`
- **IMPS**: `IMPS/123456/VENDOR NAME`
- **Cheque**: `CHQ/123456` or `CLG/123456`
- **Card**: `POS/MERCHANT NAME` or `CARD/MERCHANT`
- **Transfer**: `TRF/VENDOR NAME`

## Vendor Name Abbreviation Support

The engine handles common Indian business abbreviations:

- `Pvt` ↔ `Private`, `Pvt Ltd` ↔ `Private Limited`
- `Ltd` ↔ `Limited`
- `LLP` ↔ `L.L.P.`
- `Co` ↔ `Company`
- `Ent` ↔ `Enterprises`
- `Ind` ↔ `Industries`
- `Trd` ↔ `Traders`, `Trading`
- `Dist` ↔ `Distributors`
- `Mfg` ↔ `Manufacturing`

## Usage Examples

### Basic Matching

```typescript
import { FuzzyMatcher } from '@/lib/services/reconciliation';

const matcher = new FuzzyMatcher();

const bankTxn = {
  id: 'bank-001',
  transactionDate: '2024-01-15',
  description: 'NEFT/ABC TRADERS PVT LTD/REF123',
  debitAmount: 0,
  creditAmount: 50000,
  balance: 200000,
};

const bookEntries = [
  {
    id: 'book-001',
    entryDate: '2024-01-14',
    description: 'Payment from ABC Traders Private Limited',
    partyName: 'ABC Traders Private Limited',
    reference: 'REF123',
    debitAmount: 0,
    creditAmount: 50000,
  },
];

const result = matcher.matchTransaction(bankTxn, bookEntries);
console.log(result.confidence); // 0.95
console.log(result.matchType); // 'exact'
```

### Batch Matching with Statistics

```typescript
import { matchBankTransactions, getMatchStatistics } from '@/lib/services/reconciliation';

const results = matchBankTransactions(bankTransactions, bookEntries);
const stats = getMatchStatistics(results);

console.log(`Auto-match rate: ${(stats.autoMatchRate * 100).toFixed(1)}%`);
console.log(`Average confidence: ${(stats.averageConfidence * 100).toFixed(1)}%`);
console.log(`Needs review: ${stats.needsReview}`);
```

### Custom Configuration

```typescript
const matcher = new FuzzyMatcher({
  amountTolerance: 10,           // ₹10 tolerance
  amountTolerancePercent: 0.02,  // 2% for large amounts
  dateTolerance: 14,             // 14 days
  minConfidenceForAutoMatch: 0.90,
  weights: {
    amount: 0.50,    // Increase amount weight
    date: 0.15,
    vendorName: 0.20,
    reference: 0.15,
  },
});
```

## Integration with Bank Reconciliation Service

```typescript
import { bankReconciliationService } from '@/lib/services/bank-reconciliation';
import { FuzzyMatcher } from '@/lib/services/reconciliation';

// Get bank transactions
const { data: bankTxns } = await bankReconciliationService.getBankTransactions(statementId);

// Get unmatched book entries
const { data: bookEntries } = await bankReconciliationService.getUnmatchedBookTransactions(
  companyId,
  bankAccountId,
  fromDate,
  toDate
);

// Perform fuzzy matching
const matcher = new FuzzyMatcher();
const results = matcher.matchTransactionsBatch(
  bankTxns.map(t => ({
    id: t.id,
    transactionDate: t.transaction_date,
    description: t.description,
    referenceNumber: t.reference_number,
    debitAmount: t.debit_amount,
    creditAmount: t.credit_amount,
    balance: t.balance,
    chequeNumber: t.cheque_number,
  })),
  bookEntries.map(e => ({
    id: e.journal_entry.id,
    entryDate: e.journal_entry.entry_date,
    description: e.journal_entry.description,
    reference: e.journal_entry.reference,
    debitAmount: e.debit_amount,
    creditAmount: e.credit_amount,
    partyName: e.journal_entry.party_name,
  }))
);

// Auto-match high confidence results
for (const result of results) {
  if (result.suggestedAction === 'auto_match' && result.bookEntry) {
    await bankReconciliationService.matchTransaction(
      result.bankTransaction.id,
      result.bookEntry.id,
      userId
    );
  }
}
```

## Performance Considerations

- The engine caches extracted vendor names for repeated matching
- Batch matching is optimized to prevent duplicate matches
- For large datasets (>1000 transactions), consider processing in batches
- Clear cache periodically with `matcher.clearCache()`

## Testing

```typescript
// Test with sample data
const testBankTxn = {
  id: 'test-001',
  transactionDate: '2024-01-15',
  description: 'UPI/123456/SHARMA ELECTRONICS/PAYMENT',
  debitAmount: 0,
  creditAmount: 25000,
  balance: 100000,
};

const testBookEntry = {
  id: 'test-book-001',
  entryDate: '2024-01-15',
  description: 'Payment received',
  partyName: 'Sharma Electronics Pvt Ltd',
  debitAmount: 0,
  creditAmount: 25000,
};

const matcher = new FuzzyMatcher();
const result = matcher.matchTransaction(testBankTxn, [testBookEntry]);

console.log('Match confidence:', result.confidence);
console.log('Match factors:', result.matchFactors);
```

## Future Enhancements

- [ ] Machine learning-based matching improvements
- [ ] Historical match pattern learning
- [ ] Multi-currency support
- [ ] GST reconciliation integration
- [ ] Split payment detection
