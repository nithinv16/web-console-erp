# Business Intelligence Insights

## Overview

The Business Intelligence service provides actionable insights to help business owners make data-driven decisions. It analyzes sales, inventory, and customer data to identify opportunities and risks.

**Requirements:** 16.9

## Features

### 1. Top Customers Analysis

Identifies and ranks customers by:
- **Total Revenue**: Lifetime value of each customer
- **Order Count**: Number of orders placed
- **Average Order Value**: Revenue per order
- **Profit Margin**: Profitability of customer relationship
- **Growth Rate**: Trend in customer spending
- **Customer Segmentation**: Platinum, Gold, Silver, Bronze tiers

**Use Cases:**
- Identify VIP customers for special treatment
- Focus sales efforts on high-value customers
- Detect declining customers for retention campaigns
- Segment customers for targeted marketing

### 2. Slow-Moving Products

Identifies products with low turnover:
- **Days Since Last Sale**: Time since product was last sold
- **Turnover Rate**: Sales velocity (units sold / stock on hand)
- **Stock Value**: Capital tied up in inventory
- **Recommended Actions**:
  - **Discount**: Apply promotional pricing (60-90 days)
  - **Bundle**: Combine with fast-moving products (90-120 days)
  - **Clearance**: Deep discount to clear stock (120-180 days)
  - **Discontinue**: Stop ordering, liquidate remaining stock (180+ days)

**Use Cases:**
- Free up working capital tied in dead stock
- Prevent inventory obsolescence
- Optimize warehouse space
- Improve cash flow

### 3. Category Profitability

Analyzes profitability by product category:
- **Revenue & Cost**: Total sales and cost of goods sold
- **Gross Profit**: Revenue minus cost
- **Profit Margin**: Percentage profitability
- **Product Count**: Number of products in category
- **Sales Volume**: Units sold
- **Trend**: Increasing, stable, or decreasing

**Use Cases:**
- Focus on high-margin categories
- Identify underperforming categories
- Optimize product mix
- Make informed pricing decisions

## API Endpoints

### Get All Insights
```typescript
GET /api/reports/insights?companyId={id}&startDate={date}&endDate={date}

Response:
{
  "success": true,
  "data": {
    "topCustomers": [...],
    "slowMovingProducts": [...],
    "categoryProfitability": [...],
    "summary": {
      "totalRevenue": 5000000,
      "totalProfit": 1250000,
      "averageMargin": 25,
      "topCategory": "Electronics",
      "topCustomer": "ABC Corp",
      "slowMovingCount": 15
    }
  }
}
```

### Get Top Customers
```typescript
GET /api/reports/insights/customers?companyId={id}&limit=10

Response:
{
  "success": true,
  "data": [
    {
      "customerId": "uuid",
      "customerName": "ABC Corp",
      "totalRevenue": 1500000,
      "orderCount": 45,
      "averageOrderValue": 33333,
      "lastOrderDate": "2024-01-15",
      "profitMargin": 28.5,
      "growthRate": 15.2,
      "segment": "platinum"
    }
  ]
}
```

### Get Slow-Moving Products
```typescript
GET /api/reports/insights/slow-moving?companyId={id}&limit=20

Response:
{
  "success": true,
  "data": [
    {
      "productId": "uuid",
      "productName": "Widget XYZ",
      "category": "Hardware",
      "currentStock": 150,
      "stockValue": 75000,
      "lastSaleDate": "2023-10-15",
      "daysSinceLastSale": 95,
      "turnoverRate": 0.3,
      "recommendedAction": "bundle"
    }
  ]
}
```

### Get Category Profitability
```typescript
GET /api/reports/insights/profitability?companyId={id}

Response:
{
  "success": true,
  "data": [
    {
      "categoryId": "uuid",
      "categoryName": "Electronics",
      "totalRevenue": 2500000,
      "totalCost": 1750000,
      "grossProfit": 750000,
      "profitMargin": 30,
      "productCount": 45,
      "salesVolume": 1250,
      "averagePrice": 2000,
      "trend": "increasing"
    }
  ]
}
```

## Usage Example

```typescript
import { businessIntelligenceService } from '@/lib/services/reports/business-intelligence'

// Get comprehensive insights
const insights = await businessIntelligenceService.getBusinessInsights({
  companyId: 'company-uuid',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-03-31'),
  limit: 10,
})

// Get only top customers
const topCustomers = await businessIntelligenceService.getTopCustomers({
  companyId: 'company-uuid',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-03-31'),
  limit: 10,
})

// Get slow-moving products for specific category
const slowMoving = await businessIntelligenceService.getSlowMovingProducts({
  companyId: 'company-uuid',
  categoryId: 'category-uuid',
  limit: 20,
})

// Get category profitability
const profitability = await businessIntelligenceService.getCategoryProfitability({
  companyId: 'company-uuid',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2024-03-31'),
})
```

## UI Component

The `BusinessInsights` component provides a tabbed interface to view all insights:

```tsx
import BusinessInsights from '@/components/reports/BusinessInsights'

<BusinessInsights
  companyId="company-uuid"
  startDate={new Date('2024-01-01')}
  endDate={new Date('2024-03-31')}
/>
```

## Customer Segmentation

Customers are automatically segmented based on revenue:

| Segment | Revenue Threshold | Benefits |
|---------|------------------|----------|
| Platinum | > ₹10,00,000 | VIP treatment, dedicated account manager |
| Gold | > ₹5,00,000 | Priority support, special discounts |
| Silver | > ₹1,00,000 | Standard benefits |
| Bronze | < ₹1,00,000 | Basic service |

## Slow-Moving Product Actions

| Action | Trigger | Strategy |
|--------|---------|----------|
| Discount | 60-90 days | 10-20% off to stimulate sales |
| Bundle | 90-120 days | Combine with fast-movers |
| Clearance | 120-180 days | 30-50% off to clear stock |
| Discontinue | 180+ days | Stop ordering, liquidate |

## Performance Considerations

- **Caching**: Results are cached for 5 minutes to reduce database load
- **Pagination**: Large result sets are paginated
- **Async Processing**: Heavy calculations run asynchronously
- **Indexing**: Database indexes on key fields (customer_id, product_id, created_at)

## Future Enhancements

1. **Predictive Analytics**: Forecast future trends using ML
2. **Customer Lifetime Value**: Predict CLV for each customer
3. **Churn Prediction**: Identify customers at risk of leaving
4. **Product Recommendations**: Suggest products to customers
5. **Price Optimization**: Recommend optimal pricing
6. **Inventory Optimization**: Suggest optimal stock levels
7. **Seasonal Analysis**: Identify seasonal patterns
8. **Competitor Analysis**: Compare with industry benchmarks

## Related Features

- **Report Library** (Task 16.1): Pre-built reports
- **Report Filtering** (Task 16.2): Advanced filtering
- **Trend Analysis** (Task 16.7): Historical comparisons
- **Scheduled Reports** (Task 16.8): Automated delivery

## Support

For questions or issues, contact the development team or refer to the main documentation.
