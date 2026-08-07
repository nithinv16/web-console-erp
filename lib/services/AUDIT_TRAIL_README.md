# Audit Trail Service - Technical Documentation

## Overview

The Audit Trail Service provides comprehensive audit logging capabilities for the ERP system, including enhanced search, filtering, reporting, and retention management.

## Architecture

### Service Layer
- **AuditService**: Main service class for audit operations
- **Singleton Pattern**: Exported as `auditService` for consistent usage
- **Supabase Integration**: Uses Supabase client for database operations

### Database Layer
- **erp_audit_logs**: Main audit log table
- **erp_audit_logs_archive**: Archive table for old logs
- **audit_retention_policies**: Retention policy configuration per company
- **Database Functions**: PostgreSQL functions for reports and statistics

## Core Interfaces

### CreateAuditLogParams
```typescript
interface CreateAuditLogParams {
  userId: string;           // User performing the action
  companyId: string;        // Company context
  action: string;           // Action performed (create, update, delete, etc.)
  module: ModuleName;       // Module/entity type
  recordId?: string;        // ID of affected record
  oldValues?: Record<string, any>;  // Previous values (for updates)
  newValues?: Record<string, any>;  // New values (for creates/updates)
  ipAddress?: string;       // User's IP address
  userAgent?: string;       // Browser/device user agent
}
```

### AuditLogFilter
```typescript
interface AuditLogFilter {
  companyId?: string;       // Filter by company
  userId?: string;          // Filter by user
  module?: ModuleName;      // Filter by module
  action?: string;          // Filter by action
  startDate?: string;       // Start of date range
  endDate?: string;         // End of date range
  recordId?: string;        // Filter by record ID
  ipAddress?: string;       // Filter by IP address
  searchTerm?: string;      // Search across multiple fields
  limit?: number;           // Page size
  offset?: number;          // Page offset
}
```

### AuditRetentionPolicy
```typescript
interface AuditRetentionPolicy {
  id?: string;
  company_id: string;
  retention_days: number;           // Days to keep logs
  archive_enabled: boolean;         // Archive before deletion
  archive_location?: string;        // Archive storage location
  auto_cleanup_enabled: boolean;    // Auto cleanup old logs
  created_at?: string;
  updated_at?: string;
}
```

## Key Methods

### createAuditLog()
Creates a new audit log entry with full context including IP and user agent.

**Parameters:**
- `params: CreateAuditLogParams`

**Returns:**
- `Promise<{ success: boolean; error?: string }>`

**Example:**
```typescript
await auditService.createAuditLog({
  userId: 'user-uuid',
  companyId: 'company-uuid',
  action: 'update',
  module: 'products',
  recordId: 'product-uuid',
  oldValues: { price: 100 },
  newValues: { price: 120 },
  ipAddress: '192.168.1.100',
  userAgent: 'Mozilla/5.0...',
});
```

### getAuditLogs()
Retrieves audit logs with advanced filtering, search, and pagination.

**Features:**
- Multi-field search
- Date range filtering
- Module and action filtering
- IP address filtering
- User filtering
- Pagination support
- Total count included

**Parameters:**
- `filter: AuditLogFilter`

**Returns:**
- `Promise<{ data: AuditLog[] | null; count?: number; error?: string }>`

**Example:**
```typescript
const result = await auditService.getAuditLogs({
  companyId: 'company-uuid',
  module: 'products',
  action: 'update',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
  limit: 50,
  offset: 0,
});
```

### generateAuditReport()
Generates various types of audit reports for analysis and compliance.

**Report Types:**
- `user_activity`: Actions by user and module
- `data_changes`: Creates, updates, deletes by module
- `security_events`: Login attempts, failures, sessions
- `compliance`: Daily activity summary

**Parameters:**
- `params: AuditReportParams`

**Returns:**
- `Promise<{ data: any | null; error?: string }>`

**Example:**
```typescript
const report = await auditService.generateAuditReport({
  companyId: 'company-uuid',
  reportType: 'user_activity',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
  userId: 'user-uuid', // optional
  module: 'products',  // optional
});
```

