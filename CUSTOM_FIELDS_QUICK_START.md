# Custom Fields - Quick Start Guide

## Overview

Custom Fields allow you to extend standard forms with additional fields specific to your business needs. This guide will help you get started quickly.

## Installation

### 1. Run Database Migration

```bash
# Apply the custom fields migration
psql -d your_database -f sql/custom_fields_migration.sql
```

This creates:
- `custom_field_definitions` table
- `custom_field_values` table
- Helper functions for field management
- Row Level Security policies

### 2. Verify Installation

Check that the tables were created:

```sql
SELECT * FROM custom_field_definitions LIMIT 1;
SELECT * FROM custom_field_values LIMIT 1;
```

## Quick Start

### Step 1: Access Custom Fields Management

1. Log in to your ERP system
2. Navigate to **Settings** → **Custom Fields**
3. You'll see tabs for different entity types (Products, Customers, Suppliers, etc.)

### Step 2: Create Your First Custom Field

1. Click **"Add Custom Field"** button
2. Fill in the form:
   - **Field Name**: `warranty_period` (lowercase, no spaces)
   - **Field Label**: `Warranty Period` (user-friendly name)
   - **Field Type**: Select `Number`
   - **Required**: Toggle if mandatory
   - **Help Text**: `Product warranty period in months`
3. For number fields, optionally set:
   - Minimum Value: `0`
   - Maximum Value: `120`
   - Unit: `months`
4. Click **"Create"**

### Step 3: Create a Dropdown Field

1. Click **"Add Custom Field"** again
2. Fill in:
   - **Field Name**: `country_of_origin`
   - **Field Label**: `Country of Origin`
   - **Field Type**: Select `Dropdown`
   - **Required**: Toggle on
3. Add dropdown options:
   - India
   - China
   - USA
   - Germany
   - Japan
4. Click **"Create"**

### Step 4: Use Custom Fields in Forms

Custom fields automatically appear in entity forms once created. For example, when creating or editing a product, you'll see your custom fields at the bottom of the form.

## Field Types Reference

| Type | Use Case | Example |
|------|----------|---------|
| **Text** | Short text input | Product Code, Reference Number |
| **Text Area** | Long text input | Special Instructions, Notes |
| **Number** | Numeric values | Warranty Period, Weight, Quantity |
| **Date** | Date selection | Expiry Date, Launch Date |
| **Dropdown** | Predefined options | Country, Category, Status |
| **Checkbox** | Yes/No values | Is Certified, Is Fragile |
| **Email** | Email addresses | Alternative Contact Email |
| **Phone** | Phone numbers | Secondary Phone |
| **URL** | Web addresses | Product Website, Documentation Link |

## Common Use Cases

### For Products

```
- Warranty Period (Number)
- Country of Origin (Dropdown)
- Certification (Text)
- Manufacturer Website (URL)
- Is Hazardous (Checkbox)
- Expiry Alert Days (Number)
```

### For Customers

```
- Industry (Dropdown)
- Company Size (Dropdown)
- Website (URL)
- Preferred Contact Method (Dropdown)
- Tax Exemption Number (Text)
- Credit Rating (Dropdown)
```

### For Suppliers

```
- Supplier Category (Dropdown)
- Quality Rating (Number)
- Certification Number (Text)
- Audit Date (Date)
- Is Preferred Vendor (Checkbox)
- Payment Terms (Dropdown)
```

### For Sales Orders

```
- Delivery Instructions (Text Area)
- Gift Wrap Required (Checkbox)
- Preferred Delivery Time (Dropdown)
- Customer PO Number (Text)
- Special Discount Reason (Text Area)
```

## Programmatic Usage

### Create a Custom Field

```typescript
import { customFieldsService } from '@/lib/services/custom-fields'

const field = await customFieldsService.createFieldDefinition({
  company_id: companyId,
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
  help_text: 'Product warranty period in months'
})
```

### Get Custom Fields

```typescript
// Get all custom fields for products
const fields = await customFieldsService.getFieldDefinitions(
  companyId,
  'product'
)

// Get custom fields with values for a specific product
const fieldsWithValues = await customFieldsService.getFieldsWithValues(
  companyId,
  'product',
  productId
)
```

### Save Custom Field Values

```typescript
await customFieldsService.saveFieldValues({
  company_id: companyId,
  entity_type: 'product',
  entity_id: productId,
  field_values: {
    'field-id-1': '24',
    'field-id-2': 'India',
    'field-id-3': 'ISO 9001'
  }
})
```

