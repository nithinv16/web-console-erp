# Inventory Analytics Service

## Overview

The `InventoryAnalyticsService` provides comprehensive inventory analytics capabilities including stock turnover analysis, ABC classification, slow-moving stock identification, inventory aging, and valuation trends.

## Service Architecture

```typescript
class InventoryAnalyticsService {
  constructor(supabase: SupabaseClient)
  
  // Core Analytics Methods
  getStockTurnoverAnalysis(companyId, warehouseId?, periodDays?)
  getABCAnalysis(companyId, warehouseId?, periodDays?)
  getSlowMovingStock(companyId, warehouseId?, slowMovingDays?)
  getInventoryAging(companyId, warehouseId?)
  getValuationTrends(companyId, warehouseId?, months?)
  getAnalyticsSummary(companyId, warehouseId?)
}
```

## Methods

### 1. getStockTurnoverAnalysis()

Calculates stock turnover metrics for all products.

**Parameters:**
- `companyId` (string): Company identifier
- `warehouseId` (string, optional): Filter by warehouse
- `periodDays` (number, optional): Analysis period in days (default: 90)

**Returns:**
```typescript
StockTurnoverMetrics[] {
  product_id: string
  product_name: string
  sku: string
  current_stock: number
  average_stock: number
  units_sold: number
  turnover_ratio: number
  days_to_sell: number
  category: 'fast' | 'medium' | 'slow' | 'dead'
}
```

**Calculation Logic:**
```typescript
turnover_ratio = units_sold / average_stock
days_to_sell = period_days / turnover_ratio

Categories:
- fast: days_to_sell <= 30
- medium: days_to_sell <= 90
- slow: days_to_sell <= 180
- dead: days_to_sell > 180
```

**Example Usage:**
```typescript
const analyticsService = new InventoryAnalyticsService(supabase)
const turnoverMetrics = await analyticsService.getStockTurnoverAnalysis(
  'company-123',
  'warehouse-456',
  90
)

// Find fast-moving products
const fastMoving = turnoverMetrics.filter(m => m.category === 'fast')

// Find products with low turnover
const lowTurnover = turnoverMetrics.filter(m => m.turnover_ratio < 1)
```

### 2. getABCAnalysis()

Performs ABC analysis based on annual consumption value.

**Parameters:**
- `companyId` (string): Company identifier
- `warehouseId` (string, optional): Filter by warehouse
- `periodDays` (number, optional): Analysis period (default: 365)

**Returns:**
```typescript
{
  items: ABCAnalysisItem[] {
    product_id: string
    product_name: string
    sku: string
    annual_consumption_value: number
    percentage_of_total: number
    cumulative_percentage: number
    abc_category: 'A' | 'B' | 'C'
    quantity: number
    unit_cost: number
  }
  summary: ABCCategorySummary[] {
    category: 'A' | 'B' | 'C'
    product_count: number
    total_value: number
    percentage_of_value: number
    percentage_of_items: number
  }
}
```

**Classification Rules:**
- **Category A**: Cumulative % 0-80% (high value)
- **Category B**: Cumulative % 80-95% (medium value)
- **Category C**: Cumulative % 95-100% (low value)

**Example Usage:**
```typescript
const { items, summary } = await analyticsService.getABCAnalysis('company-123')

// Get A-category items (high value)
const aItems = items.filter(item => item.abc_category === 'A')

// Check if ABC distribution is healthy
const aPercentage = summary.find(s => s.category === 'A')?.percentage_of_value
if (aPercentage < 70 || aPercentage > 85) {
  console.log('ABC distribution may need review')
}
```

### 3. getSlowMovingStock()

Identifies slow-moving and dead stock items.

**Parameters:**
- `companyId` (string): Company identifier
- `warehouseId` (string, optional): Filter by warehouse
- `slowMovingDays` (number, optional): Threshold in days (default: 90)

**Returns:**
```typescript
SlowMovingStock[] {
  product_id: string
  product_name: string
  sku: string
  quantity: number
  value: number
  last_sale_date: string | null
  days_since_last_sale: number
  turnover_ratio: number
  recommendation: string
}
```

