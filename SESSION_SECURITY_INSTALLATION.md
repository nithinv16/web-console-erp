# Session Security - Installation Guide

## Prerequisites

- PostgreSQL database (via Supabase)
- Existing ERP system with authentication
- Node.js and npm/yarn installed
- Access to database for running migrations

## Installation Steps

### Step 1: Database Migration

Run the session security migration to create required tables and functions:

```bash
# Using psql
psql -U postgres -d your_database -f sql/session_security_migration.sql

# Or using Supabase CLI
supabase db push sql/session_security_migration.sql
```

This creates:
- `session_devices` table
- Helper functions for session management
- RLS policies
- Indexes for performance
- Views for statistics

### Step 2: Verify Database Setup

Check that the tables were created successfully:

```sql
-- Check if table exists
SELECT * FROM session_devices LIMIT 1;

-- Check if functions exist
SELECT proname FROM pg_proc WHERE proname LIKE '%session%';

-- Verify RLS is enabled
SELECT tablename, rowsecurity FROM pg_tables WHERE tablename = 'session_devices';
```

### Step 3: Configure Session Settings

Add session security configuration to your company settings:

```typescript
import { getSessionSecurityService } from '@/lib/services/session-security'

const sessionService = getSessionSecurityService()

// Set default configuration for your company
await sessionService.updateSessionConfig(companyId, {
  timeout_minutes: 30,
  max_concurrent_sessions: 3,
  enable_device_tracking: true,
  enable_ip_validation: true,
  enable_fingerprint_validation: true,
})
```

### Step 4: Update AuthContext (Optional)

The AuthContext already includes session timeout functionality. To enhance it with device tracking:

```typescript
// In your login handler
import { trackNewSession } from '@/lib/middleware/session-security-middleware'

// After successful login
await trackNewSession(
  userId,
  session.access_token,
  navigator.userAgent,
  ipAddress
)
```

### Step 5: Add Session Security Monitoring

Add the session security hook to your main layout or app component:

```typescript
// app/layout.tsx or similar
import { useSessionSecurity } from '@/hooks/useSessionSecurity'

export default function RootLayout({ children }) {
  useSessionSecurity({
    enableMonitoring: true,
    checkInterval: 60000, // Check every minute
  })

  return <html>{children}</html>
}
```

### Step 6: Add Navigation Link

Add a link to the session security settings page in your settings menu:

```typescript
// In your settings navigation
{
  title: 'Session Security',
  href: '/settings/session-security',
  icon: SecurityIcon,
}
```

### Step 7: Set Up Cleanup Job (Optional)

For automatic cleanup of expired sessions, set up a scheduled job:

#### Option A: Using pg_cron (PostgreSQL Extension)

```sql
-- Enable pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule cleanup every 15 minutes
SELECT cron.schedule(
  'cleanup-expired-sessions',
  '*/15 * * * *',
  $$SELECT cleanup_expired_sessions(30)$$
);
```

#### Option B: Using Application Scheduler

```typescript
// In your server or background job
import { getSessionSecurityService } from '@/lib/services/session-security'

// Run every 15 minutes
setInterval(async () => {
  const sessionService = getSessionSecurityService()
  const companies = await getAllCompanies() // Your function to get companies
  
  for (const company of companies) {
    await sessionService.cleanupExpiredSessions(company.id)
  }
}, 15 * 60 * 1000)
```

#### Option C: Using Supabase Edge Functions

```typescript
// supabase/functions/cleanup-sessions/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  )

  // Call cleanup function
  const { data, error } = await supabase.rpc('cleanup_expired_sessions', {
    timeout_minutes: 30
  })

  return new Response(
    JSON.stringify({ cleaned: data, error }),
    { headers: { 'Content-Type': 'application/json' } }
  )
})
```

Then schedule it with Supabase cron:
```sql
SELECT cron.schedule(
  'cleanup-sessions',
  '*/15 * * * *',
  $$SELECT net.http_post(
    url:='https://your-project.supabase.co/functions/v1/cleanup-sessions',
    headers:='{"Authorization": "Bearer YOUR_ANON_KEY"}'::jsonb
  )$$
);
```

### Step 8: Test the Installation

1. **Test Session Creation**:
   - Log in to the application
   - Check that a session is created in `session_devices` table
   - Verify device information is captured

