# Data Export - Quick Start Guide

## Overview

The Data Export functionality allows you to export any report or data table to PDF, Excel, or CSV format with professional formatting and company branding.

## Quick Start

### 1. Basic Export

```typescript
import { dataExportService } from '@/lib/services/data-export';

// Your data
const data = {
  columns: [
    { key: 'name', label: 'Product Name', type: 'string' },
    { key: 'quantity', label: 'Quantity', type: 'number' },
    { key: 'price', label: 'Price', type: 'currency' },
  ],
  rows: [
    { name: 'Product A', quantity: 100, price: 25.99 },
    { name: 'Product B', quantity: 50, price: 45.50 },
  ],
};

// Export to Excel
const result = await dataExportService.exportData(data, {
  format: 'excel',
  title: 'Product List',
});

// Download
if (result.success && result.blob) {
  const url = URL.createObjectURL(result.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename;
  link.click();
  URL.revokeObjectURL(url);
}
```

### 2. Export with Company Branding

```typescript
const result = await dataExportService.exportData(data, {
  format: 'pdf',
  title: 'Sales Report',
  subtitle: 'Q1 2024',
  include_logo: true,
  include_header: true,
  include_footer: true,
  company_info: {
    name: 'Your Company Name',
    address: '123 Business St, City, State',
    phone: '+1 (555) 123-4567',
    email: 'info@company.com',
    logo_url: '/logo.png',
  },
});
```

### 3. Use a Template

```typescript
// Get available templates
const templates = dataExportService.getTemplates();

// Export using template
const result = await dataExportService.exportWithTemplate(
  data,
  'sales-report',
  { title: 'My Custom Title' }
);
```

## Export Formats

### PDF
- Professional reports with headers and footers
- Company branding and logos
- Custom styling and colors
- Best for: Formal reports, presentations, archival

### Excel
- Formatted spreadsheets with cell styling
- Number formatting and alignment
- Alternating row colors
- Best for: Data analysis, further manipulation

### CSV
- Simple comma-separated values
- Compatible with all data tools
- Minimal formatting
- Best for: Data import, analysis tools, databases

## Column Types

### String
```typescript
{ key: 'name', label: 'Name', type: 'string' }
```

### Number
```typescript
{ key: 'quantity', label: 'Quantity', type: 'number' }
```

### Currency
```typescript
{ key: 'price', label: 'Price', type: 'currency' }
// Displays as: $1,234.56
```

### Date
```typescript
{ key: 'date', label: 'Date', type: 'date', format: 'PP' }
// Displays as: Jan 15, 2024
```

### Percentage
```typescript
{ key: 'growth', label: 'Growth', type: 'percentage' }
// Displays as: 45.67%
```

### Boolean
```typescript
{ key: 'active', label: 'Active', type: 'boolean' }
// Displays as: Yes/No
```

## Common Use Cases

### 1. Export Sales Report

```typescript
const salesData = {
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'customer', label: 'Customer', type: 'string' },
    { key: 'amount', label: 'Amount', type: 'currency', total: true },
  ],
  rows: salesOrders.map(order => ({
    date: order.order_date,
    customer: order.customer_name,
    amount: order.total_amount,
  })),
  summary: {
    amount: totalSales,
  },
};

const result = await dataExportService.exportData(salesData, {
  format: 'excel',
  title: 'Sales Report',
  subtitle: 'January 2024',
  include_timestamp: true,
});
```

### 2. Export Inventory List

```typescript
const inventoryData = {
  columns: [
    { key: 'sku', label: 'SKU', type: 'string' },
    { key: 'product', label: 'Product', type: 'string' },
    { key: 'quantity', label: 'Qty', type: 'number' },
    { key: 'value', label: 'Value', type: 'currency' },
  ],
  rows: inventory.map(item => ({
    sku: item.sku,
    product: item.name,
    quantity: item.quantity,
    value: item.quantity * item.cost_price,
  })),
};

const result = await dataExportService.exportData(inventoryData, {
  format: 'pdf',
  title: 'Inventory Valuation',
  page_orientation: 'landscape',
});
```

### 3. Export Financial Statement

```typescript
const result = await dataExportService.exportWithTemplate(
  financialData,
  'financial-statement',
  {
    title: 'Profit & Loss Statement',
    subtitle: 'Year Ended December 31, 2024',
    include_logo: true,
  }
);
```

### 4. Bulk Export Multiple Reports

```typescript
const bulkRequest = {
  exports: [
    {
      data: salesData,
      options: { format: 'excel', title: 'Sales Report' },
    },
    {
      data: inventoryData,
      options: { format: 'excel', title: 'Inventory Report' },
    },
  ],
  zip_output: true,
};

const result = await dataExportService.bulkExport(bulkRequest);
```

## Styling Options

### Custom Colors

```typescript
const options = {
  format: 'excel',
  styling: {
    primary_color: '#1976d2',
    header_bg_color: '#1976d2',
    header_text_color: '#ffffff',
    alternate_row_color: '#f5f5f5',
  },
};
```

### Custom Fonts

```typescript
const options = {
  format: 'pdf',
  styling: {
    font_family: 'Arial, sans-serif',
    font_size: 11,
  },
};
```

## React Component Example

```typescript
import React from 'react';
import { Button } from '@mui/material';
import { Download } from '@mui/icons-material';
import { dataExportService } from '@/lib/services/data-export';

export function ExportButton({ data, format, title }) {
  const [loading, setLoading] = React.useState(false);

  const handleExport = async () => {
    setLoading(true);
    try {
      const result = await dataExportService.exportData(data, {
        format,
        title,
        include_header: true,
        include_timestamp: true,
      });

      if (result.success && result.blob) {
        const url = URL.createObjectURL(result.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = result.filename;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        alert('Export failed: ' + result.error);
      }
    } catch (error) {
      console.error('Export error:', error);
      alert('Export failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant="contained"
      startIcon={<Download />}
      onClick={handleExport}
      disabled={loading}
    >
      {loading ? 'Exporting...' : `Export to ${format.toUpperCase()}`}
    </Button>
  );
}
```

## Tips & Best Practices

1. **Choose the Right Format**
   - PDF for formal reports and presentations
   - Excel for data that needs analysis
   - CSV for importing into other systems

2. **Include Metadata**
   - Always add a title
   - Include generation timestamp
   - Add company info for external reports

3. **Use Templates**
   - Create templates for frequently used formats
   - Maintain consistency across reports

4. **Handle Large Datasets**
   - Use CSV for very large exports
   - Consider pagination for huge datasets
   - Show loading indicator during export

5. **Error Handling**
   - Always check `result.success`
   - Display error messages to users
   - Log failures for debugging

## Troubleshooting

### Export Button Not Working

**Check:**
- Data is properly formatted
- All required columns are present
- No null/undefined values in critical fields

### Formatting Issues

**Check:**
- Column types match data types
- Date values are valid ISO strings
- Numbers are actual numbers, not strings

### Missing Logo

**Check:**
- Logo URL is accessible
- `include_logo` is set to true
- Logo file exists at specified path

## Next Steps

1. Review the [full documentation](lib/services/DATA_EXPORT_README.md)
2. Explore available templates
3. Create custom templates for your needs
4. Integrate with your reports and dashboards

## Support

For help with data export:
- Check the full documentation
- Review code examples
- Contact development team

## Related Features

- Report Builder
- Financial Reports
- Dashboard Analytics
- Report Scheduling
