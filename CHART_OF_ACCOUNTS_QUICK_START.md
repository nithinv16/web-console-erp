# Chart of Accounts - Quick Start Guide

## Overview

The Chart of Accounts module provides a complete financial accounting structure for managing your company's accounts. This guide will help you get started quickly.

## Setup

### 1. Run Database Migration

First, apply the chart of accounts migration to create the necessary tables and default accounts:

```bash
# Using Supabase CLI
supabase db push

# Or run the SQL file directly
psql -h your-db-host -U your-user -d your-database -f sql/chart_of_accounts_migration.sql
```

### 2. Verify Default Accounts

After migration, default accounts are automatically created for each company. Verify by checking the chart_of_accounts table:

```sql
SELECT account_code, account_name, account_type, level
FROM chart_of_accounts
WHERE company_id = 'your-company-id'
ORDER BY account_code;
```

## Quick Usage

### Accessing the Chart of Accounts

Navigate to: `/finance/chart-of-accounts`

### Creating a New Account

1. Click the "New Account" button
2. Fill in the account details:
   - **Account Code**: Unique code (e.g., 1115)
   - **Account Name**: Descriptive name (e.g., "Savings Account")
   - **Account Type**: Select from Asset, Liability, Equity, Revenue, or Expense
   - **Account Subtype**: Optional classification
   - **Parent Account**: Optional parent for sub-accounts
   - **Description**: Optional notes
3. Click "Create"

### Creating a Sub-Account

1. Find the parent account in the list
2. Click the "+" icon next to the account
3. The form will pre-fill with the parent account
4. Enter the sub-account details
5. Click "Create"

### Editing an Account

1. Click the edit icon next to the account
2. Modify the account details
3. Click "Update"

**Note**: Account code and type cannot be changed after creation.

### Deleting an Account

1. Click the delete icon next to the account
2. Confirm the deletion

**Requirements for deletion**:
- Account must not be a system account
- Account balance must be zero
- Account must not have child accounts

## Account Structure

### Default Account Hierarchy

```
Assets (1000)
├── Current Assets (1100)
│   ├── Cash and Bank (1110)
│   ├── Accounts Receivable (1120)
│   └── Inventory (1130)

Liabilities (2000)
└── Current Liabilities (2100)
    └── Accounts Payable (2110)

Equity (3000)
└── Owner's Equity (3100)

Revenue (4000)
└── Sales Revenue (4100)

Expenses (5000)
├── Cost of Goods Sold (5100)
└── Operating Expenses (5200)
```

### Adding Custom Accounts

Example: Adding a new bank account

```typescript
import { accountingService } from '@/lib/services/accounting';

const result = await accountingService.createAccount({
  company_id: companyId,
  account_code: '1111',
  account_name: 'HDFC Bank - Current Account',
  account_type: 'asset',
  account_subtype: 'current',
  parent_id: cashAndBankAccountId, // ID of account 1110
  description: 'Primary operating account',
  tax_applicable: false,
  currency: 'INR'
});
```

## Common Use Cases

### 1. Setting Up Bank Accounts

Create accounts under "Cash and Bank (1110)":

- 1111: HDFC Bank - Current Account
- 1112: ICICI Bank - Savings Account
- 1113: Petty Cash

### 2. Setting Up Revenue Accounts

Create accounts under "Sales Revenue (4100)":

- 4110: Product Sales
- 4120: Service Revenue
- 4130: Other Income

### 3. Setting Up Expense Accounts

Create accounts under "Operating Expenses (5200)":

- 5210: Salaries and Wages
- 5220: Rent
- 5230: Utilities
- 5240: Marketing
- 5250: Office Supplies

### 4. Setting Up Tax Accounts

Create accounts for GST:

```typescript
// Input GST (Asset)
await accountingService.createAccount({
  company_id: companyId,
  account_code: '1140',
  account_name: 'Input GST',
  account_type: 'asset',
  account_subtype: 'current',
  parent_id: currentAssetsId,
  tax_applicable: true,
  currency: 'INR'
});

// Output GST (Liability)
await accountingService.createAccount({
  company_id: companyId,
  account_code: '2120',
  account_name: 'Output GST',
  account_type: 'liability',
  account_subtype: 'current',
  parent_id: currentLiabilitiesId,
  tax_applicable: true,
  currency: 'INR'
});
```

## Viewing Account Information

### Balance Summary

The dashboard shows a summary of balances by account type:

- **Assets**: Total value of all asset accounts
- **Liabilities**: Total value of all liability accounts
- **Equity**: Total equity
- **Revenue**: Total revenue
- **Expenses**: Total expenses

### Account Details

Each account row shows:
- Account code and name
- Account type and subtype
- Debit balance
- Credit balance
- Net balance
- Status (Active/Inactive)

