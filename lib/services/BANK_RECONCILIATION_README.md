# Bank Reconciliation Module

## Overview

The Bank Reconciliation module provides comprehensive functionality for reconciling bank statements with book transactions (journal entries). It supports importing bank statements from CSV and Excel files, automatic transaction matching, manual reconciliation, and detailed reconciliation reports.

**Requirements:** 8.7

## Features

### 1. Bank Account Management
- Create and manage multiple bank accounts per company
- Link bank accounts to chart of accounts
- Track current balance and last reconciled date
- Support for multiple currencies

### 2. Bank Statement Import
- **CSV Import**: Parse CSV files with bank transactions
- **Excel Import**: Parse Excel files (.xlsx, .xls) with bank transactions
- Automatic calculation of statement totals
- Validation of imported data
- Track import history with file names and timestamps

### 3. Automatic Transaction Matching
- Intelligent matching algorithm based on:
  - Exact amount matching (50% confidence)
  - Date proximity (up to 30% confidence)
  - Reference number matching (20% confidence)
- Confidence scoring for suggested matches
- Match reasons explanation

### 4. Manual Reconciliation Interface
- View unmatched bank transactions
- View unmatched book transactions (journal entries)
- Match transactions manually
- Unmatch incorrectly matched transactions
- Track reconciliation progress

### 5. Reconciliation Reports
- Reconciliation summary with key metrics
- Matched transactions list
- Unmatched bank transactions list
- Unmatched book transactions list
- Difference calculation
- Reconciliation history

## Database Schema

### Tables

#### bank_accounts
Stores bank account information for companies.

```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key to companies)
- account_id: UUID (Foreign Key to chart_of_accounts)
- bank_name: VARCHAR(255)
- account_number: VARCHAR(50)
- account_holder_name: VARCHAR(255)
- branch: VARCHAR(255)
- ifsc_code: VARCHAR(20)
- currency: VARCHAR(3)
- opening_balance: DECIMAL(15, 2)
- current_balance: DECIMAL(15, 2)
- last_reconciled_date: DATE
- last_reconciled_balance: DECIMAL(15, 2)
- status: VARCHAR(20) - 'active' or 'inactive'
```

#### bank_statements
Stores imported bank statements.

```sql
- id: UUID (Primary Key)
- bank_account_id: UUID (Foreign Key to bank_accounts)
- statement_date: DATE
- opening_balance: DECIMAL(15, 2)
- closing_balance: DECIMAL(15, 2)
- total_debits: DECIMAL(15, 2)
- total_credits: DECIMAL(15, 2)
- transaction_count: INTEGER
- imported_by: UUID (Foreign Key to auth.users)
- imported_at: TIMESTAMP
- file_name: VARCHAR(255)
```

#### bank_transactions
Stores individual transactions from bank statements.

```sql
- id: UUID (Primary Key)
- bank_statement_id: UUID (Foreign Key to bank_statements)
- bank_account_id: UUID (Foreign Key to bank_accounts)
- transaction_date: DATE
- value_date: DATE
- description: TEXT
- reference_number: VARCHAR(100)
- debit_amount: DECIMAL(15, 2)
- credit_amount: DECIMAL(15, 2)
- balance: DECIMAL(15, 2)
- transaction_type: VARCHAR(50)
- cheque_number: VARCHAR(50)
- matched: BOOLEAN
- matched_journal_entry_id: UUID (Foreign Key to journal_entries)
- matched_by: UUID (Foreign Key to auth.users)
- matched_at: TIMESTAMP
- reconciliation_id: UUID
```

#### reconciliations
Stores bank reconciliation records.

```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key to companies)
- bank_account_id: UUID (Foreign Key to bank_accounts)
- reconciliation_date: DATE
- statement_opening_balance: DECIMAL(15, 2)
- statement_closing_balance: DECIMAL(15, 2)
- book_opening_balance: DECIMAL(15, 2)
- book_closing_balance: DECIMAL(15, 2)
- matched_transactions_count: INTEGER
- unmatched_bank_transactions_count: INTEGER
- unmatched_book_transactions_count: INTEGER
- difference: DECIMAL(15, 2)
- status: VARCHAR(20) - 'in_progress', 'completed', or 'cancelled'
- reconciled_by: UUID (Foreign Key to auth.users)
- completed_at: TIMESTAMP
- notes: TEXT
```

## Service API

### BankReconciliationService

#### Bank Account Operations

```typescript
// Get all bank accounts for a company
getBankAccounts(companyId: string, filters?: { status?: string })

// Get a single bank account
getBankAccountById(accountId: string)

// Create a new bank account
createBankAccount(input: Omit<BankAccount, 'id' | 'created_at' | 'updated_at'>)

// Update a bank account
updateBankAccount(accountId: string, updates: Partial<BankAccount>)
```

#### Statement Import Operations

```typescript
// Parse CSV bank statement
parseCsvStatement(csvContent: string): ImportedTransaction[]

// Parse Excel bank statement
parseExcelStatement(fileBuffer: ArrayBuffer): ImportedTransaction[]

// Import bank statement
importBankStatement(
  bankAccountId: string,
  transactions: ImportedTransaction[],
  statementDate: string,
  userId: string,
  fileName?: string
)
```

#### Transaction Matching Operations

