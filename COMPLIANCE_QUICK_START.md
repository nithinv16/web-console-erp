# Compliance Features - Quick Start Guide

## Overview

This guide will help you quickly set up and use the compliance features including GDPR data export, right to be forgotten, consent management, and data retention policies.

## Quick Setup (5 minutes)

### Step 1: Run Database Migration

```bash
# Connect to your Supabase database and run:
psql -h your-db-host -U your-user -d your-database -f sql/compliance_migration.sql
```

Or use Supabase Dashboard:
1. Go to SQL Editor
2. Copy contents of `sql/compliance_migration.sql`
3. Click "Run"

### Step 2: Verify Installation

Check that these tables were created:
- ✅ `data_export_requests`
- ✅ `data_deletion_requests`
- ✅ `user_consents`
- ✅ `privacy_policy_versions`
- ✅ `data_retention_policies`

### Step 3: Access Compliance Dashboard

Navigate to: **Settings → Compliance**

URL: `http://localhost:3000/settings/compliance`

## Common Use Cases

### 1. Request Data Export (GDPR Article 15)

**As a User:**
1. Go to Settings → Compliance
2. Click "Data Export" tab
3. Click "Request Export" button
4. Wait for processing (usually 1-5 minutes)
5. Download your data when status shows "Completed"

**Programmatically:**
```typescript
import ComplianceService from '@/lib/services/compliance'

const service = new ComplianceService()
const result = await service.requestDataExport(userId, requestedBy)

if (result.success) {
  console.log('Export requested:', result.requestId)
}
```

### 2. Request Data Deletion (Right to be Forgotten)

**As a User:**
1. Go to Settings → Compliance
2. Click "Data Deletion" tab
3. Click "Request Deletion" button
4. Enter reason for deletion
5. Submit request
6. Wait for admin approval

**As an Admin:**
1. Review pending deletion requests
2. Click approve/reject button
3. System automatically processes approved requests

**Programmatically:**
```typescript
// Request deletion
const result = await service.requestDataDeletion(
  userId,
  'User requested account closure',
  requestedBy
)

// Approve deletion (admin only)
await service.approveDeletionRequest(requestId, adminId)
```

### 3. Manage User Consents

**Show Consent Dialog:**
```typescript
import ConsentManager from '@/components/common/ConsentManager'

function App() {
  const [showConsent, setShowConsent] = useState(true)

  return (
    <ConsentManager
      open={showConsent}
      onClose={() => setShowConsent(false)}
      onConsentsGiven={() => {
        console.log('User gave consent')
        setShowConsent(false)
      }}
      requiredConsents={['privacy_policy', 'terms_of_service']}
    />
  )
}
```

**Check Consent Status:**
```typescript
const hasConsent = await service.hasValidConsent(
  userId,
  'privacy_policy',
  '1.0' // version
)

if (!hasConsent) {
  // Show consent dialog
}
```

### 4. Configure Data Retention Policies

**Via UI:**
1. Go to Settings → Compliance
2. Click "Retention Policies" tab
3. Click "Add Policy" button
4. Enter:
   - Data Type: `audit_logs`
   - Retention Period: `2555` days (7 years)
   - Deletion Method: `hard_delete`
5. Click "Create Policy"

**Programmatically:**
```typescript
await service.createRetentionPolicy(
  companyId,
  'session_logs',
  90, // 90 days
  'hard_delete'
)
```

**Apply Policies:**
```typescript
// Run this daily via cron job
const result = await service.applyRetentionPolicies(companyId)
console.log(`Deleted ${result.deletedCount} expired records`)
```

### 5. Manage Privacy Policy Versions

**Create New Version:**
1. Go to Settings → Compliance
2. Click "Privacy Policy" tab
3. Click "New Version" button
4. Enter version number (e.g., "2.0")
5. Set effective date
6. Paste policy content
7. Click "Create Version"

**Programmatically:**
```typescript
await service.createPrivacyPolicyVersion(
  '2.0',
  'Your privacy policy content here...',
  '2024-01-01'
)
```

## Integration Examples

### Check Consent Before Processing

```typescript
async function processUserData(userId: string) {
  const service = new ComplianceService()
  
  // Check if user has given consent
  const hasConsent = await service.hasValidConsent(
    userId,
    'data_processing'
  )
  
  if (!hasConsent) {
    throw new Error('User has not consented to data processing')
  }
  
  // Proceed with processing
  // ...
}
```

### Require Consent on First Login

```typescript
// In your login handler
async function handleLogin(user: User) {
  const service = new ComplianceService()
  
  // Check if user has accepted current privacy policy
  const currentPolicy = await service.getCurrentPrivacyPolicy()
  const hasConsent = await service.hasValidConsent(
    user.id,
    'privacy_policy',
    currentPolicy?.version
  )
  
  if (!hasConsent) {
    // Show consent dialog
    setShowConsentDialog(true)
  } else {
    // Proceed to dashboard
    router.push('/dashboard')
  }
}
```

