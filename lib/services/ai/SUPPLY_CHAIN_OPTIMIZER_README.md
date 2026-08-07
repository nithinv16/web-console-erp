# Supply Chain Optimizer Service

## Overview

The Supply Chain Optimizer is an AI-powered service designed specifically for Indian MSMEs (retailers, wholesalers, distributors, and local manufacturers) to optimize their supply chain operations. It provides intelligent supplier scoring, delivery delay prediction, route optimization, and working capital forecasting.

## Features

### 1. Supplier Performance Tracking & Scoring (Requirements 4.1, 4.2)

**Comprehensive Supplier Metrics:**
- On-time delivery rate (%)
- Quality score based on returns and complaints
- Price competitiveness analysis
- Payment terms evaluation
- Average lead time tracking
- Overall reliability score (0-100)

**Supplier Recommendations:**
- Multi-criteria scoring (price, reliability, quality, payment terms)
- Risk level assessment (low/medium/high)
- Cost and delivery estimates
- Reasoning for recommendations

**Performance Tracking:**
- Historical performance comparison
- Trend analysis (improving/stable/declining)
- Actionable insights and alerts

### 2. Delivery Delay Prediction (Requirement 4.3)

**Predictive Analytics:**
- ML-based delay probability calculation
- Estimated delay in days
- Confidence scoring

**Delay Factors Analyzed:**
- Supplier historical performance
- Seasonal impacts (monsoon, festivals)
- Location and distance considerations
- Order size and complexity
- Current logistics conditions

**Proactive Alerts:**
- Automatic alerts for high-risk orders (>60% delay probability)
- Batch prediction for multiple orders
- High-risk order identification

### 3. Route Optimization (Requirement 4.4)

**Indian Road Conditions:**
- Distance calculation between major cities
- State border crossing identification
- Road condition assessment
- Toll point estimation

**Cost Optimization:**
- Toll charges calculation
- Fuel cost estimation
- Driver cost calculation
- Vehicle type recommendations

**Multi-Delivery Planning:**
- Route sequencing by priority
- Total distance, time, and cost calculation
- Savings estimation (15% average)

**Route Alternatives:**
- Fastest route option
- Cheapest route option
- Recommended balanced route

### 4. Working Capital Forecasting (Requirements 4.5, 8.1, 8.2)

**90-Day Cash Flow Forecast:**
- Daily inflow predictions (receivables, sales)
- Daily outflow predictions (payables, expenses)
- Net cash flow calculation
- Closing balance tracking
- Shortfall risk assessment

**Cash Shortfall Identification:**
- Threshold-based alerts
- Critical date identification
- Total shortfall calculation
- Comprehensive recommendations

**Financing Options:**
- Working capital loans
- Invoice discounting
- Supplier credit extension
- Bank overdraft facilities
- Interest rate comparison

**Working Capital Metrics:**
- Days Sales Outstanding (DSO)
- Days Payable Outstanding (DPO)
- Inventory turnover ratio
- Cash conversion cycle
- Working capital ratio
- Actionable insights

## Usage Examples

### Supplier Scoring

```typescript
import { supplyChainOptimizer } from '@/lib/services/ai/supply-chain-optimizer';

// Calculate supplier performance
const performance = await supplyChainOptimizer.calculateSupplierPerformance('SUP001');
console.log(`Reliability Score: ${performance.reliabilityScore}`);
console.log(`On-time Delivery: ${performance.onTimeDeliveryRate}%`);

// Get supplier recommendations for a product
const recommendations = await supplyChainOptimizer.recommendSupplier(
  'PROD123',
  100, // quantity
  { priceWeight: 0.5, reliabilityWeight: 0.3 } // custom criteria
);

recommendations.forEach(rec => {
  console.log(`${rec.supplier.supplierName}: Score ${rec.score}`);
  console.log(`Reasoning: ${rec.reasoning}`);
  console.log(`Risk Level: ${rec.riskLevel}`);
});

// Track supplier performance over time
const tracking = await supplyChainOptimizer.trackSupplierPerformance('SUP001', 'quarter');
console.log(`Trend: ${tracking.trend}`);
tracking.insights.forEach(insight => console.log(`- ${insight}`));
```

### Delivery Delay Prediction

