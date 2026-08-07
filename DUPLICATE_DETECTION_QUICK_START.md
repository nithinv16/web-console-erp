# Duplicate Detection Quick Start Guide

## Overview

Automatically detect and prevent duplicate transactions across your bank statements, invoices, and book entries with AI-powered matching and fraud detection.

**Task:** 22.9 - Detect duplicate transactions  
**Requirements:** 23.9

## Quick Start

### 1. Basic Usage

```typescript
import { detectDuplicateTransactions } from '@/lib/services/reconciliation';

// Your transactions
const transactions = [
  {
    id: 'txn1',
    type: 'bank',
    date: '2024-01-15',
    amount: 10000,
    description: 'Payment to ABC Suppliers',
  },
  // ... more transactions
];

// Detect duplicates
const result = await detectDuplicateTransactions(transactions);

// Review results
console.log(`Found ${result.totalDuplicates} duplicates`);
console.log(`Potential savings: ₹${result.summary.potentialSavings}`);
```

### 2. Process Results

```typescript
// Handle each duplicate group
for (const group of result.duplicateGroups) {
  if (group.severity === 'critical') {
    console.log(`⚠️ CRITICAL: ${group.duplicateType}`);
    console.log(`Action: ${group.suggestedResolution.action}`);
    
    // Take action based on suggestion
    if (group.suggestedResolution.action === 'keep_first') {
      // Delete duplicate transactions
      const toDelete = group.transactions.slice(1);
      // ... delete logic
    }
  }
}
```

### 3. Check for Fraud

```typescript
// Review fraud indicators
const fraudGroups = result.duplicateGroups.filter(
  g => g.fraudRisk.requiresInvestigation
);

for (const group of fraudGroups) {
  console.log(`🚨 Fraud Risk: ${(group.fraudRisk.riskScore * 100).toFixed(0)}%`);
  
  for (const indicator of group.fraudRisk.indicators) {
    console.log(`  - ${indicator.description}`);
  }
}
```

## API Usage

### Detect Duplicates via API

```bash
curl -X POST http://localhost:3000/api/reconciliation/duplicates/detect \
  -H "Content-Type: application/json" \
  -d '{
    "transactions": [
      {
        "id": "txn1",
        "type": "bank",
        "date": "2024-01-15",
        "amount": 10000,
        "description": "Payment to ABC Suppliers"
      }
    ]
  }'
```

### Get Detection History

```bash
curl http://localhost:3000/api/reconciliation/duplicates/history?days=30
```

## Common Scenarios

### Scenario 1: Bank Statement Import

```typescript
// After importing bank statement
const bankTransactions = await parseBankStatement(file);

// Detect duplicates
const result = await detectDuplicateTransactions(bankTransactions);

// Alert user if duplicates found
if (result.totalDuplicates > 0) {
  alert(`Found ${result.totalDuplicates} potential duplicates. Please review.`);
}
```

### Scenario 2: Invoice Entry

```typescript
// Before saving new invoice
const newInvoice = {
  id: 'new',
  type: 'invoice',
  date: '2024-01-15',
  amount: 10000,
  invoiceNumber: 'INV-001',
};

// Check against existing invoices
const existingInvoices = await getRecentInvoices(30); // last 30 days
const allTransactions = [...existingInvoices, newInvoice];

const result = await detectDuplicateTransactions(allTransactions);

// Check if new invoice is duplicate
const isDuplicate = result.duplicateGroups.some(group =>
  group.transactions.some(t => t.id === 'new')
);

if (isDuplicate) {
  // Warn user before saving
  const confirmed = confirm('This invoice may be a duplicate. Continue?');
  if (!confirmed) return;
}
```

### Scenario 3: Reconciliation

```typescript
// During bank reconciliation
const bankTxns = await getBankTransactions(startDate, endDate);
const bookEntries = await getBookEntries(startDate, endDate);

// Combine and detect duplicates
const allTransactions = [...bankTxns, ...bookEntries];
const result = await detectDuplicateTransactions(allTransactions);

// Show duplicates in reconciliation UI
displayDuplicates(result.duplicateGroups);
```

## Configuration

### Adjust Sensitivity

```typescript
import { DuplicateDetector } from '@/lib/services/reconciliation';

// Strict matching (fewer false positives)
const strictDetector = new DuplicateDetector({
  nearDuplicateThreshold: 0.95,
  timeWindow: 7,
  dateTolerance: 0,
});

// Loose matching (catch more duplicates)
const looseDetector = new DuplicateDetector({
  nearDuplicateThreshold: 0.85,
  timeWindow: 60,
  dateTolerance: 3,
});
```

