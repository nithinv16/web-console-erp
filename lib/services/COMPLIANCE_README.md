# Compliance Service Documentation

## Overview

The Compliance Service provides comprehensive GDPR compliance, data privacy, and regulatory requirement management for the ERP system. It handles data export requests, right to be forgotten, consent management, data retention policies, and privacy policy versioning.

## Features

### 1. GDPR Data Export (Article 15)
- Request complete data export for any user
- Async processing of export requests
- Secure data collection from all system modules
- JSON format export with timestamp
- Status tracking (pending, processing, completed, failed)

### 2. Right to be Forgotten (Article 17)
- Data deletion request workflow
- Approval/rejection process
- Automated data anonymization
- Audit trail preservation
- Multi-step deletion process

### 3. Consent Management
- Record user consents for various purposes
- Track consent versions
- IP address and user agent logging
- Consent withdrawal support
- Consent history tracking

### 4. Data Retention Policies
- Configure retention periods by data type
- Multiple deletion methods (soft delete, hard delete, anonymize)
- Automated policy application
- Company-specific policies
- Compliance reporting

### 5. Privacy Policy Management
- Version control for privacy policies
- Effective date tracking
- Current version management
- Historical version access

## Installation

### 1. Run Database Migration

```bash
# Apply the compliance migration
psql -h your-db-host -U your-user -d your-database -f sql/compliance_migration.sql
```

### 2. Verify Tables Created

The migration creates the following tables:
- `data_export_requests`
- `data_deletion_requests`
- `user_consents`
- `privacy_policy_versions`
- `data_retention_policies`

### 3. Configure Default Policies

Default retention policies are automatically created for:
- Audit logs (7 years)
- Session logs (90 days)

## Usage

### Basic Usage

```typescript
import ComplianceService from '@/lib/services/compliance'

const complianceService = new ComplianceService()

// Request data export
const result = await complianceService.requestDataExport(userId, requestedBy)

// Request data deletion
const deletion = await complianceService.requestDataDeletion(
  userId,
  'User requested account deletion',
  requestedBy
)

// Record consent
await complianceService.recordConsent(
  userId,
  'privacy_policy',
  true,
  ipAddress,
  userAgent,
  '1.0'
)

// Check consent
const hasConsent = await complianceService.hasValidConsent(
  userId,
  'privacy_policy',
  '1.0'
)
```

### Data Export Workflow

```typescript
// 1. User requests data export
const { success, requestId } = await complianceService.requestDataExport(
  userId,
  requestedBy
)

// 2. System processes export asynchronously
// (automatically triggered)

// 3. Check export status
const requests = await complianceService.getDataExportRequests(userId)
const latestRequest = requests[0]

if (latestRequest.status === 'completed') {
  // 4. Download export
  const { data } = await complianceService.downloadDataExport(requestId)
}
```

### Data Deletion Workflow

```typescript
// 1. User requests deletion
const { requestId } = await complianceService.requestDataDeletion(
  userId,
  'No longer using the service',
  requestedBy
)

// 2. Admin reviews and approves
await complianceService.approveDeletionRequest(requestId, adminId)

// 3. System processes deletion
// (automatically triggered)

// 4. Data is anonymized
// User profile is marked as deleted
// Audit logs are preserved but anonymized
```

### Consent Management

```typescript
// Record consent when user accepts privacy policy
await complianceService.recordConsent(
  userId,
  'privacy_policy',
  true,
  req.ip,
  req.headers['user-agent'],
  '2.0' // policy version
)

// Check if user has valid consent
const hasValidConsent = await complianceService.hasValidConsent(
  userId,
  'privacy_policy',
  '2.0' // required version
)

if (!hasValidConsent) {
  // Show consent dialog
}

// Get all user consents
const consents = await complianceService.getUserConsents(userId)
```

### Data Retention Policies

```typescript
// Create retention policy
await complianceService.createRetentionPolicy(
  companyId,
  'audit_logs',
  2555, // 7 years in days
  'hard_delete'
)

// Get company policies
const policies = await complianceService.getRetentionPolicies(companyId)

// Apply retention policies (run periodically)
const { deletedCount } = await complianceService.applyRetentionPolicies(companyId)
console.log(`Deleted ${deletedCount} expired records`)
```

### Privacy Policy Management

```typescript
// Create new privacy policy version
await complianceService.createPrivacyPolicyVersion(
  '2.0',
  'Updated privacy policy content...',
  '2024-01-01'
)

// Get current policy
const currentPolicy = await complianceService.getCurrentPrivacyPolicy()

// Get all versions
const versions = await complianceService.getPrivacyPolicyVersions()
```

