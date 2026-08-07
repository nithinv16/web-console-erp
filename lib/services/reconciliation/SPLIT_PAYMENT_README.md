# Split Payment Handler

## Overview

The Split Payment Handler is part of the bank reconciliation system that handles scenarios where a single bank payment needs to be matched against multiple invoices. This is common in Indian B2B transactions where customers pay multiple invoices in a single payment.

**Task:** 22.4 - Handle split payments  
**Requirements:** 23.4

## Features

- **Split Allocation Suggestions**: Automatically suggests how to allocate a payment across multiple invoices
- **Multiple Allocation Strategies**: FIFO, oldest first, smallest first, largest first, proportional
- **TDS Detection**: Automatically detects TDS deductions (common in Indian B2B payments)
- **Due Date Priority**: Prioritizes overdue and near-due invoices
- **Confidence Scoring**: Provides confidence scores for suggestions
- **Alternative Suggestions**: Offers multiple allocation options

## Quick Start

### Basic Usage

```typescript
import { 
  SplitPaymentHandler, 
  suggestSplitAllocation 
} from '@/lib/services/reconciliation';

// Create handler
const handler = new SplitPaymentHandler();

// Bank transaction
const bankTransaction = {
  id: 'txn-001',
  transactionDate: '2024-01-15',
  description: 'NEFT-ABC TRADERS',
  creditAmount: 50000,
  debitAmount: 0,
  balance: 150000,
};

// Invoices to match against
const invoices = [
  {
    id: 'inv-001',
    invoiceNumber: 'INV-2024-001',
    customerId: 'cust-001',
    customerName: 'ABC Traders',
    invoiceDate: '2024-01-01',
    dueDate: '2024-01-15',
    totalAmount: 25000,
    paidAmount: 0,
    balanceAmount: 25000,
    status: 'pending',
  },
  {
    id: 'inv-002',
    invoiceNumber: 'INV-2024-002',
    customerId: 'cust-001',
    customerName: 'ABC Traders',
    invoiceDate: '2024-01-05',
    dueDate: '2024-01-20',
    totalAmount: 25000,
    paidAmount: 0,
    balanceAmount: 25000,
    status: 'pending',
  },
];

// Get split allocation suggestion
const result = await handler.suggestSplitAllocation(bankTransaction, invoices);

if (result.success) {
  console.log('Suggested allocation:', result.suggestion);
  console.log('Alternatives:', result.alternativeSuggestions);
}
```

### Using the Helper Function

```typescript
import { suggestSplitAllocation } from '@/lib/services/reconciliation';

const result = await suggestSplitAllocation(bankTransaction, invoices, {
  allocationStrategy: 'oldest_first',
  enableTdsDetection: true,
});
```

## API Endpoints

### POST /api/bank-reconciliation/split-payment

Suggest split allocation for a bank payment.

**Request:**
```json
{
  "bankTransaction": {
    "id": "txn-001",
    "transactionDate": "2024-01-15",
    "description": "NEFT-ABC TRADERS",
    "creditAmount": 50000,
    "debitAmount": 0,
    "balance": 150000
  },
  "invoices": [
    {
      "id": "inv-001",
      "invoiceNumber": "INV-2024-001",
      "customerId": "cust-001",
      "customerName": "ABC Traders",
      "invoiceDate": "2024-01-01",
      "dueDate": "2024-01-15",
      "totalAmount": 25000,
      "paidAmount": 0,
      "balanceAmount": 25000,
      "status": "pending"
    }
  ],
  "config": {
    "allocationStrategy": "oldest_first"
  }
}
```

**Response:**
```json
{
  "success": true,
  "suggestion": {
    "bankTransactionId": "txn-001",
    "bankAmount": 50000,
    "customerId": "cust-001",
    "customerName": "ABC Traders",
    "allocations": [
      {
        "invoiceId": "inv-001",
        "invoiceNumber": "INV-2024-001",
        "allocatedAmount": 25000,
        "invoiceBalance": 25000,
        "dueDate": "2024-01-15",
        "priority": 1,
        "reason": "Full balance allocated"
      }
    ],
    "totalAllocated": 50000,
    "unallocatedAmount": 0,
    "confidence": 0.95,
    "suggestionType": "exact_match"
  },
  "alternativeSuggestions": [],
  "message": "Found 1 allocation suggestion(s)"
}
```