### Use in React Components

```typescript
import CustomFieldRenderer from '@/components/common/CustomFieldRenderer'

function MyForm() {
  const [customFields, setCustomFields] = useState([])
  const [customFieldValues, setCustomFieldValues] = useState({})

  // Load fields
  useEffect(() => {
    const loadFields = async () => {
      const fields = await customFieldsService.getFieldsWithValues(
        companyId,
        'product',
        productId
      )
      setCustomFields(fields)
    }
    loadFields()
  }, [])

  return (
    <CustomFieldRenderer
      fields={customFields}
      values={customFieldValues}
      onChange={(fieldId, value) => {
        setCustomFieldValues(prev => ({ ...prev, [fieldId]: value }))
      }}
    />
  )
}
```

## Tips & Best Practices

### 1. Field Naming
✅ **Good**: `warranty_period`, `country_of_origin`, `tax_id`
❌ **Bad**: `Warranty Period`, `country-of-origin`, `tax#id`

### 2. Field Labels
✅ **Good**: "Warranty Period", "Country of Origin", "Tax ID"
❌ **Bad**: "warranty_period", "COUNTRY", "taxid"

### 3. Help Text
✅ **Good**: "Product warranty period in months (0-120)"
❌ **Bad**: "warranty"

### 4. Dropdown Options
- Keep lists under 20 items
- Use consistent formatting
- Consider alphabetical order
- Avoid duplicates

### 5. Required Fields
- Only mark truly essential fields as required
- Provide clear help text for required fields
- Consider default values for required fields

### 6. Field Organization
- Use logical display order
- Group related fields together
- Place required fields first

## Troubleshooting

### Custom fields not showing in forms
**Check:**
- Field is marked as "Active"
- You're viewing the correct entity type
- Page has been refreshed after creating field

### Cannot save field values
**Check:**
- Entity record exists
- Field definitions are active
- Required fields have values
- Values match field type (e.g., numbers for number fields)

### Validation errors
**Check:**
- Number values are within min/max range
- Text length is within limits
- Dropdown values match available options
- Date values are within allowed range

### Field name already exists
**Solution:**
- Field names must be unique per entity type
- Choose a different name or update existing field
- Check inactive fields (they still reserve the name)

## Next Steps

1. **Create fields for your entities** - Start with products or customers
2. **Test in forms** - Create/edit records to see custom fields
3. **Train users** - Show team how to use custom fields
4. **Monitor usage** - Review which fields are being used
5. **Refine** - Adjust field configurations based on feedback

## Support

For detailed documentation, see:
- `lib/services/CUSTOM_FIELDS_README.md` - Complete documentation
- `lib/services/custom-fields.ts` - Service implementation
- `app/settings/custom-fields/page.tsx` - UI implementation
- `components/common/CustomFieldRenderer.tsx` - Form component

## Example: Complete Product Custom Fields Setup

```typescript
// 1. Create warranty field
await customFieldsService.createFieldDefinition({
  company_id: companyId,
  entity_type: 'product',
  field_name: 'warranty_period',
  field_label: 'Warranty Period',
  field_type: 'number',
  field_config: { min: 0, max: 120, unit: 'months' },
  is_required: false,
  help_text: 'Product warranty period in months'
})

// 2. Create country dropdown
await customFieldsService.createFieldDefinition({
  company_id: companyId,
  entity_type: 'product',
  field_name: 'country_of_origin',
  field_label: 'Country of Origin',
  field_type: 'dropdown',
  field_config: {
    options: ['India', 'China', 'USA', 'Germany', 'Japan']
  },
  is_required: true
})

// 3. Create certification field
await customFieldsService.createFieldDefinition({
  company_id: companyId,
  entity_type: 'product',
  field_name: 'certification',
  field_label: 'Certification',
  field_type: 'text',
  field_config: { maxLength: 100 },
  is_required: false,
  help_text: 'Product certification number or standard'
})

// 4. Create hazardous checkbox
await customFieldsService.createFieldDefinition({
  company_id: companyId,
  entity_type: 'product',
  field_name: 'is_hazardous',
  field_label: 'Hazardous Material',
  field_type: 'checkbox',
  is_required: false,
  help_text: 'Check if product contains hazardous materials'
})
```

Now your products will have these custom fields available in all product forms!