## UI Components

### Compliance Management Page

Navigate to `/settings/compliance` to access:
- Data export requests
- Data deletion requests
- User consents
- Retention policies
- Privacy policy versions

### Consent Manager Component

```typescript
import ConsentManager from '@/components/common/ConsentManager'

function MyComponent() {
  const [showConsent, setShowConsent] = useState(false)

  return (
    <ConsentManager
      open={showConsent}
      onClose={() => setShowConsent(false)}
      onConsentsGiven={() => {
        // User has given required consents
        setShowConsent(false)
      }}
      requiredConsents={['privacy_policy', 'terms_of_service']}
    />
  )
}
```

## Automated Tasks

### Scheduled Jobs

Set up cron jobs or scheduled tasks for:

1. **Apply Retention Policies** (Daily)
```typescript
// Run daily at 2 AM
await complianceService.applyRetentionPolicies(companyId)
```

2. **Process Pending Exports** (Hourly)
```typescript
// Check for pending exports and process them
const pendingExports = await complianceService.getDataExportRequests()
const pending = pendingExports.filter(r => r.status === 'pending')

for (const request of pending) {
  await complianceService.processDataExport(request.id)
}
```

3. **Process Approved Deletions** (Hourly)
```typescript
// Check for approved deletions and process them
const approvedDeletions = await complianceService.getDeletionRequests('approved')

for (const request of approvedDeletions) {
  await complianceService.processDataDeletion(request.id)
}
```

## GDPR Compliance Checklist

- ✅ **Right to Access** - Data export functionality
- ✅ **Right to Rectification** - User profile editing
- ✅ **Right to Erasure** - Data deletion requests
- ✅ **Right to Restrict Processing** - Account deactivation
- ✅ **Right to Data Portability** - JSON export format
- ✅ **Right to Object** - Consent withdrawal
- ✅ **Consent Management** - Explicit consent tracking
- ✅ **Data Retention** - Automated retention policies
- ✅ **Privacy by Design** - Built-in privacy features
- ✅ **Audit Trail** - Complete action logging

## Security Considerations

1. **Access Control**
   - Only users can request their own data export/deletion
   - Admins can manage all requests
   - RLS policies enforce data isolation

2. **Data Protection**
   - Sensitive data is encrypted at rest
   - Export files should be stored securely
   - Deletion is irreversible

3. **Audit Trail**
   - All compliance actions are logged
   - IP addresses and user agents recorded
   - Timestamps for all operations

4. **Consent Tracking**
   - Version control for policies
   - IP and user agent logging
   - Cannot be modified after creation

## Best Practices

1. **Regular Policy Reviews**
   - Review retention policies quarterly
   - Update privacy policy as needed
   - Communicate changes to users

2. **Automated Processing**
   - Set up scheduled jobs for retention policies
   - Monitor export/deletion queues
   - Alert on failed operations

3. **User Communication**
   - Notify users of policy changes
   - Provide clear consent dialogs
   - Explain data usage

4. **Documentation**
   - Maintain records of processing activities
   - Document data flows
   - Keep compliance reports

5. **Testing**
   - Test export functionality regularly
   - Verify deletion completeness
   - Validate consent workflows

## Troubleshooting

### Export Request Stuck in Processing

```typescript
// Check request status
const request = await complianceService.getDataExportRequests()
const stuck = request.find(r => r.id === requestId)

// Manually retry
if (stuck.status === 'processing') {
  await complianceService.processDataExport(requestId)
}
```

### Deletion Not Completing

```typescript
// Check deletion status
const deletions = await complianceService.getDeletionRequests()
const stuck = deletions.find(r => r.id === requestId)

// Verify approval
if (stuck.status === 'approved') {
  await complianceService.processDataDeletion(requestId)
}
```

### Missing Consents

```typescript
// Check user consents
const consents = await complianceService.getUserConsents(userId)

// Re-prompt for missing consents
const hasPrivacyConsent = await complianceService.hasValidConsent(
  userId,
  'privacy_policy'
)

if (!hasPrivacyConsent) {
  // Show consent dialog
}
```

## API Reference

See the TypeScript interfaces in `lib/services/compliance.ts` for complete API documentation.

## Support

For compliance-related questions or issues:
1. Check this documentation
2. Review GDPR requirements
3. Consult with Data Protection Officer
4. Contact legal team for guidance

## Related Documentation

- [GDPR Compliance Guide](https://gdpr.eu/)
- [Data Protection Best Practices](https://ico.org.uk/)
- [Privacy by Design](https://www.ipc.on.ca/privacy-by-design/)
