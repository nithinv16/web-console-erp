# Custom Report Builder - Quick Start Guide

## Overview

The Custom Report Builder allows you to create custom reports with drag-and-drop field selection, filters, grouping, and various visualization options without writing any code.

## Getting Started

### 1. Database Setup

Run the migration to create the required tables:

```bash
# Using Supabase CLI
supabase db push sql/custom_report_builder_migration.sql

# Or using psql
psql -h your-host -U your-user -d your-database -f sql/custom_report_builder_migration.sql
```

### 2. Access the Report Builder

Navigate to: `/reports/builder`

## Creating Your First Report

### Step 1: Select Data Source

1. Click on the "Data Source" tab
2. Choose a data source from the dropdown (e.g., "Sales Orders")
3. Enter a report name (e.g., "Monthly Sales Report")
4. Optionally add a description

### Step 2: Add Fields

1. Click on the "Fields" tab
2. In the right panel, browse "Available Fields"
3. Click on fields to add them to your report:
   - Order Date
   - Customer Name
   - Status
   - Total Amount

4. For each field, select an aggregation type:
   - **None**: Show raw data
   - **Count**: Count occurrences
   - **Sum**: Total (for numbers)
   - **Average**: Average value
   - **Min/Max**: Minimum or maximum value

### Step 3: Add Filters (Optional)

1. Click on the "Filters" tab
2. Click "Add Filter" button
3. Configure each filter:
   - Select a field
   - Choose an operator (equals, contains, greater than, etc.)
   - Enter a value

Example: Filter orders where Status equals "delivered"

### Step 4: Choose Visualization

1. Click on the "Visualization" tab
2. Select a chart type:
   - **Table**: Tabular data view
   - **Bar Chart**: Compare values across categories
   - **Line Chart**: Show trends over time
   - **Pie Chart**: Show proportions
   - **Area Chart**: Show cumulative trends
   - **Metric Card**: Display single KPI

### Step 5: Save and Run

1. Click "Save Report" button
2. Confirm the report name
3. Click "Run Report" to execute

## Using Report Templates

### Quick Start with Templates

1. Click "Load Template" button
2. Browse available templates:
   - Sales Summary Report
   - Inventory Valuation Report
   - Customer Analysis Report

3. Click "Use Template" on any template
4. Customize as needed
5. Save with a new name

## Example Reports

### Example 1: Sales by Customer

**Data Source**: Sales Orders

**Fields**:
- Customer Name (No aggregation)
- Order Count (Count aggregation)
- Total Amount (Sum aggregation)

**Grouping**: By Customer Name

**Sorting**: By Total Amount (Descending)

**Visualization**: Bar Chart

**Result**: Shows top customers by revenue

### Example 2: Inventory Status

**Data Source**: Inventory

**Fields**:
- Product Name (No aggregation)
- Warehouse Name (No aggregation)
- Available Quantity (Sum aggregation)
- Average Cost (Average aggregation)

**Filters**:
- Available Quantity > 0

**Grouping**: By Warehouse

**Visualization**: Table

**Result**: Current inventory levels by warehouse

### Example 3: Monthly Sales Trend

**Data Source**: Sales Orders

**Fields**:
- Order Date (No aggregation)
- Total Amount (Sum aggregation)

**Filters**:
- Order Date >= Last 12 months

**Grouping**: By Month

**Sorting**: By Order Date (Ascending)

**Visualization**: Line Chart

**Result**: Sales trend over the past year

## Advanced Features

### Aggregations

Use aggregations to summarize data:

- **Count**: Number of records
- **Sum**: Total of numeric values
- **Average**: Mean of numeric values
- **Min**: Smallest value
- **Max**: Largest value

### Multiple Filters

Combine multiple filters for precise data selection:

1. Status = "delivered"
2. Order Date >= "2024-01-01"
3. Total Amount > 1000

All filters are combined with AND logic.

### Grouping

Group data to see summaries:

- Group by Customer to see per-customer totals
- Group by Product Category for category analysis
- Group by Date for time-based analysis

### Sorting

Sort results by any field:

- Ascending (A-Z, 0-9, oldest to newest)
- Descending (Z-A, 9-0, newest to oldest)

## Managing Reports

### Save Reports

1. Click "Save Report"
2. Enter a name and description
3. Report is saved to "My Reports"

### Load Saved Reports

1. Click "My Reports" button
2. Browse your saved reports
3. Click on a report to load it
4. Modify and save again if needed

### Duplicate Reports

1. Load an existing report
2. Make changes
3. Save with a new name

## Best Practices

### 1. Report Naming

Use descriptive names:
- ✅ "Monthly Sales by Region - 2024"
- ❌ "Report 1"

### 2. Field Selection

- Start with essential fields only
- Add more fields as needed
- Use aggregations for summary reports

### 3. Filters

- Apply filters to reduce data volume
- Use date ranges for time-based reports
- Filter out inactive/cancelled records

### 4. Performance

- Limit the number of fields
- Use aggregations instead of raw data
- Apply filters to reduce dataset size
- Use pagination for large results

### 5. Visualization

Choose the right chart type:
- **Bar Chart**: Comparing categories
- **Line Chart**: Trends over time
- **Pie Chart**: Proportions/percentages
- **Table**: Detailed data view
- **Metric Card**: Single KPI value

## Troubleshooting

### No Data Returned

**Problem**: Report shows no results

**Solutions**:
1. Check filter conditions - they might be too restrictive
2. Verify data exists in the source table
3. Check date ranges in filters
4. Remove filters one by one to identify the issue

### Slow Performance

**Problem**: Report takes long to execute

**Solutions**:
1. Reduce the number of fields
2. Add more specific filters
3. Use aggregations instead of raw data
4. Limit the date range
5. Contact administrator to add database indexes

### Permission Errors

**Problem**: Cannot access certain data sources

**Solutions**:
1. Verify you have permission to access the data source
2. Check with your administrator
3. Ensure you're in the correct company context

### Chart Not Displaying

**Problem**: Visualization doesn't show

**Solutions**:
1. Ensure you have numeric fields for Y-axis
2. Check that data is returned
3. Try a different chart type
4. Verify field aggregations are set correctly

## Tips and Tricks

### 1. Start with Templates

Use templates as a starting point and customize them to your needs.

### 2. Test with Filters

Add filters gradually to understand their impact on results.

### 3. Use Meaningful Aggregations

- Count for "Number of Orders"
- Sum for "Total Revenue"
- Average for "Average Order Value"

### 4. Save Frequently

Save your work frequently to avoid losing changes.

### 5. Organize Reports

Use descriptive names and descriptions to organize your reports.

## Common Use Cases

### Sales Analysis
- Sales by customer
- Sales by product
- Sales by region
- Sales trends over time

### Inventory Management
- Stock levels by warehouse
- Low stock alerts
- Inventory valuation
- Stock movement analysis

### Financial Reporting
- Revenue by period
- Expense analysis
- Profit margins
- Payment status

### Customer Analytics
- Top customers by revenue
- Customer purchase frequency
- Customer segmentation
- Customer lifetime value

## Next Steps

1. **Explore Templates**: Try all available templates
2. **Create Custom Reports**: Build reports for your specific needs
3. **Share Reports**: Make useful reports public for your team
4. **Schedule Reports**: (Coming soon) Automate report generation
5. **Export Data**: (Coming soon) Export to Excel/PDF

## Support

Need help?
- Check the full documentation: `lib/services/REPORT_BUILDER_README.md`
- Contact your system administrator
- Review error messages in the browser console

## Keyboard Shortcuts

- **Ctrl/Cmd + S**: Save report
- **Ctrl/Cmd + R**: Run report
- **Esc**: Close dialogs

## Version

Current Version: 1.0

Last Updated: 2024

---

**Happy Reporting! 📊**
