# Number Sequence Configuration - Quick Start Guide

## Overview

Number sequences automatically generate unique numbers for documents like purchase orders, invoices, sales orders, etc. This guide will help you set up and use number sequences in your ERP system.

## What You'll Learn

- How to configure number sequences
- How to use dynamic placeholders
- How to integrate sequences into your code
- Best practices for number formatting

## Prerequisites

- Database migration applied (`sql/number_sequence_migration.sql`)
- User with access to Settings module
- Company configured in the system

## Step 1: Apply Database Migration

First, apply the number sequence migration to create the required tables:

```bash
# Using Supabase CLI
supabase db push

# Or using the SQL file directly
psql -h your-host -U your-user -d your-db -f sql/number_sequence_migration.sql
```

This creates:
- `number_sequences` table
- `number_sequence_history` table
- Database functions for number generation
- Default sequences for common document types

## Step 2: Access Number Sequences

Navigate to **Settings → Number Sequences** in your ERP system.

You'll see default sequences already created:
- Purchase Order (PO)
- Sales Order (SO)
- Invoice (INV)
- Quotation (QT)
- Production Order (MO)

## Step 3: Create a Custom Sequence

Click **"Add Sequence"** and configure:

### Basic Settings Tab

1. **Sequence Name**: Unique identifier (e.g., `delivery_note`)
   - Use lowercase letters, numbers, and underscores only
   - Cannot be changed after creation

2. **Description**: Human-readable description (e.g., "Delivery Note Numbering")

3. **Padding**: Number of digits (1-15)
   - Example: Padding of 6 → `000001`, `000002`, etc.

4. **Increment By**: How much to increment (usually 1)

5. **Reset Frequency**: When to reset the counter
   - **Never**: Continuous numbering
   - **Daily**: Reset each day
   - **Monthly**: Reset each month
   - **Yearly**: Reset each year
   - **Fiscal Year**: Reset at fiscal year start

6. **Active**: Enable/disable the sequence

### Format & Preview Tab

1. **Prefix**: Text before the number
   - Example: `DN{YYYY}`
   - Supports placeholders (see below)

2. **Suffix**: Text after the number
   - Example: `-{MM}`
   - Supports placeholders (see below)

3. **Preview**: See real-time examples of generated numbers

## Step 4: Understanding Placeholders

Use these dynamic placeholders in prefix or suffix:

| Placeholder | Description | Example (Dec 31, 2024) |
|-------------|-------------|------------------------|
| `{YYYY}` | Four-digit year | 2024 |
| `{YY}` | Two-digit year | 24 |
| `{MM}` | Two-digit month | 12 |
| `{DD}` | Two-digit day | 31 |

### Example Formats

```
Prefix: PO{YYYY}    Padding: 6    Suffix: (none)
Result: PO2024000001, PO2024000002, ...

Prefix: INV-{YYYY}{MM}-    Padding: 4    Suffix: (none)
Result: INV-202412-0001, INV-202412-0002, ...

Prefix: SO    Padding: 8    Suffix: -{YY}
Result: SO00000001-24, SO00000002-24, ...

Prefix: DN{YYYYMMDD}    Padding: 3    Suffix: (none)
Result: DN202412310001, DN202412310002, ...
```

## Step 5: Using Sequences in Code

### Import the Service

```typescript
import { numberSequenceService, SEQUENCE_NAMES } from '@/lib/services/number-sequence'
```

### Generate a Number

```typescript
// In your service (e.g., purchase-order.ts)
async createPurchaseOrder(data: PurchaseOrderCreate) {
  // Generate PO number
  const poNumber = await numberSequenceService.getNextNumber(
    data.company_id,
    SEQUENCE_NAMES.PURCHASE_ORDER,
    'purchase_order',  // reference type (optional)
    purchaseOrderId    // reference id (optional)
  )
  
  // Use the generated number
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

### Check if Sequence Exists

```typescript
const sequence = await numberSequenceService.getSequence(
  companyId,
  'custom_sequence'
)

