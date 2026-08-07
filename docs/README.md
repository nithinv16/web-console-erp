# DukaaOn ERP API Documentation

Welcome to the DukaaOn ERP System API documentation! This directory contains comprehensive documentation for integrating with the DukaaOn ERP API.

## 📚 Documentation Files

### Getting Started

1. **[API Index](./API_INDEX.md)** - Start here! Complete navigation guide to all documentation
2. **[Quick Start Guide](./API_QUICK_START.md)** - Get up and running in minutes
3. **[Authentication Guide](./API_AUTHENTICATION_GUIDE.md)** - Learn how to authenticate with the API

### Reference Documentation

4. **[API Documentation](./API_DOCUMENTATION.md)** - Complete API reference with all endpoints
5. **[OpenAPI Specification](./openapi.yaml)** - Machine-readable API specification (OpenAPI 3.0.3)

### Advanced Topics

6. **[Code Examples](./API_CODE_EXAMPLES.md)** - Examples in JavaScript, Python, PHP, Java, and more
7. **[Rate Limits & Quotas](./API_RATE_LIMITS.md)** - Usage limits, optimization, and best practices
8. **[Swagger UI Setup](./SWAGGER_UI_SETUP.md)** - Interactive API documentation setup guide

## 🚀 Quick Links

### I want to...

- **Get started quickly** → [Quick Start Guide](./API_QUICK_START.md)
- **Understand authentication** → [Authentication Guide](./API_AUTHENTICATION_GUIDE.md)
- **See code examples** → [Code Examples](./API_CODE_EXAMPLES.md)
- **Look up an endpoint** → [API Documentation](./API_DOCUMENTATION.md)
- **Use with Swagger UI** → [OpenAPI Specification](./openapi.yaml)
- **Understand rate limits** → [Rate Limits & Quotas](./API_RATE_LIMITS.md)
- **Navigate all docs** → [API Index](./API_INDEX.md)

## 📖 Documentation Overview

### API Index
**File:** [API_INDEX.md](./API_INDEX.md)

Your central hub for all API documentation. Contains:
- Quick links to all documentation
- Documentation structure overview
- Available endpoints summary
- Testing tools guide
- Support information

### Quick Start Guide
**File:** [API_QUICK_START.md](./API_QUICK_START.md)

Get started with the API in minutes:
- Prerequisites
- Basic authentication
- First API call
- Common use cases
- Quick examples

### Authentication Guide
**File:** [API_AUTHENTICATION_GUIDE.md](./API_AUTHENTICATION_GUIDE.md)

Complete authentication documentation:
- Session-based authentication
- API key authentication (coming soon)
- Security best practices
- Multi-company context
- Troubleshooting

### API Documentation
**File:** [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)

Complete API reference:
- All endpoints documented
- Request/response examples
- Error codes
- Common patterns
- HTTP status codes

### OpenAPI Specification
**File:** [openapi.yaml](./openapi.yaml)

Machine-readable API specification:
- OpenAPI 3.0.3 format
- Use with Swagger UI
- Generate client SDKs
- API testing tools

### Code Examples
**File:** [API_CODE_EXAMPLES.md](./API_CODE_EXAMPLES.md)

Examples in multiple languages:
- JavaScript/TypeScript
- Python
- PHP
- Java
- cURL
- Complete implementations
- Best practices

### Rate Limits & Quotas
**File:** [API_RATE_LIMITS.md](./API_RATE_LIMITS.md)

Usage limits and optimization:
- Rate limit tiers
- Handling rate limits
- Optimization strategies
- Usage monitoring
- Fair use policy

## 🔧 Using the Documentation

### For Web Developers

1. Start with [Quick Start Guide](./API_QUICK_START.md)
2. Review [Authentication Guide](./API_AUTHENTICATION_GUIDE.md)
3. Check [Code Examples](./API_CODE_EXAMPLES.md) for JavaScript/TypeScript
4. Reference [API Documentation](./API_DOCUMENTATION.md) as needed

### For Backend Developers

1. Start with [Quick Start Guide](./API_QUICK_START.md)
2. Review [Authentication Guide](./API_AUTHENTICATION_GUIDE.md)
3. Check [Code Examples](./API_CODE_EXAMPLES.md) for your language
4. Reference [API Documentation](./API_DOCUMENTATION.md) as needed

### For API Tools

1. Import [openapi.yaml](./openapi.yaml) into your tool
2. Use with Swagger UI, Postman, or other OpenAPI tools
3. Generate client SDKs
4. Create automated tests

