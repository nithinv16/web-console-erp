# API Quick Start Guide

This guide will help you get started with the DukaaOn ERP API in minutes.

## Prerequisites

- Active DukaaOn ERP account
- Authenticated session (via Supabase Auth)
- Company setup completed

## Base URL

```
https://your-domain.com/api/v1
```

## Authentication

The API uses Supabase session-based authentication. When you're logged into the web application, your session is automatically used for API requests.

For programmatic access, you'll need to:

1. Authenticate with Supabase Auth
2. Use the session token in subsequent requests

## Quick Examples

### 1. List All Products

```bash
curl https://your-domain.com/api/v1/products
```

**Response:**
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "total": 100,
    "limit": 50,
    "offset": 0
  }
}
```

### 2. Create a New Product

```bash
curl -X POST https://your-domain.com/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "PROD-001",
    "name": "Sample Product",
    "unit_of_measure": "pcs",
    "cost_price": 100.00,
    "selling_price": 150.00,
    "tax_rate": 18.00,
    "status": "active"
  }'
```

### 3. Get Product Details

```bash
curl https://your-domain.com/api/v1/products/{product-id}?include_inventory=true
```

### 4. Create a Sales Order

```bash
curl -X POST https://your-domain.com/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customer_id": "{customer-id}",
    "warehouse_id": "{warehouse-id}",
    "order_date": "2024-01-15",
    "shipping_address": {
      "street": "123 Main St",
      "city": "Mumbai",
      "state": "Maharashtra",
      "postal_code": "400001",
      "country": "India"
    },
    "items": [
      {
        "product_id": "{product-id}",
        "quantity": 10,
        "unit_price": 150.00,
        "tax_rate": 18.00
      }
    ]
  }'
```

### 5. Confirm Sales Order

```bash
curl -X POST https://your-domain.com/api/v1/orders/{order-id}/confirm
```

### 6. Check Inventory

```bash
# By warehouse
curl https://your-domain.com/api/v1/inventory?warehouse_id={warehouse-id}

# By product
curl https://your-domain.com/api/v1/inventory?product_id={product-id}
```

### 7. Transfer Inventory

```bash
curl -X POST https://your-domain.com/api/v1/inventory/transfer \
  -H "Content-Type: application/json" \
  -d '{
    "product_id": "{product-id}",
    "from_warehouse_id": "{warehouse1-id}",
    "to_warehouse_id": "{warehouse2-id}",
    "quantity": 10,
    "notes": "Restocking"
  }'
```

### 8. Adjust Inventory

```bash
curl -X POST https://your-domain.com/api/v1/inventory/adjustment \
  -H "Content-Type: application/json" \
  -d '{
    "product_id": "{product-id}",
    "warehouse_id": "{warehouse-id}",
    "quantity": -5,
    "reason": "damaged",
    "notes": "Damaged during inspection"
  }'
```

### 9. List Customers

```bash
curl https://your-domain.com/api/v1/customers?status=active&limit=20
```

### 10. Create a Customer

```bash
curl -X POST https://your-domain.com/api/v1/customers \
  -H "Content-Type: application/json" \
  -d '{
    "name": "ABC Corporation",
    "email": "contact@abc.com",
    "phone": "+91-9876543210",
    "customer_type": "business",
    "credit_limit": 100000.00,
    "status": "active"
  }'
```

## Common Use Cases

### Use Case 1: Complete Order Flow

```bash
# 1. Create customer (if new)
CUSTOMER_ID=$(curl -X POST .../customers -d '{...}' | jq -r '.data.id')

# 2. Check product availability
curl ".../inventory?product_id={product-id}"

# 3. Create sales order
ORDER_ID=$(curl -X POST .../orders -d '{...}' | jq -r '.data.id')

# 4. Confirm order (reserves inventory)
curl -X POST ".../orders/$ORDER_ID/confirm"

# 5. Check order status
curl ".../orders/$ORDER_ID"
```

### Use Case 2: Inventory Management

```bash
# 1. Check current inventory
curl ".../inventory?warehouse_id={warehouse-id}"

# 2. Adjust for damaged goods
curl -X POST .../inventory/adjustment -d '{
  "product_id": "{product-id}",
  "warehouse_id": "{warehouse-id}",
  "quantity": -3,
  "reason": "damaged"
}'

# 3. Transfer between warehouses
curl -X POST .../inventory/transfer -d '{
  "product_id": "{product-id}",
  "from_warehouse_id": "{wh1-id}",
  "to_warehouse_id": "{wh2-id}",
  "quantity": 50
}'
```

### Use Case 3: Product Catalog Management

```bash
# 1. Create product
PRODUCT_ID=$(curl -X POST .../products -d '{...}' | jq -r '.data.id')