### Enable/Disable Fraud Detection

```typescript
const detector = new DuplicateDetector({
  enableFraudDetection: true,  // Enable fraud detection
  roundNumberThreshold: 0.8,   // 80% of transactions are round numbers
});
```

## Resolution Actions

### Keep First Transaction

```typescript
if (group.suggestedResolution.action === 'keep_first') {
  const toKeep = group.transactions[0];
  const toDelete = group.transactions.slice(1);
  
  // Delete duplicates
  for (const txn of toDelete) {
    await deleteTransaction(txn.id);
  }
}
```

### Merge Transactions

```typescript
if (group.suggestedResolution.action === 'merge') {
  // Combine transaction data
  const merged = {
    ...group.transactions[0],
    // Merge relevant fields
    references: group.transactions.map(t => t.reference).filter(Boolean),
  };
  
  // Save merged transaction
  await updateTransaction(merged);
  
  // Delete others
  for (const txn of group.transactions.slice(1)) {
    await deleteTransaction(txn.id);
  }
}
```

### Investigate

```typescript
if (group.suggestedResolution.action === 'investigate') {
  // Create investigation task
  await createTask({
    type: 'duplicate_investigation',
    priority: group.severity,
    description: group.suggestedResolution.reason,
    transactions: group.transactions,
    steps: group.suggestedResolution.steps,
  });
}
```

## Best Practices

1. **Run After Imports**: Always run duplicate detection after bulk imports
2. **Review Critical First**: Address critical duplicates immediately
3. **Check Fraud Indicators**: Investigate high fraud risk scores
4. **Document Actions**: Keep audit trail of all resolutions
5. **Regular Scans**: Run weekly scans on recent transactions
6. **Adjust Thresholds**: Fine-tune based on your data patterns

## Troubleshooting

### Too Many False Positives

```typescript
// Increase thresholds
const detector = new DuplicateDetector({
  nearDuplicateThreshold: 0.95,  // More strict
  timeWindow: 7,                  // Shorter window
});
```

### Missing Duplicates

```typescript
// Decrease thresholds
const detector = new DuplicateDetector({
  suspiciousThreshold: 0.70,  // More sensitive
  timeWindow: 60,              // Longer window
});
```

### Performance Issues

```typescript
// Process in smaller batches
const detector = new DuplicateDetector({
  batchSize: 250,  // Smaller batches
});

// Or filter by date first
const recentTxns = transactions.filter(t => 
  new Date(t.date) > new Date('2024-01-01')
);
```

## Integration Examples

### With Bank Reconciliation

```typescript
import { autoMatchTransactions } from '@/lib/services/reconciliation';

// First, auto-match
const matchResult = await autoMatchTransactions(bankTxns, bookEntries);

// Then, detect duplicates in matched transactions
const matched = matchResult.matches.map(m => m.bankTransaction);
const duplicateResult = await detectDuplicateTransactions(matched);
```

### With Invoice System

```typescript
// Hook into invoice creation
async function createInvoice(invoiceData) {
  // Check for duplicates before saving
  const recentInvoices = await getRecentInvoices(30);
  const testData = [...recentInvoices, { ...invoiceData, id: 'new' }];
  
  const result = await detectDuplicateTransactions(testData);
  
  const isDuplicate = result.duplicateGroups.some(g =>
    g.transactions.some(t => t.id === 'new') && g.confidence > 0.90
  );
  
  if (isDuplicate) {
    throw new Error('Duplicate invoice detected');
  }
  
  // Save invoice
  return await saveInvoice(invoiceData);
}
```

## Monitoring

### Track Detection Metrics

```typescript
// Get detection history
const history = duplicateDetector.getDetectionHistory(30);

// Calculate metrics
const metrics = {
  totalDetections: history.length,
  avgDuplicatesPerDay: history.length / 30,
  totalSavings: history.reduce((sum, g) => {
    const amount = g.transactions.slice(1).reduce((s, t) => s + Math.abs(t.amount), 0);
    return sum + amount;
  }, 0),
  fraudCases: history.filter(g => g.fraudRisk.requiresInvestigation).length,
};

console.log('Duplicate Detection Metrics:', metrics);
```

## Support

For detailed documentation, see:
- `lib/services/reconciliation/DUPLICATE_DETECTOR_README.md`
- API documentation at `/api/reconciliation/duplicates/*`

For issues:
- Check configuration settings
- Review example scenarios
- Contact support team
