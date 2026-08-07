# GST Compliance Engine - Quick Start Guide

Complete GST compliance automation system for Indian MSMEs. This guide will help you get started with the GST engine in 5 minutes.

## Features

✅ **Automatic Transaction Classification** - Determines GST rates from HSN codes  
✅ **GSTR-1 Generation** - Creates B2B, B2C, Export invoices in official format  
✅ **GSTR-3B Generation** - Calculates tax liability and ITC automatically  
✅ **GSTR-2A Reconciliation** - Matches purchase records with GST portal data  
✅ **GST Portal Integration** - Files returns directly to GST portal  
✅ **GSTIN Validation** - Real-time validation with business details  

## Installation

The GST engine is already integrated into the ERP system. No additional installation required.

## Quick Start

### 1. Classify a Transaction

```typescript
import { gstEngine } from '@/lib/services/ai/gst-engine';

// Classify a sale transaction
const classification = await gstEngine.classifyTransaction({
  type: 'sale',
  sellerGSTIN: '27AABCU9603R1ZM',
  buyerGSTIN: '29AABCU9603R1ZN',
  hsnCode: '8517',
  productDescription: 'Mobile Phone',
  taxableValue: 10000,
  invoiceNumber: 'INV-001',
  invoiceDate: new Date(),
  sellerState: '27', // Maharashtra
  buyerState: '29', // Karnataka
});

console.log(`GST Rate: ${classification.gstRate}%`);
console.log(`IGST: ₹${classification.igst}`);
console.log(`Total Tax: ₹${classification.cgst + classification.sgst + classification.igst}`);
```

### 2. Generate GSTR-1

```typescript
import { gstr1Generator } from '@/lib/services/ai/gst-engine';

// Generate GSTR-1 for November 2024
const gstr1 = await gstr1Generator.generateGSTR1(
  '27AABCU9603R1ZM',
  '112024' // MMYYYY format
);

// Access different sections
console.log(`B2B Invoices: ${gstr1.b2b.length}`);
console.log(`B2C Large: ${gstr1.b2cl.length}`);
console.log(`Exports: ${gstr1.exp.length}`);
```

### 3. Generate GSTR-3B

```typescript
import { gstr3bGenerator } from '@/lib/services/ai/gst-engine';

// Generate GSTR-3B for November 2024
const gstr3b = await gstr3bGenerator.generateGSTR3B(
  '27AABCU9603R1ZM',
  '112024'
);

console.log(`Tax Liability - IGST: ₹${gstr3b.taxLiability.igst}`);
console.log(`Tax Liability - CGST: ₹${gstr3b.taxLiability.cgst}`);
console.log(`Tax Liability - SGST: ₹${gstr3b.taxLiability.sgst}`);
```

### 4. Reconcile GSTR-2A

```typescript
import { gstr2aReconciliation, gstPortalClient } from '@/lib/services/ai/gst-engine';

// Fetch GSTR-2A from portal
const gstr2aData = await gstPortalClient.fetchGSTR2A(
  '27AABCU9603R1ZM',
  '112024'
);

// Get purchase records from your database
const purchaseRecords = await getPurchaseRecords('112024');

// Reconcile
const report = await gstr2aReconciliation.reconcileGSTR2A(
  '27AABCU9603R1ZM',
  '112024',
  gstr2aData,
  purchaseRecords
);

console.log(`Matched: ${report.totalMatched}`);
console.log(`Mismatched: ${report.totalMismatched}`);
console.log(`ITC Impact: ₹${report.summary.itcImpact}`);
```

### 5. Validate GSTIN

```typescript
import { gstPortalClient } from '@/lib/services/ai/gst-engine';

// Validate GSTIN format
const formatCheck = gstEngine.validateGSTINFormat('27AABCU9603R1ZM');
console.log(`Valid Format: ${formatCheck.valid}`);

// Validate with GST portal
const validation = await gstPortalClient.validateGSTIN('27AABCU9603R1ZM');
console.log(`Business Name: ${validation.businessName}`);
console.log(`Active: ${validation.active}`);
```

### 6. File GST Returns

```typescript
import { gstPortalClient, gstr1Generator } from '@/lib/services/ai/gst-engine';

// Step 1: Authenticate
await gstPortalClient.authenticate(
  '27AABCU9603R1ZM',
  'username',
  'password'
);

// Step 2: Verify OTP (user enters OTP)
await gstPortalClient.verifyOTP('27AABCU9603R1ZM', '123456');

// Step 3: Generate GSTR-1
const gstr1 = await gstr1Generator.generateGSTR1('27AABCU9603R1ZM', '112024');

// Step 4: File return
const status = await gstPortalClient.fileGSTR1(gstr1);
console.log(`Filing Status: ${status.status}`);
console.log(`ARN: ${status.arn}`);

// Step 5: Logout
await gstPortalClient.logout();
```

## Common Use Cases

### Calculate GST for Invoice

