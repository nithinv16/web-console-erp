# ERP System API Documentation

## Overview

This document provides comprehensive documentation for the DukaaOn ERP System RESTful API (v1). The API follows REST principles and uses JSON for request and response payloads.

**Base URL:** `/api/v1`

**Version:** 1.0.0

## Authentication

All API endpoints require authentication using Supabase session tokens. Include the session token in your requests using the standard Supabase authentication mechanism.

### Authentication Flow

1. Authenticate using Supabase Auth (OTP or other methods)
2. Session token is automatically included in requests via cookies
3. API validates session and retrieves user's company context

### Error Responses

All endpoints return standardized error responses:

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": {
    // Additional error details
  }
}
```

### Error Codes

- `AUTHENTICATION_ERROR` - Authentication failed or session expired
- `AUTHORIZATION_ERROR` - User lacks permission for the operation
- `VALIDATION_ERROR` - Request validation failed
- `NOT_FOUND` - Resource not found
- `CONFLICT` - Resource conflict (e.g., duplicate SKU)
- `DATABASE_ERROR` - Database operation failed
- `INTERNAL_ERROR` - Internal server error

## Rate Limiting

Currently, no rate limiting is enforced. This will be added in future versions.

---

## Products API

### List Products

Get a paginated list of products with optional filtering.

**Endpoint:** `GET /api/v1/products`

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `category_id` | string | Filter by category ID |
| `status` | string | Filter by status: `active`, `inactive`, `discontinued` |
| `tracking_method` | string | Filter by tracking method: `none`, `batch`, `serial`, `expiry` |
| `search` | string | Search in name, SKU, or barcode |
| `min_price` | number | Minimum selling price |
| `max_price` | number | Maximum selling price |
| `low_stock` | boolean | Filter products with low stock |
| `limit` | number | Number of results per page (default: 50) |
| `offset` | number | Pagination offset (default: 0) |
| `order_by` | string | Column to order by |
| `order` | string | Order direction: `asc` or `desc` |

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "company_id": "uuid",
      "sku": "PROD-001",
      "name": "Product Name",
      "category_id": "uuid",
      "brand": "Brand Name",
      "description": "Product description",
      "unit_of_measure": "pcs",
      "cost_price": 100.00,
      "selling_price": 150.00,
      "mrp": 180.00,
      "tax_rate": 18.00,
      "hsn_code": "1234",
      "barcode": "1234567890",
      "min_stock_level": 10,
      "max_stock_level": 100,
      "reorder_point": 20,
      "lead_time_days": 7,
      "tracking_method": "batch",
      "status": "active",
      "images": ["url1", "url2"],
      "created_at": "2024-01-01T00:00:00Z",
      "updated_at": "2024-01-01T00:00:00Z",
      "category": {
        "id": "uuid",
        "name": "Category Name"
      }
    }
  ],
  "pagination": {
    "total": 100,
    "limit": 50,
    "offset": 0
  }
}
```

### Create Product

Create a new product.

**Endpoint:** `POST /api/v1/products`

**Request Body:**

```json
{
  "sku": "PROD-001",
  "name": "Product Name",
  "category_id": "uuid",
  "brand": "Brand Name",
  "description": "Product description",
  "unit_of_measure": "pcs",
  "cost_price": 100.00,
  "selling_price": 150.00,
  "mrp": 180.00,
  "tax_rate": 18.00,
  "hsn_code": "1234",
  "barcode": "1234567890",
  "min_stock_level": 10,
  "max_stock_level": 100,
  "reorder_point": 20,
  "lead_time_days": 7,
  "tracking_method": "batch",
  "status": "active"
}
```

**Required Fields:** `sku`, `name`, `unit_of_measure`

**Response:** `201 Created`

```json
{
  "success": true,
  "data": {
    // Product object
  }
}
```

### Get Product

Get a single product by ID.

**Endpoint:** `GET /api/v1/products/:id`

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `include_inventory` | boolean | Include inventory data across warehouses |

**Response:**

```json
{
  "success": true,
  "data": {
    // Product object
    "inventory": [
      {
        "warehouse_id": "uuid",
        "warehouse_name": "Main Warehouse",
        "quantity": 100,
        "reserved_quantity": 10,
        "available_quantity": 90
      }
    ]
  }
}
```

### Update Product

