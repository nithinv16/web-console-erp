# Data Export Service

## Overview

The Data Export Service provides comprehensive data export functionality for the ERP system, supporting multiple formats (PDF, Excel, CSV) with advanced formatting options, templates, and bulk export capabilities.

## Features

- **PDF Export**: Professional PDF reports with company branding, headers, footers, and custom styling
- **Excel Export**: Formatted Excel spreadsheets with cell styling, number formatting, and formulas
- **CSV Export**: Simple CSV files optimized for data analysis tools
- **Export Templates**: Pre-configured templates for common export scenarios
- **Bulk Export**: Export multiple datasets at once with optional combining or zipping
- **Custom Styling**: Configurable colors, fonts, and layout options
- **Company Branding**: Include company logo, information, and custom headers/footers

## Requirements

Implements Requirement 11.6:
- Implement PDF export for all reports
- Add Excel export with formatting
- Create CSV export for data analysis
- Implement bulk data export
- Add export templates

## Installation

The service is already integrated into the ERP system. No additional installation required.

## Usage

### Basic Export

```typescript
import { dataExportService, ExportData, ExportOptions } from '@/lib/services/data-export';

// Prepare your data
const data: ExportData = {
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'customer', label: 'Customer', type: 'string' },
    { key: 'amount', label: 'Amount', type: 'currency', total: true },
  ],
  rows: [
    { date: '2024-01-15', customer: 'ABC Corp', amount: 1500.00 },
    { date: '2024-01-16', customer: 'XYZ Ltd', amount: 2300.50 },
  ],
  summary: {
    amount: 3800.50,
  },
};

// Export to PDF
const pdfOptions: ExportOptions = {
  format: 'pdf',
  title: 'Sales Report',
  subtitle: 'January 2024',
  include_header: true,
  include_footer: true,
  include_timestamp: true,
};

const result = await dataExportService.exportData(data, pdfOptions);

if (result.success && result.blob) {
  // Download the file
  const url = URL.createObjectURL(result.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename;
  link.click();
  URL.revokeObjectURL(url);
}
```

### Export with Company Branding

```typescript
const options: ExportOptions = {
  format: 'pdf',
  title: 'Financial Statement',
  include_logo: true,
  include_header: true,
  company_info: {
    name: 'My Company Ltd',
    address: '123 Business St, City, State 12345',
    phone: '+1 (555) 123-4567',
    email: 'info@mycompany.com',
    website: 'www.mycompany.com',
    logo_url: '/logo.png',
    tax_id: 'TAX123456',
  },
  styling: {
    primary_color: '#1976d2',
    header_bg_color: '#1976d2',
    header_text_color: '#ffffff',
    alternate_row_color: '#f5f5f5',
  },
};

const result = await dataExportService.exportData(data, options);
```

### Export to Excel with Formatting

```typescript
const excelOptions: ExportOptions = {
  format: 'excel',
  title: 'Inventory Report',
  subtitle: 'As of ' + new Date().toLocaleDateString(),
  include_timestamp: true,
  page_orientation: 'landscape',
  styling: {
    header_bg_color: '#2e7d32',
    header_text_color: '#ffffff',
    alternate_row_color: '#e8f5e9',
  },
};

const result = await dataExportService.exportData(data, excelOptions);
```

### Export to CSV for Data Analysis

```typescript
const csvOptions: ExportOptions = {
  format: 'csv',
  filename: 'sales-data-2024.csv',
  include_header: true,
};

const result = await dataExportService.exportData(data, csvOptions);
```

### Using Export Templates

```typescript
// Get available templates
const templates = dataExportService.getTemplates();
console.log('Available templates:', templates);

// Export using a template
const result = await dataExportService.exportWithTemplate(
  data,
  'sales-report',
  { title: 'Q1 Sales Report' } // Override options
);

// Register a custom template
dataExportService.registerTemplate({
  id: 'my-custom-template',
  name: 'My Custom Template',
  description: 'Custom export format for my reports',
  data_type: 'report',
  default_format: 'excel',
  options: {
    format: 'excel',
    include_header: true,
    styling: {
      primary_color: '#ff5722',
      header_bg_color: '#ff5722',
      header_text_color: '#ffffff',
    },
  },
});
```

### Bulk Export

```typescript
import { BulkExportRequest } from '@/lib/services/data-export';

const bulkRequest: BulkExportRequest = {
  exports: [
    {
      data: salesData,
      options: { format: 'excel', title: 'Sales Report' },
    },
    {
      data: inventoryData,
      options: { format: 'excel', title: 'Inventory Report' },
    },
    {
      data: financialData,
      options: { format: 'pdf', title: 'Financial Statement' },
    },
  ],
  zip_output: true, // Combine all exports into a zip file
};

const result = await dataExportService.bulkExport(bulkRequest);
```

