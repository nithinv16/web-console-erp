# PIN Code Validation - Quick Start Guide

## Overview

PIN code validation ensures that customer and company addresses have correct PIN codes that match their state boundaries, preventing data entry errors and ensuring GST compliance.

**Requirement:** 3.10 - Validate PIN codes against state boundaries and alert if mismatch detected

## Quick Setup

### 1. Run Database Migration

```bash
# Apply the PIN code validation migration
psql -d your_database -f sql/pincode_validation_migration.sql
```

This creates:
- `pincode_master` table with sample data for major Indian cities
- Validation functions
- Search functions
- Indexes for performance

### 2. Use in Forms

#### Option A: Use the PINCodeInput Component (Recommended)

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
          // Auto-fill city and state from PIN code
          console.log('PIN code details:', details);
        }
      }}
    />
  );
}
```

#### Option B: Use the Hook Directly

```tsx
import { usePINCodeValidation } from '@/hooks/usePINCodeValidation';

function CustomerForm() {
  const { validatePINCode, isValidating } = usePINCodeValidation();
  const [pincode, setPincode] = useState('');

  const handleValidate = async () => {
    const result = await validatePINCode(pincode, 'MH');
    if (!result?.is_valid) {
      alert(result?.message);
    }
  };

  return (
    <div>
      <input value={pincode} onChange={(e) => setPincode(e.target.value)} />
      <button onClick={handleValidate} disabled={isValidating}>
        Validate
      </button>
    </div>
  );
}
```

#### Option C: Use the Service Directly

```typescript
import { pincodeValidator } from '@/lib/services/pincode-validator';

// Validate PIN code against state
const result = await pincodeValidator.validatePINCodeState('400001', 'MH');

