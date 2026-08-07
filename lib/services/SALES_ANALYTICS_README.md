# Sales Analytics Service Documentation

## Overview

The `SalesAnalyticsService` provides comprehensive analytics capabilities for sales performance analysis, including trends, forecasting, product performance, customer segmentation, and sales rep metrics.

**File:** `lib/services/sales-analytics.ts`  
**Requirements:** 11.2

## Service Methods

### 1. getSalesPipeline()
**Purpose:** Get sales pipeline breakdown by stage

**Parameters:**
- `companyId: string` - Company identifier
- `filters?: { start_date?, end_date?, warehouse_id? }` - Optional filters

**Returns:** `Promise<SalesPipelineStage[]>`
```typescript
interface SalesPipelineStage {
  stage: string
  count: number
  value: number
  percentage: number
}
```

**Usage:**
```typescript
const pipeline = await service.getSalesPipeline(companyId, {
  start_date: '2024-01-01',
  end_date: '2024-12-31'
})
```

### 2. getConversionMetrics()
**Purpose:** Calculate conversion rates between pipeline stages

**Parameters:**
- `companyId: string` - Company identifier
- `filters?: { start_date?, end_date? }` - Optional date filters

**Returns:** `Promise<ConversionMetrics>`
```typescript
interface ConversionMetrics {
  draft_to_confirmed: number
  confirmed_to_shipped: number
  shipped_to_delivered: number
  overall_conversion: number
}
```

**Usage:**
```typescript
const metrics = await service.getConversionMetrics(companyId, {
  start_date: '2024-01-01',
  end_date: '2024-12-31'
})
```

### 3. getSalesForecast()
**Purpose:** Generate sales forecast based on historical trends

**Parameters:**
- `companyId: string` - Company identifier
- `periods: number` - Number of periods to forecast (default: 6)

**Returns:** `Promise<SalesForecast[]>`
```typescript
interface SalesForecast {
  period: string
  forecasted_value: number
  actual_value: number
  variance: number
  variance_percentage: number
}
```

**Algorithm:**
1. Retrieves last 12 months of sales data
2. Groups by month
3. Calculates average monthly growth rate
4. Projects future periods using growth rate
5. Compares with actual values when available

**Usage:**
```typescript
const forecast = await service.getSalesForecast(companyId, 6)
```

### 4. getSalesRepPerformance()
**Purpose:** Get performance metrics for sales representatives

**Parameters:**
- `companyId: string` - Company identifier
- `filters?: { start_date?, end_date? }` - Optional date filters

**Returns:** `Promise<SalesRepPerformance[]>`
```typescript
interface SalesRepPerformance {
  rep_id: string
  rep_name: string
  total_orders: number
  total_value: number
  average_order_value: number
  conversion_rate: number
  orders_by_status: Record<string, number>
}
```

**Usage:**
```typescript
const performance = await service.getSalesRepPerformance(companyId, {
  start_date: '2024-01-01',
  end_date: '2024-12-31'
})
```

### 5. getSalesTrends()
**Purpose:** Get sales trends over time with configurable granularity

**Parameters:**
- `companyId: string` - Company identifier
- `filters?: { start_date?, end_date?, granularity? }` - Optional filters
  - `granularity: 'day' | 'week' | 'month'` - Time period grouping

**Returns:** `Promise<SalesTrend[]>`
```typescript
interface SalesTrend {
  date: string
  orders_count: number
  total_value: number
  average_order_value: number
}
```

**Usage:**
```typescript
const trends = await service.getSalesTrends(companyId, {
  start_date: '2024-01-01',
  end_date: '2024-12-31',
  granularity: 'month'
})
```

### 6. getTopProducts()
**Purpose:** Get top performing products by revenue

**Parameters:**
- `companyId: string` - Company identifier
- `filters?: { start_date?, end_date?, limit? }` - Optional filters
  - `limit: number` - Maximum number of products (default: 10)

**Returns:** `Promise<ProductPerformance[]>`
```typescript
interface ProductPerformance {
  product_id: string
  product_name: string
  sku: string
  quantity_sold: number
  total_value: number
  order_count: number
}
```

**Usage:**
```typescript
const topProducts = await service.getTopProducts(companyId, {
  start_date: '2024-01-01',
  end_date: '2024-12-31',
  limit: 10
})
```

### 7. getCustomerSegments()
**Purpose:** Get customer segmentation analysis

**Parameters:**
- `companyId: string` - Company identifier
- `filters?: { start_date?, end_date? }` - Optional date filters

**Returns:** `Promise<CustomerSegment[]>`
```typescript
interface CustomerSegment {
  segment: string
  customer_count: number
  total_value: number
  average_order_value: number
  order_count: number
}
```

