-- ============================================================================
-- Tax Management Migration
-- ============================================================================
-- This migration creates tables and functions for comprehensive GST tax management
-- including tax rates, HSN codes, tax transactions, and GST reports.
--
-- Requirements: 8.8, 17.6
-- ============================================================================

-- Drop existing tables if they exist (for clean migration)
DROP TABLE IF EXISTS tax_reconciliation CASCADE;
DROP TABLE IF EXISTS tax_transactions CASCADE;
DROP TABLE IF EXISTS hsn_codes CASCADE;
DROP TABLE IF EXISTS tax_rates CASCADE;

-- ============================================================================
-- Tax Rates Table
-- ============================================================================
-- Stores GST tax rate configurations for different tax types and slabs
CREATE TABLE tax_rates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tax_name VARCHAR(100) NOT NULL,
  tax_type VARCHAR(50) NOT NULL, -- 'GST', 'CGST', 'SGST', 'IGST', 'CESS'
  rate DECIMAL(5, 2) NOT NULL CHECK (rate >= 0 AND rate <= 100),
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  effective_from DATE NOT NULL,
  effective_to DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_tax_rate UNIQUE (company_id, tax_name, effective_from)
);

CREATE INDEX idx_tax_rates_company ON tax_rates(company_id);
CREATE INDEX idx_tax_rates_active ON tax_rates(company_id, is_active);
CREATE INDEX idx_tax_rates_effective ON tax_rates(company_id, effective_from, effective_to);

-- ============================================================================
-- HSN Codes Table
-- ============================================================================
-- Stores Harmonized System of Nomenclature (HSN) codes for products
CREATE TABLE hsn_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  hsn_code VARCHAR(20) NOT NULL,
  description TEXT NOT NULL,
  tax_rate_id UUID REFERENCES tax_rates(id),
  default_gst_rate DECIMAL(5, 2),
  category VARCHAR(100),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_hsn_code UNIQUE (company_id, hsn_code)
);

CREATE INDEX idx_hsn_codes_company ON hsn_codes(company_id);
CREATE INDEX idx_hsn_codes_code ON hsn_codes(hsn_code);
CREATE INDEX idx_hsn_codes_active ON hsn_codes(company_id, is_active);

-- ============================================================================
-- Tax Transactions Table
-- ============================================================================
-- Records all tax transactions for invoices, purchases, and other taxable events
CREATE TABLE tax_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  transaction_date DATE NOT NULL,
  transaction_type VARCHAR(50) NOT NULL, -- 'sales', 'purchase', 'credit_note', 'debit_note'
  reference_type VARCHAR(50) NOT NULL, -- 'invoice', 'purchase_order', 'sales_order'
  reference_id UUID NOT NULL,
  reference_number VARCHAR(100),
  party_id UUID, -- customer_id or supplier_id
  party_name VARCHAR(255),
  party_gst_number VARCHAR(20),
  party_state VARCHAR(100),
  place_of_supply VARCHAR(100),
  taxable_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
  cgst_rate DECIMAL(5, 2) DEFAULT 0,
  cgst_amount DECIMAL(15, 2) DEFAULT 0,
  sgst_rate DECIMAL(5, 2) DEFAULT 0,
  sgst_amount DECIMAL(15, 2) DEFAULT 0,
  igst_rate DECIMAL(5, 2) DEFAULT 0,
  igst_amount DECIMAL(15, 2) DEFAULT 0,
  cess_rate DECIMAL(5, 2) DEFAULT 0,
  cess_amount DECIMAL(15, 2) DEFAULT 0,
  total_tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
  hsn_code VARCHAR(20),
  is_reverse_charge BOOLEAN DEFAULT false,
  is_export BOOLEAN DEFAULT false,
  is_sez BOOLEAN DEFAULT false,
  gst_return_period VARCHAR(20), -- 'YYYY-MM' format
  is_filed BOOLEAN DEFAULT false,
  filed_at TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_tax_transactions_company ON tax_transactions(company_id);
CREATE INDEX idx_tax_transactions_date ON tax_transactions(company_id, transaction_date);
CREATE INDEX idx_tax_transactions_type ON tax_transactions(company_id, transaction_type);
CREATE INDEX idx_tax_transactions_reference ON tax_transactions(reference_type, reference_id);
CREATE INDEX idx_tax_transactions_party ON tax_transactions(party_id);
CREATE INDEX idx_tax_transactions_period ON tax_transactions(company_id, gst_return_period);
CREATE INDEX idx_tax_transactions_filed ON tax_transactions(company_id, is_filed);

