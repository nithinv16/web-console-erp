# Number Sequence Service

## Overview

The Number Sequence Service provides automatic number generation for various document types in the ERP system. It supports configurable prefixes, suffixes, padding, increment values, and automatic reset frequencies.

## Features

- **Configurable Format**: Define custom prefix and suffix with dynamic placeholders
- **Padding Control**: Set the number of digits (1-15) for the numeric portion
- **Increment Settings**: Configure how much to increment each time (default: 1)
- **Reset Frequencies**: Automatically reset counters (never, daily, monthly, yearly, fiscal year)
- **Preview**: See how numbers will be formatted before saving
- **History Tracking**: Complete audit trail of all generated numbers
- **Thread-Safe**: Uses database functions to ensure atomic number generation
- **Multi-Company**: Isolated sequences per company

## Requirements

**Requirement 15.4**: System shall allow configuration of number sequences for documents with prefix/suffix, padding, increment, and reset frequency options.

## Database Schema

### Tables

#### `number_sequences`
Stores number sequence configurations:
- `id`: UUID primary key
- `company_id`: Reference to company
- `sequence_name`: Unique identifier (e.g., 'purchase_order', 'invoice')
- `description`: Human-readable description
- `prefix`: Text before the number (supports placeholders)
- `suffix`: Text after the number (supports placeholders)
- `padding`: Number of digits (1-15)
- `current_value`: Current counter value
- `increment_by`: Increment amount (default: 1)
- `reset_frequency`: When to reset ('never', 'daily', 'monthly', 'yearly', 'fiscal_year')
- `last_reset_date`: Last time the counter was reset
- `is_active`: Whether the sequence is active

#### `number_sequence_history`
Tracks all generated numbers:
- `id`: UUID primary key
- `sequence_id`: Reference to number sequence
- `generated_number`: The actual generated number
- `generated_at`: Timestamp
- `generated_by`: User who generated it
- `reference_type`: Type of document (e.g., 'purchase_order')
- `reference_id`: ID of the document

### Database Functions

#### `get_next_sequence_number()`
Generates the next number in a sequence with automatic reset support. This function is thread-safe and ensures no duplicate numbers are generated.

```sql
SELECT get_next_sequence_number(
  'company-uuid',
  'purchase_order',
  'purchase_order',
  'po-uuid'
);
```

#### `preview_sequence_number()`
Previews how a number will be formatted without incrementing the sequence.

```sql
SELECT preview_sequence_number('PO{YYYY}', NULL, 6, 1);
-- Returns: PO2024000001
```

## Dynamic Placeholders

Use these placeholders in prefix or suffix for dynamic values:

| Placeholder | Description | Example |
|-------------|-------------|---------|
| `{YYYY}` | Four-digit year | 2024 |
| `{YY}` | Two-digit year | 24 |
| `{MM}` | Two-digit month | 12 |
| `{DD}` | Two-digit day | 31 |

## Usage Examples

### Basic Usage

```typescript
import { numberSequenceService } from '@/lib/services/number-sequence'

// Get next purchase order number
const poNumber = await numberSequenceService.getNextNumber(
  companyId,
  'purchase_order',
  'purchase_order',
  purchaseOrderId
)
// Returns: PO2024000001
```

### Create a Custom Sequence

```typescript
await numberSequenceService.createSequence({
  company_id: companyId,
  sequence_name: 'custom_invoice',
  description: 'Custom Invoice Numbering',
  prefix: 'INV-{YYYY}{MM}-',
  suffix: '-{DD}',
  padding: 4,
  increment_by: 1,
  reset_frequency: 'monthly',
  is_active: true,
})
// Will generate: INV-202412-0001-31
```

### Preview Number Format

```typescript
const preview = await numberSequenceService.previewSequence(
  'SO{YYYY}',
  '-{MM}',
  6,
  [1, 10, 100, 1000]
)
console.log(preview.format) // SO{YYYY}######-{MM}
console.log(preview.examples)
// [
//   'SO2024000001-12',
//   'SO2024000010-12',
//   'SO2024000100-12',
//   'SO2024001000-12'
// ]
```

### Update Sequence Configuration

```typescript
await numberSequenceService.updateSequence(sequenceId, {
  prefix: 'PO{YY}',
  padding: 8,
  reset_frequency: 'yearly',
})
```

### Reset a Sequence

```typescript
// Reset counter to 0
await numberSequenceService.resetSequence(sequenceId)
```