### Automated Retention Policy Application

```typescript
// Set up a cron job or scheduled task
import { CronJob } from 'cron'

const job = new CronJob('0 2 * * *', async () => {
  // Run daily at 2 AM
  const companies = await getAllCompanies()
  
  for (const company of companies) {
    const result = await service.applyRetentionPolicies(company.id)
    console.log(`Company ${company.id}: Deleted ${result.deletedCount} records`)
  }
})

job.start()
```

## Default Retention Policies

The system creates these default policies automatically:

| Data Type | Retention Period | Deletion Method |
|-----------|-----------------|-----------------|
| Audit Logs | 7 years (2555 days) | Hard Delete |
| Session Logs | 90 days | Hard Delete |

You can modify or add more policies as needed.

## Consent Types

The system supports these consent types:

1. **privacy_policy** - User accepts privacy policy (required)
2. **terms_of_service** - User accepts terms of service (required)
3. **marketing** - User agrees to marketing communications (optional)
4. **data_processing** - User consents to data processing (optional)
5. **cookies** - User accepts cookies (optional)

## GDPR Rights Supported

✅ **Right to Access** - Users can export their data
✅ **Right to Rectification** - Users can update their profile
✅ **Right to Erasure** - Users can request deletion
✅ **Right to Restrict Processing** - Users can deactivate account
✅ **Right to Data Portability** - Data exported in JSON format
✅ **Right to Object** - Users can withdraw consent
✅ **Right to be Informed** - Privacy policy and consent tracking

## Scheduled Tasks

Set up these scheduled tasks for automated compliance:

### Daily Tasks

```bash
# Apply retention policies (2 AM daily)
0 2 * * * node scripts/apply-retention-policies.js
```

### Hourly Tasks

```bash
# Process pending exports (every hour)
0 * * * * node scripts/process-exports.js

# Process approved deletions (every hour)
0 * * * * node scripts/process-deletions.js
```

## Testing

### Test Data Export

```typescript
// Request export
const result = await service.requestDataExport(testUserId, adminId)
console.log('Request ID:', result.requestId)

// Check status
const requests = await service.getDataExportRequests(testUserId)
console.log('Status:', requests[0].status)
```

### Test Data Deletion

```typescript
// Request deletion
const result = await service.requestDataDeletion(
  testUserId,
  'Test deletion',
  adminId
)

// Approve
await service.approveDeletionRequest(result.requestId, adminId)

// Verify anonymization
const profile = await getProfile(testUserId)
console.log('Email:', profile.email) // Should be anonymized
```

### Test Consent

```typescript
// Record consent
await service.recordConsent(
  testUserId,
  'privacy_policy',
  true,
  '127.0.0.1',
  'Test User Agent',
  '1.0'
)

// Verify
const hasConsent = await service.hasValidConsent(
  testUserId,
  'privacy_policy',
  '1.0'
)
console.log('Has consent:', hasConsent) // Should be true
```

## Troubleshooting

### Export Request Not Processing

**Problem:** Export stuck in "pending" status

**Solution:**
```typescript
// Manually trigger processing
await service.processDataExport(requestId)
```

### Deletion Not Completing

**Problem:** Deletion stuck in "approved" status

**Solution:**
```typescript
// Manually trigger deletion
await service.processDataDeletion(requestId)
```

### Consent Not Saving

**Problem:** Consent dialog doesn't save

**Solution:**
1. Check browser console for errors
2. Verify user is authenticated
3. Check database permissions
4. Ensure RLS policies are correct

## Best Practices

1. **Always check consent** before processing personal data
2. **Run retention policies daily** to stay compliant
3. **Version your privacy policy** when making changes
4. **Notify users** of policy updates
5. **Keep audit logs** of all compliance actions
6. **Test regularly** to ensure everything works
7. **Document processes** for audits

## Next Steps

1. ✅ Set up database tables
2. ✅ Configure retention policies
3. ✅ Create privacy policy version
4. ✅ Test data export
5. ✅ Test data deletion
6. ✅ Integrate consent manager
7. ✅ Set up scheduled tasks
8. ✅ Train staff on compliance features

## Support

For help with compliance features:
- 📖 Read full documentation: `lib/services/COMPLIANCE_README.md`
- 🔍 Check database migration: `sql/compliance_migration.sql`
- 💬 Contact Data Protection Officer
- 📧 Email: dpo@yourcompany.com

## Legal Disclaimer

This system provides tools to help with GDPR compliance, but you should:
- Consult with legal counsel
- Review your specific requirements
- Conduct regular compliance audits
- Stay updated on regulations
- Document your processes

Compliance is an ongoing process, not a one-time setup.
