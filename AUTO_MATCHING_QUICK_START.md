# Auto-Matching Quick Start Guide

## Overview

The Auto-Matching service automatically reconciles bank transactions with book entries, targeting an 85-90% auto-match rate. Unmatched transactions are queued for manual review.

## Quick Start

### 1. API Usage

```bash
# Auto-match transactions
curl -X POST http://localhost:3000/api/bank-reconciliation/auto-match \
  -H "Content-Type: application/json" \
  -d '{
    "bankTransactions": [...],
    "bookEntries": [...]
  }'
```

### 2. TypeScript Usage

```typescript
import { autoMatchTransactions } from '@/lib/services/reconciliation';

const result = await autoMatchTransactions(bankTransactions, bookEntries);

// Check results
console.log(`Auto-match rate: ${(result.autoMatchRate * 100).toFixed(1)}%`);
console.log(`Target met: ${result.autoMatchRate >= 0.85 ? 'Yes' : 'No'}`);

// Process auto-matched
for (const match of result.matches) {
  console.log(`Matched: ${match.bankTransactionId} -> ${match.bookEntryId}`);
}

// Review queue items
for (const item of result.reviewQueue) {
  console.log(`Review: ${item.bankTransaction.id} - ${item.reason}`);
}
```

## Key Features

| Feature | Description |
|---------|-------------|
| Auto-Match Rate | Target 85-90% of transactions |
| Review Queue | Medium-confidence matches for manual review |
| Learning | Improves from manual corrections |
| Batch Processing | Efficient for large volumes |

## Configuration

```typescript
const config = {
  autoMatchThreshold: 0.85,  // Auto-match if >= 85%
  reviewThreshold: 0.60,     // Review if >= 60%
  enableLearning: true,      // Learn from corrections
};

const result = await autoMatchTransactions(bankTransactions, bookEntries, config);
```

## Result Structure

```typescript
{
  autoMatched: 87,           // Auto-matched count
  sentToReview: 8,           // Needs manual review
  noMatch: 5,                // No match found
  autoMatchRate: 0.87,       // 87% auto-match rate
  matches: [...],            // Matched pairs
  reviewQueue: [...],        // Items for review
  unmatched: [...]           // Unmatched items
}
```

## Files

- Service: `lib/services/reconciliation/auto-matcher.ts`
- API: `app/api/bank-reconciliation/auto-match/route.ts`
- Docs: `lib/services/reconciliation/AUTO_MATCHER_README.md`
