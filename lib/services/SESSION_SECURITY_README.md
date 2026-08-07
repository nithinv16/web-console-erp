# Session Security Service

## Overview

The Session Security Service provides comprehensive session management and security features for the ERP system. It implements industry best practices for session handling, including timeout management, concurrent session limits, and hijacking prevention.

## Features

### 1. Session Timeout Management
- Configurable inactivity timeout
- Automatic session termination
- Activity tracking
- Grace period warnings

### 2. Concurrent Session Control
- Limit active sessions per user
- Automatic oldest session termination
- Manual session management
- Real-time session monitoring

### 3. Session Hijacking Prevention
- Device fingerprint validation
- IP address validation
- User agent validation
- Suspicious activity detection

### 4. Device Tracking
- Device type detection (desktop/mobile/tablet)
- Browser identification
- Operating system detection
- IP address logging
- Activity timestamps

### 5. Security Auditing
- Comprehensive audit logging
- Session statistics
- Security event tracking
- Compliance reporting

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Client Application                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ AuthContext  │  │ useSession   │  │ Settings UI  │     │
│  │              │  │ Security     │  │              │     │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘     │
│         │                  │                  │              │
└─────────┼──────────────────┼──────────────────┼──────────────┘
          │                  │                  │
          ▼                  ▼                  ▼
┌─────────────────────────────────────────────────────────────┐
│              Session Security Service Layer                  │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  SessionSecurityService                              │  │
│  │  - validateSession()                                 │  │
│  │  - trackSessionDevice()                              │  │
│  │  - enforceSessionLimit()                             │  │
│  │  - terminateSession()                                │  │
│  │  - getSessionStatistics()                            │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────┐
│                    Database Layer                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ session_     │  │ Helper       │  │ Audit        │     │
│  │ devices      │  │ Functions    │  │ Logs         │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

## API Reference

### SessionSecurityService

#### Constructor
```typescript
const service = new SessionSecurityService()
```

#### Methods

##### getSessionConfig(companyId: string): Promise<SessionConfig>
Get session security configuration for a company.

```typescript
const config = await service.getSessionConfig('company-id')
// Returns: { timeout_minutes, max_concurrent_sessions, ... }
```

##### updateSessionConfig(companyId: string, config: Partial<SessionConfig>): Promise<void>
Update session security configuration.

```typescript
await service.updateSessionConfig('company-id', {
  timeout_minutes: 60,
  max_concurrent_sessions: 5
})
```

##### generateDeviceFingerprint(userAgent: string, ipAddress: string): string
Generate a unique device fingerprint.

```typescript
const fingerprint = service.generateDeviceFingerprint(
  'Mozilla/5.0...',
  '192.168.1.1'
)
// Returns: SHA-256 hash
```

##### parseUserAgent(userAgent: string): DeviceInfo
Parse user agent string to extract device information.

```typescript
const info = service.parseUserAgent('Mozilla/5.0...')
// Returns: { device_type, browser, os }
```

##### trackSessionDevice(userId, sessionId, userAgent, ipAddress): Promise<SessionDevice>
Track a new session device.

```typescript
const device = await service.trackSessionDevice(
  'user-id',
  'session-id',
  navigator.userAgent,
  '192.168.1.1'
)
```

##### updateSessionActivity(sessionId: string): Promise<void>
Update the last activity timestamp for a session.

```typescript
await service.updateSessionActivity('session-id')
```

##### getActiveSessions(userId: string): Promise<SessionDevice[]>
Get all active sessions for a user.

```typescript
const sessions = await service.getActiveSessions('user-id')
```

##### checkConcurrentSessionLimit(userId, companyId): Promise<LimitCheck>
Check if user has reached concurrent session limit.

```typescript
const check = await service.checkConcurrentSessionLimit('user-id', 'company-id')
// Returns: { allowed, activeCount, maxAllowed }
```

