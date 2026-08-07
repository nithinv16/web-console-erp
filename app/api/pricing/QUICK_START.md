# Pricing & Schemes API - Quick Start Guide

## 🚀 Quick Start

### 1. Create a Price List

```bash
curl -X POST http://localhost:3000/api/pricing/price-lists \
  -H "Content-Type: application/json" \
  -d '{
    "company_id": "your-company-id",
    "name": "Wholesale Prices",
    "description": "Special prices for wholesale customers",
    "effective_from": "2024-01-01",
    "is_default": false
  }'
```

### 2. Add Product Prices

```bash
curl -X POST http://localhost:3000/api/pricing/product-prices \
  -H "Content-Type: application/json" \
  -d '{
    "company_id": "your-company-id",
    "price_list_id": "price-list-id",
    "product_id": "product-id",
    "price": 95.00,
    "min_quantity": 10
  }'
```

### 3. Create a Promotional Scheme

```bash
curl -X POST http://localhost:3000/api/schemes \
  -H "Content-Type: application/json" \
  -d '{
    "company_id": "your-company-id",
    "code": "SUMMER10",
    "name": "Summer Sale",
    "scheme_type": "percentage",
    "start_date": "2024-06-01",
    "end_date": "2024-08-31",
    "rules": {
      "percentage": 10,
      "min_purchase_value": 500
    },
    "budget_limit": 50000
  }'
```

### 4. Apply Schemes to an Order

```bash
curl -X POST http://localhost:3000/api/schemes/apply \
  -H "Content-Type: application/json" \
  -d '{
    "company_id": "your-company-id",
    "customer_id": "customer-id",
    "line_items": [
      {
        "product_id": "product-id",
        "quantity": 5,
        "unit_price": 100,
        "total_amount": 500
      }
    ]
  }'
```

### 5. Get Performance Report

```bash
curl "http://localhost:3000/api/schemes/performance?company_id=your-company-id&period_start=2024-01-01&period_end=2024-12-31&report_type=summary"
```

---

## 📊 Common Use Cases

### Use Case 1: Volume-Based Pricing

Create a scheme that gives discounts based on quantity:

```json
{
  "scheme_type": "volume_slab",
  "rules": {
    "volume_slabs": [
      {
        "min_quantity": 10,
        "max_quantity": 49,
        "discount_percentage": 5
      },
      {
        "min_quantity": 50,
        "max_quantity": 99,
        "discount_percentage": 10
      },
      {
        "min_quantity": 100,
        "discount_percentage": 15
      }
    ]
  }
}
```

### Use Case 2: Buy X Get Y Free

Create a "Buy 2 Get 1 Free" scheme:

```json
{
  "scheme_type": "buy_x_get_y",
  "rules": {
    "buy_quantity": 2,
    "get_quantity": 1,
    "get_product_id": "same-product-id"
  }
}
```

### Use Case 3: Customer-Specific Pricing

Set different prices for different customer types:

```json
{
  "applicable_customer_types": ["wholesale", "distributor"],
  "scheme_type": "percentage",
  "rules": {
    "percentage": 15
  }
}
```

---

## 🔍 Testing Checklist

- [ ] Create a price list
- [ ] Add product prices to the price list
- [ ] Create a percentage discount scheme
- [ ] Create a volume-based scheme
- [ ] Apply schemes to test order
- [ ] Validate scheme before applying
- [ ] Record scheme utilization
- [ ] Generate performance report
- [ ] Check expiring schemes
- [ ] Compare multiple schemes

---

## 🐛 Common Issues & Solutions

### Issue: "company_id is required"
**Solution:** Always include `company_id` in query parameters or request body.

### Issue: "Scheme code already exists"
**Solution:** Use a unique code for each scheme or update the existing scheme.

### Issue: "Price must be a positive number"
**Solution:** Ensure all price values are >= 0.

### Issue: "end_date must be after start_date"
**Solution:** Check date formats (YYYY-MM-DD) and ensure logical date ranges.

---

## 📖 Full Documentation

For complete API documentation, see [README.md](./README.md)

---

## 🎯 Next Steps

1. Explore the [full API documentation](./README.md)
2. Check out the [service layer documentation](../../../lib/services/pricing-engine.ts)
3. Review the [database schema](../../../sql/production_readiness_migration.sql)
4. Test with your own data
5. Integrate with your UI components

---

## 💬 Need Help?

- Check the [README.md](./README.md) for detailed documentation
- Review the [completion summary](../../../.kiro/specs/production-readiness/TASK_1.8_COMPLETION_SUMMARY.md)
- Look at the service layer code for implementation details
