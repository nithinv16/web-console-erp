# TDS Engine - Comprehensive TDS Calculation and Compliance System

## Overview

The TDS (Tax Deducted at Source) Engine provides complete automation for TDS calculation, return generation, and compliance management for Indian businesses. It handles all aspects of TDS from automatic detection of applicability to filing returns with the income tax department.

## Features

### 1. Automatic TDS Calculation (Requirement 7.1, 7.2)
- **Auto-detect TDS applicability** based on payment type and amount thresholds
- **Calculate TDS** at applicable rates based on section codes (192, 194C, 194J, etc.)
- **Check thresholds automatically** including single payment and aggregate limits
- **Support for all major TDS sections** covering salary, professional fees, contractor payments, rent, commission, etc.
- **Intelligent rate adjustment** based on deductee type (individual, company, HUF)

### 2. TDS Return Generation (Requirement 7.3, 7.4)
- **Form 26Q generation** for non-salary TDS (quarterly)
- **Form 24Q generation** for salary TDS (quarterly)
- **Form 16A generation** for TDS certificates to deductees
- **Export in multiple formats** (JSON, CSV, XML) for filing

### 3. PAN Validation System (Requirement 7.5)
- **Real-time PAN validation** with income tax portal integration
- **Caching mechanism** to avoid repeated API calls (24-hour cache)
- **Format validation** using regex pattern
- **Alert for invalid PANs** with automatic flagging

### 4. Form 26AS Reconciliation (Requirement 7.6)
- **Fetch Form 26AS data** from income tax portal
- **Reconcile with TDS records** to identify discrepancies
- **Identify mismatches** (missing entries, amount differences, date mismatches)
- **Generate reconciliation reports** with severity levels

## TDS Sections Supported

| Section | Description | Rate | Threshold | Payment Type |
|---------|-------------|------|-----------|--------------|
| 192 | Salary | Slab-based | ₹2,50,000 | Salary |
| 194A | Interest (other than securities) | 10% | ₹40,000 | Interest |
| 194C | Contractor payments | 1-2% | ₹30,000 | Contractor |
| 194H | Commission/Brokerage | 5% | ₹15,000 | Commission |
| 194I | Rent | 2-10% | ₹2,40,000 | Rent |
| 194J | Professional/Technical fees | 2-10% | ₹30,000 | Professional |
| 194B | Lottery/Crossword | 30% | ₹10,000 | Lottery |
| 194D | Insurance commission | 5% | ₹15,000 | Insurance |

## Usage Examples

### 1. Calculate TDS for a Payment

```typescript
import { TDSEngine } from '@/lib/services/ai/tds-engine';

const tdsEngine = new TDSEngine();

// Calculate TDS for contractor payment
const tdsTransaction = await tdsEngine.calculateTDS({
  paymentType: 'contractor',
  amount: 50000,
  deducteePAN: 'ABCDE1234F',
  deducteeName: 'ABC Contractors',
  deducteeAddress: '123 Main St, Mumbai',
  paymentDate: new Date('2024-06-15'),
  deducteeType: 'company', // Will use 2% rate instead of 1%
});

console.log('TDS Amount:', tdsTransaction.tdsAmount); // ₹1,000 (2% of ₹50,000)
console.log('Section Code:', tdsTransaction.sectionCode); // 194C
console.log('Applicable:', tdsTransaction.applicable); // true
```

### 2. Validate PAN

```typescript
const panValidation = await tdsEngine.validatePAN('ABCDE1234F');

if (panValidation.valid) {
  console.log('PAN is valid');
  console.log('Name:', panValidation.name);
  console.log('Status:', panValidation.status);
} else {
  console.log('Invalid PAN - TDS will be deducted at higher rate');
}
```

### 3. Generate Form 26Q (Non-Salary TDS Return)

```typescript
const form26Q = await tdsEngine.generateForm26Q(
  1, // Quarter 1 (Apr-Jun)
  '2024-2025', // Financial Year
  {
    tan: 'MUMB12345D',
    name: 'ABC Company Pvt Ltd',
    pan: 'AABCA1234B',
  }
);

console.log('Total TDS:', form26Q.totalTDSAmount);
console.log('Transactions:', form26Q.transactions.length);
```

### 4. Generate Form 24Q (Salary TDS Return)

```typescript
const form24Q = await tdsEngine.generateForm24Q(
  2, // Quarter 2 (Jul-Sep)
  '2024-2025',
  {
    tan: 'MUMB12345D',
    name: 'ABC Company Pvt Ltd',
    pan: 'AABCA1234B',
  }
);

console.log('Total Salary TDS:', form24Q.totalTDSAmount);
console.log('Employees:', form24Q.employees.length);
```

### 5. Generate Form 16A (TDS Certificate)

