# Company Management Module

## Overview

The Company Management Module provides comprehensive functionality for managing company information, settings, and multi-company support in the ERP system. This module is part of Task 7 implementation.

## Components

### 1. CompanyService (`lib/services/company.ts`)

A service class that handles all company-related operations including CRUD operations, settings management, and logo uploads.

#### Key Features:
- Get company by ID with settings
- Get all companies for a user
- Create and update companies
- Manage company settings (fiscal year, currency, timezone, etc.)
- Upload and delete company logos
- Validate company data (GST, PAN, email, phone)
- Get subscription status

#### Usage Example:

```typescript
import { companyService } from '@/lib/services/company'

// Get company by ID
const company = await companyService.getCompanyById('company-id')

// Update company
await companyService.updateCompany('company-id', {
  name: 'Updated Company Name',
  gst_number: '29ABCDE1234F1Z5'
})

// Update company settings
await companyService.updateCompanySettings('company-id', {
  fiscal_year_start: '04-01',
  fiscal_year_end: '03-31',
  currency: 'INR',
  timezone: 'Asia/Kolkata'
})

// Upload company logo
const file = new File([...], 'logo.png', { type: 'image/png' })
const result = await companyService.uploadCompanyLogo('company-id', file)
console.log('Logo URL:', result.url)

// Validate company data
const validation = companyService.validateCompanyData({
  name: 'Test Company',
  gst_number: '29ABCDE1234F1Z5',
  pan_number: 'ABCDE1234F'
})
if (!validation.isValid) {
  console.error('Validation errors:', validation.errors)
}
```

### 2. CompanySelector Component (`components/company/CompanySelector.tsx`)

A React component that allows users to view and switch between companies (for multi-company support).

#### Props:
- `onCompanyChange?: (companyId: string) => void` - Callback when company is changed
- `variant?: 'standard' | 'outlined' | 'filled'` - Material-UI select variant
- `size?: 'small' | 'medium'` - Component size

#### Features:
- Automatically loads companies for the current user
- Shows company logo and name
- Displays as a dropdown if multiple companies exist
- Shows static display if only one company
- Loading state while fetching companies

#### Usage Example:

```typescript
import CompanySelector from '@/components/company/CompanySelector'

function MyComponent() {
  const handleCompanyChange = (companyId: string) => {
    console.log('Selected company:', companyId)
    // Reload data for new company
  }

  return (
    <CompanySelector 
      onCompanyChange={handleCompanyChange}
      variant="outlined"
      size="small"
    />
  )
}
```

### 3. Company Settings Page (`app/settings/company/page.tsx`)

A comprehensive settings page for managing company information.

#### Features:
- Company logo upload/delete with preview
- Basic information (name, registration, GST, PAN)
- Contact information (email, phone, website)
- Address details (street, city, state, postal code, country)
- System settings (fiscal year, currency, timezone)
- Form validation with error messages
- Auto-save with loading states
- Reset functionality

#### Sections:
1. **Company Logo** - Upload, preview, and delete company logo
2. **Basic Information** - Company name, registration number, GST, PAN
3. **Contact Information** - Email, phone, website
4. **Address** - Full address details
5. **System Settings** - Fiscal year, currency, timezone

## Database Schema

### Companies Table

The module expects the following columns in the `companies` table:

```sql
CREATE TABLE companies (
  id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  registration_number VARCHAR(100),
  gst_number VARCHAR(15),
  pan_number VARCHAR(10),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  postal_code VARCHAR(20),
  country VARCHAR(100) DEFAULT 'India',
  phone VARCHAR(20),
  email VARCHAR(255),
  website VARCHAR(255),
  logo_url TEXT,
  subscription_plan VARCHAR(50),
  subscription_status VARCHAR(50),
  subscription_expires_at TIMESTAMP WITH TIME ZONE,
  settings JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Migration

Run the migration script to add missing columns:

```bash
psql -d your_database -f sql/company_management_migration.sql
```

## Storage

The module uses Supabase Storage for company logos:

- **Bucket**: `company-assets`
- **Path**: `company-logos/{companyId}-{timestamp}.{ext}`
- **Allowed formats**: JPEG, PNG, WebP
- **Max size**: 5MB
- **Public access**: Yes (for displaying logos)

## Settings Structure

Company settings are stored as JSONB with the following structure:

```typescript
interface CompanySettings {
  fiscal_year_start?: string      // Format: MM-DD (e.g., "04-01")
  fiscal_year_end?: string        // Format: MM-DD (e.g., "03-31")
  currency?: string               // ISO currency code (e.g., "INR")
  date_format?: string            // Date format preference
  number_format?: string          // Number format preference
  timezone?: string               // IANA timezone (e.g., "Asia/Kolkata")
  tax_settings?: {
    gst_enabled?: boolean
    default_tax_rate?: number
  }
  [key: string]: any              // Extensible for custom settings
}
```

## Validation Rules

The module includes validation for:

1. **Company Name**: Minimum 2 characters
2. **GST Number**: Format `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$`
3. **PAN Number**: Format `^[A-Z]{5}[0-9]{4}[A-Z]{1}$`
4. **Email**: Standard email format
5. **Phone**: 10-digit number
6. **Logo**: JPEG/PNG/WebP, max 5MB

## Error Handling

All service methods throw `ApiError` with appropriate error codes:

- `NOT_FOUND`: Company not found
- `VALIDATION_ERROR`: Invalid data format
- `DATABASE_ERROR`: Database operation failed
- `INTERNAL_ERROR`: Unexpected error

Example error handling:

```typescript
try {
  await companyService.updateCompany(companyId, updates)
} catch (error) {
  if (error instanceof ApiError) {
    console.error(`Error ${error.code}:`, error.message)
    // Show user-friendly error message
  }
}
```

## Integration with Auth

The module integrates with the authentication system:

- User's `company_id` is stored in the `profiles` table
- CompanySelector automatically loads companies for the authenticated user
- Settings page uses `user.company_id` from AuthContext

## Future Enhancements

Planned features for future iterations:

1. **Multi-company support**: Allow users to belong to multiple companies
2. **Company switching**: Switch context between companies
3. **Company hierarchy**: Parent-child company relationships
4. **Company templates**: Pre-configured settings for different industries
5. **Company onboarding**: Guided setup wizard for new companies
6. **Company analytics**: Usage statistics and insights
7. **Company branding**: Custom themes and colors per company

## Requirements Satisfied

This module satisfies the following requirements from the spec:

- **Requirement 2.1**: Multi-company management with company details
- **Requirement 2.5**: Company-level settings management
- **Requirement 15.1**: System configuration (fiscal year, currency, timezone)

## Testing

To test the module:

1. Navigate to `/settings/company` in the application
2. Update company information and verify changes are saved
3. Upload a company logo and verify it displays correctly
4. Test validation by entering invalid GST/PAN numbers
5. Test the CompanySelector component in the navigation bar

## Dependencies

- `@supabase/supabase-js`: Database and storage operations
- `@mui/material`: UI components
- `react-hook-form`: Form management
- `react-hot-toast`: Toast notifications

## Notes

- The module assumes a single company per user for now
- Multi-company support can be added by extending the `user_roles` table
- Logo uploads are public by default for easy display
- Settings are stored as JSONB for flexibility
- All operations are audited through the base service layer
