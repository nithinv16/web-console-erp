# API Authentication & Security

This document describes the API authentication and security features implemented in the ERP system.

## Overview

The API security system provides:

1. **Multiple Authentication Methods**
   - Session-based authentication (cookies)
   - Bearer token authentication
   - API key authentication

2. **Rate Limiting**
   - Token bucket algorithm
   - Per-API key or per-user limits
   - Configurable windows and thresholds

3. **Request Logging**
   - All API requests logged
   - Performance metrics tracked
   - Analytics and monitoring

4. **IP Whitelisting**
   - Optional IP restrictions
   - Per-API key configuration
   - Company-wide whitelist support

5. **Permission-Based Access Control**
   - Granular permissions
   - Role-based access
   - Resource-level authorization

## Authentication Methods

### 1. Session Authentication (Cookie-Based)

Used by the web application. Session is automatically managed by Supabase Auth.

```typescript
// Automatic - no special headers needed
fetch('/api/v1/products')
```

### 2. Bearer Token Authentication

Use Supabase access token in Authorization header.

```bash
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  https://your-domain.com/api/v1/products
```

### 3. API Key Authentication

Use API key in X-API-Key header for external integrations.

```bash
curl -H "X-API-Key: sk_live_..." \
  https://your-domain.com/api/v1/products
```

## API Key Management

### Creating an API Key

```typescript
import { ApiKeyService } from '@/lib/services/api-key'

const apiKeyService = new ApiKeyService(supabase)

const result = await apiKeyService.generateApiKey(
  companyId,
  userId,
  {
    name: 'Production Integration',
    permissions: ['products:read', 'orders:read', 'orders:write'],
    rate_limit: 1000, // requests per hour
    ip_whitelist: ['203.0.113.0', '203.0.113.1'], // optional
    expires_at: '2025-12-31T23:59:59Z', // optional
  }
)

// Save the plain key securely - it's only shown once!
console.log('API Key:', result.plainKey)
```

### Using the API Endpoint

```bash
# Create API key
curl -X POST https://your-domain.com/api/v1/auth/api-keys \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Production Integration",
    "permissions": ["products:read", "orders:write"],
    "rate_limit": 1000,
    "ip_whitelist": ["203.0.113.0"]
  }'

# List API keys
curl https://your-domain.com/api/v1/auth/api-keys

# Update API key
curl -X PUT https://your-domain.com/api/v1/auth/api-keys/{id} \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Updated Name",
    "rate_limit": 2000
  }'

# Revoke API key
curl -X DELETE https://your-domain.com/api/v1/auth/api-keys/{id}
```

## Rate Limiting

### Configuration

Rate limits are configured per endpoint:

```typescript
const authResult = await authenticateRequest(request, {
  requireAuth: true,
  rateLimit: {
    maxRequests: 1000,
    windowMs: 3600000, // 1 hour in milliseconds
  },
})
```

### Rate Limit Headers

Responses include rate limit information:

```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 995
X-RateLimit-Reset: 2024-01-15T12:00:00Z
```

When rate limit is exceeded:

```
HTTP/1.1 429 Too Many Requests
Retry-After: 3600

{
  "error": "Rate limit exceeded",
  "code": "RATE_LIMIT_EXCEEDED",
  "details": {
    "retryAfter": 3600,
    "resetAt": "2024-01-15T12:00:00Z"
  }
}
```

### Rate Limit Statistics

```typescript
import { getRateLimiter } from '@/lib/services/rate-limiter'

const rateLimiter = getRateLimiter(supabase)
const stats = await rateLimiter.getRateLimitStats(
  apiKeyId,
  3600000 // 1 hour window
)

console.log(stats)
// {
//   totalRequests: 850,
//   averageResponseTime: 125,
//   errorRate: 2.5
// }
```

## Permission System

### Permission Format

Permissions follow the format: `resource:action`

Examples:
- `products:read` - Read products
- `products:write` - Create/update products
- `orders:read` - Read orders
- `orders:write` - Create/update orders
- `*` - All permissions (admin)

