# Audit Trail Enhancement - Quick Start Guide

## Overview

The Audit Trail Enhancement provides comprehensive logging, search, filtering, reporting, and retention management for all system activities. This implementation satisfies requirements 1.4 and 17.6.

## Features

### 1. Enhanced Audit Logging
- **IP Address Tracking**: Captures the IP address of users performing actions
- **User Agent Tracking**: Records browser and device information
- **Detailed Change Tracking**: Stores old and new values for data modifications
- **Comprehensive Coverage**: Logs all CRUD operations, authentication events, and data access

### 2. Advanced Search and Filtering
- **Multi-field Search**: Search across actions, record IDs, and IP addresses
- **Module Filtering**: Filter logs by specific modules (users, products, orders, etc.)
- **Action Filtering**: Filter by action types (create, update, delete, login, etc.)
- **Date Range Filtering**: View logs within specific time periods
- **IP Address Filtering**: Track activities from specific IP addresses
- **User Filtering**: View all activities by a specific user

### 3. Audit Reports
- **User Activity Report**: Summary of actions by user and module
- **Data Changes Report**: Breakdown of creates, updates, and deletes by module
- **Security Events Report**: Login attempts, failures, and session events
- **Compliance Report**: Daily activity summary for compliance auditing

### 4. Export Functionality
- **CSV Export**: Export filtered audit logs to CSV format
- **Configurable Exports**: Export based on current filters
- **Large Dataset Support**: Handles up to 10,000 records per export

### 5. Retention Policies
- **Configurable Retention**: Set how long to keep audit logs (default: 365 days)
- **Automatic Archiving**: Archive old logs to separate table before deletion
- **Auto Cleanup**: Automatically delete logs older than retention period
- **Manual Controls**: Trigger cleanup or archiving on demand

### 6. Statistics Dashboard
- **Total Logs**: Count of all audit entries
- **Unique Users**: Number of distinct users with activity
- **Unique IPs**: Number of distinct IP addresses
- **Actions by Module**: Breakdown of activity by module
- **Actions by Type**: Distribution of action types
- **Hourly Distribution**: Activity patterns throughout the day

## Quick Start

### 1. Run the Migration

```sql
-- Execute the migration script
psql -U your_user -d your_database -f sql/audit_trail_enhancement_migration.sql
```

### 2. Access the Audit Trail Page

Navigate to: `/settings/audit-trail`

### 3. View Audit Logs

1. Select date range (defaults to last 7 days)
2. Apply filters as needed (module, action, user, IP)
3. Click "Search" to load logs
4. Click the info icon on any row to view full details

### 4. Export Logs

1. Apply desired filters
2. Click "Export CSV" button
3. File will download automatically

### 5. Configure Retention Policy

1. Go to "Retention Policy" tab
2. Set retention days (e.g., 365)
3. Enable/disable archiving
4. Enable/disable auto cleanup
5. Click "Save Policy"

### 6. View Statistics

1. Go to "Statistics" tab
2. Select date range
3. Click "Search" to load statistics
4. View metrics and charts

## Usage Examples

### Example 1: Track User Login Activity

```typescript
import { auditService } from '@/lib/services/audit';

// Log successful login
await auditService.logAuthEvent(
  userId,
  'login',
  { ip_address: req.ip, user_agent: req.headers['user-agent'] }
);

// Log failed login
await auditService.logAuthEvent(
  userId,
  'login_failed',
  { ip_address: req.ip, reason: 'invalid_password' }
);
```

### Example 2: Log Data Modifications

```typescript
// Log product update
await auditService.logDataModification(
  userId,
  companyId,
  'products',
  productId,
  'update',
  { price: 100 }, // old values
  { price: 120 }  // new values
);
```

### Example 3: Search Audit Logs

```typescript
// Search logs by IP address
const result = await auditService.getAuditLogs({
  companyId: 'company-uuid',
  ipAddress: '192.168.1.100',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
});
```

### Example 4: Generate Compliance Report

```typescript
const report = await auditService.generateAuditReport({
  companyId: 'company-uuid',
  reportType: 'compliance',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
});
```

### Example 5: Export Audit Logs

```typescript
const csvData = await auditService.exportAuditLogs({
  companyId: 'company-uuid',
  module: 'finance',
  startDate: '2024-01-01',
  endDate: '2024-01-31',
});

// Download the CSV
const blob = new Blob([csvData.data], { type: 'text/csv' });
const url = window.URL.createObjectURL(blob);
// ... trigger download
```

## API Reference

### AuditService Methods

#### `createAuditLog(params: CreateAuditLogParams)`
Creates a new audit log entry with IP and user agent information.

#### `getAuditLogs(filter: AuditLogFilter)`
Retrieves audit logs with advanced filtering and search capabilities.

#### `generateAuditReport(params: AuditReportParams)`
Generates various types of audit reports for analysis.

#### `exportAuditLogs(filter: AuditLogFilter)`
Exports filtered audit logs to CSV format.

#### `getRetentionPolicy(companyId: string)`
Retrieves the audit retention policy for a company.

#### `setRetentionPolicy(policy: AuditRetentionPolicy)`
Sets or updates the audit retention policy.

#### `cleanupOldLogs(companyId?: string, daysToKeep?: number)`
Manually triggers cleanup of old audit logs.

#### `archiveOldLogs(companyId: string)`
Archives old logs to the archive table before deletion.

#### `getAuditStatistics(companyId: string, startDate: string, endDate: string)`
Retrieves statistical analysis of audit logs.

## Database Schema

### audit_retention_policies
Stores retention policies per company:
- `retention_days`: Number of days to keep logs
- `archive_enabled`: Whether to archive before deletion
- `auto_cleanup_enabled`: Whether to automatically cleanup old logs

### erp_audit_logs_archive
Archive table for old audit logs with same structure as main table plus `archived_at` timestamp.

## Best Practices

1. **Regular Monitoring**: Review audit logs regularly for suspicious activity
2. **Retention Policy**: Set appropriate retention based on compliance requirements
3. **Archive Important Logs**: Enable archiving for critical audit data
4. **Export for Analysis**: Regularly export logs for external analysis
5. **IP Tracking**: Always capture IP addresses for security events
6. **User Agent Logging**: Log user agents to identify device/browser issues

## Security Considerations

1. **Row Level Security**: Audit logs are protected by RLS policies
2. **Company Isolation**: Users can only view logs for their company
3. **Admin Access**: Only admins can manage retention policies
4. **Immutable Logs**: Audit logs cannot be modified, only created
5. **Secure Export**: Exports are limited to 10,000 records to prevent abuse

## Compliance

This implementation helps meet various compliance requirements:

- **GDPR**: Track data access and modifications
- **SOX**: Maintain audit trail of financial transactions
- **HIPAA**: Log access to sensitive data
- **ISO 27001**: Security event logging and monitoring

## Troubleshooting

### Issue: Logs not appearing
- Check date range filters
- Verify user has access to company
- Check RLS policies are enabled

### Issue: Export fails
- Reduce date range (max 10,000 records)
- Check browser console for errors
- Verify sufficient permissions

### Issue: Cleanup not working
- Verify retention policy is saved
- Check auto_cleanup_enabled is true
- Manually trigger cleanup to test

## Support

For issues or questions:
1. Check the main documentation
2. Review the migration script comments
3. Examine the service implementation
4. Contact system administrator
