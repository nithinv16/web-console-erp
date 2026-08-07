# Payroll Management Module

## Overview

The Payroll Management module provides comprehensive payroll processing capabilities including salary calculations, statutory deductions (PF, ESI, TDS), payslip generation, and payroll reports.

## Features

### 1. Salary Component Configuration
- Define earnings (basic salary, allowances, bonuses)
- Configure deductions (PF, ESI, PT, TDS, loans)
- Set up employer contributions
- Support for fixed amounts, percentages, and formulas
- Taxable/non-taxable component classification

### 2. Employee Salary Structure
- Individual employee salary configurations
- Component-wise salary breakdown
- Effective date management
- Historical salary tracking

### 3. Payroll Period Management
- Create monthly, bi-weekly, weekly, or quarterly periods
- Track period status (draft, processing, processed, paid)
- Period-wise summary statistics
- Payment date tracking

### 4. Payroll Calculation Engine
- Automatic salary calculations based on attendance
- Statutory deduction calculations (PF, ESI, PT, TDS)
- Overtime calculations
- Loan/advance deductions
- Bonus and adjustment processing
- Pro-rata calculations for partial months

### 5. Payslip Generation
- Professional payslip format
- Detailed earnings and deductions breakdown
- Attendance summary
- Company and employee details
- PDF export capability

### 6. Statutory Compliance
- **PF (Provident Fund)**: 12% employee + 12% employer contribution
- **ESI (Employee State Insurance)**: 0.75% employee + 3.25% employer (for salary ≤ ₹21,000)
- **Professional Tax**: State-wise PT calculation
- **TDS (Tax Deducted at Source)**: Income tax deduction

### 7. Loan Management
- Employee loans and advances
- Installment-based repayment
- Automatic deduction from salary
- Interest calculation support
- Loan status tracking

### 8. Payroll Adjustments
- One-time bonuses
- Penalties
- Arrears
- Reimbursements
- Recurring adjustments

### 9. Payroll Reports
- Period-wise payroll summary
- Employee-wise payroll details
- Statutory reports (PF, ESI, PT, TDS)
- Department-wise analysis
- Export to Excel/PDF

## Database Schema

### Tables

1. **payroll_components**: Salary component definitions
2. **employee_salary_structure**: Employee-specific salary configurations
3. **payroll_periods**: Payroll processing periods
4. **payroll_records**: Individual employee payroll calculations
5. **payroll_record_components**: Detailed component breakdown
6. **payroll_adjustments**: Manual adjustments
7. **payroll_loans**: Employee loans and advances
8. **payroll_loan_installments**: Loan repayment schedule

## Usage

### 1. Configure Salary Components

```typescript
import { payrollService } from '@/lib/services/payroll';

// Create a salary component
await payrollService.createPayrollComponent({
  company_id: 'company-uuid',
  component_code: 'BASIC',
  component_name: 'Basic Salary',
  component_type: 'earning',
  category: 'basic',
  calculation_type: 'fixed',
  is_taxable: true,
  is_statutory: false,
  display_order: 1
});
```

### 2. Set Employee Salary Structure

```typescript
// Define employee salary
await payrollService.setEmployeeSalaryStructure(
  'employee-uuid',
  'company-uuid',
  [
    { component_id: 'basic-component-uuid', amount: 30000 },
    { component_id: 'hra-component-uuid', amount: 15000 },
    { component_id: 'da-component-uuid', amount: 5000 }
  ],
  '2024-01-01'
);
```

### 3. Create Payroll Period

```typescript
// Create a monthly payroll period
await payrollService.createPayrollPeriod({
  company_id: 'company-uuid',
  period_name: 'January 2024',
  period_type: 'monthly',
  start_date: '2024-01-01',
  end_date: '2024-01-31',
  payment_date: '2024-02-05',
  status: 'draft'
});
```

### 4. Process Payroll

```typescript
// Process payroll for entire period
await payrollService.processPayrollPeriod(
  'period-uuid',
  'company-uuid'
);
```

### 5. Calculate Individual Payroll

```typescript
// Calculate payroll for a single employee
await payrollService.calculatePayroll(
  'employee-uuid',
  'period-uuid',
  'company-uuid',
  {
    working_days: 26,
    present_days: 24,
    absent_days: 2,
    paid_leaves: 1,
    unpaid_leaves: 1,
    overtime_hours: 8
  }
);
```

### 6. Generate Payslip

```typescript
// Get payslip data
const payslipData = await payrollService.getPayslipData('record-uuid');

// Use with Payslip component
<Payslip 
  data={payslipData}
  companyName="Your Company"
  companyAddress="Company Address"
/>
```

### 7. Manage Loans

```typescript
// Create employee loan
await payrollService.createEmployeeLoan({
  company_id: 'company-uuid',
  employee_id: 'employee-uuid',
  loan_type: 'loan',
  loan_amount: 50000,
  installment_amount: 5000,
  number_of_installments: 10,
  start_date: '2024-01-01',
  interest_rate: 0,
  reason: 'Personal loan'
});
```