### Checking Permissions

```typescript
const authResult = await authenticateRequest(request, {
  requireAuth: true,
  requiredPermissions: ['products:read', 'products:write'],
})
```

### Common Permission Sets

**Read-Only Access:**
```json
["products:read", "orders:read", "customers:read", "inventory:read"]
```

**Order Management:**
```json
["orders:read", "orders:write", "customers:read", "inventory:read"]
```

**Full Access:**
```json
["*"]
```

## IP Whitelisting

### Per-API Key Whitelist

```typescript
const result = await apiKeyService.generateApiKey(companyId, userId, {
  name: 'Restricted Integration',
  permissions: ['products:read'],
  ip_whitelist: ['203.0.113.0', '203.0.113.1'],
})
```

### Company-Wide Whitelist

```sql
INSERT INTO ip_whitelist (company_id, ip_address, description, created_by)
VALUES (
  'company-uuid',
  '203.0.113.0',
  'Office IP',
  'user-uuid'
);
```

### Endpoint-Level Whitelist

```typescript
const authResult = await authenticateRequest(request, {
  requireAuth: true,
  ipWhitelist: ['203.0.113.0', '203.0.113.1'],
})
```

## Request Logging

All API requests are automatically logged for:
- Rate limiting
- Analytics
- Debugging
- Security monitoring

### Log Structure

```typescript
{
  identifier: 'api-key-id or user-id',
  endpoint: '/api/v1/products',
  method: 'GET',
  status_code: 200,
  response_time_ms: 125,
  ip_address: '203.0.113.0',
  user_agent: 'Mozilla/5.0...',
  created_at: '2024-01-15T10:30:00Z'
}
```

### Querying Logs

```sql
-- Recent requests for an API key
SELECT * FROM api_request_logs
WHERE identifier = 'api-key-id'
ORDER BY created_at DESC
LIMIT 100;

-- Error rate analysis
SELECT
  DATE_TRUNC('hour', created_at) as hour,
  COUNT(*) as total_requests,
  COUNT(*) FILTER (WHERE status_code >= 400) as errors,
  ROUND(AVG(response_time_ms), 2) as avg_response_time
FROM api_request_logs
WHERE identifier = 'api-key-id'
  AND created_at >= NOW() - INTERVAL '24 hours'
GROUP BY hour
ORDER BY hour DESC;
```

### Log Cleanup

Old logs are automatically cleaned up:

```sql
-- Clean up logs older than 90 days
SELECT cleanup_old_api_request_logs(90);
```

## Using the Middleware

### Basic Usage

```typescript
import { authenticateRequest } from '@/lib/middleware/api-auth'

export async function GET(request: NextRequest) {
  const authResult = await authenticateRequest(request, {
    requireAuth: true,
  })

  if (!authResult.success || !authResult.context) {
    return authResult.response!
  }

  // Use authResult.context.companyId, authResult.context.userId, etc.
  const companyId = authResult.context.companyId
  // ... your logic
}
```

### With Permissions

```typescript
const authResult = await authenticateRequest(request, {
  requireAuth: true,
  requiredPermissions: ['products:write'],
})
```

### With Rate Limiting

```typescript
const authResult = await authenticateRequest(request, {
  requireAuth: true,
  rateLimit: {
    maxRequests: 100,
    windowMs: 60000, // 1 minute
  },
})
```

### With IP Whitelist

```typescript
const authResult = await authenticateRequest(request, {
  requireAuth: true,
  ipWhitelist: ['203.0.113.0'],
})
```

### Complete Example

```typescript
export async function POST(request: NextRequest) {
  const authResult = await authenticateRequest(request, {
    requireAuth: true,
    requiredPermissions: ['orders:write'],
    rateLimit: {
      maxRequests: 500,
      windowMs: 3600000, // 1 hour
    },
  })

  if (!authResult.success || !authResult.context) {
    return authResult.response!
  }

  const { companyId, userId, authType } = authResult.context

  // Your endpoint logic here
  const body = await request.json()
  // ...

  return NextResponse.json({ success: true, data: result })
}
```

