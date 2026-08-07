# Bank Reconciliation Module - Installation Guide

## Quick Installation

Follow these steps to install and set up the Bank Reconciliation module.

## Step 1: Install Dependencies

```bash
npm install xlsx
```

This installs the Excel parsing library required for importing Excel bank statements.

## Step 2: Run Database Migration

Execute the SQL migration to create the required database tables:

```bash
# Using Supabase CLI
supabase db push sql/bank_reconciliation_migration.sql

# Or using psql directly
psql -h your-db-host -U your-user -d your-database -f sql/bank_reconciliation_migration.sql

# Or using the Supabase dashboard
# Copy the contents of sql/bank_reconciliation_migration.sql
# Paste into SQL Editor and execute
```

## Step 3: Verify Installation

Check that all tables were created successfully:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
  'bank_accounts',
  'bank_statements', 
  'bank_transactions',
  'reconciliations',
  'reconciliation_items'
);
```

You should see all 5 tables listed.

## Step 4: Set Up Permissions (Optional)

If using RBAC, add bank reconciliation permissions to appropriate roles:

```sql
-- Example: Grant permissions to Finance Manager role
UPDATE roles 
SET permissions = permissions || jsonb_build_object(
  'finance.bank_reconciliation', jsonb_build_object(
    'view', true,
    'import', true,
    'match', true,
    'reconcile', true
  )
)
WHERE code = 'finance_manager';
```

## Step 5: Access the Module

Navigate to the Bank Reconciliation page:

```
http://your-app-url/finance/bank-reconciliation
```

## Verification Checklist

- [ ] Dependencies installed (`npm install` completed)
- [ ] Database tables created (5 tables)
- [ ] RLS policies enabled
- [ ] Indexes created
- [ ] Functions and triggers created
- [ ] Page loads without errors
- [ ] Can select/create bank accounts
- [ ] Can import CSV files
- [ ] Can import Excel files (if xlsx installed)
- [ ] Can view transactions
- [ ] Can match transactions
- [ ] Can complete reconciliation

## Troubleshooting

### Issue: "Cannot find module 'xlsx'"

**Solution:**
```bash
npm install xlsx
```

### Issue: Tables not created

**Solution:**
- Check database connection
- Verify you have CREATE TABLE permissions
- Check for SQL syntax errors in migration
- Review Supabase logs

### Issue: RLS policies blocking access

**Solution:**
- Verify user has company_id in profiles table
- Check RLS policies are correctly configured
- Ensure user is authenticated

### Issue: Import fails

**Solution:**
- Verify file format matches expected structure
- Check file encoding (should be UTF-8)
- Ensure dates are in valid format
- Verify amounts are numeric

## File Structure

After installation, you should have:

```
project/
├── app/
│   └── finance/
│       └── bank-reconciliation/
│           └── page.tsx                    # Main UI
├── lib/
│   └── services/
│       ├── bank-reconciliation.ts          # Service layer
│       └── BANK_RECONCILIATION_README.md   # Documentation
├── sql/
│   └── bank_reconciliation_migration.sql   # Database schema
├── BANK_RECONCILIATION_QUICK_START.md      # User guide
├── BANK_RECONCILIATION_INSTALLATION.md     # This file
└── TASK_33_COMPLETION_SUMMARY.md           # Implementation summary
```

## Next Steps

1. Read the Quick Start Guide: `BANK_RECONCILIATION_QUICK_START.md`
2. Review the module documentation: `lib/services/BANK_RECONCILIATION_README.md`
3. Set up your first bank account
4. Import your first bank statement
5. Complete your first reconciliation

## Support

For issues or questions:
- Check the troubleshooting section above
- Review the Quick Start Guide
- Check the module README
- Review the completion summary for technical details

## Rollback (if needed)

To remove the bank reconciliation module:

```sql
-- Drop tables in reverse order (respects foreign keys)
DROP TABLE IF EXISTS reconciliation_items CASCADE;
DROP TABLE IF EXISTS reconciliations CASCADE;
DROP TABLE IF EXISTS bank_transactions CASCADE;
DROP TABLE IF EXISTS bank_statements CASCADE;
DROP TABLE IF EXISTS bank_accounts CASCADE;

-- Remove column from journal_entry_lines
ALTER TABLE journal_entry_lines 
DROP COLUMN IF EXISTS matched_bank_transaction_id;
```

Then remove the npm package:
```bash
npm uninstall xlsx
```

## Production Deployment

Before deploying to production:

1. **Test thoroughly** with sample data
2. **Backup database** before running migration
3. **Review RLS policies** for security
4. **Test file uploads** with various formats
5. **Verify performance** with large datasets
6. **Train users** on the workflow
7. **Document** company-specific procedures

## Performance Considerations

For large datasets:
- Indexes are automatically created on key columns
- Consider partitioning bank_transactions table by date
- Monitor query performance with EXPLAIN ANALYZE
- Implement pagination for large transaction lists
- Consider archiving old reconciliations

## Security Notes

- All tables have Row Level Security (RLS) enabled
- Users can only access data for their company
- File uploads are validated before processing
- All operations are audited with user ID and timestamp
- Matched transactions are protected from modification

---

**Installation Complete!** 

You're now ready to use the Bank Reconciliation module. Start with the Quick Start Guide to learn how to reconcile your first bank statement.