##### enforceSessionLimit(userId, companyId): Promise<void>
Enforce concurrent session limit by terminating oldest sessions.

```typescript
await service.enforceSessionLimit('user-id', 'company-id')
```

##### validateSession(sessionId, userId, companyId, currentIp, currentUserAgent): Promise<ValidationResult>
Validate session security.

```typescript
const result = await service.validateSession(
  'session-id',
  'user-id',
  'company-id',
  '192.168.1.1',
  navigator.userAgent
)
// Returns: { valid, reason?, action? }
```

##### terminateSession(sessionId: string): Promise<void>
Terminate a specific session.

```typescript
await service.terminateSession('session-id')
```

##### terminateAllSessions(userId: string): Promise<void>
Terminate all sessions for a user.

```typescript
await service.terminateAllSessions('user-id')
```

##### terminateOtherSessions(userId, currentSessionId): Promise<void>
Terminate all sessions except the current one.

```typescript
await service.terminateOtherSessions('user-id', 'current-session-id')
```

##### cleanupExpiredSessions(companyId: string): Promise<number>
Clean up expired sessions based on timeout configuration.

```typescript
const count = await service.cleanupExpiredSessions('company-id')
// Returns: number of sessions cleaned up
```

##### getSessionStatistics(userId: string): Promise<Statistics>
Get session statistics for a user.

```typescript
const stats = await service.getSessionStatistics('user-id')
// Returns: { total_sessions, active_sessions, devices, browsers, locations }
```

##### logSecurityEvent(userId, sessionId, eventType, details): Promise<void>
Log a security event to audit logs.

```typescript
await service.logSecurityEvent(
  'user-id',
  'session-id',
  'validation_failed',
  { reason: 'IP mismatch', ip_address: '192.168.1.1' }
)
```

### Singleton Instance

```typescript
import { getSessionSecurityService } from '@/lib/services/session-security'

const service = getSessionSecurityService()
```

## Data Models

### SessionConfig
```typescript
interface SessionConfig {
  timeout_minutes: number
  max_concurrent_sessions: number
  enable_device_tracking: boolean
  enable_ip_validation: boolean
  enable_fingerprint_validation: boolean
}
```

### SessionDevice
```typescript
interface SessionDevice {
  id: string
  user_id: string
  session_id: string
  device_fingerprint: string
  device_type: string
  browser: string
  os: string
  ip_address: string
  user_agent: string
  last_activity: string
  created_at: string
  is_active: boolean
}
```

### SessionValidationResult
```typescript
interface SessionValidationResult {
  valid: boolean
  reason?: string
  action?: 'terminate' | 'warn' | 'none'
}
```

## Usage Examples

### Basic Session Tracking

```typescript
import { getSessionSecurityService } from '@/lib/services/session-security'

// On user login
const service = getSessionSecurityService()

await service.trackSessionDevice(
  userId,
  sessionId,
  navigator.userAgent,
  ipAddress
)

// Enforce session limit
await service.enforceSessionLimit(userId, companyId)
```

### Session Validation

```typescript
// On each request
const validation = await service.validateSession(
  sessionId,
  userId,
  companyId,
  currentIp,
  currentUserAgent
)

if (!validation.valid) {
  if (validation.action === 'terminate') {
    // Log out user
    await signOut()
  }
}
```

### Session Management

```typescript
// Get active sessions
const sessions = await service.getActiveSessions(userId)

// Terminate specific session
await service.terminateSession(sessionId)

// Terminate all other sessions
await service.terminateOtherSessions(userId, currentSessionId)
```

### Configuration Management

```typescript
// Get current config
const config = await service.getSessionConfig(companyId)

// Update config
await service.updateSessionConfig(companyId, {
  timeout_minutes: 60,
  max_concurrent_sessions: 5,
  enable_ip_validation: false
})
```

### Statistics and Monitoring

