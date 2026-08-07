# Company Management Module - Quick Start Guide

## 🚀 Getting Started

This guide will help you quickly set up and use the Company Management Module.

## Prerequisites

- Supabase project configured
- Database migrations from Task 1-6 applied
- User authentication working

## Step 1: Run Database Migration

Apply the company management migration to add required columns and storage:

```bash
# Using psql
psql -d your_database -f sql/company_management_migration.sql

# Or using Supabase CLI
supabase db push
```

This will:
- Add missing columns to companies table (city, state, postal_code, country, subscription_expires_at)
- Create company-assets storage bucket
- Set up RLS policies
- Create indexes for performance
- Add triggers for updated_at

## Step 2: Verify Storage Bucket

Check that the `company-assets` bucket was created:

1. Go to Supabase Dashboard → Storage
2. Verify `company-assets` bucket exists
3. Ensure it's set to public (for logo display)

## Step 3: Update User Profile

Ensure your user has a company_id:

```sql
-- Check if user has company_id
SELECT id, company_id FROM profiles WHERE id = 'your-user-id';

-- If not, create a company and assign it
INSERT INTO companies (name, country) 
VALUES ('My Company', 'India') 
RETURNING id;

-- Update user profile with company_id
UPDATE profiles 
SET company_id = 'company-id-from-above' 
WHERE id = 'your-user-id';
```

## Step 4: Access Company Settings

Navigate to the company settings page:

```
http://localhost:3000/settings/company
```

You should see:
- Company logo upload section
- Basic information form
- Contact information form
- Address form
- System settings form

## Step 5: Update Company Information

1. **Upload Logo** (optional):
   - Click "Upload Logo" button
   - Select an image (JPEG, PNG, or WebP, max 5MB)
   - Logo will be uploaded and displayed

2. **Fill Basic Information**:
   - Company Name (required)
   - Registration Number
   - GST Number (format: 29ABCDE1234F1Z5)
   - PAN Number (format: ABCDE1234F)

3. **Add Contact Details**:
   - Email
   - Phone (10 digits)
   - Website

4. **Enter Address**:
   - Street Address
   - City
   - State
   - Postal Code
   - Country

5. **Configure System Settings**:
   - Fiscal Year Start (e.g., 04-01 for April 1st)
   - Fiscal Year End (e.g., 03-31 for March 31st)
   - Currency (INR, USD, EUR, GBP)
   - Timezone (Asia/Kolkata, etc.)

6. **Save Changes**:
   - Click "Save Changes" button
   - Wait for success notification

## Step 6: Use CompanySelector Component

Add the company selector to your navigation or header:

```typescript
// In your layout or header component
import CompanySelector from '@/components/company/CompanySelector'

function Header() {
  const handleCompanyChange = (companyId: string) => {
    console.log('Selected company:', companyId)
    // Reload data for new company
  }

  return (
    <AppBar>
      <Toolbar>
        <Typography variant="h6">My ERP</Typography>
        <Box sx={{ ml: 'auto' }}>
          <CompanySelector 
            onCompanyChange={handleCompanyChange}
            variant="outlined"
            size="small"
          />
        </Box>
      </Toolbar>
    </AppBar>
  )
}
```

## Step 7: Use CompanyService in Your Code

Import and use the company service:

```typescript
import { companyService } from '@/lib/services/company'

// Get company details
async function loadCompany(companyId: string) {
  try {
    const company = await companyService.getCompanyById(companyId)
    console.log('Company:', company)
    console.log('Settings:', company.settings)
  } catch (error) {
    console.error('Error loading company:', error)
  }
}

// Update company settings
async function updateSettings(companyId: string) {
  try {
    await companyService.updateCompanySettings(companyId, {
      fiscal_year_start: '04-01',
      fiscal_year_end: '03-31',
      currency: 'INR',
      timezone: 'Asia/Kolkata'
    })
    console.log('Settings updated successfully')
  } catch (error) {
    console.error('Error updating settings:', error)
  }
}

// Validate company data
function validateCompany(data: any) {
  const validation = companyService.validateCompanyData(data)
  if (!validation.isValid) {
    console.error('Validation errors:', validation.errors)
    return false
  }
  return true
}
```

