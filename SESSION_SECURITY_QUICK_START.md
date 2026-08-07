# Session Security - Quick Start Guide

## Overview

The Session Security module provides comprehensive session management with:
- **Session Timeout Configuration**: Automatically log out inactive users
- **Concurrent Session Limits**: Control how many devices can be logged in simultaneously
- **Session Hijacking Prevention**: Detect and prevent unauthorized session access
- **Device Tracking**: Monitor all devices accessing user accounts
- **Activity Monitoring**: Track user activity and session health

## Features

### 1. Session Timeout
- Configurable inactivity timeout (default: 30 minutes)
- Automatic logout after timeout period
- Activity tracking on user interactions
- Warning notifications before timeout

### 2. Concurrent Session Management
- Limit number of active sessions per user (default: 3)
- Automatic termination of oldest sessions when limit exceeded
- Manual session termination from settings
- View all active sessions with device details

### 3. Session Hijacking Prevention
- Device fingerprint validation
- IP address validation
- User agent validation
- Automatic session termination on suspicious activity

### 4. Device Tracking
- Track device type (desktop, mobile, tablet)
- Browser and OS detection
- IP address logging
- Last activity timestamps
- Session creation timestamps

## Installation

### 1. Run Database Migration

```bash
psql -U postgres -d your_database -f sql/session_security_migration.sql
```

This creates:
- `session_devices` table for tracking sessions
- Helper functions for session management
- RLS policies for security
- Indexes for performance

### 2. Configure Environment

No additional environment variables required. The module uses existing Supabase configuration.

## Usage

### For Administrators

#### Access Session Security Settings

1. Navigate to **Settings > Session Security**
2. Configure security options:
   - **Session Timeout**: Set inactivity timeout (5-1440 minutes)
   - **Max Concurrent Sessions**: Set limit (1-10 sessions)
   - **Device Tracking**: Enable/disable device information tracking
   - **IP Validation**: Enable/disable IP address validation
   - **Fingerprint Validation**: Enable/disable device fingerprint validation

#### View Active Sessions

The Session Security page displays:
- All active sessions for your account
- Device information (type, browser, OS)
- IP addresses
- Last activity timestamps
- Current session indicator

#### Terminate Sessions

- **Terminate Single Session**: Click the delete icon next to any session
- **Terminate All Others**: Click "Terminate All Others" button to log out all other devices

### For Developers

#### Using the Session Security Service

```typescript
import { getSessionSecurityService } from '@/lib/services/session-security'

const sessionService = getSessionSecurityService()

// Get session configuration
const config = await sessionService.getSessionConfig(companyId)

// Track new session
await sessionService.trackSessionDevice(
  userId,
  sessionId,
  userAgent,
  ipAddress
)

// Validate session
const validation = await sessionService.validateSession(
  sessionId,
  userId,
  companyId,
  currentIp,
  currentUserAgent
)

// Get active sessions
const sessions = await sessionService.getActiveSessions(userId)

// Terminate session
await sessionService.terminateSession(sessionId)

// Get statistics
const stats = await sessionService.getSessionStatistics(userId)
```

#### Using the React Hook

```typescript
import { useSessionSecurity } from '@/hooks/useSessionSecurity'

function MyComponent() {
  const {
    checkSession,
    getActiveSessions,
    terminateSession,
    terminateOtherSessions,
    getSessionStatistics,
  } = useSessionSecurity({
    enableMonitoring: true,
    checkInterval: 60000, // Check every minute
    onSessionInvalid: () => {
      // Handle invalid session
      console.log('Session is invalid')
    },
    onSessionWarning: (reason) => {
      // Handle session warning
      console.log('Session warning:', reason)
    },
  })

  // Use the hook methods
  const handleViewSessions = async () => {
    const sessions = await getActiveSessions()
    console.log('Active sessions:', sessions)
  }

  return <div>...</div>
}
```

#### Middleware Integration

```typescript
import { withSessionSecurity } from '@/lib/middleware/session-security-middleware'

export async function GET(request: NextRequest) {
  return withSessionSecurity(request, async (req) => {
    // Your API logic here
    return NextResponse.json({ data: 'success' })
  })
}
```

## Configuration Options

### Session Timeout
- **Minimum**: 5 minutes
- **Maximum**: 1440 minutes (24 hours)
- **Default**: 30 minutes
- **Recommendation**: 30-60 minutes for most applications

### Concurrent Sessions
- **Minimum**: 1 session
- **Maximum**: 10 sessions
- **Default**: 3 sessions
- **Recommendation**: 3-5 sessions for normal users

### Security Features

#### Device Tracking
- **Enabled**: Track device type, browser, OS, and IP
- **Disabled**: Minimal tracking (session ID only)
- **Recommendation**: Keep enabled for security

