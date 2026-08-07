-- ============================================================================
-- Payroll Management Migration
-- Version: 1.0.0
-- Description: Creates tables and functions for payroll processing
-- ============================================================================

-- ============================================================================
-- PAYROLL COMPONENTS TABLE
-- Stores salary component definitions (basic, allowances, deductions)
-- ============================================================================

CREATE TABLE IF NOT EXISTS payroll_components (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  component_code VARCHAR(50) NOT NULL,
  component_name VARCHAR(200) NOT NULL,
  component_type VARCHAR(50) NOT NULL CHECK (component_type IN ('earning', 'deduction', 'employer_contribution')),
  category VARCHAR(100), -- e.g., 'basic', 'allowance', 'statutory', 'voluntary'
  calculation_type VARCHAR(50) NOT NULL CHECK (calculation_type IN ('fixed', 'percentage', 'formula')),
  calculation_value DECIMAL(15, 2), -- Fixed amount or percentage
  calculation_formula TEXT, -- For complex calculations
  is_taxable BOOLEAN DEFAULT true,
  is_statutory BOOLEAN DEFAULT false, -- PF, ESI, TDS, etc.
  affects_gross BOOLEAN DEFAULT true,
  affects_net BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES auth.users(id),
  
  UNIQUE(company_id, component_code)
);

CREATE INDEX idx_payroll_components_company ON payroll_components(company_id);
CREATE INDEX idx_payroll_components_type ON payroll_components(component_type);

-- ============================================================================
-- EMPLOYEE SALARY STRUCTURE TABLE
-- Stores individual employee salary configurations
-- ============================================================================

CREATE TABLE IF NOT EXISTS employee_salary_structure (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  component_id UUID NOT NULL REFERENCES payroll_components(id) ON DELETE CASCADE,
  amount DECIMAL(15, 2) NOT NULL,
  percentage DECIMAL(5, 2), -- If calculated as percentage
  effective_from DATE NOT NULL,
  effective_to DATE,
  is_active BOOLEAN DEFAULT true,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES auth.users(id),
  
  UNIQUE(employee_id, component_id, effective_from)
);

CREATE INDEX idx_employee_salary_structure_employee ON employee_salary_structure(employee_id);
CREATE INDEX idx_employee_salary_structure_company ON employee_salary_structure(company_id);
CREATE INDEX idx_employee_salary_structure_effective ON employee_salary_structure(effective_from, effective_to);

-- ============================================================================
-- PAYROLL PERIODS TABLE
-- Defines payroll processing periods
-- ============================================================================

CREATE TABLE IF NOT EXISTS payroll_periods (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_name VARCHAR(100) NOT NULL, -- e.g., "January 2024", "Q1 2024"
  period_type VARCHAR(50) NOT NULL CHECK (period_type IN ('monthly', 'bi_weekly', 'weekly', 'quarterly')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  payment_date DATE,
  status VARCHAR(50) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'processing', 'processed', 'paid', 'cancelled')),
  total_employees INTEGER DEFAULT 0,
  total_gross_salary DECIMAL(15, 2) DEFAULT 0,
  total_deductions DECIMAL(15, 2) DEFAULT 0,
  total_net_salary DECIMAL(15, 2) DEFAULT 0,
  processed_at TIMESTAMP WITH TIME ZONE,
  processed_by UUID REFERENCES auth.users(id),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES auth.users(id),
  
  UNIQUE(company_id, start_date, end_date),
  CHECK (end_date > start_date)
);

CREATE INDEX idx_payroll_periods_company ON payroll_periods(company_id);
CREATE INDEX idx_payroll_periods_dates ON payroll_periods(start_date, end_date);
CREATE INDEX idx_payroll_periods_status ON payroll_periods(status);

-- ============================================================================
-- PAYROLL RECORDS TABLE
-- Stores individual employee payroll calculations
-- ============================================================================

