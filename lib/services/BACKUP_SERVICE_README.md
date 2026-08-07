# Backup Service Documentation

## Overview

The `BackupService` provides comprehensive backup and restore functionality for the ERP system, including automated scheduling, manual triggers, verification, and restore capabilities.

## Class: BackupService

Extends `BaseService` to provide backup-specific operations.

## Methods

### getBackupConfig(companyId: string)

Retrieves the backup configuration for a company.

**Parameters:**
- `companyId` (string): The company ID

**Returns:** `Promise<BackupConfig | null>`

**Example:**
```typescript
const config = await backupService.getBackupConfig(companyId)
if (config) {
  console.log('Backup schedule:', config.schedule_type)
}
```

---

### saveBackupConfig(config: Partial<BackupConfig>)

Creates or updates backup configuration.

**Parameters:**
- `config` (Partial<BackupConfig>): Configuration object

**Returns:** `Promise<BackupConfig>`

**Example:**
```typescript
const config = await backupService.saveBackupConfig({
  company_id: companyId,
  schedule_type: 'daily',
  schedule_time: '02:00',
  retention_days: 30,
  is_active: true,
  include_files: true,
  notification_emails: ['admin@example.com']
})
```

---

### createManualBackup(companyId: string, userId: string)

Triggers a manual backup immediately.

**Parameters:**
- `companyId` (string): The company ID
- `userId` (string): The user initiating the backup

**Returns:** `Promise<BackupRecord>`

**Example:**
```typescript
const backup = await backupService.createManualBackup(
  user.company_id,
  user.id
)
console.log('Backup started:', backup.id)
```

---

### getBackupHistory(companyId: string, limit?: number, offset?: number)

Retrieves backup history with pagination.

**Parameters:**
- `companyId` (string): The company ID
- `limit` (number, optional): Number of records to return (default: 50)
- `offset` (number, optional): Number of records to skip (default: 0)

**Returns:** `Promise<{ data: BackupRecord[]; count: number }>`

**Example:**
```typescript
const { data, count } = await backupService.getBackupHistory(
  companyId,
  20,
  0
)
console.log(`Showing ${data.length} of ${count} backups`)
```

---

### downloadBackup(backupId: string)

Generates a signed URL for downloading a backup file.

**Parameters:**
- `backupId` (string): The backup record ID

**Returns:** `Promise<{ url: string; filename: string }>`

**Example:**
```typescript
const { url, filename } = await backupService.downloadBackup(backupId)

// Create download link
const link = document.createElement('a')
link.href = url
link.download = filename
link.click()
```

---

### verifyBackup(backupId: string)

Verifies the integrity of a backup.

**Parameters:**
- `backupId` (string): The backup record ID

**Returns:** `Promise<{ valid: boolean; message: string }>`

**Example:**
```typescript
const result = await backupService.verifyBackup(backupId)
if (result.valid) {
  console.log('Backup is valid')
} else {
  console.error('Backup verification failed:', result.message)
}
```

---

### restoreBackup(request: RestoreRequest)

Restores database from a backup.

**Parameters:**
- `request` (RestoreRequest): Restore configuration
  - `backup_id` (string): Backup to restore from
  - `restore_type` ('full' | 'selective'): Type of restore
  - `tables` (string[], optional): Tables to restore (for selective)
  - `verify_before_restore` (boolean): Verify backup before restoring

**Returns:** `Promise<{ success: boolean; message: string }>`

**Example:**
```typescript
const result = await backupService.restoreBackup({
  backup_id: backupId,
  restore_type: 'full',
  verify_before_restore: true
})

if (result.success) {
  console.log('Restore completed successfully')
}
```

---

### cleanupOldBackups(companyId: string)

Deletes old backups based on retention policy.

**Parameters:**
- `companyId` (string): The company ID

**Returns:** `Promise<number>` - Number of backups deleted

**Example:**
```typescript
const deleted = await backupService.cleanupOldBackups(companyId)
console.log(`Deleted ${deleted} old backups`)
```

---

### getBackupStats(companyId: string)

Retrieves backup statistics for a company.

**Parameters:**
- `companyId` (string): The company ID

**Returns:** `Promise<BackupStats>`

**Example:**
```typescript
const stats = await backupService.getBackupStats(companyId)
console.log('Total backups:', stats.total_backups)
console.log('Success rate:', 
  (stats.successful_backups / stats.total_backups * 100).toFixed(2) + '%'
)
```

---

### testBackupConfig(companyId: string)

Tests backup configuration validity.

**Parameters:**
- `companyId` (string): The company ID

**Returns:** `Promise<{ success: boolean; message: string }>`

**Example:**
```typescript
const result = await backupService.testBackupConfig(companyId)
if (result.success) {
  console.log('Configuration is valid')
} else {
  console.error('Configuration error:', result.message)
}
```

## Types

### BackupConfig

```typescript
interface BackupConfig {
  id: string
  company_id: string
  schedule_type: 'daily' | 'weekly' | 'monthly' | 'manual'
  schedule_time?: string // HH:MM format
  schedule_day?: number // 0-6 for weekly, 1-31 for monthly
  is_active: boolean
  retention_days: number
  include_files: boolean
  notification_emails: string[]
  created_at: string
  updated_at: string
}
```

### BackupRecord

```typescript
interface BackupRecord {
  id: string
  company_id: string
  backup_type: 'full' | 'incremental' | 'manual'
  status: 'pending' | 'in_progress' | 'completed' | 'failed'
  file_path?: string
  file_size?: number
  started_at: string
  completed_at?: string
  error_message?: string
  created_by?: string
  metadata?: Record<string, any>
}
```

### RestoreRequest

