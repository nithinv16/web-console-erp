# Employee Management Module

## Overview

The Employee Management module provides comprehensive functionality for managing employee records, organizational hierarchy, document management, and employee directory features.

## Features

### 1. Employee CRUD Operations
- Create, read, update, and delete employee records
- Comprehensive employee information including:
  - Basic details (name, code, position, department)
  - Contact information (email, phone, address)
  - Employment details (hire date, salary, employment type)
  - Personal information (DOB, gender, blood group, marital status)
  - Government IDs (PAN, Aadhar)
  - Bank details for payroll
  - Emergency contact information

### 2. Organizational Hierarchy
- Manager-employee relationships
- Reporting chain visualization
- Direct reports listing
- Recursive subordinate queries
- Organizational chart display

### 3. Employee Directory
- Searchable employee directory
- Filter by department and status
- Grid and list view modes
- Quick contact actions (email, phone)
- Active employees only

### 4. Document Management
- Upload employee documents
- Document categorization (resume, ID proof, certificates, etc.)
- Document expiry tracking
- Document verification status
- Secure storage in Supabase Storage

### 5. Employee Search
- Full-text search across multiple fields
- Filter by status, department, employment type
- Advanced filtering options
- Real-time search results

### 6. Statistics & Analytics
- Total employee count
- Status breakdown (active, inactive, on leave, terminated)
- Employment type distribution
- Department-wise employee count

## Database Schema

### employees Table

```sql
CREATE TABLE employees (
    id UUID PRIMARY KEY,
    company_id UUID REFERENCES companies(id),
    department_id UUID REFERENCES departments(id),
    user_id UUID REFERENCES auth.users(id),
    employee_code VARCHAR(50) UNIQUE,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    email VARCHAR(255),
    phone VARCHAR(20),
    position VARCHAR(100),
    manager_id UUID REFERENCES employees(id),
    salary DECIMAL(15,2),
    hire_date DATE,
    termination_date DATE,
    status VARCHAR(20),
    -- Address fields
    address_line1 VARCHAR(255),
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(100),
    -- Emergency contact
    emergency_contact_name VARCHAR(255),
    emergency_contact_phone VARCHAR(20),
    -- Personal details
    date_of_birth DATE,
    gender VARCHAR(20),
    blood_group VARCHAR(10),
    marital_status VARCHAR(20),
    -- Government IDs
    pan_number VARCHAR(20),
    aadhar_number VARCHAR(20),
    -- Bank details
    bank_name VARCHAR(100),
    bank_account_number VARCHAR(50),
    bank_ifsc_code VARCHAR(20),
    -- Employment details
    employment_type VARCHAR(20),
    probation_period_months INTEGER,
    notice_period_days INTEGER,
    -- System fields
    permissions JSONB,
    notes TEXT,
    profile_photo_url TEXT,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);
```

### employee_documents Table

```sql
CREATE TABLE employee_documents (
    id UUID PRIMARY KEY,
    company_id UUID REFERENCES companies(id),
    employee_id UUID REFERENCES employees(id),
    document_type VARCHAR(50),
    document_name VARCHAR(255),
    file_url TEXT,
    file_size INTEGER,
    mime_type VARCHAR(100),
    upload_date DATE,
    expiry_date DATE,
    is_verified BOOLEAN,
    verified_by UUID REFERENCES employees(id),
    verified_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);
```

## API Reference

### EmployeeService

#### getEmployees(filters)
Get all employees with optional filters.

```typescript
const employees = await employeeService.getEmployees({
  company_id: 'uuid',
  department_id: 'uuid',
  status: 'active',
  search: 'john',
  manager_id: 'uuid',
  employment_type: 'full_time'
});
```

#### getEmployeeById(id)
Get a single employee by ID with related data.

```typescript
const employee = await employeeService.getEmployeeById('employee-uuid');
```

#### createEmployee(employee)
Create a new employee record.

```typescript
const newEmployee = await employeeService.createEmployee({
  company_id: 'uuid',
  employee_code: 'EMP001',
  first_name: 'John',
  last_name: 'Doe',
  email: 'john@example.com',
  status: 'active',
  // ... other fields
});
```

#### updateEmployee(id, updates)
Update an existing employee.

```typescript
await employeeService.updateEmployee('employee-uuid', {
  position: 'Senior Manager',
  salary: 100000
});
```

#### deleteEmployee(id)
Soft delete an employee (sets status to terminated).

```typescript
await employeeService.deleteEmployee('employee-uuid');
```

#### getEmployeeHierarchy(employeeId)
Get the reporting chain for an employee.

```typescript
const hierarchy = await employeeService.getEmployeeHierarchy('employee-uuid');
// Returns: [{ id, employee_code, full_name, position, level }]
```

#### getDirectReports(managerId)
Get direct reports for a manager.

```typescript
const reports = await employeeService.getDirectReports('manager-uuid');
```

#### getAllSubordinates(managerId)
Get all subordinates recursively.

```typescript
const subordinates = await employeeService.getAllSubordinates('manager-uuid');
```

#### getOrganizationalChart(companyId)
Get organizational chart data as a tree structure.

```typescript
const orgChart = await employeeService.getOrganizationalChart('company-uuid');
```

#### searchEmployees(companyId, searchTerm)
Search employees by name, code, email, or position.

```typescript
const results = await employeeService.searchEmployees('company-uuid', 'john');
```

#### getEmployeeDocuments(employeeId)
Get all documents for an employee.