CREATE TABLE IF NOT EXISTS payroll_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  payroll_period_id UUID NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  
  -- Salary components
  basic_salary DECIMAL(15, 2) NOT NULL DEFAULT 0,
  gross_salary DECIMAL(15, 2) NOT NULL DEFAULT 0,
  total_earnings DECIMAL(15, 2) NOT NULL DEFAULT 0,
  total_deductions DECIMAL(15, 2) NOT NULL DEFAULT 0,
  net_salary DECIMAL(15, 2) NOT NULL DEFAULT 0,
  
  -- Attendance-based calculations
  working_days INTEGER DEFAULT 0,
  present_days DECIMAL(5, 2) DEFAULT 0,
  absent_days DECIMAL(5, 2) DEFAULT 0,
  paid_leaves DECIMAL(5, 2) DEFAULT 0,
  unpaid_leaves DECIMAL(5, 2) DEFAULT 0,
  overtime_hours DECIMAL(8, 2) DEFAULT 0,
  overtime_amount DECIMAL(15, 2) DEFAULT 0,
  
  -- Statutory deductions
  pf_employee DECIMAL(15, 2) DEFAULT 0,
  pf_employer DECIMAL(15, 2) DEFAULT 0,
  esi_employee DECIMAL(15, 2) DEFAULT 0,
  esi_employer DECIMAL(15, 2) DEFAULT 0,
  professional_tax DECIMAL(15, 2) DEFAULT 0,
  tds DECIMAL(15, 2) DEFAULT 0,
  
  -- Other deductions
  loan_deduction DECIMAL(15, 2) DEFAULT 0,
  advance_deduction DECIMAL(15, 2) DEFAULT 0,
  other_deductions DECIMAL(15, 2) DEFAULT 0,
  
  -- Payment details
  payment_method VARCHAR(50), -- 'bank_transfer', 'cash', 'cheque'
  payment_date DATE,
  payment_reference VARCHAR(100),
  payment_status VARCHAR(50) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'processing', 'paid', 'failed')),
  
  -- Status and metadata
  status VARCHAR(50) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'calculated', 'approved', 'paid', 'cancelled')),
  calculation_date TIMESTAMP WITH TIME ZONE,
  approved_at TIMESTAMP WITH TIME ZONE,
  approved_by UUID REFERENCES auth.users(id),
  notes TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES auth.users(id),
  
  UNIQUE(payroll_period_id, employee_id)
);

CREATE INDEX idx_payroll_records_company ON payroll_records(company_id);
CREATE INDEX idx_payroll_records_period ON payroll_records(payroll_period_id);
CREATE INDEX idx_payroll_records_employee ON payroll_records(employee_id);
CREATE INDEX idx_payroll_records_status ON payroll_records(status);
CREATE INDEX idx_payroll_records_payment_status ON payroll_records(payment_status);

-- ============================================================================
-- PAYROLL RECORD COMPONENTS TABLE
-- Detailed breakdown of each salary component in a payroll record
-- ============================================================================

CREATE TABLE IF NOT EXISTS payroll_record_components (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payroll_record_id UUID NOT NULL REFERENCES payroll_records(id) ON DELETE CASCADE,
  component_id UUID NOT NULL REFERENCES payroll_components(id) ON DELETE CASCADE,
  component_name VARCHAR(200) NOT NULL,
  component_type VARCHAR(50) NOT NULL,
  amount DECIMAL(15, 2) NOT NULL,
  calculation_basis TEXT, -- Description of how it was calculated
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(payroll_record_id, component_id)
);

CREATE INDEX idx_payroll_record_components_record ON payroll_record_components(payroll_record_id);
CREATE INDEX idx_payroll_record_components_component ON payroll_record_components(component_id);

-- ============================================================================
-- PAYROLL ADJUSTMENTS TABLE
-- Manual adjustments to payroll (bonuses, penalties, etc.)
-- ============================================================================

CREATE TABLE IF NOT EXISTS payroll_adjustments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  payroll_period_id UUID REFERENCES payroll_periods(id) ON DELETE SET NULL,
  adjustment_type VARCHAR(50) NOT NULL CHECK (adjustment_type IN ('bonus', 'penalty', 'arrears', 'reimbursement', 'other')),
  amount DECIMAL(15, 2) NOT NULL,
  description TEXT NOT NULL,
  is_recurring BOOLEAN DEFAULT false,
  applied_in_payroll BOOLEAN DEFAULT false,
  approved_by UUID REFERENCES auth.users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES auth.users(id)
);

