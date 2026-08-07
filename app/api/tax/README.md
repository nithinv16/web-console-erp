# Tax Management API Routes

This directory contains all API routes for tax management functionality, including tax calculation, HSN rate management, state-wise rules, and compliance features.

## Overview

The tax management API provides comprehensive support for Indian GST compliance, including:
- Automatic intrastate/interstate tax determination
- HSN-based tax rate management
- State-wise tax rules and cess
- Reverse charge mechanism
- SEZ (Special Economic Zone) support
- Place of Supply (PoS) tracking
- PIN code validation
- Tax liability reporting

## API Routes

### Tax Calculation

#### POST /api/tax/calculate
Calculate tax for a transaction based on HSN code, seller/buyer locations, and other parameters.

**Request Body:**
```json
{
  "taxable_amount": 10000,
  "hsn_code": "1001",
  "seller_state_code": "MH",
  "buyer_state_code": "GJ",
  "is_reverse_charge": false,
  "is_sez": false,
  "transaction_date": "2024-01-15"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "supply_type": "interstate",
    "taxable_amount": 10000,
    "cgst_rate": 0,
    "cgst_amount": 0,
    "sgst_rate": 0,
    "sgst_amount": 0,
    "igst_rate": 18,
    "igst_amount": 1800,
    "cess_rate": 0,
    "cess_amount": 0,
    "total_tax_amount": 1800,
    "total_amount": 11800
  }
}
```

**Requirements:** 3.2, 3.3, 3.5, 3.6

---

#### POST /api/tax/calculate-bulk
Calculate tax for multiple line items in a single request.

**Requirements:** 3.2, 3.3

---

#### POST /api/tax/validate
Validate tax calculations for an invoice by comparing provided tax amounts with calculated amounts.

**Request Body:**
```json
{
  "seller_state_code": "MH",
  "buyer_state_code": "MH",
  "line_items": [
    {
      "id": "line1",
      "hsn_code": "1001",
      "taxable_amount": 10000,
      "cgst_amount": 900,
      "sgst_amount": 900,
      "igst_amount": 0,
      "cess_amount": 0
    }
  ],
  "total_tax": 1800
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "is_valid": true,
    "line_items": [...],
    "summary": {
      "total_line_items": 1,
      "valid_items": 1,
      "invalid_items": 0,
      "provided_total_tax": 1800,
      "calculated_total_tax": 1800,
      "difference": 0
    }
  }
}
```

**Requirements:** 3.2, 3.3

---

### HSN Tax Rates Management

#### GET /api/tax/hsn-rates
Get list of HSN tax rates with optional filtering.