### View Generation History

```typescript
const history = await numberSequenceService.getSequenceHistory(sequenceId, 50)
history.forEach(item => {
  console.log(`${item.generated_number} - ${item.generated_at}`)
})
```

### Duplicate a Sequence

```typescript
const newSequence = await numberSequenceService.duplicateSequence(
  originalSequenceId,
  'new_sequence_name'
)
```

## Common Sequence Names

The service provides constants for common document types:

```typescript
import { SEQUENCE_NAMES } from '@/lib/services/number-sequence'

SEQUENCE_NAMES.PURCHASE_ORDER    // 'purchase_order'
SEQUENCE_NAMES.SALES_ORDER       // 'sales_order'
SEQUENCE_NAMES.INVOICE           // 'invoice'
SEQUENCE_NAMES.QUOTATION         // 'quotation'
SEQUENCE_NAMES.PRODUCTION_ORDER  // 'production_order'
SEQUENCE_NAMES.GOODS_RECEIPT     // 'goods_receipt'
SEQUENCE_NAMES.DELIVERY_NOTE     // 'delivery_note'
SEQUENCE_NAMES.PAYMENT           // 'payment'
SEQUENCE_NAMES.JOURNAL_ENTRY     // 'journal_entry'
SEQUENCE_NAMES.EMPLOYEE          // 'employee'
SEQUENCE_NAMES.CUSTOMER          // 'customer'
SEQUENCE_NAMES.SUPPLIER          // 'supplier'
SEQUENCE_NAMES.PRODUCT           // 'product'
```

## Reset Frequencies

### Never
Counter never resets automatically. Continues incrementing indefinitely.

### Daily
Counter resets to 0 at the start of each day.
- Example: `INV{YYYYMMDD}0001` → `INV202412310001`, `INV202501010001`

### Monthly
Counter resets to 0 at the start of each month.
- Example: `SO{YYYYMM}0001` → `SO2024120001`, `SO2025010001`

### Yearly
Counter resets to 0 at the start of each year.
- Example: `PO{YYYY}000001` → `PO2024000001`, `PO2025000001`

### Fiscal Year
Counter resets to 0 at the start of each fiscal year (based on company settings).
- Example: `INV{YYYY}000001` → Resets on fiscal year start date

## Integration with Other Services

### Purchase Order Service

```typescript
// In purchase-order.ts
import { numberSequenceService, SEQUENCE_NAMES } from '@/lib/services/number-sequence'

async createPurchaseOrder(data: PurchaseOrderCreate) {
  // Generate PO number using sequence
  const poNumber = await numberSequenceService.getNextNumber(
    data.company_id,
    SEQUENCE_NAMES.PURCHASE_ORDER
  )
  
  // Create PO with generated number
  const po = await this.supabase
    .from('purchase_orders')
    .insert({
      ...data,
      po_number: poNumber,
    })
    .select()
    .single()
    
  return po.data
}
```

### Sales Order Service

```typescript
// In sales-order.ts
import { numberSequenceService, SEQUENCE_NAMES } from '@/lib/services/number-sequence'

async createSalesOrder(data: SalesOrderCreate) {
  const soNumber = await numberSequenceService.getNextNumber(
    data.company_id,
    SEQUENCE_NAMES.SALES_ORDER,
    'sales_order',
    // Will be set after creation
  )
  
  const so = await this.supabase
    .from('sales_orders')
    .insert({
      ...data,
      so_number: soNumber,
    })
    .select()
    .single()
    
  return so.data
}
```

## Default Sequences

When a new company is created, the following default sequences are automatically created:

1. **Purchase Order**: `PO{YYYY}000001` (yearly reset)
2. **Sales Order**: `SO{YYYY}000001` (yearly reset)
3. **Invoice**: `INV{YYYY}000001` (yearly reset)
4. **Quotation**: `QT{YYYY}000001` (yearly reset)
5. **Production Order**: `MO{YYYY}000001` (yearly reset)

## UI Features

The Number Sequences page (`/settings/number-sequences`) provides:

1. **List View**: See all configured sequences with their current values
2. **Create/Edit**: Configure new sequences or modify existing ones
3. **Preview**: Real-time preview of how numbers will be formatted
4. **History**: View all generated numbers for a sequence
5. **Reset**: Manually reset a sequence to 0
6. **Duplicate**: Copy a sequence configuration with a new name
7. **Delete**: Remove unused sequences