CREATE INDEX idx_payroll_adjustments_company ON payroll_adjustments(company_id);
CREATE INDEX idx_payroll_adjustments_employee ON payroll_adjustments(employee_id);
CREATE INDEX idx_payroll_adjustments_period ON payroll_adjustments(payroll_period_id);

-- ============================================================================
-- PAYROLL LOANS TABLE
-- Employee loans and advances
-- ============================================================================

CREATE TABLE IF NOT EXISTS payroll_loans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  loan_type VARCHAR(50) NOT NULL CHECK (loan_type IN ('advance', 'loan', 'emergency')),
  loan_amount DECIMAL(15, 2) NOT NULL,
  installment_amount DECIMAL(15, 2) NOT NULL,
  number_of_installments INTEGER NOT NULL,
  installments_paid INTEGER DEFAULT 0,
  remaining_amount DECIMAL(15, 2) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  interest_rate DECIMAL(5, 2) DEFAULT 0,
  reason TEXT,
  approved_by UUID REFERENCES auth.users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES auth.users(id)
);

CREATE INDEX idx_payroll_loans_company ON payroll_loans(company_id);
CREATE INDEX idx_payroll_loans_employee ON payroll_loans(employee_id);
CREATE INDEX idx_payroll_loans_status ON payroll_loans(status);

-- ============================================================================
-- PAYROLL LOAN INSTALLMENTS TABLE
-- Track individual loan installment payments
-- ============================================================================

CREATE TABLE IF NOT EXISTS payroll_loan_installments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  loan_id UUID NOT NULL REFERENCES payroll_loans(id) ON DELETE CASCADE,
  payroll_record_id UUID REFERENCES payroll_records(id) ON DELETE SET NULL,
  installment_number INTEGER NOT NULL,
  due_date DATE NOT NULL,
  amount DECIMAL(15, 2) NOT NULL,
  paid_amount DECIMAL(15, 2) DEFAULT 0,
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'skipped')),
  paid_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  UNIQUE(loan_id, installment_number)
);

CREATE INDEX idx_payroll_loan_installments_loan ON payroll_loan_installments(loan_id);
CREATE INDEX idx_payroll_loan_installments_payroll ON payroll_loan_installments(payroll_record_id);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to calculate PF (Provident Fund)
CREATE OR REPLACE FUNCTION calculate_pf(basic_salary DECIMAL, pf_rate DECIMAL DEFAULT 12.0)
RETURNS TABLE(employee_contribution DECIMAL, employer_contribution DECIMAL) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ROUND((basic_salary * pf_rate / 100)::NUMERIC, 2) AS employee_contribution,
    ROUND((basic_salary * pf_rate / 100)::NUMERIC, 2) AS employer_contribution;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate ESI (Employee State Insurance)
CREATE OR REPLACE FUNCTION calculate_esi(gross_salary DECIMAL, esi_limit DECIMAL DEFAULT 21000)
RETURNS TABLE(employee_contribution DECIMAL, employer_contribution DECIMAL) AS $$
BEGIN
  IF gross_salary <= esi_limit THEN
    RETURN QUERY
    SELECT 
      ROUND((gross_salary * 0.75 / 100)::NUMERIC, 2) AS employee_contribution,
      ROUND((gross_salary * 3.25 / 100)::NUMERIC, 2) AS employer_contribution;
  ELSE
    RETURN QUERY
    SELECT 0::DECIMAL AS employee_contribution, 0::DECIMAL AS employer_contribution;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate professional tax (varies by state)
CREATE OR REPLACE FUNCTION calculate_professional_tax(gross_salary DECIMAL, state VARCHAR DEFAULT 'Maharashtra')
RETURNS DECIMAL AS $$
DECLARE
  pt_amount DECIMAL := 0;
BEGIN
  -- Maharashtra PT slab (example)
  IF state = 'Maharashtra' THEN
    IF gross_salary <= 7500 THEN
      pt_amount := 0;
    ELSIF gross_salary <= 10000 THEN
      pt_amount := 175;
    ELSE
      pt_amount := 200;
    END IF;
  END IF;
  
  RETURN pt_amount;
