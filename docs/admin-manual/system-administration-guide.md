# System Administration Guide

## Table of Contents

1. [Overview](#overview)
2. [User Management](#user-management)
3. [Company and Warehouse Setup](#company-and-warehouse-setup)
4. [Role-Based Access Control](#role-based-access-control)
5. [System Monitoring](#system-monitoring)
6. [Database Management](#database-management)
7. [System Maintenance](#system-maintenance)
8. [Audit Trail Management](#audit-trail-management)

## Overview

This guide provides comprehensive instructions for system administrators to manage the DukaaOn ERP system effectively. It covers user management, system configuration, monitoring, and maintenance tasks.

### Administrator Responsibilities

- **User Management**: Create, modify, and deactivate user accounts
- **Access Control**: Assign roles and permissions
- **System Configuration**: Configure system-wide settings
- **Monitoring**: Monitor system health and performance
- **Maintenance**: Perform regular maintenance tasks
- **Security**: Ensure system security and compliance
- **Backup**: Manage backup and restore procedures
- **Support**: Provide first-level support to users

## User Management

### Creating New Users

**Prerequisites:**
- Administrator or User Manager role
- User's email address or phone number

**Steps:**

1. Navigate to **Settings > Users**
2. Click **Add New User**
3. Fill in user details:
   - Email address (required)
   - Phone number (optional)
   - First name and last name
   - Department
   - Employee ID (if applicable)
4. Assign role(s) to the user
5. Set user status (Active/Inactive)
6. Click **Create User**

**Post-Creation:**
- User receives OTP for first login
- User must complete profile setup
- Verify user can access assigned modules

### Modifying User Accounts

**To Update User Information:**

1. Navigate to **Settings > Users**
2. Search for and select the user
3. Click **Edit**
4. Update required fields
5. Click **Save Changes**

**To Change User Roles:**

1. Navigate to **Settings > Users**
2. Select the user
3. Go to **Roles & Permissions** tab
4. Add or remove roles
5. Click **Update Roles**

**Important**: Role changes take effect immediately. Active sessions may need to be refreshed.

### Deactivating Users

**When to Deactivate:**
- Employee termination
- Extended leave
- Security concerns
- Account compromise

**Steps:**

1. Navigate to **Settings > Users**
2. Select the user
3. Click **Deactivate**
4. Provide reason for deactivation
5. Confirm deactivation

**Effects of Deactivation:**
- User cannot log in
- Active sessions are terminated
- User data is retained
- Audit trail is preserved
- Can be reactivated later

### Resetting User Passwords

**For OTP-Based Authentication:**

1. Navigate to **Settings > Users**
2. Select the user
3. Click **Reset Authentication**
4. User receives new OTP on registered phone/email
5. User must complete authentication setup

### Bulk User Operations

**Importing Users:**

1. Navigate to **Settings > Users**
2. Click **Import Users**
3. Download CSV template
4. Fill in user details
5. Upload completed CSV
6. Review validation results
7. Confirm import

**CSV Format:**
```csv
email,phone,first_name,last_name,department,role,status
user@example.com,+919876543210,John,Doe,Sales,Sales Representative,active
```

## Company and Warehouse Setup

### Creating a New Company

**Prerequisites:**
- System Administrator role
- Company registration details
- Tax registration numbers

**Steps:**

1. Navigate to **Settings > Companies**
2. Click **Add Company**
3. Fill in company details:
   - Company name
   - Registration number
   - GST number (India)
   - PAN number (India)
   - Address details
   - Contact information
4. Configure company settings:
   - Fiscal year start date
   - Base currency
   - Tax settings
   - Number sequences
5. Upload company logo
6. Click **Create Company**

**Post-Creation Tasks:**
- Set up chart of accounts
- Configure workflows
- Create warehouses
- Set up users

### Managing Warehouses

**Creating a Warehouse:**

1. Navigate to **Inventory > Warehouses**
2. Click **Add Warehouse**
3. Fill in warehouse details:
   - Warehouse code (unique)
   - Warehouse name
   - Company association
   - Address
   - Manager assignment
   - Capacity (optional)
4. Click **Create Warehouse**

**Warehouse Configuration:**

- **Stock Locations**: Define bin locations within warehouse
- **Capacity Management**: Set maximum capacity and alerts
- **Operating Hours**: Configure warehouse working hours
- **Shipping Methods**: Define available shipping methods

### Multi-Company Management

**Switching Between Companies:**

Users with access to multiple companies can switch context:

1. Click company selector in top navigation
2. Select desired company
3. System reloads with company context

**Company Isolation:**

- Data is strictly isolated by company
- Users only see data for companies they have access to
- Row-level security enforces isolation at database level

## Role-Based Access Control

### Understanding Roles

**System Roles:**
- **System Administrator**: Full system access
- **Company Administrator**: Full access within company
- **Department Manager**: Department-level access
- **User**: Standard user access

**Module-Specific Roles:**
- **Inventory Manager**: Inventory module access
- **Purchase Manager**: Procurement access
- **Sales Manager**: Sales module access
- **Finance Manager**: Financial module access
- **HR Manager**: HR module access

### Creating Custom Roles

1. Navigate to **Settings > Roles & Permissions**
2. Click **Create Role**
3. Enter role details:
   - Role code (unique)
   - Role name
   - Description
4. Select permissions by module:
   - View
   - Create
   - Edit
   - Delete
   - Approve
5. Set conditions (optional):
   - Department restrictions
   - Warehouse restrictions
   - Value limits
6. Click **Create Role**

### Permission Management

**Permission Levels:**

- **None**: No access
- **View**: Read-only access
- **Create**: Can create new records
- **Edit**: Can modify existing records
- **Delete**: Can delete records
- **Approve**: Can approve workflows

**Best Practices:**

- Follow principle of least privilege
- Review permissions regularly
- Document custom roles
- Test role assignments before deployment
- Audit permission changes

### Assigning Permissions

**To Assign Role to User:**

1. Navigate to **Settings > Users**
2. Select user
3. Click **Assign Roles**
4. Select one or more roles
5. Set effective dates (optional)
6. Click **Assign**

**To Grant Direct Permissions:**

1. Navigate to **Settings > Users**
2. Select user
3. Go to **Direct Permissions** tab
4. Select specific permissions
5. Click **Grant Permissions**

**Note**: Direct permissions override role permissions.

## System Monitoring

### Dashboard Overview

**System Health Dashboard:**

Access: **Settings > System Health**

**Key Metrics:**
- Active users
- System uptime
- Database connections
- Storage usage
- API request rate
- Error rate
- Response times

### Performance Monitoring

**Real-Time Monitoring:**

1. Navigate to **Settings > Performance**
2. View real-time metrics:
   - CPU usage
   - Memory usage
   - Database query performance
   - API response times
   - Active sessions

**Setting Up Alerts:**

1. Navigate to **Settings > Alerts**
2. Click **Create Alert**
3. Configure alert:
   - Metric to monitor
   - Threshold value
   - Alert recipients
   - Alert frequency
4. Click **Save Alert**

**Common Alert Thresholds:**

| Metric | Warning | Critical |
|--------|---------|----------|
| Response Time | > 2s | > 5s |
| Error Rate | > 1% | > 5% |
| Database Connections | > 80% | > 95% |
| Storage Usage | > 80% | > 90% |
| Failed Logins | > 5/min | > 20/min |

### Log Management

**Accessing Logs:**

1. Navigate to **Settings > System Logs**
2. Select log type:
   - Application logs
   - Error logs
   - Audit logs
   - API logs
   - Security logs

**Log Filtering:**

- Filter by date range
- Filter by severity (Info, Warning, Error, Critical)
- Filter by user
- Filter by module
- Search by keyword

**Log Retention:**

- Application logs: 30 days
- Error logs: 90 days
- Audit logs: 7 years (compliance requirement)
- API logs: 90 days
- Security logs: 1 year

### Session Management

**Viewing Active Sessions:**

1. Navigate to **Settings > Active Sessions**
2. View session details:
   - User
   - Login time
   - Last activity
   - IP address
   - Device/browser
   - Location

**Terminating Sessions:**

1. Select session(s)
2. Click **Terminate Session**
3. Confirm termination

**Use Cases:**
- Security incidents
- Suspicious activity
- User account compromise
- Maintenance windows

## Database Management

### Database Health

**Monitoring Database:**

1. Navigate to **Settings > Database**
2. View database metrics:
   - Connection pool status
   - Query performance
   - Table sizes
   - Index usage
   - Slow queries

**Database Statistics:**

- Total records by table
- Growth rate
- Query execution times
- Cache hit ratio
- Lock contention

### Database Maintenance

**Regular Maintenance Tasks:**

**Daily:**
- Monitor slow queries
- Check error logs
- Verify backup completion

**Weekly:**
- Analyze query performance
- Review index usage
- Check table bloat
- Update statistics

**Monthly:**
- Review storage growth
- Optimize slow queries
- Archive old data
- Test restore procedures

### Query Optimization

**Identifying Slow Queries:**

1. Navigate to **Settings > Database > Slow Queries**
2. Review queries exceeding threshold
3. Analyze execution plans
4. Identify optimization opportunities

**Common Optimizations:**

- Add missing indexes
- Rewrite inefficient queries
- Update table statistics
- Partition large tables
- Archive historical data

### Data Archival

**Archiving Old Data:**

1. Navigate to **Settings > Data Management**
2. Select **Archive Data**
3. Choose data type:
   - Completed orders (> 2 years)
   - Closed tickets (> 1 year)
   - Old audit logs (> 7 years)
4. Set archive criteria
5. Preview records to archive
6. Execute archival

**Archive Storage:**
- Archived data moved to separate tables
- Accessible for reporting
- Excluded from regular queries
- Can be restored if needed

## System Maintenance

### Scheduled Maintenance

**Planning Maintenance Windows:**

1. Navigate to **Settings > Maintenance**
2. Click **Schedule Maintenance**
3. Set maintenance details:
   - Start date/time
   - Duration
   - Maintenance type
   - Notification message
4. Click **Schedule**

**Maintenance Notifications:**
- Users notified 24 hours in advance
- Warning displayed 1 hour before
- System displays maintenance message during window

### System Updates

**Applying Updates:**

**Prerequisites:**
- Full system backup
- Maintenance window scheduled
- Rollback plan prepared

**Update Process:**

1. Review release notes
2. Test in staging environment
3. Schedule maintenance window
4. Notify users
5. Create backup
6. Apply update
7. Verify functionality
8. Monitor for issues

**Post-Update Tasks:**
- Verify all modules functional
- Check integration points
- Review error logs
- Monitor performance
- Gather user feedback

### Cache Management

**Clearing Cache:**

1. Navigate to **Settings > Cache Management**
2. Select cache type:
   - Application cache
   - Database query cache
   - CDN cache
   - Browser cache
3. Click **Clear Cache**
4. Confirm action

**When to Clear Cache:**
- After system updates
- After configuration changes
- Performance issues
- Data inconsistencies

### Storage Management

**Monitoring Storage:**

1. Navigate to **Settings > Storage**
2. View storage usage:
   - Database size
   - File storage
   - Backup storage
   - Archive storage

**Storage Cleanup:**

- Delete old temporary files
- Archive old documents
- Compress large files
- Remove duplicate files

## Audit Trail Management

### Viewing Audit Logs

**Accessing Audit Trail:**

1. Navigate to **Settings > Audit Trail**
2. Filter audit logs:
   - Date range
   - User
   - Action type
   - Module
   - Record type

**Audit Log Details:**

- Timestamp
- User ID and name
- Action performed
- Record type and ID
- Before/after values
- IP address
- User agent

### Audit Reports

**Generating Audit Reports:**

1. Navigate to **Settings > Audit Trail**
2. Click **Generate Report**
3. Select report type:
   - User activity report
   - Data modification report
   - Security event report
   - Compliance report
4. Set parameters
5. Generate and download

**Common Audit Reports:**

- User login history
- Failed login attempts
- Permission changes
- Data deletions
- Financial transaction audit
- Inventory adjustments

### Compliance Requirements

**Audit Retention:**

- Financial transactions: 7 years
- User activity: 1 year
- Security events: 1 year
- Data modifications: 3 years

**Audit Integrity:**

- Audit logs are immutable
- Cryptographic hashing ensures integrity
- Tampering is detected and logged
- Regular integrity verification

### Audit Trail Best Practices

1. **Regular Review**: Review audit logs weekly
2. **Alert Configuration**: Set up alerts for suspicious activity
3. **Retention Compliance**: Ensure retention policies meet regulations
4. **Access Control**: Limit audit log access to authorized personnel
5. **Backup**: Include audit logs in backup procedures
6. **Documentation**: Document audit procedures and findings

## Best Practices

### Daily Tasks

- [ ] Review system health dashboard
- [ ] Check error logs
- [ ] Verify backup completion
- [ ] Monitor active sessions
- [ ] Review security alerts

### Weekly Tasks

- [ ] Review audit logs
- [ ] Analyze performance metrics
- [ ] Check storage usage
- [ ] Review user access
- [ ] Update documentation

### Monthly Tasks

- [ ] Security audit
- [ ] Performance review
- [ ] Capacity planning
- [ ] User access review
- [ ] Test restore procedures
- [ ] Review and update procedures

### Quarterly Tasks

- [ ] Comprehensive security audit
- [ ] Disaster recovery test
- [ ] User training review
- [ ] System optimization
- [ ] Documentation update

## Troubleshooting

For detailed troubleshooting procedures, see the [Troubleshooting Guide](./troubleshooting-guide.md).

### Quick Troubleshooting

**User Cannot Login:**
1. Verify user is active
2. Check user has valid role
3. Verify OTP delivery
4. Check for account lockout

**Performance Issues:**
1. Check system health dashboard
2. Review slow queries
3. Check cache status
4. Monitor active sessions

**Data Not Syncing:**
1. Check network connectivity
2. Review error logs
3. Verify permissions
4. Check for conflicts

## Support Escalation

### When to Escalate

- Security incidents
- Data corruption
- System outages
- Performance degradation
- Integration failures

### Escalation Contacts

- **Level 1**: System Administrator
- **Level 2**: Technical Support (support@dukaon.com)
- **Level 3**: Engineering Team (engineering@dukaon.com)
- **Security**: Security Team (security@dukaon.com)

---

**Document Version**: 1.0.0  
**Last Updated**: November 9, 2025  
**Next Review**: February 9, 2026