## Common Use Cases

### 1. Display Company Logo in Header

```typescript
import { useState, useEffect } from 'react'
import { Avatar } from '@mui/material'
import { companyService } from '@/lib/services/company'
import { useAuth } from '@/contexts/AuthContext'

function CompanyLogo() {
  const { user } = useAuth()
  const [logoUrl, setLogoUrl] = useState<string | null>(null)

  useEffect(() => {
    if (user?.company_id) {
      companyService.getCompanyById(user.company_id)
        .then(company => setLogoUrl(company.logo_url || null))
        .catch(console.error)
    }
  }, [user?.company_id])

  return (
    <Avatar src={logoUrl || undefined} alt="Company Logo" />
  )
}
```

### 2. Filter Data by Company

```typescript
// In your data fetching functions
async function getProducts(companyId: string) {
  const { data, error } = await supabase
    .from('erp_products')
    .select('*')
    .eq('company_id', companyId)
  
  return data
}

// Use with current user's company
const { user } = useAuth()
if (user?.company_id) {
  const products = await getProducts(user.company_id)
}
```

### 3. Check Subscription Status

```typescript
async function checkSubscription(companyId: string) {
  const status = await companyService.getSubscriptionStatus(companyId)
  
  if (status.status !== 'active') {
    // Show upgrade prompt
    console.log('Subscription inactive:', status)
  }
  
  if (status.expiresAt) {
    const expiryDate = new Date(status.expiresAt)
    const daysLeft = Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    
    if (daysLeft < 7) {
      // Show renewal reminder
      console.log(`Subscription expires in ${daysLeft} days`)
    }
  }
}
```

## Troubleshooting

### Issue: "Company not found"
**Solution**: Ensure the user has a company_id in their profile:
```sql
SELECT id, company_id FROM profiles WHERE id = 'user-id';
```

### Issue: "Failed to upload logo"
**Solution**: 
1. Check storage bucket exists: `company-assets`
2. Verify RLS policies are set up
3. Ensure file is under 5MB and is JPEG/PNG/WebP

### Issue: "Invalid GST number"
**Solution**: GST format must be: `29ABCDE1234F1Z5`
- 2 digits (state code)
- 5 letters (PAN first 5 chars)
- 4 digits (PAN next 4 chars)
- 1 letter (PAN last char)
- 1 alphanumeric (entity number)
- Letter 'Z'
- 1 alphanumeric (checksum)

### Issue: "Invalid PAN number"
**Solution**: PAN format must be: `ABCDE1234F`
- 5 letters
- 4 digits
- 1 letter

## Testing Checklist

- [ ] Database migration applied successfully
- [ ] Storage bucket created and accessible
- [ ] User has company_id in profile
- [ ] Can access /settings/company page
- [ ] Can upload company logo
- [ ] Can update company information
- [ ] Form validation works correctly
- [ ] Settings are saved and persisted
- [ ] CompanySelector displays correctly
- [ ] No TypeScript errors in console

## Next Steps

After setting up the Company Management Module:

1. **Task 8**: Implement Warehouse Management Module
2. **Task 9**: Enhance Product Management with company filtering
3. **Task 10**: Implement Inventory Transaction System

## Support

For issues or questions:
1. Check the detailed documentation: `lib/services/COMPANY_MODULE_README.md`
2. Review the completion summary: `TASK_7_COMPLETION_SUMMARY.md`
3. Check the database migration: `sql/company_management_migration.sql`

## Additional Resources

- [Supabase Storage Documentation](https://supabase.com/docs/guides/storage)
- [Material-UI Components](https://mui.com/material-ui/getting-started/)
- [React Hook Form](https://react-hook-form.com/)
- [GST Number Format](https://www.gst.gov.in/)
- [PAN Number Format](https://www.incometax.gov.in/)
