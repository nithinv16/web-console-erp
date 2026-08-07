# Employee Management - Quick Start Guide

## Overview

The Employee Management module allows you to manage your workforce, track organizational hierarchy, and maintain employee documents.

## Setup

### 1. Run Database Migration

Apply the employee management migration to create the necessary tables:

```sql
-- Run this in Supabase SQL Editor or via psql
\i sql/employee_management_migration.sql
```

This creates:
- `employees` table
- `employee_documents` table (if not exists from HR schema)
- Database functions for hierarchy queries
- Row Level Security policies
- Indexes for performance

### 2. Verify Tables

Check that the tables were created successfully:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('employees', 'employee_documents');
```

### 3. Create Storage Bucket

Create a storage bucket for employee documents in Supabase:

1. Go to Supabase Dashboard → Storage
2. Create a new bucket named `documents`
3. Set it to public or private based on your needs
4. Configure RLS policies for the bucket

## Quick Start

### Adding Your First Employee

1. Navigate to `/hr/employees`
2. Click "Add Employee" button
3. Fill in the required fields:
   - Employee Code (auto-generated)
   - First Name
   - Last Name
   - Status
4. Optionally add:
   - Contact information
   - Department and manager
   - Employment details
   - Personal information
   - Bank details
5. Click "Create"

### Viewing Employees

The main employees page shows:
- Statistics cards (total, active, on leave, etc.)
- Search and filter options
- Employee list in a data grid
- Actions menu for each employee

### Managing Employee Hierarchy

1. Click the menu icon (⋮) next to an employee
2. Select "View Hierarchy"
3. See the reporting chain from employee to top management

### Uploading Documents

1. Open an employee's details
2. Go to the Documents tab
3. Click "Upload Document"
4. Select file, document type, and name
5. Optionally set expiry date
6. Click "Upload"

### Using Employee Directory

1. Navigate to the directory view
2. Search by name, email, or position
3. Filter by department
4. Click email or phone icons for quick contact

### Viewing Organizational Chart

1. Access the organizational chart view
2. See the company structure visually
3. Expand/collapse nodes to explore hierarchy
4. View employee details in each node

## Common Tasks

### Assigning a Manager

When creating or editing an employee:
1. Go to the "Basic Info" tab
2. Select a manager from the "Reports To" dropdown
3. Save the employee

### Updating Employee Status

To change an employee's status:
1. Edit the employee
2. Change the "Status" field:
   - Active: Currently working
   - Inactive: Temporarily not working
   - On Leave: Currently on leave
   - Terminated: No longer with company
3. Save changes

### Terminating an Employee

1. Click the menu icon (⋮) next to the employee
2. Select "Terminate"
3. Confirm the action
4. The employee status will be set to "terminated"
5. Termination date will be set to today

### Searching Employees

Use the search bar to find employees by:
- First name or last name
- Employee code
- Email address
- Position/designation

### Filtering Employees

Use the filter dropdowns to narrow down the list:
- **Status**: Active, Inactive, On Leave, Terminated
- **Department**: Select specific department
- **Employment Type**: Full-time, Part-time, Contract, etc.

### Generating Employee Reports

1. Use the "Export" button (coming soon)
2. Select export format (CSV, Excel, PDF)
3. Choose fields to include
4. Download the report

## Employee Fields Reference

### Required Fields
- Employee Code
- First Name
- Last Name
- Status

### Optional Fields

**Contact Information:**
- Email
- Phone
- Address (line 1, line 2, city, state, postal code, country)

**Employment Details:**
- Position/Designation
- Department
- Manager (Reports To)
- Employment Type
- Hire Date
- Salary
- Probation Period (months)
- Notice Period (days)

**Personal Information:**
- Date of Birth
- Gender
- Blood Group
- Marital Status

**Emergency Contact:**
- Contact Name
- Contact Phone
- Relationship

**Government IDs:**
- PAN Number
- Aadhar Number
- Passport Number
- Driving License

**Bank Details:**
- Bank Name
- Account Number
- IFSC Code
- Branch

## Document Types

Supported document types:
- **Resume/CV**: Employee resume
- **ID Proof**: Government ID documents
- **Address Proof**: Address verification documents
- **Education Certificate**: Degrees and certificates
- **Experience Letter**: Previous employment letters
- **Offer Letter**: Job offer letter
- **Employment Contract**: Signed contract
- **NDA**: Non-disclosure agreement
- **Other**: Any other documents

## Status Indicators

### Employee Status
- 🟢 **Active**: Currently working
- ⚪ **Inactive**: Temporarily not working
- 🟡 **On Leave**: Currently on leave
- 🔴 **Terminated**: No longer with company

### Document Status
- ✅ **Verified**: Document has been verified
- ⚠️ **Expiring Soon**: Document expires within 30 days
- 🔴 **Expired**: Document has expired

## Best Practices

### 1. Employee Codes
- Use the auto-generated codes (EMP001, EMP002, etc.)
- Don't modify codes after creation
- Codes are unique per company

### 2. Organizational Hierarchy
- Assign managers to create reporting structure
- Avoid circular references (A reports to B, B reports to A)
- Keep hierarchy depth reasonable (max 5-6 levels)

### 3. Document Management
- Upload all important documents
- Set expiry dates for time-sensitive documents
- Verify documents after review
- Keep document names descriptive

### 4. Data Privacy
- Limit access to sensitive information (salary, bank details)
- Use role-based permissions
- Regularly audit access logs
- Comply with data protection regulations

### 5. Regular Updates
- Keep employee information current
- Update status changes promptly
- Review and update documents before expiry
- Maintain accurate contact information

## Troubleshooting

### Can't Create Employee
- Check if employee code is unique
- Verify all required fields are filled
- Ensure you have proper permissions
- Check if company_id is set correctly

### Can't Upload Document
- Verify file size is within limits
- Check file format is supported
- Ensure storage bucket exists
- Verify storage permissions

### Hierarchy Not Showing
- Check if manager relationships are set
- Verify employees have active status
- Ensure no circular references exist
- Check database functions are created

### Search Not Working
- Verify search term is at least 2 characters
- Check if indexes are created
- Try different search terms
- Clear filters and try again

## API Integration

### Get Employees

```typescript
import { employeeService } from '@/lib/services/employee';

