# Financial Reports Module

## Overview

The Financial Reports module provides comprehensive financial reporting capabilities including Profit & Loss Statement, Balance Sheet, and Cash Flow Statement. It supports comparative period analysis, report export functionality (PDF, Excel, CSV), and report scheduling.

## Features

### 1. Profit & Loss Statement (Income Statement)
- Revenue breakdown by account
- Cost of Goods Sold (COGS) tracking
- Gross profit calculation
- Operating expenses categorization
- Operating income calculation
- Other income and expenses
- Net income calculation
- Period-based reporting

### 2. Balance Sheet
- Assets categorization and totals
- Liabilities breakdown
- Equity accounts
- Balance verification (Assets = Liabilities + Equity)
- Point-in-time snapshot

### 3. Cash Flow Statement
- Operating activities cash flow
- Investing activities cash flow
- Financing activities cash flow
- Opening and closing cash balances
- Net cash flow calculation

### 4. Comparative Analysis
- Period-over-period comparison
- Variance calculation (amount and percentage)
- Trend analysis support

### 5. Report Export
- PDF export with company branding
- Excel export for further analysis
- CSV export for data processing
- Customizable export options

### 6. Report Scheduling
- Automated report generation
- Multiple frequency options (daily, weekly, monthly, quarterly, yearly)
- Email distribution to multiple recipients
- Schedule management (create, update, delete)

## Requirements Fulfilled

- **Requirement 8.6**: Generate financial reports (P&L, Balance Sheet, Cash Flow)
- **Requirement 11.4**: Comparative period analysis
- **Requirement 11.6**: Report export functionality (PDF, Excel, CSV)
- **Requirement 11.7**: Report scheduling

## Database Schema

### report_schedules Table
```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key to companies)
- report_type: VARCHAR ('profit_loss', 'balance_sheet', 'cash_flow')
- schedule_name: VARCHAR
- frequency: VARCHAR ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')
- day_of_week: INTEGER (0-6, for weekly schedules)
- day_of_month: INTEGER (1-31, for monthly schedules)
- time: VARCHAR (HH:MM format)
- recipients: TEXT[] (Array of email addresses)
- format: VARCHAR ('pdf', 'excel', 'csv')
- is_active: BOOLEAN
- last_run: TIMESTAMP
- next_run: TIMESTAMP
- created_by: UUID
- created_at: TIMESTAMP
- updated_at: TIMESTAMP
```

### report_history Table
```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key to companies)
- schedule_id: UUID (Foreign Key to report_schedules, nullable)
- report_type: VARCHAR
- report_name: VARCHAR
- period_start: DATE
- period_end: DATE
- format: VARCHAR
- file_path: TEXT
- file_size: INTEGER
- generated_by: UUID
- generated_at: TIMESTAMP
- status: VARCHAR ('pending', 'completed', 'failed')
- error_message: TEXT
```

## API Usage

### Generate Profit & Loss Statement

```typescript
import { financialReportsService } from '@/lib/services/financial-reports';

const report = await financialReportsService.generateProfitLoss(
  companyId,
  '2024-01-01',  // period start
  '2024-12-31'   // period end
);

console.log('Net Income:', report.net_income);
console.log('Gross Profit:', report.gross_profit);
```

### Generate Balance Sheet

```typescript
const report = await financialReportsService.generateBalanceSheet(
  companyId,
  '2024-12-31'  // as of date
);

console.log('Total Assets:', report.total_assets);
console.log('Total Liabilities:', report.total_liabilities);
console.log('Total Equity:', report.total_equity);
```

### Generate Cash Flow Statement

```typescript
const report = await financialReportsService.generateCashFlow(
  companyId,
  '2024-01-01',  // period start
  '2024-12-31'   // period end
);

console.log('Net Cash Flow:', report.net_cash_flow);
console.log('Opening Cash:', report.opening_cash);
console.log('Closing Cash:', report.closing_cash);
```

### Generate Comparative Report

```typescript
const comparison = await financialReportsService.generateComparativeReport(
  companyId,
  '2024-01-01',  // current period start
  '2024-12-31',  // current period end
  '2023-01-01',  // previous period start
  '2023-12-31',  // previous period end
  'profit_loss'  // report type
);

console.log('Variance Amount:', comparison.variance.amount);
console.log('Variance Percentage:', comparison.variance.percentage);
```

### Export Report

```typescript
const blob = await financialReportsService.exportReport(report, {
  format: 'pdf',
  include_logo: true,
  include_comparison: false,
  include_notes: true
});

// Download the file
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'financial-report.pdf';
a.click();
```

### Schedule Report

