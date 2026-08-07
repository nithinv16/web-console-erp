# Number Sequence Configuration - Installation Guide

## Overview

This guide walks you through installing and setting up the Number Sequence Configuration feature in your ERP system.

## Prerequisites

- PostgreSQL database (via Supabase)
- Next.js application running
- Admin access to the database
- Node.js and npm installed

## Installation Steps

### Step 1: Apply Database Migration

The number sequence feature requires database tables and functions. Apply the migration:

#### Option A: Using Supabase CLI (Recommended)

```bash
# Navigate to your project directory
cd your-erp-project

# Apply the migration
supabase db push
```

#### Option B: Using psql

```bash
# Connect to your database
psql -h your-supabase-host \
     -U postgres \
     -d postgres \
     -f sql/number_sequence_migration.sql
```

#### Option C: Using Supabase Dashboard

1. Go to your Supabase project dashboard
2. Navigate to SQL Editor
3. Open `sql/number_sequence_migration.sql`
4. Copy the entire contents
5. Paste into the SQL Editor
6. Click "Run"

### Step 2: Verify Database Objects

After applying the migration, verify the following were created:

#### Tables
```sql
-- Check tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('number_sequences', 'number_sequence_history');
```

Expected output:
```
table_name
------------------------
number_sequences
number_sequence_history
```

#### Functions
```sql
-- Check functions exist
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
  AND routine_name IN ('get_next_sequence_number', 'preview_sequence_number');
```

Expected output:
```
routine_name
---------------------------
get_next_sequence_number
preview_sequence_number
```

#### RLS Policies
```sql
-- Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
  AND tablename IN ('number_sequences', 'number_sequence_history');
```

Expected output:
```
tablename                | rowsecurity
-------------------------+-------------
number_sequences         | t
number_sequence_history  | t
```

### Step 3: Verify Default Sequences

Check that default sequences were created for existing companies:

```sql
SELECT 
  ns.sequence_name,
  ns.prefix,
  ns.padding,
  ns.reset_frequency,
  c.name as company_name
FROM number_sequences ns
JOIN companies c ON c.id = ns.company_id
ORDER BY c.name, ns.sequence_name;
```

You should see default sequences for:
- `purchase_order`
- `sales_order`
- `invoice`
- `quotation`
- `production_order`

### Step 4: Test the Service

Create a test script to verify the service works:

```typescript
// test-number-sequence.ts
import { numberSequenceService } from '@/lib/services/number-sequence'

async function testNumberSequence() {
  const companyId = 'your-company-uuid'
  
  try {
    // 1. Get all sequences
    console.log('Fetching sequences...')
    const sequences = await numberSequenceService.getSequences(companyId)
    console.log(`Found ${sequences.length} sequences`)
    
    // 2. Create a test sequence
    console.log('\nCreating test sequence...')
    const testSeq = await numberSequenceService.createSequence({
      company_id: companyId,
      sequence_name: 'test_sequence',
      description: 'Test Sequence',
      prefix: 'TEST{YYYY}',
      padding: 4,
      reset_frequency: 'yearly',
    })
    console.log('Created:', testSeq.sequence_name)
    
    // 3. Generate numbers
    console.log('\nGenerating numbers...')
    const num1 = await numberSequenceService.getNextNumber(companyId, 'test_sequence')
    console.log('Number 1:', num1)
    
    const num2 = await numberSequenceService.getNextNumber(companyId, 'test_sequence')
    console.log('Number 2:', num2)
    
    // 4. Preview format
    console.log('\nPreviewing format...')
    const preview = await numberSequenceService.previewSequence('TEST{YYYY}', '', 4)
    console.log('Format:', preview.format)
    console.log('Examples:', preview.examples)
    
    // 5. View history
    console.log('\nViewing history...')
    const history = await numberSequenceService.getSequenceHistory(testSeq.id)
    console.log(`History entries: ${history.length}`)
    
    // 6. Clean up
    console.log('\nCleaning up...')
    await numberSequenceService.deleteSequence(testSeq.id)
    console.log('Test sequence deleted')
    
    console.log('\n✅ All tests passed!')
  } catch (error) {
    console.error('❌ Test failed:', error)
  }
}

testNumberSequence()
```

