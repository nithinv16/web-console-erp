# Payroll Processing - Quick Start Guide

## Overview

This guide will help you set up and process payroll for your organization using the Payroll Management module.

## Prerequisites

- Employee Management module configured
- Employees added to the system
- Company settings configured

## Step 1: Database Setup

Run the payroll migration to create required tables:

```bash
# Apply the migration using your preferred method
# Example: Using Supabase CLI or SQL editor
psql -d your_database -f sql/payroll_management_migration.sql
```

## Step 2: Configure Salary Components

### Default Components Setup

1. Navigate to **HR > Payroll > Settings**
2. Click **"Add Component"**
3. Create the following basic components:

#### Earnings:
- **Basic Salary** (BASIC)
  - Type: Earning
  - Calculation: Fixed
  - Taxable: Yes
  
- **House Rent Allowance** (HRA)
  - Type: Earning
  - Calculation: Percentage (50% of Basic)
  - Taxable: Yes
  
- **Dearness Allowance** (DA)
  - Type: Earning
  - Calculation: Percentage (20% of Basic)
  - Taxable: Yes

- **Conveyance Allowance** (CONV)
  - Type: Earning
  - Calculation: Fixed (₹1,600)
  - Taxable: No (up to limit)

#### Deductions:
- **PF - Employee** (PF_EMP)
  - Type: Deduction
  - Calculation: Percentage (12% of Basic)
  - Statutory: Yes
  
- **ESI - Employee** (ESI_EMP)
  - Type: Deduction
  - Calculation: Percentage (0.75% of Gross)
  - Statutory: Yes
  
- **Professional Tax** (PT)
  - Type: Deduction
  - Calculation: Fixed (₹200)
  - Statutory: Yes

- **TDS** (TDS)
  - Type: Deduction
  - Calculation: Percentage (10% of Gross)
  - Statutory: Yes

## Step 3: Set Employee Salary Structure

For each employee:

1. Go to **HR > Employees**
2. Select an employee
3. Click **"Salary Structure"** tab
4. Click **"Set Salary"**
5. Enter component amounts:
   ```
   Basic Salary: ₹30,000
   HRA: ₹15,000 (auto-calculated if percentage)
   DA: ₹6,000 (auto-calculated if percentage)
   Conveyance: ₹1,600
   ```
6. Set **Effective From** date
7. Click **"Save"**

### Example Salary Structure:

```typescript
{
  employee_id: "emp-uuid",
  components: [
    { component_id: "basic-uuid", amount: 30000 },
    { component_id: "hra-uuid", amount: 15000 },
    { component_id: "da-uuid", amount: 6000 },
    { component_id: "conv-uuid", amount: 1600 }
  ],
  effective_from: "2024-01-01"
}
```

**Gross Salary**: ₹52,600

## Step 4: Create Payroll Period

1. Navigate to **HR > Payroll**
2. Click **"New Payroll Period"**
3. Fill in details:
   - **Period Name**: January 2024
   - **Period Type**: Monthly
   - **Start Date**: 2024-01-01
   - **End Date**: 2024-01-31
   - **Payment Date**: 2024-02-05
4. Click **"Create Period"**

## Step 5: Process Payroll

### Automatic Processing (Recommended)

1. Select the payroll period
2. Click **"Process Payroll"**
3. System will:
   - Fetch all active employees
   - Get attendance data
   - Calculate salaries
   - Apply deductions
   - Generate payroll records

### Manual Processing (Individual Employee)

```typescript
await payrollService.calculatePayroll(
  employeeId,
  periodId,
  companyId,
  {
    working_days: 26,
    present_days: 24,
    absent_days: 2,
    paid_leaves: 1,
    unpaid_leaves: 1,
    overtime_hours: 0
  }
);
```

## Step 6: Review Payroll Records

1. View the payroll records table
2. Check calculations:
   - Gross Salary
   - Deductions (PF, ESI, PT, TDS)
   - Net Salary
3. Verify attendance-based calculations
4. Review any adjustments or loans

### Sample Calculation:

```
Earnings:
  Basic Salary:        ₹30,000
  HRA:                 ₹15,000
  DA:                  ₹6,000
  Conveyance:          ₹1,600
  -------------------------
  Gross Salary:        ₹52,600

Deductions:
  PF (12%):            ₹3,600
  ESI (0.75%):         ₹395
  Professional Tax:    ₹200
  TDS (10%):           ₹5,260
  -------------------------
  Total Deductions:    ₹9,455

Net Salary:            ₹43,145
```

