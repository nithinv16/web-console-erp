# DukaaOn ERP API Documentation Index

Welcome to the DukaaOn ERP API documentation. This index provides quick access to all API documentation resources.

## Quick Links

- **[API Documentation](./API_DOCUMENTATION.md)** - Complete API reference with all endpoints
- **[Quick Start Guide](./API_QUICK_START.md)** - Get started in minutes
- **[Authentication Guide](./API_AUTHENTICATION_GUIDE.md)** - Authentication methods and security
- **[Rate Limits & Quotas](./API_RATE_LIMITS.md)** - Usage limits and optimization
- **[Code Examples](./API_CODE_EXAMPLES.md)** - Examples in multiple languages
- **[OpenAPI Specification](./openapi.yaml)** - Machine-readable API spec
- **[Swagger UI Setup](./SWAGGER_UI_SETUP.md)** - Interactive API documentation setup

## Documentation Structure

### 1. Getting Started

Start here if you're new to the API:

1. **[Quick Start Guide](./API_QUICK_START.md)**
   - Prerequisites
   - Authentication basics
   - First API call
   - Common use cases

2. **[Authentication Guide](./API_AUTHENTICATION_GUIDE.md)**
   - Session-based authentication
   - API key authentication (coming soon)
   - Security best practices
   - Troubleshooting

### 2. API Reference

Complete endpoint documentation:

**[API Documentation](./API_DOCUMENTATION.md)**

#### Available Endpoints

**Products API**
- `GET /api/v1/products` - List products
- `POST /api/v1/products` - Create product
- `GET /api/v1/products/:id` - Get product
- `PUT /api/v1/products/:id` - Update product
- `DELETE /api/v1/products/:id` - Delete product

**Orders API**
- `GET /api/v1/orders` - List sales orders
- `POST /api/v1/orders` - Create sales order
- `GET /api/v1/orders/:id` - Get order
- `PUT /api/v1/orders/:id` - Update order
- `POST /api/v1/orders/:id/confirm` - Confirm order
- `POST /api/v1/orders/:id/cancel` - Cancel order

**Inventory API**
- `GET /api/v1/inventory` - Query inventory
- `POST /api/v1/inventory/transfer` - Transfer inventory
- `POST /api/v1/inventory/adjustment` - Adjust inventory

**Customers API**
- `GET /api/v1/customers` - List customers
- `POST /api/v1/customers` - Create customer
- `GET /api/v1/customers/:id` - Get customer
- `PUT /api/v1/customers/:id` - Update customer
- `DELETE /api/v1/customers/:id` - Delete customer

**Suppliers API**
- `GET /api/v1/suppliers` - List suppliers
- `POST /api/v1/suppliers` - Create supplier
- `GET /api/v1/suppliers/:id` - Get supplier
- `PUT /api/v1/suppliers/:id` - Update supplier
- `DELETE /api/v1/suppliers/:id` - Delete supplier

### 3. Code Examples

Language-specific integration examples:

**[Code Examples](./API_CODE_EXAMPLES.md)**

Available languages:
- JavaScript/TypeScript
- Python
- PHP
- Java
- C#/.NET
- Ruby
- Go
- cURL

### 4. Advanced Topics

**[Rate Limits & Quotas](./API_RATE_LIMITS.md)**
- Rate limit tiers
- Handling rate limits
- Optimization strategies
- Usage monitoring

**[OpenAPI Specification](./openapi.yaml)**
- Machine-readable API spec
- Use with Swagger UI
- Generate client SDKs
- API testing tools

## API Versions

### Current Version: v1.0.0

**Base URL:** `https://api.dukaon.com/v1`

**Status:** Stable

**Features:**
- Products CRUD
- Sales Orders CRUD
- Inventory management
- Customers CRUD
- Suppliers CRUD
- Session-based authentication
- Multi-company support

### Upcoming: v1.1.0 (Q2 2024)

**Planned Features:**
- API key authentication
- Rate limiting
- Webhooks
- Bulk operations
- Advanced filtering
- Real-time updates

## Authentication

All API endpoints require authentication. See the [Authentication Guide](./API_AUTHENTICATION_GUIDE.md) for details.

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

## Rate Limiting

**Current Status:** No rate limiting enforced

**Future Limits (v1.1.0):**
- Free: 1,000 requests/hour
- Standard: 5,000 requests/hour
- Premium: 10,000 requests/hour
- Enterprise: Unlimited