### PUT /api/bank-reconciliation/split-payment

Apply a split allocation.

**Request:**
```json
{
  "suggestion": { /* SplitPaymentSuggestion from POST response */ },
  "userId": "user-001"
}
```

## Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `allocationStrategy` | `'oldest_first'` | Strategy for allocating payments |
| `amountTolerance` | `1` | Absolute amount tolerance (₹) |
| `amountTolerancePercent` | `0.01` | Percentage tolerance (1%) |
| `enableTdsDetection` | `true` | Detect TDS deductions |
| `tdsRates` | `[1, 2, 5, 10, 20]` | Common TDS rates to check |
| `minConfidenceForSuggestion` | `0.70` | Minimum confidence threshold |
| `maxInvoicesPerSplit` | `10` | Maximum invoices per split |
| `maxAlternativeSuggestions` | `3` | Maximum alternative suggestions |

## Allocation Strategies

### FIFO / Oldest First (Default)
Allocates payment to invoices with the earliest due dates first. Best for maintaining good payment practices.

### Smallest First
Allocates to smallest balance invoices first. Useful for clearing many small invoices quickly.

### Largest First
Allocates to largest balance invoices first. Useful for reducing large outstanding amounts.

### Proportional
Allocates proportionally across all invoices based on their balance amounts.

## TDS Detection

The handler automatically detects TDS (Tax Deducted at Source) deductions, which are common in Indian B2B transactions. When a payment is slightly less than the invoice amount by a standard TDS percentage, the handler suggests the TDS-adjusted match.

**Example:**
- Invoice amount: ₹100,000
- TDS @10%: ₹10,000
- Expected payment: ₹90,000

If a payment of ₹90,000 is received, the handler will suggest matching it to the ₹100,000 invoice with TDS notation.

## Suggestion Types

| Type | Description |
|------|-------------|
| `exact_match` | Payment exactly matches invoice(s) balance |
| `partial_match` | Payment partially covers invoice(s) |
| `overpayment` | Payment exceeds invoice(s) balance |
| `underpayment` | Payment is less than invoice(s) balance |

## Confidence Scoring

Confidence is calculated based on:
- **Amount Match (40%)**: How closely the payment matches allocated amounts
- **Suggestion Type (30%)**: Exact matches score higher
- **Invoice Count (20%)**: Fewer invoices = higher confidence
- **Due Date Alignment (10%)**: Prioritizing overdue invoices

## Integration with Auto-Matcher

The Split Payment Handler integrates with the Auto-Matcher. When the Auto-Matcher cannot find a single invoice match, it can delegate to the Split Payment Handler:

```typescript
import { autoMatchTransactions } from '@/lib/services/reconciliation';
import { suggestSplitAllocation } from '@/lib/services/reconciliation';

// First try auto-matching
const autoResult = await autoMatchTransactions(bankTransactions, bookEntries);

// For unmatched transactions, try split payment
for (const unmatched of autoResult.unmatched) {
  const splitResult = await suggestSplitAllocation(
    unmatched.bankTransaction,
    customerInvoices
  );
  
  if (splitResult.success) {
    // Handle split payment suggestion
  }
}
```

## Error Handling

The handler provides detailed error messages and warnings:

```typescript
const result = await handler.suggestSplitAllocation(bankTransaction, invoices);

if (!result.success) {
  console.log('No suggestion found:', result.message);
  console.log('Low confidence alternatives:', result.alternativeSuggestions);
}

if (result.suggestion?.warnings.length > 0) {
  console.log('Warnings:', result.suggestion.warnings);
}
```

## Best Practices

1. **Filter invoices by customer**: Only pass invoices from the likely customer
2. **Include all pending invoices**: Don't pre-filter too aggressively
3. **Review high-value splits**: Manually verify splits over ₹1,00,000
4. **Check TDS suggestions**: Verify TDS rate matches actual deduction
5. **Use appropriate strategy**: Choose strategy based on business needs

## Related Files

- `lib/services/reconciliation/split-payment-handler.ts` - Main implementation
- `lib/services/reconciliation/fuzzy-matcher.ts` - Fuzzy matching engine
- `lib/services/reconciliation/auto-matcher.ts` - Auto-matching service
- `app/api/bank-reconciliation/split-payment/route.ts` - API endpoint
