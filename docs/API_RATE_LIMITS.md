# API Rate Limits and Quotas

## Overview

This document describes the rate limiting and quota policies for the DukaaOn ERP API. Rate limiting helps ensure fair usage and system stability for all users.

**Current Status:** Rate limiting is not yet enforced but will be implemented in v1.1.0.

## Rate Limit Tiers

### Free Tier

**Limits:**
- 1,000 requests per hour
- 100 requests per minute (burst)
- 10,000 requests per day
- 5 concurrent requests

**Included:**
- Basic API access
- Standard support
- Community forum access

**Best For:**
- Development and testing
- Small businesses
- Personal projects

### Standard Tier

**Limits:**
- 5,000 requests per hour
- 500 requests per minute (burst)
- 50,000 requests per day
- 20 concurrent requests

**Included:**
- Full API access
- Email support
- 99.5% uptime SLA
- Webhook support

**Best For:**
- Growing businesses
- Production applications
- Integration projects

### Premium Tier

**Limits:**
- 10,000 requests per hour
- 1,000 requests per minute (burst)
- 100,000 requests per day
- 50 concurrent requests

**Included:**
- Priority API access
- Priority support
- 99.9% uptime SLA
- Advanced webhooks
- Custom integrations

**Best For:**
- Large enterprises
- High-volume applications
- Mission-critical systems

### Enterprise Tier

**Limits:**
- Unlimited requests
- Custom burst limits
- Unlimited daily requests
- Unlimited concurrent requests

**Included:**
- Dedicated infrastructure
- 24/7 phone support
- 99.99% uptime SLA
- Custom SLA options
- Dedicated account manager
- Custom features

**Best For:**
- Enterprise organizations
- Multi-tenant applications
- White-label solutions

## Rate Limit Headers

All API responses will include rate limit information in headers:

```http
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1642348800
X-RateLimit-Tier: standard
```

### Header Descriptions

| Header | Description |
|--------|-------------|
| `X-RateLimit-Limit` | Maximum requests allowed in current window |
| `X-RateLimit-Remaining` | Requests remaining in current window |
| `X-RateLimit-Reset` | Unix timestamp when limit resets |
| `X-RateLimit-Tier` | Your current rate limit tier |

## Rate Limit Response

When rate limit is exceeded, the API returns:

**Status Code:** `429 Too Many Requests`

**Response Body:**
```json
{
  "error": "Rate limit exceeded",
  "code": "RATE_LIMIT_EXCEEDED",
  "details": {
    "limit": 1000,
    "remaining": 0,
    "reset": 1642348800,
    "reset_in_seconds": 3600,
    "tier": "free"
  }
}
```

**Headers:**
```http
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1642348800
Retry-After: 3600
```

## Handling Rate Limits

### Best Practices

#### 1. Check Rate Limit Headers

```typescript
async function makeApiRequest(url: string) {
  const response = await fetch(url)
  
  // Check rate limit headers
  const limit = response.headers.get('X-RateLimit-Limit')
  const remaining = response.headers.get('X-RateLimit-Remaining')
  const reset = response.headers.get('X-RateLimit-Reset')
  
  console.log(`Rate limit: ${remaining}/${limit}`)
  
  if (parseInt(remaining) < 10) {
    console.warn('Approaching rate limit!')
  }
  
  return response.json()
}
```

#### 2. Implement Exponential Backoff

```typescript
async function fetchWithRetry(url: string, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    const response = await fetch(url)
    
    if (response.status === 429) {
      const resetTime = response.headers.get('X-RateLimit-Reset')
      const waitSeconds = parseInt(resetTime) - Math.floor(Date.now() / 1000)
      
      // Exponential backoff: 2^i seconds
      const backoffSeconds = Math.min(Math.pow(2, i), waitSeconds)
      
      console.log(`Rate limited. Waiting ${backoffSeconds}s...`)
      await new Promise(resolve => setTimeout(resolve, backoffSeconds * 1000))
      
      continue
    }
    
    return response.json()
  }
  
  throw new Error('Max retries exceeded')
}
```

