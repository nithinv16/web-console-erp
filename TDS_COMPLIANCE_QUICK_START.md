# TDS Compliance System - Quick Start Guide

## Overview

The TDS (Tax Deducted at Source) Compliance System automates TDS calculation, return generation, and compliance management for Indian businesses. This guide will help you get started quickly.

## Quick Setup

### 1. Import the TDS Engine

```typescript
import { TDSEngine } from '@/lib/services/ai/tds-engine';

const tdsEngine = new TDSEngine();
```

### 2. Calculate TDS for a Payment

```typescript
// Example: Contractor payment
const tdsTransaction = await tdsEngine.calculateTDS({
  paymentType: 'contractor',
  amount: 50000,
  deducteePAN: 'ABCDE1234F',
  deducteeName: 'ABC Contractors',
  paymentDate: new Date(),
  deducteeType: 'company', // 'individual', 'huf', 'company', 'firm'
});

console.log(`TDS Amount: ₹${tdsTransaction.tdsAmount}`);
console.log(`Section: ${tdsTransaction.sectionCode}`);
console.log(`Rate: ${(tdsTransaction.tdsRate * 100).toFixed(2)}%`);
```

### 3. Validate PAN

```typescript
const panValidation = await tdsEngine.validatePAN('ABCDE1234F');

if (!panValidation.valid) {
  console.warn('Invalid PAN - TDS will be deducted at higher rate');
}
```

## Common Use Cases

### Use Case 1: Professional Fees Payment

```typescript
// Paying a consultant ₹75,000
const tds = await tdsEngine.calculateTDS({
  paymentType: 'professional_fees',
  amount: 75000,
  deducteePAN: 'XYZAB1234C',
  deducteeName: 'John Consultant',
  paymentDate: new Date(),
  feeType: 'professional', // or 'technical'
});

// Result: Section 194J, 10% rate, TDS = ₹7,500
```

### Use Case 2: Rent Payment

```typescript
// Paying office rent ₹30,000/month
const tds = await tdsEngine.calculateTDS({
  paymentType: 'rent',
  amount: 30000,
  deducteePAN: 'PQRST5678D',
  deducteeName: 'Property Owner',
  paymentDate: new Date(),
  rentType: 'land_building', // or 'plant_machinery'
});

// Result: Section 194I, 2% rate for land/building, TDS = ₹600
```

### Use Case 3: Commission Payment

```typescript
// Paying sales commission ₹25,000
const tds = await tdsEngine.calculateTDS({
  paymentType: 'commission',
  amount: 25000,
  deducteePAN: 'LMNOP9012E',
  deducteeName: 'Sales Agent',
  paymentDate: new Date(),
});

// Result: Section 194H, 5% rate, TDS = ₹1,250
```

## Quarterly Returns

### Generate Form 26Q (Non-Salary)

```typescript
// Generate for Q1 (Apr-Jun) of FY 2024-25
const form26Q = await tdsEngine.generateForm26Q(
  1, // Quarter
  '2024-2025', // Financial Year
  {
    tan: 'MUMB12345D',
    name: 'Your Company Name',
    pan: 'AABCA1234B',
  }
);

// Export for filing
const jsonData = await tdsEngine.exportTDSData(1, '2024-2025', 'json');
const csvData = await tdsEngine.exportTDSData(1, '2024-2025', 'csv');
```

### Generate Form 24Q (Salary)

```typescript
// Generate for Q2 (Jul-Sep) of FY 2024-25
const form24Q = await tdsEngine.generateForm24Q(
  2, // Quarter
  '2024-2025',
  {
    tan: 'MUMB12345D',
    name: 'Your Company Name',
    pan: 'AABCA1234B',
  }
);

console.log(`Total Salary TDS: ₹${form24Q.totalTDSAmount}`);
console.log(`Employees: ${form24Q.employees.length}`);
```

## TDS Certificates

### Generate Form 16A for Deductee

