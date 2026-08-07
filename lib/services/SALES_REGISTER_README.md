# Sales Register Service

Comprehensive sales register management with separate B2B and B2C registers and automatic GSTR-1 classification for Indian GST compliance.

## Overview

The Sales Register Service provides:
- **Separate B2B and B2C Registers**: Automatically classified based on customer type
- **GSTR-1 Classification**: Automatic classification for GST return filing
- **Tax Breakup**: Automatic CGST/SGST/IGST calculation based on supply type
- **E-Invoice & E-Waybill Tracking**: Identifies invoices requiring compliance documents
- **GSTR-1 Summaries**: Pre-calculated summaries for tax filing

## Requirements

**Requirement 2.10**: Maintain separate sales registers for B2B and B2C with automatic GSTR-1 classification

## Database Schema

### Views

#### v_b2b_sales_register
B2B sales register with GSTR-1 classification for business-to-business transactions.

**Key Fields:**
- `gstr1_classification`: 'B2B_INTRASTATE' | 'B2B_INTERSTATE'
- `supply_type`: 'INTRASTATE' | 'INTERSTATE'
- `cgst_amount`, `sgst_amount`, `igst_amount`: Tax breakup
- `einvoice_required`: Boolean flag for e-invoice requirement
- `ewaybill_required`: Boolean flag for e-waybill requirement
- `days_overdue`: Days past due date

#### v_b2c_sales_register
B2C sales register with GSTR-1 classification for business-to-consumer transactions.

**Key Fields:**
- `gstr1_classification`: 'B2C_WITH_GSTIN' | 'B2C_LARGE' | 'B2C_SMALL'
- `payment_method`: 'cash' | 'upi' | 'card' | 'credit'
- `receipt_generated`: Boolean flag
- `receipt_number`: Receipt reference

#### v_sales_register
Combined sales register (union of B2B and B2C).

#### v_gstr1_b2b_summary
GSTR-1 B2B summary for tax filing (Tables 4A, 4B, 4C, 6B, 6C).

#### v_gstr1_b2c_summary
GSTR-1 B2C summary for tax filing (Table 7).

#### v_gstr1_hsn_summary
GSTR-1 HSN-wise summary for tax filing (Table 12).

## API Usage

### Get B2B Sales Register

```typescript
import { salesRegisterService } from '@/lib/services/sales-register';

const b2bRegister = await salesRegisterService.getB2BSalesRegister(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
    supply_type: 'INTERSTATE',
    einvoice_required: true,
  }
);
```

### Get B2C Sales Register

```typescript
const b2cRegister = await salesRegisterService.getB2CSalesRegister(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
    gstr1_classification: 'B2C_LARGE',
  }
);
```

### Get Combined Sales Register

```typescript
const salesRegister = await salesRegisterService.getSalesRegister(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
  }
);
```

### Get GSTR-1 Summary

```typescript
const gstr1Summary = await salesRegisterService.getGSTR1Summary(
  companyId,
  '2024-01-01' // First day of tax period
);

// Returns array of summaries:
// [
//   {
//     section: 'B2B',
//     classification: 'B2B_INTERSTATE',
//     invoice_count: 50,
//     taxable_value: 1000000,
//     cgst: 0,
//     sgst: 0,
//     igst: 180000,
//     cess: 0,
//     total_value: 1180000
//   },
//   ...
// ]
```

### Get Sales Register Statistics

```typescript
const stats = await salesRegisterService.getSalesRegisterStats(
  companyId,
  '2024-01-01',
  '2024-01-31'
);

// Returns:
// {
//   total_invoices: 150,
//   total_value: 5000000,
//   b2b_invoices: 100,
//   b2b_value: 4000000,
//   b2c_invoices: 50,
//   b2c_value: 1000000,
//   intrastate_value: 3000000,
//   interstate_value: 2000000,
//   cgst_total: 270000,
//   sgst_total: 270000,
//   igst_total: 360000,
//   cess_total: 0
// }
```

### Export to CSV

```typescript
const csv = await salesRegisterService.exportSalesRegisterToCSV(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
  },
  'B2B' // or 'B2C' or 'ALL'
);

// Returns CSV string ready for download
```

### Get Invoices Requiring E-Invoice

```typescript
const einvoices = await salesRegisterService.getInvoicesRequiringEInvoice(
  companyId,
  '2024-01-01',
  '2024-01-31'
);

// Returns B2B invoices with total_amount >= ₹10 lakh
```

### Get Invoices Requiring E-Waybill

```typescript
const ewaybills = await salesRegisterService.getInvoicesRequiringEWaybill(
  companyId,
  '2024-01-01',
  '2024-01-31'
);

// Returns invoices with total_amount >= ₹50,000
```

### Get Overdue B2B Invoices

```typescript
const overdueInvoices = await salesRegisterService.getOverdueB2BInvoices(
  companyId
);

// Returns B2B invoices with days_overdue > 0
```

## API Endpoints

### GET /api/sales-register/b2b
Get B2B sales register.

**Query Parameters:**
- `company_id` (required): Company UUID
- `from_date`: Start date (YYYY-MM-DD)
- `to_date`: End date (YYYY-MM-DD)
- `customer_id`: Filter by customer
- `status`: Filter by invoice status
- `gstr1_classification`: Filter by classification
- `supply_type`: 'INTRASTATE' | 'INTERSTATE'
- `einvoice_required`: 'true' | 'false'
- `ewaybill_required`: 'true' | 'false'