#### 3. Use Request Queuing

```typescript
class ApiQueue {
  private queue: Array<() => Promise<any>> = []
  private processing = false
  private requestsPerSecond = 10

  async add<T>(request: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const result = await request()
          resolve(result)
        } catch (error) {
          reject(error)
        }
      })
      
      this.process()
    })
  }

  private async process() {
    if (this.processing || this.queue.length === 0) return
    
    this.processing = true
    
    while (this.queue.length > 0) {
      const request = this.queue.shift()
      await request()
      
      // Rate limit: wait between requests
      await new Promise(resolve => 
        setTimeout(resolve, 1000 / this.requestsPerSecond)
      )
    }
    
    this.processing = false
  }
}

// Usage
const apiQueue = new ApiQueue()

const products = await apiQueue.add(() => 
  fetch('/api/v1/products').then(r => r.json())
)
```

#### 4. Cache Responses

```typescript
class ApiCache {
  private cache = new Map<string, { data: any; expires: number }>()

  async fetch(url: string, ttl = 300000) { // 5 minutes default
    const cached = this.cache.get(url)
    
    if (cached && cached.expires > Date.now()) {
      console.log('Cache hit:', url)
      return cached.data
    }
    
    const response = await fetch(url)
    const data = await response.json()
    
    this.cache.set(url, {
      data,
      expires: Date.now() + ttl
    })
    
    return data
  }
}

// Usage
const cache = new ApiCache()
const products = await cache.fetch('/api/v1/products', 300000)
```

## Quota Management

### Storage Quotas

| Tier | File Storage | Database Records | API Logs Retention |
|------|--------------|------------------|-------------------|
| Free | 1 GB | 10,000 | 7 days |
| Standard | 10 GB | 100,000 | 30 days |
| Premium | 100 GB | 1,000,000 | 90 days |
| Enterprise | Unlimited | Unlimited | Custom |

### Webhook Quotas

| Tier | Webhooks | Events/Hour | Retry Attempts |
|------|----------|-------------|----------------|
| Free | 5 | 100 | 3 |
| Standard | 20 | 1,000 | 5 |
| Premium | 50 | 10,000 | 10 |
| Enterprise | Unlimited | Unlimited | Custom |

### Export Quotas

| Tier | Exports/Day | Max Records/Export | Formats |
|------|-------------|-------------------|---------|
| Free | 10 | 1,000 | CSV |
| Standard | 50 | 10,000 | CSV, Excel |
| Premium | 200 | 100,000 | CSV, Excel, PDF |
| Enterprise | Unlimited | Unlimited | All formats |

## Monitoring Usage

### Dashboard

View your API usage in the dashboard:

1. Navigate to Settings > API Usage
2. View current usage metrics
3. See historical usage trends
4. Set up usage alerts

### Usage Metrics

```typescript
// Get current usage
const response = await fetch('/api/v1/usage')
const usage = await response.json()

console.log(usage)
// {
//   "tier": "standard",
//   "period": {
//     "start": "2024-01-15T00:00:00Z",
//     "end": "2024-01-15T23:59:59Z"
//   },
//   "requests": {
//     "total": 2500,
//     "limit": 5000,
//     "remaining": 2500,
//     "percentage": 50
//   },
//   "storage": {
//     "used": 5368709120,
//     "limit": 10737418240,
//     "percentage": 50
//   },
//   "webhooks": {
//     "total": 150,
//     "limit": 1000,
//     "percentage": 15
//   }
// }
```

### Usage Alerts

Set up alerts to notify you when approaching limits:

```typescript
// Configure usage alerts
await fetch('/api/v1/usage/alerts', {
  method: 'POST',
  body: JSON.stringify({
    type: 'rate_limit',
    threshold: 80, // Alert at 80% usage
    channels: ['email', 'webhook'],
    webhook_url: 'https://your-app.com/webhooks/usage-alert'
  })
})
```