## Step 7: Approve Payroll

1. Review each payroll record
2. Click **"Approve"** button for each record
3. Or bulk approve all records
4. Status changes from "Calculated" to "Approved"

## Step 8: Generate Payslips

1. Click **"View Payslip"** for any employee
2. Review the payslip details
3. Click **"Download PDF"** to save
4. Or click **"Email Payslip"** to send to employee

## Step 9: Process Payments

### Mark as Paid

1. After transferring salaries to employee accounts
2. Select payroll records
3. Click **"Mark as Paid"**
4. Enter:
   - Payment Method (Bank Transfer/Cash/Cheque)
   - Payment Reference (Transaction ID)
   - Payment Date
5. Click **"Confirm"**

### Bulk Payment

```typescript
// For multiple employees
for (const record of payrollRecords) {
  await payrollService.markPayrollAsPaid(
    record.id,
    'bank_transfer',
    'TXN123456',
    '2024-02-05'
  );
}
```

## Step 10: Generate Reports

### Payroll Summary Report

1. Go to **HR > Payroll > Reports**
2. Select **"Payroll Summary"**
3. Choose period
4. View statistics:
   - Total employees
   - Total gross salary
   - Total deductions
   - Total net salary
   - Statutory contributions

### Statutory Reports

Generate reports for compliance:

1. **PF Report**: Employee and employer contributions
2. **ESI Report**: ESI contributions
3. **PT Report**: Professional tax deductions
4. **TDS Report**: Tax deductions

### Export Reports

- Click **"Export to Excel"** for detailed data
- Click **"Export to PDF"** for formatted reports

## Additional Features

### Loan Management

1. Go to **HR > Payroll > Loans**
2. Click **"Add Loan"**
3. Enter:
   - Employee
   - Loan Amount: ₹50,000
   - Installments: 10
   - Installment Amount: ₹5,000
   - Start Date
4. Loan will be automatically deducted from salary

### Payroll Adjustments

1. Go to **HR > Payroll > Adjustments**
2. Click **"Add Adjustment"**
3. Select:
   - Employee
   - Type (Bonus/Penalty/Arrears/Reimbursement)
   - Amount
   - Description
4. Adjustment will be applied in next payroll

### Overtime Calculation

Overtime is calculated as:
```
Hourly Rate = Basic Salary / (Working Days × 8 hours)
Overtime Amount = Overtime Hours × Hourly Rate × 1.5
```

## Best Practices

1. **Before Processing**
   - Verify all employee salary structures are active
   - Ensure attendance data is complete
   - Review pending adjustments and loans

2. **During Processing**
   - Process payroll a few days before payment date
   - Review calculations for accuracy
   - Check for any errors or warnings

3. **After Processing**
   - Get approval from authorized personnel
   - Generate and distribute payslips
   - Process payments on time
   - File statutory returns

4. **Monthly Checklist**
   - [ ] Update attendance data
   - [ ] Add any adjustments (bonuses, penalties)
   - [ ] Create payroll period
   - [ ] Process payroll
   - [ ] Review and approve
   - [ ] Generate payslips
   - [ ] Process payments
   - [ ] Generate statutory reports
   - [ ] File returns (PF, ESI, PT, TDS)

## Troubleshooting

### Issue: Payroll not calculating

**Solution:**
- Check if employee has active salary structure
- Verify effective dates
- Ensure salary components are active

### Issue: Incorrect deductions

**Solution:**
- Verify component configuration
- Check calculation formulas
- Review statutory limits (ESI ≤ ₹21,000)

### Issue: Missing employees in payroll

**Solution:**
- Ensure employee status is "active"
- Check if salary structure is set
- Verify company_id matches

## Support

For assistance:
- Email: support@yourcompany.com
- Documentation: /docs/payroll
- Video Tutorials: /tutorials/payroll

## Next Steps

1. Set up attendance tracking for accurate calculations
2. Configure leave management for paid/unpaid leaves
3. Set up automated email notifications
4. Integrate with accounting for journal entries
5. Configure bank file generation for salary transfers

## Compliance Reminders

### Monthly
- File ESI returns (by 15th of next month)
- Deposit PF (by 15th of next month)
- Pay Professional Tax (by 30th of next month)

### Quarterly
- File PF returns (ECR)
- File TDS returns (Form 24Q)

### Annually
- Issue Form 16 to employees
- File annual returns
- Conduct salary reviews

---

**Version**: 1.0.0  
**Last Updated**: January 8, 2024  
**Module**: Payroll Management
