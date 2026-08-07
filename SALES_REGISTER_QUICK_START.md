# Sales Register Quick Start Guide

This guide helps you quickly set up and use the Sales Register system for B2B and B2C invoice tracking with automatic GSTR-1 classification.

## 🚀 Quick Setup

### 1. Run Database Migration

```bash
# Apply the sales register migration
psql -d your_database -f sql/sales_registers_migration.sql
```

This creates:
- ✅ B2B sales register view
- ✅ B2C sales register view
- ✅ Combined sales register view
- ✅ GSTR-1 summary views
- ✅ Helper functions for reporting

### 2. Verify Installation

```sql
-- Check if views are created
SELECT * FROM v_b2b_sales_register LIMIT 1;
SELECT * FROM v_b2c_sales_register LIMIT 1;
SELECT * FROM v_gstr1_b2b_summary LIMIT 1;
```

## 📊 Basic Usage

### View B2B Sales Register

```typescript
import { salesRegisterService } from '@/lib/services/sales-register';

// Get all B2B invoices for current month
const b2bRegister = await salesRegisterService.getB2BSalesRegister(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
  }
);

console.log(`Total B2B Invoices: ${b2bRegister.length}`);
```

### View B2C Sales Register

```typescript
// Get all B2C invoices for current month
const b2cRegister = await salesRegisterService.getB2CSalesRegister(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
  }
);

console.log(`Total B2C Invoices: ${b2cRegister.length}`);
```

### Get GSTR-1 Summary

```typescript
// Get GSTR-1 summary for January 2024
const gstr1Summary = await salesRegisterService.getGSTR1Summary(
  companyId,
  '2024-01-01' // First day of month
);

console.log('GSTR-1 Summary:', gstr1Summary);
```

## 🔍 Common Queries

### Filter by Supply Type

```typescript
// Get only interstate B2B invoices
const interstateB2B = await salesRegisterService.getB2BSalesRegister(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
    supply_type: 'INTERSTATE',
  }
);
```

### Get Invoices Requiring E-Invoice

```typescript
// Get B2B invoices that need e-invoice (≥ ₹10 lakh)
const einvoices = await salesRegisterService.getInvoicesRequiringEInvoice(
  companyId,
  '2024-01-01',
  '2024-01-31'
);

console.log(`Invoices requiring e-invoice: ${einvoices.length}`);
```

### Get Invoices Requiring E-Waybill

```typescript
// Get invoices that need e-waybill (≥ ₹50,000)
const ewaybills = await salesRegisterService.getInvoicesRequiringEWaybill(
  companyId,
  '2024-01-01',
  '2024-01-31'
);

console.log(`Invoices requiring e-waybill: ${ewaybills.length}`);
```

### Get Overdue B2B Invoices

```typescript
// Get all overdue B2B invoices
const overdueInvoices = await salesRegisterService.getOverdueB2BInvoices(
  companyId
);

console.log(`Overdue invoices: ${overdueInvoices.length}`);
```

## 📈 Statistics & Reports

### Get Sales Statistics

```typescript
const stats = await salesRegisterService.getSalesRegisterStats(
  companyId,
  '2024-01-01',
  '2024-01-31'
);

console.log('Sales Statistics:');
console.log(`Total Invoices: ${stats.total_invoices}`);
console.log(`Total Value: ₹${stats.total_value.toLocaleString()}`);
console.log(`B2B: ${stats.b2b_invoices} invoices, ₹${stats.b2b_value.toLocaleString()}`);
console.log(`B2C: ${stats.b2c_invoices} invoices, ₹${stats.b2c_value.toLocaleString()}`);
console.log(`CGST: ₹${stats.cgst_total.toLocaleString()}`);
console.log(`SGST: ₹${stats.sgst_total.toLocaleString()}`);
console.log(`IGST: ₹${stats.igst_total.toLocaleString()}`);
```

### Export to CSV

```typescript
// Export B2B register to CSV
const csv = await salesRegisterService.exportSalesRegisterToCSV(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
  },
  'B2B'
);

// Save or download the CSV
// csv contains the complete CSV string
```