## Optimization Tips

### 1. Use Bulk Operations

Instead of multiple single requests:
```typescript
// ❌ Bad: Multiple requests
for (const product of products) {
  await fetch('/api/v1/products', {
    method: 'POST',
    body: JSON.stringify(product)
  })
}

// ✅ Good: Single bulk request
await fetch('/api/v1/products/bulk', {
  method: 'POST',
  body: JSON.stringify({ products })
})
```

### 2. Use Pagination Efficiently

```typescript
// ❌ Bad: Fetching all at once
const response = await fetch('/api/v1/products?limit=10000')

// ✅ Good: Paginate with reasonable limits
const response = await fetch('/api/v1/products?limit=100&offset=0')
```

### 3. Use Filtering

```typescript
// ❌ Bad: Fetch all and filter client-side
const all = await fetch('/api/v1/products')
const active = all.data.filter(p => p.status === 'active')

// ✅ Good: Filter server-side
const active = await fetch('/api/v1/products?status=active')
```

### 4. Use Webhooks Instead of Polling

```typescript
// ❌ Bad: Poll for changes
setInterval(async () => {
  const orders = await fetch('/api/v1/orders?status=new')
  // Process new orders
}, 60000) // Every minute

// ✅ Good: Use webhooks
// Configure webhook at /api/webhooks/order-created
// Receive notifications when orders are created
```

### 5. Implement Caching

```typescript
// Cache frequently accessed data
const cache = new Map()

async function getProduct(id: string) {
  if (cache.has(id)) {
    return cache.get(id)
  }
  
  const product = await fetch(`/api/v1/products/${id}`)
  cache.set(id, product)
  
  return product
}
```

## Upgrading Your Tier

### How to Upgrade

1. Navigate to Settings > Billing
2. Select desired tier
3. Enter payment information
4. Confirm upgrade

### Immediate Effect

- Rate limits updated immediately
- No service interruption
- Prorated billing

### Downgrading

- Changes take effect at end of billing period
- Data within new limits retained
- Excess data archived

## Fair Use Policy

### Acceptable Use

- Normal business operations
- Reasonable automation
- Development and testing
- Integration projects

### Prohibited Use

- Excessive polling
- Denial of service attempts
- Scraping or data mining
- Reselling API access
- Circumventing rate limits

### Enforcement

Violations may result in:
1. Warning notification
2. Temporary rate limit reduction
3. Account suspension
4. Account termination

## Support

### Rate Limit Issues

If you're experiencing rate limit issues:

1. **Check your usage:** Review dashboard metrics
2. **Optimize requests:** Follow optimization tips
3. **Upgrade tier:** Consider higher tier
4. **Contact support:** Request temporary increase

### Contact

- Email: api-support@dukaon.com
- Phone: +91-1800-123-4567 (Premium/Enterprise)
- Support Portal: https://support.dukaon.com

## Changelog

### Version 1.1.0 (Planned)
- Rate limiting implementation
- Usage dashboard
- Usage alerts
- Bulk operations

### Version 1.0.0 (Current)
- No rate limiting
- Unlimited requests
- Fair use policy

## FAQ

**Q: What happens if I exceed my rate limit?**
A: You'll receive a 429 error. Wait for the reset time or upgrade your tier.

**Q: Can I request a temporary rate limit increase?**
A: Yes, contact support with your use case. Temporary increases available for Premium/Enterprise tiers.

**Q: Do rate limits apply to webhooks?**
A: No, incoming webhooks don't count toward rate limits. Outgoing webhook deliveries have separate quotas.

**Q: How are rate limits calculated?**
A: Limits are per hour with burst allowances. Limits reset at the top of each hour.

**Q: Can I monitor my team's API usage?**
A: Yes, Premium and Enterprise tiers include team usage analytics.

**Q: What counts as an API request?**
A: Each HTTP request to `/api/v1/*` endpoints counts as one request, regardless of response size.