# 2. Update product details
curl -X PUT ".../products/$PRODUCT_ID" -d '{
  "selling_price": 175.00,
  "status": "active"
}'

# 3. Get product with inventory
curl ".../products/$PRODUCT_ID?include_inventory=true"

# 4. Search products
curl ".../products?search=laptop&status=active"
```

## Filtering and Pagination

### Pagination

```bash
# Get first 20 products
curl ".../products?limit=20&offset=0"

# Get next 20 products
curl ".../products?limit=20&offset=20"
```

### Filtering

```bash
# Filter by status
curl ".../products?status=active"

# Multiple filters
curl ".../products?status=active&category_id={cat-id}&search=laptop"

# Date range filtering
curl ".../orders?start_date=2024-01-01&end_date=2024-01-31"
```

### Sorting

```bash
# Sort by name ascending
curl ".../products?order_by=name&order=asc"

# Sort by price descending
curl ".../products?order_by=selling_price&order=desc"
```

## Error Handling

All errors follow a consistent format:

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": {
    // Additional context
  }
}
```

### Common Errors

**401 Unauthorized**
```json
{
  "error": "Unauthorized",
  "code": "AUTHENTICATION_ERROR"
}
```

**404 Not Found**
```json
{
  "error": "Product not found",
  "code": "NOT_FOUND"
}
```

**400 Validation Error**
```json
{
  "error": "Missing required field: name",
  "code": "VALIDATION_ERROR"
}
```

**409 Conflict**
```json
{
  "error": "Product with this SKU already exists",
  "code": "CONFLICT",
  "details": {
    "sku": "PROD-001"
  }
}
```

## Response Format

### Success Response

```json
{
  "success": true,
  "data": {
    // Resource data
  }
}
```

### List Response

```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "total": 100,
    "limit": 50,
    "offset": 0
  }
}
```

### Error Response

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": {}
}
```

## Testing the API

### Using cURL

```bash
# Set base URL
BASE_URL="https://your-domain.com/api/v1"

# Test connection
curl "$BASE_URL/products?limit=1"
```

### Using Postman

1. Import the API collection (coming soon)
2. Set environment variables
3. Test endpoints

### Using JavaScript/TypeScript

```typescript
// Using fetch
const response = await fetch('/api/v1/products', {
  method: 'GET',
  headers: {
    'Content-Type': 'application/json',
  },
})

const data = await response.json()

if (data.success) {
  console.log('Products:', data.data)
} else {
  console.error('Error:', data.error)
}
```

### Using Python

```python
import requests

# Get products
response = requests.get('https://your-domain.com/api/v1/products')
data = response.json()

if data['success']:
    print(f"Found {len(data['data'])} products")
else:
    print(f"Error: {data['error']}")
```

## Best Practices

### 1. Always Check Response Status

```javascript
if (response.ok && data.success) {
  // Handle success
} else {
  // Handle error
}
```

### 2. Use Pagination for Large Datasets

```bash
# Don't fetch all at once
curl ".../products?limit=100"

# Instead, paginate
curl ".../products?limit=50&offset=0"
curl ".../products?limit=50&offset=50"
```

### 3. Handle Errors Gracefully

```javascript
try {
  const response = await fetch('/api/v1/products')
  const data = await response.json()
  
  if (!data.success) {
    throw new Error(data.error)
  }
  
  return data.data
} catch (error) {
  console.error('API Error:', error)
  // Show user-friendly message
}
```

### 4. Use Filters to Reduce Data Transfer

```bash
# Instead of fetching all and filtering client-side
curl ".../products"

# Filter server-side
curl ".../products?status=active&category_id={id}"
```

### 5. Include Related Data When Needed

```bash
# Get product with inventory in one request
curl ".../products/{id}?include_inventory=true"

# Get customer with statistics
curl ".../customers/{id}?include_stats=true"
```

## Rate Limiting

Currently, no rate limiting is enforced. This will be added in future versions.

## Support

- Full API Documentation: See `API_DOCUMENTATION.md`
- Issues: Report on GitHub
- Email: api-support@dukaon.com

## Next Steps

1. Review the full [API Documentation](./API_DOCUMENTATION.md)
2. Set up your development environment
3. Test the endpoints with your data
4. Integrate with your application
5. Monitor API usage and performance

## Changelog

### Version 1.0.0 (2024-01-15)
- Initial API release
- Core endpoints for products, orders, inventory, customers, and suppliers