**Query Parameters:**
- `hsn_code` (optional): Filter by HSN code
- `is_active` (optional): Filter by active status (default: true)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "hsn_code": "1001",
      "description": "Live horses",
      "cgst_rate": 0,
      "sgst_rate": 0,
      "igst_rate": 0,
      "cess_rate": 0,
      "effective_from": "2017-07-01",
      "is_active": true
    }
  ]
}
```

**Requirements:** 3.8

---

#### POST /api/tax/hsn-rates
Create a new HSN tax rate.

**Request Body:**
```json
{
  "hsn_code": "1001",
  "description": "Live horses",
  "cgst_rate": 0,
  "sgst_rate": 0,
  "igst_rate": 0,
  "cess_rate": 0,
  "effective_from": "2017-07-01"
}
```

**Requirements:** 3.8

---

#### GET /api/tax/hsn-rates/[id]
Get specific HSN tax rate by ID.

**Requirements:** 3.8

---

#### PUT /api/tax/hsn-rates/[id]
Update HSN tax rate.

**Requirements:** 3.8

---

#### DELETE /api/tax/hsn-rates/[id]
Soft delete HSN tax rate (sets is_active to false).

**Requirements:** 3.8

---

### Tax Rates Management (Enhanced)

#### GET /api/tax/rates
Search and list tax rates with pagination and filtering.

**Query Parameters:**
- `search` (optional): Search in HSN code or description
- `hsn_code` (optional): Filter by HSN code
- `effective_date` (optional): Filter by effective date
- `is_active` (optional): Filter by active status
- `limit` (optional): Number of results (default: 50)
- `offset` (optional): Pagination offset (default: 0)

**Requirements:** 3.8

---

#### POST /api/tax/rates
Create a new tax rate.

**Requirements:** 3.8

---

#### PUT /api/tax/rates
Update tax rate (creates new version with effective date).

**Requirements:** 3.8

---

#### GET /api/tax/rates/[hsnCode]
Get tax rate for specific HSN code with effective date consideration.

**Requirements:** 3.8

---

#### POST /api/tax/rates/bulk-update
Update multiple tax rates in a single operation.

**Request Body:**
```json
{
  "effective_from": "2024-07-01",
  "reason": "GST Council decision dated 2024-06-15",
  "updates": [
    {
      "hsn_code": "1001",
      "cgst_rate": 9,
      "sgst_rate": 9,
      "igst_rate": 18
    },
    {
      "hsn_code": "1002",
      "cgst_rate": 6,
      "sgst_rate": 6,
      "igst_rate": 12
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "total_updates": 2,
    "successful": 2,
    "failed": 0,
    "results": {
      "success": [...],
      "failed": []
    }
  },
  "message": "Successfully updated 2 of 2 tax rates"
}
```

**Requirements:** 3.8

---

#### GET /api/tax/rates/upcoming-changes
Get upcoming tax rate changes.

**Requirements:** 3.8

---

### State Tax Rules

#### GET /api/tax/state-rules
Get state tax rules for all states or specific state.

**Query Parameters:**
- `state_code` (optional): Filter by state code
- `is_active` (optional): Filter by active status (default: true)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "state_code": "KL",
      "state_name": "Kerala",
      "cess_applicable": true,
      "cess_rate": 1,
      "special_rules": {
        "flood_cess": true
      },
      "is_active": true
    }
  ]
}
```

**Requirements:** 3.1, 3.4

---

### Place of Supply

#### POST /api/tax/place-of-supply
Determine place of supply for goods or services.

**Request Body:**
```json
{
  "transaction_type": "services",
  "seller_state": "MH",
  "buyer_state": "GJ",
  "buyer_location": "Ahmedabad"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "place_of_supply": "GJ",
    "supply_type": "interstate",
    "tax_type": "IGST",
    "notes": ["Services taxed at buyer location"]
  }
}
```

**Requirements:** 3.7

---

### Reverse Charge

#### POST /api/tax/reverse-charge/check
Check if reverse charge mechanism is applicable.

**Request Body:**
```json
{
  "service_category": "GTA",
  "seller_registered": false,
  "buyer_registered": true
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "is_reverse_charge_applicable": true,
    "service_category": "GTA",
    "notes": ["Reverse charge mechanism applicable - tax liability on buyer"]
  }
}
```

**Requirements:** 3.5

---

### SEZ Validation

#### POST /api/tax/sez/validate
Validate if GSTIN belongs to SEZ (Special Economic Zone).

**Request Body:**
```json
{
  "gstin": "27AABCU9603R1ZX"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "gstin": "27AABCU9603R1ZX",
    "is_sez": true,
    "sez_details": {
      "sez_name": "SEEPZ SEZ",
      "sez_code": "SEZ001",
      "state": "MH",
      "approval_date": "2006-02-10",
      "valid_upto": "2030-12-31"
    },
    "tax_treatment": "zero_rated_supply",
    "notes": [
      "Zero-rated supply applicable",
      "No IGST/CGST/SGST",
      "Export documentation required"
    ]
  }
}
```

**Requirements:** 3.6

---

### PIN Code Validation

#### POST /api/tax/pincode/validate
Validate PIN code against state boundaries.

**Request Body:**
```json
{
  "pincode": "400001",
  "state_code": "MH"
}
```

**Response (Valid):**
```json
{
  "success": true,
  "valid": true,
  "data": {
    "pincode": "400001",
    "state_code": "MH",
    "state_name": "Maharashtra",
    "mismatch": false
  }
}
```

**Response (Mismatch):**
```json
{
  "success": false,
  "valid": false,
  "error": "State mismatch detected",
  "data": {
    "pincode": "400001",
    "expected_state": "GJ",
    "actual_state": "MH",
    "actual_state_name": "Maharashtra",
    "mismatch": true,
    "severity": "error"
  }
}
```

**Requirements:** 3.10

---

### Tax Liability Reports

#### GET /api/tax/liability-report
Generate state-wise tax liability report for a period.

**Query Parameters:**
- `start_date` (required): Start date (YYYY-MM-DD)
- `end_date` (required): End date (YYYY-MM-DD)
- `state_code` (optional): Filter by specific state

**Response:**
```json
{
  "success": true,
  "data": {
    "period": {
      "start_date": "2024-01-01",
      "end_date": "2024-01-31"
    },
    "liabilities": [
      {
        "state_code": "MH",
        "state_name": "Maharashtra",
        "cgst": 50000,
        "sgst": 50000,
        "igst": 30000,
        "cess": 5000,
        "total": 135000,
        "invoice_count": 150
      }
    ],
    "totals": {
      "cgst": 50000,
      "sgst": 50000,
      "igst": 30000,
      "cess": 5000,
      "total": 135000,
      "invoice_count": 150
    },
    "summary": {
      "total_states": 1,
      "total_invoices": 150,
      "total_tax_liability": 135000
    }
  }
}
```

**Requirements:** 3.9

---

#### GET /api/tax/state-liability-report
Alternative endpoint for state-wise tax liability reports (legacy).

**Requirements:** 3.9

---

### Tax Management Summary

#### GET /api/tax/summary
Get comprehensive tax management summary and statistics.

**Response:**
```json
{
  "success": true,
  "data": {
    "overview": {
      "total_states": 36,
      "total_hsn_codes": 1500,
      "active_tax_rates": 1450,
      "states_with_cess": 1
    },
    "cess_states": [
      {
        "state_code": "KL",
        "state_name": "Kerala",
        "cess_rate": 1
      }
    ],
    "recent_rate_changes": [...],
    "upcoming_changes": [...],
    "features": {
      "intrastate_interstate_detection": true,
      "reverse_charge_support": true,
      "sez_support": true,
      "place_of_supply_tracking": true,
      "pincode_validation": true,
      "bulk_rate_updates": true,
      "state_wise_liability_reports": true
    }
  }
}
```

**Requirements:** 3.1-3.10

---

## Error Handling

All API routes follow a consistent error response format:

```json
{
  "success": false,
  "error": "Error message",
  "code": "ERROR_CODE"
}
```

Common HTTP status codes:
- `200`: Success
- `201`: Created
- `400`: Bad Request (validation error)
- `404`: Not Found
- `500`: Internal Server Error

## Authentication

All routes require authentication. Include the authentication token in the request headers:

```
Authorization: Bearer <token>
```

## Rate Limiting

API routes are subject to rate limiting:
- 100 requests per minute for read operations
- 20 requests per minute for write operations
- 10 requests per minute for bulk operations

## Database Tables

The tax management API uses the following database tables:
- `state_tax_rules`: State-wise tax rules and cess information
- `hsn_tax_rates`: HSN code-wise tax rates with effective dates
- `sez_units`: SEZ unit information for validation
- `pincode_master`: PIN code to state mapping

## Related Services

- `lib/services/tax-calculation-engine.ts`: Core tax calculation logic
- `lib/services/tax-rate-manager.ts`: Tax rate management service
- `lib/services/pincode-validator.ts`: PIN code validation service

## Testing

Use the `/api/tax/validate` endpoint to test tax calculations before applying them to actual invoices.

## Support

For issues or questions about the tax management API, please refer to:
- Design document: `.kiro/specs/production-readiness/design.md`
- Requirements: `.kiro/specs/production-readiness/requirements.md`
- Task list: `.kiro/specs/production-readiness/tasks.md`
