# Data Import/Export Service

## Overview

The Data Import/Export Service provides comprehensive functionality for importing data from CSV and Excel files into the ERP system. It includes robust validation, error reporting, data mapping, and import history tracking.

## Features

- ✅ **CSV Import** - Import data from CSV files with customizable delimiters
- ✅ **Excel Import** - Import data from Excel files (.xlsx, .xls)
- ✅ **Data Validation** - Comprehensive validation with detailed error reporting
- ✅ **Data Mapping** - Flexible column mapping with transformations
- ✅ **Error Reporting** - Detailed error reports with row and column information
- ✅ **Import History** - Track all import operations with statistics
- ✅ **Template Generation** - Generate import templates for each entity type
- ✅ **Dry Run Mode** - Validate data without importing

## Requirements

Implements Requirement 14.8:
- WHEN data is imported THEN the system SHALL validate and provide detailed error reports

## Installation

The service uses the optional `xlsx` library for Excel support. Make sure it's installed:

```bash
npm install xlsx
```

## Usage

### Basic Import

```typescript
import { dataImportService } from '@/lib/services/import-export';

// Import products from CSV
const file = // File object from input
const result = await dataImportService.importData(file, {
  format: 'csv',
  entity_type: 'products',
  has_header: true,
  company_id: 'company-123',
  user_id: 'user-456',
});

if (result.success) {
  console.log(`Imported ${result.inserted_rows} products`);
} else {
  console.error(`Failed with ${result.errors.length} errors`);
}
```

### Validation Only (Dry Run)

```typescript
const result = await dataImportService.importData(file, {
  format: 'csv',
  entity_type: 'customers',
  has_header: true,
  validate_only: true, // Don't import, just validate
  company_id: 'company-123',
  user_id: 'user-456',
});

console.log(`Validation found ${result.errors.length} errors`);
```

### Excel Import

```typescript
const result = await dataImportService.importData(file, {
  format: 'excel',
  entity_type: 'suppliers',
  has_header: true,
  sheet_name: 'Suppliers', // Optional, defaults to first sheet
  company_id: 'company-123',
  user_id: 'user-456',
});
```

### Update Existing Records

```typescript
const result = await dataImportService.importData(file, {
  format: 'csv',
  entity_type: 'products',
  has_header: true,
  update_existing: true,
  match_field: 'sku', // Match on SKU field
  company_id: 'company-123',
  user_id: 'user-456',
});
```

## Supported Entity Types

### Products
- SKU (required)
- Name (required)
- Description
- Category
- Brand
- Unit of Measure (required)
- Cost Price (required)
- Selling Price (required)
- MRP
- Tax Rate
- HSN Code
- Barcode
- Min Stock Level
- Reorder Point
- Status

### Customers
- Customer Code (required)
- Name (required)
- Email
- Phone
- GST Number
- Customer Type
- Credit Limit
- Payment Terms
- Status

### Suppliers
- Supplier Code (required)
- Name (required)
- Email
- Phone
- GST Number
- Payment Terms
- Credit Limit
- Status

### Employees
- Employee Code (required)
- First Name (required)
- Last Name (required)
- Email
- Phone
- Position
- Salary
- Hire Date
- Status

### Inventory
- Product SKU (required)
- Warehouse (required)
- Quantity (required)
- Batch Number
- Serial Number
- Expiry Date
- Unit Cost

## Custom Mappings

You can register custom mappings for your specific needs:

```typescript
import { dataImportService, ImportMapping } from '@/lib/services/import-export';

const customMapping: ImportMapping = {
  entity_type: 'custom',
  unique_fields: ['code'],
  columns: [
    {
      source_column: 'Code',
      target_field: 'code',
      data_type: 'string',
      required: true,
    },
    {
      source_column: 'Amount',
      target_field: 'amount',
      data_type: 'number',
      required: true,
      validate: (value) => {
        if (value < 0) return 'Amount must be positive';
        return true;
      },
    },
    {
      source_column: 'Date',
      target_field: 'date',
      data_type: 'date',
      required: true,
      transform: (value) => {
        // Custom date transformation
        return new Date(value).toISOString();
      },
    },
  ],
};

dataImportService.registerMapping(customMapping);
```

## Template Generation

Generate import templates for users:

```typescript
// Download template
dataImportService.downloadTemplate('products', 'products_template.csv');

// Or get blob
const blob = dataImportService.generateTemplate('customers');
```

## Error Handling

The service provides detailed error reporting:

```typescript
const result = await dataImportService.importData(file, options);

if (!result.success) {
  // Export errors to CSV
  dataImportService.downloadErrorReport(
    result.errors,
    'import_errors.csv'
  );

  // Or handle programmatically
  result.errors.forEach(error => {
    console.error(
      `Row ${error.row}, Column ${error.column}: ${error.error}`
    );
  });
}
```

### Error Structure

```typescript
interface ImportValidationError {
  row: number;           // Row number in file
  column?: string;       // Column name
  field?: string;        // Target field name
  value?: any;          // Invalid value
  error: string;        // Error message
  severity: 'error' | 'warning';
}
```

## Import History

Track all import operations:

```typescript
// Get import history
const history = dataImportService.getImportHistory('company-123', 50);

history.forEach(record => {
  console.log(`${record.filename}: ${record.inserted_rows} inserted, ${record.failed_rows} failed`);
});

// Get specific import
const importRecord = dataImportService.getImportById('import_123');

// Clear history
dataImportService.clearImportHistory('company-123');
```

## Import Result

```typescript
interface ImportResult {
  success: boolean;
  total_rows: number;      // Total rows in file
  processed_rows: number;  // Rows that passed validation
  inserted_rows: number;   // Successfully inserted
  updated_rows: number;    // Successfully updated
  skipped_rows: number;    // Skipped (validation failed)
  failed_rows: number;     // Failed to import
  errors: ImportValidationError[];
  warnings: ImportValidationError[];
  duration_ms: number;     // Import duration
  import_id?: string;      // Import history ID
}
```

## Data Types

Supported data types with automatic validation:

- **string** - Any text value
- **number** - Numeric values (integers or decimals)
- **boolean** - true/false, yes/no, 1/0
- **date** - ISO date strings or common date formats
- **email** - Valid email addresses
- **phone** - Phone numbers with various formats

## CSV Format

### With Headers
```csv
SKU,Name,Cost Price,Selling Price
PROD001,Product 1,100,150
PROD002,Product 2,200,300
```

### Without Headers
```csv
PROD001,Product 1,100,150
PROD002,Product 2,200,300
```

### Quoted Values
```csv
SKU,Name,Description
PROD001,"Product 1","Description with, comma"
PROD002,"Product ""Special""","Description with ""quotes"""
```

## Excel Format

- Supports .xlsx and .xls formats
- Can specify sheet name or use first sheet
- Headers in first row (if has_header is true)
- Empty cells are treated as null

## Best Practices

1. **Always validate first** - Use `validate_only: true` before actual import
2. **Use templates** - Generate and provide templates to users
3. **Handle errors gracefully** - Export error reports for users to fix
4. **Track history** - Monitor import operations for auditing
5. **Limit file size** - Use `max_rows` option for large files
6. **Provide feedback** - Show progress and results to users

## Example: Complete Import Flow

```typescript
async function handleImport(file: File) {
  try {
    // Step 1: Validate
    const validation = await dataImportService.importData(file, {
      format: 'csv',
      entity_type: 'products',
      has_header: true,
      validate_only: true,
      company_id: companyId,
      user_id: userId,
    });

    if (validation.errors.length > 0) {
      // Show errors to user
      dataImportService.downloadErrorReport(validation.errors);
      return;
    }

    // Step 2: Confirm with user
    const confirmed = await confirmImport(
      `Import ${validation.processed_rows} products?`
    );

    if (!confirmed) return;

    // Step 3: Import
    const result = await dataImportService.importData(file, {
      format: 'csv',
      entity_type: 'products',
      has_header: true,
      company_id: companyId,
      user_id: userId,
    });

    if (result.success) {
      showSuccess(`Imported ${result.inserted_rows} products`);
    } else {
      showError(`Import failed with ${result.failed_rows} errors`);
      dataImportService.downloadErrorReport(result.errors);
    }
  } catch (error) {
    showError('Import failed: ' + error.message);
  }
}
```

## Limitations

- Import operations are currently in-memory (not persisted to database)
- Large files may cause memory issues - use `max_rows` to limit
- Excel support requires the `xlsx` library to be installed
- Reference field lookups are not yet implemented
- Bulk database operations need to be implemented for production use

## Future Enhancements

- [ ] Async/background import processing
- [ ] Progress tracking for large imports
- [ ] Reference field lookups (foreign keys)
- [ ] Duplicate detection
- [ ] Import scheduling
- [ ] Import from URLs
- [ ] Import from APIs
- [ ] Data transformation rules
- [ ] Import templates with formulas

## Related Services

- `data-export.ts` - Export data to various formats
- `product.ts` - Product management
- `customer.ts` - Customer management
- `supplier.ts` - Supplier management
- `employee.ts` - Employee management
- `inventory.ts` - Inventory management
