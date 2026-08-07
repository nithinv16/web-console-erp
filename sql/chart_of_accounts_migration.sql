-- Chart of Accounts Migration
-- This migration creates tables for financial accounting

-- Chart of Accounts table
CREATE TABLE IF NOT EXISTS chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  account_code VARCHAR(50) NOT NULL,
  account_name VARCHAR(255) NOT NULL,
  account_type VARCHAR(50) NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  account_subtype VARCHAR(100),
  parent_id UUID REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
  level INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_system_account BOOLEAN NOT NULL DEFAULT false,
  balance DECIMAL(15, 2) NOT NULL DEFAULT 0,
  debit_balance DECIMAL(15, 2) NOT NULL DEFAULT 0,
  credit_balance DECIMAL(15, 2) NOT NULL DEFAULT 0,
  description TEXT,
  tax_applicable BOOLEAN DEFAULT false,
  currency VARCHAR(3) DEFAULT 'INR',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, account_code)
);

-- Create indexes
CREATE INDEX idx_chart_of_accounts_company ON chart_of_accounts(company_id);
CREATE INDEX idx_chart_of_accounts_parent ON chart_of_accounts(parent_id);
CREATE INDEX idx_chart_of_accounts_type ON chart_of_accounts(account_type);
CREATE INDEX idx_chart_of_accounts_code ON chart_of_accounts(company_id, account_code);

-- Enable RLS
ALTER TABLE chart_of_accounts ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view accounts in their company"
  ON chart_of_accounts FOR SELECT
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::uuid
  );

CREATE POLICY "Users can insert accounts in their company"
  ON chart_of_accounts FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::uuid
  );

CREATE POLICY "Users can update accounts in their company"
  ON chart_of_accounts FOR UPDATE
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::uuid
  );

CREATE POLICY "Users can delete non-system accounts in their company"
  ON chart_of_accounts FOR DELETE
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::uuid
    AND is_system_account = false
  );

-- Function to update account balance
CREATE OR REPLACE FUNCTION update_account_balance(
  p_account_id UUID,
  p_debit_amount DECIMAL DEFAULT 0,
  p_credit_amount DECIMAL DEFAULT 0
)
RETURNS void AS $$
DECLARE
  v_account_type VARCHAR(50);
  v_balance_change DECIMAL;
BEGIN
  -- Get account type
  SELECT account_type INTO v_account_type
  FROM chart_of_accounts
  WHERE id = p_account_id;

  -- Update debit and credit balances
  UPDATE chart_of_accounts
  SET 
    debit_balance = debit_balance + p_debit_amount,
    credit_balance = credit_balance + p_credit_amount,
    updated_at = NOW()
  WHERE id = p_account_id;

  -- Calculate net balance based on account type
  -- Assets and Expenses: Debit increases, Credit decreases
  -- Liabilities, Equity, Revenue: Credit increases, Debit decreases
  IF v_account_type IN ('asset', 'expense') THEN
    v_balance_change := p_debit_amount - p_credit_amount;
  ELSE
    v_balance_change := p_credit_amount - p_debit_amount;
  END IF;

  -- Update balance
  UPDATE chart_of_accounts
  SET balance = balance + v_balance_change
  WHERE id = p_account_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get account hierarchy
CREATE OR REPLACE FUNCTION get_account_hierarchy(p_company_id UUID)
RETURNS TABLE (
  id UUID,
  account_code VARCHAR,
  account_name VARCHAR,
  account_type VARCHAR,
  parent_id UUID,
  level INTEGER,
  balance DECIMAL,
  is_active BOOLEAN,
  path TEXT
) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE account_tree AS (
    -- Base case: root accounts (no parent)
    SELECT 
      a.id,
      a.account_code,
      a.account_name,
      a.account_type,
      a.parent_id,
      a.level,
      a.balance,
      a.is_active,
      a.account_code::TEXT as path
    FROM chart_of_accounts a
    WHERE a.company_id = p_company_id
      AND a.parent_id IS NULL
    
    UNION ALL
    
    -- Recursive case: child accounts
    SELECT 
      a.id,
      a.account_code,
      a.account_name,
      a.account_type,
      a.parent_id,
      a.level,
      a.balance,
      a.is_active,
      (at.path || ' > ' || a.account_code)::TEXT
    FROM chart_of_accounts a
    INNER JOIN account_tree at ON a.parent_id = at.id
    WHERE a.company_id = p_company_id
  )
  SELECT * FROM account_tree
  ORDER BY path;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate total balance by account type
