# Security Hardening - Installation Guide

## Overview

This guide walks you through setting up the security hardening features in your ERP system.

## Prerequisites

- Next.js 14+ application
- Supabase backend
- Node.js 18+ environment

## Installation Steps

### Step 1: Environment Configuration

Create or update your `.env.local` file:

```env
# Generate a random secret for CSRF protection
# Run: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
CSRF_SECRET=your-random-32-character-secret-here

# Enable HTTPS enforcement in production
ENFORCE_HTTPS=true

# Supabase credentials (if not already set)
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

To generate a secure CSRF secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Step 2: Verify File Structure

Ensure all security files are in place:

```
├── lib/
│   ├── middleware/
│   │   └── security.ts
│   ├── services/
│   │   └── security.ts
│   └── utils/
│       ├── sanitization.ts
│       ├── sql-injection-prevention.ts
│       ├── xss-protection.ts
│       └── csrf-protection.ts
├── hooks/
│   └── useCsrfProtection.ts
├── app/
│   └── api/
│       └── csrf-token/
│           └── route.ts
├── middleware.ts
└── next.config.js (updated)
```

### Step 3: Verify Next.js Configuration

Check that `next.config.js` includes security headers:

```javascript
async headers() {
  return [
    {
      source: '/:path*',
      headers: [
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
        {
          key: 'X-Frame-Options',
          value: 'SAMEORIGIN',
        },
        {
          key: 'X-Content-Type-Options',
          value: 'nosniff',
        },
        {
          key: 'X-XSS-Protection',
          value: '1; mode=block',
        },
        {
          key: 'Content-Security-Policy',
          value: '...' // Full CSP policy
        },
      ],
    },
  ]
}
```

### Step 4: Test the Installation

#### Test 1: CSRF Token Generation

```bash
curl http://localhost:3000/api/csrf-token
```

Expected response:
```json
{
  "token": "...",
  "cookieName": "csrf-token",
  "headerName": "x-csrf-token"
}
```

#### Test 2: Security Headers

```bash
curl -I http://localhost:3000
```

Verify headers include:
- `Strict-Transport-Security`
- `X-Frame-Options`
- `X-Content-Type-Options`
- `Content-Security-Policy`

#### Test 3: Input Sanitization

Create a test file `test-security.ts`:

```typescript
import { sanitizeString } from '@/lib/utils/sanitization'
import { detectXss } from '@/lib/utils/xss-protection'
import { detectSqlInjection } from '@/lib/utils/sql-injection-prevention'

// Test XSS detection
const xssAttempt = '<script>alert("XSS")</script>'
console.log('XSS detected:', detectXss(xssAttempt)) // Should be true
console.log('Sanitized:', sanitizeString(xssAttempt)) // Should not contain <script>

// Test SQL injection detection
const sqlAttempt = "'; DROP TABLE users; --"
console.log('SQL injection detected:', detectSqlInjection(sqlAttempt)) // Should be true
```

Run:
```bash
npx ts-node test-security.ts
```

### Step 5: Update Existing Code

#### Update API Routes

Add security validation to your API routes:

```typescript
import { validateApiSecurity } from '@/lib/services/security'

export async function POST(request: NextRequest) {
  // Add security validation
  const validation = await validateApiSecurity(request)
  if (!validation.valid) {
    return NextResponse.json(
      { error: 'Security validation failed', details: validation.errors },
      { status: 400 }
    )
  }

  // Your existing code...
}
```

#### Update Forms

Add CSRF protection to forms:

```typescript
import { useCsrfFetch } from '@/hooks/useCsrfProtection'

function MyForm() {
  const { csrfFetch, loading } = useCsrfFetch()

  const handleSubmit = async (data) => {
    const response = await csrfFetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  }

  if (loading) return <div>Loading...</div>

  return <form onSubmit={handleSubmit}>...</form>
}
```

#### Sanitize User Inputs

Add input sanitization:

```typescript
import { sanitizeString, sanitizeEmail } from '@/lib/utils/sanitization'

