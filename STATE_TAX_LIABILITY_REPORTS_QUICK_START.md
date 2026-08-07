# State-wise Tax Liability Reports - Quick Start Guide

## Overview

The State-wise Tax Liability Reports feature provides comprehensive reporting of CGST, SGST, IGST, and cess payable to each Indian state. This is essential for GST compliance and understanding your tax obligations across different states.

**Requirement:** 3.9 - Generate state-wise tax liability reports showing CGST, SGST, IGST, and cess payable to each state

## Features

### 1. Comprehensive Tax Breakdown
- **CGST (Central GST)**: Tax payable to central government for intrastate transactions
- **SGST (State GST)**: Tax payable to state government for intrastate transactions
- **IGST (Integrated GST)**: Tax payable for interstate transactions
- **Cess**: Additional cess applicable (e.g., Kerala Flood Cess)

### 2. Multiple Reporting Views
- **State-wise**: Aggregate tax liability by state
- **Monthly**: View tax liability trends over time
- **State & Month**: Combined view for detailed analysis

### 3. Transaction Analysis
- Intrastate vs Interstate transaction counts
- Taxable amount breakdowns
- Transaction-level drill-down capability

### 4. Export Capabilities
- Export to CSV for further analysis
- Formatted reports for compliance documentation

## Usage

### Accessing the Report

Navigate to: `/tax/state-liability-report`

### Generating a Report

1. **Select Date Range**
   - Choose start date and end date
   - Default is current month

2. **Choose Grouping**
   - State: Aggregate by state only
   - Month: Aggregate by month only
   - State & Month: Combined grouping

3. **Click Generate**
   - Report generates in seconds
   - View summary cards at the top
   - Detailed breakdown in tables below

### Understanding the Report

#### Summary Cards
- **Total CGST**: Sum of all CGST across states
- **Total SGST**: Sum of all SGST across states
- **Total IGST**: Sum of all IGST across states
- **Total Tax Liability**: Combined tax obligation

#### State-wise Breakdown Table
Each row shows:
- State name and code
- CGST, SGST, IGST, and Cess amounts
- Total tax liability for that state
- Transaction counts (intrastate/interstate)
- Total taxable amount

#### Monthly Breakdown (if selected)
- Month and year
- State-wise tax breakdown per month
- Useful for trend analysis

### Exporting Reports

Click the **CSV** button to download the report in CSV format. The file includes:
- Summary section with totals
- State-wise breakdown with all columns
- Filename format: `state-tax-liability-YYYY-MM-DD-to-YYYY-MM-DD.csv`

## API Usage

### Generate Report

```typescript
GET /api/tax/state-liability-report

Query Parameters:
- start_date: string (YYYY-MM-DD) - Required
- end_date: string (YYYY-MM-DD) - Required
- company_id: string - Optional
- transaction_type: 'sales' | 'purchases' | 'both' - Optional
- group_by: 'state' | 'month' | 'state_and_month' - Optional
- include_transaction_details: boolean - Optional
- format: 'json' | 'csv' - Optional (default: json)

Response (JSON):
{
  "report_date": "2024-01-15T10:30:00Z",
  "start_date": "2024-01-01",
  "end_date": "2024-01-31",
  "summary": {
    "total_cgst": 50000.00,
    "total_sgst": 50000.00,
    "total_igst": 75000.00,
    "total_cess": 5000.00,
    "total_tax_liability": 180000.00,
    "total_taxable_amount": 1000000.00,
    "total_transactions": 150,
    "states_count": 5
  },
  "state_liabilities": [
    {
      "state_code": "MH",
      "state_name": "Maharashtra",
      "cgst_amount": 30000.00,
      "sgst_amount": 30000.00,
      "igst_amount": 40000.00,
      "cess_amount": 3000.00,
      "total_tax_liability": 103000.00,
      "intrastate_transaction_count": 50,
      "interstate_transaction_count": 30,
      "total_transaction_count": 80,
      "intrastate_taxable_amount": 333333.33,
      "interstate_taxable_amount": 222222.22,
      "total_taxable_amount": 555555.55
    }
    // ... more states
  ]
}
```

### Example API Calls

```bash
# Get report for current month
curl "http://localhost:3000/api/tax/state-liability-report?start_date=2024-01-01&end_date=2024-01-31"

# Get monthly breakdown
curl "http://localhost:3000/api/tax/state-liability-report?start_date=2024-01-01&end_date=2024-03-31&group_by=month"

# Export to CSV
curl "http://localhost:3000/api/tax/state-liability-report?start_date=2024-01-01&end_date=2024-01-31&format=csv" > report.csv

# Include transaction details
curl "http://localhost:3000/api/tax/state-liability-report?start_date=2024-01-01&end_date=2024-01-31&include_transaction_details=true"
```

## Service Usage

### In Your Code

```typescript
import { stateTaxLiabilityReportsService } from '@/lib/services/state-tax-liability-reports';

// Generate report
const report = await stateTaxLiabilityReportsService.generateReport({
  start_date: '2024-01-01',
  end_date: '2024-01-31',
  group_by: 'state',
  include_transaction_details: false
});

// Export to CSV
const csv = stateTaxLiabilityReportsService.exportToCSV(report);
```

