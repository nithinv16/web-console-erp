# Data Interconnection System - Quick Start Guide

Complete guide to using the Data Interconnection System for seamless GST and tax compliance.

## What is Data Interconnection?

The Data Interconnection System automatically links all related entities when you record transactions, ensuring:
- ✅ Complete GST compliance with automatic linking
- ✅ Real-time updates across all modules
- ✅ Complete audit trail for every transaction
- ✅ Easy export for auditors and CAs

## Quick Setup

### 1. Initialize the Services

```typescript
import {
  dataInterconnection,
  realTimeUpdateSystem,
  dataFlowTracing,
  auditorExportSystem
} from '@/lib/services/ai';

// Initialize all services
await dataInterconnection.initialize();
await realTimeUpdateSystem.initialize();
await dataFlowTracing.initialize();
await auditorExportSystem.initialize();
```

### 2. Link a Transaction

When you create a sale, purchase, or payment:

```typescript
import { dataInterconnection } from '@/lib/services/ai';

// Your transaction data
const transaction = {
  id: 'txn_001',
  type: 'sale',
  date: new Date(),
  amount: 10000,
  customerId: 'cust_001',
  productIds: ['prod_001', 'prod_002'],
  gstDetails: {
    gstin: '27AABCU9603R1ZM',
    hsnCode: '1001',
    taxableValue: 8475,
    cgst: 762.75,
    sgst: 762.75,
    igst: 0,
    cess: 0,
    placeOfSupply: 'Maharashtra'
  },
  metadata: {
    userId: 'user_001',
    quantities: {
      'prod_001': 10,
      'prod_002': 5
    }
  }
};

// Link the transaction - this automatically:
// - Links to customer, products, inventory, accounts, GST
// - Updates all related modules in real-time
// - Creates complete audit trail
await dataInterconnection.linkTransaction(
  transaction,
  'user_001',
  'John Doe'
);
```

### 3. View Data Flow

See how data flows through your system:

```typescript
import { dataFlowTracing } from '@/lib/services/ai';

// Get visual diagram
const diagram = await dataFlowTracing.traceDataFlow('txn_001');

console.log(`Transaction linked to ${diagram.nodes.length} entities`);
console.log(`Compliance status: ${diagram.summary.complianceStatus}`);

// Generate Mermaid diagram for visualization
const mermaidDiagram = await dataFlowTracing.generateVisualDiagram(
  'txn_001',
  'mermaid'
);
```

### 4. Export for Auditor

Export data for your CA or auditor:

```typescript
import { auditorExportSystem } from '@/lib/services/ai';

// Export to Excel
const result = await auditorExportSystem.exportForAuditor({
  format: 'excel',
  period: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31')
  },
  includeAuditTrail: true,
  includeDataLinks: true,
  includeComplianceChecks: true,
  modules: ['inventory', 'accounts', 'gst']
});

console.log(`Export ready: ${result.downloadUrl}`);
console.log(`Records exported: ${result.recordsExported}`);
```

## Common Use Cases

### Use Case 1: Sale Transaction

```typescript
// Create a sale
const saleTransaction = {
  id: 'sale_001',
  type: 'sale',
  date: new Date(),
  amount: 11800,
  customerId: 'cust_001',
  productIds: ['prod_001'],
  gstDetails: {
    gstin: '27AABCU9603R1ZM',
    hsnCode: '1001',
    taxableValue: 10000,
    cgst: 900,
    sgst: 900,
    igst: 0,
    cess: 0,
    placeOfSupply: 'Maharashtra'
  },
  metadata: {
    userId: 'user_001',
    quantities: { 'prod_001': 10 }
  }
};

// Link it - automatically:
// ✅ Links to customer with GSTIN
// ✅ Links to product with HSN code
// ✅ Reduces inventory quantity
// ✅ Creates revenue account entry
// ✅ Records GST liability
// ✅ Updates customer balance
await dataInterconnection.linkTransaction(
  saleTransaction,
  'user_001',
  'John Doe'
);
```

### Use Case 2: Purchase Transaction

