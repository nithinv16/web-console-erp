# API Authentication & Security - Installation Guide

This guide provides step-by-step instructions for installing and configuring the API authentication and security features.

## Prerequisites

- PostgreSQL database (Supabase)
- Node.js 18+ installed
- ERP system codebase deployed
- Database access credentials
- Admin user account

## Installation Steps

### Step 1: Backup Database

Before running any migrations, create a backup:

```bash
# Using pg_dump
pg_dump -h your-db-host -U your-user -d your-database > backup_$(date +%Y%m%d).sql

# Or use Supabase dashboard backup feature
```

### Step 2: Run Database Migration

#### Option A: Using psql Command Line

```bash
# Navigate to your project directory
cd /path/to/your/erp-system

# Run the migration
psql -h your-db-host \
     -U your-user \
     -d your-database \
     -f sql/api_authentication_migration.sql

# Verify tables were created
psql -h your-db-host -U your-user -d your-database -c "\dt api_*"
```

#### Option B: Using Supabase Dashboard

1. Open Supabase Dashboard
2. Navigate to SQL Editor
3. Open `sql/api_authentication_migration.sql`
4. Copy the entire contents
5. Paste into SQL Editor
6. Click "Run" button
7. Verify success message

#### Option C: Using Supabase CLI

```bash
# Install Supabase CLI if not already installed
npm install -g supabase

# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref your-project-ref

# Run migration
supabase db push

# Or run specific migration file
psql $DATABASE_URL -f sql/api_authentication_migration.sql
```

### Step 3: Verify Migration

Run these queries to verify the migration was successful:

```sql
-- Check if tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('api_keys', 'api_request_logs', 'ip_whitelist');

-- Check if functions exist
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
  AND routine_name IN (
    'update_api_keys_updated_at',
    'cleanup_old_api_request_logs',
    'get_rate_limit_stats',
    'is_api_key_valid'
  );

-- Check if indexes exist
SELECT indexname 
FROM pg_indexes 
WHERE tablename IN ('api_keys', 'api_request_logs', 'ip_whitelist');

-- Check RLS policies
SELECT tablename, policyname 
FROM pg_policies 
WHERE tablename IN ('api_keys', 'api_request_logs', 'ip_whitelist');
```

Expected output:
- 3 tables created
- 4 functions created
- Multiple indexes created
- RLS policies enabled

### Step 4: Grant Permissions

Ensure proper permissions are set:

```sql
-- Grant permissions to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON api_keys TO authenticated;
GRANT SELECT ON api_request_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ip_whitelist TO authenticated;

-- Grant full access to service role
GRANT ALL ON api_keys TO service_role;
GRANT ALL ON api_request_logs TO service_role;
GRANT ALL ON ip_whitelist TO service_role;

-- Verify grants
SELECT grantee, privilege_type 
FROM information_schema.role_table_grants 
WHERE table_name IN ('api_keys', 'api_request_logs', 'ip_whitelist');
```

### Step 5: Update Environment Variables

Add these to your `.env.local` file:

```bash
# API Security Configuration
API_RATE_LIMIT_ENABLED=true
API_RATE_LIMIT_DEFAULT=1000
API_RATE_LIMIT_WINDOW_MS=3600000

# Request Logging
API_REQUEST_LOGGING_ENABLED=true
API_REQUEST_LOG_RETENTION_DAYS=90

# IP Whitelisting (optional)
API_IP_WHITELIST_ENABLED=false
API_IP_WHITELIST=203.0.113.0,203.0.113.1
```

### Step 6: Deploy Code Changes

```bash
# Install dependencies (if any new ones)
npm install

# Build the application
npm run build

# Deploy to your hosting platform
# (Vercel, AWS, etc.)
```

### Step 7: Create Initial API Key

#### Using the API Endpoint

```bash
# First, login to get a session
curl -X POST https://your-domain.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "your-password"}'

# Create API key
curl -X POST https://your-domain.com/api/v1/auth/api-keys \
  -H "Content-Type: application/json" \
  -H "Cookie: your-session-cookie" \
  -d '{
    "name": "Initial API Key",
    "permissions": ["*"],
    "rate_limit": 5000
  }'
```

#### Using Database Direct Insert (Development Only)

```sql
-- Generate a test API key (for development/testing only)
-- In production, always use the API endpoint

INSERT INTO api_keys (
  company_id,
  name,
  key_prefix,
  key_hash,
  permissions,
  rate_limit,
  created_by
) VALUES (
  (SELECT company_id FROM profiles WHERE email = 'admin@example.com' LIMIT 1),
  'Development API Key',
  'sk_test_',
  encode(digest('your-test-key', 'sha256'), 'hex'),
  ARRAY['*'],
  10000,
  (SELECT id FROM profiles WHERE email = 'admin@example.com' LIMIT 1)
);
```

