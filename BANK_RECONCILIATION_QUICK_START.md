# Bank Reconciliation Quick Start Guide

## Overview

This guide will help you quickly set up and use the Bank Reconciliation module to reconcile your bank statements with your accounting records.

## Prerequisites

1. Chart of Accounts must be set up
2. Bank account must exist in Chart of Accounts (typically under Assets)
3. Journal entries must be posted for transactions
4. Bank statement file (CSV or Excel format)

## Step 1: Run Database Migration

Execute the bank reconciliation migration to create required tables:

```bash
# Using Supabase CLI
supabase db push sql/bank_reconciliation_migration.sql

# Or using psql
psql -h your-db-host -U your-user -d your-database -f sql/bank_reconciliation_migration.sql
```

## Step 2: Set Up Bank Account

1. Navigate to **Finance > Bank Reconciliation**
2. If no bank accounts exist, you'll need to create one first
3. Click **Add Bank Account** (you may need to add this button to the UI)
4. Fill in the details:
   - Bank Name (e.g., "HDFC Bank")
   - Account Number
   - Account Holder Name
   - Branch (optional)
   - IFSC Code (optional)
   - Link to Chart of Accounts (select the bank account from your chart)
   - Opening Balance
   - Currency (default: INR)

## Step 3: Prepare Bank Statement

Your bank statement file should have the following columns:

### CSV Format
```csv
Date,Description,Reference,Debit,Credit,Balance,Cheque Number
2024-01-01,Opening Balance,,,0,100000,
2024-01-05,Payment from Customer,INV-001,0,50000,150000,
2024-01-10,Payment to Supplier,PO-123,30000,0,120000,CHQ-001
2024-01-15,Bank Charges,BC-001,500,0,119500,
```

### Excel Format
Same structure as CSV, with headers in the first row.

**Important Notes:**
- Date format should be YYYY-MM-DD or DD/MM/YYYY
- Amounts should be numeric (no currency symbols)
- Debit and Credit columns should contain 0 if not applicable
- Balance column should show running balance after each transaction

## Step 4: Import Bank Statement

1. Select your bank account from the dropdown
2. Click **Import Statement** button
3. Choose your statement file (CSV or Excel)
4. Select the statement date
5. Click **Import**

The system will:
- Parse the file
- Validate the data
- Create bank statement record
- Import all transactions
- Calculate totals automatically

## Step 5: Review Unmatched Transactions

After import, you'll see three tabs:

### Tab 1: Unmatched Bank Transactions
Shows all bank transactions that haven't been matched to journal entries.

### Tab 2: Unmatched Books Transactions
Shows all journal entries for this bank account that haven't been matched to bank transactions.

### Tab 3: Matched Transactions
Shows successfully matched transactions.

## Step 6: Match Transactions

### Automatic Matching

1. Click the **Link** icon next to an unmatched bank transaction
2. The system will show suggested matches based on:
   - Amount matching
   - Date proximity
   - Reference number matching
3. Review the confidence score and match reason
4. Click **Match** on the best suggestion

### Manual Matching

If no automatic suggestions appear:
1. Note the bank transaction details
2. Switch to the "Unmatched Books" tab
3. Find the corresponding journal entry
4. Create a manual match (feature to be added)

## Step 7: Start Reconciliation

Once you've matched most transactions:

1. Click **Start Reconciliation** button
2. The system creates a reconciliation record
3. Review the reconciliation summary:
   - Statement Opening Balance
   - Statement Closing Balance
   - Book Opening Balance
   - Book Closing Balance
   - Difference

## Step 8: Investigate Differences

If there's a difference between bank and book balances:

### Common Reasons:
1. **Timing Differences**
   - Cheques issued but not yet cleared
   - Deposits in transit
   - Bank charges not yet recorded

2. **Missing Entries**
   - Bank charges not recorded in books
   - Interest earned not recorded
   - Direct debits/credits not recorded

3. **Errors**
   - Duplicate entries
   - Incorrect amounts
   - Wrong account coding

### Resolution:
1. For timing differences: Document in reconciliation notes
2. For missing entries: Create journal entries
3. For errors: Correct the journal entries

## Step 9: Complete Reconciliation

Once the difference is explained or resolved:

1. Add notes explaining any remaining differences
2. Click **Complete** button
3. The system will:
   - Mark reconciliation as completed
   - Update bank account's last reconciled date
   - Lock matched transactions

## Example Workflow

### Scenario: Monthly Bank Reconciliation

**Month:** January 2024

**Bank Statement Summary:**
- Opening Balance: ₹100,000
- Total Credits: ₹250,000
- Total Debits: ₹180,000
- Closing Balance: ₹170,000

