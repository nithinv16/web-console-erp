-- =====================================================
-- Production Readiness Migration
-- Integrates with existing Supabase schema
-- =====================================================

-- Enable required extensions (if not already enabled)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For fuzzy text matching

-- =====================================================
-- PART 1: CUSTOMER-SPECIFIC PRICING
-- =====================================================

-- Extend customers table
ALTER TABLE customers ADD COLUMN IF NOT EXISTS customer_type VARCHAR(10) 
  CHECK (customer_type IN ('B2B', 'B2C')) DEFAULT 'B2B';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS price_list_id UUID;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_days INTEGER DEFAULT 30;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_limit_currency VARCHAR(3) DEFAULT 'INR';

-- Price lists table
CREATE TABLE IF NOT EXISTS price_lists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_default BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, name)
);

-- Product prices per price list
CREATE TABLE IF NOT EXISTS product_prices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  price_list_id UUID NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
  price DECIMAL(15,2) NOT NULL,
  min_quantity INTEGER DEFAULT 1,
  max_quantity INTEGER,
  effective_from DATE DEFAULT CURRENT_DATE,
  effective_to DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(product_id, price_list_id, min_quantity)
);


-- Schemes table
CREATE TABLE IF NOT EXISTS schemes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  scheme_type VARCHAR(50) CHECK (scheme_type IN ('flat_discount', 'percentage', 'buy_x_get_y', 'volume_slab', 'value_slab')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  priority INTEGER DEFAULT 1,
  can_stack BOOLEAN DEFAULT false,
  rules JSONB NOT NULL DEFAULT '{}',
  applicable_products JSONB DEFAULT '[]',
  applicable_customers JSONB DEFAULT '[]',
  applicable_customer_types JSONB DEFAULT '[]',
  budget_limit DECIMAL(15,2),
  budget_used DECIMAL(15,2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, code)
);