```typescript
// Predict delay for a purchase order
const prediction = await supplyChainOptimizer.predictDeliveryDelay('PO12345');
console.log(`Delay Probability: ${(prediction.delayProbability * 100).toFixed(1)}%`);
console.log(`Estimated Delay: ${prediction.estimatedDelay} days`);
console.log(`Expected Delivery: ${prediction.expectedDeliveryDate.toDateString()}`);

prediction.factors.forEach(factor => {
  console.log(`${factor.factor} (${factor.impact}): ${factor.description}`);
});

// Get all high-risk orders
const highRiskOrders = await supplyChainOptimizer.getHighRiskOrders(0.6);
console.log(`Found ${highRiskOrders.length} high-risk orders`);
```

### Route Optimization

```typescript
// Optimize a single route
const route = await supplyChainOptimizer.optimizeDeliveryRoute(
  'Mumbai',
  'Delhi',
  'truck'
);

console.log(`Distance: ${route.distance} km`);
console.log(`Estimated Time: ${route.estimatedTime} hours`);
console.log(`Total Cost: ₹${route.cost}`);
console.log(`Toll Charges: ₹${route.tollCharges}`);
console.log(`States Crossed: ${route.statesCrossed.join(', ')}`);
console.log(`Recommended Vehicle: ${route.recommendedVehicleType}`);

// Optimize multiple deliveries
const multiRoute = await supplyChainOptimizer.optimizeMultipleDeliveries([
  { origin: 'Mumbai', destination: 'Pune', priority: 1 },
  { origin: 'Mumbai', destination: 'Bangalore', priority: 2 },
  { origin: 'Mumbai', destination: 'Chennai', priority: 3 }
]);

console.log(`Total Distance: ${multiRoute.totalDistance} km`);
console.log(`Total Time: ${multiRoute.totalTime} hours`);
console.log(`Total Cost: ₹${multiRoute.totalCost}`);
console.log(`Potential Savings: ₹${multiRoute.savings}`);

// Get route alternatives
const alternatives = await supplyChainOptimizer.getRouteAlternatives('Mumbai', 'Delhi');
console.log('Fastest:', alternatives.fastest.estimatedTime, 'hours');
console.log('Cheapest:', alternatives.cheapest.cost, 'INR');
console.log('Recommended:', alternatives.recommended.cost, 'INR');
```

### Working Capital Forecasting

```typescript
// Generate 90-day cash flow forecast
const forecasts = await supplyChainOptimizer.generateCashFlowForecast(90);

forecasts.slice(0, 7).forEach(forecast => {
  console.log(`${forecast.date.toDateString()}`);
  console.log(`  Inflow: ₹${forecast.expectedInflow}`);
  console.log(`  Outflow: ₹${forecast.expectedOutflow}`);
  console.log(`  Balance: ₹${forecast.closingBalance}`);
  console.log(`  Risk: ${(forecast.shortfallRisk * 100).toFixed(0)}%`);
  
  if (forecast.recommendations.length > 0) {
    console.log('  Recommendations:');
    forecast.recommendations.forEach(rec => console.log(`    - ${rec}`));
  }
});

// Identify cash shortfalls
const shortfalls = await supplyChainOptimizer.identifyCashShortfalls(50000);

if (shortfalls.shortfalls.length > 0) {
  console.log(`Total Shortfall: ₹${shortfalls.totalShortfall}`);
  console.log(`Critical Date: ${shortfalls.criticalDate.toDateString()}`);
  console.log('Recommendations:');
  shortfalls.recommendations.forEach(rec => console.log(`- ${rec}`));
}

// Get financing options
const financingOptions = await supplyChainOptimizer.suggestFinancingOptions(200000);

financingOptions.forEach(option => {
  console.log(`${option.type}: ${option.provider}`);
  console.log(`  Amount: ₹${option.amount}`);
  console.log(`  Interest Rate: ${option.interestRate}% p.a.`);
  console.log(`  Tenure: ${option.tenure} months`);
  console.log(`  Processing Fee: ₹${option.processingFee}`);
  console.log(`  ${option.description}`);
});

// Calculate working capital metrics
const metrics = await supplyChainOptimizer.calculateWorkingCapitalMetrics();

console.log(`Days Sales Outstanding (DSO): ${metrics.dso.toFixed(0)} days`);
console.log(`Days Payable Outstanding (DPO): ${metrics.dpo.toFixed(0)} days`);
console.log(`Inventory Turnover: ${metrics.inventoryTurnover.toFixed(1)}x per year`);
console.log(`Cash Conversion Cycle: ${metrics.cashConversionCycle.toFixed(0)} days`);
console.log(`Working Capital Ratio: ${metrics.workingCapitalRatio.toFixed(2)}`);

console.log('\nInsights:');
metrics.insights.forEach(insight => console.log(`- ${insight}`));
```

## Key Algorithms