See [Rate Limits & Quotas](./API_RATE_LIMITS.md) for details.

## Error Handling

All errors follow a consistent format:

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": {}
}
```

**Error Codes:**
- `AUTHENTICATION_ERROR` - Authentication failed
- `AUTHORIZATION_ERROR` - Insufficient permissions
- `VALIDATION_ERROR` - Request validation failed
- `NOT_FOUND` - Resource not found
- `CONFLICT` - Resource conflict
- `DATABASE_ERROR` - Database operation failed
- `INTERNAL_ERROR` - Internal server error

## Response Format

### Success Response

```json
{
  "success": true,
  "data": { /* resource data */ }
}
```

### List Response

```json
{
  "success": true,
  "data": [ /* array of resources */ ],
  "pagination": {
    "total": 100,
    "limit": 50,
    "offset": 0
  }
}
```

## Common Patterns

### Pagination

```bash
GET /api/v1/products?limit=50&offset=0
```

### Filtering

```bash
GET /api/v1/products?status=active&category_id=uuid
```

### Sorting

```bash
GET /api/v1/products?order_by=name&order=asc
```

### Including Related Data

```bash
GET /api/v1/products/uuid?include_inventory=true
```

## Testing Tools

### Swagger UI

View and test the API interactively:

```bash
# Install swagger-ui-express
npm install swagger-ui-express

# Serve OpenAPI spec
npx swagger-ui-serve docs/openapi.yaml
```

### Postman

Import the OpenAPI specification into Postman:

1. Open Postman
2. Click Import
3. Select `docs/openapi.yaml`
4. Start testing

### cURL

Quick command-line testing:

```bash
curl https://api.dukaon.com/v1/products \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## SDK Generation

Generate client SDKs from the OpenAPI specification:

### TypeScript

```bash
npx @openapitools/openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g typescript-fetch \
  -o ./sdk/typescript
```

### Python

```bash
openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g python \
  -o ./sdk/python
```

### Java

```bash
openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g java \
  -o ./sdk/java
```

## Support

### Documentation Issues

Found an error in the documentation?

- Email: docs@dukaon.com
- GitHub: https://github.com/dukaon/erp-system/issues
- Label: `documentation`

### API Support

Need help with the API?

- Email: api-support@dukaon.com
- Support Portal: https://support.dukaon.com
- Phone: +91-1800-123-4567 (Premium/Enterprise)

### Community

Join the community:

- Discord: https://discord.gg/dukaon
- Forum: https://forum.dukaon.com
- Stack Overflow: Tag `dukaon-api`

## Changelog

### v1.0.0 (2024-01-15)

**Initial Release**
- Products API
- Orders API
- Inventory API
- Customers API
- Suppliers API
- Session-based authentication
- Multi-company support

### Upcoming v1.1.0 (Q2 2024)

**Planned Features**
- API key authentication
- Rate limiting
- Webhooks
- Bulk operations
- Purchase orders API
- Quotations API
- Financial reports API

## Contributing

Want to contribute to the API documentation?

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

See [CONTRIBUTING.md](../CONTRIBUTING.md) for guidelines.

## License

The DukaaOn ERP API is proprietary software. See [LICENSE](../LICENSE) for details.

## Additional Resources

### Tutorials

- [Building Your First Integration](./tutorials/first-integration.md)
- [Inventory Management Integration](./tutorials/inventory-integration.md)
- [Order Processing Automation](./tutorials/order-automation.md)
- [Custom Reports with API](./tutorials/custom-reports.md)

### Best Practices

- [API Security Best Practices](./best-practices/security.md)
- [Performance Optimization](./best-practices/performance.md)
- [Error Handling Strategies](./best-practices/error-handling.md)
- [Testing Your Integration](./best-practices/testing.md)

### Use Cases

- [E-commerce Integration](./use-cases/ecommerce.md)
- [Warehouse Management](./use-cases/warehouse.md)
- [Multi-Channel Selling](./use-cases/multi-channel.md)
- [Custom Mobile App](./use-cases/mobile-app.md)

## Feedback

We value your feedback! Help us improve the API:

- **Feature Requests:** https://feedback.dukaon.com
- **Bug Reports:** https://github.com/dukaon/erp-system/issues
- **Documentation Feedback:** docs@dukaon.com

---

**Last Updated:** January 15, 2024

**API Version:** 1.0.0

**Documentation Version:** 1.0.0