```typescript
// Get bank transactions for a statement
getBankTransactions(statementId: string, filters?: { matched?: boolean })

// Get unmatched book transactions
getUnmatchedBookTransactions(
  companyId: string,
  bankAccountId: string,
  fromDate: string,
  toDate: string
)

// Suggest matches for a bank transaction
suggestMatches(bankTransactionId: string): MatchSuggestion[]

// Match a bank transaction with a journal entry
matchTransaction(
  bankTransactionId: string,
  journalEntryId: string,
  userId: string
)

// Unmatch a bank transaction
unmatchTransaction(bankTransactionId: string)
```

#### Reconciliation Operations

```typescript
// Create a reconciliation
createReconciliation(
  bankAccountId: string,
  reconciliationDate: string,
  userId: string
)

// Complete a reconciliation
completeReconciliation(reconciliationId: string, notes?: string)

// Get reconciliation report
getReconciliationReport(reconciliationId: string)
```

## Usage Examples

### 1. Import Bank Statement

```typescript
import { bankReconciliationService } from '@/lib/services/bank-reconciliation';

// Read file
const file = event.target.files[0];
const fileBuffer = await file.arrayBuffer();

// Parse based on file type
let transactions;
if (file.name.endsWith('.csv')) {
  const text = new TextDecoder().decode(fileBuffer);
  transactions = bankReconciliationService.parseCsvStatement(text);
} else {
  transactions = bankReconciliationService.parseExcelStatement(fileBuffer);
}

// Import statement
const { data, error } = await bankReconciliationService.importBankStatement(
  bankAccountId,
  transactions,
  '2024-01-31',
  userId,
  file.name
);
```

### 2. Match Transactions

```typescript
// Get match suggestions
const { data: suggestions } = await bankReconciliationService.suggestMatches(
  bankTransactionId
);

// Match with highest confidence suggestion
if (suggestions && suggestions.length > 0) {
  const bestMatch = suggestions[0];
  await bankReconciliationService.matchTransaction(
    bankTransactionId,
    bestMatch.journal_entry.id,
    userId
  );
}
```

### 3. Complete Reconciliation

```typescript
// Create reconciliation
const { data: reconciliation } = await bankReconciliationService.createReconciliation(
  bankAccountId,
  '2024-01-31',
  userId
);

// ... match transactions ...

// Complete reconciliation
await bankReconciliationService.completeReconciliation(
  reconciliation.id,
  'All transactions reconciled successfully'
);
```

## Expected File Format

### CSV Format
```csv
Date,Description,Reference,Debit,Credit,Balance,Cheque Number
2024-01-01,Opening Balance,,,0,10000,
2024-01-05,Payment Received,INV-001,0,5000,15000,
2024-01-10,Supplier Payment,PO-123,3000,0,12000,CHQ-001
```

### Excel Format
Same columns as CSV, with first row as header.

## Matching Algorithm

The automatic matching algorithm uses the following criteria:

1. **Amount Matching (50% confidence)**
   - Exact match between bank transaction amount and journal entry amount

2. **Date Proximity (up to 30% confidence)**
   - Same date: 30% confidence
   - Within 3 days: 15% confidence
   - Within 7 days: Considered for matching

3. **Reference Matching (20% confidence)**
   - Bank transaction reference contains journal entry reference

**Minimum Confidence Threshold:** 50%

Transactions with confidence >= 50% are suggested as potential matches.

## Security

- Row Level Security (RLS) enabled on all tables
- Users can only access bank accounts for their company
- All operations are audited with user ID and timestamp
- Matched transactions cannot be modified without unmatching first

## Database Functions

### update_bank_account_balance()
Automatically updates bank account balance when transactions are added/modified.

### update_reconciliation_counts()
Automatically updates reconciliation statistics when transactions are matched.

### get_reconciliation_summary(reconciliation_id)
Returns comprehensive summary of a reconciliation including:
- Total bank transactions
- Total book transactions
- Matched count
- Unmatched counts
- Total difference

## Best Practices

1. **Regular Reconciliation**: Reconcile bank accounts monthly
2. **Timely Import**: Import bank statements as soon as they're available
3. **Review Matches**: Always review automatic matches before completing reconciliation
4. **Document Differences**: Add notes explaining any unreconciled differences
5. **Archive Statements**: Keep original bank statement files for audit purposes

## Troubleshooting

### Import Fails
- Check file format matches expected structure
- Ensure dates are in valid format
- Verify amounts are numeric values
- Check for special characters in descriptions

### No Match Suggestions
- Verify journal entries are posted (not draft)
- Check date range is appropriate
- Ensure amounts match exactly
- Verify bank account is linked to correct chart of accounts

### Reconciliation Difference
- Review unmatched bank transactions
- Check for timing differences (transactions in transit)
- Verify all journal entries are posted
- Look for duplicate entries

## Future Enhancements

- Support for multiple currencies in reconciliation
- Bank feed integration (automatic import)
- Machine learning for improved matching
- Bulk matching operations
- Reconciliation templates
- Advanced filtering and search
- Export reconciliation reports to PDF/Excel

## Related Modules

- **Chart of Accounts**: Bank accounts must be linked to accounts
- **Journal Entries**: Book transactions come from journal entries
- **Accounting Service**: Integration with general ledger

## Support

For issues or questions about the Bank Reconciliation module, please refer to:
- Database migration: `sql/bank_reconciliation_migration.sql`
- Service implementation: `lib/services/bank-reconciliation.ts`
- UI implementation: `app/finance/bank-reconciliation/page.tsx`