-- ============================================================================
-- Tax Reconciliation Table
-- ============================================================================
-- Tracks tax reconciliation between books and GST returns
CREATE TABLE tax_reconciliation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  reconciliation_period VARCHAR(20) NOT NULL, -- 'YYYY-MM' format
  reconciliation_date DATE NOT NULL,
  book_sales_taxable DECIMAL(15, 2) DEFAULT 0,
  book_sales_cgst DECIMAL(15, 2) DEFAULT 0,
  book_sales_sgst DECIMAL(15, 2) DEFAULT 0,
  book_sales_igst DECIMAL(15, 2) DEFAULT 0,
  book_purchase_taxable DECIMAL(15, 2) DEFAULT 0,
  book_purchase_cgst DECIMAL(15, 2) DEFAULT 0,
  book_purchase_sgst DECIMAL(15, 2) DEFAULT 0,
  book_purchase_igst DECIMAL(15, 2) DEFAULT 0,
  gstr1_sales_taxable DECIMAL(15, 2) DEFAULT 0,
  gstr1_sales_cgst DECIMAL(15, 2) DEFAULT 0,
  gstr1_sales_sgst DECIMAL(15, 2) DEFAULT 0,
  gstr1_sales_igst DECIMAL(15, 2) DEFAULT 0,
  gstr3b_purchase_taxable DECIMAL(15, 2) DEFAULT 0,
  gstr3b_purchase_cgst DECIMAL(15, 2) DEFAULT 0,
  gstr3b_purchase_sgst DECIMAL(15, 2) DEFAULT 0,
  gstr3b_purchase_igst DECIMAL(15, 2) DEFAULT 0,
  variance_sales_taxable DECIMAL(15, 2) DEFAULT 0,
  variance_sales_tax DECIMAL(15, 2) DEFAULT 0,
  variance_purchase_taxable DECIMAL(15, 2) DEFAULT 0,
  variance_purchase_tax DECIMAL(15, 2) DEFAULT 0,
  status VARCHAR(50) DEFAULT 'draft', -- 'draft', 'reconciled', 'filed'
  reconciled_by UUID REFERENCES auth.users(id),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_reconciliation_period UNIQUE (company_id, reconciliation_period)
);

CREATE INDEX idx_tax_reconciliation_company ON tax_reconciliation(company_id);
CREATE INDEX idx_tax_reconciliation_period ON tax_reconciliation(company_id, reconciliation_period);
CREATE INDEX idx_tax_reconciliation_status ON tax_reconciliation(company_id, status);

-- ============================================================================
-- Functions
-- ============================================================================

-- Function to calculate GST components based on tax rate and amount
CREATE OR REPLACE FUNCTION calculate_gst_components(
  p_taxable_amount DECIMAL,
  p_gst_rate DECIMAL,
  p_is_intrastate BOOLEAN
)
RETURNS TABLE (
  cgst_rate DECIMAL,
  cgst_amount DECIMAL,
  sgst_rate DECIMAL,
  sgst_amount DECIMAL,
  igst_rate DECIMAL,
  igst_amount DECIMAL,
  total_tax DECIMAL
) AS $$
BEGIN
  IF p_is_intrastate THEN
    -- Intrastate: CGST + SGST
    RETURN QUERY SELECT
      (p_gst_rate / 2)::DECIMAL AS cgst_rate,
      ROUND((p_taxable_amount * p_gst_rate / 200), 2)::DECIMAL AS cgst_amount,
      (p_gst_rate / 2)::DECIMAL AS sgst_rate,
      ROUND((p_taxable_amount * p_gst_rate / 200), 2)::DECIMAL AS sgst_amount,
      0::DECIMAL AS igst_rate,
      0::DECIMAL AS igst_amount,
      ROUND((p_taxable_amount * p_gst_rate / 100), 2)::DECIMAL AS total_tax;
  ELSE
    -- Interstate: IGST
    RETURN QUERY SELECT
      0::DECIMAL AS cgst_rate,
      0::DECIMAL AS cgst_amount,
      0::DECIMAL AS sgst_rate,
      0::DECIMAL AS sgst_amount,
      p_gst_rate::DECIMAL AS igst_rate,
      ROUND((p_taxable_amount * p_gst_rate / 100), 2)::DECIMAL AS igst_amount,
      ROUND((p_taxable_amount * p_gst_rate / 100), 2)::DECIMAL AS total_tax;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to get active tax rate for a date
