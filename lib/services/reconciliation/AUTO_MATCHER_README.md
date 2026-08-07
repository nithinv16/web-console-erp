# Auto-Matching Service for Bank Reconciliation

## Overview

The Auto-Matcher service provides automated matching between bank transactions and book entries with a target auto-match rate of 85-90%. Unmatched transactions are presented for manual review with confidence tracking.

**Task:** 22.3 - Implement auto-matching  
**Requirements:** 23.3

## Features

- **Automatic Matching**: Auto-match transactions with confidence >= 85%
- **Review Queue**: Send medium-confidence matches (60-85%) for manual review
- **Confidence Tracking**: Track and analyze match confidence distribution
- **Learning System**: Learn from manual corrections to improve future matches
- **Batch Processing**: Efficient processing of large transaction volumes
- **Indian Banking Support**: Optimized for Indian bank statement formats

## Quick Start

```typescript
import { autoMatchTransactions } from '@/lib/services/reconciliation';

// Auto-match bank transactions with book entries
const result = await autoMatchTransactions(bankTransactions, bookEntries);

console.log(`Auto-match rate: ${(result.autoMatchRate * 100).toFixed(1)}%`);
console.log(`Auto-matched: ${result.autoMatched}`);
console.log(`Sent to review: ${result.sentToReview}`);
console.log(`No match: ${result.noMatch}`);
```

## API Endpoint

### POST /api/bank-reconciliation/auto-match

Auto-match bank transactions with book entries.

**Request Body:**
```json
{
  "bankTransactions": [
    {
      "id": "txn-001",
      "transactionDate": "2024-01-15",
      "description": "NEFT-ABC TRADERS-REF123",
      "debitAmount": 0,
      "creditAmount": 50000,
      "balance": 150000
    }
  ],
  "bookEntries": [
    {
      "id": "entry-001",
      "entryDate": "2024-01-15",
      "description": "Payment from ABC Traders",
      "debitAmount": 0,
      "creditAmount": 50000,
      "partyName": "ABC Traders",
      "invoiceNumber": "INV-2024-001"
    }
  ],
  "config": {
    "autoMatchThreshold": 0.85,
    "reviewThreshold": 0.60,
    "enableLearning": true
  }
}
```

**Response:**
```json
{
  "success": true,
  "result": {
    "totalBankTransactions": 100,
    "totalBookEntries": 95,
    "autoMatched": 87,
    "sentToReview": 8,
    "noMatch": 5,
    "autoMatchRate": 0.87,
    "matches": [...],
    "reviewQueue": [...],
    "unmatched": [...],
    "processingTimeMs": 245,
    "confidenceDistribution": {
      "excellent": 45,
      "high": 42,
      "medium": 8,
      "low": 3,
      "veryLow": 2
    }
  },
  "statistics": {
    "autoMatchRate": 0.87,
    "targetMet": true,
    "recommendations": []
  }
}
```

## Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `autoMatchThreshold` | 0.85 | Minimum confidence for auto-matching |
| `reviewThreshold` | 0.60 | Minimum confidence for review queue |
| `rejectThreshold` | 0.30 | Below this, mark as no match |
| `batchSize` | 100 | Process transactions in batches |
| `enableLearning` | true | Learn from manual corrections |
| `learningWeight` | 0.1 | Weight for learned patterns |

## Match Types

### Auto-Matched (confidence >= 85%)
Transactions automatically matched with high confidence. These are considered reliable and don't require manual review.

### Review Queue (confidence 60-85%)
Transactions with medium confidence that need manual verification. Each item includes:
- Suggested matches with confidence scores
- Reason for review
- Priority (high/medium/low)

### Unmatched (confidence < 60%)
Transactions with no reliable match. Suggested actions:
- `create_entry`: Create a new book entry
- `investigate`: Needs investigation
- `ignore`: Can be safely ignored

## Confidence Distribution

The service tracks confidence distribution across all matches:

- **Excellent** (>= 95%): Near-perfect matches
- **High** (>= 85%): Auto-matched with high confidence
- **Medium** (>= 60%): Sent to review queue
- **Low** (>= 30%): Weak matches
- **Very Low** (< 30%): No reliable match

## Learning System

The auto-matcher can learn from manual corrections to improve future matches:

```typescript
import { AutoMatcher } from '@/lib/services/reconciliation';

const matcher = new AutoMatcher({ enableLearning: true });

// After manual correction
matcher.learnFromCorrection(bankTransaction, bookEntry, true); // correct match
matcher.learnFromCorrection(bankTransaction, bookEntry, false); // incorrect match

// Export patterns for persistence
const patterns = matcher.exportLearnedPatterns();

// Import patterns later
matcher.importLearnedPatterns(patterns);
```

## Performance

- Processes ~1000 transactions per second
- Batch processing for memory efficiency
- Caches vendor name extractions

## Best Practices

1. **Ensure Data Quality**: Clean and normalize data before matching
2. **Update Book Entries First**: Ensure all book entries are recorded before reconciliation
3. **Review High-Priority Items First**: Focus on high-priority review items
4. **Monitor Auto-Match Rate**: Target 85-90% for optimal balance
5. **Use Learning**: Enable learning to improve matches over time

## Troubleshooting

### Low Auto-Match Rate (< 85%)

1. Check bank statement format compatibility
2. Ensure book entries are up-to-date
3. Review vendor name patterns in bank narrations
4. Consider lowering `autoMatchThreshold` slightly

### Too Many False Positives

1. Increase `autoMatchThreshold` to 0.90
2. Review and correct learned patterns
3. Spot-check auto-matched transactions

### Slow Processing

1. Reduce `batchSize` for memory-constrained environments
2. Process in smaller chunks
3. Clear vendor cache periodically

## Related Files

- `lib/services/reconciliation/auto-matcher.ts` - Main service
- `lib/services/reconciliation/fuzzy-matcher.ts` - Fuzzy matching engine
- `app/api/bank-reconciliation/auto-match/route.ts` - API endpoint