**Recommendations:**
- **180+ days**: "Consider liquidation or write-off"
- **120-180 days**: "Offer discount or promotion"
- **90-120 days**: "Monitor closely"

**Example Usage:**
```typescript
const slowMoving = await analyticsService.getSlowMovingStock('company-123', undefined, 90)

// Calculate total value at risk
const totalAtRisk = slowMoving.reduce((sum, item) => sum + item.value, 0)

// Get items requiring immediate action
const criticalItems = slowMoving.filter(item => item.days_since_last_sale > 180)
```

### 4. getInventoryAging()

Analyzes inventory age distribution.

**Parameters:**
- `companyId` (string): Company identifier
- `warehouseId` (string, optional): Filter by warehouse

**Returns:**
```typescript
{
  buckets: InventoryAgingBucket[] {
    bucket: string
    days_range: string
    quantity: number
    value: number
    percentage: number
    product_count: number
  }
  products: AgingProduct[] {
    product_id: string
    product_name: string
    sku: string
    batch_number?: string
    receipt_date: string
    age_days: number
    quantity: number
    value: number
    aging_bucket: string
  }
}
```

**Aging Buckets:**
- 0-30 days
- 31-60 days
- 61-90 days
- 91-180 days
- 180+ days

**Example Usage:**
```typescript
const { buckets, products } = await analyticsService.getInventoryAging('company-123')

// Check for excessive aging
const oldInventory = buckets.find(b => b.bucket === '180+ days')
if (oldInventory && oldInventory.percentage > 10) {
  console.log('Warning: Over 10% of inventory is aged 180+ days')
}

// Get oldest items
const oldestItems = products.slice(0, 10)
```

### 5. getValuationTrends()

Tracks inventory valuation over time.

**Parameters:**
- `companyId` (string): Company identifier
- `warehouseId` (string, optional): Filter by warehouse
- `months` (number, optional): Number of months (default: 6)

**Returns:**
```typescript
ValuationTrend[] {
  date: string
  total_value: number
  total_quantity: number
  average_cost: number
  change_percentage: number
}
```

**Example Usage:**
```typescript
const trends = await analyticsService.getValuationTrends('company-123', undefined, 6)

// Check for significant changes
const significantChanges = trends.filter(t => Math.abs(t.change_percentage) > 10)

// Calculate average monthly growth
const avgGrowth = trends.reduce((sum, t) => sum + t.change_percentage, 0) / trends.length
```

### 6. getAnalyticsSummary()

Provides a comprehensive analytics summary.

**Parameters:**
- `companyId` (string): Company identifier
- `warehouseId` (string, optional): Filter by warehouse

**Returns:**
```typescript
InventoryAnalyticsSummary {
  total_products: number
  total_value: number
  average_turnover: number
  slow_moving_count: number
  dead_stock_count: number
  aging_over_90_days_value: number
  abc_a_percentage: number
  abc_b_percentage: number
  abc_c_percentage: number
}
```

**Example Usage:**
```typescript
const summary = await analyticsService.getAnalyticsSummary('company-123')

// Check overall health
if (summary.average_turnover < 2) {
  console.log('Low average turnover - review inventory policies')
}

if (summary.dead_stock_count > summary.total_products * 0.1) {
  console.log('High dead stock percentage - consider liquidation')
}
```

## Performance Considerations

### Optimization Tips

1. **Use Warehouse Filtering**: Filter by specific warehouse to reduce data volume
2. **Adjust Period**: Use shorter periods for faster calculations
3. **Batch Processing**: For large inventories, consider processing in batches
4. **Caching**: Cache results for frequently accessed analytics

### Database Indexes

Ensure these indexes exist for optimal performance:

```sql
CREATE INDEX idx_inventory_transactions_company_product 
  ON inventory_transactions(company_id, product_id, transaction_type);

CREATE INDEX idx_inventory_transactions_created 
  ON inventory_transactions(created_at);

CREATE INDEX idx_current_inventory_company_warehouse 
  ON current_inventory(company_id, warehouse_id);
```

## Error Handling

```typescript
try {
  const turnover = await analyticsService.getStockTurnoverAnalysis(companyId)
} catch (error) {
  if (error.code === 'PGRST116') {
    // No data found
    console.log('No inventory data available')
  } else {
    // Other errors
    console.error('Analytics error:', error.message)
  }
}
```