### 8. Add Adjustments

```typescript
// Add bonus
await payrollService.createPayrollAdjustment({
  company_id: 'company-uuid',
  employee_id: 'employee-uuid',
  payroll_period_id: 'period-uuid',
  adjustment_type: 'bonus',
  amount: 10000,
  description: 'Performance bonus',
  is_recurring: false
});
```

## Statutory Calculations

### PF Calculation
- Employee contribution: 12% of basic salary
- Employer contribution: 12% of basic salary
- Applicable when basic salary is defined

### ESI Calculation
- Employee contribution: 0.75% of gross salary
- Employer contribution: 3.25% of gross salary
- Applicable only when gross salary ≤ ₹21,000

### Professional Tax
- State-specific calculation
- Maharashtra example:
  - ≤ ₹7,500: ₹0
  - ₹7,501 - ₹10,000: ₹175
  - > ₹10,000: ₹200

### TDS Calculation
- Simplified calculation: 10% for gross salary > ₹50,000
- Should be based on annual income and tax slabs in production

## API Endpoints

The module provides the following service methods:

- `getPayrollComponents(companyId)`: Get all salary components
- `createPayrollComponent(component)`: Create new component
- `updatePayrollComponent(id, updates)`: Update component
- `getEmployeeSalaryStructure(employeeId, date)`: Get salary structure
- `setEmployeeSalaryStructure(...)`: Set salary structure
- `getPayrollPeriods(companyId)`: Get all periods
- `createPayrollPeriod(period)`: Create new period
- `getPayrollRecords(periodId)`: Get period records
- `getPayrollRecord(recordId)`: Get single record
- `calculatePayroll(...)`: Calculate employee payroll
- `processPayrollPeriod(periodId, companyId)`: Process entire period
- `approvePayrollRecord(recordId, approvedBy)`: Approve record
- `markPayrollAsPaid(...)`: Mark as paid
- `getPayslipData(recordId)`: Get payslip data
- `createPayrollAdjustment(adjustment)`: Add adjustment
- `getEmployeeAdjustments(employeeId, periodId)`: Get adjustments
- `createEmployeeLoan(loan)`: Create loan
- `getEmployeeLoans(employeeId)`: Get loans
- `getPayrollStatistics(companyId, periodId)`: Get statistics
- `generatePayrollReport(periodId, reportType)`: Generate report

## Components

### PayrollPage
Main payroll management interface with:
- Period selection
- Payroll processing
- Record approval
- Payment tracking
- Summary statistics

### SalaryComponentConfig
Configure salary components:
- Add/edit components
- Set calculation types
- Configure taxability
- Manage display order

### Payslip
Professional payslip display:
- Company and employee details
- Attendance summary
- Earnings breakdown
- Deductions breakdown
- Net salary calculation

## Integration with Other Modules

### Attendance Module
- Fetches working days, present days, leaves
- Calculates pro-rata salary
- Overtime hours

### Employee Module
- Employee master data
- Department information
- Bank account details
- PAN number

### Finance Module
- Journal entries for salary payments
- Expense booking
- Statutory liability tracking

## Best Practices

1. **Period Management**
   - Create periods in advance
   - Lock previous periods after processing
   - Maintain consistent payment dates

2. **Salary Structure**
   - Review and update annually
   - Document all changes
   - Maintain effective date history

3. **Statutory Compliance**
   - Verify PF/ESI calculations
   - File returns on time
   - Keep updated with law changes

4. **Data Security**
   - Restrict payroll access
   - Audit all changes
   - Encrypt sensitive data

5. **Approval Workflow**
   - Multi-level approval for high amounts
   - Segregation of duties
   - Audit trail maintenance

## Troubleshooting

### Common Issues

1. **Incorrect Calculations**
   - Verify salary structure is active
   - Check attendance data
   - Review component configurations

2. **Missing Deductions**
   - Ensure statutory components are configured
   - Verify employee eligibility (ESI limit)
   - Check loan status

3. **Period Processing Errors**
   - Verify all employees have salary structure
   - Check for duplicate records
   - Review error logs

## Future Enhancements

1. Investment declaration (80C, HRA, etc.)
2. Annual tax calculation and Form 16 generation
3. Gratuity calculation
4. Leave encashment
5. Bonus calculation (as per Payment of Bonus Act)
6. Arrears processing
7. Salary revision management
8. Payroll analytics and insights
9. Integration with payment gateways
10. Mobile app for payslip access

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review the API documentation
3. Contact the development team
4. Refer to statutory compliance guidelines

## Version History

- **v1.0.0** (2024-01-08): Initial implementation
  - Basic payroll processing
  - Statutory deductions
  - Payslip generation
  - Loan management