## 🌐 API Endpoints

### Get B2B Register via API

```bash
GET /api/sales-register/b2b?company_id=xxx&from_date=2024-01-01&to_date=2024-01-31
```

### Get B2C Register via API

```bash
GET /api/sales-register/b2c?company_id=xxx&from_date=2024-01-01&to_date=2024-01-31
```

### Get GSTR-1 Summary via API

```bash
GET /api/sales-register/gstr1-summary?company_id=xxx&tax_period=2024-01-01
```

### Get Statistics via API

```bash
GET /api/sales-register/stats?company_id=xxx&from_date=2024-01-01&to_date=2024-01-31
```

### Export to CSV via API

```bash
GET /api/sales-register/export?company_id=xxx&type=B2B&from_date=2024-01-01&to_date=2024-01-31
```

## 📋 GSTR-1 Classifications

### B2B Classifications
- **B2B_INTRASTATE**: Same state transactions (CGST + SGST)
- **B2B_INTERSTATE**: Different state transactions (IGST)

### B2C Classifications
- **B2C_WITH_GSTIN**: B2C with GSTIN provided
- **B2C_LARGE**: B2C ≥ ₹2.5 lakh without GSTIN
- **B2C_SMALL**: B2C < ₹2.5 lakh without GSTIN

## 🔧 Advanced Filtering

```typescript
// Complex filter example
const filteredRegister = await salesRegisterService.getB2BSalesRegister(
  companyId,
  {
    from_date: '2024-01-01',
    to_date: '2024-01-31',
    supply_type: 'INTERSTATE',
    gstr1_classification: 'B2B_INTERSTATE',
    einvoice_required: true,
    status: 'paid',
  }
);
```

## 💡 Tips

1. **Date Ranges**: Always use date filters to improve performance
2. **Tax Period**: Use first day of month for GSTR-1 summaries (e.g., '2024-01-01')
3. **Export**: Use CSV export for large datasets
4. **Caching**: Consider caching GSTR-1 summaries as they don't change frequently
5. **Monitoring**: Track invoices requiring e-invoice/e-waybill daily

## 🔗 Integration

The sales register automatically integrates with:
- B2B Invoice Workflow
- B2C Invoice Workflow
- Invoice Service

When you create invoices using these services, they automatically appear in the appropriate register with correct classification.

## 📚 Related Documentation

- **Full Documentation**: `lib/services/SALES_REGISTER_README.md`
- **Requirements**: `.kiro/specs/production-readiness/requirements.md` (Requirement 2.10)
- **Design**: `.kiro/specs/production-readiness/design.md`
- **B2B Workflow**: `B2B_INVOICE_WORKFLOW_QUICK_START.md`
- **B2C Workflow**: `B2C_INVOICE_WORKFLOW_QUICK_START.md`

## ❓ Troubleshooting

### No data in sales register?
- Ensure invoices are created through B2B/B2C workflow services
- Check that `b2b_invoice_metadata` or `b2c_invoice_metadata` tables have data
- Verify customer `customer_type` is set to 'B2B' or 'B2C'

### GSTR-1 summary returns empty?
- Verify tax_period format is 'YYYY-MM-01'
- Check that invoices exist for that month
- Ensure invoices are not in 'cancelled' status

### Tax amounts are zero?
- Verify invoice items have tax_rate and tax_amount set
- Check that company and customer addresses have state information
- Ensure HSN codes are assigned to products

## 🎯 Next Steps

1. ✅ Set up sales register views
2. ✅ Test with sample invoices
3. ✅ Generate GSTR-1 summary
4. ⏭️ Integrate with e-invoice service
5. ⏭️ Integrate with e-waybill service
6. ⏭️ Set up automated GST filing

## 📞 Support

For issues or questions:
- Check the full documentation in `lib/services/SALES_REGISTER_README.md`
- Review the migration file: `sql/sales_registers_migration.sql`
- Refer to the service code: `lib/services/sales-register.ts`