```typescript
interface RestoreRequest {
  backup_id: string
  restore_type: 'full' | 'selective'
  tables?: string[]
  verify_before_restore: boolean
}
```

## Usage Examples

### Complete Backup Workflow

```typescript
import { backupService } from '@/lib/services/backup'

// 1. Configure automated backups
const config = await backupService.saveBackupConfig({
  company_id: companyId,
  schedule_type: 'daily',
  schedule_time: '02:00',
  retention_days: 30,
  is_active: true,
  include_files: true,
  notification_emails: ['admin@example.com']
})

// 2. Test configuration
const testResult = await backupService.testBackupConfig(companyId)
if (!testResult.success) {
  throw new Error(testResult.message)
}

// 3. Create manual backup
const backup = await backupService.createManualBackup(companyId, userId)

// 4. Wait for completion (poll status)
let status = 'pending'
while (status === 'pending' || status === 'in_progress') {
  await new Promise(resolve => setTimeout(resolve, 5000))
  const { data } = await backupService.getBackupHistory(companyId, 1)
  status = data[0].status
}

// 5. Verify backup
const verification = await backupService.verifyBackup(backup.id)
if (!verification.valid) {
  throw new Error('Backup verification failed')
}

// 6. Download backup (optional)
const { url, filename } = await backupService.downloadBackup(backup.id)
console.log('Download URL:', url)
```

### Restore Workflow

```typescript
// 1. Get backup history
const { data: backups } = await backupService.getBackupHistory(companyId)

// 2. Select backup to restore
const backupToRestore = backups[0]

// 3. Verify backup before restore
const verification = await backupService.verifyBackup(backupToRestore.id)
if (!verification.valid) {
  throw new Error('Cannot restore invalid backup')
}

// 4. Create backup of current state
const currentBackup = await backupService.createManualBackup(companyId, userId)

// 5. Restore from backup
const result = await backupService.restoreBackup({
  backup_id: backupToRestore.id,
  restore_type: 'full',
  verify_before_restore: true
})

if (result.success) {
  console.log('Restore completed successfully')
} else {
  console.error('Restore failed:', result.message)
}
```

### Cleanup Old Backups

```typescript
// Manual cleanup
const deleted = await backupService.cleanupOldBackups(companyId)
console.log(`Cleaned up ${deleted} old backups`)

// Or schedule automatic cleanup (in cron job)
async function scheduledCleanup() {
  const companies = await getAllCompanies()
  
  for (const company of companies) {
    try {
      const deleted = await backupService.cleanupOldBackups(company.id)
      console.log(`Company ${company.name}: Deleted ${deleted} backups`)
    } catch (error) {
      console.error(`Cleanup failed for ${company.name}:`, error)
    }
  }
}
```

## Error Handling

All methods throw errors that should be caught and handled:

```typescript
try {
  const backup = await backupService.createManualBackup(companyId, userId)
} catch (error) {
  if (error.message.includes('permission')) {
    // Handle permission error
    toast.error('You do not have permission to create backups')
  } else if (error.message.includes('storage')) {
    // Handle storage error
    toast.error('Storage is full or unavailable')
  } else {
    // Handle generic error
    toast.error('Failed to create backup')
  }
  console.error('Backup error:', error)
}
```

## Best Practices

1. **Always verify backups** before relying on them for restore
2. **Test restore process** regularly in a staging environment
3. **Monitor backup completion** and set up alerts for failures
4. **Keep retention policy** balanced between storage costs and recovery needs
5. **Create backup before restore** to avoid data loss
6. **Use automated backups** for production systems
7. **Store backups securely** with encryption and access controls
8. **Document restore procedures** for disaster recovery

## Integration with UI

The service is designed to work seamlessly with the backup settings page:

```typescript
// In your React component
import { backupService } from '@/lib/services/backup'
import { useAuth } from '@/contexts/AuthContext'

function BackupSettings() {
  const { user } = useAuth()
  
  const handleCreateBackup = async () => {
    try {
      await backupService.createManualBackup(user.company_id, user.id)
      toast.success('Backup started')
    } catch (error) {
      toast.error('Failed to create backup')
    }
  }
  
  return (
    <Button onClick={handleCreateBackup}>
      Create Backup
    </Button>
  )
}
```

## Performance Considerations

- Backups can be resource-intensive for large databases
- Use incremental backups for very large datasets
- Schedule backups during off-peak hours
- Monitor backup duration and optimize if needed
- Consider compression to reduce storage costs

## Security Notes

- All backup operations are protected by RLS policies
- Only users with appropriate permissions can create/restore backups
- Backup files are stored in private storage buckets
- Download URLs are signed and expire after 1 hour
- All operations are logged in audit trail

## Troubleshooting

### Backup stuck in "pending" status
- Check if Edge Function is deployed
- Verify database credentials
- Check Edge Function logs

### Cannot download backup
- Verify file exists in storage
- Check RLS policies on storage bucket
- Ensure signed URL hasn't expired

### Restore fails
- Verify backup integrity first
- Check database permissions
- Ensure sufficient disk space
- Review error message in backup_records

## Related Services

- `BaseService`: Parent class providing common functionality
- `AuditService`: Logs all backup operations
- `NotificationService`: Sends backup completion notifications

## Database Functions

The service relies on these PostgreSQL functions:

- `create_database_backup()`: Creates backup
- `verify_backup()`: Verifies backup integrity
- `restore_from_backup()`: Restores from backup
- `get_backup_statistics()`: Returns statistics
- `cleanup_old_backups()`: Removes old backups
- `test_backup_function()`: Tests configuration

## Future Enhancements

- Incremental backup support
- Point-in-time recovery
- Backup compression options
- Multi-region backup replication
- Backup encryption with custom keys
- Selective table restore
- Backup scheduling UI improvements
