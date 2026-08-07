# PIN Code Validation Service

## Overview

The PIN Code Validation Service provides comprehensive validation of Indian PIN codes against state boundaries, helping ensure data accuracy and compliance with GST regulations.

**Requirements:** 3.10

## Features

- ✅ Validate PIN code format (6 digits, numeric)
- ✅ Validate PIN code against state boundaries
- ✅ Get complete PIN code details (state, district, city, area)
- ✅ Search PIN codes by location
- ✅ Comprehensive address validation
- ✅ Alert on mismatches
- ✅ Caching for performance
- ✅ Bulk validation support

## Database Schema

### pincode_master Table

```sql
CREATE TABLE pincode_master (
  id UUID PRIMARY KEY,
  pincode VARCHAR(6) NOT NULL,
  state_code VARCHAR(10) NOT NULL,
  state_name VARCHAR(100) NOT NULL,
  district VARCHAR(100),
  city VARCHAR(100),
  area VARCHAR(255),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

### Database Functions

- `validate_pincode_state(pincode, state_code)` - Validates PIN code against state
- `get_pincode_details(pincode)` - Returns complete PIN code details
- `search_pincodes(search_term, limit)` - Searches PIN codes by location

## Usage

### 1. Basic PIN Code Validation

```typescript
import { pincodeValidator } from '@/lib/services/pincode-validator';

// Validate PIN code against state
const result = await pincodeValidator.validatePINCodeState('400001', 'MH');

if (!result.is_valid) {
  console.error(result.message);
  // "PIN code 400001 belongs to Maharashtra (MH), but GJ was provided"
}
```

### 2. Get PIN Code Details

```typescript
const details = await pincodeValidator.getPINCodeDetails('400001');

console.log(details);
// {
//   pincode: '400001',
//   state_code: 'MH',
//   state_name: 'Maharashtra',
//   district: 'Mumbai',
//   city: 'Mumbai',
//   area: 'Fort'
// }
```

### 3. Search PIN Codes

```typescript
const results = await pincodeValidator.searchPINCode('Mumbai', 10);

results.forEach(result => {
  console.log(result.display_text);
  // "400001, Fort, Mumbai, Maharashtra"
});
```

### 4. Validate Complete Address

```typescript
const validation = await pincodeValidator.validateAddress({
  pincode: '400001',
  state_code: 'MH',
  city: 'Mumbai',
  district: 'Mumbai'
});

if (!validation.valid) {
  console.error('Errors:', validation.errors);
  console.warn('Warnings:', validation.warnings);
  console.log('Suggestions:', validation.suggestions);
}
```

### 5. Using React Hook

```tsx
import { usePINCodeValidation } from '@/hooks/usePINCodeValidation';

function CustomerForm() {
  const { validatePINCode, isValidating, validationResult } = usePINCodeValidation();
  const [pincode, setPincode] = useState('');
  const [stateCode, setStateCode] = useState('');

  const handlePINCodeChange = async (value: string) => {
    setPincode(value);
    
    if (value.length === 6 && stateCode) {
      const result = await validatePINCode(value, stateCode);
      
      if (!result?.is_valid) {
        // Show error message
        alert(result?.message);
      }
    }
  };

  return (
    <div>
      <input
        value={pincode}
        onChange={(e) => handlePINCodeChange(e.target.value)}
        maxLength={6}
      />
      {isValidating && <span>Validating...</span>}
      {validationResult && !validationResult.is_valid && (
        <span style={{ color: 'red' }}>{validationResult.message}</span>
      )}
    </div>
  );
}
```

### 6. Using PIN Code Input Component

```tsx
import PINCodeInput from '@/components/common/PINCodeInput';

function CustomerForm() {
  const [pincode, setPincode] = useState('');
  const [stateCode, setStateCode] = useState('MH');

  return (
    <PINCodeInput
      value={pincode}
      onChange={setPincode}
      stateCode={stateCode}
      label="PIN Code"
      required
      autoValidate
      showSuggestions
      onValidationChange={(isValid, details) => {
        if (isValid && details) {
          console.log('Valid PIN code:', details);
        }
      }}
    />
  );
}
```

## API Endpoints

### POST /api/pincode/validate

Validate PIN code against state.

**Request:**
```json
{
  "pincode": "400001",
  "state_code": "MH"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "is_valid": true,
    "actual_state_code": "MH",
    "actual_state_name": "Maharashtra",
    "message": "PIN code matches state",
    "severity": "success"
  }
}
```

### GET /api/pincode/[pincode]

Get PIN code details.

**Response:**
```json
{
  "success": true,
  "data": {
    "pincode": "400001",
    "state_code": "MH",
    "state_name": "Maharashtra",
    "district": "Mumbai",
    "city": "Mumbai",
    "area": "Fort"
  }
}
```

### GET /api/pincode/search?q=Mumbai&limit=10

Search PIN codes.

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "pincode": "400001",
      "state_code": "MH",
      "state_name": "Maharashtra",
      "district": "Mumbai",
      "city": "Mumbai",
      "area": "Fort",
      "display_text": "400001, Fort, Mumbai, Maharashtra"
    }
  ],
  "count": 1
}
```

