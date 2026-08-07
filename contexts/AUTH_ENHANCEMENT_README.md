# Enhanced Authentication System

## Overview

The enhanced authentication system provides comprehensive security features including permission loading, session management, activity tracking, audit logging, and automatic session timeout.

## Features Implemented

### 1. User Permission Loading

The AuthContext now automatically loads user permissions and roles when a user logs in:

```typescript
const { permissions, roles } = useAuth();
```

- Fetches user roles from the `user_roles` table
- Aggregates permissions from all assigned roles
- Makes permissions available throughout the application via context

### 2. Session Management with Activity Tracking

The system tracks user activity and manages session lifecycle:

- **Activity Events Tracked**: mousedown, keydown, scroll, touchstart
- **Last Activity Timestamp**: Available via `lastActivity` in context
- **Manual Activity Update**: Call `updateActivity()` to manually update activity timestamp

```typescript
const { lastActivity, updateActivity } = useAuth();
```

### 3. Audit Logging Service

A comprehensive audit logging service (`lib/services/audit.ts`) provides:

#### Authentication Event Logging
```typescript
await auditService.logAuthEvent(userId, 'login', metadata);
```

Supported events:
- `login` - User successfully logged in
- `logout` - User logged out
- `login_failed` - Failed login attempt
- `session_timeout` - Session expired due to inactivity

#### Data Access Logging
```typescript
await auditService.logDataAccess(userId, companyId, module, recordId, 'view');
```

#### Data Modification Logging
```typescript
await auditService.logDataModification(
  userId,
  companyId,
  module,
  recordId,
  'update',
  oldValues,
  newValues
);
```

#### Retrieving Audit Logs
```typescript
// Get filtered audit logs
const { data } = await auditService.getAuditLogs({
  companyId: 'company-id',
  userId: 'user-id',
  module: 'products',
  startDate: '2025-01-01',
  endDate: '2025-12-31',
  limit: 50,
});

// Get audit trail for specific record
const { data } = await auditService.getRecordAuditTrail(
  companyId,
  'products',
  productId
);
```

### 4. Last Login Tracking

The system automatically updates the `last_login` field in the `profiles` table when a user logs in:

```typescript
// Automatically updated on login
// Access via user object
const { user } = useAuth();
console.log(user?.last_login);
```

### 5. Automatic Session Timeout

The system implements automatic session timeout after 30 minutes of inactivity:

- **Timeout Duration**: 30 minutes (configurable via `SESSION_TIMEOUT_MS`)
- **Check Interval**: Every 1 minute (configurable via `ACTIVITY_CHECK_INTERVAL_MS`)
- **Behavior**: 
  - Displays toast notification when session expires
  - Logs session timeout event to audit log
  - Automatically signs out the user
  - Clears all session data and timers

## Configuration

### Session Timeout Settings

Edit the constants in `contexts/AuthContext.tsx`:

```typescript
// Session timeout configuration (30 minutes of inactivity)
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

// Check every minute
const ACTIVITY_CHECK_INTERVAL_MS = 60 * 1000; // 1 minute
```

### Activity Events

To add or remove activity tracking events, modify the `activityEvents` array:

```typescript
const activityEvents = ['mousedown', 'keydown', 'scroll', 'touchstart'];
```

## Usage Examples

### Using Permissions in Components

```typescript
import { useAuth } from '@/contexts/AuthContext';

function MyComponent() {
  const { permissions } = useAuth();
  
  const canCreateProducts = permissions.some(
    p => p.module === 'products' && p.actions.includes('create')
  );
  
  return (
    <div>
      {canCreateProducts && <button>Create Product</button>}
    </div>
  );
}
```

### Using Permission Gate Component

```typescript
import { PermissionGate } from '@/components/common/PermissionGate';

function MyComponent() {
  return (
    <PermissionGate module="products" action="create">
      <button>Create Product</button>
    </PermissionGate>
  );
}
```

### Logging Custom Events

```typescript
import { auditService } from '@/lib/services/audit';
import { useAuth } from '@/contexts/AuthContext';

function MyComponent() {
  const { user } = useAuth();
  
  const handleExport = async () => {
    // Perform export
    
    // Log the export action
    await auditService.logDataAccess(
      user!.id,
      user!.company_id!,
      'products',
      'all',
      'export'
    );
  };
  
  return <button onClick={handleExport}>Export</button>;
}
```

### Viewing Audit Logs

```typescript
import { auditService } from '@/lib/services/audit';
import { useAuth } from '@/contexts/AuthContext';

function AuditLogViewer() {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  
  useEffect(() => {
    const fetchLogs = async () => {
      const { data } = await auditService.getAuditLogs({
        companyId: user?.company_id,
        limit: 100,
      });
      
      if (data) {
        setLogs(data);
      }
    };
    
    fetchLogs();
  }, [user]);
  
  return (
    <div>
      {logs.map(log => (
        <div key={log.id}>
          {log.action} - {log.module} - {log.created_at}
        </div>
      ))}
    </div>
  );
}
```

## Database Requirements

### Required Tables

1. **erp_audit_logs** - Stores all audit log entries
   - user_id
   - company_id
   - action
   - module
   - record_id
   - old_values (JSONB)
   - new_values (JSONB)
   - ip_address
   - user_agent
   - created_at

2. **profiles** - Enhanced with:
   - last_login (timestamp)
   - company_id
   - department_id
   - permissions (JSONB)
   - is_active

3. **user_roles** - Junction table for user-role assignments
   - user_id
   - role_id
   - company_id
   - assigned_by
   - assigned_at

4. **roles** - Role definitions
   - id
   - code
   - name
   - description
   - permissions (JSONB)
   - is_system_role
   - company_id
   - created_at
   - updated_at

## Security Considerations

1. **Session Timeout**: Prevents unauthorized access from unattended sessions
2. **Activity Tracking**: Monitors user engagement and detects suspicious patterns
3. **Audit Logging**: Provides complete audit trail for compliance and security
4. **Permission Loading**: Ensures users only see and access authorized features
5. **Last Login Tracking**: Helps detect unauthorized access attempts

## Requirements Satisfied

- ✅ **1.1**: Role-based access control with permission loading
- ✅ **1.5**: Audit trail logging for all user actions
- ✅ **1.6**: Session management with activity tracking
- ✅ **17.2**: Security logging for authentication events
- ✅ **17.3**: Comprehensive audit trail for compliance

## Future Enhancements

1. **Multi-Factor Authentication (MFA)**: Add 2FA support
2. **IP Whitelisting**: Restrict access by IP address
3. **Device Fingerprinting**: Track and manage trusted devices
4. **Suspicious Activity Detection**: Alert on unusual patterns
5. **Session Management UI**: Allow users to view and revoke active sessions
6. **Configurable Timeout**: Allow per-user or per-role timeout settings