## Security Best Practices

### API Key Security

1. **Never commit API keys to version control**
2. **Rotate keys regularly** (every 90 days recommended)
3. **Use different keys for different environments** (dev, staging, prod)
4. **Set expiration dates** for temporary integrations
5. **Use IP whitelisting** when possible
6. **Monitor API key usage** for suspicious activity
7. **Revoke unused keys** immediately

### Rate Limiting

1. **Set appropriate limits** based on expected usage
2. **Monitor rate limit hits** to detect abuse
3. **Implement exponential backoff** in client applications
4. **Use different limits** for read vs write operations

### Permissions

1. **Follow principle of least privilege**
2. **Grant only necessary permissions**
3. **Review permissions regularly**
4. **Use specific permissions** instead of wildcards

### IP Whitelisting

1. **Use for sensitive operations**
2. **Keep whitelist updated**
3. **Document IP addresses** and their purposes
4. **Monitor unauthorized access attempts**

## Database Schema

### api_keys Table

```sql
CREATE TABLE api_keys (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  name VARCHAR(255) NOT NULL,
  key_prefix VARCHAR(20) NOT NULL,
  key_hash VARCHAR(64) NOT NULL,
  permissions TEXT[] NOT NULL,
  rate_limit INTEGER NOT NULL DEFAULT 1000,
  ip_whitelist TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### api_request_logs Table

```sql
CREATE TABLE api_request_logs (
  id UUID PRIMARY KEY,
  identifier VARCHAR(255) NOT NULL,
  endpoint VARCHAR(500) NOT NULL,
  method VARCHAR(10) NOT NULL,
  status_code INTEGER NOT NULL,
  response_time_ms INTEGER NOT NULL,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### ip_whitelist Table

```sql
CREATE TABLE ip_whitelist (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

## Troubleshooting

### Authentication Fails

1. Check if API key is active: `SELECT * FROM api_keys WHERE key_prefix = 'sk_live_...'`
2. Verify API key hasn't expired
3. Check IP whitelist if configured
4. Ensure correct authentication header format

### Rate Limit Issues

1. Check current usage: `SELECT get_rate_limit_stats('identifier', 60)`
2. Verify rate limit configuration
3. Check for clock skew issues
4. Review request logs for patterns

### Permission Denied

1. Verify required permissions
2. Check API key permissions: `SELECT permissions FROM api_keys WHERE id = '...'`
3. Ensure user has necessary role
4. Review audit logs for access attempts

## Migration

Run the migration to create necessary tables:

```bash
psql -h your-db-host -U your-user -d your-database -f sql/api_authentication_migration.sql
```

Or use Supabase dashboard to run the SQL migration.

## Testing

### Test API Key Generation

```typescript
import { ApiKeyService } from '@/lib/services/api-key'

const service = new ApiKeyService(supabase)
const result = await service.generateApiKey(companyId, userId, {
  name: 'Test Key',
  permissions: ['products:read'],
})

console.log('Generated key:', result.plainKey)
```

### Test Authentication

```bash
# Test with API key
curl -H "X-API-Key: sk_live_..." \
  https://your-domain.com/api/v1/products

# Test with Bearer token
curl -H "Authorization: Bearer YOUR_TOKEN" \
  https://your-domain.com/api/v1/products
```

### Test Rate Limiting

```bash
# Make multiple requests quickly
for i in {1..100}; do
  curl -H "X-API-Key: sk_live_..." \
    https://your-domain.com/api/v1/products
done
```

## Support

For issues or questions:
- Check the troubleshooting section
- Review request logs in `api_request_logs` table
- Contact API support team

## Future Enhancements

Planned features:
- OAuth 2.0 support
- JWT token authentication
- API key rotation automation
- Advanced analytics dashboard
- Webhook signature verification
- GraphQL API support
