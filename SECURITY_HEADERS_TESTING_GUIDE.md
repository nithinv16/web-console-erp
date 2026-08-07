# Security Headers Testing Guide

## Overview

This guide explains how to test the security header configuration after removing deprecated headers (X-XSS-Protection) and ensuring essential security headers remain in place.

## What Changed

### Removed Headers
- **X-XSS-Protection**: Deprecated header that can introduce vulnerabilities. Modern browsers have removed support.

### Maintained Headers
- **Content-Security-Policy (CSP)**: Primary XSS protection
- **Strict-Transport-Security (HSTS)**: HTTPS enforcement
- **X-Frame-Options**: Clickjacking protection
- **X-Content-Type-Options**: MIME sniffing prevention
- **Referrer-Policy**: Privacy protection
- **Permissions-Policy**: Feature access control

## Testing Methods

### Method 1: Automated Testing Scripts

#### Windows (PowerShell)
```powershell
# Start the development server first
npm run dev

# In a new terminal, run the test script
.\scripts\test-security-headers.ps1

# Test production build
npm run build
npm start
.\scripts\test-security-headers.ps1 http://localhost:3000
```

#### Linux/Mac (Bash)
```bash
# Start the development server first
npm run dev

# In a new terminal, run the test script
chmod +x scripts/test-security-headers.sh
./scripts/test-security-headers.sh

# Test production build
npm run build
npm start
./scripts/test-security-headers.sh http://localhost:3000
```

### Method 2: Manual Testing with cURL

#### Check All Headers
```bash
curl -I http://localhost:3000
```

#### Verify X-XSS-Protection is Removed
```bash
curl -I http://localhost:3000 | grep -i "x-xss-protection"
# Should return no results
```

#### Verify CSP is Present
```bash
curl -I http://localhost:3000 | grep -i "content-security-policy"
# Should show CSP header
```

#### Verify HSTS is Present
```bash
curl -I http://localhost:3000 | grep -i "strict-transport-security"
# Should show HSTS header
```

### Method 3: Browser Developer Tools

1. Open your application in a browser
2. Open Developer Tools (F12)
3. Go to the Network tab
4. Refresh the page
5. Click on the first request (usually the document)
6. View Response Headers

**Expected Results:**
- ✓ Content-Security-Policy: present
- ✓ Strict-Transport-Security: present
- ✓ X-Frame-Options: present
- ✓ X-Content-Type-Options: present
- ✓ Referrer-Policy: present
- ✓ Permissions-Policy: present
- ✗ X-XSS-Protection: absent
- ✗ X-Powered-By: absent

### Method 4: Online Security Header Scanners

#### Security Headers Checker
1. Deploy your application to a public URL
2. Visit https://securityheaders.com/
3. Enter your URL
4. Review the report

**Expected Grade:** A or A+ (with proper CSP configuration)

#### Mozilla Observatory
1. Visit https://observatory.mozilla.org/
2. Enter your URL
3. Run the scan
4. Review security recommendations

### Method 5: PowerShell Direct Test

```powershell
# Test specific header
$response = Invoke-WebRequest -Uri "http://localhost:3000" -Method Head
$response.Headers

# Check if X-XSS-Protection is absent
if ($response.Headers.ContainsKey("X-XSS-Protection")) {
    Write-Host "FAIL: X-XSS-Protection header found (should be removed)" -ForegroundColor Red
} else {
    Write-Host "PASS: X-XSS-Protection header not found (expected)" -ForegroundColor Green
}

# Check if CSP is present
if ($response.Headers.ContainsKey("Content-Security-Policy")) {
    Write-Host "PASS: Content-Security-Policy header found (expected)" -ForegroundColor Green
} else {
    Write-Host "FAIL: Content-Security-Policy header not found (should be present)" -ForegroundColor Red
}
```

## Testing Checklist

### Development Environment
- [ ] Start development server (`npm run dev`)
- [ ] Run automated test script
- [ ] Verify X-XSS-Protection is absent
- [ ] Verify CSP is present
- [ ] Verify HSTS is present
- [ ] Verify X-Frame-Options is present
- [ ] Check browser console for CSP violations

### Production Build
- [ ] Build application (`npm run build`)
- [ ] Start production server (`npm start`)
- [ ] Run automated test script
- [ ] Test with production URL
- [ ] Verify all security headers
- [ ] Check for header duplication