-- Scheme utilization tracking
CREATE TABLE IF NOT EXISTS scheme_utilization (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  scheme_id UUID NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  sales_order_id UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES customers(id),
  discount_amount DECIMAL(15,2) NOT NULL,
  quantity_sold INTEGER,
  revenue_impact DECIMAL(15,2),
  margin_impact DECIMAL(15,2),
  applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for pricing
CREATE INDEX IF NOT EXISTS idx_price_lists_company ON price_lists(company_id);
CREATE INDEX IF NOT EXISTS idx_price_lists_active ON price_lists(is_active, effective_from, effective_to);
CREATE INDEX IF NOT EXISTS idx_product_prices_product ON product_prices(product_id);
CREATE INDEX IF NOT EXISTS idx_product_prices_price_list ON product_prices(price_list_id);
CREATE INDEX IF NOT EXISTS idx_product_prices_company ON product_prices(company_id);
CREATE INDEX IF NOT EXISTS idx_schemes_company ON schemes(company_id);
CREATE INDEX IF NOT EXISTS idx_schemes_active ON schemes(is_active, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_scheme_utilization_scheme ON scheme_utilization(scheme_id);
CREATE INDEX IF NOT EXISTS idx_scheme_utilization_customer ON scheme_utilization(customer_id);

-- Add foreign key for price_list_id
ALTER TABLE customers ADD CONSTRAINT fk_customers_price_list 
  FOREIGN KEY (price_list_id) REFERENCES price_lists(id) ON DELETE SET NULL;

-- =====================================================
-- PART 2: STATE-WISE TAX RULES
-- =====================================================

-- State tax rules master table
CREATE TABLE IF NOT EXISTS state_tax_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  state_code VARCHAR(10) NOT NULL UNIQUE,
  state_name VARCHAR(255) NOT NULL,
  country_code VARCHAR(3) DEFAULT 'IN',
  cgst_applicable BOOLEAN DEFAULT true,
  sgst_applicable BOOLEAN DEFAULT true,
  igst_applicable BOOLEAN DEFAULT true,
  cess_applicable BOOLEAN DEFAULT false,
  cess_rate DECIMAL(5,2) DEFAULT 0,
  special_rules JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- HSN tax rates table
CREATE TABLE IF NOT EXISTS hsn_tax_rates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  hsn_code VARCHAR(20) NOT NULL,
  description TEXT,
  cgst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  sgst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  igst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  cess_rate DECIMAL(5,2) DEFAULT 0,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(hsn_code, effective_from)
);

-- Indexes for tax rules
CREATE INDEX IF NOT EXISTS idx_state_tax_rules_state_code ON state_tax_rules(state_code);
CREATE INDEX IF NOT EXISTS idx_state_tax_rules_active ON state_tax_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_hsn_tax_rates_hsn_code ON hsn_tax_rates(hsn_code);
CREATE INDEX IF NOT EXISTS idx_hsn_tax_rates_active ON hsn_tax_rates(is_active, effective_from, effective_to);

-- Insert Indian states/UTs
INSERT INTO state_tax_rules (state_code, state_name, cess_applicable, cess_rate, special_rules) VALUES
  ('AN', 'Andaman and Nicobar Islands', false, 0, '{}'),
  ('AP', 'Andhra Pradesh', false, 0, '{}'),
  ('AR', 'Arunachal Pradesh', false, 0, '{}'),
  ('AS', 'Assam', false, 0, '{}'),
  ('BR', 'Bihar', false, 0, '{}'),
  ('CH', 'Chandigarh', false, 0, '{}'),
  ('CT', 'Chhattisgarh', false, 0, '{}'),
  ('DN', 'Dadra and Nagar Haveli and Daman and Diu', false, 0, '{}'),
  ('DL', 'Delhi', false, 0, '{}'),
  ('GA', 'Goa', false, 0, '{}'),
  ('GJ', 'Gujarat', false, 0, '{}'),
  ('HR', 'Haryana', false, 0, '{}'),
  ('HP', 'Himachal Pradesh', false, 0, '{}'),
  ('JK', 'Jammu and Kashmir', false, 0, '{"special_status": true}'),
  ('JH', 'Jharkhand', false, 0, '{}'),
  ('KA', 'Karnataka', false, 0, '{}'),
  ('KL', 'Kerala', true, 1.0, '{"flood_cess": true}'),
  ('LA', 'Ladakh', false, 0, '{"special_status": true}'),
  ('LD', 'Lakshadweep', false, 0, '{}'),
  ('MP', 'Madhya Pradesh', false, 0, '{}'),
  ('MH', 'Maharashtra', false, 0, '{}'),
  ('MN', 'Manipur', false, 0, '{}'),
  ('ML', 'Meghalaya', false, 0, '{}'),
  ('MZ', 'Mizoram', false, 0, '{}'),
  ('NL', 'Nagaland', false, 0, '{}'),
  ('OR', 'Odisha', false, 0, '{}'),
  ('PY', 'Puducherry', false, 0, '{}'),
  ('PB', 'Punjab', false, 0, '{}'),
  ('RJ', 'Rajasthan', false, 0, '{}'),
  ('SK', 'Sikkim', false, 0, '{}'),
  ('TN', 'Tamil Nadu', false, 0, '{}'),
  ('TG', 'Telangana', false, 0, '{}'),
  ('TR', 'Tripura', false, 0, '{}'),
  ('UP', 'Uttar Pradesh', false, 0, '{}'),
  ('UT', 'Uttarakhand', false, 0, '{}'),
  ('WB', 'West Bengal', false, 0, '{}')
ON CONFLICT (state_code) DO NOTHING;

-- Insert common HSN tax rates (sample data - should be updated with actual rates)
INSERT INTO hsn_tax_rates (hsn_code, description, cgst_rate, sgst_rate, igst_rate, cess_rate) VALUES
  ('0000', 'Unclassified', 0, 0, 0, 0),
  ('1001', 'Wheat and meslin', 0, 0, 0, 0),
  ('1006', 'Rice', 0, 0, 0, 0),
  ('2201', 'Waters, including natural or artificial mineral waters', 9, 9, 18, 0),
  ('2202', 'Waters, including mineral waters and aerated waters', 9, 9, 18, 0),
  ('3004', 'Medicaments', 6, 6, 12, 0),
  ('6403', 'Footwear', 9, 9, 18, 0),
  ('8471', 'Automatic data processing machines', 9, 9, 18, 0),
  ('8517', 'Telephone sets, including smartphones', 9, 9, 18, 0),
  ('8703', 'Motor cars and other motor vehicles', 14, 14, 28, 0),
  ('9403', 'Other furniture and parts thereof', 9, 9, 18, 0)
ON CONFLICT (hsn_code, effective_from) DO NOTHING;


-- =====================================================
-- PART 3: PERFORMANCE INDEXES
-- =====================================================

-- Additional indexes for frequently queried fields
CREATE INDEX IF NOT EXISTS idx_customers_company_type ON customers(company_id, customer_type);
CREATE INDEX IF NOT EXISTS idx_customers_gstin ON customers(gstin) WHERE gstin IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customers_credit_limit ON customers(company_id, credit_limit) WHERE credit_limit > 0;

-- Invoice indexes for performance
CREATE INDEX IF NOT EXISTS idx_invoices_customer_date ON invoices(customer_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_company_date ON invoices(company_id, invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status, invoice_date DESC);

-- Product indexes
CREATE INDEX IF NOT EXISTS idx_products_company_active ON erp_products(company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_products_hsn ON erp_products(hsn_code) WHERE hsn_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_sku ON erp_products(sku);

-- Sales order indexes
CREATE INDEX IF NOT EXISTS idx_sales_orders_customer_date ON sales_orders(customer_id, order_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_orders_company_status ON sales_orders(company_id, status);

-- Scheme utilization indexes for reporting
CREATE INDEX IF NOT EXISTS idx_scheme_utilization_date ON scheme_utilization(applied_at DESC);
CREATE INDEX IF NOT EXISTS idx_scheme_utilization_company ON scheme_utilization(company_id, applied_at DESC);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_product_prices_lookup ON product_prices(product_id, price_list_id, min_quantity) 
  WHERE effective_to IS NULL OR effective_to > CURRENT_DATE;

CREATE INDEX IF NOT EXISTS idx_schemes_lookup ON schemes(company_id, is_active, start_date, end_date) 
  WHERE is_active = true;

-- GIN indexes for JSONB columns (for faster JSON queries)
CREATE INDEX IF NOT EXISTS idx_schemes_rules_gin ON schemes USING GIN (rules);
CREATE INDEX IF NOT EXISTS idx_schemes_products_gin ON schemes USING GIN (applicable_products);
CREATE INDEX IF NOT EXISTS idx_schemes_customers_gin ON schemes USING GIN (applicable_customers);
CREATE INDEX IF NOT EXISTS idx_state_tax_rules_special_gin ON state_tax_rules USING GIN (special_rules);

-- =====================================================
-- PART 4: TRIGGERS AND FUNCTIONS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to all relevant tables
DROP TRIGGER IF EXISTS update_price_lists_updated_at ON price_lists;
CREATE TRIGGER update_price_lists_updated_at
  BEFORE UPDATE ON price_lists
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_product_prices_updated_at ON product_prices;
CREATE TRIGGER update_product_prices_updated_at
  BEFORE UPDATE ON product_prices
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_schemes_updated_at ON schemes;
CREATE TRIGGER update_schemes_updated_at
  BEFORE UPDATE ON schemes
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_state_tax_rules_updated_at ON state_tax_rules;
CREATE TRIGGER update_state_tax_rules_updated_at
  BEFORE UPDATE ON state_tax_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_hsn_tax_rates_updated_at ON hsn_tax_rates;
CREATE TRIGGER update_hsn_tax_rates_updated_at
  BEFORE UPDATE ON hsn_tax_rates
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Function to validate scheme dates
CREATE OR REPLACE FUNCTION validate_scheme_dates()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.end_date < NEW.start_date THEN
    RAISE EXCEPTION 'Scheme end_date must be after start_date';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS validate_scheme_dates_trigger ON schemes;
CREATE TRIGGER validate_scheme_dates_trigger
  BEFORE INSERT OR UPDATE ON schemes
  FOR EACH ROW
  EXECUTE FUNCTION validate_scheme_dates();

-- Function to track scheme budget usage
CREATE OR REPLACE FUNCTION update_scheme_budget()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE schemes
  SET budget_used = budget_used + NEW.discount_amount
  WHERE id = NEW.scheme_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_scheme_budget_trigger ON scheme_utilization;
CREATE TRIGGER update_scheme_budget_trigger
  AFTER INSERT ON scheme_utilization
  FOR EACH ROW
  EXECUTE FUNCTION update_scheme_budget();

-- Function to check credit limit
CREATE OR REPLACE FUNCTION check_credit_limit(
  p_customer_id UUID,
  p_new_amount DECIMAL
) RETURNS BOOLEAN AS $$
DECLARE
  v_credit_limit DECIMAL;
  v_outstanding DECIMAL;
BEGIN
  -- Get customer credit limit
  SELECT credit_limit INTO v_credit_limit
  FROM customers
  WHERE id = p_customer_id;
  
  -- If no credit limit set, allow transaction
  IF v_credit_limit IS NULL OR v_credit_limit = 0 THEN
    RETURN TRUE;
  END IF;
  
  -- Calculate outstanding amount
  SELECT COALESCE(SUM(total_amount - paid_amount), 0) INTO v_outstanding
  FROM invoices
  WHERE customer_id = p_customer_id
    AND status IN ('pending', 'overdue');
  
  -- Check if new transaction would exceed limit
  RETURN (v_outstanding + p_new_amount) <= v_credit_limit;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- PART 5: ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on new tables
ALTER TABLE price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE schemes ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheme_utilization ENABLE ROW LEVEL SECURITY;
ALTER TABLE state_tax_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE hsn_tax_rates ENABLE ROW LEVEL SECURITY;

-- Price lists policies
DROP POLICY IF EXISTS price_lists_select_policy ON price_lists;
CREATE POLICY price_lists_select_policy ON price_lists
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS price_lists_insert_policy ON price_lists;
CREATE POLICY price_lists_insert_policy ON price_lists
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS price_lists_update_policy ON price_lists;
CREATE POLICY price_lists_update_policy ON price_lists
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS price_lists_delete_policy ON price_lists;
CREATE POLICY price_lists_delete_policy ON price_lists
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

-- Product prices policies
DROP POLICY IF EXISTS product_prices_select_policy ON product_prices;
CREATE POLICY product_prices_select_policy ON product_prices
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS product_prices_insert_policy ON product_prices;
CREATE POLICY product_prices_insert_policy ON product_prices
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS product_prices_update_policy ON product_prices;
CREATE POLICY product_prices_update_policy ON product_prices
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS product_prices_delete_policy ON product_prices;
CREATE POLICY product_prices_delete_policy ON product_prices
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

-- Schemes policies
DROP POLICY IF EXISTS schemes_select_policy ON schemes;
CREATE POLICY schemes_select_policy ON schemes
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS schemes_insert_policy ON schemes;
CREATE POLICY schemes_insert_policy ON schemes
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS schemes_update_policy ON schemes;
CREATE POLICY schemes_update_policy ON schemes
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS schemes_delete_policy ON schemes;
CREATE POLICY schemes_delete_policy ON schemes
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

-- Scheme utilization policies
DROP POLICY IF EXISTS scheme_utilization_select_policy ON scheme_utilization;
CREATE POLICY scheme_utilization_select_policy ON scheme_utilization
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS scheme_utilization_insert_policy ON scheme_utilization;
CREATE POLICY scheme_utilization_insert_policy ON scheme_utilization
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_company_access 
      WHERE user_id = auth.uid()
    )
  );

-- State tax rules and HSN rates are public reference data
DROP POLICY IF EXISTS state_tax_rules_select_policy ON state_tax_rules;
CREATE POLICY state_tax_rules_select_policy ON state_tax_rules
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS hsn_tax_rates_select_policy ON hsn_tax_rates;
CREATE POLICY hsn_tax_rates_select_policy ON hsn_tax_rates
  FOR SELECT
  USING (true);

-- =====================================================
-- PART 6: VIEWS FOR REPORTING
-- =====================================================

-- View for active price lists with product count
CREATE OR REPLACE VIEW v_price_lists_summary AS
SELECT 
  pl.id,
  pl.company_id,
  pl.name,
  pl.description,
  pl.effective_from,
  pl.effective_to,
  pl.is_default,
  pl.is_active,
  COUNT(DISTINCT pp.product_id) as product_count,
  COUNT(DISTINCT c.id) as customer_count
FROM price_lists pl
LEFT JOIN product_prices pp ON pl.id = pp.price_list_id
LEFT JOIN customers c ON pl.id = c.price_list_id
GROUP BY pl.id, pl.company_id, pl.name, pl.description, 
         pl.effective_from, pl.effective_to, pl.is_default, pl.is_active;

-- View for active schemes with utilization
CREATE OR REPLACE VIEW v_schemes_summary AS
SELECT 
  s.id,
  s.company_id,
  s.code,
  s.name,
  s.scheme_type,
  s.start_date,
  s.end_date,
  s.is_active,
  s.budget_limit,
  s.budget_used,
  CASE 
    WHEN s.budget_limit > 0 THEN (s.budget_used / s.budget_limit * 100)
    ELSE 0
  END as budget_utilization_percent,
  COUNT(DISTINCT su.customer_id) as customer_count,
  COUNT(su.id) as transaction_count,
  SUM(su.discount_amount) as total_discount,
  SUM(su.revenue_impact) as total_revenue
FROM schemes s
LEFT JOIN scheme_utilization su ON s.id = su.scheme_id
GROUP BY s.id, s.company_id, s.code, s.name, s.scheme_type,
         s.start_date, s.end_date, s.is_active, s.budget_limit, s.budget_used;

-- View for customer pricing summary
CREATE OR REPLACE VIEW v_customer_pricing_summary AS
SELECT 
  c.id as customer_id,
  c.company_id,
  c.name as customer_name,
  c.customer_type,
  c.credit_limit,
  c.credit_days,
  pl.id as price_list_id,
  pl.name as price_list_name,
  COUNT(DISTINCT pp.product_id) as available_products
FROM customers c
LEFT JOIN price_lists pl ON c.price_list_id = pl.id
LEFT JOIN product_prices pp ON pl.id = pp.price_list_id
GROUP BY c.id, c.company_id, c.name, c.customer_type, 
         c.credit_limit, c.credit_days, pl.id, pl.name;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

-- Add comments for documentation
COMMENT ON TABLE price_lists IS 'Customer-specific price lists for different pricing tiers';
COMMENT ON TABLE product_prices IS 'Product prices per price list with quantity slabs';
COMMENT ON TABLE schemes IS 'Promotional schemes and discount rules';
COMMENT ON TABLE scheme_utilization IS 'Tracking of scheme usage per customer and transaction';
COMMENT ON TABLE state_tax_rules IS 'State-wise GST tax rules for Indian states/UTs';
COMMENT ON TABLE hsn_tax_rates IS 'HSN code-wise GST tax rates';

COMMENT ON FUNCTION check_credit_limit IS 'Validates if a transaction would exceed customer credit limit';
COMMENT ON FUNCTION update_scheme_budget IS 'Automatically updates scheme budget usage when utilization is recorded';