CREATE OR REPLACE FUNCTION get_active_tax_rate(
  p_company_id UUID,
  p_tax_name VARCHAR,
  p_date DATE
)
RETURNS DECIMAL AS $$
DECLARE
  v_rate DECIMAL;
BEGIN
  SELECT rate INTO v_rate
  FROM tax_rates
  WHERE company_id = p_company_id
    AND tax_name = p_tax_name
    AND is_active = true
    AND effective_from <= p_date
    AND (effective_to IS NULL OR effective_to >= p_date)
  ORDER BY effective_from DESC
  LIMIT 1;
  
  RETURN COALESCE(v_rate, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to get tax summary for a period
CREATE OR REPLACE FUNCTION get_tax_summary(
  p_company_id UUID,
  p_from_date DATE,
  p_to_date DATE,
  p_transaction_type VARCHAR DEFAULT NULL
)
RETURNS TABLE (
  transaction_type VARCHAR,
  total_taxable_amount DECIMAL,
  total_cgst DECIMAL,
  total_sgst DECIMAL,
  total_igst DECIMAL,
  total_cess DECIMAL,
  total_tax DECIMAL,
  transaction_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    tt.transaction_type,
    SUM(tt.taxable_amount)::DECIMAL AS total_taxable_amount,
    SUM(tt.cgst_amount)::DECIMAL AS total_cgst,
    SUM(tt.sgst_amount)::DECIMAL AS total_sgst,
    SUM(tt.igst_amount)::DECIMAL AS total_igst,
    SUM(tt.cess_amount)::DECIMAL AS total_cess,
    SUM(tt.total_tax_amount)::DECIMAL AS total_tax,
    COUNT(*)::BIGINT AS transaction_count
  FROM tax_transactions tt
  WHERE tt.company_id = p_company_id
    AND tt.transaction_date BETWEEN p_from_date AND p_to_date
    AND (p_transaction_type IS NULL OR tt.transaction_type = p_transaction_type)
  GROUP BY tt.transaction_type;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE hsn_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_reconciliation ENABLE ROW LEVEL SECURITY;

-- Tax Rates Policies
CREATE POLICY tax_rates_select_policy ON tax_rates
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY tax_rates_insert_policy ON tax_rates
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY tax_rates_update_policy ON tax_rates
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY tax_rates_delete_policy ON tax_rates
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- HSN Codes Policies
CREATE POLICY hsn_codes_select_policy ON hsn_codes
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY hsn_codes_insert_policy ON hsn_codes
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY hsn_codes_update_policy ON hsn_codes
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY hsn_codes_delete_policy ON hsn_codes
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Tax Transactions Policies
CREATE POLICY tax_transactions_select_policy ON tax_transactions
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY tax_transactions_insert_policy ON tax_transactions
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY tax_transactions_update_policy ON tax_transactions
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Tax Reconciliation Policies
CREATE POLICY tax_reconciliation_select_policy ON tax_reconciliation
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY tax_reconciliation_insert_policy ON tax_reconciliation
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY tax_reconciliation_update_policy ON tax_reconciliation
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- ============================================================================
-- Triggers
-- ============================================================================

-- Update timestamp trigger for tax_rates
CREATE TRIGGER update_tax_rates_updated_at
  BEFORE UPDATE ON tax_rates
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Update timestamp trigger for hsn_codes
CREATE TRIGGER update_hsn_codes_updated_at
  BEFORE UPDATE ON hsn_codes
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Update timestamp trigger for tax_transactions
CREATE TRIGGER update_tax_transactions_updated_at
  BEFORE UPDATE ON tax_transactions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Update timestamp trigger for tax_reconciliation
CREATE TRIGGER update_tax_reconciliation_updated_at
  BEFORE UPDATE ON tax_reconciliation
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Sample Data (Optional - for testing)
-- ============================================================================

-- Insert default GST rates (can be customized per company)
-- These are standard Indian GST rates as of 2024
COMMENT ON TABLE tax_rates IS 'Stores GST tax rate configurations';
COMMENT ON TABLE hsn_codes IS 'Stores HSN codes for product classification';
COMMENT ON TABLE tax_transactions IS 'Records all tax transactions for GST compliance';
COMMENT ON TABLE tax_reconciliation IS 'Tracks tax reconciliation between books and GST returns';

-- ============================================================================
-- End of Migration
-- ============================================================================
