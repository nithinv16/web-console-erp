# Backup System Installation Guide

## Quick Installation Steps

Follow these steps to install and configure the backup system in your ERP application.

### Step 1: Run Database Migration

Execute the SQL migration to create the necessary tables and functions:

```bash
# Using Supabase CLI
supabase db push sql/backup_system_migration.sql

# Or using psql directly
psql -h your-db-host -U your-user -d your-database -f sql/backup_system_migration.sql
```

### Step 2: Create Storage Bucket

1. Log in to your Supabase Dashboard
2. Navigate to **Storage** section
3. Click **"New bucket"**
4. Enter bucket name: `backups`
5. Set as **Private** (uncheck "Public bucket")
6. Click **"Create bucket"**

The RLS policies for the bucket are included in the migration and will be automatically applied.

### Step 3: Verify Installation

1. Navigate to `/settings/backup` in your application
2. Click **"Test Configuration"** button
3. Verify that the test passes

### Step 4: Configure Backup Settings

1. Go to **Settings → Backup & Restore**
2. Configure your backup schedule:
   - **Schedule Type**: Choose daily, weekly, monthly, or manual
   - **Schedule Time**: Set the time for automated backups
   - **Retention Days**: Set how long to keep backups (default: 30 days)
   - **Include Files**: Toggle to include file storage
   - **Notification Emails**: Add email addresses for notifications
3. Click **"Save Configuration"**

### Step 5: Create First Backup

1. Click **"Create Backup Now"** button
2. Wait for the backup to complete
3. Check the backup history table for status

## Production Setup (Optional)

For production environments, implement actual backup execution using Supabase Edge Functions:

### Create Edge Function

```bash
# Create new Edge Function
supabase functions new create-backup

# Edit the function file
# supabase/functions/create-backup/index.ts
```

Add the backup logic (see BACKUP_RESTORE_QUICK_START.md for example code).

### Deploy Edge Function

```bash
supabase functions deploy create-backup
```

### Update Backup Service

Modify `lib/services/backup.ts` to call the Edge Function instead of the placeholder RPC function.

## Scheduled Backups (Optional)

To enable automated scheduled backups, set up pg_cron:

```sql
-- Enable pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule daily backup check at 2 AM
SELECT cron.schedule(
    'daily-backup-check',
    '0 2 * * *',
    $$
    -- Your backup trigger logic here
    $$
);

-- Schedule cleanup at 3 AM
SELECT cron.schedule(
    'cleanup-old-backups',
    '0 3 * * *',
    $$SELECT cleanup_old_backups()$$
);
```

## Verification

After installation, verify the following:

- [ ] Database tables created (`backup_configs`, `backup_records`)
- [ ] Storage bucket created and accessible
- [ ] RLS policies applied correctly
- [ ] Backup settings page loads without errors
- [ ] Test configuration passes
- [ ] Manual backup can be created
- [ ] Backup appears in history table

## Troubleshooting

### Tables Not Created

If tables are not created, check:
- Database connection permissions
- SQL migration syntax errors
- Supabase project status

**Solution**: Re-run the migration with verbose output to see errors.

### Storage Bucket Access Denied

If you get storage access errors:
- Verify bucket exists and is named `backups`
- Check RLS policies are applied
- Verify user has proper permissions

**Solution**: Manually create RLS policies from the migration file.

### Test Configuration Fails

If configuration test fails:
- Check database functions exist
- Verify storage bucket permissions
- Review error message for details

**Solution**: Run the migration again to ensure all functions are created.

## Next Steps

After installation:

1. **Configure Automated Backups**: Set up daily backups for production
2. **Test Restore Process**: Verify restore works in staging environment
3. **Set Up Monitoring**: Configure email notifications
4. **Document Procedures**: Create disaster recovery documentation
5. **Train Team**: Ensure administrators know how to use the system

## Support

For issues or questions:
- Check the troubleshooting section in BACKUP_RESTORE_QUICK_START.md
- Review backup_records table for error messages
- Check Supabase logs for detailed errors
- Contact system administrator

## Related Documentation

- [BACKUP_RESTORE_QUICK_START.md](./BACKUP_RESTORE_QUICK_START.md) - Complete user guide
- [lib/services/BACKUP_SERVICE_README.md](./lib/services/BACKUP_SERVICE_README.md) - Developer documentation
- [TASK_84_COMPLETION_SUMMARY.md](./TASK_84_COMPLETION_SUMMARY.md) - Implementation details