```typescript
// For a product with HSN code
const classification = await gstEngine.classifyTransaction({
  type: 'sale',
  sellerGSTIN: 'YOUR_GSTIN',
  buyerGSTIN: 'CUSTOMER_GSTIN',
  hsnCode: '8517', // Mobile phones
  productDescription: 'Smartphone',
  taxableValue: 25000,
  invoiceNumber: 'INV-2024-001',
  invoiceDate: new Date(),
  sellerState: '27',
  buyerState: '27', // Same state = CGST + SGST
});

// Use the calculated tax amounts
const invoice = {
  taxableAmount: 25000,
  cgst: classification.cgst, // ₹2,250
  sgst: classification.sgst, // ₹2,250
  igst: classification.igst, // ₹0 (intrastate)
  totalAmount: 25000 + classification.cgst + classification.sgst, // ₹29,500
};
```

### Monthly GST Filing Workflow

```typescript
// 1. Generate GSTR-1 (by 11th of next month)
const gstr1 = await gstr1Generator.generateGSTR1(gstin, period);

// 2. File GSTR-1
await gstPortalClient.fileGSTR1(gstr1);

// 3. Fetch GSTR-2A (available after 14th)
const gstr2a = await gstPortalClient.fetchGSTR2A(gstin, period);

// 4. Reconcile purchases
const reconciliation = await gstr2aReconciliation.reconcileGSTR2A(
  gstin,
  period,
  gstr2a,
  purchaseRecords
);

// 5. Generate GSTR-3B (by 20th of next month)
const gstr3b = await gstr3bGenerator.generateGSTR3B(gstin, period);

// 6. File GSTR-3B
await gstPortalClient.fileGSTR3B(gstr3b);
```

### Validate Customer GSTIN

```typescript
// Before creating a B2B invoice
const validation = await gstPortalClient.validateGSTIN(customerGSTIN);

if (!validation.valid || !validation.active) {
  throw new Error('Invalid or inactive GSTIN. Cannot create B2B invoice.');
}

// Use validated business details
const invoice = {
  customerName: validation.businessName,
  customerGSTIN: validation.gstin,
  customerAddress: validation.address,
  // ... other invoice details
};
```

## HSN Code Reference

Common HSN codes and their GST rates:

| HSN Code | Description | GST Rate |
|----------|-------------|----------|
| 0401 | Milk and cream | 0% |
| 1001 | Wheat | 0% (loose), 5% (branded) |
| 1006 | Rice | 0% (loose), 5% (branded) |
| 0901 | Coffee | 5% |
| 0902 | Tea | 5% |
| 1806 | Chocolate | 12% |
| 2106 | Food preparations | 12% |
| 8517 | Mobile phones | 12% |
| 8471 | Computers | 12% |
| 3401 | Soap | 18% |
| 3402 | Detergents | 18% |
| 8415 | Air conditioners | 18% |
| 8703 | Motor cars | 28% |
| 2402 | Cigarettes | 28% |

## State Codes

| Code | State |
|------|-------|
| 01 | Jammu and Kashmir |
| 07 | Delhi |
| 09 | Uttar Pradesh |
| 19 | West Bengal |
| 23 | Madhya Pradesh |
| 24 | Gujarat |
| 27 | Maharashtra |
| 29 | Karnataka |
| 32 | Kerala |
| 33 | Tamil Nadu |
| 36 | Telangana |

[See full list in GST_ENGINE_README.md]

## Error Handling

```typescript
try {
  const classification = await gstEngine.classifyTransaction(transaction);
} catch (error) {
  if (error.code === 'INVALID_INPUT') {
    console.error('Invalid transaction data:', error.message);
  } else if (error.code === 'EXECUTION_FAILED') {
    console.error('Classification failed:', error.message);
  } else {
    console.error('Unexpected error:', error);
  }
}
```

## Best Practices

1. **Always validate GSTIN** before creating B2B invoices
2. **Reconcile GSTR-2A monthly** to catch discrepancies early
3. **File returns on time** to avoid penalties
4. **Keep transaction logs** for 7 years as per GST law
5. **Use correct HSN codes** for accurate GST rate determination
6. **Test with sample data** before filing actual returns

## Support

For detailed documentation, see:
- [GST Engine README](./lib/services/ai/GST_ENGINE_README.md)
- [GST Portal](https://www.gst.gov.in)
- [HSN Code List](https://www.cbic.gov.in/resources//htdocs-cbec/gst/hsn-code-chapter.pdf)

## Requirements Covered

✅ Requirement 2.1 - Automatic GST rate classification  
✅ Requirement 2.2 - Capture GSTIN, invoice details, tax amounts  
✅ Requirement 2.3 - Generate GSTR-1, GSTR-3B returns  
✅ Requirement 2.4 - GSTR-2A reconciliation  
✅ Requirement 2.5 - GST portal integration  
✅ Requirement 2.6 - GSTIN validation  
✅ Requirement 10.1-10.5 - Complete GST compliance automation  
✅ Requirement 30.1 - Data interconnection for compliance  

## Next Steps

- Implement E-Way Bill generation (Task 7.1)
- Implement E-Invoice system (Task 7.2)
- Add GSTR-9 annual return generation
- Create GST audit reports
- Add multi-company support
