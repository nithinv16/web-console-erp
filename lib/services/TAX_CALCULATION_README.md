# Tax Calculation Engine

## Overview

The Tax Calculation Engine provides comprehensive GST tax calculation for Indian businesses, supporting state-wise tax rules, reverse charge mechanism, SEZ supplies, and exports.

## Features

✅ **Auto-determine Supply Type** (Requirement 3.2)
- Automatically determines intrastate (CGST+SGST) vs interstate (IGST) based on seller and buyer locations
- Handles place of supply rules for goods and services

✅ **HSN-based Tax Rates** (Requirement 3.3)
- Applies correct GST rates based on HSN code
- Supports effective date-based rate lookup
- Maintains rate history

✅ **Reverse Charge Mechanism** (Requirement 3.5)
- Handles reverse charge scenarios (GTA, Advocate services, etc.)
- Automatically determines tax liability (seller vs buyer)

✅ **SEZ Zero-rated Supply** (Requirement 3.6)
- Supports SEZ supplies with zero tax
- Handles export transactions

✅ **State-specific Rules** (Requirement 3.4)
- Supports state-specific cess (e.g., Kerala Flood Cess)
- Handles special state rules (J&K, Ladakh)

✅ **Place of Supply Rules** (Requirement 3.7)
- Determines place of supply for services
- Handles registered vs unregistered buyers

## Usage

### Basic Tax Calculation

```typescript
import { taxCalculationEngine } from '@/lib/services/tax-calculation-engine';

// Calculate tax for a single transaction
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 10000,
  hsn_code: '8471',
  seller_state_code: 'MH',
  buyer_state_code: 'DL',
  is_reverse_charge: false,
  is_sez: false,
  is_export: false
});

console.log(result);
// {
//   supply_type: 'interstate',
//   taxable_amount: 10000,
//   igst_rate: 18,
//   igst_amount: 1800,
//   total_tax_amount: 1800,
//   total_amount: 11800,
//   ...
// }
```

### Intrastate Transaction (CGST + SGST)

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 5000,
  hsn_code: '2202',
  seller_state_code: 'KA',
  buyer_state_code: 'KA', // Same state = intrastate
});

// Result will have:
// cgst_rate: 9, cgst_amount: 450
// sgst_rate: 9, sgst_amount: 450
// total_tax_amount: 900
```

### Interstate Transaction (IGST)

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 5000,
  hsn_code: '2202',
  seller_state_code: 'KA',
  buyer_state_code: 'TN', // Different state = interstate
});

// Result will have:
// igst_rate: 18, igst_amount: 900
// total_tax_amount: 900
```

### Reverse Charge

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 10000,
  seller_state_code: 'MH',
  buyer_state_code: 'DL',
  is_reverse_charge: true
});

// Result will have:
// tax_liability_on: 'buyer'
// notes: ['Reverse charge mechanism applicable - tax liability on buyer']
```

### SEZ Supply

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 50000,
  seller_state_code: 'MH',
  buyer_state_code: 'MH',
  is_sez: true
});

// Result will have:
// total_tax_amount: 0 (zero-rated)
// notes: ['Supply to SEZ - zero-rated', ...]
```

### Export

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 100000,
  seller_state_code: 'MH',
  buyer_state_code: 'US',
  is_export: true
});

// Result will have:
// total_tax_amount: 0 (zero-rated)
// notes: ['Export supply - zero-rated', ...]
```

### State-specific Cess (Kerala)

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 10000,
  hsn_code: '8471',
  seller_state_code: 'KL',
  buyer_state_code: 'KL'
});

// Result will have additional cess:
// cess_rate: 1.0 (Kerala Flood Cess)
// cess_amount: 100
// notes: ['State-specific cess applied: 1% (Kerala)']
```

### Bulk Calculation

```typescript
const lineItems = [
  {
    taxable_amount: 10000,
    hsn_code: '8471',
    seller_state_code: 'MH',
    buyer_state_code: 'DL'
  },
  {
    taxable_amount: 5000,
    hsn_code: '2202',
    seller_state_code: 'MH',
    buyer_state_code: 'DL'
  }
];

const summary = await taxCalculationEngine.getTaxSummary(lineItems);

console.log(summary);
// {
//   total_taxable_amount: 15000,
//   total_igst: 2700,
//   total_tax: 2700,
//   total_amount: 17700,
//   line_items: [...]
// }
```

### Check Reverse Charge Applicability

```typescript
const isApplicable = taxCalculationEngine.isReverseChargeApplicable(
  'GTA', // Goods Transport Agency
  false, // Seller not registered
  true   // Buyer registered
);

// Returns: true
```

### Determine Place of Supply

```typescript
const posRule = await taxCalculationEngine.determinePlaceOfSupply(
  'services',
  'MH', // Seller state
  'DL', // Buyer state
  'DL'  // Buyer location
);

console.log(posRule);
// {
//   transaction_type: 'services',
//   determination_basis: 'Buyer location (registered)',
//   place_of_supply: 'DL'
// }
```

## API Endpoints

### Calculate Tax

```bash
POST /api/tax/calculate
Content-Type: application/json

{
  "taxable_amount": 10000,
  "hsn_code": "8471",
  "seller_state_code": "MH",
  "buyer_state_code": "DL",
  "is_reverse_charge": false,
  "is_sez": false,
  "is_export": false
}
```

### Calculate Bulk

```bash
POST /api/tax/calculate-bulk
Content-Type: application/json

{
  "line_items": [
    {
      "taxable_amount": 10000,
      "hsn_code": "8471",
      "seller_state_code": "MH",
      "buyer_state_code": "DL"
    },
    {
      "taxable_amount": 5000,
      "hsn_code": "2202",
      "seller_state_code": "MH",
      "buyer_state_code": "DL"
    }
  ]
}
```

