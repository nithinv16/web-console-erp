# Report Library

## Overview

The Report Library provides 50+ pre-built reports organized by category for comprehensive business analytics and compliance reporting.

**Requirements:** 16.1

## Report Categories

### 1. Sales Reports (10 reports)
- Sales Summary Report
- Sales by Customer
- Sales by Product
- Sales by Category
- Sales by Salesperson
- Sales Order Status Report
- Sales Trend Analysis
- Top Selling Products
- Sales Commission Report
- Sales Return Analysis

### 2. Purchase Reports (8 reports)
- Purchase Summary Report
- Purchase by Supplier
- Purchase by Product
- Purchase Order Status
- Purchase Price Variance
- Supplier Performance
- Purchase Return Analysis
- Purchase Trend Analysis

### 3. Inventory Reports (10 reports)
- Stock Summary Report
- Stock Valuation Report
- Stock Movement Report
- Reorder Level Report
- Slow Moving Items
- Fast Moving Items
- Stock Aging Report
- Warehouse-wise Stock
- Batch/Serial Tracking
- Stock Adjustment Report

### 4. Finance Reports (10 reports)
- Profit & Loss Statement
- Balance Sheet
- Cash Flow Statement
- Trial Balance
- General Ledger
- Accounts Receivable Aging
- Accounts Payable Aging
- Bank Reconciliation
- Journal Entry Report
- Budget vs Actual

### 5. GST Reports (8 reports)
- GSTR-1 Summary
- GSTR-3B Summary
- GSTR-2A Reconciliation
- GST Liability Report
- Input Tax Credit Report
- State-wise Tax Liability
- HSN-wise Summary
- E-Invoice Register

### 6. Customer Analytics (6 reports)
- Customer Aging Report
- Customer Purchase History
- Customer Segmentation
- Customer Lifetime Value
- Customer Payment Behavior
- Top Customers by Revenue

### 7. Supplier Reports (5 reports)
- Supplier Aging Report
- Supplier Performance
- Supplier Payment History
- Supplier Price Comparison
- Supplier Delivery Performance

### 8. HR Reports (5 reports)
- Employee Directory
- Attendance Report
- Leave Balance Report
- Payroll Summary
- Employee Performance

### 9. Manufacturing Reports (4 reports)
- Production Summary
- BOM Cost Analysis
- Work Order Status
- Material Consumption

### 10. Business Analytics (6 reports)
- Executive Dashboard
- KPI Summary
- Trend Analysis
- Comparative Analysis
- Profitability Analysis
- Business Performance Scorecard

## Usage

### Browse Reports

```typescript
import { ALL_REPORTS, getReportsByCategory } from '@/lib/services/reports'

// Get all reports
const allReports = ALL_REPORTS

// Get reports by category
const salesReports = getReportsByCategory('sales')
```

### Search Reports

```typescript
import { searchReports } from '@/lib/services/reports'

// Search by name, description, or tags
const results = searchReports('customer')
```

### Execute Report

```typescript
import { reportService } from '@/lib/services/reports'

const result = await reportService.executeReport({
  reportId: 'sales-summary',
  parameters: {
    startDate: '2024-01-01',
    endDate: '2024-01-31',
  },
  companyId: 'company-123',
  format: 'json',
})
```

### Manage Favorites

```typescript
// Save to favorites
await reportService.saveToFavorites(userId, reportId)

// Get favorites
const favorites = await reportService.getFavorites(userId)
```

## Report Structure

Each report definition includes:

- **id**: Unique identifier
- **name**: Display name
- **description**: Brief description
- **category**: Report category
- **icon**: Material-UI icon name
- **tags**: Searchable tags
- **parameters**: Required/optional parameters
- **columns**: Output column definitions

## Adding New Reports

To add a new report:

1. Add definition to appropriate category array in `report-definitions.ts`
2. Update category report count in `report-categories.ts`
3. Implement query logic in `report-service.ts`

Example:

```typescript
{
  id: 'my-new-report',
  name: 'My New Report',
  description: 'Description of the report',
  category: 'sales',
  icon: 'Assessment',
  tags: ['custom', 'analysis'],
  parameters: [
    { 
      name: 'startDate', 
      label: 'Start Date', 
      type: 'date', 
      required: true 
    },
  ],
  columns: [
    { 
      field: 'date', 
      header: 'Date', 
      type: 'date' 
    },
    { 
      field: 'amount', 
      header: 'Amount', 
      type: 'currency' 
    },
  ],
}
```

## Features

- **50+ Pre-built Reports**: Comprehensive coverage of business needs
- **Category Organization**: Easy navigation by business function
- **Search Functionality**: Find reports by name, description, or tags
- **Favorites**: Save frequently used reports
- **Popular Reports**: Track most-used reports
- **Flexible Parameters**: Date ranges, filters, and options
- **Multiple Formats**: Export to PDF, Excel, CSV, JSON
- **Responsive UI**: Works on desktop and mobile

## API Routes

- `GET /api/reports/library` - Get all reports
- `GET /api/reports/library/:category` - Get reports by category
- `POST /api/reports/execute` - Execute a report
- `POST /api/reports/favorites` - Save to favorites
- `GET /api/reports/favorites` - Get user favorites
- `GET /api/reports/popular` - Get popular reports

## Database Schema

```sql
-- User favorite reports
CREATE TABLE user_favorite_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id),
  report_id TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Report execution log
CREATE TABLE report_execution_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id),
  report_id TEXT NOT NULL,
  execution_time_ms INTEGER,
  executed_at TIMESTAMP DEFAULT NOW()
);
```

## Future Enhancements

- [ ] Custom report builder integration
- [ ] Scheduled report delivery
- [ ] Report sharing and collaboration
- [ ] Advanced filtering and drill-down
- [ ] Interactive charts and visualizations
- [ ] Report templates and customization
- [ ] Bulk export functionality
- [ ] Report versioning and history