if (!sequence) {
  // Create it
  await numberSequenceService.createSequence({
    company_id: companyId,
    sequence_name: 'custom_sequence',
    prefix: 'CUSTOM',
    padding: 6,
    reset_frequency: 'yearly',
  })
}
```

## Step 6: Common Use Cases

### Case 1: Simple Sequential Numbers

**Requirement**: Generate simple sequential numbers like 1, 2, 3...

**Configuration**:
- Prefix: (empty)
- Padding: 1
- Suffix: (empty)
- Reset: Never

**Result**: `1`, `2`, `3`, `4`, ...

### Case 2: Year-Based Invoice Numbers

**Requirement**: Invoice numbers that reset each year with year prefix

**Configuration**:
- Prefix: `INV{YYYY}`
- Padding: 6
- Suffix: (empty)
- Reset: Yearly

**Result**: `INV2024000001`, `INV2024000002`, ..., `INV2025000001`

### Case 3: Daily Delivery Notes

**Requirement**: Delivery notes that reset daily with date

**Configuration**:
- Prefix: `DN{YYYYMMDD}`
- Padding: 3
- Suffix: (empty)
- Reset: Daily

**Result**: `DN202412310001`, `DN202412310002`, ..., `DN202501010001`

### Case 4: Monthly Sales Orders

**Requirement**: Sales orders with year-month prefix, reset monthly

**Configuration**:
- Prefix: `SO{YYYY}{MM}-`
- Padding: 4
- Suffix: (empty)
- Reset: Monthly

**Result**: `SO202412-0001`, `SO202412-0002`, ..., `SO202501-0001`

## Step 7: Managing Sequences

### View History

Click the **History** icon to see all generated numbers:
- Generated number
- Timestamp
- User who generated it
- Reference document

### Reset a Sequence

Click the **Reset** icon to reset the counter to 0:
- Useful when starting a new period manually
- Cannot be undone
- Confirmation required

### Duplicate a Sequence

Click the **Duplicate** icon to copy a sequence:
- Creates a new sequence with same settings
- Requires a new unique name
- Useful for creating similar sequences

### Edit a Sequence

Click the **Edit** icon to modify:
- Description
- Prefix/suffix
- Padding
- Increment
- Reset frequency
- Active status

**Note**: Cannot change sequence name after creation

### Delete a Sequence

Click the **Delete** icon to remove:
- Only if not in use
- Confirmation required
- Cannot be undone

## Step 8: Best Practices

### ✅ DO

1. **Include year in prefix for yearly resets**
   ```
   Prefix: PO{YYYY}
   Reset: Yearly
   ```

2. **Use appropriate padding**
   - Small volume: 4 digits (up to 9,999)
   - Medium volume: 6 digits (up to 999,999)
   - High volume: 8 digits (up to 99,999,999)

3. **Test format before activating**
   - Use the preview feature
   - Generate a few test numbers
   - Verify format meets requirements

4. **Use meaningful prefixes**
   ```
   PO = Purchase Order
   SO = Sales Order
   INV = Invoice
   DN = Delivery Note
   ```

5. **Document your sequences**
   - Add clear descriptions
   - Note the purpose
   - Explain any special formatting

### ❌ DON'T

1. **Don't change active sequences**
   - Create a new sequence instead
   - Deactivate the old one
   - Update code to use new sequence

2. **Don't use special characters in sequence names**
   ```
   ❌ purchase-order
   ❌ Purchase_Order
   ✅ purchase_order
   ```

3. **Don't use insufficient padding**
   ```
   ❌ Padding: 2 (only 99 numbers)
   ✅ Padding: 6 (999,999 numbers)
   ```

4. **Don't forget to include year with yearly reset**
   ```
   ❌ Prefix: PO, Reset: Yearly
      (Numbers look same each year)
   ✅ Prefix: PO{YYYY}, Reset: Yearly
      (Clear which year)
   ```

## Step 9: Troubleshooting

### Problem: Sequence not found error

**Solution**: Create the sequence first
```typescript
await numberSequenceService.createSequence({
  company_id: companyId,
  sequence_name: 'my_sequence',
  prefix: 'SEQ',
  padding: 6,
})
```

### Problem: Numbers not incrementing

**Check**:
1. Is sequence active? (is_active = true)
2. Does sequence exist for this company?
3. Are you using the correct sequence name?

### Problem: Preview doesn't match generated numbers

**Explanation**: This is normal
- Preview uses current date for placeholders
- Generated numbers use date at generation time
- If generated on different date, placeholders will differ

### Problem: Want to change format of existing sequence

**Solution**: Don't modify active sequences
1. Create new sequence with desired format
2. Update code to use new sequence
3. Deactivate old sequence (don't delete - keeps history)

## Step 10: Integration Examples

### Purchase Order Service

```typescript
// lib/services/purchase-order.ts
import { numberSequenceService, SEQUENCE_NAMES } from '@/lib/services/number-sequence'