## Data Requirements

### Database Tables Used

1. **invoices**: Main invoice table with state codes
2. **invoice_line_items**: Line items with tax calculations
3. **state_tax_rules**: State master data with names

### Required Fields

Invoices must have:
- `seller_state_code`: State code of seller
- `buyer_state_code`: State code of buyer
- `invoice_date`: Transaction date

Invoice line items must have:
- `taxable_amount`: Base amount before tax
- `cgst_amount`: CGST calculated
- `sgst_amount`: SGST calculated
- `igst_amount`: IGST calculated
- `cess_amount`: Cess calculated

## Use Cases

### 1. Monthly GST Filing
Generate report for the month to understand tax liability before filing GSTR-3B.

```typescript
const report = await stateTaxLiabilityReportsService.generateReport({
  start_date: '2024-01-01',
  end_date: '2024-01-31',
  group_by: 'state'
});

console.log(`Total CGST to pay: ₹${report.summary.total_cgst}`);
console.log(`Total SGST to pay: ₹${report.summary.total_sgst}`);
console.log(`Total IGST to pay: ₹${report.summary.total_igst}`);
```

### 2. Quarterly Analysis
Compare tax liability across quarters.

```typescript
const q1Report = await stateTaxLiabilityReportsService.generateReport({
  start_date: '2024-01-01',
  end_date: '2024-03-31',
  group_by: 'month'
});

// Analyze monthly trends
q1Report.monthly_liabilities?.forEach(month => {
  console.log(`${month.month_name}: ₹${month.total_tax_liability}`);
});
```

### 3. State-wise Compliance Check
Identify states with highest tax liability.

```typescript
const report = await stateTaxLiabilityReportsService.generateReport({
  start_date: '2024-01-01',
  end_date: '2024-12-31',
  group_by: 'state'
});

// Top 5 states by tax liability
const topStates = report.state_liabilities.slice(0, 5);
topStates.forEach(state => {
  console.log(`${state.state_name}: ₹${state.total_tax_liability}`);
});
```

### 4. Audit Preparation
Generate comprehensive report with transaction details for audit.

```typescript
const auditReport = await stateTaxLiabilityReportsService.generateReport({
  start_date: '2023-04-01',
  end_date: '2024-03-31',
  group_by: 'state_and_month',
  include_transaction_details: true
});

// Export for auditor
const csv = stateTaxLiabilityReportsService.exportToCSV(auditReport);
```

## Best Practices

### 1. Regular Monitoring
- Generate reports monthly before GST filing
- Review state-wise breakdown for anomalies
- Track trends over time

### 2. Data Accuracy
- Ensure all invoices have correct state codes
- Validate tax calculations before generating reports
- Reconcile with GST portal data

### 3. Performance
- Use date ranges wisely (avoid very large ranges)
- Enable transaction details only when needed
- Cache reports for frequently accessed periods

### 4. Compliance
- Keep reports for 7 years as per GST regulations
- Export to CSV for record-keeping
- Cross-verify with GSTR-1 and GSTR-3B

## Troubleshooting

### Issue: Report shows zero tax liability

**Possible Causes:**
- No invoices in the selected date range
- Invoices missing tax calculations
- State codes not set on invoices

**Solution:**
```typescript
// Check if invoices exist
const { data } = await supabase
  .from('invoices')
  .select('count')
  .gte('invoice_date', start_date)
  .lte('invoice_date', end_date);

// Verify tax calculations
const { data: lineItems } = await supabase
  .from('invoice_line_items')
  .select('cgst_amount, sgst_amount, igst_amount')
  .limit(10);
```

### Issue: State names showing as codes

**Possible Cause:**
- State tax rules table not populated

**Solution:**
```sql
-- Verify state_tax_rules table
SELECT state_code, state_name FROM state_tax_rules WHERE is_active = true;

-- If empty, run migration
-- sql/production_readiness_migration.sql
```

### Issue: Intrastate/Interstate counts incorrect

**Possible Cause:**
- Seller or buyer state codes missing

**Solution:**
```typescript
// Validate state codes
const { data: invalidInvoices } = await supabase
  .from('invoices')
  .select('id, invoice_number, seller_state_code, buyer_state_code')
  .or('seller_state_code.is.null,buyer_state_code.is.null');

// Fix missing state codes
```

## Related Features

- **Tax Calculation Engine**: Calculates CGST/SGST/IGST for invoices
- **State Tax Rules**: Master data for all Indian states
- **GST Filing Service**: Uses these reports for return preparation
- **Invoice Management**: Source of tax data

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review the API documentation
3. Verify database schema and data
4. Contact support with specific error messages

## Changelog

### Version 1.0.0 (Initial Release)
- State-wise tax liability aggregation
- CGST, SGST, IGST, and cess breakdown
- Monthly grouping option
- CSV export functionality
- Transaction-level drill-down
- Comprehensive UI with summary cards