```typescript
const schedule = await financialReportsService.scheduleReport({
  company_id: companyId,
  report_type: 'profit_loss',
  schedule_name: 'Monthly P&L Report',
  frequency: 'monthly',
  day_of_month: 1,
  time: '09:00',
  recipients: ['cfo@company.com', 'finance@company.com'],
  format: 'pdf',
  is_active: true,
  created_by: userId
});
```

### Get Scheduled Reports

```typescript
const schedules = await financialReportsService.getScheduledReports(companyId);

schedules.forEach(schedule => {
  console.log(`${schedule.schedule_name}: Next run at ${schedule.next_run}`);
});
```

## UI Pages

### 1. Profit & Loss Page
**Path**: `/finance/reports/profit-loss`

Features:
- Period selection (preset or custom date range)
- Interactive report generation
- Export to PDF, Excel, CSV
- Print functionality
- Detailed revenue and expense breakdown
- Gross profit and net income highlights

### 2. Balance Sheet Page
**Path**: `/finance/reports/balance-sheet`

Features:
- As-of-date selection
- Side-by-side assets and liabilities display
- Balance verification indicator
- Export and print options
- Hierarchical account display

### 3. Cash Flow Page
**Path**: `/finance/reports/cash-flow`

Features:
- Period selection with presets
- Three-section cash flow display (Operating, Investing, Financing)
- Opening and closing cash balance tracking
- Net cash flow calculation
- Export and print capabilities

## Report Calculation Logic

### Profit & Loss
1. **Revenue**: Sum of all revenue account balances for the period
2. **COGS**: Sum of expense accounts with subtype 'cogs'
3. **Gross Profit**: Revenue - COGS
4. **Operating Expenses**: Sum of expense accounts with subtype 'operating'
5. **Operating Income**: Gross Profit - Operating Expenses
6. **Other Income/Expenses**: Accounts with subtype 'other'
7. **Net Income**: Operating Income + Other Income - Other Expenses

### Balance Sheet
1. **Assets**: Sum of all asset account balances as of date
2. **Liabilities**: Sum of all liability account balances as of date
3. **Equity**: Sum of all equity account balances as of date
4. **Verification**: Assets should equal Liabilities + Equity

### Cash Flow
1. **Operating Activities**: Cash from sales, purchases, payments, receipts
2. **Investing Activities**: Cash from asset purchases/sales
3. **Financing Activities**: Cash from loans, equity transactions
4. **Net Cash Flow**: Sum of all three activities
5. **Closing Cash**: Opening Cash + Net Cash Flow

## Best Practices

1. **Period Selection**
   - Use fiscal periods aligned with your company's fiscal year
   - Ensure consistent period lengths for meaningful comparisons
   - Consider seasonality when analyzing trends

2. **Account Classification**
   - Properly categorize accounts by type and subtype
   - Use consistent account naming conventions
   - Maintain accurate account hierarchies

3. **Data Accuracy**
   - Post all journal entries before generating reports
   - Reconcile accounts regularly
   - Review and correct any imbalances

4. **Report Scheduling**
   - Schedule reports to run after month-end closing
   - Include relevant stakeholders in distribution lists
   - Test schedules before activating

5. **Export and Distribution**
   - Use PDF for formal presentations
   - Use Excel for detailed analysis
   - Use CSV for data integration

## Troubleshooting

### Report Shows Zero Balances
- Ensure journal entries are posted (not draft)
- Verify account types are correctly set
- Check that the period includes relevant transactions

### Balance Sheet Doesn't Balance
- Review all journal entries for debit-credit balance
- Check for unposted entries
- Verify account type classifications

### Cash Flow Shows No Activities
- Ensure cash accounts are properly named (contain "cash")
- Verify journal entries have correct reference types
- Check that transactions are within the selected period

### Schedule Not Running
- Verify schedule is active (is_active = true)
- Check next_run timestamp is in the future
- Ensure recipients list is not empty
- Review system logs for errors

## Future Enhancements

1. **Advanced Features**
   - Multi-currency reporting
   - Consolidated financial statements
   - Budget vs actual comparison
   - Financial ratio calculations
   - Drill-down to transaction details

2. **Visualization**
   - Interactive charts and graphs
   - Trend analysis visualizations
   - Dashboard widgets
   - Mobile-optimized views

3. **Export Enhancements**
   - Custom report templates
   - Branded PDF layouts
   - Excel with formulas and formatting
   - XBRL export for regulatory compliance

4. **Automation**
   - AI-powered insights and anomaly detection
   - Automated variance analysis
   - Predictive cash flow forecasting
   - Smart scheduling based on closing patterns

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review the database migration file for schema details
3. Examine the service implementation for calculation logic
4. Contact the development team for assistance

