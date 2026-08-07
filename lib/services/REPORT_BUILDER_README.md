# Custom Report Builder Module

## Overview

The Custom Report Builder module provides a comprehensive drag-and-drop interface for creating custom reports with field selection, filters, grouping, and various visualization options.

## Features

### 1. Data Source Selection
- Support for multiple data sources:
  - Sales Orders
  - Purchase Orders
  - Products
  - Customers
  - Suppliers
  - Inventory
  - Invoices
  - Payments
  - Employees
  - Journal Entries

### 2. Field Selection
- Drag-and-drop field selection
- Available fields specific to each data source
- Field aggregation options:
  - None (raw data)
  - Count
  - Sum (for numeric fields)
  - Average (for numeric fields)
  - Minimum (for numeric fields)
  - Maximum (for numeric fields)

### 3. Filters
- Multiple filter conditions
- Filter operators based on field type:
  - String: equals, not equals, contains, not contains, in list
  - Number/Currency/Date: equals, not equals, greater than, less than, between
  - Boolean: equals, not equals
- Support for complex filter combinations

### 4. Grouping and Sorting
- Group data by selected fields
- Sort by any field (ascending/descending)
- Multiple grouping levels

### 5. Visualization Options
- Table view
- Bar chart
- Line chart
- Pie chart
- Area chart
- Metric cards

### 6. Report Templates
- Pre-built report templates:
  - Sales Summary Report
  - Inventory Valuation Report
  - Customer Analysis Report
- Easy template loading and customization

### 7. Report Management
- Save custom reports
- Load saved reports
- Duplicate reports
- Share reports (public/private)
- Report execution history
- Favorite reports

## Requirements

**Requirement 11.6**: Custom Report Builder
- ✅ Create lib/services/report-builder.ts
- ✅ Implement app/reports/builder/page.tsx
- ✅ Add drag-and-drop report designer
- ✅ Create custom field selection
- ✅ Implement filter and grouping options
- ✅ Add chart type selection
- ✅ Create report templates

## Database Schema

### custom_reports
Stores custom report definitions:
- `id`: UUID primary key
- `company_id`: Reference to company
- `name`: Report name
- `description`: Report description
- `data_source`: Source table/entity
- `fields`: JSONB array of selected fields
- `filters`: JSONB array of filter conditions
- `grouping`: JSONB array of grouping config
- `sorting`: JSONB array of sorting config
- `visualization`: JSONB visualization settings
- `is_template`: Boolean flag for templates
- `is_public`: Boolean flag for sharing
- `created_by`: User who created the report
- `created_at`, `updated_at`: Timestamps

### report_executions
Tracks report execution history:
- `id`: UUID primary key
- `report_id`: Reference to custom_reports
- `executed_by`: User who ran the report
- `execution_time_ms`: Execution time in milliseconds
- `row_count`: Number of rows returned
- `parameters`: JSONB execution parameters
- `status`: Execution status (success/error)
- `error_message`: Error details if failed
- `executed_at`: Execution timestamp

### report_favorites
Stores user favorite reports:
- `id`: UUID primary key
- `report_id`: Reference to custom_reports
- `user_id`: User who favorited
- `created_at`: Timestamp

## API Usage

### ReportBuilderService