CREATE OR REPLACE FUNCTION get_account_type_balance(
  p_company_id UUID,
  p_account_type VARCHAR
)
RETURNS DECIMAL AS $$
DECLARE
  v_total DECIMAL;
BEGIN
  SELECT COALESCE(SUM(balance), 0) INTO v_total
  FROM chart_of_accounts
  WHERE company_id = p_company_id
    AND account_type = p_account_type
    AND is_active = true;
  
  RETURN v_total;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update parent account balances
CREATE OR REPLACE FUNCTION update_parent_account_balance()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_id UUID;
  v_balance_change DECIMAL;
BEGIN
  -- Calculate balance change
  IF TG_OP = 'UPDATE' THEN
    v_balance_change := NEW.balance - OLD.balance;
  ELSIF TG_OP = 'INSERT' THEN
    v_balance_change := NEW.balance;
  ELSIF TG_OP = 'DELETE' THEN
    v_balance_change := -OLD.balance;
  END IF;

  -- Update parent account if exists
  v_parent_id := COALESCE(NEW.parent_id, OLD.parent_id);
  
  IF v_parent_id IS NOT NULL THEN
    UPDATE chart_of_accounts
    SET 
      balance = balance + v_balance_change,
      updated_at = NOW()
    WHERE id = v_parent_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_parent_balance
AFTER INSERT OR UPDATE OR DELETE ON chart_of_accounts
FOR EACH ROW
EXECUTE FUNCTION update_parent_account_balance();

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_chart_of_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_chart_of_accounts_updated_at
BEFORE UPDATE ON chart_of_accounts
FOR EACH ROW
EXECUTE FUNCTION update_chart_of_accounts_updated_at();

-- Insert default account templates for Indian companies
-- These are system accounts that cannot be deleted
INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, level, is_system_account, description)
SELECT 
  c.id,
  '1000',
  'Assets',
  'asset',
  'root',
  0,
  true,
  'All asset accounts'
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM chart_of_accounts 
  WHERE company_id = c.id AND account_code = '1000'
);

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '1100',
  'Current Assets',
  'asset',
  'current',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '1000'),
  1,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '1110',
  'Cash and Bank',
  'asset',
  'current',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '1100'),
  2,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '1120',
  'Accounts Receivable',
  'asset',
  'current',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '1100'),
  2,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '1130',
  'Inventory',
  'asset',
  'current',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '1100'),
  2,
  true
FROM companies c;

-- Liabilities
INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, level, is_system_account)
SELECT 
  c.id,
  '2000',
  'Liabilities',
  'liability',
  'root',
  0,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '2100',
  'Current Liabilities',
  'liability',
  'current',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '2000'),
  1,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '2110',
  'Accounts Payable',
  'liability',
  'current',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '2100'),
  2,
  true
FROM companies c;

-- Equity
INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, level, is_system_account)
SELECT 
  c.id,
  '3000',
  'Equity',
  'equity',
  'root',
  0,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '3100',
  'Owner''s Equity',
  'equity',
  'capital',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '3000'),
  1,
  true
FROM companies c;

-- Revenue
INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, level, is_system_account)
SELECT 
  c.id,
  '4000',
  'Revenue',
  'revenue',
  'root',
  0,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '4100',
  'Sales Revenue',
  'revenue',
  'operating',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '4000'),
  1,
  true
FROM companies c;

-- Expenses
INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, level, is_system_account)
SELECT 
  c.id,
  '5000',
  'Expenses',
  'expense',
  'root',
  0,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '5100',
  'Cost of Goods Sold',
  'expense',
  'operating',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '5000'),
  1,
  true
FROM companies c;

INSERT INTO chart_of_accounts (company_id, account_code, account_name, account_type, account_subtype, parent_id, level, is_system_account)
SELECT 
  c.id,
  '5200',
  'Operating Expenses',
  'expense',
  'operating',
  (SELECT id FROM chart_of_accounts WHERE company_id = c.id AND account_code = '5000'),
  1,
  true
FROM companies c;

-- Add comment
COMMENT ON TABLE chart_of_accounts IS 'Stores the chart of accounts for financial accounting';
COMMENT ON COLUMN chart_of_accounts.account_type IS 'Type of account: asset, liability, equity, revenue, expense';
COMMENT ON COLUMN chart_of_accounts.is_system_account IS 'System accounts cannot be deleted';
COMMENT ON COLUMN chart_of_accounts.balance IS 'Current balance of the account';