#### IP Validation
- **Enabled**: Terminate session if IP changes
- **Disabled**: Allow IP changes (useful for mobile users)
- **Recommendation**: Enable for high-security environments, disable for mobile-heavy usage

#### Fingerprint Validation
- **Enabled**: Validate device fingerprint on each request
- **Disabled**: Skip fingerprint validation
- **Recommendation**: Enable for maximum security

## Security Best Practices

### 1. Session Timeout
- Set appropriate timeout based on sensitivity
- Shorter timeouts for admin/financial operations
- Longer timeouts for general usage

### 2. Concurrent Sessions
- Limit to 3-5 sessions for most users
- Lower limit (1-2) for high-privilege accounts
- Higher limit (5-10) for power users if needed

### 3. IP Validation
- Enable for office/fixed-location users
- Disable or use with caution for mobile users
- Consider VPN usage in your organization

### 4. Device Tracking
- Always enable for audit trail
- Review active sessions regularly
- Investigate suspicious devices immediately

### 5. Session Monitoring
- Review session statistics weekly
- Look for unusual patterns (many devices, locations)
- Terminate suspicious sessions immediately

## Troubleshooting

### Session Timeout Too Aggressive
**Problem**: Users getting logged out too frequently
**Solution**: Increase timeout in settings (e.g., 60 minutes)

### Too Many Concurrent Sessions
**Problem**: Users can't log in due to session limit
**Solution**: 
1. Increase concurrent session limit
2. Terminate old sessions from settings
3. Ask users to log out properly

### IP Validation Issues
**Problem**: Users getting logged out when IP changes
**Solution**: 
1. Disable IP validation if users are mobile
2. Whitelist VPN IP ranges
3. Use fingerprint validation instead

### Session Hijacking Detected
**Problem**: Suspicious session activity detected
**Solution**:
1. Terminate the suspicious session immediately
2. Force password reset for the user
3. Review audit logs for the session
4. Enable all security features

## Database Functions

### cleanup_expired_sessions
Automatically terminates sessions that have been inactive for the specified timeout period.

```sql
SELECT cleanup_expired_sessions(30); -- 30 minutes timeout
```

### enforce_session_limit
Terminates oldest sessions when a user exceeds the maximum concurrent session limit.

```sql
SELECT enforce_session_limit('user-id', 3); -- Max 3 sessions
```

### get_active_session_count
Returns the number of active sessions for a user.

```sql
SELECT get_active_session_count('user-id');
```

### detect_suspicious_session
Checks if a session shows signs of hijacking.

```sql
SELECT * FROM detect_suspicious_session('session-id', 'current-ip', 'current-fingerprint');
```

## Monitoring and Alerts

### Session Statistics View
Query the `session_statistics` view for user session analytics:

```sql
SELECT * FROM session_statistics WHERE user_id = 'user-id';
```

Returns:
- Total sessions
- Active sessions
- Device breakdown (desktop/mobile/tablet)
- Last activity timestamp
- First session timestamp

### Audit Logs
All session security events are logged to `erp_audit_logs`:
- Session creation
- Session termination
- Validation failures
- Limit enforcement
- Suspicious activity

Query audit logs:
```sql
SELECT * FROM erp_audit_logs 
WHERE action LIKE 'session_%' 
AND user_id = 'user-id'
ORDER BY created_at DESC;
```

## API Endpoints

### Get Session Configuration
```
GET /api/settings/session-security/config
```

### Update Session Configuration
```
POST /api/settings/session-security/config
Body: { timeout_minutes, max_concurrent_sessions, ... }
```

### Get Active Sessions
```
GET /api/settings/session-security/sessions
```

### Terminate Session
```
DELETE /api/settings/session-security/sessions/:sessionId
```

### Get Session Statistics
```
GET /api/settings/session-security/statistics
```

## Performance Considerations

### Database Indexes
The migration creates indexes on:
- `user_id` - Fast user session lookups
- `session_id` - Fast session validation
- `is_active` - Filter active sessions
- `last_activity` - Timeout detection
- `device_fingerprint` - Hijacking detection

### Cleanup Schedule
Run `cleanup_expired_sessions()` periodically:
- Every 15 minutes (recommended)
- Every hour (minimum)
- Use pg_cron or application scheduler

### Caching
Consider caching session configuration:
- Cache timeout: 5-10 minutes
- Invalidate on configuration changes
- Per-company caching

## Integration with Existing Auth

The session security module integrates with the existing AuthContext:
- Automatic activity tracking on user interactions
- Session timeout warnings
- Automatic logout on timeout
- Device tracking on login

No changes required to existing authentication flow.

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review audit logs for security events
3. Check session statistics for patterns
4. Contact system administrator

## Related Documentation

- [Security Hardening Guide](./SECURITY_HARDENING_GUIDE.md)
- [Authentication Enhancement](./contexts/AUTH_ENHANCEMENT_README.md)
- [Audit Logging](./lib/services/audit.ts)