async createPurchaseOrder(request: PurchaseOrderCreate) {
  // Generate PO number
  const poNumber = await numberSequenceService.getNextNumber(
    request.company_id,
    SEQUENCE_NAMES.PURCHASE_ORDER
  )
  
  // Create PO
  const { data, error } = await this.supabase
    .from('purchase_orders')
    .insert({
      company_id: request.company_id,
      po_number: poNumber,
      supplier_id: request.supplier_id,
      // ... other fields
    })
    .select()
    .single()
    
  if (error) throw error
  return data
}
```

### Invoice Service

```typescript
// lib/services/invoice.ts
import { numberSequenceService, SEQUENCE_NAMES } from '@/lib/services/number-sequence'

async createInvoice(request: InvoiceCreate) {
  const invoiceNumber = await numberSequenceService.getNextNumber(
    request.company_id,
    SEQUENCE_NAMES.INVOICE,
    'invoice'
  )
  
  const { data, error } = await this.supabase
    .from('invoices')
    .insert({
      company_id: request.company_id,
      invoice_number: invoiceNumber,
      customer_id: request.customer_id,
      // ... other fields
    })
    .select()
    .single()
    
  if (error) throw error
  
  // Update history with reference
  // (automatically done by getNextNumber if reference_id provided)
  
  return data
}
```

### Custom Document Service

```typescript
// lib/services/custom-document.ts
import { numberSequenceService } from '@/lib/services/number-sequence'

async createDocument(companyId: string) {
  // Ensure sequence exists
  let sequence = await numberSequenceService.getSequence(
    companyId,
    'custom_document'
  )
  
  if (!sequence) {
    sequence = await numberSequenceService.createSequence({
      company_id: companyId,
      sequence_name: 'custom_document',
      description: 'Custom Document Numbering',
      prefix: 'DOC{YYYY}',
      padding: 6,
      reset_frequency: 'yearly',
    })
  }
  
  // Generate number
  const docNumber = await numberSequenceService.getNextNumber(
    companyId,
    'custom_document'
  )
  
  return docNumber
}
```

## Next Steps

1. **Review default sequences** - Check if they meet your needs
2. **Create custom sequences** - For any additional document types
3. **Update services** - Integrate number generation into your services
4. **Test thoroughly** - Verify numbers generate correctly
5. **Monitor usage** - Check history to ensure proper operation

## Additional Resources

- **Full Documentation**: `lib/services/NUMBER_SEQUENCE_README.md`
- **Database Migration**: `sql/number_sequence_migration.sql`
- **Service Code**: `lib/services/number-sequence.ts`
- **UI Page**: `app/settings/number-sequences/page.tsx`

## Support

If you encounter issues:
1. Check the preview to verify format
2. Review the history to see what was generated
3. Check application logs for errors
4. Verify database migration was applied
5. Ensure user has proper permissions

## Summary

Number sequences provide:
- ✅ Automatic unique number generation
- ✅ Configurable formats with placeholders
- ✅ Multiple reset frequency options
- ✅ Complete audit trail
- ✅ Thread-safe operation
- ✅ Easy integration

You're now ready to use number sequences in your ERP system!