```typescript
// Generate certificate for a vendor
const form16A = await tdsEngine.generateForm16A(
  'ABCDE1234F', // Deductee PAN
  '2024-2025', // Financial Year
  {
    tan: 'MUMB12345D',
    name: 'Your Company Name',
  }
);

console.log(`Certificate Number: ${form16A.certificateNumber}`);
console.log(`Total TDS: ₹${form16A.totalTDSAmount}`);
```

## Reconciliation

### Reconcile with Form 26AS

```typescript
// Reconcile TDS records with Form 26AS
const reconciliation = await tdsEngine.reconcileForm26AS(
  'ABCDE1234F', // Your company PAN
  '2024-2025', // Financial Year
  1 // Quarter (optional)
);

// Check for discrepancies
if (reconciliation.discrepancies.length > 0) {
  console.log('Discrepancies found:');
  reconciliation.discrepancies.forEach(d => {
    console.log(`- ${d.type}: ${d.deducteeName}`);
    if (d.severity === 'high') {
      console.log('  ⚠️ High severity - requires immediate attention');
    }
  });
}

// Summary
console.log(`Our TDS: ₹${reconciliation.summary.ourTDS}`);
console.log(`26AS TDS: ₹${reconciliation.summary.form26ASTDS}`);
console.log(`Difference: ₹${reconciliation.summary.difference}`);
```

## Payment Reminders

### Get TDS Payment Due Dates

```typescript
// Check for upcoming TDS payments
const reminders = await tdsEngine.getTDSPaymentReminders();

reminders.forEach(reminder => {
  console.log(`📅 TDS Payment Due: ${reminder.dueDate.toDateString()}`);
  console.log(`   Amount: ₹${reminder.amount}`);
  console.log(`   Quarter: Q${reminder.quarter}, FY: ${reminder.financialYear}`);
});
```

## TDS Rates Reference

| Section | Payment Type | Rate | Threshold | Notes |
|---------|-------------|------|-----------|-------|
| 194C | Contractor | 1-2% | ₹30,000 | 1% for individuals, 2% for companies |
| 194J | Professional Fees | 10% | ₹30,000 | Professional services |
| 194J | Technical Fees | 2% | ₹30,000 | Technical services |
| 194H | Commission | 5% | ₹15,000 | Sales commission, brokerage |
| 194I | Rent (Land/Building) | 2% | ₹2,40,000 | Office/shop rent |
| 194I | Rent (Plant/Machinery) | 10% | ₹2,40,000 | Equipment rent |
| 194A | Interest | 10% | ₹40,000 | Bank interest, deposits |

## Important Dates

### TDS Payment Due Dates
- **Q1 (Apr-Jun)**: Due by July 7
- **Q2 (Jul-Sep)**: Due by October 7
- **Q3 (Oct-Dec)**: Due by January 7
- **Q4 (Jan-Mar)**: Due by April 7

### TDS Return Filing Dates
- Same as payment due dates (7th of month following quarter end)

### Form 16A Issuance
- Within 15 days of filing quarterly return

## Common Scenarios

### Scenario 1: Below Threshold Payment

```typescript
// Payment of ₹20,000 to contractor (below ₹30,000 threshold)
const tds = await tdsEngine.calculateTDS({
  paymentType: 'contractor',
  amount: 20000,
  deducteePAN: 'ABCDE1234F',
  deducteeName: 'Small Contractor',
  paymentDate: new Date(),
});

console.log(tds.applicable); // false
console.log(tds.reason); // "Amount ₹20000 is below threshold ₹30000"
```

### Scenario 2: Aggregate Threshold

```typescript
// Multiple payments to same contractor in FY
// Payment 1: ₹25,000 (below threshold, no TDS)
// Payment 2: ₹25,000 (below threshold, no TDS)
// Payment 3: ₹60,000 (aggregate exceeds ₹100,000, TDS applicable)

const tds3 = await tdsEngine.calculateTDS({
  paymentType: 'contractor',
  amount: 60000,
  deducteePAN: 'ABCDE1234F',
  deducteeName: 'Contractor',
  paymentDate: new Date(),
});

console.log(tds3.applicable); // true (aggregate threshold exceeded)
```

