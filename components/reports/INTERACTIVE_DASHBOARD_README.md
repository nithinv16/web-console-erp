# Interactive Dashboard Components

## Overview

The Interactive Dashboard system provides drill-down capabilities for exploring data from summary to transaction level. Users can click on any metric, chart element, or table row to navigate deeper into the data.

## Features

- **Multi-level Drill-down**: Navigate from overview → category → product → transaction
- **Interactive Charts**: Click on chart elements to drill down
- **Interactive Tables**: Click on table rows to explore details
- **Breadcrumb Navigation**: Easy navigation back to previous levels
- **Flexible Rendering**: Custom chart and table renderers for each level
- **Loading States**: Smooth loading indicators during data fetching

## Components

### 1. InteractiveDashboard

Main container component that manages drill-down state and navigation.

```typescript
import { InteractiveDashboard } from '@/components/reports/InteractiveDashboard';

<InteractiveDashboard
  initialData={data}
  onDrillDown={async (level, filters) => {
    // Fetch data for next level
    return await fetchDrillDownData(level, filters);
  }}
  renderChart={(data, level) => {
    // Custom chart rendering based on level
    return <YourChart data={data} />;
  }}
  renderTable={(data, level) => {
    // Custom table rendering based on level
    return <YourTable data={data} />;
  }}
/>
```

### 2. MetricCard

Display key metrics with trend indicators.

```typescript
import { MetricCard } from '@/components/reports/InteractiveDashboard';

<MetricCard
  title="Total Sales"
  value="₹52.5L"
  change={12.5}
  changeLabel="vs last month"
  onClick={() => handleDrillDown()}
/>
```

### 3. DrillDownTable

Table component with clickable rows for drill-down.

```typescript
import { DrillDownTable } from '@/components/reports/DrillDownTable';

<DrillDownTable
  data={salesData}
  columns={[
    { key: 'name', label: 'Category', format: 'text' },
    { key: 'value', label: 'Sales', format: 'currency', align: 'right' },
    { key: 'orders', label: 'Orders', format: 'number', align: 'right' },
  ]}
  onRowClick={(row) => handleDrillDown(row)}
  onViewDetails={(row) => openDetailsModal(row)}
/>
```

### 4. InteractiveChart

Chart components with click handlers for drill-down.

```typescript
import { InteractiveChart, MultiSeriesChart } from '@/components/reports/InteractiveChart';

// Single series chart
<InteractiveChart
  data={categoryData}
  type="bar"
  xKey="name"
  yKey="value"
  title="Sales by Category"
  onDataPointClick={(item) => handleDrillDown(item)}
/>

// Multi-series chart
<MultiSeriesChart
  data={trendData}
  type="line"
  xKey="month"
  series={[
    { key: 'sales', name: 'Sales (₹)', color: '#3b82f6' },
    { key: 'orders', name: 'Orders', color: '#10b981' },
  ]}
  title="Monthly Trend"
  onDataPointClick={(data, seriesKey) => handleDrillDown(data, seriesKey)}
/>
```

## Drill-Down Levels

### Level 0: Overview
- Display high-level metrics (total sales, orders, customers)
- Show sales by category (chart + table)
- Show monthly trend
- Show top customers

### Level 1: Category Details
- Display category-specific metrics
- Show products in category
- Show category sales trend
- Show top customers for category

### Level 2: Product Details
- Display product-specific metrics
- Show all transactions for product
- Show product sales trend
- Show customer distribution

### Level 3: Transaction Details
- Display complete invoice details
- Show line items
- Show customer information
- Show payment status

## API Integration

### Drill-Down API

```typescript
// POST /api/reports/interactive/drill-down
{
  "level": 1,
  "filters": {
    "categoryId": "uuid",
    "categoryName": "Electronics"
  },
  "dateRange": {
    "start": "2024-01-01",
    "end": "2024-06-30"
  }
}
```

### Service Layer

```typescript
import { interactiveDashboardService } from '@/lib/services/reports/interactive-dashboard';

// Get overview data
const overview = await interactiveDashboardService.getOverviewData({
  level: 0,
  filters: {},
  dateRange: { start: new Date('2024-01-01'), end: new Date('2024-06-30') }
});

// Get category data
const category = await interactiveDashboardService.getCategoryData({
  level: 1,
  filters: { categoryId: 'uuid', categoryName: 'Electronics' },
  dateRange: { start: new Date('2024-01-01'), end: new Date('2024-06-30') }
});
```