```typescript
const documents = await employeeService.getEmployeeDocuments('employee-uuid');
```

#### uploadEmployeeDocument(employeeId, companyId, file, documentType, documentName, expiryDate)
Upload a document for an employee.

```typescript
await employeeService.uploadEmployeeDocument(
  'employee-uuid',
  'company-uuid',
  file,
  'resume',
  'John_Doe_Resume.pdf',
  '2025-12-31'
);
```

#### deleteEmployeeDocument(documentId, fileUrl)
Delete an employee document.

```typescript
await employeeService.deleteEmployeeDocument('doc-uuid', 'file-url');
```

#### getEmployeeStatistics(companyId)
Get employee statistics for a company.

```typescript
const stats = await employeeService.getEmployeeStatistics('company-uuid');
// Returns: { total, active, inactive, terminated, on_leave, by_employment_type }
```

#### generateEmployeeCode(companyId)
Generate the next employee code.

```typescript
const code = await employeeService.generateEmployeeCode('company-uuid');
// Returns: 'EMP001', 'EMP002', etc.
```

## Components

### EmployeeForm
Comprehensive form for creating/editing employees with tabbed interface:
- Basic Info (photo, code, name, position, department, manager)
- Contact & Address (email, phone, address, emergency contact)
- Employment (type, hire date, salary, probation, notice period)
- Personal (DOB, gender, blood group, marital status)
- Bank & Documents (PAN, Aadhar, bank details)

### EmployeesPage
Main employee management page with:
- Employee list with DataGrid
- Search and filter functionality
- Statistics cards
- CRUD operations
- View employee details
- View hierarchy
- Import/Export (coming soon)

### OrganizationalChart
Visual representation of organizational hierarchy:
- Tree structure display
- Expandable/collapsible nodes
- Employee cards with photo and details
- Direct reports count

### EmployeeDirectory
Searchable employee directory:
- Grid and list views
- Department filtering
- Quick contact actions
- Active employees only

### EmployeeDocuments
Document management for employees:
- Upload documents with categorization
- Document expiry tracking
- Verification status
- Download and delete documents

## Usage Examples

### Creating an Employee

```typescript
import { employeeService } from '@/lib/services/employee';

const employee = await employeeService.createEmployee({
  company_id: companyId,
  employee_code: 'EMP001',
  first_name: 'John',
  last_name: 'Doe',
  email: 'john.doe@company.com',
  phone: '+91-9876543210',
  position: 'Software Engineer',
  department_id: departmentId,
  manager_id: managerId,
  status: 'active',
  employment_type: 'full_time',
  hire_date: '2024-01-15',
  salary: 800000,
  probation_period_months: 3,
  notice_period_days: 30
});
```

### Viewing Organizational Hierarchy

```typescript
const hierarchy = await employeeService.getEmployeeHierarchy(employeeId);
hierarchy.forEach(emp => {
  console.log(`${'  '.repeat(emp.level)}${emp.full_name} - ${emp.position}`);
});
```

### Uploading Employee Documents

```typescript
const file = event.target.files[0];
await employeeService.uploadEmployeeDocument(
  employeeId,
  companyId,
  file,
  'id_proof',
  'Aadhar_Card.pdf',
  '2030-12-31'
);
```

## Database Functions

### get_employee_hierarchy(employee_id)
Returns the reporting chain from employee to top-level manager.

### get_direct_reports(manager_id)
Returns all direct reports for a manager.

### get_all_subordinates(manager_id)
Returns all subordinates recursively.

### get_employee_full_name(employee_id)
Returns the full name of an employee.

## Security

- Row Level Security (RLS) enabled on all tables
- Users can only access employees in their company
- Document storage uses secure Supabase Storage
- Sensitive data (salary, bank details) should have additional permission checks

## Best Practices

1. **Employee Codes**: Use auto-generated codes (EMP001, EMP002, etc.)
2. **Manager Assignment**: Prevent circular references in manager hierarchy
3. **Document Expiry**: Set expiry dates for time-sensitive documents
4. **Status Management**: Use soft delete (terminated status) instead of hard delete
5. **Search Optimization**: Use indexed fields for better search performance
6. **Photo Upload**: Compress images before upload to save storage

## Future Enhancements

1. Bulk employee import from CSV/Excel
2. Employee self-service portal
3. Performance review integration
4. Attendance tracking integration
5. Leave management integration
6. Payroll integration
7. Employee onboarding workflow
8. Exit management workflow
9. Skills and certifications tracking
10. Training history integration

## Related Modules

- **Departments**: Employee department assignment
- **Attendance**: Employee attendance tracking
- **Leave Management**: Employee leave requests
- **Payroll**: Employee salary processing
- **Performance Reviews**: Employee performance tracking
- **Training**: Employee training programs

## Migration

Run the migration script to create the employees table:

```bash
psql -h your-db-host -U your-user -d your-db -f sql/employee_management_migration.sql
```

Or apply via Supabase dashboard SQL editor.

## Testing

The module includes comprehensive functionality for:
- CRUD operations
- Hierarchy queries
- Document management
- Search and filtering
- Statistics calculation

Test all features thoroughly before production deployment.

## Support

For issues or questions:
1. Check the requirements document (Requirement 10.1)
2. Review the design document (Section 8: Human Resources Module)
3. Check the implementation tasks (Task 42)
4. Contact the development team

## Changelog

### Version 1.0.0 (Initial Release)
- Employee CRUD operations
- Organizational hierarchy
- Employee directory
- Document management
- Search and filtering
- Statistics dashboard
