# Tax Configuration UI

## Overview

The Tax Configuration UI provides a comprehensive interface for managing HSN tax rates and viewing state-wise tax rules. This interface is designed for Indian GST compliance and supports the complex tax calculation requirements of the ERP system.

## Features

### 1. HSN Tax Rates Management

- **View All HSN Rates**: Browse all configured HSN codes with their tax rates
- **Search Functionality**: Search by HSN code or description
- **Add New Rates**: Create new HSN tax rate configurations
- **Update Rates**: Modify existing rates with effective dates (creates new version)
- **Rate History**: View complete history of rate changes for any HSN code
- **Validation**: Automatic validation that CGST + SGST = IGST

### 2. State Tax Rules Viewer

- **View All States**: See tax rules for all 36 Indian states/UTs
- **State-Specific Rules**: View CGST, SGST, IGST applicability per state
- **Cess Information**: See which states have special cess (e.g., Kerala Flood Cess)
- **Search States**: Filter states by name or code

### 3. Upcoming Changes

- **Future Rate Changes**: View tax rates scheduled to become effective in the future
- **Planning Tool**: Helps businesses prepare for upcoming tax rate changes

## Usage

### Accessing the Page

Navigate to: `/settings/tax`

### Adding a New HSN Tax Rate

1. Click the "Add HSN Rate" button
2. Fill in the form:
   - **HSN Code**: The HSN/SAC code (required)
   - **Description**: Product/service description
   - **CGST Rate**: Central GST rate (%)
   - **SGST Rate**: State GST rate (%)
   - **IGST Rate**: Integrated GST rate (%)
   - **Cess Rate**: Additional cess if applicable (%)
   - **Effective From**: Date when this rate becomes effective
3. Click "Save"

**Note**: The system validates that CGST + SGST = IGST

### Updating an Existing Rate

1. Click the edit icon next to the HSN code you want to update
2. Modify the rates as needed
3. Set the "Effective From" date (usually future date)
4. Click "Save"

**Important**: Updating a rate creates a new version with the new effective date. The old rate remains in history.

### Viewing Rate History

1. Click the history icon next to any HSN code
2. A dialog will show all historical rates with their effective dates
3. You can see when rates changed and what the previous rates were

### Searching

- Use the search box to filter HSN codes by code or description
- In the State Tax Rules tab, search by state name or code

## API Integration

The UI integrates with the following API endpoints:

- `GET /api/tax/rates` - Fetch all HSN tax rates
- `POST /api/tax/rates` - Create new HSN tax rate
- `PUT /api/tax/rates/[hsnCode]` - Update HSN tax rate
- `GET /api/tax/rates/[hsnCode]/history` - Get rate history
- `GET /api/tax/state-rules` - Fetch state tax rules
- `GET /api/tax/rates/upcoming-changes` - Get upcoming rate changes

## Data Model

### HSN Tax Rate

```typescript
interface HSNTaxRate {
  id: string;
  hsn_code: string;
  description: string;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  cess_rate: number;
  effective_from: string;
  effective_to?: string;
  is_active: boolean;
}
```

### State Tax Rule

```typescript
interface StateTaxRule {
  id: string;
  state_code: string;
  state_name: string;
  cgst_applicable: boolean;
  sgst_applicable: boolean;
  igst_applicable: boolean;
  cess_applicable: boolean;
  cess_rate: number;
  special_rules: Record<string, any>;
  is_active: boolean;
}
```

## Requirements Validation

This UI addresses the following requirements from the Production Readiness spec:

- **Requirement 3.1**: Maintain master table of all 36 Indian states/UTs with state codes
- **Requirement 3.2**: Auto-determine intrastate vs interstate tax calculation
- **Requirement 3.3**: Apply correct GST rates based on HSN code
- **Requirement 3.4**: Handle state-specific cess rules
- **Requirement 3.8**: Bulk update capability with effective dates and rate history
- **Requirement 3.10**: Validate PIN codes against state boundaries

## Future Enhancements

- **Bulk Import**: Import HSN rates from Excel/CSV
- **Bulk Export**: Export current rates to Excel/CSV
- **Rate Templates**: Pre-configured rate templates for common GST rates (5%, 12%, 18%, 28%)
- **Notifications**: Alert users X days before rate changes become effective
- **Audit Trail**: Show who made changes and when
- **Rate Comparison**: Compare rates across different effective dates
- **GST Council Updates**: Automatically fetch and suggest rate changes from GST Council notifications

## Troubleshooting

### Rates Not Loading

- Check browser console for API errors
- Verify database connection
- Ensure `hsn_tax_rates` table exists and has data

### Validation Errors

- **"CGST + SGST must equal IGST"**: Ensure the sum of CGST and SGST rates equals the IGST rate
- **"HSN code is required"**: HSN code field cannot be empty
- **"Invalid effective from date"**: Date must be in valid format (YYYY-MM-DD)

### History Not Showing

- Ensure the HSN code has historical records
- Check that the history API endpoint is accessible
- Verify database has `effective_to` dates set for old rates

## Related Documentation

- [Tax Calculation Engine](../../../lib/services/TAX_CALCULATION_README.md)
- [Tax Rate Manager](../../../lib/services/TAX_RATE_MANAGEMENT_README.md)
- [State Tax Liability Reports](../../../TASK_3.5_STATE_TAX_LIABILITY_REPORTS_COMPLETION.md)
- [Production Readiness Spec](../../../.kiro/specs/production-readiness/requirements.md)
