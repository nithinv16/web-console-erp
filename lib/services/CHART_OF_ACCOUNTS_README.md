# Chart of Accounts Module

## Overview

The Chart of Accounts module provides comprehensive financial accounting capabilities for managing the company's account structure. It supports hierarchical account organization, balance tracking, and default account templates.

## Features

### 1. Account Management
- Create, read, update, and delete accounts
- Hierarchical account structure (up to 3 levels)
- Account code generation
- System accounts protection

### 2. Account Types
- **Asset**: Current assets, fixed assets, intangible assets
- **Liability**: Current liabilities, long-term liabilities
- **Equity**: Capital, retained earnings
- **Revenue**: Operating revenue, non-operating revenue
- **Expense**: Operating expenses, COGS, non-operating expenses

### 3. Balance Tracking
- Debit and credit balance tracking
- Automatic balance calculations
- Parent account balance aggregation
- Account type summaries

### 4. Default Templates
- Pre-configured account structure for Indian companies
- Standard accounts for common business operations
- GST-compliant account setup

## Database Schema

### chart_of_accounts Table

```sql
CREATE TABLE chart_of_accounts (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  account_code VARCHAR(50) NOT NULL,
  account_name VARCHAR(255) NOT NULL,
  account_type VARCHAR(50) NOT NULL,
  account_subtype VARCHAR(100),
  parent_id UUID,
  level INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_system_account BOOLEAN NOT NULL DEFAULT false,
  balance DECIMAL(15, 2) NOT NULL DEFAULT 0,
  debit_balance DECIMAL(15, 2) NOT NULL DEFAULT 0,
  credit_balance DECIMAL(15, 2) NOT NULL DEFAULT 0,
  description TEXT,
  tax_applicable BOOLEAN DEFAULT false,
  currency VARCHAR(3) DEFAULT 'INR',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, account_code)
);
```

## API Reference

### AccountingService

#### getAccounts(companyId, filters?)
Get all accounts for a company with optional filtering.

```typescript
const { data, error } = await accountingService.getAccounts(companyId, {
  account_type: 'asset',
  is_active: true,
  search: 'cash'
});
```

#### getAccountHierarchy(companyId)
Get accounts in hierarchical structure.

```typescript
const { data, error } = await accountingService.getAccountHierarchy(companyId);
```

#### getAccountById(accountId)
Get a single account by ID.

```typescript
const { data, error } = await accountingService.getAccountById(accountId);
```

#### createAccount(input)
Create a new account.

```typescript
const { data, error } = await accountingService.createAccount({
  company_id: companyId,
  account_code: '1111',
  account_name: 'Petty Cash',
  account_type: 'asset',
  account_subtype: 'current',
  parent_id: parentAccountId,
  description: 'Cash on hand for small expenses',
  tax_applicable: false,
  currency: 'INR'
});
```

#### updateAccount(accountId, input)
Update an existing account.

```typescript
const { data, error } = await accountingService.updateAccount(accountId, {
  account_name: 'Updated Name',
  description: 'Updated description',
  is_active: false
});
```

#### deleteAccount(accountId)
Delete an account (only non-system accounts with zero balance).

```typescript
const { success, error } = await accountingService.deleteAccount(accountId);
```

#### getAccountTypeBalance(companyId, accountType)
Get total balance for an account type.

```typescript
const { data, error } = await accountingService.getAccountTypeBalance(
  companyId,
  'asset'
);
```

#### getBalanceSummary(companyId)
Get balance summary for all account types.

```typescript
const { data, error } = await accountingService.getBalanceSummary(companyId);
```

#### updateAccountBalance(accountId, debitAmount, creditAmount)
Update account balance (used by journal entries).

```typescript
const { success, error } = await accountingService.updateAccountBalance(
  accountId,
  1000, // debit
  0     // credit
);
```

## Usage Examples

### Creating a New Account

```typescript
import { accountingService } from '@/lib/services/accounting';

// Create a bank account
const result = await accountingService.createAccount({
  company_id: 'company-uuid',
  account_code: '1111',
  account_name: 'HDFC Bank - Current Account',
  account_type: 'asset',
  account_subtype: 'current',
  parent_id: 'cash-and-bank-account-id',
  description: 'Primary operating account',
  tax_applicable: false,
  currency: 'INR'
});

if (result.error) {
  console.error('Failed to create account:', result.error);
} else {
  console.log('Account created:', result.data);
}
```

