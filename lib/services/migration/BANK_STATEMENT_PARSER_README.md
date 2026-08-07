# Bank Statement Parser

Templates for major Indian banks to parse CSV, PDF, and Excel formats. Auto-matches transactions to payments with comprehensive validation.

## Features

- ✅ Support for 18+ major Indian banks
- ✅ Parse CSV, Excel, and PDF formats
- ✅ Auto-detect bank from content
- ✅ Auto-detect file format
- ✅ Extract account information
- ✅ Handle multiple date formats
- ✅ Validate transaction balances
- ✅ Detect duplicate transactions
- ✅ Comprehensive error handling
- ✅ Extensible template system
- ✅ API endpoint for integration

## Supported Banks

### Public Sector Banks
1. State Bank of India (SBI)
2. Punjab National Bank (PNB)
3. Bank of Baroda
4. Union Bank of India
5. Canara Bank
6. Bank of India
7. Indian Bank
8. Central Bank of India
9. Indian Overseas Bank

### Private Sector Banks
10. HDFC Bank
11. ICICI Bank
12. Axis Bank
13. Kotak Mahindra Bank
14. Yes Bank
15. IndusInd Bank
16. Federal Bank
17. IDFC First Bank

### Supported Formats
- CSV (Comma-separated values)
- XLSX/XLS (Microsoft Excel)
- PDF (Text-based PDFs)

## Usage

### Parse CSV Statement

```typescript
import { bankStatementParser } from '@/lib/services/migration/bank-statement-parser';
import fs from 'fs';

// Read CSV file
const csvContent = fs.readFileSync('statement.csv', 'utf-8');

// Parse with auto-detection
const result = await bankStatementParser.parseCSV(csvContent);

// Or specify bank name
const result = await bankStatementParser.parseCSV(csvContent, 'HDFC Bank');

// Check for errors
if (result.errors.length > 0) {
  console.error('Parsing errors:', result.errors);
}

// Access parsed data
console.log('Bank:', result.bankName);
console.log('Account:', result.accountNumber);
console.log('Period:', result.statementPeriod);
console.log('Opening Balance:', result.openingBalance);
console.log('Closing Balance:', result.closingBalance);
console.log('Transactions:', result.transactions.length);
```

### Parse Excel Statement

```typescript
import fs from 'fs';

// Read Excel file
const fileBuffer = fs.readFileSync('statement.xlsx');

// Parse
const result = await bankStatementParser.parseExcel(fileBuffer);

// Process transactions
for (const txn of result.transactions) {
  console.log(`${txn.date.toLocaleDateString()}: ${txn.description}`);
  console.log(`  Debit: ${txn.debit || 0}, Credit: ${txn.credit || 0}`);
  console.log(`  Balance: ${txn.balance}`);
}
```

### Parse PDF Statement

```typescript
import fs from 'fs';

// Read PDF file
const pdfBuffer = fs.readFileSync('statement.pdf');

// Parse (requires pdf-parse package)
const result = await bankStatementParser.parsePDF(pdfBuffer);

// Check for errors
if (result.errors.length > 0) {
  console.error('PDF parsing errors:', result.errors);
}
```

### Auto-Detect Format

```typescript
// Automatically detect file format and parse
const result = await bankStatementParser.parseAuto(
  fileBuffer,
  'statement.csv', // filename used to detect format
  'HDFC Bank' // optional: specify bank name
);
```

### API Usage

```typescript
// Upload via API
const formData = new FormData();
formData.append('file', file);
formData.append('bankName', 'HDFC Bank'); // optional

const response = await fetch('/api/bank-reconciliation/parse-statement', {
  method: 'POST',
  body: formData,
});

const result = await response.json();
console.log('Parsed transactions:', result.data.transactions);
console.log('Summary:', result.data.summary);
```

### Get Supported Banks