```typescript
import { reportBuilderService } from '@/lib/services/report-builder';

// Get available fields for a data source
const fields = reportBuilderService.getAvailableFields('sales_orders');

// Get available data sources
const dataSources = reportBuilderService.getDataSources();

// Get chart types
const chartTypes = reportBuilderService.getChartTypes();

// Create a new report
const report = await reportBuilderService.createReport({
  company_id: 'company-uuid',
  name: 'My Custom Report',
  description: 'Sales analysis report',
  data_source: 'sales_orders',
  fields: [
    {
      id: 'customer_name',
      name: 'customer_name',
      label: 'Customer',
      type: 'string',
      data_source: 'sales_orders',
      table_name: 'customers',
      column_name: 'name',
      aggregation: 'none'
    },
    {
      id: 'total_amount',
      name: 'total_amount',
      label: 'Total Amount',
      type: 'currency',
      data_source: 'sales_orders',
      table_name: 'sales_orders',
      column_name: 'total_amount',
      aggregation: 'sum'
    }
  ],
  filters: [],
  grouping: [{ field_id: 'customer_name' }],
  sorting: [{ field_id: 'total_amount', direction: 'desc' }],
  visualization: {
    chart_type: 'bar',
    x_axis_field: 'customer_name',
    y_axis_fields: ['total_amount'],
    title: 'Sales by Customer',
    show_legend: true
  },
  is_template: false,
  is_public: false,
  created_by: 'user-uuid'
});

// Execute a report
const data = await reportBuilderService.executeReport(report, {
  page: 1,
  page_size: 100
});

// Get saved reports
const reports = await reportBuilderService.getReports('company-uuid');

// Load a template
const templates = reportBuilderService.getReportTemplates();
const report = await reportBuilderService.createFromTemplate(
  'sales-summary',
  'company-uuid',
  'user-uuid'
);
```

## UI Components

### Report Builder Page
Location: `app/reports/builder/page.tsx`

Features:
- Tabbed interface for configuration
- Data source selection
- Field selection with drag-and-drop
- Filter builder
- Visualization selector
- Template browser
- Saved reports manager

### Usage Flow

1. **Select Data Source**
   - Choose from available data sources
   - Enter report name and description

2. **Add Fields**
   - Browse available fields
   - Click to add fields to report
   - Configure aggregation for each field

3. **Apply Filters**
   - Add filter conditions
   - Select field, operator, and value
   - Multiple filters supported

4. **Choose Visualization**
   - Select chart type
   - Configure visualization options

5. **Save and Run**
   - Save report for future use
   - Run report to see results
   - Export data in various formats

## Report Templates

### Sales Summary Report
- Data Source: Sales Orders
- Fields: Order Date, Customer, Status, Total Amount
- Grouping: By Status
- Visualization: Bar Chart

### Inventory Valuation Report
- Data Source: Inventory
- Fields: Warehouse, Product, Quantity, Average Cost
- Grouping: By Warehouse
- Visualization: Table

### Customer Analysis Report
- Data Source: Sales Orders
- Fields: Customer, Order Count, Total Amount
- Grouping: By Customer
- Visualization: Pie Chart

## Security

### Row Level Security (RLS)
- Users can only view reports from their company or public reports
- Users can only create reports for their company
- Users can only edit/delete their own reports
- Report execution is logged for audit purposes

### Permissions
- `reports.view`: View reports
- `reports.create`: Create new reports
- `reports.edit`: Edit own reports
- `reports.delete`: Delete own reports
- `reports.execute`: Run reports

## Performance Considerations

1. **Query Optimization**
   - Use appropriate indexes on filtered columns
   - Limit result sets with pagination
   - Cache frequently accessed reports

2. **Execution Tracking**
   - Monitor execution times
   - Identify slow reports
   - Optimize queries based on usage patterns

3. **Data Volume**
   - Implement pagination for large datasets
   - Consider materialized views for complex reports
   - Use aggregation at database level

## Future Enhancements

1. **Advanced Features**
   - Calculated fields
   - Cross-tab reports
   - Drill-down capabilities
   - Report scheduling
   - Email distribution

2. **Visualization**
   - More chart types (scatter, gauge, heatmap)
   - Interactive charts with drill-down
   - Dashboard integration
   - Export to PDF/Excel

3. **Collaboration**
   - Report sharing with specific users
   - Comments and annotations
   - Version history
   - Report folders/categories

## Troubleshooting

### Common Issues

1. **No data returned**
   - Check filter conditions
   - Verify data exists in source table
   - Check RLS policies

2. **Slow execution**
   - Add indexes on filtered columns
   - Reduce number of fields
   - Use aggregation instead of raw data

3. **Permission errors**
   - Verify user has access to data source
   - Check company_id matches
   - Verify RLS policies

## Support

For issues or questions:
1. Check the documentation
2. Review error messages in console
3. Check database logs
4. Contact system administrator

## Version History

- **v1.0** (Current)
  - Initial implementation
  - Basic report builder functionality
  - Report templates
  - Field selection and filters
  - Multiple visualization types
