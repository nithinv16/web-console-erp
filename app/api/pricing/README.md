# Pricing & Schemes API Documentation

This directory contains API routes for managing customer-specific pricing and promotional schemes.

## Requirements Coverage

These API routes implement **Requirements 1.1-1.10** from the production-readiness specification:
- Customer-specific pricing (1.1, 1.2, 1.3)
- Scheme management (1.4, 1.5, 1.6, 1.7, 1.8)
- Credit limit enforcement (1.9)
- Scheme performance reporting (1.10)

## API Routes

### Price Lists

#### `GET /api/pricing/price-lists`
Get all price lists for a company.

**Query Parameters:**
- `company_id` (required): Company ID

**Response:**
```json
[
  {
    "id": "uuid",
    "company_id": "uuid",
    "name": "Wholesale Price List",
    "description": "Prices for wholesale customers",
    "effective_from": "2024-01-01",
    "effective_to": "2024-12-31",
    "is_default": false,
    "created_at": "2024-01-01T00:00:00Z"
  }
]
```

#### `POST /api/pricing/price-lists`
Create a new price list.

**Request Body:**
```json
{
  "company_id": "uuid",
  "name": "Wholesale Price List",
  "description": "Prices for wholesale customers",
  "effective_from": "2024-01-01",
  "effective_to": "2024-12-31",
  "is_default": false
}
```

#### `GET /api/pricing/price-lists/[id]`
Get a specific price list by ID.

#### `PUT /api/pricing/price-lists/[id]`
Update a price list.

#### `DELETE /api/pricing/price-lists/[id]`
Deactivate a price list (soft delete).

---

### Product Prices

#### `GET /api/pricing/product-prices`
Get product prices for a price list.

**Query Parameters:**
- `price_list_id` (required): Price list ID

**Response:**
```json
[
  {
    "id": "uuid",
    "company_id": "uuid",
    "price_list_id": "uuid",
    "product_id": "uuid",
    "price": 100.00,
    "min_quantity": 1,
    "max_quantity": null,
    "effective_from": "2024-01-01",
    "effective_to": null
  }
]
```

#### `POST /api/pricing/product-prices`
Create a new product price.

**Request Body:**
```json
{
  "company_id": "uuid",
  "price_list_id": "uuid",
  "product_id": "uuid",
  "price": 100.00,
  "min_quantity": 1,
  "max_quantity": 100,
  "effective_from": "2024-01-01",
  "effective_to": "2024-12-31"
}
```

#### `GET /api/pricing/product-prices/[id]`
Get a specific product price by ID.

#### `PUT /api/pricing/product-prices/[id]`
Update a product price.

**Request Body:**
```json
{
  "price": 95.00,
  "min_quantity": 10
}
```

#### `DELETE /api/pricing/product-prices/[id]`
Delete a product price.

---

### Schemes

#### `GET /api/schemes`
Get all schemes for a company.

**Query Parameters:**
- `company_id` (required): Company ID
- `active_only` (optional): Filter active schemes only (default: true)
- `current_date` (optional): Date to check scheme validity (YYYY-MM-DD)

**Response:**
```json
[
  {
    "id": "uuid",
    "company_id": "uuid",
    "code": "SUMMER2024",
    "name": "Summer Sale",
    "scheme_type": "percentage",
    "start_date": "2024-06-01",
    "end_date": "2024-08-31",
    "is_active": true,
    "priority": 1,
    "can_stack": false,
    "rules": {
      "percentage": 10,
      "max_discount_amount": 1000
    },
    "budget_limit": 50000,
    "budget_used": 12500
  }
]
```

#### `POST /api/schemes`
Create a new scheme.

**Request Body:**
```json
{
  "company_id": "uuid",
  "code": "SUMMER2024",
  "name": "Summer Sale",
  "description": "10% off on all products",
  "scheme_type": "percentage",
  "start_date": "2024-06-01",
  "end_date": "2024-08-31",
  "priority": 1,
  "can_stack": false,
  "rules": {
    "percentage": 10,
    "max_discount_amount": 1000
  },
  "applicable_products": ["uuid1", "uuid2"],
  "applicable_customers": ["uuid3"],
  "budget_limit": 50000
}
```

