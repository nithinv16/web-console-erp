# Interactive Dashboards - Quick Start Guide

## Overview

Interactive dashboards allow users to explore data by clicking on charts and tables to drill down from summary to transaction level.

## Quick Setup

### 1. Install Database Functions

```bash
psql -d your_database -f sql/interactive_dashboard_functions.sql
```

This creates 9 PostgreSQL functions for efficient data aggregation.

### 2. Basic Usage

```typescript
import { InteractiveDashboard } from '@/components/reports/InteractiveDashboard';
import { DrillDownTable } from '@/components/reports/DrillDownTable';
import { InteractiveChart } from '@/components/reports/InteractiveChart';

export default function MyDashboard() {
  const handleDrillDown = async (level, filters) => {
    const response = await fetch('/api/reports/interactive/drill-down', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level, filters }),
    });
    const result = await response.json();
    return result.data;
  };

  return (
    <InteractiveDashboard
      initialData={myData}
      onDrillDown={handleDrillDown}
      renderChart={(data, level) => (
        <InteractiveChart
          data={data.chartData}
          type="bar"
          xKey="name"
          yKey="value"
          onDataPointClick={(item) => console.log('Clicked:', item)}
        />
      )}
      renderTable={(data, level) => (
        <DrillDownTable
          data={data.tableData}
          columns={[
            { key: 'name', label: 'Name', format: 'text' },
            { key: 'value', label: 'Value', format: 'currency', align: 'right' },
          ]}
          onRowClick={(row) => console.log('Drill down:', row)}
        />
      )}
    />
  );
}
```

### 3. View Example

Visit `/reports/interactive` to see a working example with sample data.

## Components

### InteractiveDashboard

Main container managing drill-down state.

```typescript
<InteractiveDashboard
  initialData={data}
  onDrillDown={fetchNextLevel}
  renderChart={customChartRenderer}
  renderTable={customTableRenderer}
/>
```

### MetricCard

Display KPIs with trend indicators.

```typescript
<MetricCard
  title="Total Sales"
  value="₹52.5L"
  change={12.5}
  changeLabel="vs last month"
/>
```

### DrillDownTable

Interactive table with clickable rows.

```typescript
<DrillDownTable
  data={items}
  columns={[
    { key: 'name', label: 'Name', format: 'text' },
    { key: 'amount', label: 'Amount', format: 'currency', align: 'right' },
  ]}
  onRowClick={handleDrillDown}
/>
```

### InteractiveChart

Charts with click handlers.

```typescript
<InteractiveChart
  data={chartData}
  type="bar"
  xKey="category"
  yKey="sales"
  title="Sales by Category"
  onDataPointClick={handleDrillDown}
/>
```

## Data Formats

The system supports multiple formats:

- **currency**: `₹1,25,000.00`
- **date**: `15 Jun 2024`
- **number**: `1,250`
- **percentage**: `12.5%`
- **text**: Plain text

## Drill-Down Levels

### Level 0: Overview
- High-level metrics
- Category breakdown
- Monthly trends

### Level 1: Category
- Products in category
- Category trends
- Top customers

### Level 2: Product
- Product transactions
- Product trends
- Customer distribution

### Level 3: Transaction
- Invoice details
- Line items
- Payment status

## API Endpoint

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

## Service Layer

```typescript
import { interactiveDashboardService } from '@/lib/services/reports/interactive-dashboard';

// Get overview
const overview = await interactiveDashboardService.getOverviewData({
  level: 0,
  filters: {},
  dateRange: { start: new Date(), end: new Date() }
});

// Get category details
const category = await interactiveDashboardService.getCategoryData({
  level: 1,
  filters: { categoryId: 'uuid' },
  dateRange: { start: new Date(), end: new Date() }
});
```

## Common Patterns

### Custom Chart Renderer

```typescript
const renderChart = (data, level) => {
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

### Custom Table Renderer

```typescript
const renderTable = (data, level) => {
  const columns = getColumnsForLevel(level);
  return (
    <DrillDownTable
      data={data}
      columns={columns}
      onRowClick={(row) => handleDrillDown(row)}
    />
  );
};
```

### With Date Range Filter

```typescript
const [dateRange, setDateRange] = useState({
  start: new Date('2024-01-01'),
  end: new Date('2024-06-30'),
});

const handleDrillDown = async (level, filters) => {
  return await fetchData(level, { ...filters, dateRange });
};
```

## Best Practices

1. **Use Database Functions** - Aggregate at database level for performance
2. **Show Loading States** - Always indicate when data is loading
3. **Handle Errors** - Gracefully handle API failures
4. **Cache Data** - Cache drill-down data to reduce API calls
5. **Test Mobile** - Ensure drill-down works on mobile devices

## Troubleshooting

### Charts Not Clickable
- Ensure `onDataPointClick` prop is provided
- Check that data has required keys (xKey, yKey)

### Drill-Down Not Working
- Verify `onDrillDown` function is async
- Check API endpoint is returning correct data structure
- Ensure database functions are installed

### Formatting Issues
- Verify column format is one of: currency, date, number, percentage, text
- Check that data values match expected format

## Next Steps

1. **Customize for Your Data** - Adapt renderers to your data structure
2. **Add Filters** - Implement date range and other filters
3. **Export Functionality** - Add export at any drill-down level
4. **Performance Testing** - Test with production data volumes
5. **User Training** - Train users on drill-down interactions

## Resources

- Full Documentation: `components/reports/INTERACTIVE_DASHBOARD_README.md`
- Example Implementation: `app/reports/interactive/page.tsx`
- Service Layer: `lib/services/reports/interactive-dashboard.ts`
- Database Functions: `sql/interactive_dashboard_functions.sql`

## Support

For issues or questions:
1. Check the full README documentation
2. Review the example implementation
3. Test with sample data first
4. Verify database functions are installed correctly

Happy drilling down! 🎯
