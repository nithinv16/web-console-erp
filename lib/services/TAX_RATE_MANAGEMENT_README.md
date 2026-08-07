# Tax Rate Management System

## Overview

The Tax Rate Management system provides comprehensive functionality for managing HSN-based tax rates with support for:
- Bulk updates with effective dates
- Complete rate history tracking
- Rate validation and consistency checks
- Future rate scheduling
- Rate change reporting

## Features

### 1. Rate History Management
- Maintains complete history of all rate changes
- Each rate change creates a new version with effective dates
- Previous rates are automatically closed when new rates become effective
- Query rates as of any historical date

### 2. Bulk Updates
- Update multiple HSN codes in a single operation
- Set common effective date for all updates
- Individual error handling per HSN code
- Detailed success/failure reporting

### 3. Rate Validation
- Validates CGST + SGST = IGST consistency
- Checks rate ranges (0-100%)
- Validates effective dates
- Provides warnings for inconsistencies

### 4. Future Rate Scheduling
- Schedule rate changes for future dates
- View upcoming rate changes
- Automatic activation on effective date

## API Endpoints

### Get Tax Rates
```
GET /api/tax/rates
Query Parameters:
  - search: string (search in HSN code or description)
  - hsn_code: string (filter by specific HSN code)
  - effective_date: string (YYYY-MM-DD) (get rates effective on this date)
  - is_active: boolean
  - limit: number (default: 50)
  - offset: number (default: 0)

Response:
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "hsn_code": "2202",
      "description": "Waters, including mineral waters",
      "cgst_rate": 9.00,
      "sgst_rate": 9.00,
      "igst_rate": 18.00,
      "cess_rate": 0.00,
      "effective_from": "2024-01-01",
      "effective_to": null,
      "is_active": true
    }
  ],
  "pagination": {
    "total": 100,
    "limit": 50,
    "offset": 0
  }
}
```

### Get Current Rate for HSN Code
```
GET /api/tax/rates/[hsnCode]
Query Parameters:
  - as_of_date: string (YYYY-MM-DD) (optional, defaults to today)

Response:
{
  "success": true,
  "data": {
    "id": "uuid",
    "hsn_code": "2202",
    "cgst_rate": 9.00,
    "sgst_rate": 9.00,
    "igst_rate": 18.00,
    ...
  }
}
```

### Get Rate History
```
GET /api/tax/rates/[hsnCode]/history

Response:
{
  "success": true,
  "data": {
    "hsn_code": "2202",
    "current_rate": { ... },
    "rates": [
      {
        "effective_from": "2024-01-01",
        "effective_to": null,
        "cgst_rate": 9.00,
        ...
      },
      {
        "effective_from": "2023-01-01",
        "effective_to": "2023-12-31",
        "cgst_rate": 12.00,
        ...
      }
    ]
  }
}
```

### Create New Rate
```
POST /api/tax/rates
Body:
{
  "hsn_code": "2202",
  "description": "Waters, including mineral waters",
  "cgst_rate": 9.00,
  "sgst_rate": 9.00,
  "igst_rate": 18.00,
  "cess_rate": 0.00,
  "effective_from": "2024-01-01"
}

Response:
{
  "success": true,
  "data": { ... },
  "message": "Tax rate created successfully"
}
```

### Update Rate (Creates New Version)
```
PUT /api/tax/rates
Body:
{
  "hsn_code": "2202",
  "cgst_rate": 6.00,
  "sgst_rate": 6.00,
  "igst_rate": 12.00,
  "effective_from": "2024-07-01"
}

Response:
{
  "success": true,
  "data": { ... },
  "message": "Tax rate updated successfully"
}
```

### Bulk Update Rates
```
POST /api/tax/rates/bulk-update
Body:
{
  "effective_from": "2024-07-01",
  "reason": "GST Council decision dated 2024-06-15",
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
}

Response:
{
  "success": true,
  "data": {
    "successful": 2,
    "failed": 0,
    "success_details": [ ... ],
    "failed_details": []
  },
  "message": "Bulk update completed: 2 successful, 0 failed"
}
```

### Get Upcoming Rate Changes
```
GET /api/tax/rates/upcoming-changes
Query Parameters:
  - from_date: string (YYYY-MM-DD) (optional, defaults to today)

Response:
{
  "success": true,
  "data": [
    {
      "hsn_code": "2202",
      "effective_from": "2024-07-01",
      "cgst_rate": 6.00,
      ...
    }
  ],
  "count": 1
}
```

### Deactivate Rate
```
DELETE /api/tax/rates/[hsnCode]
Query Parameters:
  - effective_date: string (YYYY-MM-DD) (optional, defaults to today)

Response:
{
  "success": true,
  "message": "Tax rate for HSN code 2202 deactivated successfully"
}
```