### Step 8: Test the Installation

#### Test 1: API Key Creation

```bash
curl -X POST https://your-domain.com/api/v1/auth/api-keys \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Key",
    "permissions": ["products:read"],
    "rate_limit": 100
  }'
```

Expected response:
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "Test Key",
    "key": "sk_live_...",
    "permissions": ["products:read"],
    "rate_limit": 100
  }
}
```

#### Test 2: API Authentication

```bash
# Save the API key from previous step
API_KEY="sk_live_..."

# Test authentication
curl -H "X-API-Key: $API_KEY" \
  https://your-domain.com/api/v1/products
```

Expected: 200 OK with product list

#### Test 3: Rate Limiting

```bash
# Make multiple requests quickly
for i in {1..10}; do
  curl -H "X-API-Key: $API_KEY" \
    https://your-domain.com/api/v1/products \
    -w "\nStatus: %{http_code}\n"
done
```

Expected: All requests succeed with rate limit headers

#### Test 4: Permission Validation

```bash
# Try to access endpoint without permission
curl -H "X-API-Key: $API_KEY" \
  -X POST https://your-domain.com/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{"sku": "TEST", "name": "Test"}'
```

Expected: 403 Forbidden (if key only has products:read)

### Step 9: Configure Monitoring

#### Set Up Log Cleanup Job

```sql
-- Using pg_cron (if available)
SELECT cron.schedule(
  'cleanup-api-logs',
  '0 2 * * *', -- Run at 2 AM daily
  'SELECT cleanup_old_api_request_logs(90)'
);

-- Or create a manual cleanup script
-- cleanup_logs.sh
#!/bin/bash
psql $DATABASE_URL -c "SELECT cleanup_old_api_request_logs(90);"
```

#### Set Up Monitoring Queries

```sql
-- Create a view for API usage monitoring
CREATE OR REPLACE VIEW api_usage_summary AS
SELECT
  DATE_TRUNC('hour', created_at) as hour,
  identifier,
  COUNT(*) as total_requests,
  COUNT(*) FILTER (WHERE status_code >= 400) as errors,
  ROUND(AVG(response_time_ms), 2) as avg_response_time,
  MAX(response_time_ms) as max_response_time
FROM api_request_logs
WHERE created_at >= NOW() - INTERVAL '24 hours'
GROUP BY hour, identifier
ORDER BY hour DESC, total_requests DESC;

-- Grant access
GRANT SELECT ON api_usage_summary TO authenticated;
```

### Step 10: Update Documentation

1. Update your API documentation with authentication details
2. Share API key creation instructions with team
3. Document rate limits for each endpoint
4. Create internal security guidelines

## Post-Installation Configuration

### Configure Rate Limits Per Endpoint

Update your API endpoints to use appropriate rate limits:

```typescript
// High-traffic read endpoints
rateLimit: {
  maxRequests: 2000,
  windowMs: 3600000, // 1 hour
}

// Write endpoints
rateLimit: {
  maxRequests: 500,
  windowMs: 3600000,
}

// Sensitive operations
rateLimit: {
  maxRequests: 100,
  windowMs: 3600000,
}
```

### Set Up IP Whitelisting (Optional)

For production environments with known IP addresses:

```sql
-- Add company-wide IP whitelist
INSERT INTO ip_whitelist (company_id, ip_address, description, created_by)
VALUES
  ('company-uuid', '203.0.113.0', 'Office IP', 'admin-uuid'),
  ('company-uuid', '203.0.113.1', 'Backup Office IP', 'admin-uuid');
```

### Configure Alerts

Set up alerts for:
- Rate limit violations
- Failed authentication attempts
- Unusual API usage patterns
- High error rates

Example alert query:

```sql
-- Alert if error rate > 10% in last hour
SELECT
  identifier,
  COUNT(*) as total_requests,
  COUNT(*) FILTER (WHERE status_code >= 400) as errors,
  ROUND((COUNT(*) FILTER (WHERE status_code >= 400)::NUMERIC / COUNT(*) * 100), 2) as error_rate
FROM api_request_logs
WHERE created_at >= NOW() - INTERVAL '1 hour'
GROUP BY identifier
HAVING COUNT(*) FILTER (WHERE status_code >= 400)::NUMERIC / COUNT(*) > 0.1;
```

## Troubleshooting Installation

### Problem: Migration Fails

**Error:** "relation already exists"

**Solution:**
```sql
-- Check if tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_name IN ('api_keys', 'api_request_logs', 'ip_whitelist');

