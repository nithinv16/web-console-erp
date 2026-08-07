# Tax Rate Management - Quick Start Guide

## Overview

The Tax Rate Management system allows you to manage HSN-based GST rates with full history tracking and bulk update capabilities.

## Quick Setup

### 1. Database Setup

Run the SQL migration to create the necessary database functions:

```bash
psql -d your_database -f sql/tax_rate_management_functions.sql
```

The base tables (`hsn_tax_rates`, `state_tax_rules`) are already created by the production readiness migration.

### 2. Verify Installation

Check that the tables exist:

```sql
SELECT COUNT(*) FROM hsn_tax_rates;
SELECT COUNT(*) FROM state_tax_rules;
```

## Common Use Cases

### 1. Add a New HSN Tax Rate

```typescript
import { taxRateManager } from '@/lib/services/tax-rate-manager';

await taxRateManager.createRate({
  hsn_code: '8471',
  description: 'Automatic data processing machines',
  cgst_rate: 9.00,
  sgst_rate: 9.00,
  igst_rate: 18.00,
  cess_rate: 0.00,
  effective_from: '2024-01-01'
});
```

### 2. Update Tax Rate (GST Council Change)

```typescript
// This creates a new version and closes the old one
await taxRateManager.updateRate('8471', {
  hsn_code: '8471',
  cgst_rate: 6.00,
  sgst_rate: 6.00,
  igst_rate: 12.00,
  effective_from: '2024-07-01'
});
```

### 3. Bulk Update Multiple Rates

```typescript
const result = await taxRateManager.bulkUpdateRates({
  effective_from: '2024-07-01',
  reason: 'GST Council decision dated 2024-06-15',
  updates: [
    {
      hsn_code: '2202',
      cgst_rate: 6.00,
      sgst_rate: 6.00,
      igst_rate: 12.00,
      description: 'Waters, including mineral waters'
    },
    {
      hsn_code: '2201',
      cgst_rate: 6.00,
      sgst_rate: 6.00,
      igst_rate: 12.00,
      description: 'Natural mineral waters'
    }
  ]
});

console.log(`Updated ${result.success.length} rates`);
if (result.failed.length > 0) {
  console.error('Failed updates:', result.failed);
}
```

### 4. Get Current Rate

```typescript
// Get rate effective today
const currentRate = await taxRateManager.getCurrentRate('8471');
console.log(`Current IGST: ${currentRate.igst_rate}%`);

// Get rate as of specific date
const historicalRate = await taxRateManager.getCurrentRate('8471', '2023-06-15');
console.log(`IGST on 2023-06-15: ${historicalRate.igst_rate}%`);
```

### 5. View Rate History

```typescript
const history = await taxRateManager.getRateHistory('8471');

console.log(`HSN Code: ${history.hsn_code}`);
console.log(`Current Rate: ${history.current_rate.igst_rate}%`);
console.log(`\nHistory:`);

history.rates.forEach(rate => {
  console.log(`  ${rate.effective_from} to ${rate.effective_to || 'present'}: ${rate.igst_rate}%`);
});
```

### 6. Search Rates

```typescript
const { rates, total } = await taxRateManager.searchRates({
  search: 'computer',
  is_active: true,
  limit: 10
});

console.log(`Found ${total} rates matching "computer"`);
rates.forEach(rate => {
  console.log(`${rate.hsn_code}: ${rate.description} - ${rate.igst_rate}%`);
});
```

### 7. View Upcoming Rate Changes

```typescript
const upcomingChanges = await taxRateManager.getUpcomingRateChanges();

console.log(`${upcomingChanges.length} rate changes scheduled:`);
upcomingChanges.forEach(change => {
  console.log(`  ${change.hsn_code}: ${change.igst_rate}% from ${change.effective_from}`);
});
```

## API Usage Examples

### Using REST API

#### Get Current Rate
```bash
curl http://localhost:3000/api/tax/rates/8471
```

#### Search Rates
```bash
curl "http://localhost:3000/api/tax/rates?search=computer&is_active=true&limit=10"
```

#### Create New Rate
```bash
curl -X POST http://localhost:3000/api/tax/rates \
  -H "Content-Type: application/json" \
  -d '{
    "hsn_code": "8471",
    "description": "Automatic data processing machines",
    "cgst_rate": 9.00,
    "sgst_rate": 9.00,
    "igst_rate": 18.00,
    "effective_from": "2024-01-01"
  }'
```

#### Update Rate
```bash
curl -X PUT http://localhost:3000/api/tax/rates \
  -H "Content-Type: application/json" \
  -d '{
    "hsn_code": "8471",
    "cgst_rate": 6.00,
    "sgst_rate": 6.00,
    "igst_rate": 12.00,
    "effective_from": "2024-07-01"
  }'
```