### Filtering Accounts

Use the filters to find specific accounts:

- **Search**: Search by code or name
- **Account Type**: Filter by asset, liability, equity, revenue, or expense
- **Status**: Show active, inactive, or all accounts

## Programmatic Usage

### Get All Accounts

```typescript
import { accountingService } from '@/lib/services/accounting';

const { data: accounts, error } = await accountingService.getAccounts(
  companyId,
  {
    account_type: 'asset',
    is_active: true,
    search: 'bank'
  }
);
```

### Get Account Hierarchy

```typescript
const { data: hierarchy, error } = await accountingService.getAccountHierarchy(
  companyId
);

// Build tree structure
const tree = accountingService.buildAccountTree(hierarchy || []);
```

### Get Balance Summary

```typescript
const { data: summary, error } = await accountingService.getBalanceSummary(
  companyId
);

// summary contains balance for each account type
summary?.forEach(item => {
  console.log(`${item.account_type}: ${item.total_balance}`);
});
```

### Update Account Balance

```typescript
// This is typically called by journal entry posting
await accountingService.updateAccountBalance(
  accountId,
  1000, // debit amount
  0     // credit amount
);
```

## Tips and Best Practices

### 1. Account Naming
- Use clear, descriptive names
- Include bank name for bank accounts
- Be consistent with naming conventions

### 2. Account Codes
- Follow the standard numbering system
- Leave gaps between codes for future additions
- Use the auto-generate feature for consistency

### 3. Account Organization
- Group related accounts under parent accounts
- Keep hierarchy depth to 2-3 levels maximum
- Use subtypes for better classification

### 4. Account Maintenance
- Regularly review unused accounts
- Mark inactive accounts instead of deleting
- Document custom accounts with descriptions

### 5. System Accounts
- Don't modify or delete system accounts
- Create custom accounts as children of system accounts
- System accounts provide the base structure

## Troubleshooting

### Issue: Cannot create account with duplicate code
**Solution**: Account codes must be unique. Use the "Generate" button to get the next available code.

### Issue: Cannot delete account
**Possible causes**:
1. Account has a non-zero balance → Post journal entries to zero the balance
2. Account has child accounts → Delete or reassign child accounts first
3. Account is a system account → System accounts cannot be deleted

### Issue: Balance not showing correctly
**Solution**: Balances are calculated from journal entries. Ensure all journal entries are properly posted.

### Issue: Cannot find an account
**Solution**: Check the filters - the account might be inactive or filtered out by type.

## Next Steps

After setting up your chart of accounts:

1. **Journal Entries**: Create journal entries to record transactions
2. **Financial Reports**: Generate profit & loss and balance sheet reports
3. **Bank Reconciliation**: Reconcile bank accounts with statements
4. **Tax Management**: Set up GST accounts and configure tax rates

## Support

For more detailed information, see:
- [Chart of Accounts Module README](lib/services/CHART_OF_ACCOUNTS_README.md)
- [Accounting Service Documentation](lib/services/accounting.ts)
- [Database Schema](sql/chart_of_accounts_migration.sql)

## API Reference

### AccountingService Methods

| Method | Description |
|--------|-------------|
| `getAccounts()` | Get all accounts with filters |
| `getAccountHierarchy()` | Get hierarchical account structure |
| `getAccountById()` | Get single account by ID |
| `getAccountByCode()` | Get account by code |
| `createAccount()` | Create new account |
| `updateAccount()` | Update existing account |
| `deleteAccount()` | Delete account |
| `getAccountTypeBalance()` | Get total balance by type |
| `getBalanceSummary()` | Get summary for all types |
| `updateAccountBalance()` | Update account balance |
| `getChildAccounts()` | Get child accounts |
| `buildAccountTree()` | Build hierarchical tree |
| `generateNextAccountCode()` | Generate next available code |

## Example Workflows

### Complete Setup for a Small Business

```typescript
// 1. Get company ID
const companyId = user.business_details.company_id;

// 2. Create bank accounts
await accountingService.createAccount({
  company_id: companyId,
  account_code: '1111',
  account_name: 'HDFC Bank - Current',
  account_type: 'asset',
  parent_id: cashAndBankId
});

// 3. Create revenue accounts
await accountingService.createAccount({
  company_id: companyId,
  account_code: '4110',
  account_name: 'Product Sales',
  account_type: 'revenue',
  parent_id: salesRevenueId
});

// 4. Create expense accounts
await accountingService.createAccount({
  company_id: companyId,
  account_code: '5210',
  account_name: 'Salaries',
  account_type: 'expense',
  parent_id: operatingExpensesId
});

// 5. Verify setup
const { data: summary } = await accountingService.getBalanceSummary(companyId);
console.log('Account setup complete:', summary);
```