```typescript
const form16A = await tdsEngine.generateForm16A(
  'ABCDE1234F', // Deductee PAN
  '2024-2025', // Financial Year
  {
    tan: 'MUMB12345D',
    name: 'ABC Company Pvt Ltd',
  }
);

console.log('Certificate Number:', form16A.certificateNumber);
console.log('Total TDS:', form16A.totalTDSAmount);
```

### 6. Reconcile with Form 26AS

```typescript
const reconciliation = await tdsEngine.reconcileForm26AS(
  'ABCDE1234F', // PAN
  '2024-2025', // Financial Year
  1 // Quarter (optional)
);

console.log('Matched Records:', reconciliation.matchedRecords);
console.log('Discrepancies:', reconciliation.discrepancies.length);
console.log('Difference:', reconciliation.summary.difference);

// Check for specific discrepancies
reconciliation.discrepancies.forEach(d => {
  if (d.type === 'missing_in_26as') {
    console.log(`Missing in 26AS: ${d.deducteeName} - ₹${d.ourAmount}`);
  } else if (d.type === 'amount_mismatch') {
    console.log(`Amount mismatch: ${d.deducteeName}`);
    console.log(`Our amount: ₹${d.ourAmount}, 26AS amount: ₹${d.form26ASAmount}`);
  }
});
```

### 7. Get TDS Payment Reminders

```typescript
const reminders = await tdsEngine.getTDSPaymentReminders();

reminders.forEach(reminder => {
  console.log(`TDS payment due on ${reminder.dueDate.toDateString()}`);
  console.log(`Amount: ₹${reminder.amount}`);
  console.log(`Quarter: ${reminder.quarter}, FY: ${reminder.financialYear}`);
});
```

### 8. Export TDS Data for Filing

```typescript
// Export as JSON
const jsonData = await tdsEngine.exportTDSData(1, '2024-2025', 'json');

// Export as CSV
const csvData = await tdsEngine.exportTDSData(1, '2024-2025', 'csv');

// Export as XML
const xmlData = await tdsEngine.exportTDSData(1, '2024-2025', 'xml');
```

### 9. Check for Invalid PANs

```typescript
const transactions = [
  // ... array of TDS transactions
];

const invalidPANs = await tdsEngine.alertInvalidPANs(transactions);

if (invalidPANs.length > 0) {
  console.log('Invalid PANs detected:', invalidPANs);
  // Send alerts to admin
}
```

## TDS Calculation Logic

### Threshold Checking

1. **Single Payment Threshold**: Checks if individual payment exceeds threshold
2. **Aggregate Threshold**: For applicable sections (194C, 194H, 194I, 194J, 194A, 194D), checks cumulative payments in FY
3. **Example for 194C (Contractor)**:
   - Single payment threshold: ₹30,000
   - Aggregate threshold: ₹1,00,000
   - TDS applicable if either threshold is exceeded

### Rate Determination

Rates vary based on:
- **Section code** (primary determinant)
- **Deductee type** (individual/HUF vs company/firm)
- **Payment specifics** (e.g., rent for land/building vs plant/machinery)

### Financial Year and Quarter Calculation

- **Financial Year**: April to March (e.g., 2024-2025 = Apr 2024 to Mar 2025)
- **Quarters**:
  - Q1: April - June
  - Q2: July - September
  - Q3: October - December
  - Q4: January - March

### TDS Payment Due Dates

TDS must be deposited by the 7th of the month following the quarter end:
- Q1 (Apr-Jun): Due by July 7
- Q2 (Jul-Sep): Due by October 7
- Q3 (Oct-Dec): Due by January 7
- Q4 (Jan-Mar): Due by April 7

## Integration with ERP System

### Database Schema

The TDS engine expects the following tables (created by migration):

```sql
-- TDS transactions table
CREATE TABLE tds_transactions (
  id UUID PRIMARY KEY,
  transaction_id VARCHAR(100) UNIQUE,
  payment_type VARCHAR(50),
  amount DECIMAL(15, 2),
  tds_rate DECIMAL(5, 4),
  tds_amount DECIMAL(15, 2),
  section_code VARCHAR(10),
  deductee_pan VARCHAR(10),
  deductee_name VARCHAR(200),
  deductee_address TEXT,
  payment_date DATE,
  challan_number VARCHAR(50),
  challan_date DATE,
  bank_name VARCHAR(200),
  bsr_code VARCHAR(10),
  financial_year VARCHAR(10),
  quarter INTEGER,
  applicable BOOLEAN,
  reason TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- PAN validation cache
CREATE TABLE pan_validations (
  pan VARCHAR(10) PRIMARY KEY,
  valid BOOLEAN,
  name VARCHAR(200),
  status VARCHAR(20),
  last_validated TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Form 26AS data
CREATE TABLE form_26as_entries (
  id UUID PRIMARY KEY,
  pan VARCHAR(10),
  financial_year VARCHAR(10),
  deductor_tan VARCHAR(10),
  deductor_name VARCHAR(200),
  section_code VARCHAR(10),
  transaction_date DATE,
  credit_date DATE,
  amount DECIMAL(15, 2),
  tds_amount DECIMAL(15, 2),
  status VARCHAR(20),
  created_at TIMESTAMP DEFAULT NOW()
);
```