Update an existing product.

**Endpoint:** `PUT /api/v1/products/:id`

**Request Body:** Same as Create Product (all fields optional)

**Response:**

```json
{
  "success": true,
  "data": {
    // Updated product object
  }
}
```

### Delete Product

Soft delete a product (sets status to discontinued).

**Endpoint:** `DELETE /api/v1/products/:id`

**Response:**

```json
{
  "success": true,
  "message": "Product discontinued successfully"
}
```

---

## Orders API

### List Sales Orders

Get a paginated list of sales orders with optional filtering.

**Endpoint:** `GET /api/v1/orders`

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `customer_id` | string | Filter by customer ID |
| `warehouse_id` | string | Filter by warehouse ID |
| `status` | string | Filter by status: `draft`, `confirmed`, `picking`, `packed`, `shipped`, `delivered`, `cancelled` |
| `payment_status` | string | Filter by payment status: `pending`, `partial`, `paid` |
| `start_date` | string | Filter orders from this date (ISO 8601) |
| `end_date` | string | Filter orders until this date (ISO 8601) |
| `search` | string | Search in order number |
| `limit` | number | Number of results per page (default: 50) |
| `offset` | number | Pagination offset (default: 0) |

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "company_id": "uuid",
      "so_number": "SO-20240101-0001",
      "customer_id": "uuid",
      "warehouse_id": "uuid",
      "order_date": "2024-01-01",
      "delivery_date": "2024-01-05",
      "status": "confirmed",
      "subtotal": 1000.00,
      "discount_amount": 50.00,
      "tax_amount": 171.00,
      "total_amount": 1121.00,
      "payment_status": "pending",
      "shipping_address": {
        "street": "123 Main St",
        "city": "Mumbai",
        "state": "Maharashtra",
        "postal_code": "400001",
        "country": "India"
      },
      "notes": "Order notes",
      "created_by": "uuid",
      "created_at": "2024-01-01T00:00:00Z",
      "updated_at": "2024-01-01T00:00:00Z",
      "customer": {
        "id": "uuid",
        "name": "Customer Name",
        "customer_code": "CUST-001"
      },
      "warehouse": {
        "id": "uuid",
        "name": "Main Warehouse",
        "code": "WH-001"
      },
      "items": [
        {
          "id": "uuid",
          "sales_order_id": "uuid",
          "product_id": "uuid",
          "description": "Product description",
          "quantity": 10,
          "unit_price": 100.00,
          "discount_percentage": 5.00,
          "discount_amount": 50.00,
          "tax_rate": 18.00,
          "tax_amount": 171.00,
          "total_amount": 1121.00,
          "shipped_quantity": 0
        }
      ]
    }
  ],
  "pagination": {
    "total": 50,
    "limit": 50,
    "offset": 0
  }
}
```

### Create Sales Order

Create a new sales order.

**Endpoint:** `POST /api/v1/orders`

**Request Body:**

```json
{
  "customer_id": "uuid",
  "warehouse_id": "uuid",
  "order_date": "2024-01-01",
  "delivery_date": "2024-01-05",
  "shipping_address": {
    "street": "123 Main St",
    "city": "Mumbai",
    "state": "Maharashtra",
    "postal_code": "400001",
    "country": "India"
  },
  "items": [
    {
      "product_id": "uuid",
      "description": "Product description",
      "quantity": 10,
      "unit_price": 100.00,
      "discount_percentage": 5.00,
      "tax_rate": 18.00
    }
  ],
  "notes": "Order notes"
}
```

**Required Fields:** `customer_id`, `warehouse_id`, `items` (with at least one item)

**Item Required Fields:** `product_id`, `quantity`, `unit_price`, `tax_rate`

**Response:** `201 Created`

```json
{
  "success": true,
  "data": {
    // Sales order object with items
  }
}
```

### Get Sales Order

Get a single sales order by ID.

**Endpoint:** `GET /api/v1/orders/:id`

**Response:**

```json
{
  "success": true,
  "data": {
    // Sales order object with items
  }
}
```

### Update Sales Order

Update an existing sales order.

**Endpoint:** `PUT /api/v1/orders/:id`

**Request Body:**

```json
{
  "delivery_date": "2024-01-06",
  "status": "confirmed",
  "payment_status": "partial",
  "notes": "Updated notes"
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    // Updated sales order object
  }
}
```

### Confirm Sales Order

Confirm a sales order and reserve inventory.

**Endpoint:** `POST /api/v1/orders/:id/confirm`

**Response:**

```json
{
  "success": true,
  "data": {
    // Confirmed sales order object
  },
  "message": "Sales order confirmed and inventory reserved"
}
```

### Cancel Sales Order

Cancel a sales order and release inventory.

**Endpoint:** `POST /api/v1/orders/:id/cancel`

**Response:**

```json
{
  "success": true,
  "data": {
    // Cancelled sales order object
  },
  "message": "Sales order cancelled and inventory released"
}
```

---

## Inventory API

### Query Inventory

Query inventory levels by warehouse or product.

**Endpoint:** `GET /api/v1/inventory`

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `warehouse_id` | string | * | Get inventory for a specific warehouse |
| `product_id` | string | * | Get inventory for a specific product |

*Either `warehouse_id` or `product_id` must be provided.

**Response (by warehouse):**

```json
{
  "success": true,
  "data": [
    {
      "product_id": "uuid",
      "product_name": "Product Name",
      "sku": "PROD-001",
      "quantity": 100,
      "reserved_quantity": 10,
      "available_quantity": 90,
      "average_cost": 95.50
    }
  ]
}
```

**Response (by product):**

```json
{
  "success": true,
  "data": [
    {
      "warehouse_id": "uuid",
      "warehouse_name": "Main Warehouse",
      "quantity": 100,
      "reserved_quantity": 10,
      "available_quantity": 90,
      "average_cost": 95.50
    }
  ]
}
```

### Transfer Inventory

Transfer inventory between warehouses.

**Endpoint:** `POST /api/v1/inventory/transfer`

**Request Body:**

```json
{
  "product_id": "uuid",
  "from_warehouse_id": "uuid",
  "to_warehouse_id": "uuid",
  "quantity": 10,
  "notes": "Transfer notes",
  "batch_number": "BATCH-001",
  "serial_number": "SN-001"
}
```

**Required Fields:** `product_id`, `from_warehouse_id`, `to_warehouse_id`, `quantity`

**Response:** `201 Created`

```json
{
  "success": true,
  "data": {
    "from_transaction": {
      // Inventory transaction object (out)
    },
    "to_transaction": {
      // Inventory transaction object (in)
    }
  },
  "message": "Inventory transferred successfully"
}
```

### Adjust Inventory

Adjust inventory levels (increase or decrease).

**Endpoint:** `POST /api/v1/inventory/adjustment`

**Request Body:**

```json
{
  "product_id": "uuid",
  "warehouse_id": "uuid",
  "quantity": 5,
  "reason": "damaged",
  "notes": "Adjustment notes",
  "batch_number": "BATCH-001",
  "serial_number": "SN-001",
  "expiry_date": "2025-12-31"
}
```

**Required Fields:** `product_id`, `warehouse_id`, `quantity`, `reason`

**Quantity:** Positive for increase, negative for decrease

**Response:** `201 Created`

```json
{
  "success": true,
  "data": {
    // Inventory transaction object
  },
  "message": "Inventory adjusted successfully"
}
```

---

## Customers API

### List Customers

Get a paginated list of customers with optional filtering.

**Endpoint:** `GET /api/v1/customers`

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `status` | string | Filter by status: `active`, `inactive`, `blocked` |
| `customer_type` | string | Filter by type: `individual`, `business` |
| `sales_rep_id` | string | Filter by sales representative |
| `search` | string | Search in name, code, email, or phone |
| `limit` | number | Number of results per page (default: 50) |
| `offset` | number | Pagination offset (default: 0) |
| `order_by` | string | Column to order by |
| `order` | string | Order direction: `asc` or `desc` |

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "company_id": "uuid",
      "customer_code": "CUST-001",
      "name": "Customer Name",
      "contact_person": "John Doe",
      "email": "customer@example.com",
      "phone": "+91-9876543210",
      "address": {
        "street": "123 Main St",
        "city": "Mumbai",
        "state": "Maharashtra",
        "postal_code": "400001",
        "country": "India"
      },
      "gst_number": "27AABCU9603R1ZM",
      "customer_type": "business",
      "credit_limit": 100000.00,
      "payment_terms": "Net 30",
      "status": "active",
      "sales_rep_id": "uuid",
      "created_at": "2024-01-01T00:00:00Z",
      "updated_at": "2024-01-01T00:00:00Z"
    }
  ],
  "pagination": {
    "total": 100,
    "limit": 50,
    "offset": 0
  }
}
```

