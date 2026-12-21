/**
 * Payroll Service
 * Handles payroll processing, salary calculations, and payslip generation
 */

import { createClient } from '@/lib/supabase';
import { escapeOrValue } from '@/lib/utils/postgrest';

const supabase = createClient();

// ============================================================================
// INTERFACES
// ============================================================================

export interface PayrollComponent {
  id: string;
  company_id: string;
  component_code: string;
  component_name: string;
  component_type: 'earning' | 'deduction' | 'employer_contribution';
  category?: string;
  calculation_type: 'fixed' | 'percentage' | 'formula';
  calculation_value?: number;
  calculation_formula?: string;
  is_taxable: boolean;
  is_statutory: boolean;
  affects_gross: boolean;
  affects_net: boolean;
  display_order: number;
  is_active: boolean;
}

export interface EmployeeSalaryStructure {
  id: string;
  company_id: string;
  employee_id: string;
  component_id: string;
  amount: number;
  percentage?: number;
  effective_from: string;
  effective_to?: string;
  is_active: boolean;
  notes?: string;
}

export interface PayrollPeriod {
  id: string;
  company_id: string;
  period_name: string;
  period_type: 'monthly' | 'bi_weekly' | 'weekly' | 'quarterly';
  start_date: string;
  end_date: string;
  payment_date?: string;
  status: 'draft' | 'processing' | 'processed' | 'paid' | 'cancelled';
  total_employees: number;
  total_gross_salary: number;
  total_deductions: number;
  total_net_salary: number;
  processed_at?: string;
  processed_by?: string;
  notes?: string;
}

export interface PayrollRecord {
  id: string;
  company_id: string;
  payroll_period_id: string;
  employee_id: string;
  basic_salary: number;
  gross_salary: number;
  total_earnings: number;
  total_deductions: number;
  net_salary: number;
  working_days: number;
  present_days: number;
  absent_days: number;
  paid_leaves: number;
  unpaid_leaves: number;
  overtime_hours: number;
  overtime_amount: number;
  pf_employee: number;
  pf_employer: number;
  esi_employee: number;
  esi_employer: number;
  professional_tax: number;
  tds: number;
  loan_deduction: number;
  advance_deduction: number;
  other_deductions: number;
  payment_method?: string;
  payment_date?: string;
  payment_reference?: string;
  payment_status: 'pending' | 'processing' | 'paid' | 'failed';
  status: 'draft' | 'calculated' | 'approved' | 'paid' | 'cancelled';
  calculation_date?: string;
  approved_at?: string;
  approved_by?: string;
  notes?: string;
}

export interface PayrollRecordComponent {
  id: string;
  payroll_record_id: string;
  component_id: string;
  component_name: string;
  component_type: string;
  amount: number;
  calculation_basis?: string;
}

export interface PayrollAdjustment {
  id: string;
  company_id: string;
  employee_id: string;
  payroll_period_id?: string;
  adjustment_type: 'bonus' | 'penalty' | 'arrears' | 'reimbursement' | 'other';
  amount: number;
  description: string;
  is_recurring: boolean;
  applied_in_payroll: boolean;
  approved_by?: string;
  approved_at?: string;
}

export interface PayrollLoan {
  id: string;
  company_id: string;
  employee_id: string;
  loan_type: 'advance' | 'loan' | 'emergency';
  loan_amount: number;
  installment_amount: number;
  number_of_installments: number;
  installments_paid: number;
  remaining_amount: number;
  start_date: string;
  end_date?: string;
  status: 'active' | 'completed' | 'cancelled';
  interest_rate: number;
  reason?: string;
  approved_by?: string;
  approved_at?: string;
}

export interface PayrollFilters {
  company_id?: string;
  period_id?: string;
  employee_id?: string;
  status?: string;
  payment_status?: string;
}

export interface PayslipData {
  employee: {
    name: string;
    employee_code: string;
    designation: string;
    department: string;
    bank_account?: string;
    pan_number?: string;
  };
  period: {
    period_name: string;
    start_date: string;
    end_date: string;
    payment_date?: string;
  };
  attendance: {
    working_days: number;
    present_days: number;
    absent_days: number;
    paid_leaves: number;
    unpaid_leaves: number;
    overtime_hours: number;
  };
  earnings: PayrollRecordComponent[];
  deductions: PayrollRecordComponent[];
  summary: {
    gross_salary: number;
    total_deductions: number;
    net_salary: number;
  };
}