-- If they exist, drop them (CAUTION: This deletes data!)
DROP TABLE IF EXISTS api_keys CASCADE;
DROP TABLE IF EXISTS api_request_logs CASCADE;
DROP TABLE IF EXISTS ip_whitelist CASCADE;

-- Re-run migration
```

### Problem: Permission Denied

**Error:** "permission denied for table api_keys"

**Solution:**
```sql
-- Grant necessary permissions
GRANT ALL ON api_keys TO authenticated;
GRANT ALL ON api_request_logs TO authenticated;
GRANT ALL ON ip_whitelist TO authenticated;

-- Or grant to specific role
GRANT ALL ON api_keys TO your_role;
```

### Problem: RLS Policies Block Access

**Error:** "new row violates row-level security policy"

**Solution:**
```sql
-- Temporarily disable RLS for testing (NOT for production!)
ALTER TABLE api_keys DISABLE ROW LEVEL SECURITY;

-- Or check if user has proper company_id
SELECT id, company_id FROM profiles WHERE id = auth.uid();

-- Re-enable RLS
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
```

### Problem: Functions Not Found

**Error:** "function cleanup_old_api_request_logs does not exist"

**Solution:**
```sql
-- Check if functions exist
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public';

-- Re-run the function creation part of migration
-- Copy and paste the function definitions from the migration file
```

## Rollback Procedure

If you need to rollback the installation:

```sql
-- Drop tables (CAUTION: This deletes all data!)
DROP TABLE IF EXISTS api_request_logs CASCADE;
DROP TABLE IF EXISTS ip_whitelist CASCADE;
DROP TABLE IF EXISTS api_keys CASCADE;

-- Drop functions
DROP FUNCTION IF EXISTS update_api_keys_updated_at() CASCADE;
DROP FUNCTION IF EXISTS cleanup_old_api_request_logs(INTEGER) CASCADE;
DROP FUNCTION IF EXISTS get_rate_limit_stats(VARCHAR, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS is_api_key_valid(VARCHAR, VARCHAR) CASCADE;

-- Drop views (if created)
DROP VIEW IF EXISTS api_usage_summary CASCADE;

-- Restore from backup if needed
psql -h your-db-host -U your-user -d your-database < backup_YYYYMMDD.sql
```

## Security Checklist

After installation, verify:

- [ ] Database migration completed successfully
- [ ] All tables created with proper indexes
- [ ] RLS policies enabled and working
- [ ] Functions created and accessible
- [ ] Permissions granted correctly
- [ ] API key creation works
- [ ] API authentication works
- [ ] Rate limiting functions correctly
- [ ] Request logging is active
- [ ] IP whitelisting works (if enabled)
- [ ] Log cleanup scheduled
- [ ] Monitoring queries work
- [ ] Documentation updated
- [ ] Team trained on API key management
- [ ] Backup procedures in place

## Next Steps

1. **Create API Keys for Integrations**
   - Identify all external integrations
   - Create API keys with appropriate permissions
   - Document and share keys securely

2. **Update Existing Endpoints**
   - Add authentication middleware to all API endpoints
   - Configure appropriate rate limits
   - Test each endpoint

3. **Set Up Monitoring**
   - Create monitoring dashboard
   - Configure alerts
   - Set up log analysis

4. **Train Team**
   - Share documentation
   - Conduct training session
   - Create internal guidelines

5. **Security Audit**
   - Review all API keys
   - Verify permissions
   - Test security measures
   - Document findings

## Support

For installation issues:
- Check troubleshooting section above
- Review migration logs
- Verify database permissions
- Contact system administrator

For usage questions:
- See `API_SECURITY_QUICK_START.md`
- Review `lib/services/API_SECURITY_README.md`
- Check API documentation

## Maintenance Schedule

### Daily
- Monitor API usage
- Check error rates
- Review rate limit hits

### Weekly
- Review API key usage
- Check for suspicious activity
- Analyze performance metrics

### Monthly
- Rotate API keys
- Review permissions
- Update IP whitelists
- Clean up old logs

### Quarterly
- Security audit
- Performance review
- Documentation update
- Team training refresh

## Conclusion

The API authentication and security system is now installed and ready for use. Follow the post-installation configuration steps to customize it for your environment, and refer to the quick start guide for usage instructions.

Remember to:
- Keep API keys secure
- Monitor usage regularly
- Follow security best practices
- Keep documentation updated

For questions or issues, refer to the comprehensive documentation or contact your system administrator.
