# Security Hardening - Quick Start Guide

This guide helps you quickly implement security measures in your application.

## Installation

All security utilities are already included. No additional packages needed!

## Quick Setup

### 1. Environment Variables

Add to your `.env.local`:

```env
# Generate a random secret for CSRF protection
CSRF_SECRET=your-random-32-character-secret-here
```

Generate a secret:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Basic Usage

#### Sanitize User Input

```typescript
import { sanitizeString } from '@/lib/utils/sanitization'

// In your form handler
const cleanName = sanitizeString(formData.name, {
  maxLength: 100,
  trim: true,
})
```

#### Protect Against XSS

```typescript
import { sanitizeHtml } from '@/lib/utils/xss-protection'

// Sanitize HTML content
const cleanHtml = sanitizeHtml(userContent)
```

#### Add CSRF Protection

```typescript
import { useCsrfFetch } from '@/hooks/useCsrfProtection'

function MyForm() {
  const { csrfFetch } = useCsrfFetch()

  const handleSubmit = async (data) => {
    const response = await csrfFetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  }
}
```

#### Validate API Requests

```typescript
import { validateApiSecurity } from '@/lib/services/security'

export async function POST(request: NextRequest) {
  // Validate security
  const validation = await validateApiSecurity(request)
  if (!validation.valid) {
    return NextResponse.json(
      { error: 'Security validation failed' },
      { status: 400 }
    )
  }

  // Your logic here
}
```

## Common Patterns

### Form Submission with Security

```typescript
'use client'

import { useState } from 'react'
import { useCsrfFetch } from '@/hooks/useCsrfProtection'
import { sanitizeString } from '@/lib/utils/sanitization'

export default function SecureForm() {
  const { csrfFetch, loading } = useCsrfFetch()
  const [formData, setFormData] = useState({ name: '', email: '' })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Sanitize inputs
    const cleanData = {
      name: sanitizeString(formData.name, { maxLength: 100 }),
      email: sanitizeString(formData.email, { maxLength: 255 }),
    }

    try {
      const response = await csrfFetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanData),
      })

      if (response.ok) {
        alert('Success!')
      }
    } catch (error) {
      console.error('Error:', error)
    }
  }

  if (loading) return <div>Loading...</div>

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="text"
        value={formData.name}
        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
      />
      <button type="submit">Submit</button>
    </form>
  )
}
```

### API Route with Security

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { validateApiSecurity } from '@/lib/services/security'
import { sanitizeObject } from '@/lib/utils/sanitization'

export async function POST(request: NextRequest) {
  try {
    // Validate security
    const validation = await validateApiSecurity(request)
    if (!validation.valid) {
      return NextResponse.json(
        { error: 'Security validation failed', details: validation.errors },
        { status: 400 }
      )
    }

    // Parse and sanitize body
    const body = await request.json()
    const cleanData = sanitizeObject(body)

    // Your business logic here
    // ...

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
```

### Database Query with SQL Injection Prevention

```typescript
import { SafeQueryBuilder } from '@/lib/utils/sql-injection-prevention'
import { createServerClient } from '@/lib/api/client'

export async function getProducts(filters: {
  status?: string
  category?: string
  limit?: number
}) {
  const supabase = createServerClient()

  const query = new SafeQueryBuilder('products')
    .select(['id', 'name', 'price', 'status'])

  if (filters.status) {
    query.where({ column: 'status', operator: 'eq', value: filters.status })
  }

  if (filters.category) {
    query.where({ column: 'category', operator: 'eq', value: filters.category })
  }

  if (filters.limit) {
    query.limit(filters.limit)
  }

  const { data, error } = await query.build(supabase)

  if (error) throw error
  return data
}
```

## Security Checklist

When implementing a new feature, ensure:

- [ ] All user inputs are sanitized
- [ ] CSRF protection is enabled for state-changing operations
- [ ] SQL queries use parameterized queries or SafeQueryBuilder
- [ ] HTML content is sanitized before display
- [ ] URLs are validated before use
- [ ] File uploads are validated and sanitized
- [ ] Rate limiting is implemented for sensitive endpoints
- [ ] Security headers are applied (automatic via next.config.js)
- [ ] HTTPS is enforced in production (automatic)

## Testing Security

### Test Input Sanitization

```typescript
import { sanitizeString } from '@/lib/utils/sanitization'

const malicious = '<script>alert("XSS")</script>'
const clean = sanitizeString(malicious)
console.log(clean) // Should not contain <script> tags
```

### Test XSS Detection

```typescript
import { detectXss } from '@/lib/utils/xss-protection'

const xssAttempt = '<img src=x onerror=alert("XSS")>'
console.log(detectXss(xssAttempt)) // Should return true
```

### Test SQL Injection Detection

```typescript
import { detectSqlInjection } from '@/lib/utils/sql-injection-prevention'

const sqlAttempt = "'; DROP TABLE users; --"
console.log(detectSqlInjection(sqlAttempt)) // Should return true
```

## What's Protected

### Automatic Protection

These are automatically enabled:

✅ HTTPS enforcement (production)
✅ Security headers (CSP, HSTS, X-Frame-Options, etc.)
✅ CSRF token generation
✅ Cookie security settings

### Manual Implementation Required

You need to implement these in your code:

⚠️ Input sanitization
⚠️ CSRF token validation in API routes
⚠️ SQL injection prevention in queries
⚠️ XSS protection for user-generated content
⚠️ Rate limiting for sensitive endpoints

## Common Mistakes to Avoid

### ❌ Don't Trust User Input

```typescript
// Bad
const query = `SELECT * FROM users WHERE name = '${userName}'`

// Good
const { data } = await supabase
  .from('users')
  .select('*')
  .eq('name', sanitizeString(userName))
```

### ❌ Don't Skip CSRF Protection

```typescript
// Bad
fetch('/api/delete', { method: 'DELETE' })

// Good
csrfFetch('/api/delete', { method: 'DELETE' })
```

### ❌ Don't Display Unsanitized HTML

```typescript
// Bad
<div dangerouslySetInnerHTML={{ __html: userContent }} />

// Good
<div dangerouslySetInnerHTML={{ __html: sanitizeHtml(userContent) }} />
```

## Need Help?

- See [SECURITY_HARDENING_GUIDE.md](./SECURITY_HARDENING_GUIDE.md) for detailed documentation
- Check the examples in `/lib/utils/` for more usage patterns
- Review the security service in `/lib/services/security.ts`

## Security Updates

Keep your dependencies updated:

```bash
npm audit
npm audit fix
```

## Reporting Security Issues

If you discover a security vulnerability, please report it immediately to the security team.