### Supplier Reliability Score

```
Reliability Score = 
  (On-time Delivery Rate × 0.40) +
  (Quality Score × 0.35) +
  (Lead Time Score × 0.15) +
  (Experience Score × 0.10)
```

Where:
- Lead Time Score = max(0, 100 - (avgLeadTime / 30) × 100)
- Experience Score = min(100, (totalOrders / 50) × 100)

### Supplier Recommendation Score

```
Recommendation Score = 
  (Price Competitiveness × priceWeight) +
  (Reliability Score × reliabilityWeight) +
  (Quality Score × qualityWeight) +
  (Payment Terms Score × paymentTermsWeight)
```

Default weights: 40% price, 30% reliability, 20% quality, 10% payment terms

### Delay Probability Calculation

Factors considered:
1. Supplier History (30% weight if on-time rate < 80%)
2. Seasonal Risk (up to 50% for festivals/monsoon)
3. Location Risk (up to 60% for remote interstate)
4. Order Complexity (15% for large/complex orders)
5. Logistics Conditions (up to 50% for adverse conditions)

### Route Cost Calculation

```
Total Cost = Toll Charges + Fuel Cost + Driver Cost

Toll Charges = (distance / 125) × avgTollPerPoint × interstateFactor
Fuel Cost = (distance / fuelEfficiency) × fuelPrice
Driver Cost = hours × (₹500 / 8)
```

### Cash Conversion Cycle

```
Cash Conversion Cycle = DSO + DIO - DPO

Where:
DSO = Average Receivables / Daily Sales
DIO = 365 / Inventory Turnover
DPO = Average Payables / Daily COGS
```

## Indian Market Considerations

### Seasonal Factors
- **Monsoon (June-September)**: 40% delay risk, +3 days
- **Festival Season (October-November)**: 50% delay risk, +4 days
- **Year-end (December)**: 30% delay risk, +2 days

### Location Factors
- **Interstate**: 30% delay risk, +2 days
- **Remote locations**: 40% delay risk, +3 days
- **Remote + Interstate**: 60% delay risk, +5 days

### Vehicle Types
- **Two-wheeler**: < 50 km, 40 km/l
- **Three-wheeler**: 50-150 km, 25 km/l
- **LCV (Light Commercial Vehicle)**: 150-500 km, 12 km/l
- **Truck**: > 500 km or interstate, 6 km/l

### Toll Rates (per km)
- Two-wheeler: ₹0.50
- Three-wheeler: ₹0.80
- LCV: ₹1.50
- Truck: ₹2.50

## Integration Points

### Database Tables Required
- `suppliers` - Supplier master data
- `purchase_orders` - Purchase order details
- `supplier_orders` - Order history with delivery tracking
- `invoices` - Sales invoices for receivables
- `payments` - Payment records
- `inventory` - Inventory levels and values
- `expenses` - Operating expenses

### External APIs (Future Integration)
- Google Maps API for accurate distance calculation
- Weather API for logistics condition assessment
- GST Portal for supplier validation
- Banking APIs for real-time balance updates

## Performance Considerations

### Caching
- Route optimizations cached for 7 days
- Supplier performance cached until next calculation
- City distance matrix pre-loaded

### Batch Processing
- Multiple delivery predictions processed in parallel
- Bulk supplier scoring for periodic reports

### Alerts
- Automatic alerts for delay probability > 60%
- Cash flow alerts for shortfall risk > 60%
- Daily summary of high-risk orders

## Future Enhancements

1. **Machine Learning Models**
   - Train LSTM models on historical delivery data
   - Implement Random Forest for supplier scoring
   - Use Prophet for advanced cash flow forecasting

2. **Real-time Integration**
   - GPS tracking for delivery vehicles
   - Real-time traffic and weather data
   - Live supplier performance updates

3. **Advanced Analytics**
   - Supplier clustering and segmentation
   - Predictive maintenance for vehicles
   - Dynamic pricing based on logistics costs

4. **Automation**
   - Auto-generate purchase orders for optimal suppliers
   - Automated payment scheduling
   - Smart contract execution with suppliers

## Support

For issues or questions:
- Check the main AI services documentation
- Review the base AI service implementation
- Contact the development team

## Related Services

- `inventory-intelligence.ts` - Demand forecasting and inventory optimization
- `gst-engine.ts` - GST compliance for supplier transactions
- `working-capital-ai.ts` - Detailed working capital management (future)
- `business-intelligence.ts` - Overall business insights

## License

Internal use only - Part of the ERP system for Indian MSMEs
