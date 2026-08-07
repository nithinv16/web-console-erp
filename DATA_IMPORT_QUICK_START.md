# Data Import Quick Start Guide

Get started with importing data from Excel, Tally, or generating sample data in minutes.

## Quick Links

- [Excel Import](#excel-import)
- [Tally Import](#tally-import)
- [Sample Data Generation](#sample-data-generation)

## Excel Import

### Step 1: Download Template

```typescript
import { excelImportSystem } from '@/lib/services/ai/excel-import-system';

// Download template for products
const template = await excelImportSystem.exportTemplate('products');
```

### Step 2: Fill Template

Open the downloaded Excel file and fill in your data:

| SKU | Name | Unit | Cost Price | Selling Price | HSN Code |
|-----|------|------|------------|---------------|----------|
| PROD001 | Product 1 | PCS | 100 | 150 | 8517 |
| PROD002 | Product 2 | KG | 50 | 75 | 2501 |

### Step 3: Import Data

```typescript
const result = await excelImportSystem.importFromExcel({
  file: uploadedFile,
  entity_type: 'products',
  has_header: true,
  auto_map_columns: true,
  company_id: 'your-company-id',
  user_id: 'your-user-id',
});

if (result.success) {
  console.log(`Imported ${result.imported_rows} products`);
} else {
  console.error('Import failed:', result.errors);
}
```

### Supported Entity Types

- `products` - Product catalog
- `customers` - Customer list
- `suppliers` - Supplier list
- `employees` - Employee records
- `inventory` - Stock levels

## Tally Import

### Step 1: Export from Tally

1. Open Tally
2. Go to Gateway of Tally > Display > Reports
3. Select the report you want to export
4. Press Alt+E for Export
5. Choose XML format
6. Save the file

### Step 2: Import to ERP

```typescript
import { tallyImportSystem } from '@/lib/services/ai/tally-import-system';

const result = await tallyImportSystem.importFromTally({
  file: tallyXmlFile,
  import_types: ['ledgers', 'stock_items', 'parties'],
  company_id: 'your-company-id',
  user_id: 'your-user-id',
});

console.log('Imported:', result.imported_data);
```

### What Gets Imported

| Tally Data | Maps To |
|------------|---------|
| Stock Items | Products |
| Sundry Debtors | Customers |
| Sundry Creditors | Suppliers |
| Ledgers | Chart of Accounts |
| Vouchers | Transactions |

## Sample Data Generation

### Quick Start

```typescript
import { sampleDataGenerator } from '@/lib/services/ai/sample-data-generator';

// Generate small sample data for retail business
const result = await sampleDataGenerator.generateSampleData({
  company_id: 'your-company-id',
  user_id: 'your-user-id',
  modules: ['all'], // or specific modules
  data_size: 'small',
  language: 'en',
  business_type: 'retail',
});

console.log('Generated:', result.generated_data);
```

### Data Sizes

| Size | Products | Customers | Orders | Best For |
|------|----------|-----------|--------|----------|
| Small | 10 | 5 | 5 | Quick exploration |
| Medium | 50 | 20 | 20 | Realistic testing |
| Large | 200 | 100 | 100 | Full demo |

### Business Types

- **Retail**: FMCG products, individual customers
- **Wholesale**: Bulk items, business customers
- **Manufacturing**: Raw materials, components
- **Distribution**: Mixed products, varied customers

### Clear Sample Data

```typescript
await sampleDataGenerator.clearSampleData('your-company-id');
```

## Common Workflows

### 1. New User Onboarding

```typescript
// Step 1: Generate sample data
await sampleDataGenerator.generateSampleData({
  company_id: companyId,
  user_id: userId,
  modules: ['products', 'customers', 'sales_orders'],
  data_size: 'small',
  language: 'en',
  business_type: 'retail',
});

// Step 2: User explores the system

// Step 3: Clear sample data
await sampleDataGenerator.clearSampleData(companyId);

// Step 4: Import real data
await excelImportSystem.importFromExcel({
  file: realDataFile,
  entity_type: 'products',
  has_header: true,
  auto_map_columns: true,
  company_id: companyId,
  user_id: userId,
});
```

### 2. Migrating from Tally

```typescript
// Step 1: Export all data from Tally
// (Use Tally's export feature)

// Step 2: Import ledgers first
await tallyImportSystem.importFromTally({
  file: tallyFile,
  import_types: ['ledgers', 'groups'],
  company_id: companyId,
  user_id: userId,
});

// Step 3: Import stock items
await tallyImportSystem.importFromTally({
  file: tallyFile,
  import_types: ['stock_items'],
  company_id: companyId,
  user_id: userId,
});

// Step 4: Import parties
await tallyImportSystem.importFromTally({
  file: tallyFile,
  import_types: ['parties'],
  company_id: companyId,
  user_id: userId,
});

// Step 5: Import vouchers
await tallyImportSystem.importFromTally({
  file: tallyFile,
  import_types: ['vouchers'],
  company_id: companyId,
  user_id: userId,
});
```

### 3. Bulk Product Import

```typescript
// Step 1: Download template
const template = await excelImportSystem.exportTemplate('products');

// Step 2: Fill template with products

// Step 3: Validate first
const validation = await excelImportSystem.importFromExcel({
  file: productFile,
  entity_type: 'products',
  has_header: true,
  auto_map_columns: true,
  validate_only: true, // Don't import yet
  company_id: companyId,
  user_id: userId,
});

// Step 4: Check for errors
if (validation.errors.length > 0) {
  console.error('Validation errors:', validation.errors);
  // Fix errors in Excel file
  return;
}

// Step 5: Import for real
const result = await excelImportSystem.importFromExcel({
  file: productFile,
  entity_type: 'products',
  has_header: true,
  auto_map_columns: true,
  validate_only: false,
  company_id: companyId,
  user_id: userId,
});
```

## Error Handling

### Excel Import Errors

```typescript
const result = await excelImportSystem.importFromExcel(options);

if (!result.success) {
  // Group errors by type
  const errorsByType = result.errors.reduce((acc, error) => {
    const type = error.column || 'general';
    if (!acc[type]) acc[type] = [];
    acc[type].push(error);
    return acc;
  }, {} as Record<string, typeof result.errors>);

  // Display errors to user
  Object.entries(errorsByType).forEach(([type, errors]) => {
    console.log(`${type}: ${errors.length} errors`);
    errors.forEach(error => {
      console.log(`  Row ${error.row}: ${error.error}`);
    });
  });
}
```

### Tally Import Errors

```typescript
const result = await tallyImportSystem.importFromTally(options);

if (!result.success) {
  result.errors.forEach(error => {
    console.error(`${error.type} - ${error.record}: ${error.error}`);
  });
}

// Check warnings
result.warnings.forEach(warning => {
  console.warn(`${warning.type} - ${warning.record}: ${warning.warning}`);
});
```

## Tips & Best Practices

### Excel Import

✅ **DO:**
- Use templates for consistent formatting
- Validate before importing
- Start with small batches
- Review auto-mapped columns

❌ **DON'T:**
- Import without validation
- Use special characters in codes
- Leave required fields empty
- Import duplicate records

### Tally Import

✅ **DO:**
- Export from Tally in XML format
- Import in correct order (ledgers → items → vouchers)
- Review mapped data before confirming
- Keep Tally backup

❌ **DON'T:**
- Import partial data
- Skip ledger import
- Import without reviewing mappings
- Delete Tally data immediately

### Sample Data

✅ **DO:**
- Start with small size
- Clear before importing real data
- Use appropriate business type
- Explore all features

❌ **DON'T:**
- Use sample data in production
- Mix sample and real data
- Generate large data on slow devices
- Forget to clear sample data

## Troubleshooting

### "Column not found" Error

**Problem**: Required column missing in Excel file

**Solution**:
1. Download template
2. Copy column names exactly
3. Ensure no extra spaces
4. Check for hidden columns

### "Invalid GST Number" Error

**Problem**: GST number format incorrect

**Solution**:
- Format: 29ABCDE1234F1Z5
- 2 digits (state code)
- 10 characters (PAN)
- 1 digit (entity number)
- 1 letter (Z)
- 1 alphanumeric (checksum)

### "Tally XML Parse Error"

**Problem**: XML file is corrupted or invalid

**Solution**:
1. Re-export from Tally
2. Check file is not truncated
3. Ensure XML is well-formed
4. Try smaller data set

### "Sample Data Already Exists"

**Problem**: Sample data not cleared

**Solution**:
```typescript
await sampleDataGenerator.clearSampleData(companyId);
```

## Performance Tips

### Large Excel Files

```typescript
// Import in batches
const batchSize = 1000;
for (let i = 0; i < totalRows; i += batchSize) {
  await excelImportSystem.importFromExcel({
    ...options,
    start_row: i,
    end_row: i + batchSize,
  });
}
```

### Tally Import Optimization

```typescript
// Import only what you need
const result = await tallyImportSystem.importFromTally({
  file: tallyFile,
  import_types: ['stock_items'], // Only stock items
  company_id: companyId,
  user_id: userId,
});
```

## Next Steps

After importing data:

1. **Verify Data**
   - Check product counts
   - Review customer list
   - Validate inventory levels

2. **Configure Settings**
   - Set up tax rates
   - Configure payment terms
   - Define user permissions

3. **Start Using**
   - Create first invoice
   - Record payment
   - Generate reports

## Support

Need help?

1. Check [Full Documentation](./lib/services/ai/DATA_IMPORT_README.md)
2. Review error messages
3. Test with sample data
4. Contact support team

## Related Guides

- [Onboarding Wizard](./GUIDED_WORKFLOWS_QUICK_START.md)
- [Data Export](./DATA_EXPORT_QUICK_START.md)
- [Sample Data](./lib/services/ai/DATA_IMPORT_README.md#sample-data-generator)
