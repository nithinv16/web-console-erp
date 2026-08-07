# Period Closing Module - Quick Start Guide

## Overview

The Period Closing module provides comprehensive fiscal period management, including period locking, year-end closing, and balance carry-forward functionality. This ensures financial data integrity and compliance with accounting standards.

## Features

### 1. Fiscal Period Management
- Create and manage monthly, quarterly, and yearly periods
- Automatic fiscal year generation
- Period status tracking (open, closed, locked)
- Hierarchical period structure

### 2. Period Locking
- Prevent modifications to closed periods
- Three-tier status system:
  - **Open**: Transactions can be posted
  - **Closed**: No new transactions, but can be reopened
  - **Locked**: Permanently closed, cannot be reopened

### 3. Year-End Closing
- Automated closing validations
- Income statement account closing
- Balance carry-forward to next period
- Retained earnings calculation

### 4. Validation Checks
- Unposted journal entries detection
- Unbalanced entries verification
- Bank reconciliation status
- Draft invoice warnings

## Database Schema

### fiscal_periods Table

```sql
CREATE TABLE fiscal_periods (
    id UUID PRIMARY KEY,
    company_id UUID NOT NULL,
    period_name VARCHAR(100) NOT NULL,
    period_type VARCHAR(20) NOT NULL, -- 'monthly', 'quarterly', 'yearly'
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL, -- 'open', 'closed', 'locked'
    closed_by UUID,
    closed_at TIMESTAMP WITH TIME ZONE,
    year INTEGER NOT NULL,
    quarter INTEGER, -- 1-4 for quarterly periods
    month INTEGER, -- 1-12 for monthly periods
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Installation

### 1. Run Database Migration

```bash
# Apply the period closing migration
psql -h your-db-host -U your-user -d your-database -f sql/period_closing_migration.sql
```

### 2. Verify Installation

```sql
-- Check if table was created
SELECT * FROM fiscal_periods LIMIT 1;

-- Check if functions were created
SELECT proname FROM pg_proc WHERE proname LIKE '%period%';
```

## Usage

### Generate Fiscal Year

```typescript
import { periodClosingService } from '@/lib/services/period-closing';

// Generate fiscal year with all periods
const { data, error } = await periodClosingService.generateFiscalYear(
  companyId,
  2024,
  '04-01' // Fiscal year starts April 1st (Indian fiscal year)
);

// This creates:
// - 1 yearly period (FY 2024)
// - 4 quarterly periods (Q1-Q4 2024)
// - 12 monthly periods (Apr 2024 - Mar 2025)
```

### Get Current Open Period

```typescript
// Get the open period for today
const { data: period } = await periodClosingService.getCurrentOpenPeriod(
  companyId
);

// Get open period for a specific date
const { data: period } = await periodClosingService.getCurrentOpenPeriod(
  companyId,
  '2024-06-15'
);
```

### Close a Period

```typescript
// Validate before closing
const { data: validation } = await periodClosingService.validatePeriodClosing(
  periodId
);

if (validation.is_valid) {
  // Close the period
  const { success } = await periodClosingService.closePeriod(
    periodId,
    userId,
    false // force = false
  );
}

// Force close (skip validation)
const { success } = await periodClosingService.closePeriod(
  periodId,
  userId,
  true // force = true
);
```

### Reopen a Closed Period

```typescript
// Reopen a closed period (only if no subsequent periods are closed)
const { success, error } = await periodClosingService.reopenPeriod(periodId);

if (error) {
  console.error('Cannot reopen:', error.message);
}
```

### Lock a Period Permanently

```typescript
// Lock a closed period (cannot be undone)
const { success } = await periodClosingService.lockPeriod(periodId);
```

### Get Period Summary

```typescript
// Get financial summary for a period
const { data: summary } = await periodClosingService.getPeriodSummary(periodId);

console.log('Revenue:', summary.total_revenue);
console.log('Expenses:', summary.total_expenses);
console.log('Net Income:', summary.net_income);
console.log('Assets:', summary.total_assets);
console.log('Liabilities:', summary.total_liabilities);
console.log('Equity:', summary.total_equity);
```

## UI Components

### Period Closing Page

Navigate to `/finance/period-closing` to access the period management interface.

**Features:**
- View all fiscal periods by year and type
- Generate new fiscal years
- Close periods with validation
- Reopen closed periods
- Lock periods permanently
- View period summaries

## Validation Rules

### Before Closing a Period

The system checks for:

1. **Unposted Journal Entries** (Error)
   - All journal entries must be posted
   - Draft entries prevent closing

2. **Unbalanced Journal Entries** (Error)
   - Debits must equal credits
   - Unbalanced entries prevent closing

3. **Unreconciled Bank Transactions** (Warning)
   - Bank reconciliation should be complete
   - Warning only, doesn't prevent closing

4. **Draft Invoices** (Warning)
   - All invoices should be finalized
   - Warning only, doesn't prevent closing

### Reopening Restrictions

A period can only be reopened if:
- It is in 'closed' status (not 'locked')
- No subsequent periods are closed or locked
- User has appropriate permissions

## Year-End Closing Process

### Automatic Steps

When closing a yearly period:

1. **Close Income Statement Accounts**
   - All revenue accounts are debited
   - All expense accounts are credited
   - Net income is posted to retained earnings

2. **Carry Forward Balances**
   - Balance sheet accounts (assets, liabilities, equity) are carried forward
   - Opening balance entries are created for the next period
   - Income statement accounts start with zero balance

### Manual Steps

1. Review financial statements
2. Reconcile all accounts
3. Post adjusting entries
4. Run period validation
5. Close the period
6. Lock the period (optional, after audit)

## Best Practices

### 1. Period Closing Workflow

```
1. Month-End Activities
   ├── Reconcile bank accounts
   ├── Post all transactions
   ├── Review financial statements
   └── Close monthly period

