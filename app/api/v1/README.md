# ERP System API v1

This directory contains the RESTful API endpoints for the DukaaOn ERP System.

## Structure

```
app/api/v1/
├── products/
│   ├── route.ts              # GET (list), POST (create)
│   └── [id]/
│       └── route.ts          # GET, PUT, DELETE
├── orders/
│   ├── route.ts              # GET (list), POST (create)
│   └── [id]/
│       ├── route.ts          # GET, PUT
│       ├── confirm/
│       │   └── route.ts      # POST (confirm order)
│       └── cancel/
│           └── route.ts      # POST (cancel order)
├── inventory/
│   ├── route.ts              # GET (query)
│   ├── transfer/
│   │   └── route.ts          # POST (transfer)
│   └── adjustment/
│       └── route.ts          # POST (adjust)
├── customers/
│   ├── route.ts              # GET (list), POST (create)
│   └── [id]/
│       └── route.ts          # GET, PUT, DELETE
└── suppliers/
    ├── route.ts              # GET (list), POST (create)
    └── [id]/
        └── route.ts          # GET, PUT, DELETE
```

## Endpoints Overview

### Products API
- `GET /api/v1/products` - List products with filtering
- `POST /api/v1/products` - Create new product
- `GET /api/v1/products/:id` - Get product details
- `PUT /api/v1/products/:id` - Update product
- `DELETE /api/v1/products/:id` - Soft delete product

### Orders API
- `GET /api/v1/orders` - List sales orders with filtering
- `POST /api/v1/orders` - Create new sales order
- `GET /api/v1/orders/:id` - Get order details
- `PUT /api/v1/orders/:id` - Update order
- `POST /api/v1/orders/:id/confirm` - Confirm order and reserve inventory
- `POST /api/v1/orders/:id/cancel` - Cancel order and release inventory

### Inventory API
- `GET /api/v1/inventory` - Query inventory by warehouse or product
- `POST /api/v1/inventory/transfer` - Transfer inventory between warehouses
- `POST /api/v1/inventory/adjustment` - Adjust inventory levels

### Customers API
- `GET /api/v1/customers` - List customers with filtering
- `POST /api/v1/customers` - Create new customer
- `GET /api/v1/customers/:id` - Get customer details
- `PUT /api/v1/customers/:id` - Update customer
- `DELETE /api/v1/customers/:id` - Soft delete customer

### Suppliers API
- `GET /api/v1/suppliers` - List suppliers with filtering
- `POST /api/v1/suppliers` - Create new supplier
- `GET /api/v1/suppliers/:id` - Get supplier details
- `PUT /api/v1/suppliers/:id` - Update supplier
- `DELETE /api/v1/suppliers/:id` - Soft delete supplier

## Authentication

All endpoints require authentication via Supabase session. The API:

1. Validates the session token
2. Retrieves the user's company_id
3. Ensures data isolation by company

## Error Handling

All endpoints return standardized error responses:

```typescript
{
  error: string
  code: ErrorCode
  details?: any
}
```

### Error Codes

- `AUTHENTICATION_ERROR` - Authentication failed
- `AUTHORIZATION_ERROR` - Insufficient permissions
- `VALIDATION_ERROR` - Request validation failed
- `NOT_FOUND` - Resource not found
- `CONFLICT` - Resource conflict
- `DATABASE_ERROR` - Database operation failed
- `INTERNAL_ERROR` - Internal server error

## Response Format

### Success Response

```typescript
{
  success: true
  data: T | T[]
  pagination?: {
    total: number
    limit: number
    offset: number
  }
}
```

### Error Response

```typescript
{
  error: string
  code: ErrorCode
  details?: any
}
```

## Common Patterns

### 1. Company Isolation

All endpoints automatically filter data by the authenticated user's company:

```typescript
const { data: profile } = await supabase
  .from('profiles')
  .select('company_id')
  .eq('id', session.user.id)
  .single()

// Use profile.company_id for all queries
```

### 2. Pagination

List endpoints support pagination:

```typescript
const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 50
const offset = searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0
```

### 3. Filtering

Query parameters are used for filtering:

```typescript
const filters = {
  status: searchParams.get('status') || undefined,
  search: searchParams.get('search') || undefined,
}
```

### 4. Service Layer

All business logic is in service classes:

```typescript
const productService = new ProductService(supabase)
const result = await productService.getProducts(filters, options)
```

## Adding New Endpoints

### 1. Create Route File

```typescript
// app/api/v1/resource/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { ResourceService } from '@/lib/services/resource'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

export async function GET(request: NextRequest) {
  try {
    const supabase = createServerClient()
    
    // Verify authentication
    const { data: { session }, error: authError } = await supabase.auth.getSession()
    if (authError || !session) {
      return NextResponse.json(
        { error: 'Unauthorized', code: ErrorCode.AUTHENTICATION_ERROR },
        { status: 401 }
      )
    }

    // Get company_id
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', session.user.id)
      .single()

    if (!profile?.company_id) {
      return NextResponse.json(
        { error: 'Company not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Business logic
    const service = new ResourceService(supabase)
    const result = await service.getResources(profile.company_id)

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('API Error:', error)
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message, code: error.code, details: error.details },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error', code: ErrorCode.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
```

### 2. Create Service Class

```typescript
// lib/services/resource.ts
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

export class ResourceService extends BaseService<ResourceRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'resources')
  }

  async getResources(companyId: string) {
    try {
      const { data, error } = await this.supabase
        .from('resources')
        .select('*')
        .eq('company_id', companyId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch resources',
          { originalError: error }
        )
      }

      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error',
        { originalError: error }
      )
    }
  }
}
```

### 3. Update Documentation

Add the new endpoint to:
- `docs/API_DOCUMENTATION.md`
- `docs/API_QUICK_START.md`

## Testing

### Manual Testing

```bash
# Test GET endpoint
curl http://localhost:3000/api/v1/products

# Test POST endpoint
curl -X POST http://localhost:3000/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{"sku":"TEST-001","name":"Test Product","unit_of_measure":"pcs"}'
```

### Automated Testing

Create test files in `__tests__/api/`:

```typescript
describe('Products API', () => {
  it('should list products', async () => {
    const response = await fetch('/api/v1/products')
    const data = await response.json()
    
    expect(data.success).toBe(true)
    expect(Array.isArray(data.data)).toBe(true)
  })
})
```

## Security Considerations

1. **Authentication**: All endpoints verify session
2. **Authorization**: Data filtered by company_id
3. **Input Validation**: Required fields checked
4. **SQL Injection**: Prevented by Supabase client
5. **XSS**: Prevented by JSON responses
6. **Rate Limiting**: To be implemented

## Performance

1. **Pagination**: Default limit of 50 items
2. **Indexing**: Database indexes on frequently queried columns
3. **Caching**: To be implemented
4. **Connection Pooling**: Handled by Supabase

## Future Enhancements

1. **Webhooks**: Event-driven notifications
2. **Bulk Operations**: Batch endpoints
3. **GraphQL**: Alternative API
4. **Rate Limiting**: API usage limits
5. **API Keys**: Alternative auth method
6. **Versioning**: API v2, v3, etc.
7. **OpenAPI Spec**: Auto-generated docs
8. **SDK Generation**: Client libraries

## Documentation

- Full API Documentation: `/docs/API_DOCUMENTATION.md`
- Quick Start Guide: `/docs/API_QUICK_START.md`
- Service Layer: `/lib/services/`
- Type Definitions: `/types/`

## Support

For issues or questions:
- GitHub Issues
- Email: api-support@dukaon.com
- Documentation: https://docs.dukaon.com/api
