# Backup and Restore Procedures

## Table of Contents

1. [Overview](#overview)
2. [Backup Strategy](#backup-strategy)
3. [Automated Backup Configuration](#automated-backup-configuration)
4. [Manual Backup Procedures](#manual-backup-procedures)
5. [Restore Procedures](#restore-procedures)
6. [Disaster Recovery Planning](#disaster-recovery-planning)
7. [Data Migration](#data-migration)
8. [Backup Verification](#backup-verification)
9. [Best Practices](#best-practices)

## Overview

### Importance of Backups

Regular backups are critical for:
- **Data Protection**: Protect against data loss
- **Disaster Recovery**: Recover from system failures
- **Compliance**: Meet regulatory requirements
- **Business Continuity**: Minimize downtime
- **Version Control**: Restore previous states

### Backup Components

**What Gets Backed Up:**

1. **Database**
   - All tables and data
   - Indexes and constraints
   - Functions and triggers
   - User permissions

2. **File Storage**
   - Document attachments
   - Product images
   - User uploads
   - Report exports

3. **Configuration**
   - System settings
   - User preferences
   - Workflow definitions
   - Email templates

4. **Audit Logs**
   - User activity logs
   - Security logs
   - Transaction logs

### Backup Types

**Full Backup:**
- Complete copy of all data
- Largest size, longest time
- Simplest to restore
- Frequency: Weekly

**Incremental Backup:**
- Only changes since last backup
- Smaller size, faster
- Requires full backup + all incrementals
- Frequency: Daily

**Differential Backup:**
- Changes since last full backup
- Medium size
- Requires full backup + latest differential
- Frequency: Daily (alternative to incremental)

## Backup Strategy

### Backup Schedule

**Recommended Schedule:**

```
Daily Backups:
  - Time: 02:00 AM (off-peak hours)
  - Type: Incremental
  - Retention: 7 days

Weekly Backups:
  - Day: Sunday
  - Time: 01:00 AM
  - Type: Full
  - Retention: 4 weeks

Monthly Backups:
  - Day: 1st of month
  - Time: 00:00 AM
  - Type: Full
  - Retention: 12 months

Yearly Backups:
  - Day: January 1st
  - Type: Full
  - Retention: 7 years (compliance)
```

### Retention Policy

**Standard Retention:**

| Backup Type | Retention Period | Storage Location |
|-------------|------------------|------------------|
| Daily | 7 days | Primary Storage |
| Weekly | 4 weeks | Primary Storage |
| Monthly | 12 months | Secondary Storage |
| Yearly | 7 years | Archive Storage |
| Critical | Permanent | Archive Storage |

**Compliance Retention:**

For regulated industries:
- Financial records: 7 years
- Tax records: 7 years
- Employee records: 7 years
- Audit logs: 7 years

### Storage Locations

**Primary Storage:**
- Supabase Storage (default)
- Same region as database
- Fast access for recent backups

**Secondary Storage:**
- External S3-compatible storage
- Different region for redundancy
- Cost-effective for older backups

**Archive Storage:**
- Glacier or cold storage
- Long-term retention
- Lowest cost, slower access

### 3-2-1 Backup Rule

Follow the 3-2-1 rule:
- **3** copies of data
- **2** different storage types
- **1** copy off-site

**Implementation:**
1. Production database (primary)
2. Daily backup on Supabase Storage (secondary)
3. Weekly backup on external S3 (off-site)

## Automated Backup Configuration

### Setting Up Automated Backups

**Access**: Settings > Backup > Automated Backups

#### Step 1: Enable Automated Backups

1. Navigate to **Settings > Backup**
2. Click **Configure Automated Backups**
3. Enable automated backups
4. Click **Save**

#### Step 2: Configure Backup Schedule

```yaml
Backup Schedule:
  Frequency: Daily
  Time: 02:00 AM
  Timezone: Asia/Kolkata
  
Backup Type:
  Monday-Saturday: Incremental
  Sunday: Full
  
Backup Scope:
  ☑ Database
  ☑ File Storage
  ☑ Configuration
  ☑ Audit Logs
```

#### Step 3: Configure Retention

```yaml
Retention Policy:
  Daily Backups: 7 days
  Weekly Backups: 4 weeks
  Monthly Backups: 12 months
  
Auto-Delete Old Backups: Yes
Minimum Retention: 7 days
```

#### Step 4: Configure Storage

**Primary Storage:**
```yaml
Storage Type: Supabase Storage
Bucket: erp-backups
Path: /backups/{company_id}/{date}/
Encryption: AES-256
Compression: gzip
```

**Secondary Storage (Optional):**
```yaml
Storage Type: AWS S3
Bucket: dukaon-backups-secondary
Region: ap-south-1
Access Key: [encrypted]
Secret Key: [encrypted]
Encryption: Server-side (SSE-S3)
```

#### Step 5: Configure Notifications

```yaml
Notifications:
  On Success:
    ☑ Email to: admin@company.com
    ☐ Slack webhook
    
  On Failure:
    ☑ Email to: admin@company.com, it@company.com
    ☑ SMS to: +919876543210
    ☑ Slack webhook
    
  Include Details:
    ☑ Backup size
    ☑ Duration
    ☑ File count
    ☐ Detailed log
```

### Monitoring Automated Backups

**Backup Dashboard:**

Access: Settings > Backup > Dashboard

**Key Metrics:**
- Last backup status
- Backup success rate (last 30 days)
- Total backup size
- Storage usage
- Next scheduled backup

**Backup History:**

View recent backups:
```
Date       | Type        | Status  | Size    | Duration
-----------|-------------|---------|---------|----------
2025-11-09 | Incremental | Success | 2.3 GB  | 15 min
2025-11-08 | Incremental | Success | 1.8 GB  | 12 min
2025-11-07 | Incremental | Success | 2.1 GB  | 14 min
2025-11-06 | Full        | Success | 45.2 GB | 2h 15min
```

### Backup Alerts

**Configure Alerts:**

1. Navigate to **Settings > Backup > Alerts**
2. Configure alert conditions:

```yaml
Alert Conditions:
  - Backup Failed
  - Backup Duration > 3 hours
  - Backup Size > 100 GB
  - Storage Usage > 80%
  - Backup Not Run in 24 hours
  
Alert Recipients:
  - admin@company.com
  - dba@company.com
  
Alert Channels:
  ☑ Email
  ☑ SMS
  ☑ In-app notification
  ☐ Slack
```

## Manual Backup Procedures

### Creating Manual Backup

**When to Create Manual Backup:**
- Before system updates
- Before major configuration changes
- Before data migrations
- Before bulk data operations
- On demand for testing

**Steps:**

1. Navigate to **Settings > Backup**
2. Click **Create Manual Backup**
3. Configure backup:

```yaml
Backup Name: Pre-Update Backup 2025-11-09
Description: Backup before v2.5 update
Backup Type: Full
Include:
  ☑ Database
  ☑ File Storage
  ☑ Configuration
  ☑ Audit Logs
Priority: High
```

4. Click **Start Backup**
5. Monitor progress
6. Verify completion

**Backup Progress:**
```
Status: In Progress
Progress: 65% (29.3 GB / 45.2 GB)
Elapsed Time: 45 minutes
Estimated Remaining: 25 minutes
Current Task: Backing up file storage...
```

### Downloading Backups

**To Download Backup:**

1. Navigate to **Settings > Backup > Backup History**
2. Select backup to download
3. Click **Download**
4. Choose download location
5. Verify download integrity

**Download Options:**
- Full backup archive (.tar.gz)
- Database only (.sql.gz)
- Files only (.tar.gz)
- Configuration only (.json)

**Backup File Structure:**
```
backup-2025-11-09-020000.tar.gz
├── database/
│   ├── schema.sql
│   ├── data.sql
│   └── functions.sql
├── files/
│   ├── documents/
│   ├── images/
│   └── uploads/
├── config/
│   ├── settings.json
│   ├── workflows.json
│   └── templates.json
└── logs/
    ├── audit.log
    └── backup.log
```

### Exporting Specific Data

**Export Options:**

**Export Company Data:**
```
Navigate to: Settings > Data Management > Export
Select: Company
Choose: Date range
Include:
  ☑ Transactions
  ☑ Master data
  ☑ Documents
  ☐ Audit logs
Format: SQL / CSV / JSON
```

**Export Module Data:**
```
Navigate to: [Module] > Export
Select: Data type
Filter: Criteria
Format: CSV / Excel / JSON
```

## Restore Procedures

### Pre-Restore Checklist

**Before Starting Restore:**

- [ ] Verify backup integrity
- [ ] Schedule maintenance window
- [ ] Notify users of downtime
- [ ] Create current backup (if possible)
- [ ] Document current state
- [ ] Prepare rollback plan
- [ ] Test restore in staging (if available)

### Full System Restore

**Scenario**: Complete system failure, need full restore

**Prerequisites:**
- Valid full backup
- Database access
- Storage access
- Administrative credentials

**Steps:**

#### Step 1: Prepare for Restore

1. **Schedule Maintenance Window**
   ```
   Navigate to: Settings > Maintenance
   Create: Maintenance window
   Duration: 4-6 hours (estimated)
   Notify: All users
   ```

2. **Create Current Backup** (if system is accessible)
   ```
   Navigate to: Settings > Backup
   Create: Emergency backup
   Label: Pre-restore backup
   ```

#### Step 2: Initiate Restore

1. Navigate to **Settings > Backup > Restore**
2. Click **Restore from Backup**
3. Select backup to restore:

```yaml
Backup Selection:
  Backup Date: 2025-11-08 02:00:00
  Backup Type: Full
  Backup Size: 45.2 GB
  Status: Verified
  
Restore Options:
  ☑ Database
  ☑ File Storage
  ☑ Configuration
  ☑ Audit Logs
  
Restore Mode:
  ○ Complete Restore (overwrites all data)
  ○ Selective Restore (choose specific items)
  
Confirmation:
  ☑ I understand this will overwrite current data
  ☑ I have created a backup of current state
  ☑ I have scheduled maintenance window
```

4. Click **Start Restore**
5. Enter confirmation code
6. Monitor restore progress

#### Step 3: Monitor Restore

**Restore Progress:**
```
Status: In Progress
Phase: Restoring database (2/4)
Progress: 45% (20.3 GB / 45.2 GB)
Elapsed Time: 1h 15min
Estimated Remaining: 1h 30min
Current Task: Restoring inventory_transactions table...
```

**Restore Phases:**
1. Preparing restore environment
2. Restoring database
3. Restoring file storage
4. Restoring configuration
5. Verifying data integrity
6. Rebuilding indexes
7. Updating statistics

#### Step 4: Post-Restore Verification

**Verification Checklist:**

- [ ] Database is accessible
- [ ] All tables restored
- [ ] Record counts match
- [ ] File storage accessible
- [ ] Configuration loaded
- [ ] Users can login
- [ ] Key functions work
- [ ] Reports generate correctly
- [ ] Integrations functional

**Run Verification Tests:**

1. **Database Integrity**
   ```
   Navigate to: Settings > Database > Integrity Check
   Action: Run full integrity check
   Verify: No errors found
   ```

2. **Data Verification**
   ```
   Check: Record counts by table
   Verify: Recent transactions present
   Test: Sample queries
   ```

3. **Functional Testing**
   ```
   Test: User login
   Test: Create order
   Test: Generate report
   Test: API access
   ```

#### Step 5: Resume Operations

1. **Clear Maintenance Mode**
   ```
   Navigate to: Settings > Maintenance
   Action: End maintenance window
   ```

2. **Notify Users**
   ```
   Send: System restored notification
   Include: Any known issues
   Provide: Support contact
   ```

3. **Monitor System**
   ```
   Monitor: Error logs
   Check: Performance metrics
   Verify: User activity
   ```

### Selective Restore

**Scenario**: Restore specific data without full system restore

**Use Cases:**
- Recover deleted records
- Restore specific table
- Recover specific files
- Restore configuration

**Steps:**

1. Navigate to **Settings > Backup > Restore**
2. Select **Selective Restore**
3. Choose backup source
4. Select items to restore:

```yaml
Restore Selection:
  Database Tables:
    ☑ customers
    ☐ products
    ☐ orders
    
  File Storage:
    ☑ /documents/invoices/2025/11/
    ☐ /images/products/
    
  Configuration:
    ☐ System settings
    ☑ Email templates
    ☐ Workflows
```

5. Choose restore method:
   - **Overwrite**: Replace existing data
   - **Merge**: Keep both versions
   - **Restore to new**: Create copies

6. Click **Start Restore**
7. Verify restored data

### Point-in-Time Recovery

**Scenario**: Restore to specific point in time

**Requirements:**
- Continuous backup enabled
- Transaction logs available
- Specific timestamp

**Steps:**

1. Navigate to **Settings > Backup > Point-in-Time Recovery**
2. Select recovery point:

```yaml
Recovery Point:
  Date: 2025-11-09
  Time: 14:30:00
  Timezone: Asia/Kolkata
  
Recovery Scope:
  ○ Full database
  ○ Specific tables
  ○ Specific company
  
Verification:
  Last transaction before point: Order #SO-2025-001234
  First transaction after point: Order #SO-2025-001235
```

3. Preview changes
4. Confirm recovery
5. Monitor progress
6. Verify results

## Disaster Recovery Planning

### Disaster Recovery Plan

**Recovery Time Objective (RTO):**
- Critical systems: 4 hours
- Standard systems: 24 hours
- Non-critical systems: 72 hours

**Recovery Point Objective (RPO):**
- Critical data: 1 hour
- Standard data: 24 hours
- Non-critical data: 7 days

### Disaster Scenarios

#### Scenario 1: Database Corruption

**Impact**: Database inaccessible or corrupted  
**RTO**: 4 hours  
**RPO**: 24 hours

**Recovery Steps:**
1. Assess corruption extent
2. Attempt database repair
3. If repair fails, restore from backup
4. Restore latest full backup
5. Apply incremental backups
6. Verify data integrity
7. Resume operations

#### Scenario 2: Complete Data Center Failure

**Impact**: All systems unavailable  
**RTO**: 8 hours  
**RPO**: 24 hours

**Recovery Steps:**
1. Activate disaster recovery site
2. Restore database from off-site backup
3. Restore file storage
4. Reconfigure DNS
5. Test all systems
6. Notify users
7. Resume operations

#### Scenario 3: Ransomware Attack

**Impact**: Data encrypted by ransomware  
**RTO**: 12 hours  
**RPO**: 24 hours

**Recovery Steps:**
1. Isolate affected systems
2. Assess infection extent
3. Do NOT pay ransom
4. Restore from clean backup
5. Scan for malware
6. Implement additional security
7. Resume operations
8. Report to authorities

#### Scenario 4: Accidental Data Deletion

**Impact**: Critical data deleted  
**RTO**: 2 hours  
**RPO**: 24 hours

**Recovery Steps:**
1. Identify deleted data
2. Check audit logs
3. Restore from backup
4. Use selective restore
5. Verify restored data
6. Implement safeguards
7. Resume operations

### Disaster Recovery Testing

**Test Schedule:**
- Full DR test: Annually
- Partial DR test: Quarterly
- Backup restore test: Monthly

**Test Procedure:**

1. **Plan Test**
   - Define scope
   - Schedule test window
   - Assign roles
   - Prepare checklist

2. **Execute Test**
   - Simulate disaster
   - Follow recovery procedures
   - Document issues
   - Measure RTO/RPO

3. **Evaluate Results**
   - Review success criteria
   - Identify gaps
   - Document lessons learned
   - Update procedures

4. **Improve Plan**
   - Address identified issues
   - Update documentation
   - Train staff
   - Schedule next test

## Data Migration

### Migration Planning

**Migration Scenarios:**
- Upgrade to new version
- Move to different environment
- Consolidate multiple systems
- Change database structure

**Migration Steps:**

1. **Assessment**
   - Analyze current data
   - Identify dependencies
   - Plan data mapping
   - Estimate duration

2. **Preparation**
   - Create migration scripts
   - Test in staging
   - Create rollback plan
   - Schedule migration window

3. **Execution**
   - Create pre-migration backup
   - Run migration scripts
   - Verify data integrity
   - Test functionality

4. **Validation**
   - Compare record counts
   - Verify data accuracy
   - Test all features
   - User acceptance testing

5. **Cutover**
   - Switch to new system
   - Monitor performance
   - Provide user support
   - Document issues

### Migration Best Practices

1. **Always Test First**
   - Test in staging environment
   - Use production-like data
   - Test rollback procedures

2. **Maintain Data Integrity**
   - Validate data before migration
   - Verify referential integrity
   - Check constraints

3. **Plan for Downtime**
   - Schedule during off-peak hours
   - Communicate with users
   - Have support team ready

4. **Document Everything**
   - Document migration steps
   - Record issues and resolutions
   - Update runbooks

5. **Have Rollback Plan**
   - Define rollback criteria
   - Test rollback procedure
   - Keep old system available

## Backup Verification

### Verification Procedures

**Daily Verification:**
- [ ] Check backup completion status
- [ ] Verify backup size is reasonable
- [ ] Review backup logs for errors
- [ ] Confirm notification received

**Weekly Verification:**
- [ ] Test restore of sample data
- [ ] Verify backup integrity
- [ ] Check storage usage
- [ ] Review backup performance

**Monthly Verification:**
- [ ] Full restore test in staging
- [ ] Verify all backup components
- [ ] Test disaster recovery procedures
- [ ] Update documentation

### Backup Integrity Check

**Automated Integrity Check:**

1. Navigate to **Settings > Backup > Verification**
2. Select backup to verify
3. Click **Verify Integrity**

**Verification Process:**
```
Checking backup file integrity...
✓ Backup file exists
✓ File size matches expected
✓ Checksum verification passed
✓ Archive structure valid
✓ Database dump valid
✓ File storage accessible
✓ Configuration files valid

Result: Backup integrity verified
```

### Test Restore

**Monthly Test Restore:**

1. **Select Test Backup**
   - Use most recent full backup
   - Verify backup is complete

2. **Restore to Test Environment**
   - Use staging database
   - Restore all components
   - Time the restore process

3. **Verify Restored Data**
   - Check record counts
   - Test sample queries
   - Verify file access
   - Test functionality

4. **Document Results**
   - Record restore time
   - Note any issues
   - Update procedures

## Best Practices

### Backup Best Practices

1. **Follow 3-2-1 Rule**
   - 3 copies of data
   - 2 different media types
   - 1 copy off-site

2. **Automate Backups**
   - Schedule regular backups
   - Automate verification
   - Automate notifications

3. **Test Regularly**
   - Test restore procedures
   - Verify backup integrity
   - Practice disaster recovery

4. **Monitor Continuously**
   - Check backup status daily
   - Review backup logs
   - Monitor storage usage

5. **Document Everything**
   - Document procedures
   - Keep runbooks updated
   - Record test results

6. **Secure Backups**
   - Encrypt backups
   - Control access
   - Store securely

7. **Plan for Growth**
   - Monitor backup size trends
   - Plan storage capacity
   - Optimize backup strategy

### Security Considerations

1. **Encrypt Backups**
   - Use AES-256 encryption
   - Encrypt in transit
   - Encrypt at rest

2. **Control Access**
   - Limit backup access
   - Use strong authentication
   - Audit backup access

3. **Secure Storage**
   - Use secure storage locations
   - Implement access controls
   - Monitor for unauthorized access

4. **Protect Credentials**
   - Encrypt storage credentials
   - Rotate credentials regularly
   - Use least privilege access

### Compliance Considerations

1. **Retention Requirements**
   - Meet regulatory requirements
   - Document retention policy
   - Implement automated deletion

2. **Audit Trail**
   - Log all backup operations
   - Log all restore operations
   - Maintain audit logs

3. **Data Privacy**
   - Comply with GDPR/privacy laws
   - Protect personal data
   - Implement data masking

4. **Documentation**
   - Document procedures
   - Maintain compliance records
   - Regular compliance audits

## Troubleshooting

### Backup Failures

**Common Issues:**

1. **Insufficient Storage**
   - Check storage capacity
   - Clean up old backups
   - Increase storage quota

2. **Timeout Errors**
   - Increase timeout settings
   - Optimize backup process
   - Schedule during off-peak

3. **Permission Errors**
   - Verify storage permissions
   - Check database permissions
   - Update credentials

4. **Network Issues**
   - Check network connectivity
   - Verify firewall rules
   - Test storage access

### Restore Failures

**Common Issues:**

1. **Corrupted Backup**
   - Verify backup integrity
   - Use previous backup
   - Contact support

2. **Version Mismatch**
   - Check backup version
   - Update system first
   - Use compatible backup

3. **Insufficient Space**
   - Check available space
   - Clean up temporary files
   - Increase storage

4. **Dependency Errors**
   - Restore in correct order
   - Check foreign keys
   - Verify constraints

## Support

For backup and restore assistance:

**Email**: backup-support@dukaon.com  
**Emergency**: +91-9876543210  
**Documentation**: docs.dukaon.com/backup

---

**Document Version**: 1.0.0  
**Last Updated**: November 9, 2025  
**Next Review**: February 9, 2026