```typescript
// Create a purchase
const purchaseTransaction = {
  id: 'purchase_001',
  type: 'purchase',
  date: new Date(),
  amount: 5900,
  supplierId: 'supp_001',
  productIds: ['prod_002'],
  gstDetails: {
    gstin: '29AABCT1332L1ZM',
    hsnCode: '2106',
    taxableValue: 5000,
    cgst: 450,
    sgst: 450,
    igst: 0,
    cess: 0,
    placeOfSupply: 'Karnataka'
  },
  metadata: {
    userId: 'user_001',
    quantities: { 'prod_002': 20 }
  }
};

// Link it - automatically:
// ✅ Links to supplier with GSTIN
// ✅ Links to product with HSN code
// ✅ Increases inventory quantity
// ✅ Creates expense account entry
// ✅ Records GST credit (ITC)
// ✅ Updates supplier balance
await dataInterconnection.linkTransaction(
  purchaseTransaction,
  'user_001',
  'John Doe'
);
```

### Use Case 3: Payment Transaction

```typescript
// Record a payment
const paymentTransaction = {
  id: 'payment_001',
  type: 'payment',
  date: new Date(),
  amount: 11800,
  customerId: 'cust_001',
  invoiceId: 'sale_001',
  accountId: 'bank_001',
  metadata: {
    userId: 'user_001',
    paymentType: 'received',
    paymentMethod: 'bank_transfer'
  }
};

// Link it - automatically:
// ✅ Links to invoice
// ✅ Links to customer
// ✅ Links to bank account
// ✅ Updates customer balance
// ✅ Updates bank balance
// ✅ Records in cash flow
await dataInterconnection.linkTransaction(
  paymentTransaction,
  'user_001',
  'John Doe'
);
```

### Use Case 4: Check Data Integrity

```typescript
import { dataInterconnection } from '@/lib/services/ai';

// Run integrity check
const report = await dataInterconnection.validateDataIntegrity();

console.log(`Total checks: ${report.totalChecks}`);
console.log(`Passed: ${report.passedChecks}`);
console.log(`Failed: ${report.failedChecks}`);

if (report.failedChecks > 0) {
  console.log('Issues found:');
  report.issues.forEach(issue => {
    console.log(`- ${issue.severity}: ${issue.issue}`);
    console.log(`  ${issue.details}`);
  });
  
  console.log('\nRecommendations:');
  report.recommendations.forEach(rec => {
    console.log(`- ${rec}`);
  });
}
```

### Use Case 5: Trace Data Lineage

```typescript
import { dataFlowTracing } from '@/lib/services/ai';

// Trace how a product's data has changed
const lineage = await dataFlowTracing.traceDataLineage('product', 'prod_001');

console.log(`Origin: ${lineage.origin.operation} at ${lineage.origin.timestamp}`);
console.log(`Transformations: ${lineage.transformations.length}`);

lineage.transformations.forEach(transform => {
  console.log(`- ${transform.operation} by ${transform.performedBy}`);
  console.log(`  Changed: ${Object.keys(transform.output).join(', ')}`);
});

console.log(`Current state: ${JSON.stringify(lineage.currentState.data)}`);
```

### Use Case 6: Export for GST Filing

```typescript
import { auditorExportSystem } from '@/lib/services/ai';

// Export GST data for the quarter
const gstExport = await auditorExportSystem.exportForAuditor({
  format: 'excel',
  period: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-03-31')
  },
  includeAuditTrail: true,
  includeDataLinks: true,
  includeComplianceChecks: true,
  modules: ['gst'],
  filters: {
    transactionTypes: ['sale', 'purchase']
  }
});

// Download the file
window.open(gstExport.downloadUrl, '_blank');
```

### Use Case 7: Export to Tally

```typescript
import { auditorExportSystem } from '@/lib/services/ai';

// Export to Tally XML format
const tallyExport = await auditorExportSystem.exportForAuditor({
  format: 'tally_xml',
  period: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31')
  },
  includeAuditTrail: false,
  includeDataLinks: false,
  includeComplianceChecks: false,
  modules: ['accounts', 'inventory']
});

console.log(`Tally XML ready: ${tallyExport.downloadUrl}`);
```

## Real-Time Updates

The system automatically updates all related modules:

```typescript
import { realTimeUpdateSystem } from '@/lib/services/ai';

// Subscribe to inventory updates
realTimeUpdateSystem.subscribe({
  id: 'inventory-monitor',
  module: 'inventory',
  entityTypes: ['product'],
  callback: async (event) => {
    console.log('Inventory updated:', event.data);
    // Refresh your UI, send notifications, etc.
  },
  priority: 1
});

// Subscribe to GST updates
realTimeUpdateSystem.subscribe({
  id: 'gst-monitor',
  module: 'gst',
  entityTypes: ['gst_record'],
  callback: async (event) => {
    console.log('GST record updated:', event.data);
  },
  priority: 1
});
```

## Compliance Verification

Check compliance status for any transaction:

```typescript
import { dataFlowTracing } from '@/lib/services/ai';

const diagram = await dataFlowTracing.traceDataFlow('txn_001');

// Check compliance
diagram.complianceChecks.forEach(check => {
  console.log(`${check.checkType}: ${check.status}`);
  console.log(`  ${check.message}`);
  
  if (check.status === 'failed') {
    console.log(`  Details: ${JSON.stringify(check.details)}`);
  }
});

// Overall compliance status
console.log(`Overall: ${diagram.summary.complianceStatus}`);
```

## Best Practices

### 1. Always Link Transactions
```typescript
// ✅ Good - Links are created automatically
await dataInterconnection.linkTransaction(transaction, userId, userName);

// ❌ Bad - Manual linking is error-prone
// Don't try to create links manually
```

### 2. Include Complete GST Details
```typescript
// ✅ Good - Complete GST information
const transaction = {
  // ... other fields
  gstDetails: {
    gstin: '27AABCU9603R1ZM',
    hsnCode: '1001',
    taxableValue: 10000,
    cgst: 900,
    sgst: 900,
    igst: 0,
    cess: 0,
    placeOfSupply: 'Maharashtra'
  }
};

// ❌ Bad - Missing GST details
const transaction = {
  // ... other fields
  // No gstDetails - compliance checks will fail
};
```

### 3. Run Regular Integrity Checks
```typescript
// ✅ Good - Check integrity regularly
setInterval(async () => {
  const report = await dataInterconnection.validateDataIntegrity();
  if (report.failedChecks > 0) {
    // Alert administrators
  }
}, 24 * 60 * 60 * 1000); // Daily
```

### 4. Export Before Filing Returns
```typescript
// ✅ Good - Export and verify before filing
const exportResult = await auditorExportSystem.exportForAuditor({
  format: 'excel',
  period: { startDate, endDate },
  includeComplianceChecks: true,
  modules: ['gst']
});

// Review the export before filing GST returns
```

## Troubleshooting

### Issue: Transaction Not Linked
**Symptom**: Related entities not showing up

**Solution**:
```typescript
// Check if transaction was linked
const relatedEntities = await dataInterconnection.getRelatedEntities(
  'sale',
  transactionId
);

if (relatedEntities.length === 0) {
  // Re-link the transaction
  await dataInterconnection.linkTransaction(transaction, userId, userName);
}
```

### Issue: Compliance Check Failed
**Symptom**: Compliance status shows 'non_compliant'

**Solution**:
```typescript
// Get detailed compliance report
const diagram = await dataFlowTracing.traceDataFlow(transactionId);

// Check what failed
const failedChecks = diagram.complianceChecks.filter(c => c.status === 'failed');
failedChecks.forEach(check => {
  console.log(`Failed: ${check.checkType}`);
  console.log(`Reason: ${check.message}`);
  console.log(`Details: ${JSON.stringify(check.details)}`);
});
```

### Issue: Export Taking Too Long
**Symptom**: Export request times out

**Solution**:
```typescript
// Reduce the date range
const result = await auditorExportSystem.exportForAuditor({
  format: 'excel',
  period: {
    startDate: new Date('2024-10-01'), // Smaller range
    endDate: new Date('2024-10-31')
  },
  modules: ['gst'] // Specific module only
});
```

## Next Steps

1. **Integrate with Your Transaction Flow**: Add `linkTransaction` calls wherever you create transactions
2. **Set Up Monitoring**: Subscribe to real-time updates for critical modules
3. **Schedule Integrity Checks**: Run daily integrity checks and alert on failures
4. **Configure Exports**: Set up regular exports for your CA/auditor
5. **Train Your Team**: Ensure everyone understands the audit trail and compliance features

## Support

For detailed documentation, see:
- [DATA_INTERCONNECTION_README.md](./lib/services/ai/DATA_INTERCONNECTION_README.md)
- [Requirements Document](./.kiro/specs/ai-integration/requirements.md)
- [Design Document](./.kiro/specs/ai-integration/design.md)

## Summary

The Data Interconnection System ensures:
- ✅ **Automatic Linking**: Every transaction linked to all related entities
- ✅ **Real-Time Updates**: All modules updated instantly
- ✅ **Complete Audit Trail**: Every change tracked and documented
- ✅ **GST Compliance**: Automatic GST calculations and filing support
- ✅ **Easy Exports**: One-click exports for auditors and CAs
- ✅ **Data Integrity**: Daily checks ensure everything is consistent

Start using it today to simplify your GST compliance and tax filing!
