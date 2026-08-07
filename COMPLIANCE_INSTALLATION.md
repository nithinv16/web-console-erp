# Compliance Features Installation Guide

## Overview

This guide provides detailed instructions for installing and configuring the compliance features in your ERP system, including GDPR data export, right to be forgotten, consent management, and data retention policies.

## Prerequisites

- ✅ Supabase project set up
- ✅ Database access (admin privileges)
- ✅ Next.js application running
- ✅ Authentication system configured
- ✅ User profiles table exists

## Installation Steps

### Step 1: Database Migration

#### Option A: Using Supabase Dashboard

1. Log in to your Supabase Dashboard
2. Navigate to **SQL Editor**
3. Click **New Query**
4. Copy the entire contents of `sql/compliance_migration.sql`
5. Paste into the query editor
6. Click **Run** or press `Ctrl+Enter`
7. Wait for completion message

#### Option B: Using psql Command Line

```bash
# Connect to your database
psql -h db.your-project.supabase.co \
     -U postgres \
     -d postgres \
     -f sql/compliance_migration.sql

# Enter your database password when prompted
```

#### Option C: Using Supabase CLI

```bash
# Make sure you're logged in
supabase login

# Link your project
supabase link --project-ref your-project-ref

# Run migration
supabase db push
```

### Step 2: Verify Database Tables

Run this query to verify all tables were created:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
  'data_export_requests',
  'data_deletion_requests',
  'user_consents',
  'privacy_policy_versions',
  'data_retention_policies'
);
```

Expected output:
```
           table_name           
--------------------------------
 data_export_requests
 data_deletion_requests
 user_consents
 privacy_policy_versions
 data_retention_policies
(5 rows)
```

### Step 3: Verify Row Level Security

Check that RLS is enabled:

```sql
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN (
  'data_export_requests',
  'data_deletion_requests',
  'user_consents',
  'privacy_policy_versions',
  'data_retention_policies'
);
```

All tables should show `rowsecurity = true`.

### Step 4: Install Service Files

The following files should already be in your project:

```
lib/services/compliance.ts              # Main service
components/common/ConsentManager.tsx    # Consent dialog
app/settings/compliance/page.tsx        # Admin UI
```

If any are missing, copy them from the repository.

### Step 5: Update Navigation

Add compliance link to your settings navigation:

```typescript
// In your settings layout or navigation component
const settingsLinks = [
  // ... other links
  {
    title: 'Compliance',
    href: '/settings/compliance',
    icon: ShieldIcon,
    description: 'GDPR & Privacy Management'
  }
]
```

### Step 6: Configure Environment Variables

Add these optional environment variables to `.env.local`:

```env
# Compliance Configuration
NEXT_PUBLIC_PRIVACY_POLICY_URL=/privacy-policy
NEXT_PUBLIC_TERMS_URL=/terms-of-service
NEXT_PUBLIC_DPO_EMAIL=dpo@yourcompany.com

# Data Export Configuration
DATA_EXPORT_STORAGE_BUCKET=compliance-exports
DATA_EXPORT_RETENTION_DAYS=30

# Retention Policy Defaults
DEFAULT_AUDIT_LOG_RETENTION_DAYS=2555  # 7 years
DEFAULT_SESSION_LOG_RETENTION_DAYS=90
```

### Step 7: Set Up Storage Bucket (Optional)

If you want to store exports in Supabase Storage:

1. Go to Supabase Dashboard → Storage
2. Create a new bucket: `compliance-exports`
3. Set bucket to **Private**
4. Configure RLS policies:

```sql
-- Allow users to read their own exports
CREATE POLICY "Users can read own exports"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'compliance-exports' AND
  auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow system to write exports
