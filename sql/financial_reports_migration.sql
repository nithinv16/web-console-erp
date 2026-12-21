-- Financial Reports Migration
-- Creates tables and functions for financial reporting
-- Requirements: 8.6, 11.4, 11.6, 11.7

-- Create report_schedules table
CREATE TABLE IF NOT EXISTS report_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  report_type VARCHAR(50) NOT NULL CHECK (report_type IN ('profit_loss', 'balance_sheet', 'cash_flow')),
  schedule_name VARCHAR(255) NOT NULL,
  frequency VARCHAR(20) NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
  day_of_week INTEGER CHECK (day_of_week BETWEEN 0 AND 6),
  day_of_month INTEGER CHECK (day_of_month BETWEEN 1 AND 31),
  time VARCHAR(5) NOT NULL DEFAULT '09:00',
  recipients TEXT[] NOT NULL DEFAULT '{}',
  format VARCHAR(10) NOT NULL CHECK (format IN ('pdf', 'excel', 'csv')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_run TIMESTAMP WITH TIME ZONE,
  next_run TIMESTAMP WITH TIME ZONE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create report_history table to track generated reports
CREATE TABLE IF NOT EXISTS report_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  schedule_id UUID REFERENCES report_schedules(id) ON DELETE SET NULL,
  report_type VARCHAR(50) NOT NULL,
  report_name VARCHAR(255) NOT NULL,
  period_start DATE,
  period_end DATE,
  format VARCHAR(10) NOT NULL,
  file_path TEXT,
  file_size INTEGER,
  generated_by UUID REFERENCES profiles(id),
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
  error_message TEXT
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_report_schedules_company ON report_schedules(company_id);
CREATE INDEX IF NOT EXISTS idx_report_schedules_next_run ON report_schedules(next_run) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_report_history_company ON report_history(company_id);
CREATE INDEX IF NOT EXISTS idx_report_history_schedule ON report_history(schedule_id);
CREATE INDEX IF NOT EXISTS idx_report_history_generated_at ON report_history(generated_at);

-- Enable Row Level Security
ALTER TABLE report_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for report_schedules
CREATE POLICY "Users can view report schedules for their company"
  ON report_schedules FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can create report schedules for their company"
  ON report_schedules FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update report schedules for their company"
  ON report_schedules FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can delete report schedules for their company"
  ON report_schedules FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- RLS Policies for report_history
CREATE POLICY "Users can view report history for their company"
  ON report_history FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "System can insert report history"
  ON report_history FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_report_schedule_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
CREATE TRIGGER update_report_schedules_updated_at
  BEFORE UPDATE ON report_schedules
  FOR EACH ROW
  EXECUTE FUNCTION update_report_schedule_updated_at();

-- Function to get account balance for a period
CREATE OR REPLACE FUNCTION get_account_balance_for_period(
  p_account_id UUID,
  p_period_start DATE,
  p_period_end DATE
)
RETURNS NUMERIC AS $$
DECLARE
  v_total_debit NUMERIC := 0;
  v_total_credit NUMERIC := 0;
BEGIN
  SELECT 
    COALESCE(SUM(jel.debit_amount), 0),
    COALESCE(SUM(jel.credit_amount), 0)
  INTO v_total_debit, v_total_credit
  FROM journal_entry_lines jel
  INNER JOIN journal_entries je ON jel.journal_entry_id = je.id
  WHERE jel.account_id = p_account_id
    AND je.status = 'posted'
    AND je.entry_date >= COALESCE(p_period_start, '1900-01-01')
    AND je.entry_date <= p_period_end;
  
  RETURN v_total_debit - v_total_credit;
END;
$$ LANGUAGE plpgsql;

-- Function to get accounts by type with balances
CREATE OR REPLACE FUNCTION get_accounts_with_balances(
  p_company_id UUID,
  p_account_type VARCHAR,
  p_period_start DATE,
  p_period_end DATE
)
RETURNS TABLE (
  account_id UUID,
  account_code VARCHAR,
  account_name VARCHAR,
  account_subtype VARCHAR,
  balance NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    coa.id,
    coa.account_code,
    coa.account_name,
    coa.account_subtype,
    get_account_balance_for_period(coa.id, p_period_start, p_period_end) as balance
  FROM chart_of_accounts coa
  WHERE coa.company_id = p_company_id
    AND coa.account_type = p_account_type
    AND coa.is_active = true
  ORDER BY coa.account_code;
END;
$$ LANGUAGE plpgsql;

-- Function to mark schedule as run
CREATE OR REPLACE FUNCTION mark_schedule_run(
  p_schedule_id UUID,
  p_next_run TIMESTAMP WITH TIME ZONE
)
RETURNS VOID AS $$
BEGIN
  UPDATE report_schedules
  SET 
    last_run = NOW(),
    next_run = p_next_run,
    updated_at = NOW()
  WHERE id = p_schedule_id;
END;
$$ LANGUAGE plpgsql;

-- Comments
COMMENT ON TABLE report_schedules IS 'Stores scheduled financial report configurations';
COMMENT ON TABLE report_history IS 'Tracks history of generated financial reports';
COMMENT ON FUNCTION get_account_balance_for_period IS 'Calculates account balance for a specific period';
COMMENT ON FUNCTION get_accounts_with_balances IS 'Returns accounts with their balances for a period';
COMMENT ON FUNCTION mark_schedule_run IS 'Updates schedule after report generation';