END;
$$ LANGUAGE plpgsql;

-- Function to get active salary structure for an employee
CREATE OR REPLACE FUNCTION get_employee_salary_structure(
  p_employee_id UUID,
  p_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE(
  component_id UUID,
  component_code VARCHAR,
  component_name VARCHAR,
  component_type VARCHAR,
  amount DECIMAL,
  is_taxable BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pc.id,
    pc.component_code,
    pc.component_name,
    pc.component_type,
    ess.amount,
    pc.is_taxable
  FROM employee_salary_structure ess
  JOIN payroll_components pc ON ess.component_id = pc.id
  WHERE ess.employee_id = p_employee_id
    AND ess.is_active = true
    AND ess.effective_from <= p_date
    AND (ess.effective_to IS NULL OR ess.effective_to >= p_date)
  ORDER BY pc.display_order, pc.component_name;
END;
$$ LANGUAGE plpgsql;

-- Function to update payroll period totals
CREATE OR REPLACE FUNCTION update_payroll_period_totals(p_period_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE payroll_periods
  SET 
    total_employees = (
      SELECT COUNT(*) 
      FROM payroll_records 
      WHERE payroll_period_id = p_period_id
    ),
    total_gross_salary = (
      SELECT COALESCE(SUM(gross_salary), 0) 
      FROM payroll_records 
      WHERE payroll_period_id = p_period_id
    ),
    total_deductions = (
      SELECT COALESCE(SUM(total_deductions), 0) 
      FROM payroll_records 
      WHERE payroll_period_id = p_period_id
    ),
    total_net_salary = (
      SELECT COALESCE(SUM(net_salary), 0) 
      FROM payroll_records 
      WHERE payroll_period_id = p_period_id
    ),
    updated_at = CURRENT_TIMESTAMP
  WHERE id = p_period_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Trigger to update payroll period totals when records change
CREATE OR REPLACE FUNCTION trigger_update_payroll_period_totals()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    PERFORM update_payroll_period_totals(NEW.payroll_period_id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM update_payroll_period_totals(OLD.payroll_period_id);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_payroll_period_totals_trigger
AFTER INSERT OR UPDATE OR DELETE ON payroll_records
FOR EACH ROW
EXECUTE FUNCTION trigger_update_payroll_period_totals();

-- Trigger to update loan remaining amount
CREATE OR REPLACE FUNCTION trigger_update_loan_remaining()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'paid' THEN
    UPDATE payroll_loans
    SET 
      installments_paid = installments_paid + 1,
      remaining_amount = remaining_amount - NEW.paid_amount,
      status = CASE 
        WHEN installments_paid + 1 >= number_of_installments THEN 'completed'
        ELSE status
      END
    WHERE id = NEW.loan_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_loan_remaining_trigger
AFTER UPDATE ON payroll_loan_installments
FOR EACH ROW
WHEN (NEW.status = 'paid' AND OLD.status != 'paid')
EXECUTE FUNCTION trigger_update_loan_remaining();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE payroll_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_salary_structure ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_record_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_loan_installments ENABLE ROW LEVEL SECURITY;

-- Policies for payroll_components
CREATE POLICY payroll_components_select ON payroll_components
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_components_insert ON payroll_components
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_components_update ON payroll_components
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policies for employee_salary_structure
CREATE POLICY employee_salary_structure_select ON employee_salary_structure
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY employee_salary_structure_insert ON employee_salary_structure
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY employee_salary_structure_update ON employee_salary_structure
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policies for payroll_periods
CREATE POLICY payroll_periods_select ON payroll_periods
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_periods_insert ON payroll_periods
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_periods_update ON payroll_periods
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policies for payroll_records
CREATE POLICY payroll_records_select ON payroll_records
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_records_insert ON payroll_records
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_records_update ON payroll_records
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policies for payroll_record_components
CREATE POLICY payroll_record_components_select ON payroll_record_components
  FOR SELECT USING (
    payroll_record_id IN (
      SELECT id FROM payroll_records WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY payroll_record_components_insert ON payroll_record_components
  FOR INSERT WITH CHECK (
    payroll_record_id IN (
      SELECT id FROM payroll_records WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Policies for payroll_adjustments
CREATE POLICY payroll_adjustments_select ON payroll_adjustments
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_adjustments_insert ON payroll_adjustments
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_adjustments_update ON payroll_adjustments
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policies for payroll_loans
CREATE POLICY payroll_loans_select ON payroll_loans
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_loans_insert ON payroll_loans
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY payroll_loans_update ON payroll_loans
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policies for payroll_loan_installments
CREATE POLICY payroll_loan_installments_select ON payroll_loan_installments
  FOR SELECT USING (
    loan_id IN (
      SELECT id FROM payroll_loans WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY payroll_loan_installments_insert ON payroll_loan_installments
  FOR INSERT WITH CHECK (
    loan_id IN (
      SELECT id FROM payroll_loans WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY payroll_loan_installments_update ON payroll_loan_installments
  FOR UPDATE USING (
    loan_id IN (
      SELECT id FROM payroll_loans WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- ============================================================================
-- SAMPLE DATA (Optional - for testing)
-- ============================================================================

-- Insert default payroll components
-- Note: This should be run per company, adjust company_id as needed
/*
INSERT INTO payroll_components (company_id, component_code, component_name, component_type, category, calculation_type, is_taxable, is_statutory, display_order) VALUES
  -- Earnings
  ((SELECT id FROM companies LIMIT 1), 'BASIC', 'Basic Salary', 'earning', 'basic', 'fixed', true, false, 1),
  ((SELECT id FROM companies LIMIT 1), 'HRA', 'House Rent Allowance', 'earning', 'allowance', 'percentage', true, false, 2),
  ((SELECT id FROM companies LIMIT 1), 'DA', 'Dearness Allowance', 'earning', 'allowance', 'percentage', true, false, 3),
  ((SELECT id FROM companies LIMIT 1), 'CONV', 'Conveyance Allowance', 'earning', 'allowance', 'fixed', true, false, 4),
  ((SELECT id FROM companies LIMIT 1), 'MED', 'Medical Allowance', 'earning', 'allowance', 'fixed', true, false, 5),
  ((SELECT id FROM companies LIMIT 1), 'OT', 'Overtime', 'earning', 'variable', 'fixed', true, false, 6),
  
  -- Deductions
  ((SELECT id FROM companies LIMIT 1), 'PF_EMP', 'PF - Employee', 'deduction', 'statutory', 'percentage', false, true, 7),
  ((SELECT id FROM companies LIMIT 1), 'ESI_EMP', 'ESI - Employee', 'deduction', 'statutory', 'percentage', false, true, 8),
  ((SELECT id FROM companies LIMIT 1), 'PT', 'Professional Tax', 'deduction', 'statutory', 'fixed', false, true, 9),
  ((SELECT id FROM companies LIMIT 1), 'TDS', 'Tax Deducted at Source', 'deduction', 'statutory', 'percentage', false, true, 10),
  
  -- Employer Contributions
  ((SELECT id FROM companies LIMIT 1), 'PF_EMP_CONT', 'PF - Employer Contribution', 'employer_contribution', 'statutory', 'percentage', false, true, 11),
  ((SELECT id FROM companies LIMIT 1), 'ESI_EMP_CONT', 'ESI - Employer Contribution', 'employer_contribution', 'statutory', 'percentage', false, true, 12);
*/

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE payroll_components IS 'Defines salary components (earnings, deductions, employer contributions)';
COMMENT ON TABLE employee_salary_structure IS 'Individual employee salary structure with components';
COMMENT ON TABLE payroll_periods IS 'Payroll processing periods (monthly, bi-weekly, etc.)';
COMMENT ON TABLE payroll_records IS 'Individual employee payroll calculations for a period';
COMMENT ON TABLE payroll_record_components IS 'Detailed breakdown of salary components in payroll';
COMMENT ON TABLE payroll_adjustments IS 'Manual adjustments to payroll (bonuses, penalties, etc.)';
COMMENT ON TABLE payroll_loans IS 'Employee loans and advances';
COMMENT ON TABLE payroll_loan_installments IS 'Individual loan installment tracking';

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