Run the test:
```bash
npx tsx test-number-sequence.ts
```

### Step 5: Access the UI

1. Start your Next.js application:
   ```bash
   npm run dev
   ```

2. Navigate to: `http://localhost:3000/settings/number-sequences`

3. You should see:
   - List of default sequences
   - "Add Sequence" button
   - Actions for each sequence (Edit, Delete, Reset, etc.)

### Step 6: Configure Navigation (Optional)

Add a link to the number sequences page in your settings navigation:

```typescript
// In your settings layout or navigation component
const settingsMenuItems = [
  // ... other items
  {
    title: 'Number Sequences',
    path: '/settings/number-sequences',
    icon: <NumbersIcon />,
  },
  // ... other items
]
```

## Post-Installation Configuration

### 1. Review Default Sequences

Navigate to Settings → Number Sequences and review the default sequences:

- **Purchase Order**: `PO{YYYY}000001`
- **Sales Order**: `SO{YYYY}000001`
- **Invoice**: `INV{YYYY}000001`
- **Quotation**: `QT{YYYY}000001`
- **Production Order**: `MO{YYYY}000001`

Modify these if they don't match your requirements.

### 2. Create Additional Sequences

Create sequences for any additional document types you need:

- Delivery Notes
- Goods Receipts
- Credit Notes
- Debit Notes
- Payment Receipts
- Journal Entries
- Employee IDs
- Customer IDs
- Supplier IDs
- Product SKUs
- Asset Tags

### 3. Update Existing Services

Update your existing services to use number sequences instead of manual number generation.

#### Example: Update Purchase Order Service

```typescript
// Before
private async generatePONumber(companyId: string): Promise<string> {
  const { count } = await this.supabase
    .from('purchase_orders')
    .select('*', { count: 'exact', head: true })
    .eq('company_id', companyId)
  
  const nextNumber = (count || 0) + 1
  const year = new Date().getFullYear()
  return `PO${year}${String(nextNumber).padStart(6, '0')}`
}

// After
import { numberSequenceService, SEQUENCE_NAMES } from '@/lib/services/number-sequence'

private async generatePONumber(companyId: string): Promise<string> {
  return await numberSequenceService.getNextNumber(
    companyId,
    SEQUENCE_NAMES.PURCHASE_ORDER
  )
}
```

### 4. Test Number Generation

Test number generation in each service:

1. Create a purchase order → Verify PO number format
2. Create a sales order → Verify SO number format
3. Create an invoice → Verify invoice number format
4. Create a quotation → Verify quotation number format

### 5. Monitor History

Periodically check the history to ensure:
- Numbers are being generated correctly
- No duplicates exist
- Reset frequencies are working
- References are being tracked

## Troubleshooting

### Issue: Migration fails with "relation already exists"

**Solution**: The tables already exist. You can either:
1. Drop the existing tables and re-run the migration
2. Skip the table creation and just run the function definitions

```sql
-- Drop existing tables (WARNING: This deletes data!)
DROP TABLE IF EXISTS number_sequence_history CASCADE;
DROP TABLE IF EXISTS number_sequences CASCADE;

-- Then re-run the migration
```

### Issue: "Permission denied" when generating numbers

**Solution**: Check RLS policies are correctly applied:

```sql
-- Verify user has access
SELECT * FROM number_sequences WHERE company_id = 'your-company-id';

-- If no results, check RLS policies
SELECT * FROM pg_policies WHERE tablename = 'number_sequences';
```

### Issue: Numbers not incrementing

**Solution**: Check the sequence is active:

```sql
UPDATE number_sequences 
SET is_active = true 
WHERE sequence_name = 'your_sequence_name';
```

### Issue: Preview not working

**Solution**: Verify the preview function exists:

```sql
SELECT preview_sequence_number('TEST', '', 6, 1);
```

If it fails, re-run the function definition from the migration.

### Issue: Default sequences not created

**Solution**: Manually insert default sequences:

```sql
INSERT INTO number_sequences (company_id, sequence_name, description, prefix, padding, reset_frequency)
VALUES 
  ('your-company-id', 'purchase_order', 'Purchase Order Number Sequence', 'PO{YYYY}', 6, 'yearly'),
  ('your-company-id', 'sales_order', 'Sales Order Number Sequence', 'SO{YYYY}', 6, 'yearly'),
  ('your-company-id', 'invoice', 'Invoice Number Sequence', 'INV{YYYY}', 6, 'yearly'),
  ('your-company-id', 'quotation', 'Quotation Number Sequence', 'QT{YYYY}', 6, 'yearly'),
  ('your-company-id', 'production_order', 'Production Order Number Sequence', 'MO{YYYY}', 6, 'yearly');
```

## Verification Checklist

Use this checklist to verify the installation:

- [ ] Database migration applied successfully
- [ ] Tables created: `number_sequences`, `number_sequence_history`
- [ ] Functions created: `get_next_sequence_number`, `preview_sequence_number`
- [ ] RLS policies enabled and working
- [ ] Default sequences created for all companies
- [ ] UI page accessible at `/settings/number-sequences`
- [ ] Can create new sequences via UI
- [ ] Can edit existing sequences via UI
- [ ] Can generate numbers via service
- [ ] Preview functionality works
- [ ] History tracking works
- [ ] Reset functionality works
- [ ] Services updated to use number sequences
- [ ] Number generation tested in production-like environment

## Rollback Procedure

If you need to rollback the installation:

### 1. Remove from Services

Remove number sequence imports and calls from your services.

### 2. Drop Database Objects

```sql
-- Drop functions
DROP FUNCTION IF EXISTS get_next_sequence_number(UUID, VARCHAR, VARCHAR, UUID);
DROP FUNCTION IF EXISTS preview_sequence_number(VARCHAR, VARCHAR, INTEGER, INTEGER);

-- Drop tables
DROP TABLE IF EXISTS number_sequence_history CASCADE;
DROP TABLE IF EXISTS number_sequences CASCADE;
```

### 3. Remove UI Files

```bash
rm app/settings/number-sequences/page.tsx
rm lib/services/number-sequence.ts
rm lib/services/NUMBER_SEQUENCE_README.md
rm NUMBER_SEQUENCE_QUICK_START.md
rm NUMBER_SEQUENCE_EXAMPLES.md
rm NUMBER_SEQUENCE_INSTALLATION.md
rm sql/number_sequence_migration.sql
```

### 4. Restore Old Number Generation

Restore the previous number generation logic in your services.

## Support

For issues or questions:

1. Check the troubleshooting section above
2. Review the documentation:
   - `lib/services/NUMBER_SEQUENCE_README.md`
   - `NUMBER_SEQUENCE_QUICK_START.md`
   - `NUMBER_SEQUENCE_EXAMPLES.md`
3. Check application logs
4. Verify database migration was applied correctly
5. Contact the development team

## Next Steps

After successful installation:

1. Read the Quick Start Guide: `NUMBER_SEQUENCE_QUICK_START.md`
2. Review examples: `NUMBER_SEQUENCE_EXAMPLES.md`
3. Configure sequences for your business needs
4. Update all services to use number sequences
5. Test thoroughly in a staging environment
6. Deploy to production
7. Monitor and adjust as needed

## Summary

The Number Sequence Configuration feature is now installed and ready to use. You can:

- ✅ Configure automatic number generation for any document type
- ✅ Use dynamic placeholders for dates
- ✅ Set custom reset frequencies
- ✅ Track complete history of generated numbers
- ✅ Preview formats before activating
- ✅ Manage sequences through an intuitive UI

Enjoy automated, consistent document numbering across your ERP system!