const cleanData = {
  name: sanitizeString(formData.name, { maxLength: 100 }),
  email: sanitizeEmail(formData.email),
}
```

### Step 6: Production Deployment

#### Before Deployment Checklist

- [ ] CSRF_SECRET is set in production environment
- [ ] ENFORCE_HTTPS is set to true
- [ ] Security headers are configured
- [ ] All API routes have security validation
- [ ] All forms use CSRF protection
- [ ] All user inputs are sanitized
- [ ] Database queries use parameterized queries

#### Deployment Steps

1. **Set Environment Variables**:
   ```bash
   # In your hosting platform (Vercel, etc.)
   CSRF_SECRET=your-production-secret
   ENFORCE_HTTPS=true
   ```

2. **Build and Deploy**:
   ```bash
   npm run build
   npm run start
   ```

3. **Verify Security Headers**:
   ```bash
   curl -I https://your-domain.com
   ```

4. **Test HTTPS Redirect**:
   ```bash
   curl -I http://your-domain.com
   # Should redirect to https://
   ```

### Step 7: Monitoring and Maintenance

#### Set Up Security Logging

Monitor security incidents in your logs:

```typescript
// In your logging service
if (detectXss(input) || detectSqlInjection(input)) {
  logger.security({
    type: 'threat_detected',
    threat: 'XSS/SQL Injection',
    input: input.substring(0, 100),
    userId,
    timestamp: new Date(),
  })
}
```

#### Regular Security Audits

Schedule regular security checks:

```bash
# Check for dependency vulnerabilities
npm audit

# Fix vulnerabilities
npm audit fix

# Update dependencies
npm update
```

#### Monitor Security Headers

Use online tools to verify security headers:
- [Security Headers](https://securityheaders.com/)
- [Mozilla Observatory](https://observatory.mozilla.org/)

## Troubleshooting

### Issue: CSRF Token Not Working

**Solution**: Ensure cookies are enabled and the domain is correct.

```typescript
// Check cookie settings
response.cookies.set('csrf-token', token, {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/',
})
```

### Issue: CSP Blocking Resources

**Solution**: Update CSP directives in `next.config.js`:

```javascript
{
  key: 'Content-Security-Policy',
  value: [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://trusted-cdn.com",
    // Add your trusted sources
  ].join('; '),
}
```

### Issue: HTTPS Redirect Loop

**Solution**: Check your hosting platform's SSL settings and ensure `x-forwarded-proto` header is set correctly.

### Issue: Rate Limiting Too Aggressive

**Solution**: Adjust rate limit settings:

```typescript
const rateLimit = security.checkRateLimit(
  userId,
  1000, // Increase max requests
  60000 // Keep window at 1 minute
)
```

## Performance Considerations

### Caching

Security headers are cached by browsers. No performance impact after first load.

### Rate Limiting

In-memory rate limiting is fast but resets on server restart. For production, consider using Redis:

```typescript
// Future enhancement: Redis-based rate limiting
import Redis from 'ioredis'
const redis = new Redis(process.env.REDIS_URL)
```

### Input Sanitization

Sanitization is lightweight and adds minimal overhead (<1ms per request).

## Security Best Practices

1. **Never Trust User Input**: Always sanitize and validate
2. **Use Parameterized Queries**: Never concatenate SQL
3. **Enable CSRF Protection**: For all state-changing operations
4. **Keep Dependencies Updated**: Run `npm audit` regularly
5. **Monitor Security Logs**: Set up alerts for suspicious activity
6. **Use HTTPS Everywhere**: Enforce HTTPS in production
7. **Implement Rate Limiting**: Prevent abuse and DoS attacks
8. **Regular Security Audits**: Conduct periodic security reviews

## Additional Resources

- [SECURITY_HARDENING_GUIDE.md](./SECURITY_HARDENING_GUIDE.md) - Comprehensive guide
- [SECURITY_QUICK_START.md](./SECURITY_QUICK_START.md) - Quick start guide
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Next.js Security](https://nextjs.org/docs/app/building-your-application/configuring/security)

## Support

For security issues or questions:
1. Check the documentation files
2. Review code examples in `/lib/utils/`
3. Contact the security team for vulnerabilities

## Changelog

### Version 1.0.0 (Current)
- Initial security hardening implementation
- HTTPS enforcement
- Security headers (CSP, HSTS, etc.)
- Input sanitization utilities
- SQL injection prevention
- XSS protection
- CSRF token implementation
- Security service
- React hooks
- Global middleware
- Comprehensive documentation

---

**Installation Complete!** Your ERP system is now hardened against common web vulnerabilities.