### Browser Compatibility
- [ ] Test in Chrome/Edge
- [ ] Test in Firefox
- [ ] Test in Safari
- [ ] Verify consistent behavior

## Expected Test Results

### Successful Test Output
```
================================
Security Headers Testing Script
================================

Testing URL: http://localhost:3000

Testing Essential Security Headers (Should be present):
--------------------------------------------------------
✓ Content-Security-Policy: Present (Expected)
✓ Strict-Transport-Security: Present (Expected)
✓ X-Frame-Options: Present (Expected)
✓ X-Content-Type-Options: Present (Expected)
✓ Referrer-Policy: Present (Expected)
✓ Permissions-Policy: Present (Expected)

Testing Deprecated Headers (Should be absent):
-----------------------------------------------
✓ X-XSS-Protection: Absent (Expected)
✓ X-Powered-By: Absent (Expected)

Testing Header Values:
----------------------
✓ X-Content-Type-Options: Contains expected value
✓ X-Frame-Options: Contains expected value
✓ Strict-Transport-Security: Contains expected value

================================
Testing Complete
================================
```

## Troubleshooting

### Issue: X-XSS-Protection Still Present

**Possible Causes:**
1. Browser cache not cleared
2. CDN or proxy caching old headers
3. Changes not deployed

**Solutions:**
```bash
# Clear Next.js cache
rm -rf .next

# Rebuild
npm run build

# Hard refresh in browser (Ctrl+Shift+R or Cmd+Shift+R)
```

### Issue: CSP Header Missing

**Possible Causes:**
1. Middleware not applied
2. Configuration error
3. Route not matched by middleware

**Solutions:**
1. Check `middleware.ts` configuration
2. Verify route matcher in `config.matcher`
3. Check for TypeScript errors: `npm run build`

### Issue: Duplicate CSP Headers

**Possible Causes:**
1. Headers set in both `next.config.js` and middleware
2. Multiple middleware functions

**Solutions:**
- Next.js uses the last header value set
- Middleware headers take precedence
- This is expected behavior and not an issue

### Issue: Headers Not Applied in Development

**Note:** Some security headers may behave differently in development mode:
- HSTS may not enforce HTTPS redirect
- CSP may show more warnings
- This is expected and normal

## Performance Impact

### Header Size
- Removed X-XSS-Protection: ~25 bytes saved per response
- Maintained CSP: ~500-1000 bytes (necessary for security)
- Net impact: Minimal, security benefits outweigh size

### Processing Overhead
- No measurable performance impact
- Headers are set once per response
- Middleware execution is fast (<1ms)

## Security Validation

### CSP Violation Monitoring

Add CSP reporting to monitor violations:

```javascript
// In next.config.js CSP configuration
"report-uri /api/csp-report"
```

Create report endpoint:
```typescript
// app/api/csp-report/route.ts
export async function POST(request: Request) {
  const report = await request.json()
  console.log('CSP Violation:', report)
  // Log to monitoring service
  return new Response('OK', { status: 200 })
}
```

### Security Audit Tools

Run regular security audits:
```bash
# Using npm audit
npm audit

# Using Snyk
npx snyk test

# Using OWASP ZAP
# Follow ZAP documentation for automated scanning
```

## Documentation References

- [Security Headers Rationale](./docs/SECURITY_HEADERS_RATIONALE.md)
- [MDN: X-XSS-Protection](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-XSS-Protection)
- [OWASP Secure Headers](https://owasp.org/www-project-secure-headers/)
- [Next.js Security Headers](https://nextjs.org/docs/advanced-features/security-headers)

## Continuous Monitoring

### Automated Testing in CI/CD

Add to your CI/CD pipeline:

```yaml
# .github/workflows/security-headers.yml
name: Security Headers Test

on: [push, pull_request]

jobs:
  test-headers:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Setup Node.js
        uses: actions/setup-node@v2
        with:
          node-version: '18'
      - name: Install dependencies
        run: npm ci
      - name: Build
        run: npm run build
      - name: Start server
        run: npm start &
      - name: Wait for server
        run: sleep 10
      - name: Test headers
        run: ./scripts/test-security-headers.sh
```

### Monitoring in Production

Set up monitoring alerts for:
- Missing security headers
- CSP violations
- Unexpected header changes
- Security header scanner results

## Support

For questions or issues:
1. Review [Security Headers Rationale](./docs/SECURITY_HEADERS_RATIONALE.md)
2. Check Next.js documentation
3. Consult OWASP guidelines
4. Contact security team