### Get HSN Tax Rates

```bash
GET /api/tax/hsn-rates?hsn_code=8471
```

### Get State Tax Rules

```bash
GET /api/tax/state-rules?state_code=MH
```

### Check Reverse Charge

```bash
POST /api/tax/reverse-charge/check
Content-Type: application/json

{
  "service_category": "GTA",
  "seller_registered": false,
  "buyer_registered": true
}
```

### Determine Place of Supply

```bash
POST /api/tax/place-of-supply
Content-Type: application/json

{
  "transaction_type": "services",
  "seller_state": "MH",
  "buyer_state": "DL",
  "buyer_location": "DL"
}
```

## Database Tables

### state_tax_rules

Stores state-specific tax rules for all 36 Indian states/UTs.

```sql
CREATE TABLE state_tax_rules (
  id UUID PRIMARY KEY,
  state_code VARCHAR(10) UNIQUE,
  state_name VARCHAR(255),
  country_code VARCHAR(3) DEFAULT 'IN',
  cgst_applicable BOOLEAN DEFAULT true,
  sgst_applicable BOOLEAN DEFAULT true,
  igst_applicable BOOLEAN DEFAULT true,
  cess_applicable BOOLEAN DEFAULT false,
  cess_rate DECIMAL(5,2) DEFAULT 0,
  special_rules JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true
);
```

### hsn_tax_rates

Stores HSN code-wise GST rates with effective dates.

```sql
CREATE TABLE hsn_tax_rates (
  id UUID PRIMARY KEY,
  hsn_code VARCHAR(20),
  description TEXT,
  cgst_rate DECIMAL(5,2),
  sgst_rate DECIMAL(5,2),
  igst_rate DECIMAL(5,2),
  cess_rate DECIMAL(5,2),
  effective_from DATE,
  effective_to DATE,
  is_active BOOLEAN DEFAULT true,
  UNIQUE(hsn_code, effective_from)
);
```

## Tax Calculation Logic

### Intrastate (Same State)

```
CGST = (Taxable Amount × CGST Rate) / 100
SGST = (Taxable Amount × SGST Rate) / 100
Cess = (Taxable Amount × Cess Rate) / 100
Total Tax = CGST + SGST + Cess
```

### Interstate (Different States)

```
IGST = (Taxable Amount × IGST Rate) / 100
Cess = (Taxable Amount × Cess Rate) / 100
Total Tax = IGST + Cess
```

### Validation

```
CGST Rate + SGST Rate = IGST Rate
```

## Reverse Charge Categories

The following service categories attract reverse charge:

- **GTA** - Goods Transport Agency services
- **ADVOCATE** - Legal services
- **SPONSORSHIP** - Sponsorship services
- **RECOVERY_AGENT** - Recovery agent services
- **DIRECTOR** - Director services
- **INSURANCE_AGENT** - Insurance agent services

## Special Scenarios

### Kerala Flood Cess

Kerala has an additional 1% cess on intrastate supplies.

### J&K and Ladakh

Special status states with specific rules stored in `special_rules` JSONB field.

### SEZ Supplies

Zero-rated supplies to Special Economic Zones.

### Exports

Zero-rated supplies to foreign countries.

## Caching

The engine caches state tax rules and HSN tax rates for 1 hour to improve performance.

Cache is automatically refreshed when:
- Cache expires (after 1 hour)
- First calculation after server restart

## Error Handling

The engine throws `ApiError` with appropriate error codes:

- `VALIDATION_ERROR` - Invalid input parameters
- `NOT_FOUND` - State or HSN code not found
- `DATABASE_ERROR` - Database query failed
- `INTERNAL_ERROR` - Unexpected error

## Testing

```typescript
import { taxCalculationEngine } from '@/lib/services/tax-calculation-engine';

describe('Tax Calculation Engine', () => {
  it('should calculate intrastate tax correctly', async () => {
    const result = await taxCalculationEngine.calculateTax({
      taxable_amount: 10000,
      hsn_code: '8471',
      seller_state_code: 'MH',
      buyer_state_code: 'MH'
    });

    expect(result.supply_type).toBe('intrastate');
    expect(result.cgst_amount).toBe(900);
    expect(result.sgst_amount).toBe(900);
    expect(result.total_tax_amount).toBe(1800);
  });

  it('should calculate interstate tax correctly', async () => {
    const result = await taxCalculationEngine.calculateTax({
      taxable_amount: 10000,
      hsn_code: '8471',
      seller_state_code: 'MH',
      buyer_state_code: 'DL'
    });

    expect(result.supply_type).toBe('interstate');
    expect(result.igst_amount).toBe(1800);
    expect(result.total_tax_amount).toBe(1800);
  });
});
```

## Requirements Mapping

- **Requirement 3.2**: Auto-determine intrastate vs interstate ✅
- **Requirement 3.3**: Apply correct GST rates based on HSN code ✅
- **Requirement 3.5**: Handle reverse charge mechanism ✅
- **Requirement 3.6**: Support SEZ zero-rated supply rules ✅
- **Requirement 3.7**: Track Place of Supply (PoS) rules ✅
- **Requirement 3.4**: State-wise tax rules and cess ✅
- **Requirement 3.8**: Tax rate management with effective dates ✅

## Next Steps

1. ✅ Implement tax calculation service
2. ✅ Create API routes
3. ⏳ Create UI for tax configuration
4. ⏳ Add PIN code validation
5. ⏳ Generate state-wise tax liability reports

## Support

For issues or questions, refer to:
- Design document: `.kiro/specs/production-readiness/design.md`
- Requirements: `.kiro/specs/production-readiness/requirements.md`
- Tasks: `.kiro/specs/production-readiness/tasks.md`