### Scenario 3: Invalid PAN

```typescript
// Payment with invalid PAN
const panValidation = await tdsEngine.validatePAN('INVALID123');

if (!panValidation.valid) {
  // TDS will be deducted at 20% instead of normal rate
  console.log('⚠️ Invalid PAN - Higher TDS rate applicable');
}
```

## Integration with UI

### React Component Example

```typescript
'use client';

import { useState } from 'react';
import { TDSEngine } from '@/lib/services/ai/tds-engine';

export default function TDSCalculator() {
  const [amount, setAmount] = useState('');
  const [pan, setPan] = useState('');
  const [tdsAmount, setTdsAmount] = useState<number | null>(null);

  const calculateTDS = async () => {
    const tdsEngine = new TDSEngine();
    const result = await tdsEngine.calculateTDS({
      paymentType: 'professional_fees',
      amount: parseFloat(amount),
      deducteePAN: pan,
      deducteeName: 'Vendor',
      paymentDate: new Date(),
    });
    
    setTdsAmount(result.tdsAmount);
  };

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">TDS Calculator</h2>
      
      <div className="space-y-4">
        <div>
          <label>Amount</label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="border p-2 rounded w-full"
          />
        </div>
        
        <div>
          <label>Deductee PAN</label>
          <input
            type="text"
            value={pan}
            onChange={(e) => setPan(e.target.value)}
            className="border p-2 rounded w-full"
          />
        </div>
        
        <button
          onClick={calculateTDS}
          className="bg-blue-500 text-white px-4 py-2 rounded"
        >
          Calculate TDS
        </button>
        
        {tdsAmount !== null && (
          <div className="mt-4 p-4 bg-green-100 rounded">
            <p className="font-bold">TDS Amount: ₹{tdsAmount}</p>
          </div>
        )}
      </div>
    </div>
  );
}
```

## Troubleshooting

### Issue: TDS not calculated despite amount exceeding threshold

**Solution**: Check if aggregate threshold applies. For sections like 194C, both single payment (₹30,000) and aggregate (₹1,00,000) thresholds must be considered.

### Issue: Invalid PAN error

**Solution**: Verify PAN format (5 letters, 4 digits, 1 letter). Use the validatePAN method to check before processing.

### Issue: Wrong TDS rate applied

**Solution**: Ensure correct deductee type is specified. Rates differ for individuals vs companies (e.g., 194C: 1% for individuals, 2% for companies).

### Issue: Form 26AS reconciliation shows discrepancies

**Solution**: 
1. Check if TDS was deposited on time
2. Verify challan details are correct
3. Ensure PAN is correct in all records
4. Wait for TRACES to update (can take 7-10 days)

## Best Practices

1. ✅ **Validate PAN** before every TDS transaction
2. ✅ **Track aggregate payments** for applicable sections
3. ✅ **Generate returns quarterly** - don't wait until last minute
4. ✅ **Reconcile monthly** with Form 26AS
5. ✅ **Set up reminders** for payment due dates
6. ✅ **Maintain documentation** - challans, certificates, returns
7. ✅ **Export data regularly** for backup
8. ✅ **Review discrepancies** immediately

## Next Steps

1. **Set up database tables** for TDS transactions
2. **Create API endpoints** for TDS operations
3. **Build UI components** for TDS management
4. **Configure payment reminders** and notifications
5. **Integrate with accounting** module
6. **Set up automated reconciliation** with Form 26AS

## Support

For detailed documentation, see:
- [TDS Engine README](./lib/services/ai/TDS_ENGINE_README.md)
- [Requirements Document](./.kiro/specs/ai-integration/requirements.md)
- [Design Document](./.kiro/specs/ai-integration/design.md)

## References

- [Income Tax Department](https://www.incometax.gov.in)
- [TDS Rates](https://www.incometax.gov.in/iec/foportal/help/tds-rates)
- [TRACES Portal](https://www.tdscpc.gov.in)
- [TIN-NSDL](https://www.tin-nsdl.com)