```typescript
// Get session statistics
const stats = await service.getSessionStatistics(userId)

console.log(`Total sessions: ${stats.total_sessions}`)
console.log(`Active sessions: ${stats.active_sessions}`)
console.log(`Desktop: ${stats.devices.desktop}`)
console.log(`Mobile: ${stats.devices.mobile}`)
```

## Security Considerations

### Device Fingerprinting
- Uses SHA-256 hash of user agent + IP address
- Not foolproof but provides reasonable security
- Can be bypassed by sophisticated attackers
- Should be combined with other security measures

### IP Validation
- Effective for fixed-location users
- Can cause issues for mobile users
- VPN usage may trigger false positives
- Consider disabling for mobile-heavy applications

### Session Timeout
- Balance security with user experience
- Shorter timeouts for sensitive operations
- Longer timeouts for general usage
- Provide warning before timeout

### Concurrent Sessions
- Prevents credential sharing
- May frustrate legitimate multi-device users
- Set appropriate limits based on use case
- Provide clear messaging when limit reached

## Performance Optimization

### Database Indexes
All necessary indexes are created by the migration:
- `user_id` for fast user lookups
- `session_id` for validation
- `is_active` for filtering
- `last_activity` for timeout detection
- Composite indexes for common queries

### Caching Strategy
Consider caching:
- Session configuration (5-10 minutes)
- Active session count (1-2 minutes)
- Device information (until session ends)

### Cleanup Schedule
Run cleanup regularly:
- Every 15 minutes (recommended)
- Every hour (minimum)
- Use database functions for efficiency

## Error Handling

The service throws errors for:
- Database connection failures
- Invalid parameters
- Permission denied
- Session not found

Always wrap service calls in try-catch:

```typescript
try {
  await service.validateSession(...)
} catch (error) {
  console.error('Session validation error:', error)
  // Handle error appropriately
}
```

## Testing

### Unit Tests
```typescript
describe('SessionSecurityService', () => {
  it('should generate device fingerprint', () => {
    const fingerprint = service.generateDeviceFingerprint(
      'Mozilla/5.0...',
      '192.168.1.1'
    )
    expect(fingerprint).toHaveLength(64) // SHA-256 hex
  })

  it('should parse user agent', () => {
    const info = service.parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/91.0')
    expect(info.device_type).toBe('desktop')
    expect(info.browser).toBe('Chrome')
    expect(info.os).toBe('Windows')
  })
})
```

### Integration Tests
```typescript
describe('Session Management', () => {
  it('should track new session', async () => {
    const device = await service.trackSessionDevice(
      'user-id',
      'session-id',
      'Mozilla/5.0...',
      '192.168.1.1'
    )
    expect(device.user_id).toBe('user-id')
    expect(device.is_active).toBe(true)
  })

  it('should enforce session limit', async () => {
    // Create 4 sessions
    // Enforce limit of 3
    // Verify oldest session is terminated
  })
})
```

## Migration Guide

### From No Session Management
1. Run database migration
2. Add session tracking to login flow
3. Configure default settings
4. Test with small user group
5. Roll out to all users

### From Basic Session Management
1. Run database migration
2. Migrate existing session data (if any)
3. Update session tracking code
4. Configure security features
5. Monitor for issues

## Troubleshooting

### Sessions Not Being Tracked
- Verify trackSessionDevice is called on login
- Check database permissions
- Review application logs

### Validation Failing
- Check IP validation settings
- Verify device fingerprint generation
- Review session timeout configuration

### Performance Issues
- Check database indexes
- Review cleanup schedule
- Consider caching strategy

## Related Documentation

- [Quick Start Guide](../../SESSION_SECURITY_QUICK_START.md)
- [Installation Guide](../../SESSION_SECURITY_INSTALLATION.md)
- [Security Hardening Guide](../../SECURITY_HARDENING_GUIDE.md)
- [Database Migration](../../sql/session_security_migration.sql)