CREATE POLICY "System can write exports"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'compliance-exports' AND
  auth.role() = 'service_role'
);
```

### Step 8: Create Initial Privacy Policy

Create your first privacy policy version:

```sql
INSERT INTO privacy_policy_versions (
  version,
  content,
  effective_date,
  is_current
) VALUES (
  '1.0',
  'Your privacy policy content here. Include:
  - What data you collect
  - How you use it
  - Who you share it with
  - User rights under GDPR
  - Contact information for DPO
  - Data retention periods
  - Security measures',
  NOW(),
  TRUE
);
```

Or use the UI:
1. Go to Settings → Compliance → Privacy Policy
2. Click "New Version"
3. Enter version "1.0"
4. Paste your privacy policy
5. Click "Create Version"

### Step 9: Configure Default Retention Policies

Default policies are created automatically, but you can customize them:

```sql
-- Update audit log retention (default is 7 years)
UPDATE data_retention_policies
SET retention_period_days = 3650  -- 10 years
WHERE data_type = 'audit_logs';

-- Add custom retention policy
INSERT INTO data_retention_policies (
  company_id,
  data_type,
  retention_period_days,
  deletion_method,
  is_active
) VALUES (
  'your-company-id',
  'temporary_files',
  7,  -- 7 days
  'hard_delete',
  TRUE
);
```

### Step 10: Set Up Scheduled Jobs

#### Option A: Using Vercel Cron Jobs

Create `app/api/cron/compliance/route.ts`:

```typescript
import { NextResponse } from 'next/server'
import ComplianceService from '@/lib/services/compliance'

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const service = new ComplianceService()
  
  // Get all companies
  const companies = await getAllCompanies()
  
  let totalDeleted = 0
  for (const company of companies) {
    const result = await service.applyRetentionPolicies(company.id)
    totalDeleted += result.deletedCount
  }

  return NextResponse.json({
    success: true,
    deletedCount: totalDeleted
  })
}
```

Add to `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/compliance",
      "schedule": "0 2 * * *"
    }
  ]
}
```

#### Option B: Using Node-Cron

Create `scripts/compliance-cron.ts`:

```typescript
import cron from 'node-cron'
import ComplianceService from '@/lib/services/compliance'

// Run daily at 2 AM
cron.schedule('0 2 * * *', async () => {
  console.log('Running compliance retention policies...')
  
  const service = new ComplianceService()
  const companies = await getAllCompanies()
  
  for (const company of companies) {
    const result = await service.applyRetentionPolicies(company.id)
    console.log(`Company ${company.id}: Deleted ${result.deletedCount} records`)
  }
})

// Run hourly for export processing
cron.schedule('0 * * * *', async () => {
  console.log('Processing pending exports...')
  
  const service = new ComplianceService()
  const pending = await service.getDataExportRequests()
  
  for (const request of pending.filter(r => r.status === 'pending')) {
    await service.processDataExport(request.id)
  }
})
```

#### Option C: Using System Cron

Add to your crontab:

```bash
# Edit crontab
crontab -e

# Add these lines
0 2 * * * cd /path/to/app && node scripts/apply-retention.js
0 * * * * cd /path/to/app && node scripts/process-exports.js
```

### Step 11: Test Installation

Run these tests to verify everything works:

#### Test 1: Data Export

```typescript
import ComplianceService from '@/lib/services/compliance'

const service = new ComplianceService()

// Request export
const result = await service.requestDataExport(
  'test-user-id',
  'admin-user-id'
)

console.log('Export requested:', result.success)
console.log('Request ID:', result.requestId)
```

#### Test 2: Consent Recording

```typescript
// Record consent
await service.recordConsent(
  'test-user-id',
  'privacy_policy',
  true,
  '127.0.0.1',
  'Test User Agent',
  '1.0'
)

// Verify
const hasConsent = await service.hasValidConsent(
  'test-user-id',
  'privacy_policy',
  '1.0'
)

console.log('Has valid consent:', hasConsent)
```

#### Test 3: Retention Policy

```typescript
// Create test policy
await service.createRetentionPolicy(
  'test-company-id',
  'test_data',
  1,  // 1 day
  'hard_delete'
)