### API Endpoints

Create API routes for TDS operations:

```typescript
// app/api/tds/calculate/route.ts
export async function POST(request: Request) {
  const payment = await request.json();
  const tdsEngine = new TDSEngine();
  const transaction = await tdsEngine.calculateTDS(payment);
  return Response.json(transaction);
}

// app/api/tds/validate-pan/route.ts
export async function POST(request: Request) {
  const { pan } = await request.json();
  const tdsEngine = new TDSEngine();
  const validation = await tdsEngine.validatePAN(pan);
  return Response.json(validation);
}

// app/api/tds/form-26q/route.ts
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const quarter = parseInt(searchParams.get('quarter') || '1');
  const fy = searchParams.get('fy') || '2024-2025';
  
  const tdsEngine = new TDSEngine();
  const form26Q = await tdsEngine.generateForm26Q(quarter, fy, {
    tan: 'COMPANY_TAN',
    name: 'Company Name',
    pan: 'COMPANY_PAN',
  });
  
  return Response.json(form26Q);
}
```

## Error Handling

The TDS engine includes comprehensive error handling:

```typescript
try {
  const transaction = await tdsEngine.calculateTDS(payment);
} catch (error) {
  if (error.message.includes('Invalid PAN')) {
    // Handle invalid PAN
  } else if (error.message.includes('threshold')) {
    // Handle threshold issues
  } else {
    // Handle other errors
  }
}
```

## Testing

```typescript
import { TDSEngine } from '@/lib/services/ai/tds-engine';

describe('TDS Engine', () => {
  let tdsEngine: TDSEngine;

  beforeEach(() => {
    tdsEngine = new TDSEngine();
  });

  test('should calculate TDS for contractor payment', async () => {
    const transaction = await tdsEngine.calculateTDS({
      paymentType: 'contractor',
      amount: 50000,
      deducteePAN: 'ABCDE1234F',
      deducteeName: 'Test Contractor',
      paymentDate: new Date(),
      deducteeType: 'individual',
    });

    expect(transaction.applicable).toBe(true);
    expect(transaction.sectionCode).toBe('194C');
    expect(transaction.tdsRate).toBe(0.01); // 1% for individuals
    expect(transaction.tdsAmount).toBe(500); // 1% of 50000
  });

  test('should not apply TDS below threshold', async () => {
    const transaction = await tdsEngine.calculateTDS({
      paymentType: 'contractor',
      amount: 25000, // Below ₹30,000 threshold
      deducteePAN: 'ABCDE1234F',
      deducteeName: 'Test Contractor',
      paymentDate: new Date(),
    });

    expect(transaction.applicable).toBe(false);
    expect(transaction.reason).toContain('below threshold');
  });

  test('should validate PAN format', async () => {
    const validation = await tdsEngine.validatePAN('ABCDE1234F');
    expect(validation.valid).toBe(true);

    const invalidValidation = await tdsEngine.validatePAN('INVALID');
    expect(invalidValidation.valid).toBe(false);
  });
});
```

## Best Practices

1. **Always validate PAN** before processing TDS transactions
2. **Check aggregate thresholds** for applicable sections
3. **Generate returns quarterly** to avoid last-minute rush
4. **Reconcile with Form 26AS** regularly to catch discrepancies early
5. **Set up payment reminders** 7 days before due dates
6. **Maintain proper documentation** including challans and certificates
7. **Cache PAN validations** to reduce API calls
8. **Export data regularly** for backup and audit purposes

## Compliance Notes

- TDS must be deposited by the 7th of the following month
- Returns must be filed quarterly
- Form 16A must be issued within 15 days of filing return
- Late filing attracts penalty of ₹200 per day
- Non-deduction or late deduction attracts interest at 1% per month
- Invalid PAN attracts TDS at higher rate (20% instead of normal rate)

## Future Enhancements

- [ ] Integration with income tax portal for automatic filing
- [ ] Bulk PAN validation
- [ ] TDS certificate generation in PDF format
- [ ] Email notifications for due dates
- [ ] Dashboard for TDS analytics
- [ ] Support for TCS (Tax Collected at Source)
- [ ] Integration with accounting software (Tally, QuickBooks)

## Support

For issues or questions:
- Check the error logs in the console
- Verify PAN format and validity
- Ensure payment amounts are correct
- Check financial year and quarter calculations
- Review threshold configurations

## References

- [Income Tax Act - TDS Sections](https://www.incometax.gov.in)
- [TDS Rates Chart](https://www.incometax.gov.in/iec/foportal/help/tds-rates)
- [Form 26Q Filing](https://www.tin-nsdl.com)
- [Form 24Q Filing](https://www.tin-nsdl.com)