### Create Customer

Create a new customer.

**Endpoint:** `POST /api/v1/customers`

**Request Body:**

```json
{
  "name": "Customer Name",
  "contact_person": "John Doe",
  "email": "customer@example.com",
  "phone": "+91-9876543210",
  "address": {
    "street": "123 Main St",
    "city": "Mumbai",
    "state": "Maharashtra",
    "postal_code": "400001",
    "country": "India"
  },
  "gst_number": "27AABCU9603R1ZM",
  "customer_type": "business",
  "credit_limit": 100000.00,
  "payment_terms": "Net 30",
  "status": "active",
  "sales_rep_id": "uuid"
}
```

**Required Fields:** `name`

**Response:** `201 Created`

```json
{
  "success": true,
  "data": {
    // Customer object
  }
}
```

### Get Customer

Get a single customer by ID.

**Endpoint:** `GET /api/v1/customers/:id`

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `include_stats` | boolean | Include customer statistics |

**Response:**

```json
{
  "success": true,
  "data": {
    // Customer object
    "stats": {
      "total_orders": 50,
      "total_value": 500000.00,
      "outstanding_amount": 50000.00,
      "last_order_date": "2024-01-01"
    }
  }
}
```

### Update Customer

Update an existing customer.

**Endpoint:** `PUT /api/v1/customers/:id`