## Integration Examples

### Dashboard Integration

```typescript
// Load all analytics for dashboard
const loadDashboard = async (companyId: string, warehouseId?: string) => {
  const analyticsService = new InventoryAnalyticsService(supabase)
  
  const [summary, turnover, abc, slowMoving, aging, trends] = await Promise.all([
    analyticsService.getAnalyticsSummary(companyId, warehouseId),
    analyticsService.getStockTurnoverAnalysis(companyId, warehouseId, 90),
    analyticsService.getABCAnalysis(companyId, warehouseId),
    analyticsService.getSlowMovingStock(companyId, warehouseId),
    analyticsService.getInventoryAging(companyId, warehouseId),
    analyticsService.getValuationTrends(companyId, warehouseId, 6),
  ])
  
  return { summary, turnover, abc, slowMoving, aging, trends }
}
```

### Automated Alerts

```typescript
// Check for inventory issues and send alerts
const checkInventoryHealth = async (companyId: string) => {
  const analyticsService = new InventoryAnalyticsService(supabase)
  const summary = await analyticsService.getAnalyticsSummary(companyId)
  
  const alerts = []
  
  if (summary.average_turnover < 1) {
    alerts.push({
      type: 'warning',
      message: 'Low average turnover detected',
      value: summary.average_turnover,
    })
  }
  
  if (summary.dead_stock_count > 0) {
    alerts.push({
      type: 'error',
      message: `${summary.dead_stock_count} dead stock items found`,
      value: summary.dead_stock_count,
    })
  }
  
  if (summary.aging_over_90_days_value > summary.total_value * 0.1) {
    alerts.push({
      type: 'warning',
      message: 'Over 10% of inventory aged 90+ days',
      value: summary.aging_over_90_days_value,
    })
  }
  
  return alerts
}
```

### Export to Excel

```typescript
// Export analytics to Excel
const exportAnalytics = async (companyId: string) => {
  const analyticsService = new InventoryAnalyticsService(supabase)
  
  const [turnover, abc, slowMoving] = await Promise.all([
    analyticsService.getStockTurnoverAnalysis(companyId),
    analyticsService.getABCAnalysis(companyId),
    analyticsService.getSlowMovingStock(companyId),
  ])
  
  // Convert to Excel format
  const workbook = {
    sheets: [
      { name: 'Turnover', data: turnover },
      { name: 'ABC Analysis', data: abc.items },
      { name: 'Slow Moving', data: slowMoving },
    ],
  }
  
  return workbook
}
```

## Testing

```typescript
// Example test
describe('InventoryAnalyticsService', () => {
  it('should calculate turnover correctly', async () => {
    const service = new InventoryAnalyticsService(supabase)
    const metrics = await service.getStockTurnoverAnalysis('test-company')
    
    expect(metrics).toBeDefined()
    expect(metrics.length).toBeGreaterThan(0)
    expect(metrics[0]).toHaveProperty('turnover_ratio')
    expect(metrics[0]).toHaveProperty('category')
  })
  
  it('should classify ABC categories correctly', async () => {
    const service = new InventoryAnalyticsService(supabase)
    const { items, summary } = await service.getABCAnalysis('test-company')
    
    const aItems = items.filter(i => i.abc_category === 'A')
    const aSummary = summary.find(s => s.category === 'A')
    
    expect(aSummary?.percentage_of_value).toBeGreaterThan(70)
    expect(aSummary?.percentage_of_value).toBeLessThan(85)
  })
})
```

## Related Services

- **InventoryService**: Core inventory operations
- **ProductService**: Product management
- **WarehouseService**: Warehouse operations
- **ReorderService**: Reorder point management

## Future Enhancements

1. **Predictive Analytics**: Forecast future turnover and demand
2. **Seasonal Analysis**: Identify seasonal patterns
3. **Supplier Performance**: Link to supplier metrics
4. **Cost Analysis**: Detailed cost breakdown by category
5. **Benchmarking**: Compare against industry standards
6. **Machine Learning**: Automated category optimization