**Steps:**

1. **Import Statement**
   ```
   Imported: 45 transactions
   Statement Date: 2024-01-31
   ```

2. **Automatic Matching**
   ```
   Matched automatically: 38 transactions
   Confidence >= 80%: 30 transactions
   Confidence 50-79%: 8 transactions
   ```

3. **Manual Review**
   ```
   Unmatched Bank: 7 transactions
   - 3 bank charges (need journal entries)
   - 2 cheques not yet cleared (timing difference)
   - 1 interest earned (need journal entry)
   - 1 customer payment (need to verify)
   
   Unmatched Books: 5 transactions
   - 3 cheques issued (not yet cleared)
   - 2 deposits in transit
   ```

4. **Create Missing Entries**
   ```
   Created journal entries for:
   - Bank charges: ₹1,500
   - Interest earned: ₹500
   ```

5. **Match Remaining**
   ```
   After creating entries:
   - Matched bank charges
   - Matched interest earned
   - Verified customer payment and matched
   ```

6. **Reconciliation Summary**
   ```
   Statement Closing Balance: ₹170,000
   Book Closing Balance: ₹165,000
   Difference: ₹5,000
   
   Explained by:
   - Cheques not yet cleared: ₹3,000
   - Deposits in transit: ₹2,000
   ```

7. **Complete**
   ```
   Status: Completed
   Notes: "Difference of ₹5,000 explained by timing differences.
          3 cheques pending clearance (CHQ-001, CHQ-002, CHQ-003).
          2 deposits in transit (DEP-001, DEP-002)."
   ```

## Tips for Success

### 1. Regular Reconciliation
- Reconcile monthly (or more frequently)
- Don't let unreconciled transactions accumulate
- Address discrepancies immediately

### 2. Consistent Recording
- Record all bank transactions in journal entries
- Use consistent reference numbers
- Post journal entries promptly

### 3. File Organization
- Keep original bank statement files
- Use consistent naming: `BankStatement_YYYY-MM.csv`
- Archive completed reconciliations

### 4. Review Process
- Always review automatic matches
- Verify amounts and dates
- Check reference numbers
- Document unusual items

### 5. Error Prevention
- Double-check data entry
- Verify bank account selection
- Ensure correct dates
- Review totals before completing

## Common Issues and Solutions

### Issue: Import Fails

**Solution:**
- Check file format (CSV or Excel)
- Verify column headers match expected format
- Ensure dates are valid
- Check for special characters in descriptions
- Verify amounts are numeric

### Issue: No Match Suggestions

**Solution:**
- Verify journal entries are posted (not draft)
- Check date range (system looks ±7 days)
- Ensure amounts match exactly
- Verify bank account is correctly linked to chart of accounts

### Issue: Large Difference After Matching

**Solution:**
- Review all unmatched transactions
- Check for duplicate entries
- Verify opening balances
- Look for missing journal entries
- Check for transactions in wrong account

### Issue: Cannot Complete Reconciliation

**Solution:**
- Ensure all differences are explained in notes
- Verify critical transactions are matched
- Check reconciliation status
- Review permissions

## Next Steps

After completing your first reconciliation:

1. **Set Up Regular Schedule**
   - Monthly reconciliation on 5th of each month
   - Assign responsibility
   - Set reminders

2. **Create Process Documentation**
   - Document your specific workflow
   - Note any company-specific requirements
   - Create checklist for reconciliation

3. **Train Team Members**
   - Share this guide
   - Demonstrate the process
   - Assign backup reconciler

4. **Monitor Performance**
   - Track time to complete
   - Monitor unmatched transaction trends
   - Review common discrepancies

## Support Resources

- **Module Documentation**: `lib/services/BANK_RECONCILIATION_README.md`
- **Database Schema**: `sql/bank_reconciliation_migration.sql`
- **Service Code**: `lib/services/bank-reconciliation.ts`
- **UI Code**: `app/finance/bank-reconciliation/page.tsx`

## Keyboard Shortcuts (Future Enhancement)

- `Ctrl + I`: Import Statement
- `Ctrl + M`: Match Selected Transaction
- `Ctrl + U`: Unmatch Selected Transaction
- `Ctrl + R`: Start Reconciliation
- `Ctrl + Enter`: Complete Reconciliation

## Reporting

Generate reconciliation reports for:
- Monthly reconciliation summary
- Unmatched transactions report
- Timing differences report
- Audit trail report

Access reports from the reconciliation detail page.

---

**Need Help?** Contact your system administrator or refer to the detailed documentation in the BANK_RECONCILIATION_README.md file.