// Apply policies
const result = await service.applyRetentionPolicies('test-company-id')
console.log('Deleted records:', result.deletedCount)
```

### Step 12: Configure Permissions

Ensure proper role permissions:

```sql
-- Grant compliance management to admins
UPDATE roles
SET permissions = permissions || jsonb_build_object(
  'compliance', jsonb_build_array(
    'view_requests',
    'approve_deletions',
    'manage_policies',
    'view_consents'
  )
)
WHERE code IN ('admin', 'super_admin');

-- Grant self-service to all users
UPDATE roles
SET permissions = permissions || jsonb_build_object(
  'compliance', jsonb_build_array(
    'request_export',
    'request_deletion',
    'view_own_consents'
  )
)
WHERE code = 'user';
```

## Post-Installation Configuration

### 1. Customize Privacy Policy

Update the privacy policy content in the database or via UI to match your organization's policy.

### 2. Configure Consent Requirements

Decide which consents are required:

```typescript
// In your app
<ConsentManager
  requiredConsents={[
    'privacy_policy',      // Always required
    'terms_of_service',    // Always required
    'data_processing'      // Required for EU users
  ]}
/>
```

### 3. Set Up Notifications

Configure email notifications for:
- Export completion
- Deletion request approval
- Policy updates

### 4. Train Staff

Ensure staff understand:
- How to review deletion requests
- When to approve/reject
- How to handle data subject requests
- Compliance reporting

### 5. Document Processes

Create internal documentation for:
- Data subject request handling
- Retention policy management
- Incident response
- Audit procedures

## Verification Checklist

- [ ] All database tables created
- [ ] RLS policies enabled
- [ ] Service files installed
- [ ] UI accessible at /settings/compliance
- [ ] Privacy policy created
- [ ] Retention policies configured
- [ ] Scheduled jobs set up
- [ ] Export functionality tested
- [ ] Deletion workflow tested
- [ ] Consent recording tested
- [ ] Permissions configured
- [ ] Staff trained
- [ ] Documentation complete

## Troubleshooting

### Migration Fails

**Error:** `relation "companies" does not exist`

**Solution:** Ensure the companies table exists first. Run the company management migration before this one.

### RLS Policies Not Working

**Error:** Users can't access their data

**Solution:** Check that the auth.uid() function works:

```sql
SELECT auth.uid();
```

If it returns null, ensure you're authenticated.

### Scheduled Jobs Not Running

**Error:** Retention policies not applied

**Solution:** 
1. Check cron job logs
2. Verify cron syntax
3. Ensure script has execute permissions
4. Test script manually first

### Export Processing Fails

**Error:** Export stuck in "processing"

**Solution:**
1. Check application logs
2. Verify database permissions
3. Ensure sufficient storage space
4. Test with smaller dataset

## Security Considerations

1. **Access Control**
   - Only admins can approve deletions
   - Users can only access their own data
   - RLS enforces data isolation

2. **Data Protection**
   - Exports stored securely
   - Deletion is irreversible
   - Audit trail maintained

3. **Compliance**
   - GDPR requirements met
   - Consent properly tracked
   - Retention policies enforced

## Support

For installation issues:
- 📖 Check documentation: `lib/services/COMPLIANCE_README.md`
- 🔍 Review migration: `sql/compliance_migration.sql`
- 💬 Contact support team
- 📧 Email: support@yourcompany.com

## Next Steps

After installation:
1. Read the Quick Start Guide: `COMPLIANCE_QUICK_START.md`
2. Review the full documentation: `lib/services/COMPLIANCE_README.md`
3. Test all features thoroughly
4. Train your team
5. Conduct compliance audit

## Legal Disclaimer

This system provides tools for GDPR compliance but does not guarantee compliance. You must:
- Consult with legal counsel
- Conduct regular audits
- Stay updated on regulations
- Document your processes
- Train your staff

Compliance is an ongoing responsibility.
