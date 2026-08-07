# Report Filtering System

## Overview

The report filtering system provides comprehensive filtering capabilities for all reports in the ERP system. Users can filter reports by date range, customer, product, category, warehouse, sales representative, and custom criteria.

**Requirements:** 16.2

## Features

### 1. Date Range Filtering
- Filter reports by start and end dates
- Supports any date range
- Validates that start date is before end date

### 2. Entity Filtering
- **Customer Filter**: Filter by one or multiple customers
- **Product Filter**: Filter by one or multiple products
- **Category Filter**: Filter by one or multiple categories
- **Warehouse Filter**: Filter by one or multiple warehouses
- **Sales Representative Filter**: Filter by one or multiple sales reps
- **Status Filter**: Filter by transaction status

### 3. Custom Filters
- Support for advanced filter operators:
  - `equals`, `not_equals`
  - `contains`, `not_contains`
  - `starts_with`, `ends_with`
  - `greater_than`, `less_than`
  - `greater_than_or_equal`, `less_than_or_equal`
  - `between`
  - `in`, `not_in`
  - `is_null`, `is_not_null`

## Usage

### Basic Usage

```typescript
import { ReportFilterOptions } from '@/lib/services/reports/report-filters'

// Define filters
const filters: ReportFilterOptions = {
  dateRange: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31'),
  },
  customerId: ['customer-1', 'customer-2'],
  productId: 'product-1',
  status: ['confirmed', 'shipped'],
}

// Execute report with filters
const result = await reportService.executeReport({
  reportId: 'sales-summary',
  parameters: {},
  filters,
  companyId: 'company-1',
})
```

### Using the Filter Component

```tsx
import ReportFilters from '@/components/reports/ReportFilters'

function MyReportPage() {
  const [filters, setFilters] = useState<ReportFilterOptions>({})

  const availableFilters = {
    customers: [
      { id: '1', name: 'ABC Corp' },
      { id: '2', name: 'XYZ Ltd' },
    ],
    products: [
      { id: '1', name: 'Product A' },
      { id: '2', name: 'Product B' },
    ],
    // ... other filter options
  }

  return (
    <ReportFilters
      onFilterChange={setFilters}
      initialFilters={filters}
      availableFilters={availableFilters}
    />
  )
}
```

### Building SQL WHERE Clauses

```typescript
import { reportFilterService } from '@/lib/services/reports/report-filters'

const filters: ReportFilterOptions = {
  dateRange: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31'),
  },
  customerId: ['customer-1', 'customer-2'],
}

// Build WHERE clause
const whereClause = reportFilterService.buildWhereClause(filters, 'invoices')
// Result: "WHERE invoices.created_at >= '2024-01-01' AND invoices.created_at <= '2024-12-31' AND invoices.customer_id IN ('customer-1','customer-2')"
```

### Validating Filters

```typescript
import { reportFilterService } from '@/lib/services/reports/report-filters'

const filters: ReportFilterOptions = {
  dateRange: {
    startDate: new Date('2024-12-31'),
    endDate: new Date('2024-01-01'), // Invalid: end before start
  },
}

const validation = reportFilterService.validateFilters(filters)
if (!validation.valid) {
  console.error('Filter errors:', validation.errors)
  // Output: ['Start date must be before end date']
}
```

### Getting Filter Summary

```typescript
import { reportFilterService } from '@/lib/services/reports/report-filters'

const filters: ReportFilterOptions = {
  dateRange: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31'),
  },
  customerId: ['customer-1', 'customer-2'],
  productId: 'product-1',
}

const summary = reportFilterService.getFilterSummary(filters)
// Result: [
//   'Date: 1/1/2024 - 12/31/2024',
//   'Customer: 2 selected',
//   'Product: 1 selected'
// ]
```

## API Endpoints

### Execute Report with Filters

**POST** `/api/reports/execute`

Request body:
```json
{
  "reportId": "sales-summary",
  "companyId": "company-1",
  "parameters": {},
  "filters": {
    "dateRange": {
      "startDate": "2024-01-01T00:00:00.000Z",
      "endDate": "2024-12-31T23:59:59.999Z"
    },
    "customerId": ["customer-1", "customer-2"],
    "productId": "product-1",
    "status": ["confirmed", "shipped"]
  },
  "format": "json"
}
```