**Request Body:** Same as Create Customer (all fields optional)

**Response:**

```json
{
  "success": true,
  "data": {
    // Updated customer object
  }
}
```

### Delete Customer

Soft delete a customer (sets status to inactive).

**Endpoint:** `DELETE /api/v1/customers/:id`

**Response:**

```json
{
  "success": true,
  "message": "Customer deactivated successfully"
}
```

---

## Suppliers API

### List Suppliers

Get a paginated list of suppliers with optional filtering.

**Endpoint:** `GET /api/v1/suppliers`

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `status` | string | Filter by status: `active`, `inactive`, `blacklisted` |
| `search` | string | Search in name, code, email, or phone |
| `limit` | number | Number of results per page (default: 50) |
| `offset` | number | Pagination offset (default: 0) |
| `order_by` | string | Column to order by |
| `order` | string | Order direction: `asc` or `desc` |

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "company_id": "uuid",
      "supplier_code": "SUPP-001",
      "name": "Supplier Name",
      "contact_person": "Jane Smith",
      "email": "supplier@example.com",
      "phone": "+91-9876543210",
      "address": {
        "street": "456 Supplier St",
        "city": "Delhi",
        "state": "Delhi",
        "postal_code": "110001",
        "country": "India"
      },
      "gst_number": "07AABCU9603R1ZM",
      "payment_terms": "Net 45",
      "credit_limit": 500000.00,
      "rating": 4.5,
      "status": "active",
      "created_at": "2024-01-01T00:00:00Z",
      "updated_at": "2024-01-01T00:00:00Z"
    }
  ],
  "pagination": {
    "total": 50,
    "limit": 50,
    "offset": 0
  }
}
```

### Create Supplier

Create a new supplier.

**Endpoint:** `POST /api/v1/suppliers`

**Request Body:**

```json
{
  "name": "Supplier Name",
  "contact_person": "Jane Smith",
  "email": "supplier@example.com",
  "phone": "+91-9876543210",
  "address": {
    "street": "456 Supplier St",
    "city": "Delhi",
    "state": "Delhi",
    "postal_code": "110001",
    "country": "India"
  },
  "gst_number": "07AABCU9603R1ZM",
  "payment_terms": "Net 45",
  "credit_limit": 500000.00,
  "rating": 4.5,
  "status": "active"
}
```

**Required Fields:** `name`

**Response:** `201 Created`

```json
{
  "success": true,
  "data": {
    // Supplier object
  }
}
```

### Get Supplier

Get a single supplier by ID.

**Endpoint:** `GET /api/v1/suppliers/:id`

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `include_performance` | boolean | Include supplier performance metrics |

**Response:**

```json
{
  "success": true,
  "data": {
    // Supplier object
    "performance": {
      "on_time_delivery_rate": 95.5,
      "quality_rating": 4.5,
      "average_lead_time": 7,
      "total_orders": 100,
      "total_value": 1000000.00
    }
  }
}
```

### Update Supplier

Update an existing supplier.

**Endpoint:** `PUT /api/v1/suppliers/:id`

**Request Body:** Same as Create Supplier (all fields optional)

**Response:**

```json
{
  "success": true,
  "data": {
    // Updated supplier object
  }
}
```

### Delete Supplier

Soft delete a supplier (sets status to inactive).

**Endpoint:** `DELETE /api/v1/suppliers/:id`

**Response:**

```json
{
  "success": true,
  "message": "Supplier deactivated successfully"
}
```

---

## Common Patterns

### Pagination

All list endpoints support pagination using `limit` and `offset` parameters:

```
GET /api/v1/products?limit=20&offset=40
```

This returns items 41-60 (assuming 1-based indexing).

### Filtering

Most list endpoints support filtering using query parameters. Multiple filters can be combined:

```
GET /api/v1/products?status=active&category_id=uuid&search=laptop
```

### Sorting

List endpoints support sorting using `order_by` and `order` parameters:

```
GET /api/v1/products?order_by=name&order=asc
```

### Including Related Data

Some endpoints support including related data using `include_*` parameters:

```
GET /api/v1/products/uuid?include_inventory=true
GET /api/v1/customers/uuid?include_stats=true
```

---

## HTTP Status Codes

- `200 OK` - Request successful
- `201 Created` - Resource created successfully
- `400 Bad Request` - Validation error or bad request
- `401 Unauthorized` - Authentication required or failed
- `403 Forbidden` - User lacks permission
- `404 Not Found` - Resource not found
- `409 Conflict` - Resource conflict (e.g., duplicate)
- `500 Internal Server Error` - Server error

---

## Examples

### Example: Create a Product

```bash
curl -X POST https://your-domain.com/api/v1/products \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "LAPTOP-001",
    "name": "Dell Latitude 5420",
    "unit_of_measure": "pcs",
    "cost_price": 45000.00,
    "selling_price": 55000.00,
    "tax_rate": 18.00,
    "tracking_method": "serial",
    "status": "active"
  }'