## 🛠️ Tools & Integration

### Swagger UI

View and test the API interactively:

```bash
# Install swagger-ui-express
npm install -g swagger-ui-serve

# Serve the OpenAPI spec
swagger-ui-serve docs/openapi.yaml
```

Then open http://localhost:8080 in your browser.

### Postman

Import the API into Postman:

1. Open Postman
2. Click **Import**
3. Select **File** tab
4. Choose `docs/openapi.yaml`
5. Click **Import**

### SDK Generation

Generate client SDKs from the OpenAPI specification:

**TypeScript:**
```bash
npx @openapitools/openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g typescript-fetch \
  -o ./sdk/typescript
```

**Python:**
```bash
openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g python \
  -o ./sdk/python
```

**Java:**
```bash
openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g java \
  -o ./sdk/java
```

## 📝 API Endpoints

### Products API
- `GET /api/v1/products` - List products
- `POST /api/v1/products` - Create product
- `GET /api/v1/products/:id` - Get product
- `PUT /api/v1/products/:id` - Update product
- `DELETE /api/v1/products/:id` - Delete product

### Orders API
- `GET /api/v1/orders` - List sales orders
- `POST /api/v1/orders` - Create sales order
- `GET /api/v1/orders/:id` - Get order
- `PUT /api/v1/orders/:id` - Update order
- `POST /api/v1/orders/:id/confirm` - Confirm order
- `POST /api/v1/orders/:id/cancel` - Cancel order

### Inventory API
- `GET /api/v1/inventory` - Query inventory
- `POST /api/v1/inventory/transfer` - Transfer inventory
- `POST /api/v1/inventory/adjustment` - Adjust inventory

### Customers API
- `GET /api/v1/customers` - List customers
- `POST /api/v1/customers` - Create customer
- `GET /api/v1/customers/:id` - Get customer
- `PUT /api/v1/customers/:id` - Update customer
- `DELETE /api/v1/customers/:id` - Delete customer

### Suppliers API
- `GET /api/v1/suppliers` - List suppliers
- `POST /api/v1/suppliers` - Create supplier
- `GET /api/v1/suppliers/:id` - Get supplier
- `PUT /api/v1/suppliers/:id` - Update supplier
- `DELETE /api/v1/suppliers/:id` - Delete supplier

See [API Documentation](./API_DOCUMENTATION.md) for complete details.

## 🔐 Authentication

All API endpoints require authentication using Supabase session tokens.

**Quick Example:**

```typescript
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
)

// Authenticate
await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'password'
})

// Make API request
const response = await fetch('/api/v1/products')
const data = await response.json()
```

See [Authentication Guide](./API_AUTHENTICATION_GUIDE.md) for complete details.

## 📊 Rate Limits

**Current Status:** No rate limiting enforced

**Future Limits (v1.1.0):**
- Free: 1,000 requests/hour
- Standard: 5,000 requests/hour
- Premium: 10,000 requests/hour
- Enterprise: Unlimited

See [Rate Limits & Quotas](./API_RATE_LIMITS.md) for complete details.

## 🆘 Support

### Documentation Issues

Found an error in the documentation?

- **Email:** docs@dukaon.com
- **GitHub:** https://github.com/dukaon/erp-system/issues
- **Label:** `documentation`

### API Support

Need help with the API?

- **Email:** api-support@dukaon.com
- **Support Portal:** https://support.dukaon.com
- **Phone:** +91-1800-123-4567 (Premium/Enterprise)

### Community

Join the community:

- **Discord:** https://discord.gg/dukaon
- **Forum:** https://forum.dukaon.com
- **Stack Overflow:** Tag `dukaon-api`

## 📅 Changelog

### v1.0.0 (2024-01-15)

**Initial Release**
- Products API
- Orders API
- Inventory API
- Customers API
- Suppliers API
- Session-based authentication
- Multi-company support
- Complete documentation

### Upcoming v1.1.0 (Q2 2024)

**Planned Features**
- API key authentication
- Rate limiting
- Webhooks
- Bulk operations
- Purchase orders API
- Quotations API
- Financial reports API

## 🤝 Contributing

Want to contribute to the API documentation?

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

See [CONTRIBUTING.md](../CONTRIBUTING.md) for guidelines.

## 📄 License

The DukaaOn ERP API is proprietary software. See [LICENSE](../LICENSE) for details.

---

**Last Updated:** January 15, 2024

**API Version:** 1.0.0

**Documentation Version:** 1.0.0

For the complete documentation index, see [API_INDEX.md](./API_INDEX.md)