**Example:**
```bash
GET /api/sales-register/b2b?company_id=xxx&from_date=2024-01-01&to_date=2024-01-31&supply_type=INTERSTATE
```

### GET /api/sales-register/b2c
Get B2C sales register.

**Query Parameters:**
- `company_id` (required): Company UUID
- `from_date`: Start date
- `to_date`: End date
- `customer_id`: Filter by customer
- `status`: Filter by invoice status
- `gstr1_classification`: Filter by classification
- `supply_type`: 'INTRASTATE' | 'INTERSTATE'

### GET /api/sales-register
Get combined sales register (B2B + B2C).

**Query Parameters:**
- `company_id` (required): Company UUID
- `from_date`: Start date
- `to_date`: End date
- `customer_id`: Filter by customer
- `status`: Filter by invoice status
- `supply_type`: 'INTRASTATE' | 'INTERSTATE'

### GET /api/sales-register/gstr1-summary
Get GSTR-1 summary for tax filing.

**Query Parameters:**
- `company_id` (required): Company UUID
- `tax_period` (required): Tax period (YYYY-MM-01)

**Example:**
```bash
GET /api/sales-register/gstr1-summary?company_id=xxx&tax_period=2024-01-01
```

### GET /api/sales-register/stats
Get sales register statistics.

**Query Parameters:**
- `company_id` (required): Company UUID
- `from_date` (required): Start date
- `to_date` (required): End date

### GET /api/sales-register/export
Export sales register to CSV.

**Query Parameters:**
- `company_id` (required): Company UUID
- `type`: 'B2B' | 'B2C' | 'ALL' (default: 'ALL')
- `from_date`: Start date
- `to_date`: End date
- `customer_id`: Filter by customer
- `status`: Filter by invoice status
- `supply_type`: 'INTRASTATE' | 'INTERSTATE'

**Example:**
```bash
GET /api/sales-register/export?company_id=xxx&type=B2B&from_date=2024-01-01&to_date=2024-01-31
```

## GSTR-1 Classification Rules

### B2B Classification
- **B2B_INTRASTATE**: Intrastate B2B transactions (CGST + SGST)
- **B2B_INTERSTATE**: Interstate B2B transactions (IGST)

### B2C Classification
- **B2C_WITH_GSTIN**: B2C transactions with GSTIN provided
- **B2C_LARGE**: B2C transactions ≥ ₹2.5 lakh without GSTIN
- **B2C_SMALL**: B2C transactions < ₹2.5 lakh without GSTIN

### E-Invoice Requirements
- **Required**: B2B invoices with total_amount ≥ ₹10 lakh
- **Not Required**: B2C invoices below threshold

### E-Waybill Requirements
- **Required**: All invoices (B2B and B2C) with total_amount ≥ ₹50,000

## Tax Calculation Logic

### Intrastate Supply
- **CGST**: tax_amount / 2
- **SGST**: tax_amount / 2
- **IGST**: 0

### Interstate Supply
- **CGST**: 0
- **SGST**: 0
- **IGST**: tax_amount

## Database Functions

### get_b2b_sales_register(company_id, from_date, to_date)
Returns B2B sales register for a period.

### get_b2c_sales_register(company_id, from_date, to_date)
Returns B2C sales register for a period.

### get_gstr1_summary(company_id, tax_period)
Returns GSTR-1 summary for a tax period.

## Integration with Invoice Workflows

The sales register automatically integrates with:
- **B2B Invoice Workflow** (`lib/services/b2b-invoice-workflow.ts`)
- **B2C Invoice Workflow** (`lib/services/b2c-invoice-workflow.ts`)

When invoices are created through these workflows, they automatically appear in the appropriate sales register with correct GSTR-1 classification.

## Performance Considerations

- All views are indexed for optimal query performance
- Use date range filters to limit result sets
- Export large datasets using the CSV export function
- GSTR-1 summaries are pre-calculated for fast retrieval

## Testing

```typescript
// Test B2B register
const b2bRegister = await salesRegisterService.getB2BSalesRegister(companyId);
console.log(`B2B Invoices: ${b2bRegister.length}`);

// Test B2C register
const b2cRegister = await salesRegisterService.getB2CSalesRegister(companyId);
console.log(`B2C Invoices: ${b2cRegister.length}`);

// Test GSTR-1 summary
const summary = await salesRegisterService.getGSTR1Summary(companyId, '2024-01-01');
console.log('GSTR-1 Summary:', summary);

// Test statistics
const stats = await salesRegisterService.getSalesRegisterStats(
  companyId,
  '2024-01-01',
  '2024-01-31'
);
console.log('Sales Stats:', stats);
```

## Migration

Run the migration to create views and functions:

```bash
psql -d your_database -f sql/sales_registers_migration.sql
```

## Related Services

- **B2B Invoice Workflow**: `lib/services/b2b-invoice-workflow.ts`
- **B2C Invoice Workflow**: `lib/services/b2c-invoice-workflow.ts`
- **Invoice Service**: `lib/services/invoice.ts`
- **Tax Service**: `lib/services/tax.ts`

## Support

For issues or questions, refer to:
- Requirements: `.kiro/specs/production-readiness/requirements.md` (Requirement 2.10)
- Design: `.kiro/specs/production-readiness/design.md`
- Tasks: `.kiro/specs/production-readiness/tasks.md` (Task 2.4)