### exportAuditLogs()
Exports filtered audit logs to CSV format.

**Features:**
- Respects all filters
- Maximum 10,000 records per export
- CSV format with headers
- Proper escaping of special characters

**Parameters:**
- `filter: AuditLogFilter`

**Returns:**
- `Promise<{ data: string | null; error?: string }>`

**Example:**
```typescript
const result = await auditService.exportAuditLogs({
  companyId: 'company-uuid',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
});

if (result.data) {
  // Download CSV
  const blob = new Blob([result.data], { type: 'text/csv' });
  // ... trigger download
}
```

### Retention Management

#### getRetentionPolicy()
Retrieves the retention policy for a company.

**Parameters:**
- `companyId: string`

**Returns:**
- `Promise<{ data: AuditRetentionPolicy | null; error?: string }>`

#### setRetentionPolicy()
Sets or updates the retention policy for a company.

**Parameters:**
- `policy: AuditRetentionPolicy`

**Returns:**
- `Promise<{ success: boolean; error?: string }>`

#### cleanupOldLogs()
Manually triggers cleanup of old audit logs based on retention policy.

**Parameters:**
- `companyId?: string` - Optional company ID
- `daysToKeep?: number` - Optional override for retention days

**Returns:**
- `Promise<{ success: boolean; deletedCount?: number; error?: string }>`

**Example:**
```typescript
// Cleanup based on company's retention policy
const result = await auditService.cleanupOldLogs('company-uuid');

// Cleanup with custom retention
const result = await auditService.cleanupOldLogs('company-uuid', 180);
```

#### archiveOldLogs()
Archives old logs to archive table before deletion.

**Parameters:**
- `companyId: string`

**Returns:**
- `Promise<{ success: boolean; archivedCount?: number; error?: string }>`

**Example:**
```typescript
const result = await auditService.archiveOldLogs('company-uuid');
console.log(`Archived ${result.archivedCount} logs`);
```

### getAuditStatistics()
Retrieves comprehensive statistics about audit logs.

**Metrics Included:**
- Total log count
- Unique users
- Unique IP addresses
- Actions by module
- Actions by type
- Top users by activity
- Hourly distribution

**Parameters:**
- `companyId: string`
- `startDate: string`
- `endDate: string`

**Returns:**
- `Promise<{ data: any | null; error?: string }>`

**Example:**
```typescript
const stats = await auditService.getAuditStatistics(
  'company-uuid',
  '2024-01-01',
  '2024-01-31'
);

console.log(`Total logs: ${stats.data[0].total_logs}`);
console.log(`Unique users: ${stats.data[0].unique_users}`);
```

## Helper Methods

### logAuthEvent()
Convenience method for logging authentication events.

**Parameters:**
- `userId: string`
- `action: 'login' | 'logout' | 'login_failed' | 'session_timeout'`
- `metadata?: Record<string, any>`

**Example:**
```typescript
await auditService.logAuthEvent(userId, 'login', {
  ip_address: req.ip,
  user_agent: req.headers['user-agent'],
});
```

### logDataAccess()
Convenience method for logging data access events.

**Parameters:**
- `userId: string`
- `companyId: string`
- `module: ModuleName`
- `recordId: string`
- `action: 'view' | 'export' | 'print'`

**Example:**
```typescript
await auditService.logDataAccess(
  userId,
  companyId,
  'products',
  productId,
  'view'
);
```

### logDataModification()
Convenience method for logging data modifications.

**Parameters:**
- `userId: string`
- `companyId: string`
- `module: ModuleName`
- `recordId: string`
- `action: 'create' | 'update' | 'delete'`
- `oldValues?: Record<string, any>`
- `newValues?: Record<string, any>`

**Example:**
```typescript
await auditService.logDataModification(
  userId,
  companyId,
  'products',
  productId,
  'update',
  { price: 100, stock: 50 },
  { price: 120, stock: 45 }
);
```

## Database Functions

### generate_audit_report()
PostgreSQL function that generates various audit reports.