if (!result.is_valid) {
  console.error(result.message);
  // "PIN code 400001 belongs to Maharashtra (MH), but GJ was provided"
}
```

## Common Use Cases

### 1. Customer Form with Auto-Fill

```tsx
function CustomerForm() {
  const [formData, setFormData] = useState({
    pincode: '',
    state_code: '',
    city: '',
    district: ''
  });

  const handlePINCodeValidation = (isValid: boolean, details: any) => {
    if (isValid && details) {
      // Auto-fill from PIN code
      setFormData(prev => ({
        ...prev,
        state_code: details.state_code,
        city: details.city,
        district: details.district
      }));
    }
  };

  return (
    <PINCodeInput
      value={formData.pincode}
      onChange={(value) => setFormData({ ...formData, pincode: value })}
      stateCode={formData.state_code}
      onValidationChange={handlePINCodeValidation}
    />
  );
}
```

### 2. Invoice Creation with Validation

```typescript
async function createInvoice(data: any) {
  // Validate customer address before creating invoice
  const validation = await pincodeValidator.validateAddress({
    pincode: data.customer_pincode,
    state_code: data.customer_state_code,
    city: data.customer_city
  });

  if (!validation.valid) {
    throw new Error(`Invalid address: ${validation.errors.join(', ')}`);
  }

  // Show warnings but allow proceeding
  if (validation.warnings.length > 0) {
    console.warn('Address warnings:', validation.warnings);
  }

  // Create invoice...
}
```

### 3. Data Import Validation

```typescript
async function importCustomers(customers: any[]) {
  const errors: string[] = [];

  for (const customer of customers) {
    if (customer.pincode && customer.state_code) {
      const result = await pincodeValidator.validatePINCodeState(
        customer.pincode,
        customer.state_code
      );

      if (!result.is_valid && result.severity === 'error') {
        errors.push(`Row ${customer.row}: ${result.message}`);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Validation errors:\n${errors.join('\n')}`);
  }

  // Proceed with import...
}
```

## API Endpoints

### Validate PIN Code Against State

```bash
POST /api/pincode/validate
Content-Type: application/json

{
  "pincode": "400001",
  "state_code": "MH"
}
```

### Get PIN Code Details

```bash
GET /api/pincode/400001
```

### Search PIN Codes

```bash
GET /api/pincode/search?q=Mumbai&limit=10
```

### Validate Complete Address

```bash
POST /api/pincode/validate-address
Content-Type: application/json

{
  "pincode": "400001",
  "state_code": "MH",
  "city": "Mumbai",
  "district": "Mumbai"
}
```

## Validation Severity Levels

The validation returns three severity levels:

1. **success** (✓): PIN code is valid and matches the state
   - Allow proceeding
   - Show success message

2. **warning** (⚠): PIN code not found in database
   - Allow proceeding with warning
   - Suggest verifying the PIN code

3. **error** (✗): PIN code belongs to different state
   - Block proceeding
   - Show error message with correct state
   - Suggest correction

## Example Validation Messages

```typescript
// Success
{
  is_valid: true,
  message: "PIN code matches state",
  severity: "success"
}

// Warning
{
  is_valid: false,
  message: "PIN code not found in database",
  severity: "warning"
}

// Error
{
  is_valid: false,
  actual_state_code: "MH",
  actual_state_name: "Maharashtra",
  message: "PIN code belongs to Maharashtra (MH), but GJ was provided",
  severity: "error"
}
```

## Populating PIN Code Data

The migration includes sample data for major cities. For production:

### Option 1: Import Complete Database

```sql
-- Import from CSV file
COPY pincode_master (pincode, state_code, state_name, district, city, area)
FROM '/path/to/pincode_data.csv'
DELIMITER ','
CSV HEADER;
```

### Option 2: Add PIN Codes Manually

```sql
INSERT INTO pincode_master (pincode, state_code, state_name, district, city, area)
VALUES ('400001', 'MH', 'Maharashtra', 'Mumbai', 'Mumbai', 'Fort');
```

### Option 3: Gradual Population

The system will work with partial data:
- Valid PIN codes in database: Full validation
- PIN codes not in database: Warning only (allows proceeding)

## Testing

```bash
# Test PIN code validation
curl -X POST http://localhost:3000/api/pincode/validate \
  -H "Content-Type: application/json" \
  -d '{"pincode":"400001","state_code":"MH"}'

# Test PIN code details
curl http://localhost:3000/api/pincode/400001

# Test search
curl "http://localhost:3000/api/pincode/search?q=Mumbai&limit=5"
```

## Integration Checklist

- [ ] Run database migration
- [ ] Test API endpoints
- [ ] Add PINCodeInput to customer form
- [ ] Add PINCodeInput to company settings
- [ ] Add validation to invoice creation
- [ ] Add validation to data import
- [ ] Populate PIN code database
- [ ] Test with real data
- [ ] Add error handling
- [ ] Add user feedback messages

## Troubleshooting

### PIN Code Not Found

**Issue**: All PIN codes return "not found"

**Solution**: 
1. Check if migration ran successfully
2. Verify pincode_master table has data
3. Check database connection

### Validation Always Passes

**Issue**: Invalid PIN codes are not caught

**Solution**:
1. Ensure `autoValidate` prop is true
2. Check if `stateCode` prop is provided
3. Verify API endpoints are working

### Slow Performance

**Issue**: Validation is slow

**Solution**:
1. Check database indexes are created
2. Enable caching in the service
3. Use debouncing in forms
4. Consider bulk validation for imports

## Next Steps

1. **Populate Database**: Import complete PIN code database
2. **Add to Forms**: Integrate PINCodeInput in all address forms
3. **Add to Validation**: Add to customer/company validation logic
4. **Monitor Usage**: Track validation errors and warnings
5. **Update Data**: Keep PIN code database updated

## Support

For detailed documentation, see:
- `lib/services/PINCODE_VALIDATION_README.md` - Complete service documentation
- `sql/pincode_validation_migration.sql` - Database schema and functions
- `components/common/PINCodeInput.tsx` - Component documentation
- `hooks/usePINCodeValidation.ts` - Hook documentation
