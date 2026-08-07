# API Authentication Guide

## Overview

The DukaaOn ERP API uses Supabase authentication for secure access to all endpoints. This guide explains how to authenticate and make authorized API requests.

## Authentication Methods

### 1. Session-Based Authentication (Web Application)

When using the web application, authentication is handled automatically through browser sessions.

**How it works:**
1. User logs in via the web interface
2. Supabase creates a session with JWT token
3. Session token is stored in HTTP-only cookies
4. All API requests automatically include the session token

**No additional configuration needed for web app usage.**

### 2. API Key Authentication (Programmatic Access)

For programmatic access, server-to-server communication, or third-party integrations, use API keys.

**Status:** Coming in v1.1.0

**How it will work:**
1. Generate API key in Settings > API Keys
2. Include API key in request header: `X-API-Key: your-api-key`
3. API validates key and retrieves associated company context

## Getting Started

### Step 1: Authenticate with Supabase

#### Using JavaScript/TypeScript

```typescript
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://your-project.supabase.co',
  'your-anon-key'
)

// Sign in with email/password
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'password'
})

if (error) {
  console.error('Authentication failed:', error.message)
} else {
  console.log('Authenticated:', data.session)
  // Session token is now available
}
```

#### Using OTP (One-Time Password)

```typescript
// Request OTP
const { error } = await supabase.auth.signInWithOtp({
  phone: '+919876543210'
})

// Verify OTP
const { data, error: verifyError } = await supabase.auth.verifyOtp({
  phone: '+919876543210',
  token: '123456',
  type: 'sms'
})
```

### Step 2: Make API Requests

Once authenticated, the session token is automatically included in requests.

#### Using Fetch API

```typescript
const response = await fetch('/api/v1/products', {
  method: 'GET',
  headers: {
    'Content-Type': 'application/json',
  },
  credentials: 'include' // Important: includes cookies
})

const data = await response.json()
```

#### Using Axios

```typescript
import axios from 'axios'

const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true, // Important: includes cookies
  headers: {
    'Content-Type': 'application/json'
  }
})

const response = await api.get('/products')
console.log(response.data)
```

### Step 3: Handle Authentication Errors

```typescript
const response = await fetch('/api/v1/products')
const data = await response.json()

if (response.status === 401) {
  console.error('Authentication required')
  // Redirect to login or refresh session
} else if (response.status === 403) {
  console.error('Insufficient permissions')
  // Show permission denied message
} else if (data.success) {
  console.log('Products:', data.data)
}
```

## Session Management

### Session Lifecycle

1. **Login**: Session created with 1-hour expiry
2. **Activity**: Session automatically refreshed on activity
3. **Idle**: Session expires after 1 hour of inactivity
4. **Logout**: Session explicitly terminated

### Checking Session Status

```typescript
const { data: { session }, error } = await supabase.auth.getSession()

if (session) {
  console.log('Session active:', session.user.email)
  console.log('Expires at:', new Date(session.expires_at * 1000))
} else {
  console.log('No active session')
}
```

### Refreshing Session

```typescript
const { data, error } = await supabase.auth.refreshSession()

if (error) {
  console.error('Failed to refresh session:', error.message)
} else {
  console.log('Session refreshed')
}
```

### Logging Out

```typescript
const { error } = await supabase.auth.signOut()

if (error) {
  console.error('Logout failed:', error.message)
} else {
  console.log('Logged out successfully')
}
```

## Security Best Practices

### 1. Secure Token Storage

**DO:**
- Use HTTP-only cookies for web applications
- Store tokens in secure, encrypted storage on mobile
- Never log tokens in console or error messages

**DON'T:**
- Store tokens in localStorage (vulnerable to XSS)
- Include tokens in URLs
- Commit tokens to version control

### 2. Token Expiration

- Sessions expire after 1 hour of inactivity
- Implement automatic session refresh
- Handle 401 errors gracefully

### 3. HTTPS Only

- Always use HTTPS in production
- Never send tokens over unencrypted connections
- Configure HSTS headers

### 4. CORS Configuration

```typescript
// Allowed origins
const allowedOrigins = [
  'https://app.dukaon.com',
  'https://staging.dukaon.com'
]

// Validate origin in API requests
if (!allowedOrigins.includes(request.headers.origin)) {
  return new Response('Forbidden', { status: 403 })
}
```

## Error Handling

### Authentication Errors

#### 401 Unauthorized

