# API Authentication & Security - Quick Start Guide

This guide will help you quickly set up and use the API authentication and security features.

## Prerequisites

- ERP system installed and running
- Database migration completed
- User account with appropriate permissions

## Step 1: Run Database Migration

Execute the API authentication migration:

```bash
# Using psql
psql -h your-db-host -U your-user -d your-database -f sql/api_authentication_migration.sql

# Or using Supabase dashboard
# Copy and paste the contents of sql/api_authentication_migration.sql
# into the SQL editor and execute
```

## Step 2: Create Your First API Key

### Option A: Using the API Endpoint

```bash
curl -X POST https://your-domain.com/api/v1/auth/api-keys \
  -H "Content-Type: application/json" \
  -H "Cookie: your-session-cookie" \
  -d '{
    "name": "My First API Key",
    "permissions": ["products:read", "products:write"],
    "rate_limit": 1000
  }'
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "My First API Key",
    "key": "sk_live_abcdef123456...",
    "key_prefix": "sk_live_",
    "permissions": ["products:read", "products:write"],
    "rate_limit": 1000
  },
  "message": "API key created successfully. Save the key securely - it will not be shown again."
}
```

**Important:** Save the `key` value securely. It will never be shown again!

### Option B: Using the Service Directly

```typescript
import { createServerClient } from '@/lib/api/client'
import { ApiKeyService } from '@/lib/services/api-key'

const supabase = createServerClient()
const apiKeyService = new ApiKeyService(supabase)

const result = await apiKeyService.generateApiKey(
  'your-company-id',
  'your-user-id',
  {
    name: 'My First API Key',
    permissions: ['products:read', 'products:write'],
    rate_limit: 1000,
  }
)

console.log('API Key:', result.plainKey)
// Save this key securely!
```

## Step 3: Test Your API Key

```bash
# Test reading products
curl -H "X-API-Key: sk_live_abcdef123456..." \
  https://your-domain.com/api/v1/products

# Test creating a product
curl -X POST https://your-domain.com/api/v1/products \
  -H "X-API-Key: sk_live_abcdef123456..." \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "TEST-001",
    "name": "Test Product",
    "unit_of_measure": "pcs",
    "cost_price": 100,
    "selling_price": 150,
    "tax_rate": 18
  }'
```

## Step 4: Monitor Usage

### Check Rate Limit Headers

Every API response includes rate limit information:

```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 995
X-RateLimit-Reset: 2024-01-15T12:00:00Z
```

### View Request Logs

```sql
-- Recent requests
SELECT
  endpoint,
  method,
  status_code,
  response_time_ms,
  created_at
FROM api_request_logs
WHERE identifier = 'your-api-key-id'
ORDER BY created_at DESC
LIMIT 20;

-- Usage statistics
SELECT get_rate_limit_stats('your-api-key-id', 60);
```

### List Your API Keys

```bash
curl https://your-domain.com/api/v1/auth/api-keys \
  -H "Cookie: your-session-cookie"
```

## Common Use Cases

### 1. Read-Only Integration

Create an API key with read-only permissions:

```json
{
  "name": "Analytics Integration",
  "permissions": [
    "products:read",
    "orders:read",
    "customers:read",
    "inventory:read"
  ],
  "rate_limit": 2000
}
```

### 2. Order Management Integration

Create an API key for order processing:

```json
{
  "name": "Order Processing",
  "permissions": [
    "orders:read",
    "orders:write",
    "customers:read",
    "inventory:read"
  ],
  "rate_limit": 1000
}
```

### 3. Restricted IP Access

Create an API key with IP whitelist:

```json
{
  "name": "Office Integration",
  "permissions": ["*"],
  "rate_limit": 5000,
  "ip_whitelist": ["203.0.113.0", "203.0.113.1"]
}
```

### 4. Temporary Access

Create an API key with expiration:

```json
{
  "name": "Temporary Integration",
  "permissions": ["products:read"],
  "rate_limit": 500,
  "expires_at": "2024-12-31T23:59:59Z"
}
```

## Authentication Methods

### Method 1: API Key (Recommended for External Integrations)

```bash
curl -H "X-API-Key: sk_live_..." \
  https://your-domain.com/api/v1/products
```

### Method 2: Bearer Token (For User Sessions)

```bash
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  https://your-domain.com/api/v1/products
```

### Method 3: Session Cookie (For Web App)

```bash
curl -H "Cookie: sb-access-token=..." \
  https://your-domain.com/api/v1/products
```

## Managing API Keys

### Update API Key

```bash
curl -X PUT https://your-domain.com/api/v1/auth/api-keys/{id} \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Updated Name",
    "rate_limit": 2000,
    "permissions": ["products:read", "products:write", "orders:read"]
  }'
```

### Revoke API Key

```bash
curl -X DELETE https://your-domain.com/api/v1/auth/api-keys/{id}
```

## Rate Limiting

### Understanding Rate Limits

- Rate limits are per API key or per user
- Default window is 1 hour
- Limits reset at the end of each window
- Headers show remaining requests

### Handling Rate Limit Errors

When you exceed the rate limit:

```json
{
  "error": "Rate limit exceeded",
  "code": "RATE_LIMIT_EXCEEDED",
  "details": {
    "retryAfter": 3600,
    "resetAt": "2024-01-15T12:00:00Z"
  }
}
```

Implement exponential backoff in your client:

```javascript
async function makeRequest(url, options, retries = 3) {
  try {
    const response = await fetch(url, options)
    
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After')
      if (retries > 0) {
        await sleep(retryAfter * 1000)
        return makeRequest(url, options, retries - 1)
      }
    }
    
    return response
  } catch (error) {
    throw error
  }
}
```

## Security Best Practices

### 1. Secure Storage

```javascript
// ❌ DON'T: Store in code or version control
const API_KEY = 'sk_live_abcdef123456...'

// ✅ DO: Use environment variables
const API_KEY = process.env.API_KEY
```

### 2. Use HTTPS

```bash
# ❌ DON'T: Use HTTP
curl http://your-domain.com/api/v1/products

# ✅ DO: Use HTTPS
curl https://your-domain.com/api/v1/products
```

### 3. Rotate Keys Regularly

```bash
# Create new key
curl -X POST .../api-keys -d '{"name": "New Key", ...}'

# Update your application to use new key

# Revoke old key
curl -X DELETE .../api-keys/{old-key-id}
```

### 4. Monitor Usage

```sql
-- Check for suspicious activity
SELECT
  endpoint,
  COUNT(*) as request_count,
  COUNT(*) FILTER (WHERE status_code >= 400) as errors
FROM api_request_logs
WHERE identifier = 'your-api-key-id'
  AND created_at >= NOW() - INTERVAL '1 hour'
GROUP BY endpoint
ORDER BY request_count DESC;
```

## Troubleshooting

### Problem: "Authentication required" error

**Solution:** Ensure you're including the authentication header:

```bash
# Check your request includes one of:
-H "X-API-Key: sk_live_..."
-H "Authorization: Bearer YOUR_TOKEN"
-H "Cookie: sb-access-token=..."
```

### Problem: "Insufficient permissions" error

**Solution:** Check your API key permissions:

```bash
curl https://your-domain.com/api/v1/auth/api-keys
# Look for the "permissions" array
```

Update permissions if needed:

```bash
curl -X PUT https://your-domain.com/api/v1/auth/api-keys/{id} \
  -d '{"permissions": ["products:read", "products:write"]}'
```

### Problem: "Rate limit exceeded" error

**Solution:** Wait for the rate limit to reset or request a higher limit:

```bash
curl -X PUT https://your-domain.com/api/v1/auth/api-keys/{id} \
  -d '{"rate_limit": 2000}'
```

### Problem: "IP address not whitelisted" error

**Solution:** Add your IP to the whitelist:

```bash
curl -X PUT https://your-domain.com/api/v1/auth/api-keys/{id} \
  -d '{"ip_whitelist": ["203.0.113.0", "YOUR_IP"]}'
```

## Next Steps

1. **Explore the API Documentation**: See `docs/API_DOCUMENTATION.md` for all available endpoints
2. **Read the Full Security Guide**: See `lib/services/API_SECURITY_README.md` for detailed information
3. **Set Up Monitoring**: Configure alerts for rate limit hits and errors
4. **Implement Client Libraries**: Create wrapper libraries for your programming language
5. **Test in Staging**: Always test integrations in a staging environment first

## Support

For help:
- Check the full documentation in `lib/services/API_SECURITY_README.md`
- Review request logs for debugging
- Contact your system administrator

## Example Integration

Here's a complete example of integrating with the API:

```javascript
// config.js
const API_BASE_URL = process.env.API_BASE_URL
const API_KEY = process.env.API_KEY

// api-client.js
class ERPApiClient {
  constructor(apiKey) {
    this.apiKey = apiKey
    this.baseUrl = API_BASE_URL
  }

  async request(endpoint, options = {}) {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers: {
        'X-API-Key': this.apiKey,
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error || 'API request failed')
    }

    return response.json()
  }

  async getProducts(filters = {}) {
    const params = new URLSearchParams(filters)
    return this.request(`/api/v1/products?${params}`)
  }

  async createProduct(product) {
    return this.request('/api/v1/products', {
      method: 'POST',
      body: JSON.stringify(product),
    })
  }

  async getOrders(filters = {}) {
    const params = new URLSearchParams(filters)
    return this.request(`/api/v1/orders?${params}`)
  }
}

// usage.js
const client = new ERPApiClient(API_KEY)

// Get products
const products = await client.getProducts({ status: 'active' })
console.log('Products:', products.data)

// Create product
const newProduct = await client.createProduct({
  sku: 'PROD-001',
  name: 'New Product',
  unit_of_measure: 'pcs',
  cost_price: 100,
  selling_price: 150,
  tax_rate: 18,
})
console.log('Created:', newProduct.data)
```

## Conclusion

You now have API authentication and security set up! Remember to:
- Keep your API keys secure
- Monitor usage regularly
- Follow security best practices
- Test thoroughly before production use

Happy integrating! 🚀