// ============================================================================
// PAYROLL SERVICE CLASS
// ============================================================================

class PayrollService {
  /**
   * Get all payroll components
   */
  async getPayrollComponents(companyId: string) {
    try {
      const { data, error } = await supabase
        .from('payroll_components')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('display_order');

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching payroll components:', error);
      throw error;
    }
  }

  /**
   * Create payroll component
   */
  async createPayrollComponent(component: Partial<PayrollComponent>) {
    try {
      const { data, error } = await supabase
        .from('payroll_components')
        .insert([component])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error creating payroll component:', error);
      throw error;
    }
  }

  /**
   * Update payroll component
   */
  async updatePayrollComponent(id: string, updates: Partial<PayrollComponent>) {
    try {
      const { data, error } = await supabase
        .from('payroll_components')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error updating payroll component:', error);
      throw error;
    }
  }

  /**
   * Get employee salary structure
   */
  async getEmployeeSalaryStructure(employeeId: string, date?: string) {
    try {
      const effectiveDate = date || new Date().toISOString().split('T')[0];
      
      const { data, error } = await supabase
        .rpc('get_employee_salary_structure', {
          p_employee_id: employeeId,
          p_date: effectiveDate
        });

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching employee salary structure:', error);
      throw error;
    }
  }

  /**
   * Set employee salary structure
   */
  async setEmployeeSalaryStructure(
    employeeId: string,
    companyId: string,
    components: Array<{ component_id: string; amount: number; percentage?: number }>,
    effectiveFrom: string
  ) {
    try {
      // Deactivate previous structures
      await supabase
        .from('employee_salary_structure')
        .update({ 
          is_active: false,
          effective_to: effectiveFrom
        })
        .eq('employee_id', employeeId)
        .eq('is_active', true);

      // Insert new structure
      const structures = components.map(comp => ({
        company_id: companyId,
        employee_id: employeeId,
        component_id: comp.component_id,
        amount: comp.amount,
        percentage: comp.percentage,
        effective_from: effectiveFrom,
        is_active: true
      }));

      const { data, error } = await supabase
        .from('employee_salary_structure')
        .insert(structures)
        .select();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error setting employee salary structure:', error);
      throw error;
    }
  }

  /**
   * Get all payroll periods
   */
  async getPayrollPeriods(companyId: string) {
    try {
      const { data, error } = await supabase
        .from('payroll_periods')
        .select('*')
        .eq('company_id', companyId)
        .order('start_date', { ascending: false });

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching payroll periods:', error);
      throw error;
    }
  }

  /**
   * Create payroll period
   */
  async createPayrollPeriod(period: Partial<PayrollPeriod>) {
    try {
      const { data, error } = await supabase
        .from('payroll_periods')
        .insert([period])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error creating payroll period:', error);
      throw error;
    }
  }

  /**
   * Get payroll records for a period
   */
  async getPayrollRecords(periodId: string) {
    try {
      const { data, error } = await supabase
        .from('payroll_records')
        .select(`
          *,
          employee:employees(
            id,
            employee_code,
            first_name,
            last_name,
            position,
            department:departments(name)
          )
        `)
        .eq('payroll_period_id', periodId)
        .order('employee.first_name');

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching payroll records:', error);
      throw error;
    }
  }

  /**
   * Get single payroll record
   */
  async getPayrollRecord(recordId: string) {
    try {
      const { data, error } = await supabase
        .from('payroll_records')
        .select(`
          *,
          employee:employees(*),
          period:payroll_periods(*),
          components:payroll_record_components(*)
        `)
        .eq('id', recordId)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching payroll record:', error);
      throw error;
    }
  }