Response:
```json
{
  "reportId": "sales-summary",
  "reportName": "Sales Summary Report",
  "generatedAt": "2024-01-15T10:30:00.000Z",
  "parameters": {},
  "columns": [...],
  "data": [...],
  "totalRows": 150
}
```

## Filter Types

### ReportFilterOptions

```typescript
interface ReportFilterOptions {
  dateRange?: DateRangeFilter
  customerId?: string | string[]
  productId?: string | string[]
  categoryId?: string | string[]
  warehouseId?: string | string[]
  salesRepId?: string | string[]
  status?: string | string[]
  customFilters?: ReportFilter[]
}
```

### DateRangeFilter

```typescript
interface DateRangeFilter {
  startDate: Date | null
  endDate: Date | null
}
```

### ReportFilter (Custom Filters)

```typescript
interface ReportFilter {
  field: string
  operator: FilterOperator
  value: any
}

type FilterOperator = 
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'greater_than'
  | 'less_than'
  | 'greater_than_or_equal'
  | 'less_than_or_equal'
  | 'between'
  | 'in'
  | 'not_in'
  | 'is_null'
  | 'is_not_null'
```

## Examples

### Example 1: Sales Report with Date Range

```typescript
const filters: ReportFilterOptions = {
  dateRange: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-01-31'),
  },
}

const result = await reportService.executeReport({
  reportId: 'sales-summary',
  filters,
  companyId: 'company-1',
})
```

### Example 2: Customer-Specific Report

```typescript
const filters: ReportFilterOptions = {
  customerId: ['customer-1', 'customer-2', 'customer-3'],
  dateRange: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31'),
  },
}

const result = await reportService.executeReport({
  reportId: 'sales-by-customer',
  filters,
  companyId: 'company-1',
})
```

### Example 3: Product Category Analysis

```typescript
const filters: ReportFilterOptions = {
  categoryId: ['electronics', 'furniture'],
  warehouseId: 'warehouse-1',
  dateRange: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-12-31'),
  },
}

const result = await reportService.executeReport({
  reportId: 'sales-by-category',
  filters,
  companyId: 'company-1',
})
```

### Example 4: Sales Rep Performance

```typescript
const filters: ReportFilterOptions = {
  salesRepId: ['rep-1', 'rep-2'],
  status: ['confirmed', 'shipped', 'delivered'],
  dateRange: {
    startDate: new Date('2024-01-01'),
    endDate: new Date('2024-03-31'),
  },
}

const result = await reportService.executeReport({
  reportId: 'sales-by-salesperson',
  filters,
  companyId: 'company-1',
})
```

### Example 5: Custom Filters

```typescript
const filters: ReportFilterOptions = {
  customFilters: [
    {
      field: 'total_amount',
      operator: 'greater_than',
      value: 10000,
    },
    {
      field: 'customer_name',
      operator: 'contains',
      value: 'Corp',
    },
  ],
}

const result = await reportService.executeReport({
  reportId: 'high-value-orders',
  filters,
  companyId: 'company-1',
})
```

## Best Practices

1. **Always validate filters** before executing reports
2. **Use date ranges** to limit result sets and improve performance
3. **Combine multiple filters** for more specific results
4. **Cache filter options** (customers, products, etc.) to reduce API calls
5. **Show filter summary** to users so they know what filters are active
6. **Allow clearing filters** with a single click
7. **Save common filter combinations** as favorites
8. **Use appropriate operators** for different data types

## Performance Considerations

- Date range filters are indexed and perform well
- Entity filters (customer, product, etc.) use indexed foreign keys
- Custom filters may require additional indexes depending on fields used
- Large result sets should be paginated
- Consider async report generation for complex filters

## Future Enhancements

- [ ] Saved filter templates
- [ ] Filter presets (e.g., "Last Month", "This Quarter")
- [ ] Advanced filter builder UI
- [ ] Filter sharing between users
- [ ] Filter history and recent filters
- [ ] Smart filter suggestions based on usage patterns