```json
{
  "error": "Unauthorized",
  "code": "AUTHENTICATION_ERROR",
  "details": {
    "message": "Session expired or invalid"
  }
}
```

**Solution:** Re-authenticate the user

#### 403 Forbidden

```json
{
  "error": "Insufficient permissions",
  "code": "AUTHORIZATION_ERROR",
  "details": {
    "required_permission": "products:write",
    "user_permissions": ["products:read"]
  }
}
```

**Solution:** Request appropriate permissions or contact administrator

## Multi-Company Context

### How It Works

1. User authenticates with Supabase
2. API retrieves user's profile including `company_id`
3. All queries automatically filtered by `company_id`
4. Users can only access data from their company

### Switching Companies

If a user belongs to multiple companies:

```typescript
// Update user's active company
const { error } = await supabase
  .from('profiles')
  .update({ active_company_id: 'new-company-uuid' })
  .eq('id', user.id)

// Subsequent API requests will use new company context
```

## Rate Limiting (Future)

### Planned Limits

| Tier | Requests/Hour | Burst |
|------|---------------|-------|
| Free | 1,000 | 100 |
| Standard | 5,000 | 500 |
| Premium | 10,000 | 1,000 |
| Enterprise | Unlimited | Unlimited |

### Rate Limit Headers

```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1642348800
```

### Handling Rate Limits

```typescript
const response = await fetch('/api/v1/products')

if (response.status === 429) {
  const resetTime = response.headers.get('X-RateLimit-Reset')
  const waitSeconds = parseInt(resetTime) - Math.floor(Date.now() / 1000)
  
  console.log(`Rate limit exceeded. Retry after ${waitSeconds} seconds`)
  
  // Implement exponential backoff
  await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000))
  // Retry request
}
```

## Testing Authentication

### Using cURL

```bash
# 1. Get session token (manual process)
# Login via web app and extract token from browser cookies

# 2. Make authenticated request
curl -X GET https://api.dukaon.com/v1/products \
  -H "Cookie: sb-access-token=your-token-here" \
  -H "Content-Type: application/json"
```

### Using Postman

1. **Setup:**
   - Create new request
   - Set URL: `{{baseUrl}}/api/v1/products`
   - Method: GET

2. **Authentication:**
   - Go to Authorization tab
   - Type: Bearer Token
   - Token: `{{accessToken}}`

3. **Environment Variables:**
   ```json
   {
     "baseUrl": "https://api.dukaon.com",
     "accessToken": "your-session-token"
   }
   ```

### Using Automated Tests

```typescript
import { createClient } from '@supabase/supabase-js'

describe('API Authentication', () => {
  let supabase
  let session

  beforeAll(async () => {
    supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY
    )

    // Authenticate test user
    const { data } = await supabase.auth.signInWithPassword({
      email: 'test@example.com',
      password: 'test-password'
    })

    session = data.session
  })

  it('should access protected endpoint', async () => {
    const response = await fetch('/api/v1/products', {
      headers: {
        'Authorization': `Bearer ${session.access_token}`
      }
    })

    expect(response.status).toBe(200)
  })

  afterAll(async () => {
    await supabase.auth.signOut()
  })
})
```

## Troubleshooting

### Issue: 401 Unauthorized

**Possible Causes:**
1. Session expired
2. Invalid token
3. User not authenticated

**Solutions:**
1. Check session status: `supabase.auth.getSession()`
2. Refresh session: `supabase.auth.refreshSession()`
3. Re-authenticate user

### Issue: 403 Forbidden

**Possible Causes:**
1. Insufficient permissions
2. Accessing another company's data
3. Account disabled

**Solutions:**
1. Check user permissions in database
2. Verify company_id matches
3. Contact administrator

### Issue: CORS Errors

**Possible Causes:**
1. Request from unauthorized origin
2. Missing credentials flag
3. Incorrect headers

**Solutions:**
1. Add origin to allowed list
2. Set `credentials: 'include'` or `withCredentials: true`
3. Check CORS configuration

## Support

For authentication issues:
- Email: auth-support@dukaon.com
- Documentation: https://docs.dukaon.com/authentication
- Supabase Docs: https://supabase.com/docs/guides/auth

## Changelog

### Version 1.0.0 (Current)
- Session-based authentication
- Supabase Auth integration
- Multi-company support
- Role-based access control

### Version 1.1.0 (Planned)
- API key authentication
- Rate limiting
- OAuth 2.0 support
- Multi-factor authentication