  /**
   * Calculate payroll for an employee
   */
  async calculatePayroll(
    employeeId: string,
    periodId: string,
    companyId: string,
    attendanceData: {
      working_days: number;
      present_days: number;
      absent_days: number;
      paid_leaves: number;
      unpaid_leaves: number;
      overtime_hours: number;
    }
  ) {
    try {
      // Get employee salary structure
      const salaryStructure = await this.getEmployeeSalaryStructure(employeeId);
      
      // Get pending adjustments
      const { data: adjustments } = await supabase
        .from('payroll_adjustments')
        .select('*')
        .eq('employee_id', employeeId)
        .eq('applied_in_payroll', false)
        .or(`payroll_period_id.is.null,payroll_period_id.eq.${escapeOrValue(periodId)}`);

      // Get active loans
      const { data: loans } = await supabase
        .from('payroll_loans')
        .select('*')
        .eq('employee_id', employeeId)
        .eq('status', 'active');

      // Calculate earnings
      let basicSalary = 0;
      let grossSalary = 0;
      let totalEarnings = 0;
      const earningComponents: any[] = [];

      salaryStructure?.forEach((comp: any) => {
        if (comp.component_type === 'earning') {
          let amount = comp.amount;
          
          // Adjust for attendance
          const attendanceRatio = attendanceData.present_days / attendanceData.working_days;
          amount = amount * attendanceRatio;

          if (comp.component_code === 'BASIC') {
            basicSalary = amount;
          }

          if (comp.is_taxable) {
            grossSalary += amount;
          }
          totalEarnings += amount;

          earningComponents.push({
            component_id: comp.component_id,
            component_name: comp.component_name,
            component_type: comp.component_type,
            amount: Math.round(amount * 100) / 100
          });
        }
      });

      // Calculate overtime
      const overtimeAmount = attendanceData.overtime_hours * (basicSalary / (attendanceData.working_days * 8)) * 1.5;
      if (overtimeAmount > 0) {
        totalEarnings += overtimeAmount;
        grossSalary += overtimeAmount;
      }

      // Calculate statutory deductions
      const pfCalc = await supabase.rpc('calculate_pf', { basic_salary: basicSalary });
      const esiCalc = await supabase.rpc('calculate_esi', { gross_salary: grossSalary });
      const ptCalc = await supabase.rpc('calculate_professional_tax', { gross_salary: grossSalary });

      const pfEmployee = pfCalc.data?.[0]?.employee_contribution || 0;
      const pfEmployer = pfCalc.data?.[0]?.employer_contribution || 0;
      const esiEmployee = esiCalc.data?.[0]?.employee_contribution || 0;
      const esiEmployer = esiCalc.data?.[0]?.employer_contribution || 0;
      const professionalTax = ptCalc.data || 0;

      // Calculate TDS (simplified - should be based on annual income)
      const tds = grossSalary > 50000 ? grossSalary * 0.1 : 0;

      // Calculate loan deductions
      let loanDeduction = 0;
      loans?.forEach((loan: any) => {
        if (loan.installments_paid < loan.number_of_installments) {
          loanDeduction += loan.installment_amount;
        }
      });

      // Apply adjustments
      let adjustmentAmount = 0;
      adjustments?.forEach((adj: any) => {
        if (adj.adjustment_type === 'bonus' || adj.adjustment_type === 'arrears' || adj.adjustment_type === 'reimbursement') {
          adjustmentAmount += adj.amount;
        } else if (adj.adjustment_type === 'penalty') {
          adjustmentAmount -= adj.amount;
        }
      });

      // Calculate total deductions
      const totalDeductions = pfEmployee + esiEmployee + professionalTax + tds + loanDeduction;

      // Calculate net salary
      const netSalary = totalEarnings + adjustmentAmount - totalDeductions;

      // Create payroll record
      const payrollRecord = {
        company_id: companyId,
        payroll_period_id: periodId,
        employee_id: employeeId,
        basic_salary: Math.round(basicSalary * 100) / 100,
        gross_salary: Math.round(grossSalary * 100) / 100,
        total_earnings: Math.round(totalEarnings * 100) / 100,
        total_deductions: Math.round(totalDeductions * 100) / 100,
        net_salary: Math.round(netSalary * 100) / 100,
        working_days: attendanceData.working_days,
        present_days: attendanceData.present_days,
        absent_days: attendanceData.absent_days,
        paid_leaves: attendanceData.paid_leaves,
        unpaid_leaves: attendanceData.unpaid_leaves,
        overtime_hours: attendanceData.overtime_hours,
        overtime_amount: Math.round(overtimeAmount * 100) / 100,
        pf_employee: Math.round(pfEmployee * 100) / 100,
        pf_employer: Math.round(pfEmployer * 100) / 100,
        esi_employee: Math.round(esiEmployee * 100) / 100,
        esi_employer: Math.round(esiEmployer * 100) / 100,
        professional_tax: Math.round(professionalTax * 100) / 100,
        tds: Math.round(tds * 100) / 100,
        loan_deduction: Math.round(loanDeduction * 100) / 100,
        status: 'calculated',
        calculation_date: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('payroll_records')
        .upsert([payrollRecord], { onConflict: 'payroll_period_id,employee_id' })
        .select()
        .single();

      if (error) throw error;

      // Insert component details
      const componentRecords = earningComponents.map(comp => ({
        payroll_record_id: data.id,
        ...comp
      }));

      await supabase
        .from('payroll_record_components')
        .delete()
        .eq('payroll_record_id', data.id);

      await supabase
        .from('payroll_record_components')
        .insert(componentRecords);

      return data;
    } catch (error) {
      console.error('Error calculating payroll:', error);
      throw error;
    }
  }

  /**
   * Process payroll for entire period
   */
  async processPayrollPeriod(periodId: string, companyId: string) {
    try {
      // Get period details
      const { data: period, error: periodError } = await supabase
        .from('payroll_periods')
        .select('*')
        .eq('id', periodId)
        .single();

      if (periodError) throw periodError;

      // Get all active employees
      const { data: employees, error: empError } = await supabase
        .from('employees')
        .select('id')
        .eq('company_id', companyId)
        .eq('status', 'active');

      if (empError) throw empError;

      // Update period status
      await supabase
        .from('payroll_periods')
        .update({ status: 'processing' })
        .eq('id', periodId);

      // Calculate payroll for each employee
      const results = [];
      for (const employee of employees || []) {
        try {
          // Get attendance data (simplified - should come from attendance module)
          const attendanceData = {
            working_days: 26,
            present_days: 26,
            absent_days: 0,
            paid_leaves: 0,
            unpaid_leaves: 0,
            overtime_hours: 0
          };

          const result = await this.calculatePayroll(
            employee.id,
            periodId,
            companyId,
            attendanceData
          );
          results.push(result);
        } catch (error) {
          console.error(`Error calculating payroll for employee ${employee.id}:`, error);
        }
      }

      // Update period status
      await supabase
        .from('payroll_periods')
        .update({ 
          status: 'processed',
          processed_at: new Date().toISOString()
        })
        .eq('id', periodId);

      return results;
    } catch (error) {
      console.error('Error processing payroll period:', error);
      throw error;
    }
  }

  /**
   * Approve payroll record
   */
  async approvePayrollRecord(recordId: string, approvedBy: string) {
    try {
      const { data, error } = await supabase
        .from('payroll_records')
        .update({
          status: 'approved',
          approved_at: new Date().toISOString(),
          approved_by: approvedBy
        })
        .eq('id', recordId)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error approving payroll record:', error);
      throw error;
    }
  }

  /**
   * Mark payroll as paid
   */
  async markPayrollAsPaid(
    recordId: string,
    paymentMethod: string,
    paymentReference: string,
    paymentDate: string
  ) {
    try {
      const { data, error } = await supabase
        .from('payroll_records')
        .update({
          status: 'paid',
          payment_status: 'paid',
          payment_method: paymentMethod,
          payment_reference: paymentReference,
          payment_date: paymentDate
        })
        .eq('id', recordId)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error marking payroll as paid:', error);
      throw error;
    }
  }

  /**
   * Get payslip data
   */
  async getPayslipData(recordId: string): Promise<PayslipData> {
    try {
      const record = await this.getPayrollRecord(recordId);

      const payslipData: PayslipData = {
        employee: {
          name: `${record.employee.first_name} ${record.employee.last_name}`,
          employee_code: record.employee.employee_code,
          designation: record.employee.position || '',
          department: record.employee.department?.name || '',
          bank_account: record.employee.bank_account_number,
          pan_number: record.employee.pan_number
        },
        period: {
          period_name: record.period.period_name,
          start_date: record.period.start_date,
          end_date: record.period.end_date,
          payment_date: record.payment_date
        },
        attendance: {
          working_days: record.working_days,
          present_days: record.present_days,
          absent_days: record.absent_days,
          paid_leaves: record.paid_leaves,
          unpaid_leaves: record.unpaid_leaves,
          overtime_hours: record.overtime_hours
        },
        earnings: record.components.filter((c: any) => c.component_type === 'earning'),
        deductions: [
          { component_name: 'PF - Employee', amount: record.pf_employee },
          { component_name: 'ESI - Employee', amount: record.esi_employee },
          { component_name: 'Professional Tax', amount: record.professional_tax },
          { component_name: 'TDS', amount: record.tds },
          { component_name: 'Loan Deduction', amount: record.loan_deduction }
        ].filter(d => d.amount > 0) as any,
        summary: {
          gross_salary: record.gross_salary,
          total_deductions: record.total_deductions,
          net_salary: record.net_salary
        }
      };

      return payslipData;
    } catch (error) {
      console.error('Error getting payslip data:', error);
      throw error;
    }
  }

  /**
   * Create payroll adjustment
   */
  async createPayrollAdjustment(adjustment: Partial<PayrollAdjustment>) {
    try {
      const { data, error } = await supabase
        .from('payroll_adjustments')
        .insert([adjustment])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error creating payroll adjustment:', error);
      throw error;
    }
  }

  /**
   * Get employee adjustments
   */
  async getEmployeeAdjustments(employeeId: string, periodId?: string) {
    try {
      let query = supabase
        .from('payroll_adjustments')
        .select('*')
        .eq('employee_id', employeeId)
        .order('created_at', { ascending: false });

      if (periodId) {
        query = query.eq('payroll_period_id', periodId);
      }

      const { data, error } = await query;

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching employee adjustments:', error);
      throw error;
    }
  }

  /**
   * Create employee loan
   */
  async createEmployeeLoan(loan: Partial<PayrollLoan>) {
    try {
      const { data, error } = await supabase
        .from('payroll_loans')
        .insert([{
          ...loan,
          remaining_amount: loan.loan_amount,
          installments_paid: 0
        }])
        .select()
        .single();

      if (error) throw error;

      // Create installment schedule
      const installments = [];
      const startDate = new Date(loan.start_date!);
      
      for (let i = 0; i < loan.number_of_installments!; i++) {
        const dueDate = new Date(startDate);
        dueDate.setMonth(dueDate.getMonth() + i);
        
        installments.push({
          loan_id: data.id,
          installment_number: i + 1,
          due_date: dueDate.toISOString().split('T')[0],
          amount: loan.installment_amount,
          status: 'pending'
        });
      }

      await supabase
        .from('payroll_loan_installments')
        .insert(installments);

      return data;
    } catch (error) {
      console.error('Error creating employee loan:', error);
      throw error;
    }
  }

  /**
   * Get employee loans
   */
  async getEmployeeLoans(employeeId: string) {
    try {
      const { data, error } = await supabase
        .from('payroll_loans')
        .select(`
          *,
          installments:payroll_loan_installments(*)
        `)
        .eq('employee_id', employeeId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching employee loans:', error);
      throw error;
    }
  }

  /**
   * Get payroll statistics
   */
  async getPayrollStatistics(companyId: string, periodId?: string) {
    try {
      let query = supabase
        .from('payroll_records')
        .select('*')
        .eq('company_id', companyId);

      if (periodId) {
        query = query.eq('payroll_period_id', periodId);
      }

      const { data, error } = await query;

      if (error) throw error;

      const stats = {
        total_employees: data?.length || 0,
        total_gross_salary: data?.reduce((sum, r) => sum + r.gross_salary, 0) || 0,
        total_deductions: data?.reduce((sum, r) => sum + r.total_deductions, 0) || 0,
        total_net_salary: data?.reduce((sum, r) => sum + r.net_salary, 0) || 0,
        total_pf_employee: data?.reduce((sum, r) => sum + r.pf_employee, 0) || 0,
        total_pf_employer: data?.reduce((sum, r) => sum + r.pf_employer, 0) || 0,
        total_esi_employee: data?.reduce((sum, r) => sum + r.esi_employee, 0) || 0,
        total_esi_employer: data?.reduce((sum, r) => sum + r.esi_employer, 0) || 0,
        total_tds: data?.reduce((sum, r) => sum + r.tds, 0) || 0,
        by_status: {
          draft: data?.filter(r => r.status === 'draft').length || 0,
          calculated: data?.filter(r => r.status === 'calculated').length || 0,
          approved: data?.filter(r => r.status === 'approved').length || 0,
          paid: data?.filter(r => r.status === 'paid').length || 0
        }
      };

      return stats;
    } catch (error) {
      console.error('Error fetching payroll statistics:', error);
      throw error;
    }
  }

  /**
   * Generate payroll report
   */
  async generatePayrollReport(periodId: string, reportType: 'summary' | 'detailed' | 'statutory') {
    try {
      const records = await this.getPayrollRecords(periodId);
      
      // This would generate different report formats
      // For now, return the records
      return records;
    } catch (error) {
      console.error('Error generating payroll report:', error);
      throw error;
    }
  }
}

export const payrollService = new PayrollService();
