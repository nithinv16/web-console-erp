-- =====================================================
-- Sales Registers Migration
-- Separate B2B and B2C sales registers with GSTR-1 classification
-- Requirement: 2.10
-- =====================================================

-- Enable required extensions (if not already enabled)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- PART 1: B2B SALES REGISTER
-- =====================================================

-- B2B Sales Register View
-- Captures all B2B invoices with GSTR-1 classification
CREATE OR REPLACE VIEW v_b2b_sales_register AS
SELECT 
  i.id as invoice_id,
  i.company_id,
  i.invoice_number,
  i.invoice_date,
  i.invoice_type,
  i.status,
  
  -- Customer details
  c.id as customer_id,
  c.name as customer_name,
  c.gstin as customer_gstin,
  c.address->>'state' as customer_state,
  c.address->>'pincode' as customer_pincode,
  c.customer_type,
  
  -- B2B metadata
  b2b.customer_gstin as invoice_gstin,
  b2b.place_of_supply,
  
  -- Invoice amounts
  i.subtotal,
  i.tax_amount,
  i.discount_amount,
  i.total_amount,
  i.paid_amount,
  i.balance_amount,
  
  -- Tax breakup (calculated based on place of supply)
  CASE 
    WHEN b2b.place_of_supply = (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN i.tax_amount / 2
    ELSE 0
  END as cgst_amount,
  
  CASE 
    WHEN b2b.place_of_supply = (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN i.tax_amount / 2
    ELSE 0
  END as sgst_amount,
  
  CASE 
    WHEN b2b.place_of_supply != (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN i.tax_amount
    ELSE 0
  END as igst_amount,
  
  0 as cess_amount, -- To be calculated based on HSN codes
  
  -- GSTR-1 classification
  CASE 
    WHEN b2b.place_of_supply = (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN 'B2B_INTRASTATE'
    ELSE 'B2B_INTERSTATE'
  END as gstr1_classification,
  
  -- Supply type
  CASE 
    WHEN b2b.place_of_supply = (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN 'INTRASTATE'
    ELSE 'INTERSTATE'
  END as supply_type,
  
  -- E-invoice details
  CASE 
    WHEN i.total_amount >= 1000000 THEN true -- ₹10 lakh threshold
    ELSE false
  END as einvoice_required,
  
  -- E-waybill details
  CASE 
    WHEN i.total_amount >= 50000 THEN true -- ₹50,000 threshold
    ELSE false
  END as ewaybill_required,
  
  -- Payment details
  i.due_date,
  i.payment_date,
  CASE 
    WHEN i.due_date < CURRENT_DATE AND i.status != 'paid' THEN 
      CURRENT_DATE - i.due_date
    ELSE 0
  END as days_overdue,
  
  -- Metadata
  i.created_at,
  i.updated_at,
  i.created_by

FROM invoices i
INNER JOIN customers c ON i.customer_id = c.id
INNER JOIN b2c_invoice_metadata b2b ON i.id = b2b.invoice_id
WHERE i.invoice_type = 'sales'
  AND c.customer_type = 'B2B'
  AND i.status != 'cancelled';

-- =====================================================
-- PART 2: B2C SALES REGISTER
-- =====================================================

-- B2C Sales Register View
-- Captures all B2C invoices with simplified classification
CREATE OR REPLACE VIEW v_b2c_sales_register AS
SELECT 
  i.id as invoice_id,
  i.company_id,
  i.invoice_number,
  i.invoice_date,
  i.invoice_type,
  i.status,
  
  -- Customer details
  c.id as customer_id,
  c.name as customer_name,
  c.gstin as customer_gstin,
  c.address->>'state' as customer_state,
  c.address->>'pincode' as customer_pincode,
  c.customer_type,
  
  -- B2C metadata
  b2c.customer_gstin as invoice_gstin,
  b2c.payment_method,
  b2c.receipt_generated,
  b2c.receipt_number,
  
  -- Invoice amounts
  i.subtotal,
  i.tax_amount,
  i.discount_amount,
  i.total_amount,
  i.paid_amount,
  i.balance_amount,
  
  -- Tax breakup (simplified for B2C)
  CASE 
    WHEN c.address->>'state' = (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN i.tax_amount / 2
    ELSE 0
  END as cgst_amount,
  
  CASE 
    WHEN c.address->>'state' = (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN i.tax_amount / 2
    ELSE 0
  END as sgst_amount,
  
  CASE 
    WHEN c.address->>'state' != (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN i.tax_amount
    ELSE 0
  END as igst_amount,
  
  0 as cess_amount,
  
  -- GSTR-1 classification for B2C
  CASE 
    WHEN b2c.customer_gstin IS NOT NULL THEN 'B2C_WITH_GSTIN'
    WHEN i.total_amount >= 250000 THEN 'B2C_LARGE' -- ₹2.5 lakh threshold
    ELSE 'B2C_SMALL'
  END as gstr1_classification,
  
  -- Supply type
  CASE 
    WHEN c.address->>'state' = (
      SELECT address->>'state' 
      FROM companies 
      WHERE id = i.company_id
    ) THEN 'INTRASTATE'
    ELSE 'INTERSTATE'
  END as supply_type,
  
  -- E-invoice not required for B2C below threshold
  false as einvoice_required,
  
  -- E-waybill details
  CASE 
    WHEN i.total_amount >= 50000 THEN true
    ELSE false
  END as ewaybill_required,
  
  -- Payment details
  i.due_date,
  i.payment_date,
  
  -- Metadata
  i.created_at,
  i.updated_at,
  i.created_by

FROM invoices i
INNER JOIN customers c ON i.customer_id = c.id
INNER JOIN b2c_invoice_metadata b2c ON i.id = b2c.invoice_id
WHERE i.invoice_type = 'sales'
  AND c.customer_type = 'B2C'
  AND i.status != 'cancelled';

-- =====================================================
-- PART 3: COMBINED SALES REGISTER
-- =====================================================

-- Combined Sales Register View
-- Union of B2B and B2C registers for comprehensive reporting
CREATE OR REPLACE VIEW v_sales_register AS
SELECT 
  invoice_id,
  company_id,
  invoice_number,
  invoice_date,
  invoice_type,
  status,
  customer_id,
  customer_name,
  customer_gstin,
  customer_state,
  customer_pincode,
  customer_type,
  subtotal,
  tax_amount,
  discount_amount,
  total_amount,
  paid_amount,
  balance_amount,
  cgst_amount,
  sgst_amount,
  igst_amount,
  cess_amount,
  gstr1_classification,
  supply_type,
  einvoice_required,
  ewaybill_required,
  due_date,
  payment_date,
  created_at,
  updated_at,
  created_by,
  NULL::integer as days_overdue,
  NULL::varchar as payment_method,
  NULL::boolean as receipt_generated,
  NULL::varchar as receipt_number
FROM v_b2b_sales_register

UNION ALL

SELECT 
  invoice_id,
  company_id,
  invoice_number,
  invoice_date,
  invoice_type,
  status,
  customer_id,
  customer_name,
  customer_gstin,
  customer_state,
  customer_pincode,
  customer_type,
  subtotal,
  tax_amount,
  discount_amount,
  total_amount,
  paid_amount,
  balance_amount,
  cgst_amount,
  sgst_amount,
  igst_amount,
  cess_amount,
  gstr1_classification,
  supply_type,
  einvoice_required,
  ewaybill_required,
  due_date,
  payment_date,
  created_at,
  updated_at,
  created_by,
  NULL::integer as days_overdue,
  payment_method,
  receipt_generated,
  receipt_number
FROM v_b2c_sales_register;

-- =====================================================
-- PART 4: GSTR-1 SUMMARY VIEWS
-- =====================================================

-- GSTR-1 B2B Summary (Table 4A, 4B, 4C, 6B, 6C)
CREATE OR REPLACE VIEW v_gstr1_b2b_summary AS
SELECT 
  company_id,
  DATE_TRUNC('month', invoice_date) as tax_period,
  gstr1_classification,
  supply_type,
  COUNT(*) as invoice_count,
  SUM(subtotal) as taxable_value,
  SUM(cgst_amount) as total_cgst,
  SUM(sgst_amount) as total_sgst,
  SUM(igst_amount) as total_igst,
  SUM(cess_amount) as total_cess,
  SUM(total_amount) as total_invoice_value
FROM v_b2b_sales_register
GROUP BY company_id, DATE_TRUNC('month', invoice_date), gstr1_classification, supply_type;

-- GSTR-1 B2C Summary (Table 7)
CREATE OR REPLACE VIEW v_gstr1_b2c_summary AS
SELECT 
  company_id,
  DATE_TRUNC('month', invoice_date) as tax_period,
  gstr1_classification,
  supply_type,
  customer_state,
  COUNT(*) as invoice_count,
  SUM(subtotal) as taxable_value,
  SUM(cgst_amount) as total_cgst,
  SUM(sgst_amount) as total_sgst,
  SUM(igst_amount) as total_igst,
  SUM(cess_amount) as total_cess,
  SUM(total_amount) as total_invoice_value
FROM v_b2c_sales_register
GROUP BY company_id, DATE_TRUNC('month', invoice_date), gstr1_classification, supply_type, customer_state;

-- GSTR-1 HSN Summary (Table 12)
CREATE OR REPLACE VIEW v_gstr1_hsn_summary AS
SELECT 
  i.company_id,
  DATE_TRUNC('month', i.invoice_date) as tax_period,
  p.hsn_code,
  p.description as hsn_description,
  SUM(ii.quantity) as total_quantity,
  p.unit_of_measure as uqc,
  SUM(ii.total_amount - ii.tax_amount) as taxable_value,
  AVG(ii.tax_rate) as tax_rate,
  SUM(ii.tax_amount) as total_tax
FROM invoices i
INNER JOIN invoice_items ii ON i.id = ii.invoice_id
INNER JOIN erp_products p ON ii.product_id = p.id
INNER JOIN customers c ON i.customer_id = c.id
WHERE i.invoice_type = 'sales'
  AND i.status != 'cancelled'
  AND p.hsn_code IS NOT NULL
GROUP BY i.company_id, DATE_TRUNC('month', i.invoice_date), p.hsn_code, p.description, p.unit_of_measure;

-- =====================================================
-- PART 5: INDEXES FOR PERFORMANCE
-- =====================================================

-- Indexes on invoices for sales register queries
CREATE INDEX IF NOT EXISTS idx_invoices_sales_register 
  ON invoices(company_id, invoice_type, invoice_date DESC, status)
  WHERE invoice_type = 'sales' AND status != 'cancelled';

CREATE INDEX IF NOT EXISTS idx_invoices_customer_type 
  ON invoices(customer_id, invoice_date DESC)
  WHERE invoice_type = 'sales';

-- Indexes on customers for register joins
CREATE INDEX IF NOT EXISTS idx_customers_type_gstin 
  ON customers(customer_type, gstin)
  WHERE customer_type IN ('B2B', 'B2C');

-- Indexes on invoice items for HSN summary
CREATE INDEX IF NOT EXISTS idx_invoice_items_hsn 
  ON invoice_items(invoice_id, product_id);

-- =====================================================
-- PART 6: HELPER FUNCTIONS
-- =====================================================

-- Function to get B2B sales register for a period
CREATE OR REPLACE FUNCTION get_b2b_sales_register(
  p_company_id UUID,
  p_from_date DATE,
  p_to_date DATE
)
RETURNS TABLE (
  invoice_id UUID,
  invoice_number VARCHAR,
  invoice_date DATE,
  customer_name VARCHAR,
  customer_gstin VARCHAR,
  place_of_supply VARCHAR,
  subtotal DECIMAL,
  cgst_amount DECIMAL,
  sgst_amount DECIMAL,
  igst_amount DECIMAL,
  total_amount DECIMAL,
  gstr1_classification VARCHAR,
  supply_type VARCHAR
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    r.invoice_id,
    r.invoice_number,
    r.invoice_date,
    r.customer_name,
    r.customer_gstin,
    r.place_of_supply,
    r.subtotal,
    r.cgst_amount,
    r.sgst_amount,
    r.igst_amount,
    r.total_amount,
    r.gstr1_classification,
    r.supply_type
  FROM v_b2b_sales_register r
  WHERE r.company_id = p_company_id
    AND r.invoice_date >= p_from_date
    AND r.invoice_date <= p_to_date
  ORDER BY r.invoice_date DESC, r.invoice_number;
END;
$$ LANGUAGE plpgsql;

-- Function to get B2C sales register for a period
CREATE OR REPLACE FUNCTION get_b2c_sales_register(
  p_company_id UUID,
  p_from_date DATE,
  p_to_date DATE
)
RETURNS TABLE (
  invoice_id UUID,
  invoice_number VARCHAR,
  invoice_date DATE,
  customer_name VARCHAR,
  payment_method VARCHAR,
  subtotal DECIMAL,
  cgst_amount DECIMAL,
  sgst_amount DECIMAL,
  igst_amount DECIMAL,
  total_amount DECIMAL,
  gstr1_classification VARCHAR,
  receipt_number VARCHAR
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    r.invoice_id,
    r.invoice_number,
    r.invoice_date,
    r.customer_name,
    r.payment_method,
    r.subtotal,
    r.cgst_amount,
    r.sgst_amount,
    r.igst_amount,
    r.total_amount,
    r.gstr1_classification,
    r.receipt_number
  FROM v_b2c_sales_register r
  WHERE r.company_id = p_company_id
    AND r.invoice_date >= p_from_date
    AND r.invoice_date <= p_to_date
  ORDER BY r.invoice_date DESC, r.invoice_number;
END;
$$ LANGUAGE plpgsql;

-- Function to get GSTR-1 summary for a tax period
CREATE OR REPLACE FUNCTION get_gstr1_summary(
  p_company_id UUID,
  p_tax_period DATE -- First day of the month
)
RETURNS TABLE (
  section VARCHAR,
  classification VARCHAR,
  invoice_count BIGINT,
  taxable_value DECIMAL,
  cgst DECIMAL,
  sgst DECIMAL,
  igst DECIMAL,
  cess DECIMAL,
  total_value DECIMAL
) AS $$
BEGIN
  -- B2B Summary
  RETURN QUERY
  SELECT 
    'B2B'::VARCHAR as section,
    gstr1_classification as classification,
    invoice_count,
    taxable_value,
    total_cgst as cgst,
    total_sgst as sgst,
    total_igst as igst,
    total_cess as cess,
    total_invoice_value as total_value
  FROM v_gstr1_b2b_summary
  WHERE company_id = p_company_id
    AND tax_period = p_tax_period;
  
  -- B2C Summary
  RETURN QUERY
  SELECT 
    'B2C'::VARCHAR as section,
    gstr1_classification as classification,
    invoice_count,
    taxable_value,
    total_cgst as cgst,
    total_sgst as sgst,
    total_igst as igst,
    total_cess as cess,
    total_invoice_value as total_value
  FROM v_gstr1_b2c_summary
  WHERE company_id = p_company_id
    AND tax_period = p_tax_period;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PART 7: COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON VIEW v_b2b_sales_register IS 'B2B sales register with GSTR-1 classification for business-to-business transactions';
COMMENT ON VIEW v_b2c_sales_register IS 'B2C sales register with GSTR-1 classification for business-to-consumer transactions';
COMMENT ON VIEW v_sales_register IS 'Combined sales register for all transactions with automatic B2B/B2C classification';
COMMENT ON VIEW v_gstr1_b2b_summary IS 'GSTR-1 B2B summary for tax filing (Tables 4A, 4B, 4C, 6B, 6C)';
COMMENT ON VIEW v_gstr1_b2c_summary IS 'GSTR-1 B2C summary for tax filing (Table 7)';
COMMENT ON VIEW v_gstr1_hsn_summary IS 'GSTR-1 HSN-wise summary for tax filing (Table 12)';

COMMENT ON FUNCTION get_b2b_sales_register IS 'Retrieves B2B sales register for a specific company and date range';
COMMENT ON FUNCTION get_b2c_sales_register IS 'Retrieves B2C sales register for a specific company and date range';
COMMENT ON FUNCTION get_gstr1_summary IS 'Generates GSTR-1 summary for a specific tax period';

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