**Usage:**
```typescript
const segments = await service.getCustomerSegments(companyId, {
  start_date: '2024-01-01',
  end_date: '2024-12-31'
})
```

## Data Sources

### Primary Tables
- **sales_orders** - Main transaction data
- **sales_order_items** - Line item details
- **customers** - Customer information
- **erp_products** - Product master data
- **profiles** - User/sales rep information

### Filters Applied
- Company isolation via `company_id`
- Date range filtering on `order_date`
- Status filtering (typically: confirmed, shipped, delivered)
- Warehouse filtering when applicable

## Performance Considerations

### Indexing Requirements
Ensure these indexes exist for optimal performance:
```sql
CREATE INDEX idx_sales_orders_company_date ON sales_orders(company_id, order_date);
CREATE INDEX idx_sales_orders_status ON sales_orders(status);
CREATE INDEX idx_sales_order_items_product ON sales_order_items(product_id);
CREATE INDEX idx_customers_company ON customers(company_id);
```

### Query Optimization
- Uses proper filtering to reduce dataset size
- Aggregates data in database when possible
- Limits result sets appropriately
- Avoids N+1 query patterns

### Caching Strategy
Consider implementing caching for:
- Daily trends (cache for 1 hour)
- Monthly aggregates (cache for 24 hours)
- Product rankings (cache for 6 hours)
- Forecasts (cache for 24 hours)

## Error Handling

All methods follow consistent error handling:
1. Try-catch blocks around database operations
2. ApiError thrown with appropriate error codes
3. Original error preserved in details
4. User-friendly error messages

**Error Codes Used:**
- `DATABASE_ERROR` - Database query failures
- `INTERNAL_ERROR` - Unexpected errors

## Testing

### Unit Tests
Located in: `lib/services/__tests__/sales-analytics.test.ts` (to be created)

**Test Coverage Should Include:**
- Pipeline calculation accuracy
- Conversion rate calculations
- Forecast algorithm validation
- Trend aggregation logic
- Product ranking correctness
- Customer segmentation logic

### Integration Tests
- Test with real database
- Verify query performance
- Validate data accuracy
- Test edge cases (no data, single record, etc.)

## Usage Examples

### Dashboard Integration
```typescript
import { SalesAnalyticsService } from '@/lib/services/sales-analytics'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const service = new SalesAnalyticsService(supabase)

// Load all analytics
const [trends, products, reps, forecast] = await Promise.all([
  service.getSalesTrends(companyId, filters),
  service.getTopProducts(companyId, filters),
  service.getSalesRepPerformance(companyId, filters),
  service.getSalesForecast(companyId, 6)
])
```

### Report Generation
```typescript
// Generate monthly sales report
const report = {
  period: 'January 2024',
  trends: await service.getSalesTrends(companyId, {
    start_date: '2024-01-01',
    end_date: '2024-01-31',
    granularity: 'day'
  }),
  topProducts: await service.getTopProducts(companyId, {
    start_date: '2024-01-01',
    end_date: '2024-01-31',
    limit: 5
  }),
  conversion: await service.getConversionMetrics(companyId, {
    start_date: '2024-01-01',
    end_date: '2024-01-31'
  })
}
```

## Future Enhancements

### Planned Features
1. **Regional Analysis** - Add region-based segmentation
2. **Category Analysis** - Product category performance
3. **Cohort Analysis** - Customer cohort tracking
4. **RFM Analysis** - Recency, Frequency, Monetary segmentation
5. **Advanced Forecasting** - ML-based predictions
6. **Anomaly Detection** - Identify unusual patterns
7. **Comparative Analysis** - Period-over-period comparisons

### API Enhancements
1. Add pagination for large result sets
2. Implement result caching
3. Add export functionality
4. Support custom aggregations
5. Add real-time subscriptions

## Related Services

- **ExecutiveAnalyticsService** - High-level KPIs and executive metrics
- **CRMAnalyticsService** - CRM-specific analytics
- **SalesOrderService** - Sales order CRUD operations
- **CustomerService** - Customer management
- **ProductService** - Product management

## Maintenance Notes

### Regular Tasks
1. Monitor query performance
2. Review and optimize slow queries
3. Update indexes as needed
4. Validate forecast accuracy
5. Review and update segmentation logic

### Data Quality
- Ensure sales orders have proper status
- Validate date fields are populated
- Check for orphaned records
- Monitor data completeness

## Support

For issues or questions:
1. Check error logs for detailed error information
2. Verify database connectivity
3. Validate input parameters
4. Review query performance
5. Contact development team

## Version History

- **v1.0** - Initial implementation with core analytics
- **v1.1** - Added forecast functionality
- **v1.2** - Enhanced customer segmentation
- **v1.3** - Added sales rep performance tracking

## License

Internal use only - Part of DukaaOn ERP System