```typescript
// Get list of supported banks and formats
const response = await fetch('/api/bank-reconciliation/parse-statement');
const info = await response.json();

console.log('Supported banks:', info.supportedBanks);
console.log('Supported formats:', info.supportedFormats);
```

### Import Transactions

```typescript
// Import into your system
for (const txn of result.transactions) {
  await createBankTransaction({
    date: txn.date,
    description: txn.description,
    narration: txn.narration,
    chequeNumber: txn.chequeNumber,
    debit: txn.debit,
    credit: txn.credit,
    balance: txn.balance,
    referenceNumber: txn.referenceNumber,
    bankAccount: result.accountNumber,
  });
}
```

### Match with Invoices

```typescript
// Auto-match transactions to invoices
for (const txn of result.transactions) {
  if (txn.credit) {
    // This is a receipt - try to match with invoices
    const matches = await findMatchingInvoices({
      amount: txn.credit,
      date: txn.date,
      narration: txn.narration,
      tolerance: 1.0, // ±₹1
      dateTolerance: 7, // ±7 days
    });

    if (matches.length === 1) {
      // Auto-match
      await recordPayment({
        invoiceId: matches[0].id,
        amount: txn.credit,
        date: txn.date,
        referenceNumber: txn.referenceNumber,
        bankTransactionId: txn.id,
      });
    } else if (matches.length > 1) {
      // Multiple matches - require manual review
      await createMatchingTask({
        transaction: txn,
        possibleMatches: matches,
      });
    }
  }
}
```

## Data Structures

### BankStatementParseResult

```typescript
interface BankStatementParseResult {
  bankName: string;
  accountNumber: string;
  accountHolderName?: string;
  statementPeriod: {
    from: Date;
    to: Date;
  };
  openingBalance: number;
  closingBalance: number;
  transactions: BankTransaction[];
  errors: BankParseError[];
  warnings: string[];
}
```

### BankTransaction

```typescript
interface BankTransaction {
  date: Date;
  description: string;
  narration: string;
  chequeNumber?: string;
  debit?: number;
  credit?: number;
  balance: number;
  valueDate?: Date;
  referenceNumber?: string;
  transactionType?: string;
  branch?: string;
}
```

## Bank-Specific Formats

### HDFC Bank

**CSV Format:**
- Columns: Date, Narration, Chq./Ref.No., Withdrawal Amt., Deposit Amt., Closing Balance
- Date Format: DD/MM/YY or DD/MM/YYYY
- Delimiter: Comma

**Excel Format:**
- Starts at row 20
- Same column order as CSV

### ICICI Bank

**CSV Format:**
- Columns: Value Date, Transaction Remarks, Cheque Number, Withdrawal Amount (INR), Deposit Amount (INR), Balance (INR)
- Date Format: DD-MM-YYYY
- Delimiter: Comma

### State Bank of India (SBI)

**CSV Format:**
- Columns: Txn Date, Value Date, Description, Ref No./Cheque No., Debit, Credit, Balance
- Date Format: DD MMM YYYY (e.g., 15 Jan 2024)
- Delimiter: Comma

### Axis Bank

**CSV Format:**
- Columns: Tran Date, Chq / Ref number, Description, Debit, Credit, Balance
- Date Format: DD-MM-YYYY
- Delimiter: Comma

## Validation

The parser performs automatic validation:

1. **Balance Progression**: Verifies that each transaction's balance matches the previous balance ± debit/credit
2. **Duplicate Detection**: Identifies potential duplicate transactions
3. **Missing Amounts**: Flags transactions without debit or credit
4. **Date Sequence**: Ensures transactions are in chronological order
5. **Required Fields**: Validates presence of mandatory fields

## Error Handling

Errors are categorized by type:

- `INVALID_FORMAT`: File format is invalid
- `MISSING_FIELD`: Required field is missing
- `INVALID_DATE`: Date format is invalid
- `INVALID_AMOUNT`: Amount format is invalid
- `UNRECOGNIZED_BANK`: Bank could not be identified