**Scheme Types:**
- `flat_discount`: Fixed amount discount
- `percentage`: Percentage-based discount
- `buy_x_get_y`: Buy X quantity, get Y free
- `volume_slab`: Discount based on quantity slabs
- `value_slab`: Discount based on value slabs

#### `GET /api/schemes/[id]`
Get a specific scheme by ID.

#### `PUT /api/schemes/[id]`
Update a scheme.

#### `DELETE /api/schemes/[id]`
Deactivate a scheme (soft delete).

---

### Scheme Application

#### `POST /api/schemes/apply`
Calculate and apply schemes to line items.

**Request Body:**
```json
{
  "company_id": "uuid",
  "customer_id": "uuid",
  "customer_type": "B2B",
  "line_items": [
    {
      "product_id": "uuid",
      "quantity": 10,
      "unit_price": 100,
      "total_amount": 1000
    }
  ],
  "date": "2024-06-15"
}
```

**Response:**
```json
{
  "subtotal": 1000,
  "total_discount": 100,
  "total": 900,
  "schemes_applied": [
    {
      "scheme_id": "uuid",
      "scheme_code": "SUMMER2024",
      "scheme_name": "Summer Sale",
      "scheme_type": "percentage",
      "discount_amount": 100,
      "discount_percentage": 10,
      "applicable_items": ["uuid"],
      "message": "10% discount"
    }
  ],
  "line_items": [...]
}
```

#### `POST /api/schemes/[id]/validate`
Validate if a scheme can be applied to given line items.

**Request Body:**
```json
{
  "line_items": [
    {
      "product_id": "uuid",
      "quantity": 10,
      "unit_price": 100,
      "total_amount": 1000
    }
  ]
}
```

**Response:**
```json
{
  "scheme_id": "uuid",
  "scheme_code": "SUMMER2024",
  "scheme_name": "Summer Sale",
  "valid": true,
  "errors": []
}
```

---

### Scheme Utilization

#### `GET /api/schemes/[id]/utilization`
Get utilization records for a scheme.

**Query Parameters:**
- `customer_id` (optional): Filter by customer

**Response:**
```json
{
  "scheme_id": "uuid",
  "performance": {
    "total_discount": 12500,
    "total_revenue": 125000,
    "total_transactions": 45,
    "unique_customers": 12,
    "budget_utilization": 25
  }
}
```

#### `POST /api/schemes/[id]/utilization`
Record scheme utilization.

**Request Body:**
```json
{
  "company_id": "uuid",
  "customer_id": "uuid",
  "discount_amount": 100,
  "invoice_id": "uuid",
  "quantity_sold": 10,
  "revenue_impact": 1000,
  "margin_impact": -50
}
```

---

### Scheme Performance Reports

#### `GET /api/schemes/performance`
Get scheme performance reports.

**Query Parameters:**
- `company_id` (required): Company ID
- `period_start` (required): Start date (YYYY-MM-DD)
- `period_end` (required): End date (YYYY-MM-DD)
- `report_type` (optional): Type of report
  - `summary`: All schemes summary (default)
  - `detailed`: Detailed report for specific scheme (requires `scheme_id`)
  - `customer`: Customer-specific usage (requires `customer_id`)
  - `profitability`: Profitability analysis (requires `scheme_id`)
  - `comparison`: Compare multiple schemes (requires `scheme_ids`)
  - `trend`: Utilization trend (requires `scheme_id`)
  - `top`: Top performing schemes
  - `attention`: Schemes requiring attention