### Displaying Account Hierarchy

```typescript
const { data: hierarchy } = await accountingService.getAccountHierarchy(companyId);

// Build tree structure
const tree = accountingService.buildAccountTree(hierarchy || []);

// Render tree
tree.forEach(account => {
  console.log(`${account.account_code} - ${account.account_name}`);
  account.children?.forEach(child => {
    console.log(`  ${child.account_code} - ${child.account_name}`);
  });
});
```

### Getting Balance Summary

```typescript
const { data: summary } = await accountingService.getBalanceSummary(companyId);

summary?.forEach(item => {
  console.log(`${item.account_type}: ${item.total_balance}`);
  console.log(`  Accounts: ${item.accounts.length}`);
});
```

## Default Account Structure

The system automatically creates the following default accounts for new companies:

### Assets (1000)
- Current Assets (1100)
  - Cash and Bank (1110)
  - Accounts Receivable (1120)
  - Inventory (1130)

### Liabilities (2000)
- Current Liabilities (2100)
  - Accounts Payable (2110)

### Equity (3000)
- Owner's Equity (3100)

### Revenue (4000)
- Sales Revenue (4100)

### Expenses (5000)
- Cost of Goods Sold (5100)
- Operating Expenses (5200)

## Account Code Convention

Account codes follow a hierarchical numbering system:

- **1000-1999**: Assets
- **2000-2999**: Liabilities
- **3000-3999**: Equity
- **4000-4999**: Revenue
- **5000-5999**: Expenses

Sub-accounts increment by 10:
- 1100, 1110, 1120, 1130, etc.

## Balance Calculation Rules

### Asset and Expense Accounts
- Debit increases balance
- Credit decreases balance
- Balance = Debit Balance - Credit Balance

### Liability, Equity, and Revenue Accounts
- Credit increases balance
- Debit decreases balance
- Balance = Credit Balance - Debit Balance

## Validation Rules

1. **Account Code**: Must be unique within a company
2. **System Accounts**: Cannot be modified or deleted
3. **Account Deletion**: Only allowed if:
   - Not a system account
   - Balance is zero
   - No child accounts exist
4. **Parent Account**: Must be of the same account type
5. **Hierarchy Depth**: Maximum 3 levels

## Security

### Row Level Security (RLS)
- Users can only access accounts in their company
- System accounts cannot be deleted
- All operations are logged in audit trail

### Permissions
- View: All authenticated users
- Create: Finance managers and above
- Update: Finance managers and above
- Delete: Finance managers only (non-system accounts)

## Integration Points

### Journal Entries
When journal entries are posted, account balances are automatically updated using the `update_account_balance()` function.

### Financial Reports
- Profit & Loss: Uses revenue and expense accounts
- Balance Sheet: Uses asset, liability, and equity accounts
- Cash Flow: Uses cash and bank accounts

### Tax Management
Accounts marked as `tax_applicable` are included in tax calculations and GST reports.

## Best Practices

1. **Use Standard Codes**: Follow the default numbering convention
2. **Descriptive Names**: Use clear, descriptive account names
3. **Proper Classification**: Assign correct account types and subtypes
4. **Regular Review**: Periodically review and clean up unused accounts
5. **Documentation**: Add descriptions to custom accounts
6. **Backup**: Regular backups before making structural changes

## Troubleshooting

### Cannot Delete Account
- Check if account has non-zero balance
- Check if account has child accounts
- Verify account is not a system account

### Balance Not Updating
- Ensure journal entries are properly posted
- Check if parent account balances are aggregating correctly
- Verify RLS policies are not blocking updates

### Duplicate Account Code
- Account codes must be unique within a company
- Use the `generateNextAccountCode()` function for automatic code generation

## Future Enhancements

- Multi-currency support with exchange rate tracking
- Account budgeting and variance analysis
- Account consolidation for multi-company reporting
- Custom account attributes and tags
- Account import/export functionality
- Account reconciliation features
