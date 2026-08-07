# Backup & Restore System - Quick Start Guide

## Overview

The Backup & Restore system provides automated and manual database backup capabilities with configurable retention policies, scheduled backups, and restore functionality.

## Features

- ✅ Automated scheduled backups (daily, weekly, monthly)
- ✅ Manual backup triggers
- ✅ Configurable retention policies
- ✅ Backup verification
- ✅ Restore functionality
- ✅ Email notifications
- ✅ Backup history tracking
- ✅ Storage management
- ✅ Backup statistics dashboard

## Installation

### 1. Run Database Migration

Execute the backup system migration:

```bash
# Using Supabase CLI
supabase db push sql/backup_system_migration.sql

# Or using psql
psql -h your-db-host -U your-user -d your-database -f sql/backup_system_migration.sql
```

### 2. Create Storage Bucket

Create a storage bucket for backups in Supabase:

1. Go to Supabase Dashboard → Storage
2. Create a new bucket named `backups`
3. Set it as **Private** (not public)
4. Configure RLS policies (included in migration)

### 3. Set Up Edge Function (Production)

For production use, create a Supabase Edge Function to handle actual backup operations:

```typescript
// supabase/functions/create-backup/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  const { backupId } = await req.json()
  
  // Initialize Supabase client
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  )
  
  try {
    // 1. Get backup record
    const { data: backup } = await supabase
      .from('backup_records')
      .select('*')
      .eq('id', backupId)
      .single()
    
    // 2. Execute pg_dump
    const dumpCommand = new Deno.Command('pg_dump', {
      args: [
        '-h', Deno.env.get('DB_HOST'),
        '-U', Deno.env.get('DB_USER'),
        '-d', Deno.env.get('DB_NAME'),
        '-F', 'c', // Custom format
        '-f', `/tmp/backup_${backupId}.dump`
      ]
    })
    
    await dumpCommand.output()
    
    // 3. Upload to storage
    const file = await Deno.readFile(`/tmp/backup_${backupId}.dump`)
    const filePath = `${backup.company_id}/backup_${Date.now()}.dump`
    
    await supabase.storage
      .from('backups')
      .upload(filePath, file)
    
    // 4. Update backup record
    await supabase
      .from('backup_records')
      .update({
        status: 'completed',
        file_path: filePath,
        file_size: file.length,
        completed_at: new Date().toISOString()
      })
      .eq('id', backupId)
    
    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    // Update backup record with error
    await supabase
      .from('backup_records')
      .update({
        status: 'failed',
        error_message: error.message,
        completed_at: new Date().toISOString()
      })
      .eq('id', backupId)
    
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    })
  }
})
```

Deploy the Edge Function:

```bash
supabase functions deploy create-backup
```

### 4. Configure Scheduled Backups (Optional)

Enable pg_cron extension for automated scheduling:

```sql
-- Enable pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule backup job to run daily at 2 AM
SELECT cron.schedule(
    'daily-backup-check',
    '0 2 * * *',
    $$
    SELECT create_database_backup(id)
    FROM backup_records
    WHERE status = 'pending'
    AND DATE(started_at) = CURRENT_DATE
    $$
);

-- Schedule cleanup job to run daily at 3 AM
SELECT cron.schedule(
    'cleanup-old-backups',
    '0 3 * * *',
    $$SELECT cleanup_old_backups()$$
);
```

## Usage

### Access Backup Settings

Navigate to: **Settings → Backup & Restore**

Or directly: `/settings/backup`

### Configure Automated Backups

1. **Schedule Type**: Choose from:
   - Manual Only (no automated backups)
   - Daily (runs every day at specified time)
   - Weekly (runs on specified day of week)
   - Monthly (runs on specified day of month)

2. **Schedule Time**: Set the time for automated backups (24-hour format)

3. **Retention Days**: Number of days to keep backups (default: 30)

4. **Include Files**: Toggle to include file storage in backups

5. **Notification Emails**: Add email addresses to receive backup notifications

6. **Enable/Disable**: Toggle automated backups on/off

### Create Manual Backup

1. Go to Backup & Restore page
2. Click **"Create Backup Now"** button
3. Wait for backup to complete
4. Check backup history for status

### Download Backup

1. Go to Backup History section
2. Find the backup you want to download
3. Click the **Download** icon
4. Save the backup file to your local system

### Verify Backup

1. Go to Backup History section
2. Find the backup you want to verify
3. Click the **Verify** icon
4. Check the verification result

### Restore from Backup

⚠️ **Warning**: Restoring will replace all current data!