## Usage Examples

### TypeScript/JavaScript

```typescript
import { taxRateManager } from '@/lib/services/tax-rate-manager';

// Get current rate
const rate = await taxRateManager.getCurrentRate('2202');
console.log(`Current IGST rate: ${rate.igst_rate}%`);

// Get rate as of specific date
const historicalRate = await taxRateManager.getCurrentRate('2202', '2023-01-01');

// Get complete history
const history = await taxRateManager.getRateHistory('2202');
console.log(`Total versions: ${history.rates.length}`);

// Update rate
await taxRateManager.updateRate('2202', {
  hsn_code: '2202',
  cgst_rate: 6.00,
  sgst_rate: 6.00,
  igst_rate: 12.00,
  effective_from: '2024-07-01'
});

// Bulk update
const result = await taxRateManager.bulkUpdateRates({
  effective_from: '2024-07-01',
  updates: [
    { hsn_code: '2202', cgst_rate: 6, sgst_rate: 6, igst_rate: 12 },
    { hsn_code: '2201', cgst_rate: 6, sgst_rate: 6, igst_rate: 12 }
  ]
});
console.log(`Success: ${result.success.length}, Failed: ${result.failed.length}`);

// Search rates
const { rates, total } = await taxRateManager.searchRates({
  search: 'water',
  is_active: true,
  limit: 10
});

// Get upcoming changes
const upcomingChanges = await taxRateManager.getUpcomingRateChanges();
```

## Database Schema

### hsn_tax_rates Table
```sql
CREATE TABLE hsn_tax_rates (
  id UUID PRIMARY KEY,
  hsn_code VARCHAR(20) NOT NULL,
  description TEXT,
  cgst_rate DECIMAL(5,2) NOT NULL,
  sgst_rate DECIMAL(5,2) NOT NULL,
  igst_rate DECIMAL(5,2) NOT NULL,
  cess_rate DECIMAL(5,2) DEFAULT 0,
  effective_from DATE NOT NULL,
  effective_to DATE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE,
  UNIQUE(hsn_code, effective_from)
);
```

## Rate History Model

The system maintains rate history by:
1. Never deleting old rates
2. Setting `effective_to` date when a new rate becomes effective
3. Keeping `is_active = true` for all historical rates
4. Using `effective_from` and `effective_to` to determine applicability

Example timeline:
```
HSN 2202:
  2023-01-01 to 2023-12-31: CGST 12%, SGST 12%, IGST 24%
  2024-01-01 to 2024-06-30: CGST 9%, SGST 9%, IGST 18%
  2024-07-01 onwards:       CGST 6%, SGST 6%, IGST 12%
```

## Validation Rules

1. **Rate Consistency**: CGST + SGST must equal IGST (within 0.01% tolerance)
2. **Rate Range**: All rates must be between 0 and 100
3. **Effective Date**: Must be a valid date
4. **HSN Code**: Required and must not be empty
5. **No Overlaps**: Cannot have multiple active rates for same HSN code on same date

## Best Practices

1. **Always use effective dates**: Schedule rate changes in advance
2. **Bulk updates for GST Council changes**: Use bulk update API for efficiency
3. **Maintain descriptions**: Keep HSN descriptions up to date
4. **Query by date**: Always specify date when querying historical rates
5. **Validate before update**: Check validation warnings before applying changes

## Integration with Tax Calculation

The tax calculation engine automatically uses the tax rate manager:

```typescript
import { TaxCalculationEngine } from '@/lib/services/tax-calculation-engine';

const engine = new TaxCalculationEngine();
const result = await engine.calculateTax({
  taxable_amount: 10000,
  hsn_code: '2202',
  seller_state_code: 'MH',
  buyer_state_code: 'GJ',
  transaction_date: '2024-01-15'
});

// Automatically uses rate effective on 2024-01-15
console.log(`IGST: ${result.igst_amount}`);
```

## Troubleshooting

### Rate not found
- Check if HSN code exists in database
- Verify effective date range
- Ensure rate is marked as active

### Validation errors
- Verify CGST + SGST = IGST
- Check rate ranges (0-100%)
- Validate date format (YYYY-MM-DD)

### Bulk update failures
- Check individual error messages in `failed_details`
- Verify all HSN codes exist
- Ensure no duplicate HSN codes in update list

## Requirements Validation

This implementation satisfies Requirement 3.8:
- ✅ Bulk update capability with effective dates
- ✅ Maintain rate history
- ✅ Query rates by date
- ✅ Rate validation
- ✅ Future rate scheduling
