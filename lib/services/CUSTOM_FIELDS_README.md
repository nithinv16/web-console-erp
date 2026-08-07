# Custom Fields Service

## Overview

The Custom Fields Service allows administrators to extend standard forms with additional fields specific to their business needs. Custom fields can be added to various entity types including products, customers, suppliers, orders, and more.

**Requirements:** 15.3

## Features

- ✅ Create custom fields for different entity types
- ✅ Support for multiple field types (text, number, date, dropdown, etc.)
- ✅ Field validation and configuration
- ✅ Required field enforcement
- ✅ Field ordering and organization
- ✅ Active/inactive field management
- ✅ Custom field value storage and retrieval

## Supported Field Types

| Field Type | Description | Configuration Options |
|------------|-------------|----------------------|
| `text` | Single-line text input | minLength, maxLength, pattern, placeholder |
| `textarea` | Multi-line text input | minLength, maxLength, placeholder |
| `number` | Numeric input | min, max, step, unit |
| `date` | Date picker | minDate, maxDate |
| `datetime` | Date and time picker | minDate, maxDate |
| `dropdown` | Select from predefined options | options (array of strings) |
| `checkbox` | Boolean yes/no | - |
| `email` | Email address input | - |
| `phone` | Phone number input | - |
| `url` | URL input | - |

## Supported Entity Types

- `product` - Products
- `customer` - Customers
- `supplier` - Suppliers
- `sales_order` - Sales Orders
- `purchase_order` - Purchase Orders
- `quotation` - Quotations
- `invoice` - Invoices
- `employee` - Employees
- `warehouse` - Warehouses
- `lead` - Leads
- `opportunity` - Opportunities

## Database Schema

### Tables

#### `custom_field_definitions`
Stores custom field definitions.

```sql
CREATE TABLE custom_field_definitions (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  field_label VARCHAR(200) NOT NULL,
  field_type VARCHAR(50) NOT NULL,
  field_config JSONB DEFAULT '{}',
  default_value TEXT,
  is_required BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  display_order INTEGER DEFAULT 0,
  help_text TEXT,
  validation_rules JSONB DEFAULT '{}',
  created_by UUID,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  UNIQUE(company_id, entity_type, field_name)
);
```

#### `custom_field_values`
Stores actual custom field values for entity records.

```sql
CREATE TABLE custom_field_values (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  field_definition_id UUID NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id UUID NOT NULL,
  field_value TEXT,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  UNIQUE(field_definition_id, entity_id)
);
```

## Usage Examples

### 1. Create a Custom Field

```typescript
import { customFieldsService } from '@/lib/services/custom-fields'

// Create a warranty period field for products
const field = await customFieldsService.createFieldDefinition({
  company_id: 'company-uuid',
  entity_type: 'product',
  field_name: 'warranty_period',
  field_label: 'Warranty Period',
  field_type: 'number',
  field_config: {
    min: 0,
    max: 120,
    unit: 'months'
  },
  is_required: false,
  help_text: 'Product warranty period in months',
  created_by: 'user-uuid'
})
```

### 2. Create a Dropdown Field

```typescript
// Create a country of origin dropdown
const field = await customFieldsService.createFieldDefinition({
  company_id: 'company-uuid',
  entity_type: 'product',
  field_name: 'country_of_origin',
  field_label: 'Country of Origin',
  field_type: 'dropdown',
  field_config: {
    options: ['India', 'China', 'USA', 'Germany', 'Japan']
  },
  is_required: true,
  created_by: 'user-uuid'
})
```

### 3. Get Custom Fields for an Entity Type

```typescript
// Get all active custom fields for products
const fields = await customFieldsService.getFieldDefinitions(
  'company-uuid',
  'product',
  true // activeOnly
)
```

### 4. Get Custom Fields with Values

```typescript
// Get custom fields with their values for a specific product
const fieldsWithValues = await customFieldsService.getFieldsWithValues(
  'company-uuid',
  'product',
  'product-uuid'
)

// fieldsWithValues will include the field definition and current value
fieldsWithValues.forEach(field => {
  console.log(`${field.field_label}: ${field.value}`)
})
```

### 5. Save Custom Field Values

```typescript
// Save custom field values for a product
await customFieldsService.saveFieldValues({
  company_id: 'company-uuid',
  entity_type: 'product',
  entity_id: 'product-uuid',
  field_values: {
    'field-definition-id-1': '24', // warranty_period
    'field-definition-id-2': 'India', // country_of_origin
    'field-definition-id-3': 'ISO 9001' // certification
  }
})
```

### 6. Update a Custom Field Definition

```typescript
// Update field configuration
await customFieldsService.updateFieldDefinition('field-id', {
  field_label: 'Warranty Duration',
  field_config: {
    min: 0,
    max: 60,
    unit: 'months'
  },
  help_text: 'Updated help text'
})
```

### 7. Deactivate a Custom Field

```typescript
// Deactivate a field (keeps data but hides from forms)
await customFieldsService.updateFieldDefinition('field-id', {
  is_active: false
})
```

## Using Custom Fields in Forms

### React Component Integration

