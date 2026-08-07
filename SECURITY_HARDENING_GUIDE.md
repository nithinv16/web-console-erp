# Security Hardening Guide

This guide provides comprehensive information about the security measures implemented in the ERP system.

## Overview

The security hardening implementation includes:

1. **HTTPS Enforcement** - Automatic redirect from HTTP to HTTPS in production
2. **Security Headers** - CSP, HSTS, X-Frame-Options, and more
3. **Input Sanitization** - Comprehensive input validation and sanitization
4. **SQL Injection Prevention** - Safe query building and validation
5. **XSS Protection** - HTML sanitization and encoding
6. **CSRF Protection** - Token-based CSRF protection

## Security Headers

### Content Security Policy (CSP)

The application implements a strict Content Security Policy to prevent XSS attacks:

```
default-src 'self'
script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com
font-src 'self' https://fonts.gstatic.com data:
img-src 'self' data: https: blob:
connect-src 'self' https://*.supabase.co wss://*.supabase.co
frame-ancestors 'self'
base-uri 'self'
form-action 'self'
object-src 'none'
upgrade-insecure-requests
```

### HTTP Strict Transport Security (HSTS)

Forces browsers to use HTTPS for all connections:

```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
```

### Other Security Headers

- **X-Frame-Options**: `SAMEORIGIN` - Prevents clickjacking
- **X-Content-Type-Options**: `nosniff` - Prevents MIME sniffing
- **X-XSS-Protection**: `1; mode=block` - Enables browser XSS protection
- **Referrer-Policy**: `strict-origin-when-cross-origin` - Controls referrer information
- **Permissions-Policy**: Restricts browser features

## HTTPS Enforcement

In production, all HTTP requests are automatically redirected to HTTPS:

```typescript
import { enforceHttps } from '@/lib/middleware/security'

// In middleware
const httpsRedirect = enforceHttps(request)
if (httpsRedirect) {
  return httpsRedirect
}
```

## Input Sanitization

### Basic Sanitization

```typescript
import { sanitizeString, sanitizeObject } from '@/lib/utils/sanitization'

// Sanitize string input
const clean = sanitizeString(userInput, {
  allowHtml: false,
  maxLength: 255,
  trim: true,
})

// Sanitize object recursively
const cleanData = sanitizeObject(formData)
```

### Email Sanitization

```typescript
import { sanitizeEmail } from '@/lib/utils/sanitization'

const email = sanitizeEmail(userEmail)
if (!email) {
  throw new Error('Invalid email address')
}
```

### URL Sanitization

```typescript
import { sanitizeUrl } from '@/lib/utils/sanitization'

const url = sanitizeUrl(userUrl)
if (!url) {
  throw new Error('Invalid or dangerous URL')
}
```

### Filename Sanitization

```typescript
import { sanitizeFilename } from '@/lib/utils/sanitization'

const filename = sanitizeFilename(uploadedFile.name)
```

## SQL Injection Prevention

### Using Safe Query Builder

```typescript
import { SafeQueryBuilder } from '@/lib/utils/sql-injection-prevention'

const query = new SafeQueryBuilder('products')
  .select(['id', 'name', 'price'])
  .where({ column: 'status', operator: 'eq', value: 'active' })
  .orderBy('name', 'asc')
  .limit(50)
  .build(supabase)

const { data, error } = await query
```

### Validating Identifiers

```typescript
import { validateTableName, validateColumnName } from '@/lib/utils/sql-injection-prevention'

if (!validateTableName(tableName)) {
  throw new Error('Invalid table name')
}

if (!validateColumnName(columnName)) {
  throw new Error('Invalid column name')
}
```

### Detecting SQL Injection

```typescript
import { detectSqlInjection } from '@/lib/utils/sql-injection-prevention'

if (detectSqlInjection(userInput)) {
  // Log security incident
  console.error('SQL injection attempt detected')
  throw new Error('Invalid input')
}
```

## XSS Protection

### HTML Sanitization

```typescript
import { sanitizeHtml } from '@/lib/utils/xss-protection'

const cleanHtml = sanitizeHtml(userHtml, {
  allowedTags: ['p', 'br', 'strong', 'em'],
  allowedAttributes: ['class'],
})
```

### Display Sanitization

```typescript
import { sanitizeForDisplay } from '@/lib/utils/xss-protection'

const safeText = sanitizeForDisplay(userInput)
```

### Creating Safe HTML

```typescript
import { createSafeHtml } from '@/lib/utils/xss-protection'

const safeHtml = createSafeHtml(userInput, {
  allowLineBreaks: true,
  allowLinks: true,
  maxLength: 500,
})
```

### Detecting XSS

```typescript
import { detectXss } from '@/lib/utils/xss-protection'

if (detectXss(userInput)) {
  // Log security incident
  console.error('XSS attempt detected')
  throw new Error('Invalid input')
}
```

## CSRF Protection

### Using CSRF Hook in React

```typescript
import { useCsrfProtection } from '@/hooks/useCsrfProtection'

function MyComponent() {
  const { token, loading, error } = useCsrfProtection()

  const handleSubmit = async () => {
    const response = await fetch('/api/data', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': token!,
      },
      body: JSON.stringify(data),
    })
  }
}
```

### Using CSRF Fetch

```typescript
import { useCsrfFetch } from '@/hooks/useCsrfProtection'

function MyComponent() {
  const { csrfFetch, loading, error } = useCsrfFetch()

  const handleSubmit = async () => {
    const response = await csrfFetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  }
}
```

### Validating CSRF in API Routes