- `scheme_id` (optional): Scheme ID for detailed/profitability/trend reports
- `customer_id` (optional): Customer ID for customer report
- `scheme_ids` (optional): Comma-separated scheme IDs for comparison
- `limit` (optional): Limit for top schemes (default: 10)
- `sort_by` (optional): Sort criteria for top schemes (revenue/roi/transactions)
- `group_by` (optional): Grouping for trend analysis (day/week/month)
- `cost_percentage` (optional): Cost percentage for profitability (default: 70)

**Example - Summary Report:**
```
GET /api/schemes/performance?company_id=uuid&period_start=2024-01-01&period_end=2024-12-31
```

**Example - Detailed Report:**
```
GET /api/schemes/performance?company_id=uuid&scheme_id=uuid&period_start=2024-01-01&period_end=2024-12-31&report_type=detailed
```

**Example - Top Performing Schemes:**
```
GET /api/schemes/performance?company_id=uuid&period_start=2024-01-01&period_end=2024-12-31&report_type=top&limit=5&sort_by=roi
```

---

### Expiring Schemes

#### `GET /api/schemes/expiring`
Get schemes expiring soon.

**Query Parameters:**
- `company_id` (required): Company ID
- `days` (optional): Number of days to look ahead (default: 7)

**Response:**
```json
{
  "schemes": [...],
  "count": 3,
  "days_ahead": 7
}
```

---

## Error Responses

All endpoints return standard error responses:

```json
{
  "error": "Error message description"
}
```

**Common HTTP Status Codes:**
- `200`: Success
- `201`: Created
- `400`: Bad Request (validation error)
- `404`: Not Found
- `409`: Conflict (duplicate entry)
- `500`: Internal Server Error

---

## Usage Examples

### Create a Percentage Discount Scheme

```javascript
const response = await fetch('/api/schemes', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    company_id: 'company-uuid',
    code: 'WELCOME10',
    name: 'Welcome Discount',
    description: '10% off for new customers',
    scheme_type: 'percentage',
    start_date: '2024-01-01',
    end_date: '2024-12-31',
    rules: {
      percentage: 10,
      max_discount_amount: 500,
      min_purchase_value: 1000
    },
    applicable_customer_types: ['new'],
    budget_limit: 100000
  })
});
```

### Apply Schemes to an Order

```javascript
const response = await fetch('/api/schemes/apply', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    company_id: 'company-uuid',
    customer_id: 'customer-uuid',
    line_items: [
      {
        product_id: 'product-uuid',
        quantity: 5,
        unit_price: 200,
        total_amount: 1000
      }
    ]
  })
});

const result = await response.json();
console.log('Total discount:', result.total_discount);
console.log('Final total:', result.total);
```

### Get Scheme Performance Report

```javascript
const response = await fetch(
  '/api/schemes/performance?' + new URLSearchParams({
    company_id: 'company-uuid',
    scheme_id: 'scheme-uuid',
    period_start: '2024-01-01',
    period_end: '2024-12-31',
    report_type: 'detailed'
  })
);

const report = await response.json();
console.log('ROI:', report.roi_percentage + '%');
console.log('Total revenue:', report.total_revenue);
```

---

## Related Services

- **PriceListManager**: `lib/services/pricing-engine.ts`
- **SchemeManager**: `lib/services/scheme-engine.ts`
- **SchemeEngine**: `lib/services/scheme-engine.ts`
- **SchemeReportingService**: `lib/services/scheme-reporting.ts`

---

## Testing

To test these endpoints, you can use tools like:
- Postman
- cURL
- Thunder Client (VS Code extension)
- Or the built-in UI pages (when implemented)

Example cURL command:
```bash
curl -X GET "http://localhost:3000/api/schemes?company_id=uuid&active_only=true"
```

---

## Next Steps

1. Implement UI pages for price list management (`app/pricing/price-lists/page.tsx`)
2. Implement UI pages for scheme management (`app/pricing/schemes/page.tsx`)
3. Add authentication middleware to protect routes
4. Add rate limiting for API endpoints
5. Implement webhook notifications for scheme expiry alerts