2. Quarter-End Activities
   ├── Complete month-end for last month
   ├── Review quarterly reports
   ├── Post quarterly adjustments
   └── Close quarterly period

3. Year-End Activities
   ├── Complete quarter-end for Q4
   ├── Post year-end adjustments
   ├── Close income statement accounts
   ├── Carry forward balances
   ├── Close yearly period
   └── Lock period after audit
```

### 2. Period Locking Strategy

- **Monthly Periods**: Close after month-end review, lock after quarter-end
- **Quarterly Periods**: Close after quarter-end review, lock after year-end
- **Yearly Periods**: Close after year-end, lock after external audit

### 3. Reopening Periods

Only reopen periods when:
- Errors are discovered that require correction
- Adjusting entries are needed
- Approved by management

Always document the reason for reopening.

## API Reference

### PeriodClosingService Methods

```typescript
// Get fiscal periods
getFiscalPeriods(companyId, filters?)

// Get single period
getFiscalPeriodById(periodId)

// Get current open period
getCurrentOpenPeriod(companyId, date?)

// Create period
createFiscalPeriod(input)

// Generate fiscal year
generateFiscalYear(companyId, year, fiscalYearStart?)

// Validate closing
validatePeriodClosing(periodId)

// Get period summary
getPeriodSummary(periodId)

// Close period
closePeriod(periodId, userId, force?)

// Reopen period
reopenPeriod(periodId)

// Lock period
lockPeriod(periodId)

// Carry forward balances
carryForwardBalances(companyId, periodEndDate, userId)

// Check if date is in open period
isDateInOpenPeriod(companyId, date)

// Delete period
deleteFiscalPeriod(periodId)
```

## Database Functions

### check_period_status()

Trigger function that prevents posting journal entries to closed or locked periods.

```sql
-- Automatically called when inserting/updating journal entries
-- Raises exception if period is closed or locked
```

### get_unbalanced_journal_entries()

Returns journal entries where debits don't equal credits.

```sql
SELECT * FROM get_unbalanced_journal_entries(
  'company-id',
  '2024-04-01',
  '2024-04-30'
);
```

### get_period_summary()

Returns financial summary for a period.

```sql
SELECT * FROM get_period_summary(
  'company-id',
  '2024-04-01',
  '2024-04-30'
);
```

### close_income_statement_accounts()

Closes revenue and expense accounts to retained earnings.

```sql
SELECT close_income_statement_accounts(
  'company-id',
  '2024-03-31',
  'user-id'
);
```

## Troubleshooting

### Issue: Cannot close period - unposted entries

**Solution:**
1. Navigate to Journal Entries
2. Filter by period date range
3. Post all draft entries
4. Retry closing

### Issue: Cannot reopen period

**Solution:**
- Check if subsequent periods are closed
- Verify period is not locked
- Ensure user has permissions

### Issue: Validation warnings

**Solution:**
- Review warnings carefully
- Complete recommended actions
- Use force close if warnings are acceptable

### Issue: Balance carry-forward failed

**Solution:**
1. Check retained earnings account exists
2. Verify account types are correct
3. Review account balances
4. Contact support if issue persists

## Integration with Other Modules

### Journal Entries
- Validates entry dates against open periods
- Prevents posting to closed periods
- Automatic period detection

### Financial Reports
- Filter reports by fiscal period
- Compare periods year-over-year
- Period-based analytics

### Bank Reconciliation
- Warns about unreconciled transactions
- Period-based reconciliation reports

### Invoices
- Warns about draft invoices in period
- Period-based invoice reports

## Security & Permissions

### Required Permissions

- **View Periods**: `finance.periods.view`
- **Create Periods**: `finance.periods.create`
- **Close Periods**: `finance.periods.close`
- **Reopen Periods**: `finance.periods.reopen`
- **Lock Periods**: `finance.periods.lock`

### Audit Trail

All period closing activities are logged:
- Period creation
- Period closing (with user and timestamp)
- Period reopening
- Period locking

## Support

For issues or questions:
1. Check this documentation
2. Review error messages
3. Check audit logs
4. Contact system administrator

## Next Steps

1. Generate fiscal periods for current year
2. Set up period closing schedule
3. Train accounting team on workflow
4. Establish period locking policy
5. Integrate with financial reporting

---

**Module**: Period Closing  
**Version**: 1.0.0  
**Last Updated**: 2024  
**Dependencies**: Chart of Accounts, Journal Entries, Bank Reconciliation