1. Create a backup of current state first
2. Go to Backup History section
3. Find the backup you want to restore
4. Click the **Restore** icon
5. Read the warning carefully
6. Click **"Restore Backup"** to confirm

## API Usage

### Create Manual Backup

```typescript
import { backupService } from '@/lib/services/backup'

const backup = await backupService.createManualBackup(
  companyId,
  userId
)
```

### Get Backup History

```typescript
const { data, count } = await backupService.getBackupHistory(
  companyId,
  limit,
  offset
)
```

### Download Backup

```typescript
const { url, filename } = await backupService.downloadBackup(backupId)
```

### Verify Backup

```typescript
const result = await backupService.verifyBackup(backupId)
console.log(result.valid, result.message)
```

### Restore Backup

```typescript
const result = await backupService.restoreBackup({
  backup_id: backupId,
  restore_type: 'full',
  verify_before_restore: true
})
```

## Backup Statistics

The dashboard displays:

- **Total Backups**: Total number of backups created
- **Successful**: Number of completed backups
- **Failed**: Number of failed backup attempts
- **Total Size**: Combined size of all backups

## Best Practices

### 1. Regular Backups

- Enable automated daily backups for production systems
- Keep at least 30 days of backup history
- Test restore process regularly

### 2. Retention Policy

- Balance storage costs with recovery needs
- Keep more frequent backups for recent data
- Archive older backups to cold storage

### 3. Verification

- Verify backups regularly (weekly recommended)
- Test restore process in staging environment
- Document restore procedures

### 4. Security

- Store backups in secure, encrypted storage
- Limit access to backup files
- Use separate credentials for backup operations
- Enable audit logging for backup operations

### 5. Monitoring

- Set up email notifications for backup failures
- Monitor backup completion times
- Track storage usage
- Alert on backup size anomalies

## Troubleshooting

### Backup Fails to Start

**Issue**: Backup status remains "pending"

**Solutions**:
- Check Edge Function is deployed and running
- Verify database credentials
- Check storage bucket permissions
- Review error logs in backup_records table

### Backup Takes Too Long

**Issue**: Backup process times out

**Solutions**:
- Increase Edge Function timeout
- Consider incremental backups
- Optimize database size (archive old data)
- Use compression

### Cannot Download Backup

**Issue**: Download link doesn't work

**Solutions**:
- Check storage bucket permissions
- Verify file_path in backup_records
- Ensure signed URL hasn't expired
- Check RLS policies on storage

### Restore Fails

**Issue**: Restore process fails

**Solutions**:
- Verify backup integrity first
- Check database permissions
- Ensure sufficient disk space
- Review error message in logs

## Database Schema

### backup_configs

Stores backup configuration per company:

```sql
- id: UUID (primary key)
- company_id: UUID (foreign key)
- schedule_type: VARCHAR (daily/weekly/monthly/manual)
- schedule_time: TIME
- schedule_day: INTEGER
- is_active: BOOLEAN
- retention_days: INTEGER
- include_files: BOOLEAN
- notification_emails: TEXT[]
- created_at: TIMESTAMP
- updated_at: TIMESTAMP
```

### backup_records

Stores backup history:

```sql
- id: UUID (primary key)
- company_id: UUID (foreign key)
- backup_type: VARCHAR (full/incremental/manual)
- status: VARCHAR (pending/in_progress/completed/failed)
- file_path: TEXT
- file_size: BIGINT
- started_at: TIMESTAMP
- completed_at: TIMESTAMP
- error_message: TEXT
- created_by: UUID
- metadata: JSONB
```

## Security Considerations

1. **Access Control**: Only authorized users can create/restore backups
2. **Encryption**: Backups are encrypted at rest in Supabase Storage
3. **Audit Trail**: All backup operations are logged
4. **RLS Policies**: Row-level security ensures data isolation
5. **Signed URLs**: Temporary download links with expiration

## Performance Considerations

1. **Backup Size**: Large databases may take longer to backup
2. **Compression**: Use compressed backup format to save space
3. **Incremental Backups**: Consider for very large databases
4. **Off-Peak Hours**: Schedule backups during low-traffic periods
5. **Storage Costs**: Monitor and optimize retention policies

## Support

For issues or questions:

1. Check the troubleshooting section above
2. Review backup_records table for error messages
3. Check Supabase Edge Function logs
4. Contact system administrator

## Related Documentation

- [Supabase Storage Documentation](https://supabase.com/docs/guides/storage)
- [Supabase Edge Functions](https://supabase.com/docs/guides/functions)
- [PostgreSQL Backup Documentation](https://www.postgresql.org/docs/current/backup.html)
