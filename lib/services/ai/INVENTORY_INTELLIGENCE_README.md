# Inventory Intelligence Service

AI-powered inventory management system designed specifically for Indian retailers, wholesalers, distributors, and local manufacturers (MSMEs).

## Features

### 1. Demand Forecasting (Requirements 1.1, 1.2, 1.3, 11.1)
- **Time-series forecasting** using weighted moving averages and trend analysis
- **Indian festival awareness** - Automatically adjusts forecasts for major festivals:
  - Diwali, Holi, Eid, Pongal, Onam, Durga Puja, Christmas, and more
  - Regional festival support with demand multipliers
  - Preparation period consideration (15 days before Diwali, etc.)
- **Seasonal pattern detection** - Identifies summer, winter, monsoon, and festival-driven patterns
- **Minimum 60 days** of historical data required for accurate forecasting
- **Confidence scoring** based on data quality, sample size, and seasonality

### 2. Indian Festival Calendar Integration (Requirement 1.3)
- Comprehensive calendar of major Indian festivals (2024-2025)
- Regional variations (North, South, East, West)
- Category-specific demand multipliers
- Automatic preparation period calculation

### 3. Reorder Point Optimization (Requirements 1.4, 1.5)
- **Economic Order Quantity (EOQ)** calculation using Wilson formula
- **Dynamic reorder points** based on lead time and demand variability
- **Safety stock** calculation for 95% service level
- Considers ordering costs, holding costs, and lead times

### 4. Slow-Moving Stock Identification (Requirement 1.6)
- Identifies products with >60 days of stock
- Calculates inventory turnover ratios
- Provides actionable recommendations:
  - **Clearance sale** (60-120 days of stock) - 10% discount
  - **Bundle offer** (120-180 days of stock) - 20% discount
  - **Return to supplier** (>180 days of stock) - 30% discount
  - **Discontinue** (no sales in 90 days) - 50% discount
- Prioritizes by value at cost

### 5. Multi-Warehouse Stock Distribution (Requirement 1.7)
- Optimizes stock allocation across multiple warehouses
- Identifies critical shortages (<7 days of stock)
- Recommends transfers from excess inventory locations
- Balances stock levels based on regional demand patterns

## Usage

```typescript
import { inventoryIntelligence } from '@/lib/services/ai/inventory-intelligence';

// Generate demand forecast
const forecast = await inventoryIntelligence.generateDemandForecast(
  'product-id',
  30, // days
  'company-id',
  'user-id'
);

console.log(`Forecasted demand: ${forecast.forecastedDemand} units`);
console.log(`Confidence: ${forecast.confidence * 100}%`);
console.log(`Recommended order: ${forecast.recommendedOrderQty} units`);
console.log(`Reorder by: ${forecast.reorderDate.toLocaleDateString()}`);

// Calculate Economic Order Quantity
const eoq = await inventoryIntelligence.calculateEOQ(
  'product-id',
  'company-id',
  'user-id'
);

console.log(`EOQ: ${eoq.economicOrderQuantity} units`);
console.log(`Reorder point: ${eoq.reorderPoint} units`);
console.log(`Safety stock: ${eoq.safetyStock} units`);

// Identify slow-moving stock
const slowMoving = await inventoryIntelligence.identifySlowMovingStock(
  'warehouse-id', // optional
  'company-id',
  'user-id'
);

slowMoving.forEach(product => {
  console.log(`${product.productName}: ${product.daysOfStock} days of stock`);
  console.log(`Recommendation: ${product.recommendation}`);
  console.log(`Suggested discount: ${product.suggestedDiscount}%`);
});

// Optimize stock distribution
const allocations = await inventoryIntelligence.optimizeStockDistribution(
  ['product-id-1', 'product-id-2'],
  'company-id',
  'user-id'
);

allocations.forEach(allocation => {
  console.log(`${allocation.warehouseName}: Transfer ${allocation.transferQuantity} units`);
  console.log(`Priority: ${allocation.priority}`);
  console.log(`Reasoning: ${allocation.reasoning}`);
});

// Predict stockout
const stockout = await inventoryIntelligence.predictStockout(
  'product-id',
  'company-id',
  'user-id'
);

console.log(`Days until stockout: ${stockout.daysUntilStockout}`);
console.log(`Urgency: ${stockout.urgency}`);
console.log(`Probability: ${stockout.probability * 100}%`);
```

## Data Requirements

### Sales History
- Minimum 60 days for demand forecasting
- 365 days recommended for EOQ calculation
- Data from `sales_order_items` table with completed orders

### Product Data
- Product cost for holding cost calculation
- Ordering cost (defaults to ₹500 if not specified)
- Lead time in days (defaults to 7 days)

### Inventory Data
- Current stock levels from `inventory` table
- Warehouse information for multi-location optimization

## Algorithms

### Demand Forecasting
1. **Weighted Moving Average** - Recent data weighted more heavily
2. **Trend Analysis** - Linear regression to identify growth/decline
3. **Seasonal Adjustment** - Applies multipliers for peak/low months
4. **Festival Impact** - Adds demand boost for upcoming festivals

### EOQ Calculation
```
EOQ = √(2DS/H)
where:
D = Annual demand
S = Ordering cost per order
H = Holding cost per unit per year
```

### Reorder Point
```
ROP = (Daily Demand × Lead Time) + Safety Stock
Safety Stock = Z-score × σ × √Lead Time
```

### Inventory Turnover
```
Turnover = Total Sold / Average Stock
Days of Stock = Current Stock / Daily Sales Rate
```

## Festival Calendar

The service includes a comprehensive calendar of Indian festivals with:
- **National festivals**: Diwali, Holi, Eid, Christmas
- **Regional festivals**: Pongal (South), Onam (Kerala), Durga Puja (East)
- **Demand multipliers**: 1.4x to 2.5x based on festival significance
- **Affected categories**: Product categories impacted by each festival
- **Preparation periods**: 5-15 days before festival

## Performance

- **Caching**: Historical data cached per product/company/period
- **Batch operations**: Supports multiple products for distribution optimization
- **Fallback**: Rule-based forecasting when ML fails
- **Confidence scoring**: Transparent confidence levels for all predictions

## Error Handling

- Graceful degradation to rule-based methods
- Comprehensive error logging
- Audit trail for all predictions
- Retry logic with exponential backoff

## Future Enhancements

- Integration with Prophet model for advanced time-series forecasting
- Machine learning models for pattern recognition
- External data sources (weather, market trends)
- Real-time demand sensing
- Supplier lead time prediction
- Dynamic safety stock optimization

## Requirements Mapping

- **1.1**: Demand forecasting with 60+ days historical data
- **1.2**: Indian festival recognition and demand surge predictions
- **1.3**: Festival-specific multipliers and advance alerts
- **1.4**: Optimal order quantity recommendations
- **1.5**: Dynamic reorder point calculation
- **1.6**: Slow-moving and dead stock identification
- **1.7**: Multi-warehouse stock distribution optimization
- **11.1**: Automatic purchase order generation based on forecasts