## Data Structure

### ExportData

```typescript
interface ExportData {
  columns: ExportColumn[];      // Column definitions
  rows: Array<Record<string, any>>;  // Data rows
  summary?: Record<string, any>;     // Optional summary row
  metadata?: Record<string, any>;    // Optional metadata
}
```

### ExportColumn

```typescript
interface ExportColumn {
  key: string;                  // Column key (matches row data keys)
  label: string;                // Display label
  type: 'string' | 'number' | 'currency' | 'date' | 'boolean' | 'percentage';
  width?: number;               // Column width (for Excel)
  align?: 'left' | 'center' | 'right';  // Text alignment
  format?: string;              // Format string (e.g., 'PP' for dates)
  total?: boolean;              // Include in summary row
}
```

### ExportOptions

```typescript
interface ExportOptions {
  format: 'pdf' | 'excel' | 'csv';
  filename?: string;            // Custom filename
  title?: string;               // Report title
  subtitle?: string;            // Report subtitle
  include_header?: boolean;     // Include header section
  include_footer?: boolean;     // Include footer section
  include_logo?: boolean;       // Include company logo
  include_timestamp?: boolean;  // Include generation timestamp
  page_orientation?: 'portrait' | 'landscape';
  paper_size?: 'a4' | 'letter' | 'legal';
  company_info?: CompanyInfo;   // Company information
  styling?: ExportStyling;      // Custom styling
}
```

## Column Types and Formatting

### String
- Default alignment: left
- No special formatting

### Number
- Default alignment: right
- Formatted with thousands separators
- Custom format: `'0.00'`, `'0,0'`, etc.

### Currency
- Default alignment: right
- Formatted with currency symbol and thousands separators
- Example: `$1,234.56`

### Date
- Default format: `'PP'` (e.g., Jan 15, 2024)
- Custom formats: `'PPpp'`, `'yyyy-MM-dd'`, etc.
- Uses date-fns format strings

### Boolean
- Displayed as "Yes" or "No"

### Percentage
- Default alignment: right
- Formatted with % symbol
- Example: `45.67%`

## Export Templates

### Built-in Templates

1. **sales-report**: Standard sales report with totals
   - Format: Excel
   - Orientation: Landscape
   - Includes: Header, footer, timestamp

2. **financial-statement**: Professional financial statement
   - Format: PDF
   - Orientation: Portrait
   - Includes: Logo, header, footer, timestamp

3. **data-analysis**: CSV for data analysis
   - Format: CSV
   - Minimal formatting for compatibility

### Creating Custom Templates

```typescript
const customTemplate: ExportTemplate = {
  id: 'inventory-valuation',
  name: 'Inventory Valuation Report',
  description: 'Detailed inventory valuation with costs',
  data_type: 'report',
  default_format: 'excel',
  options: {
    format: 'excel',
    title: 'Inventory Valuation',
    include_header: true,
    include_footer: true,
    page_orientation: 'landscape',
    styling: {
      primary_color: '#4caf50',
      header_bg_color: '#4caf50',
      header_text_color: '#ffffff',
      alternate_row_color: '#e8f5e9',
    },
  },
};

dataExportService.registerTemplate(customTemplate);
```

## Styling Options

### Colors
- `primary_color`: Main theme color
- `secondary_color`: Secondary theme color
- `header_bg_color`: Header background color
- `header_text_color`: Header text color
- `alternate_row_color`: Alternating row background color

### Typography
- `font_family`: Font family (e.g., 'Arial', 'Times New Roman')
- `font_size`: Base font size in points

### Example Styling

```typescript
const styling: ExportStyling = {
  primary_color: '#1976d2',
  secondary_color: '#64b5f6',
  font_family: 'Arial, sans-serif',
  font_size: 11,
  header_bg_color: '#1976d2',
  header_text_color: '#ffffff',
  alternate_row_color: '#f5f5f5',
};
```

## Integration Examples

### Export from Report Builder

```typescript
import { reportBuilderService } from '@/lib/services/report-builder';
import { dataExportService } from '@/lib/services/data-export';

// Execute report
const report = await reportBuilderService.getReport(reportId);
const reportData = await reportBuilderService.executeReport(report);

// Convert to export format
const exportData: ExportData = {
  columns: reportData.columns.map(col => ({
    key: col.field_id,
    label: col.label,
    type: col.type,
    format: col.format,
  })),
  rows: reportData.rows,
  summary: reportData.summary,
};

// Export
const result = await dataExportService.exportData(exportData, {
  format: 'excel',
  title: report.name,
  include_header: true,
});
```