2. **Test Session Timeout**:
   - Set a short timeout (e.g., 2 minutes)
   - Wait for timeout period without activity
   - Verify automatic logout occurs

3. **Test Concurrent Sessions**:
   - Set max sessions to 2
   - Log in from 3 different devices/browsers
   - Verify oldest session is terminated

4. **Test Session Termination**:
   - Go to Settings > Session Security
   - View active sessions
   - Terminate a session
   - Verify the session is logged out

5. **Test Security Validation**:
   - Enable IP validation
   - Try to use a session from a different IP
   - Verify session is terminated

## Configuration Options

### Default Configuration

```typescript
{
  timeout_minutes: 30,              // 30 minutes of inactivity
  max_concurrent_sessions: 3,       // Maximum 3 active sessions
  enable_device_tracking: true,     // Track device information
  enable_ip_validation: true,       // Validate IP address
  enable_fingerprint_validation: true // Validate device fingerprint
}
```

### Recommended Configurations

#### High Security Environment
```typescript
{
  timeout_minutes: 15,
  max_concurrent_sessions: 2,
  enable_device_tracking: true,
  enable_ip_validation: true,
  enable_fingerprint_validation: true
}
```

#### Mobile-Friendly Environment
```typescript
{
  timeout_minutes: 60,
  max_concurrent_sessions: 5,
  enable_device_tracking: true,
  enable_ip_validation: false,      // Disable for mobile users
  enable_fingerprint_validation: true
}
```

#### Balanced Configuration
```typescript
{
  timeout_minutes: 30,
  max_concurrent_sessions: 3,
  enable_device_tracking: true,
  enable_ip_validation: true,
  enable_fingerprint_validation: true
}
```

## Troubleshooting

### Migration Fails

**Error**: Table already exists
```
Solution: Drop the table and re-run migration
DROP TABLE IF EXISTS session_devices CASCADE;
```

**Error**: Function already exists
```
Solution: Use CREATE OR REPLACE FUNCTION (already in migration)
```

### RLS Policies Not Working

**Error**: Users can't access their sessions
```
Solution: Verify RLS policies are created
SELECT * FROM pg_policies WHERE tablename = 'session_devices';
```

### Sessions Not Being Tracked

**Error**: No sessions in session_devices table
```
Solution: 
1. Check if trackNewSession is called on login
2. Verify user has permission to insert
3. Check application logs for errors
```

### Cleanup Job Not Running

**Error**: Expired sessions not being cleaned up
```
Solution:
1. Verify pg_cron is installed: SELECT * FROM pg_extension WHERE extname = 'pg_cron';
2. Check cron jobs: SELECT * FROM cron.job;
3. Check cron logs: SELECT * FROM cron.job_run_details;
```

### Performance Issues

**Error**: Slow session validation
```
Solution:
1. Verify indexes are created: \d session_devices
2. Run ANALYZE on the table: ANALYZE session_devices;
3. Check query plans: EXPLAIN ANALYZE SELECT ...
```

## Uninstallation

To remove the session security module:

```sql
-- Drop scheduled jobs
SELECT cron.unschedule('cleanup-expired-sessions');

-- Drop views
DROP VIEW IF EXISTS session_statistics;

-- Drop functions
DROP FUNCTION IF EXISTS cleanup_expired_sessions;
DROP FUNCTION IF EXISTS enforce_session_limit;
DROP FUNCTION IF EXISTS get_active_session_count;
DROP FUNCTION IF EXISTS detect_suspicious_session;
DROP FUNCTION IF EXISTS update_session_devices_updated_at;

-- Drop table
DROP TABLE IF EXISTS session_devices CASCADE;
```

## Next Steps

After installation:

1. Review the [Quick Start Guide](./SESSION_SECURITY_QUICK_START.md)
2. Configure session settings for your organization
3. Train users on session management
4. Set up monitoring and alerts
5. Review session statistics regularly

## Support

For installation issues:
1. Check the troubleshooting section above
2. Verify all prerequisites are met
3. Review database logs for errors
4. Check application logs for errors
5. Contact system administrator

## Related Documentation

- [Quick Start Guide](./SESSION_SECURITY_QUICK_START.md)
- [Security Hardening Guide](./SECURITY_HARDENING_GUIDE.md)
- [Database Migration Guide](./sql/README_MIGRATION.md)