### POST /api/pincode/validate-address

Validate complete address.

**Request:**
```json
{
  "pincode": "400001",
  "state_code": "MH",
  "city": "Mumbai",
  "district": "Mumbai"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "valid": true,
    "errors": [],
    "warnings": [],
    "suggestions": [],
    "pincode_details": {
      "pincode": "400001",
      "state_code": "MH",
      "state_name": "Maharashtra",
      "district": "Mumbai",
      "city": "Mumbai",
      "area": "Fort"
    }
  }
}
```

## Integration Examples

### Customer Form Integration

```tsx
import { useState } from 'react';
import PINCodeInput from '@/components/common/PINCodeInput';

function CustomerForm() {
  const [formData, setFormData] = useState({
    name: '',
    pincode: '',
    state_code: '',
    city: '',
    district: ''
  });

  const handlePINCodeValidation = (isValid: boolean, details: any) => {
    if (isValid && details) {
      // Auto-fill state, city, district from PIN code
      setFormData(prev => ({
        ...prev,
        state_code: details.state_code,
        city: details.city || prev.city,
        district: details.district || prev.district
      }));
    }
  };

  return (
    <form>
      <input
        value={formData.name}
        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
        placeholder="Customer Name"
      />
      
      <PINCodeInput
        value={formData.pincode}
        onChange={(value) => setFormData({ ...formData, pincode: value })}
        stateCode={formData.state_code}
        onValidationChange={handlePINCodeValidation}
        required
      />
      
      <input
        value={formData.state_code}
        onChange={(e) => setFormData({ ...formData, state_code: e.target.value })}
        placeholder="State Code"
      />
      
      <input
        value={formData.city}
        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
        placeholder="City"
      />
    </form>
  );
}
```

### Invoice Creation Integration

```typescript
import { pincodeValidator } from '@/lib/services/pincode-validator';

async function createInvoice(invoiceData: any) {
  // Validate customer address
  const addressValidation = await pincodeValidator.validateAddress({
    pincode: invoiceData.customer_pincode,
    state_code: invoiceData.customer_state_code,
    city: invoiceData.customer_city
  });

  if (!addressValidation.valid) {
    throw new Error(
      `Address validation failed: ${addressValidation.errors.join(', ')}`
    );
  }

  // Show warnings to user
  if (addressValidation.warnings.length > 0) {
    console.warn('Address warnings:', addressValidation.warnings);
  }

  // Proceed with invoice creation
  // ...
}
```

### Data Import Validation

```typescript
import { pincodeValidator } from '@/lib/services/pincode-validator';

async function validateImportedCustomers(customers: any[]) {
  const pincodes = customers.map(c => c.pincode).filter(Boolean);
  
  // Bulk validate
  const results = await pincodeValidator.bulkValidatePINCode(pincodes);
  
  const errors: string[] = [];
  
  customers.forEach(customer => {
    const result = results.get(customer.pincode);
    
    if (!result || !result.is_valid) {
      errors.push(
        `Customer ${customer.name}: ${result?.message || 'Invalid PIN code'}`
      );
    }
  });
  
  return errors;
}
```

## Performance Considerations

1. **Caching**: PIN code details are cached for 1 hour to reduce database queries
2. **Bulk Operations**: Use `bulkValidatePINCode()` for validating multiple PIN codes
3. **Debouncing**: Use debouncing in forms to avoid excessive API calls
4. **Indexes**: Database has indexes on pincode, state_code for fast lookups

## Data Population

The migration includes sample data for major cities. For production use:

1. **Option 1**: Import complete PIN code database from India Post
2. **Option 2**: Use third-party PIN code API and cache results
3. **Option 3**: Gradually populate as customers are added

## Error Handling

The service provides three severity levels:

- **success**: PIN code is valid and matches state
- **warning**: PIN code not found in database (allows proceeding)
- **error**: PIN code belongs to different state (blocks proceeding)

## Testing

```typescript
import { pincodeValidator } from '@/lib/services/pincode-validator';

describe('PIN Code Validation', () => {
  it('should validate correct PIN code and state', async () => {
    const result = await pincodeValidator.validatePINCodeState('400001', 'MH');
    expect(result.is_valid).toBe(true);
  });

  it('should detect state mismatch', async () => {
    const result = await pincodeValidator.validatePINCodeState('400001', 'GJ');
    expect(result.is_valid).toBe(false);
    expect(result.severity).toBe('error');
  });

  it('should validate PIN code format', () => {
    const result = pincodeValidator.validateFormat('12345');
    expect(result.valid).toBe(false);
  });
});
```

## Migration

Run the migration to create the PIN code validation tables:

```bash
# Apply migration
psql -d your_database -f sql/pincode_validation_migration.sql
```

## Support

For issues or questions:
- Check the API error messages for specific validation failures
- Review the database logs for query performance issues
- Ensure the pincode_master table is populated with data