```typescript
import CustomFieldRenderer from '@/components/common/CustomFieldRenderer'
import { customFieldsService } from '@/lib/services/custom-fields'

function ProductForm() {
  const [customFields, setCustomFields] = useState([])
  const [customFieldValues, setCustomFieldValues] = useState({})
  const [customFieldErrors, setCustomFieldErrors] = useState({})

  // Load custom fields
  useEffect(() => {
    const loadFields = async () => {
      const fields = await customFieldsService.getFieldsWithValues(
        companyId,
        'product',
        productId
      )
      setCustomFields(fields)
      
      // Initialize values
      const values = {}
      fields.forEach(field => {
        values[field.id] = field.value || ''
      })
      setCustomFieldValues(values)
    }
    loadFields()
  }, [companyId, productId])

  // Handle custom field change
  const handleCustomFieldChange = (fieldId: string, value: string) => {
    setCustomFieldValues(prev => ({
      ...prev,
      [fieldId]: value
    }))
  }

  // Save form with custom fields
  const handleSave = async () => {
    try {
      // Save main entity data
      await saveProduct(productData)
      
      // Save custom field values
      await customFieldsService.saveFieldValues({
        company_id: companyId,
        entity_type: 'product',
        entity_id: productId,
        field_values: customFieldValues
      })
      
      toast.success('Product saved successfully')
    } catch (error) {
      toast.error(error.message)
    }
  }

  return (
    <form>
      {/* Standard form fields */}
      <TextField label="Product Name" ... />
      <TextField label="SKU" ... />
      
      {/* Custom fields */}
      <CustomFieldRenderer
        fields={customFields}
        values={customFieldValues}
        onChange={handleCustomFieldChange}
        errors={customFieldErrors}
      />
      
      <Button onClick={handleSave}>Save</Button>
    </form>
  )
}
```

## Validation

The service automatically validates custom field values based on:

1. **Field Type Validation**
   - Number fields must be valid numbers
   - Email fields must be valid email addresses
   - URL fields must be valid URLs
   - Date fields must be valid dates

2. **Configuration Validation**
   - Min/max values for numbers
   - Min/max length for text
   - Min/max dates for date fields
   - Dropdown values must be in options list

3. **Required Field Validation**
   - Required fields must have a value

Example validation error:

```typescript
try {
  await customFieldsService.saveFieldValues({
    company_id: 'company-uuid',
    entity_type: 'product',
    entity_id: 'product-uuid',
    field_values: {
      'field-id': 'invalid-value'
    }
  })
} catch (error) {
  // error.message will contain validation error
  console.error(error.message)
}
```

## Best Practices

### 1. Field Naming
- Use lowercase letters, numbers, and underscores only
- Use descriptive names: `warranty_period` not `wp`
- Avoid special characters and spaces

### 2. Field Labels
- Use clear, user-friendly labels
- Keep labels concise but descriptive
- Use proper capitalization

### 3. Help Text
- Provide helpful guidance for users
- Explain expected format or values
- Include examples when useful

### 4. Field Organization
- Use `display_order` to control field sequence
- Group related fields together
- Place required fields first

### 5. Dropdown Options
- Keep option lists manageable (< 20 items)
- Use consistent naming conventions
- Consider alphabetical ordering

### 6. Performance
- Load custom fields only when needed
- Cache field definitions when possible
- Use batch operations for multiple values

## API Reference

### CustomFieldsService Methods

#### `createFieldDefinition(input: CreateCustomFieldInput): Promise<CustomFieldDefinition>`
Creates a new custom field definition.

#### `getFieldDefinitions(companyId: string, entityType: EntityType, activeOnly?: boolean): Promise<CustomFieldDefinition[]>`
Gets all custom field definitions for an entity type.

#### `getFieldDefinition(id: string): Promise<CustomFieldDefinition | null>`
Gets a single custom field definition by ID.

#### `updateFieldDefinition(id: string, updates: UpdateCustomFieldInput): Promise<CustomFieldDefinition>`
Updates a custom field definition.

#### `deleteFieldDefinition(id: string): Promise<void>`
Deletes a custom field definition and all its values.

#### `getFieldsWithValues(companyId: string, entityType: EntityType, entityId: string): Promise<CustomFieldWithValue[]>`
Gets custom fields with their values for a specific entity.

#### `saveFieldValues(input: SaveFieldValuesInput): Promise<void>`
Saves custom field values for an entity.

#### `getFieldValues(companyId: string, entityType: EntityType, entityId: string): Promise<Record<string, string>>`
Gets custom field values for an entity as a key-value map.

#### `validateFieldValue(definition: CustomFieldDefinition, value: string): void`
Validates a field value against its definition. Throws ApiError if invalid.

## Migration

To set up the custom fields tables, run the migration:

```bash
# Apply the migration
psql -d your_database -f sql/custom_fields_migration.sql
```

## Security

- Row Level Security (RLS) is enabled on all tables
- Users can only access custom fields for their company
- Field definitions and values are isolated by company_id
- All operations require authentication

## Troubleshooting

### Issue: "Field name must contain only lowercase letters, numbers, and underscores"
**Solution:** Use only lowercase letters, numbers, and underscores in field names. No spaces or special characters.

### Issue: "A field with this name already exists for this entity type"
**Solution:** Field names must be unique per entity type within a company. Choose a different name or update the existing field.

### Issue: "Dropdown fields must have at least one option"
**Solution:** Ensure dropdown fields have at least one option defined in the field_config.

### Issue: Custom field values not saving
**Solution:** Ensure the entity record exists before saving custom field values. The entity_id must reference a valid record.

### Issue: Custom fields not appearing in forms
**Solution:** Check that fields are marked as active (`is_active = true`) and that you're loading fields for the correct entity type.

## Related Files

- Service: `lib/services/custom-fields.ts`
- UI Page: `app/settings/custom-fields/page.tsx`
- Component: `components/common/CustomFieldRenderer.tsx`
- Migration: `sql/custom_fields_migration.sql`
- Types: Defined in service file

## Support

For issues or questions about custom fields:
1. Check this documentation
2. Review the service code for implementation details
3. Check database logs for errors
4. Verify RLS policies are correctly configured