```

### Example: Create a Sales Order

```bash
curl -X POST https://your-domain.com/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "customer_id": "customer-uuid",
    "warehouse_id": "warehouse-uuid",
    "order_date": "2024-01-15",
    "shipping_address": {
      "street": "123 Customer St",
      "city": "Mumbai",
      "state": "Maharashtra",
      "postal_code": "400001",
      "country": "India"
    },
    "items": [
      {
        "product_id": "product-uuid",
        "quantity": 2,
        "unit_price": 55000.00,
        "tax_rate": 18.00
      }
    ]
  }'
```

### Example: Transfer Inventory

```bash
curl -X POST https://your-domain.com/api/v1/inventory/transfer \
  -H "Content-Type: application/json" \
  -d '{
    "product_id": "product-uuid",
    "from_warehouse_id": "warehouse1-uuid",
    "to_warehouse_id": "warehouse2-uuid",
    "quantity": 10,
    "notes": "Restocking warehouse 2"
  }'
```

---

## Changelog

### Version 1.0.0 (2024-01-15)

- Initial API release
- Products CRUD endpoints
- Sales Orders CRUD endpoints
- Inventory query and management endpoints
- Customers CRUD endpoints
- Suppliers CRUD endpoints

---

## Support

For API support, please contact:
- Email: api-support@dukaon.com
- Documentation: https://docs.dukaon.com/api

---

## Future Enhancements

Planned for future versions:

1. **Webhooks** - Event-driven notifications
2. **Bulk Operations** - Batch create/update/delete
3. **Advanced Filtering** - Complex query support
4. **Rate Limiting** - API usage limits
5. **API Keys** - Alternative authentication method
6. **GraphQL Support** - GraphQL API alongside REST
7. **Real-time Updates** - WebSocket support for live data
8. **File Uploads** - Direct file upload endpoints
9. **Export Endpoints** - PDF/Excel export for reports
10. **Analytics Endpoints** - Business intelligence data access