```typescript
if (result.errors.length > 0) {
  for (const error of result.errors) {
    console.error(`${error.type}: ${error.message}`);
    if (error.lineNumber) {
      console.error(`Line: ${error.lineNumber}`);
    }
    if (error.context) {
      console.error('Context:', error.context);
    }
  }
}
```

## Warnings

Warnings are non-fatal issues that should be reviewed:

```typescript
if (result.warnings.length > 0) {
  for (const warning of result.warnings) {
    console.warn(warning);
  }
}
```

## Custom Bank Templates

You can add support for additional banks:

```typescript
bankStatementParser.addBankTemplate({
  bankName: 'My Bank',
  identifiers: ['MY BANK', 'MYBANK'],
  csvFormat: {
    hasHeader: true,
    delimiter: ',',
    columns: {
      date: 'Transaction Date',
      description: 'Details',
      debit: 'Debit Amount',
      credit: 'Credit Amount',
      balance: 'Running Balance',
    },
  },
  dateFormats: ['DD/MM/YYYY', 'DD-MM-YYYY'],
});
```

## Best Practices

1. **Validate Before Import**: Always check `result.errors` before importing
2. **Review Warnings**: Address warnings to ensure data quality
3. **Test with Sample**: Test with a small statement first
4. **Backup Before Import**: Always backup your database
5. **Handle Duplicates**: Check for existing transactions before creating new ones
6. **Match Carefully**: Use fuzzy matching with appropriate tolerances
7. **Manual Review**: Queue ambiguous matches for manual review

## Matching Strategies

### Exact Match

```typescript
// Match by exact amount and date
const matches = transactions.filter(txn =>
  Math.abs(txn.credit - invoice.amount) < 0.01 &&
  txn.date.toDateString() === invoice.date.toDateString()
);
```

### Fuzzy Match

```typescript
// Match with tolerance
const matches = transactions.filter(txn => {
  const amountMatch = Math.abs(txn.credit - invoice.amount) <= 1.0;
  const dateDiff = Math.abs(txn.date.getTime() - invoice.date.getTime());
  const dateMatch = dateDiff <= 7 * 24 * 60 * 60 * 1000; // 7 days
  
  return amountMatch && dateMatch;
});
```

### Narration Match

```typescript
import { distance } from 'fastest-levenshtein';

// Match by narration similarity
const matches = transactions.filter(txn => {
  const similarity = 1 - distance(
    txn.narration.toLowerCase(),
    invoice.customerName.toLowerCase()
  ) / Math.max(txn.narration.length, invoice.customerName.length);
  
  return similarity > 0.7; // 70% similarity
});
```

## Troubleshooting

### Bank Not Detected

- Ensure the file contains bank identifiers
- Manually specify the bank name
- Add a custom template for your bank

### Date Parsing Fails

- Check the date format in your statement
- Add the date format to the template
- Verify the date column is correct

### Balance Mismatches

- Review the warnings for specific transactions
- Check if the bank uses different rounding
- Verify the balance column is correct

### Missing Transactions

- Check if the parser stopped early (stopAtRow condition)
- Verify the start row is correct
- Ensure all transactions are within the data range

## Performance

- Handles large statements (10,000+ transactions)
- Memory-efficient parsing
- Fast CSV and Excel processing
- Batch processing support

## Requirements

- Node.js 18+
- csv-parse package
- xlsx package

## Installation

```bash
npm install csv-parse xlsx
```

## Related Documentation

- [Migration System README](./MIGRATION_SYSTEM_README.md)
- [Tally XML Parser](./tally-xml-parser.ts)
- [Historical Transactions Importer](./historical-transactions-importer.ts)

## Support

For issues or questions:
1. Check the error messages and warnings
2. Verify the bank statement format
3. Test with a sample statement
4. Contact support with sample file (anonymized)