const employees = await employeeService.getEmployees({
  company_id: 'your-company-id',
  status: 'active'
});
```

### Create Employee

```typescript
const newEmployee = await employeeService.createEmployee({
  company_id: 'your-company-id',
  employee_code: 'EMP001',
  first_name: 'John',
  last_name: 'Doe',
  email: 'john@example.com',
  status: 'active'
});
```

### Get Hierarchy

```typescript
const hierarchy = await employeeService.getEmployeeHierarchy('employee-id');
```

## Next Steps

After setting up employee management:

1. **Set up Departments**: Create departments for better organization
2. **Configure Permissions**: Set up role-based access control
3. **Integrate Attendance**: Link with attendance tracking module
4. **Set up Leave Management**: Configure leave types and policies
5. **Configure Payroll**: Link employees with payroll system
6. **Enable Self-Service**: Allow employees to update their information

## Related Modules

- **Departments**: Organize employees by department
- **Attendance**: Track employee attendance
- **Leave Management**: Manage employee leave requests
- **Payroll**: Process employee salaries
- **Performance Reviews**: Track employee performance
- **Training**: Manage employee training programs

## Support

For help with employee management:
- Check the detailed README: `lib/services/EMPLOYEE_MODULE_README.md`
- Review requirements: Requirement 10.1
- Check design document: Section 8 (Human Resources Module)
- Contact support team

## Keyboard Shortcuts

- `Ctrl/Cmd + K`: Focus search bar
- `Ctrl/Cmd + N`: Add new employee
- `Esc`: Close dialogs
- `Enter`: Submit forms

## Tips

1. **Bulk Import**: Use the import feature to add multiple employees at once
2. **Export Data**: Regularly export employee data for backup
3. **Photo Upload**: Add employee photos for better identification
4. **Regular Reviews**: Review employee data quarterly for accuracy
5. **Document Reminders**: Set up alerts for expiring documents

## Changelog

### Version 1.0.0
- Initial release
- Employee CRUD operations
- Organizational hierarchy
- Document management
- Employee directory
- Search and filtering
- Statistics dashboard

---

**Last Updated**: November 2024
**Module Version**: 1.0.0
**Task**: 42 - Employee Management