**Parameters:**
- `p_company_id: UUID`
- `p_report_type: TEXT`
- `p_start_date: TIMESTAMP`
- `p_end_date: TIMESTAMP`
- `p_user_id: UUID` (optional)
- `p_module: TEXT` (optional)

**Returns:** JSONB report data

### get_audit_statistics()
PostgreSQL function that calculates audit statistics.

**Parameters:**
- `p_company_id: UUID`
- `p_start_date: TIMESTAMP`
- `p_end_date: TIMESTAMP`

**Returns:** Statistics record with multiple metrics

### auto_cleanup_audit_logs()
PostgreSQL function for automatic cleanup based on retention policies.

**Execution:** Can be scheduled via pg_cron or called manually

## Performance Considerations

### Indexes
The following indexes are created for optimal performance:
- `idx_audit_logs_ip_address`: IP address lookups
- `idx_audit_logs_user_agent`: User agent searches
- `idx_audit_logs_record_id`: Record-specific queries
- `idx_audit_logs_created_at`: Date range queries
- `idx_audit_logs_composite`: Combined company/module/date queries

### Query Optimization
- Use pagination for large result sets
- Apply filters to reduce data volume
- Use date ranges to limit scope
- Archive old logs regularly

### Archiving Strategy
- Archive logs older than retention period
- Keep archive table separate for performance
- Consider external storage for very old archives
- Implement automated archiving schedule

## Security

### Row Level Security (RLS)
- Users can only view logs for their company
- Admins can manage retention policies
- Archive logs follow same RLS rules

### Audit Log Immutability
- Logs cannot be modified after creation
- Only deletion through retention policies
- Archive maintains original timestamps

### Data Privacy
- Sensitive data should be masked in logs
- PII should be handled according to regulations
- User agents and IPs are logged for security

## Integration Examples

### Middleware Integration
```typescript
// In API middleware
export async function auditMiddleware(req, res, next) {
  const startTime = Date.now();
  
  res.on('finish', async () => {
    if (req.user && req.method !== 'GET') {
      await auditService.createAuditLog({
        userId: req.user.id,
        companyId: req.user.company_id,
        action: req.method.toLowerCase(),
        module: req.path.split('/')[2], // Extract module from path
        recordId: req.params.id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        newValues: req.body,
      });
    }
  });
  
  next();
}
```

### React Hook Integration
```typescript
// Custom hook for audit logging
export function useAuditLog() {
  const { user } = useAuth();
  
  const logAction = useCallback(async (
    action: string,
    module: ModuleName,
    recordId?: string,
    data?: any
  ) => {
    if (!user) return;
    
    await auditService.createAuditLog({
      userId: user.id,
      companyId: user.company_id,
      action,
      module,
      recordId,
      newValues: data,
      ipAddress: await getClientIP(),
      userAgent: navigator.userAgent,
    });
  }, [user]);
  
  return { logAction };
}
```

## Maintenance

### Regular Tasks
1. **Monitor Log Volume**: Check growth rate and adjust retention
2. **Review Statistics**: Analyze patterns and anomalies
3. **Archive Old Logs**: Run archiving before cleanup
4. **Cleanup Old Logs**: Remove logs beyond retention period
5. **Export for Compliance**: Regular exports for audit purposes

### Scheduled Jobs
Consider setting up:
- Daily statistics generation
- Weekly archiving of old logs
- Monthly cleanup based on retention
- Quarterly compliance reports

## Troubleshooting

### High Log Volume
- Reduce retention period
- Enable archiving
- Implement log sampling for high-frequency actions
- Consider external log storage

### Slow Queries
- Check index usage with EXPLAIN
- Add additional indexes if needed
- Reduce date range in queries
- Use pagination effectively

### Archive Issues
- Verify archive table exists
- Check storage space
- Validate RLS policies
- Test archive function manually

## Future Enhancements

Potential improvements:
1. Real-time log streaming
2. Advanced analytics and ML-based anomaly detection
3. Integration with SIEM systems
4. Blockchain-based log integrity
5. Multi-region log replication
6. Custom report builder UI
7. Automated compliance report generation
8. Log correlation and pattern detection