## Best Practices

### 1. Use Meaningful Prefixes
```typescript
// Good
prefix: 'PO{YYYY}'  // Clear it's a Purchase Order
prefix: 'INV-'      // Clear it's an Invoice

// Avoid
prefix: 'DOC'       // Too generic
```

### 2. Include Year for Yearly Resets
```typescript
// Good - Year in prefix with yearly reset
prefix: 'SO{YYYY}'
reset_frequency: 'yearly'

// Avoid - Yearly reset without year in format
prefix: 'SO'
reset_frequency: 'yearly'
// Numbers will look like: SO000001, SO000001 (confusing!)
```

### 3. Appropriate Padding
```typescript
// For small volumes (< 1000/period)
padding: 4  // 0001-9999

// For medium volumes (< 100,000/period)
padding: 6  // 000001-999999

// For high volumes
padding: 8  // 00000001-99999999
```

### 4. Don't Change Active Sequences
Once a sequence is in use, avoid changing its format. Instead:
- Create a new sequence with the desired format
- Deactivate the old sequence
- Update code to use the new sequence

### 5. Test Before Production
Always preview the format before activating a sequence:
```typescript
const preview = await numberSequenceService.previewSequence(
  prefix,
  suffix,
  padding
)
console.log('Format will be:', preview.format)
console.log('Examples:', preview.examples)
```

## Error Handling

```typescript
try {
  const number = await numberSequenceService.getNextNumber(
    companyId,
    'purchase_order'
  )
} catch (error) {
  if (error.message.includes('not found')) {
    // Sequence doesn't exist - create it
    await numberSequenceService.createSequence({
      company_id: companyId,
      sequence_name: 'purchase_order',
      prefix: 'PO{YYYY}',
      padding: 6,
      reset_frequency: 'yearly',
    })
    // Retry
    const number = await numberSequenceService.getNextNumber(
      companyId,
      'purchase_order'
    )
  } else {
    throw error
  }
}
```

## Performance Considerations

1. **Database Function**: Number generation uses a database function with row locking to ensure thread safety
2. **Indexing**: Sequences are indexed by company_id and sequence_name for fast lookups
3. **History**: History table is indexed by sequence_id and reference for efficient queries
4. **Caching**: Consider caching sequence configurations (not current values) in application memory

## Security

- **Row Level Security**: All tables have RLS policies to ensure company data isolation
- **Audit Trail**: All generated numbers are logged with user and timestamp
- **Validation**: Sequence names must be lowercase alphanumeric with underscores only
- **Permissions**: Only users with appropriate permissions can modify sequences

## Migration

To apply the number sequence migration:

```bash
# Using Supabase CLI
supabase db push

# Or manually execute
psql -h your-host -U your-user -d your-db -f sql/number_sequence_migration.sql
```

## Testing

```typescript
// Test sequence creation
const sequence = await numberSequenceService.createSequence({
  company_id: testCompanyId,
  sequence_name: 'test_sequence',
  prefix: 'TEST',
  padding: 4,
  increment_by: 1,
  reset_frequency: 'never',
})

// Test number generation
const num1 = await numberSequenceService.getNextNumber(
  testCompanyId,
  'test_sequence'
)
expect(num1).toBe('TEST0001')

const num2 = await numberSequenceService.getNextNumber(
  testCompanyId,
  'test_sequence'
)
expect(num2).toBe('TEST0002')

// Test reset
await numberSequenceService.resetSequence(sequence.id)
const num3 = await numberSequenceService.getNextNumber(
  testCompanyId,
  'test_sequence'
)
expect(num3).toBe('TEST0001')
```

## Troubleshooting

### Numbers Not Incrementing
- Check if sequence is active (`is_active = true`)
- Verify the sequence exists for the company
- Check database logs for errors

### Duplicate Numbers
- This should never happen due to database locking
- If it does, check for concurrent transactions bypassing the service
- Always use `getNextNumber()` function, never manually increment

### Reset Not Working
- Check `reset_frequency` setting
- Verify `last_reset_date` is being updated
- Check if fiscal year settings are correct (for fiscal_year reset)

### Preview Not Matching Generated Numbers
- Preview uses current date for placeholders
- Generated numbers use the date at generation time
- This is expected behavior

## Support

For issues or questions:
1. Check this documentation
2. Review the migration SQL file
3. Check application logs
4. Contact the development team