#### Bulk Update
```bash
curl -X POST http://localhost:3000/api/tax/rates/bulk-update \
  -H "Content-Type: application/json" \
  -d '{
    "effective_from": "2024-07-01",
    "reason": "GST Council decision",
    "updates": [
      {
        "hsn_code": "2202",
        "cgst_rate": 6.00,
        "sgst_rate": 6.00,
        "igst_rate": 12.00
      },
      {
        "hsn_code": "2201",
        "cgst_rate": 6.00,
        "sgst_rate": 6.00,
        "igst_rate": 12.00
      }
    ]
  }'
```

#### Get Rate History
```bash
curl http://localhost:3000/api/tax/rates/8471/history
```

#### Get Upcoming Changes
```bash
curl http://localhost:3000/api/tax/rates/upcoming-changes
```

## Integration with Tax Calculation

The tax calculation engine automatically uses the correct rate based on transaction date:

```typescript
import { TaxCalculationEngine } from '@/lib/services/tax-calculation-engine';

const engine = new TaxCalculationEngine();

const result = await engine.calculateTax({
  taxable_amount: 10000,
  hsn_code: '8471',
  seller_state_code: 'MH',
  buyer_state_code: 'GJ',
  transaction_date: '2024-01-15'
});

console.log(`Tax calculated using rate effective on ${result.transaction_date}`);
console.log(`IGST: ₹${result.igst_amount}`);
```

## Best Practices

1. **Schedule Changes in Advance**: Set effective dates for future rate changes
2. **Use Bulk Updates**: For GST Council changes affecting multiple HSN codes
3. **Maintain Descriptions**: Keep HSN descriptions accurate and up-to-date
4. **Validate Before Applying**: Check warnings before bulk updates
5. **Document Reasons**: Include reason field in bulk updates for audit trail

## Common Scenarios

### Scenario 1: GST Council Announces Rate Change

```typescript
// GST Council reduces rate from 18% to 12% effective July 1, 2024
await taxRateManager.bulkUpdateRates({
  effective_from: '2024-07-01',
  reason: 'GST Council 53rd meeting decision dated 2024-06-22',
  updates: [
    { hsn_code: '2202', cgst_rate: 6, sgst_rate: 6, igst_rate: 12 },
    { hsn_code: '2201', cgst_rate: 6, sgst_rate: 6, igst_rate: 12 }
  ]
});
```

### Scenario 2: Correcting a Rate

```typescript
// Immediately correct an incorrect rate
await taxRateManager.updateRate('8471', {
  hsn_code: '8471',
  cgst_rate: 9.00,
  sgst_rate: 9.00,
  igst_rate: 18.00,
  effective_from: new Date().toISOString().split('T')[0] // Today
});
```

### Scenario 3: Historical Invoice Recalculation

```typescript
// Recalculate tax for an old invoice using historical rate
const invoiceDate = '2023-03-15';
const rate = await taxRateManager.getCurrentRate('8471', invoiceDate);

const taxAmount = (invoiceAmount * rate.igst_rate) / 100;
console.log(`Tax on ${invoiceDate}: ₹${taxAmount}`);
```

## Troubleshooting

### Issue: Rate not found
**Solution**: Check if HSN code exists and is active for the specified date

```typescript
const rate = await taxRateManager.getCurrentRate('8471', '2024-01-01');
if (!rate) {
  console.log('No rate found for this HSN code on this date');
}
```

### Issue: Validation error on bulk update
**Solution**: Check individual errors in the response

```typescript
const result = await taxRateManager.bulkUpdateRates({ ... });
if (result.failed.length > 0) {
  result.failed.forEach(failure => {
    console.error(`${failure.hsn_code}: ${failure.error}`);
  });
}
```

### Issue: CGST + SGST ≠ IGST warning
**Solution**: Ensure rates are consistent

```typescript
// Correct: CGST 9% + SGST 9% = IGST 18%
await taxRateManager.createRate({
  hsn_code: '8471',
  cgst_rate: 9.00,
  sgst_rate: 9.00,
  igst_rate: 18.00,
  effective_from: '2024-01-01'
});
```

## Next Steps

- Review the [full documentation](lib/services/TAX_RATE_MANAGEMENT_README.md)
- Explore the [tax calculation engine](lib/services/tax-calculation-engine.ts)
- Check the [API routes](app/api/tax/rates/)
- Review [database functions](sql/tax_rate_management_functions.sql)

## Support

For issues or questions:
1. Check the validation errors in API responses
2. Review the rate history to understand changes
3. Verify effective dates are correct
4. Ensure HSN codes are valid