### Export Financial Reports

```typescript
import { financialReportsService } from '@/lib/services/financial-reports';
import { dataExportService } from '@/lib/services/data-export';

// Generate P&L
const profitLoss = await financialReportsService.generateProfitLoss(
  companyId,
  '2024-01-01',
  '2024-12-31'
);

// Convert to export format
const exportData: ExportData = {
  columns: [
    { key: 'account', label: 'Account', type: 'string' },
    { key: 'amount', label: 'Amount', type: 'currency', total: true },
  ],
  rows: [
    ...profitLoss.revenue.accounts.map(acc => ({
      account: acc.account_name,
      amount: acc.amount,
    })),
  ],
  summary: {
    amount: profitLoss.net_income,
  },
};

// Export
const result = await dataExportService.exportWithTemplate(
  exportData,
  'financial-statement',
  {
    title: 'Profit & Loss Statement',
    subtitle: 'Year Ended December 31, 2024',
  }
);
```

## Best Practices

1. **Choose the Right Format**
   - PDF: For formal reports, presentations, and archival
   - Excel: For data that needs further analysis or manipulation
   - CSV: For importing into other systems or data analysis tools

2. **Use Templates**
   - Create templates for frequently used export formats
   - Maintain consistency across reports
   - Reduce code duplication

3. **Include Metadata**
   - Always include generation timestamp
   - Add company information for external reports
   - Include report parameters in subtitle or metadata

4. **Optimize for Large Datasets**
   - Consider pagination for very large exports
   - Use CSV for datasets with millions of rows
   - Implement streaming for real-time exports

5. **Handle Errors Gracefully**
   - Always check `result.success` before using the blob
   - Display meaningful error messages to users
   - Log export failures for debugging

## Troubleshooting

### Export Fails with Large Datasets

**Problem**: Export times out or fails with large amounts of data.

**Solution**: 
- Implement pagination and export in chunks
- Use CSV format for very large datasets
- Consider server-side export generation

### Formatting Issues in Excel

**Problem**: Numbers or dates not formatted correctly in Excel.

**Solution**:
- Ensure column types are set correctly
- Use proper format strings for dates
- Check that numeric values are actual numbers, not strings

### PDF Layout Issues

**Problem**: PDF content overflows or doesn't fit on page.

**Solution**:
- Use landscape orientation for wide tables
- Reduce font size in styling options
- Consider splitting into multiple pages

### Missing Company Logo

**Problem**: Logo doesn't appear in exported PDF.

**Solution**:
- Ensure logo URL is accessible
- Use absolute URLs for logos
- Check that `include_logo` is set to true

## API Reference

### dataExportService.exportData()

Exports data to the specified format.

**Parameters:**
- `data: ExportData` - The data to export
- `options: ExportOptions` - Export configuration

**Returns:** `Promise<ExportResult>`

### dataExportService.exportWithTemplate()

Exports data using a predefined template.

**Parameters:**
- `data: ExportData` - The data to export
- `templateId: string` - Template identifier
- `overrideOptions?: Partial<ExportOptions>` - Options to override

**Returns:** `Promise<ExportResult>`

### dataExportService.bulkExport()

Exports multiple datasets at once.

**Parameters:**
- `request: BulkExportRequest` - Bulk export configuration

**Returns:** `Promise<ExportResult>`

### dataExportService.getTemplates()

Gets available export templates.

**Parameters:**
- `dataType?: ExportDataType` - Optional filter by data type

**Returns:** `ExportTemplate[]`

### dataExportService.registerTemplate()

Registers a custom export template.

**Parameters:**
- `template: ExportTemplate` - Template configuration

**Returns:** `void`

### dataExportService.removeTemplate()

Removes a custom template.

**Parameters:**
- `templateId: string` - Template identifier

**Returns:** `boolean` - True if removed, false if not found

## Future Enhancements

- Integration with cloud storage (S3, Google Drive, Dropbox)
- Email delivery of exported reports
- Scheduled exports
- Advanced Excel features (charts, pivot tables, formulas)
- PDF digital signatures
- Export history and audit trail
- Custom export plugins

## Support

For issues or questions about the Data Export Service:
1. Check this documentation
2. Review the code examples
3. Check the console for error messages
4. Contact the development team

## Related Services

- **Report Builder Service**: Create custom reports for export
- **Financial Reports Service**: Generate financial statements
- **Report Scheduler Service**: Schedule automated report generation
- **Dashboard Services**: Export dashboard data

## Version History

- **v1.0.0** (2024-01): Initial implementation
  - PDF, Excel, and CSV export
  - Export templates
  - Bulk export
  - Custom styling