## Database Functions

The following PostgreSQL functions support the interactive dashboard:

- `get_dashboard_metrics()` - Overview metrics with growth calculations
- `get_sales_by_category()` - Sales breakdown by category
- `get_monthly_sales_trend()` - Monthly sales and order trends
- `get_top_customers()` - Top customers by sales
- `get_products_by_category()` - Products within a category
- `get_category_trend()` - Category sales trend over time
- `get_top_customers_for_category()` - Top customers for specific category
- `get_product_trend()` - Product sales trend over time
- `get_product_customer_distribution()` - Customer distribution for product

## Formatting

The system supports multiple data formats:

- **currency**: ₹1,25,000.00
- **date**: 15 Jun 2024
- **number**: 1,250
- **percentage**: 12.5%
- **text**: Plain text

## Example Usage

```typescript
'use client';

import { InteractiveDashboard } from '@/components/reports/InteractiveDashboard';
import { DrillDownTable } from '@/components/reports/DrillDownTable';
import { InteractiveChart } from '@/components/reports/InteractiveChart';

export default function SalesDashboard() {
  const handleDrillDown = async (level: number, filters: Record<string, any>) => {
    const response = await fetch('/api/reports/interactive/drill-down', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level, filters }),
    });
    
    const result = await response.json();
    return result.data;
  };

  const renderChart = (data: any, level: number) => {
    if (level === 0) {
      return (
        <InteractiveChart
          data={data.salesByCategory}
          type="bar"
          xKey="name"
          yKey="value"
          title="Sales by Category"
          onDataPointClick={(item) => console.log('Clicked:', item)}
        />
      );
    }
    return null;
  };

  const renderTable = (data: any, level: number) => {
    if (level === 0) {
      return (
        <DrillDownTable
          data={data.salesByCategory}
          columns={[
            { key: 'name', label: 'Category', format: 'text' },
            { key: 'value', label: 'Sales', format: 'currency', align: 'right' },
            { key: 'orders', label: 'Orders', format: 'number', align: 'right' },
          ]}
          onRowClick={(row) => console.log('Drill down to:', row)}
        />
      );
    }
    return null;
  };

  return (
    <InteractiveDashboard
      initialData={initialData}
      onDrillDown={handleDrillDown}
      renderChart={renderChart}
      renderTable={renderTable}
    />
  );
}
```

## Best Practices

1. **Performance**: Use database functions for aggregations instead of client-side calculations
2. **Caching**: Cache drill-down data to avoid redundant API calls
3. **Loading States**: Always show loading indicators during data fetching
4. **Error Handling**: Gracefully handle API errors and show user-friendly messages
5. **Accessibility**: Ensure keyboard navigation works for drill-down actions
6. **Mobile**: Test drill-down on mobile devices and adjust UI accordingly

## Customization

### Custom Renderers

You can provide custom renderers for each drill-down level:

```typescript
const renderChart = (data: any, level: number) => {
  switch (level) {
    case 0:
      return <OverviewChart data={data} />;
    case 1:
      return <CategoryChart data={data} />;
    case 2:
      return <ProductChart data={data} />;
    default:
      return null;
  }
};
```

### Custom Filters

Add custom filters to drill-down requests:

```typescript
const handleDrillDown = async (level: number, filters: Record<string, any>) => {
  const enhancedFilters = {
    ...filters,
    companyId: currentCompanyId,
    warehouseId: selectedWarehouse,
  };
  
  return await fetchDrillDownData(level, enhancedFilters);
};
```

## Requirements Validation

This implementation satisfies **Requirement 16.6**:

✅ Create drill-down capability - Navigate from summary to transaction level
✅ Navigate from summary to transaction level - Multi-level drill-down implemented
✅ Add interactive charts - Charts with click handlers for drill-down
✅ Interactive tables - Tables with clickable rows

## Related Components

- `ReportFilters` - Filter data before drill-down
- `ReportExport` - Export drill-down data
- `AsyncReportProgress` - Show progress for large data sets