```typescript
import { validateCsrfToken } from '@/lib/utils/csrf-protection'

export async function POST(request: NextRequest) {
  const cookieToken = request.cookies.get('csrf-token')?.value
  const headerToken = request.headers.get('x-csrf-token')

  if (!validateCsrfToken(headerToken, cookieToken, secret)) {
    return NextResponse.json(
      { error: 'Invalid CSRF token' },
      { status: 403 }
    )
  }

  // Process request
}
```

## Security Service

### Using the Security Service

```typescript
import { getSecurityService } from '@/lib/services/security'

const security = getSecurityService()

// Sanitize input
const clean = security.sanitizeInput(userInput)

// Validate request
const validation = security.validateRequest({
  body: requestBody,
  query: queryParams,
})

if (!validation.valid) {
  console.error('Security threats detected:', validation.threats)
  throw new Error('Invalid request')
}

// Generate CSRF token
const csrfToken = security.generateCsrfToken()

// Verify CSRF token
const isValid = security.verifyCsrfToken(token)
```

### Password Strength Validation

```typescript
const result = security.validatePasswordStrength(password)

if (!result.valid) {
  console.log('Password feedback:', result.feedback)
  throw new Error('Password is too weak')
}
```

### Rate Limiting

```typescript
const rateLimit = security.checkRateLimit(
  userId,
  100, // max requests
  60000 // window in ms (1 minute)
)

if (!rateLimit.allowed) {
  throw new Error('Rate limit exceeded')
}
```

## API Security Validation

### Validating API Requests

```typescript
import { validateApiSecurity } from '@/lib/services/security'

export async function POST(request: NextRequest) {
  const validation = await validateApiSecurity(request)

  if (!validation.valid) {
    return NextResponse.json(
      { error: 'Security validation failed', details: validation.errors },
      { status: 400 }
    )
  }

  // Process request
}
```

## Best Practices

### 1. Always Sanitize User Input

```typescript
// ❌ Bad
const query = `SELECT * FROM users WHERE name = '${userName}'`

// ✅ Good
const { data } = await supabase
  .from('users')
  .select('*')
  .eq('name', sanitizeString(userName))
```

### 2. Use Parameterized Queries

```typescript
// ❌ Bad
const result = await db.query(`SELECT * FROM products WHERE id = ${productId}`)

// ✅ Good
const { data } = await supabase
  .from('products')
  .select('*')
  .eq('id', productId)
```

### 3. Validate and Sanitize All Inputs

```typescript
// ✅ Good
const sanitizedData = {
  name: sanitizeString(data.name, { maxLength: 100 }),
  email: sanitizeEmail(data.email),
  url: sanitizeUrl(data.url),
  description: sanitizeHtml(data.description),
}
```

### 4. Use CSRF Protection for State-Changing Operations

```typescript
// ✅ Good
const response = await csrfFetch('/api/update', {
  method: 'POST',
  body: JSON.stringify(data),
})
```

### 5. Implement Rate Limiting

```typescript
// ✅ Good
const rateLimit = security.checkRateLimit(identifier, 100, 60000)
if (!rateLimit.allowed) {
  return NextResponse.json(
    { error: 'Rate limit exceeded' },
    { status: 429 }
  )
}
```

### 6. Log Security Incidents

```typescript
// ✅ Good
if (detectXss(input) || detectSqlInjection(input)) {
  console.error('Security threat detected', {
    type: 'XSS/SQL Injection',
    input: input.substring(0, 100),
    userId,
    timestamp: new Date(),
  })
  
  // Optionally notify security team
  await notifySecurityTeam({
    threat: 'XSS/SQL Injection attempt',
    userId,
  })
}
```

### 7. Use Security Headers

All security headers are automatically applied via `next.config.js`, but you can also apply them programmatically:

```typescript
import { applySecurityHeaders } from '@/lib/middleware/security'

const response = NextResponse.json(data)
return applySecurityHeaders(response)
```

## Environment Variables

Add these to your `.env.local`:

```env
# CSRF Secret (generate a random string)
CSRF_SECRET=your-random-secret-here

# Enable HTTPS enforcement (production only)
ENFORCE_HTTPS=true
```

## Testing Security

### Test XSS Protection

```typescript
const xssAttempts = [
  '<script>alert("XSS")</script>',
  '<img src=x onerror=alert("XSS")>',
  'javascript:alert("XSS")',
]

for (const attempt of xssAttempts) {
  const sanitized = sanitizeHtml(attempt)
  expect(sanitized).not.toContain('<script>')
  expect(detectXss(attempt)).toBe(true)
}
```

### Test SQL Injection Protection

```typescript
const sqlAttempts = [
  "'; DROP TABLE users; --",
  "1' OR '1'='1",
  "UNION SELECT * FROM passwords",
]

for (const attempt of sqlAttempts) {
  expect(detectSqlInjection(attempt)).toBe(true)
}
```

### Test CSRF Protection

```typescript
const token = generateCsrfToken()
expect(verifyCsrfToken(token, token)).toBe(true)
expect(verifyCsrfToken(token, 'invalid')).toBe(false)
```

## Security Checklist

- [x] HTTPS enforcement in production
- [x] Content Security Policy (CSP) headers
- [x] HTTP Strict Transport Security (HSTS)
- [x] X-Frame-Options header
- [x] X-Content-Type-Options header
- [x] X-XSS-Protection header
- [x] Input sanitization utilities
- [x] SQL injection prevention
- [x] XSS protection utilities
- [x] CSRF token implementation
- [x] Rate limiting
- [x] Password strength validation
- [x] Security logging

## Additional Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/)
- [Content Security Policy Reference](https://content-security-policy.com/)
- [Supabase Security Best Practices](https://supabase.com/docs/guides/auth/security)

## Support

For security concerns or to report vulnerabilities, please contact the security team immediately.
