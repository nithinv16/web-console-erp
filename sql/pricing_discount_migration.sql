-- ============================================================================
-- Pricing and Discount Engine Migration
-- ============================================================================
-- This migration creates tables for managing pricing rules, volume discounts,
-- price history, and discount approval workflows
-- ============================================================================

-- Drop existing tables if they exist (for clean migration)
DROP TABLE IF EXISTS discount_approvals CASCADE;
DROP TABLE IF EXISTS price_history CASCADE;
DROP TABLE IF EXISTS volume_discount_tiers CASCADE;
DROP TABLE IF EXISTS pricing_rules CASCADE;

-- ============================================================================
-- Pricing Rules Table
-- ============================================================================
-- Stores all pricing rules including customer-specific, volume-based, and promotional pricing

CREATE TABLE pricing_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rule_type VARCHAR(50) NOT NULL CHECK (rule_type IN ('customer_specific', 'volume_based', 'promotional', 'base')),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  priority INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'expired')),
  
  -- Validity period
  valid_from TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMP WITH TIME ZONE,
  
  -- Applicability filters
  customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
  customer_group VARCHAR(100),
  product_id UUID REFERENCES erp_products(id) ON DELETE CASCADE,
  product_category_id UUID REFERENCES product_categories(id) ON DELETE CASCADE,
  
  -- Quantity constraints
  min_quantity DECIMAL(15, 3),
  max_quantity DECIMAL(15, 3),
  
  -- Discount configuration
  discount_type VARCHAR(20) CHECK (discount_type IN ('percentage', 'fixed_amount')),
  discount_value DECIMAL(15, 2) DEFAULT 0,
  special_price DECIMAL(15, 2),
  
  -- Approval workflow
  requires_approval BOOLEAN DEFAULT FALSE,
  approval_threshold DECIMAL(5, 2), -- Percentage threshold for approval
  
  -- Audit fields
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT valid_date_range CHECK (valid_until IS NULL OR valid_until >= valid_from),
  CONSTRAINT valid_quantity_range CHECK (max_quantity IS NULL OR max_quantity >= min_quantity),
  CONSTRAINT valid_discount_percentage CHECK (
    discount_type != 'percentage' OR (discount_value >= 0 AND discount_value <= 100)
  ),
  CONSTRAINT valid_discount_amount CHECK (
    discount_type != 'fixed_amount' OR discount_value >= 0
  ),
  CONSTRAINT has_discount_or_price CHECK (
    discount_type IS NOT NULL OR special_price IS NOT NULL
  )
);

-- Indexes for pricing rules
CREATE INDEX idx_pricing_rules_company ON pricing_rules(company_id);
CREATE INDEX idx_pricing_rules_type ON pricing_rules(rule_type);
CREATE INDEX idx_pricing_rules_status ON pricing_rules(status);
CREATE INDEX idx_pricing_rules_customer ON pricing_rules(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_pricing_rules_product ON pricing_rules(product_id) WHERE product_id IS NOT NULL;
CREATE INDEX idx_pricing_rules_category ON pricing_rules(product_category_id) WHERE product_category_id IS NOT NULL;
CREATE INDEX idx_pricing_rules_validity ON pricing_rules(valid_from, valid_until);
CREATE INDEX idx_pricing_rules_priority ON pricing_rules(priority DESC);

-- ============================================================================
-- Volume Discount Tiers Table
-- ============================================================================
-- Stores tiered pricing for volume-based discounts

CREATE TABLE volume_discount_tiers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pricing_rule_id UUID NOT NULL REFERENCES pricing_rules(id) ON DELETE CASCADE,
  
  -- Quantity range for this tier
  min_quantity DECIMAL(15, 3) NOT NULL,
  max_quantity DECIMAL(15, 3),
  
  -- Discount for this tier
  discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('percentage', 'fixed_amount')),
  discount_value DECIMAL(15, 2) NOT NULL DEFAULT 0,
  special_price DECIMAL(15, 2),
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT valid_tier_quantity_range CHECK (max_quantity IS NULL OR max_quantity >= min_quantity),
  CONSTRAINT valid_tier_discount_percentage CHECK (
    discount_type != 'percentage' OR (discount_value >= 0 AND discount_value <= 100)
  ),
  CONSTRAINT valid_tier_discount_amount CHECK (
    discount_type != 'fixed_amount' OR discount_value >= 0
  )
);

-- Indexes for volume discount tiers
CREATE INDEX idx_volume_tiers_rule ON volume_discount_tiers(pricing_rule_id);
CREATE INDEX idx_volume_tiers_quantity ON volume_discount_tiers(min_quantity, max_quantity);

-- ============================================================================
-- Price History Table
-- ============================================================================
-- Tracks all price changes for products over time

CREATE TABLE price_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
  
  -- Price change details
  old_price DECIMAL(15, 2) NOT NULL,
  new_price DECIMAL(15, 2) NOT NULL,
  change_reason TEXT NOT NULL,
  
  -- Audit fields
  changed_by UUID NOT NULL REFERENCES profiles(id),
  effective_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for price history
CREATE INDEX idx_price_history_company ON price_history(company_id);
CREATE INDEX idx_price_history_product ON price_history(product_id);
CREATE INDEX idx_price_history_customer ON price_history(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_price_history_date ON price_history(effective_date DESC);

-- ============================================================================
-- Discount Approvals Table
-- ============================================================================
-- Manages approval workflow for discounts exceeding thresholds

CREATE TABLE discount_approvals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  
  -- Reference to the document requiring approval
  reference_type VARCHAR(50) NOT NULL CHECK (reference_type IN ('quotation', 'sales_order')),
  reference_id UUID NOT NULL,
  
  -- Discount details
  discount_percentage DECIMAL(5, 2) NOT NULL,
  discount_amount DECIMAL(15, 2) NOT NULL,
  
  -- Approval workflow
  requested_by UUID NOT NULL REFERENCES profiles(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES profiles(id),
  approval_notes TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for discount approvals
CREATE INDEX idx_discount_approvals_company ON discount_approvals(company_id);
CREATE INDEX idx_discount_approvals_status ON discount_approvals(status);
CREATE INDEX idx_discount_approvals_reference ON discount_approvals(reference_type, reference_id);
CREATE INDEX idx_discount_approvals_requested_by ON discount_approvals(requested_by);
CREATE INDEX idx_discount_approvals_approved_by ON discount_approvals(approved_by) WHERE approved_by IS NOT NULL;

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE volume_discount_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE discount_approvals ENABLE ROW LEVEL SECURITY;

-- Pricing Rules Policies
CREATE POLICY pricing_rules_select_policy ON pricing_rules
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY pricing_rules_insert_policy ON pricing_rules
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY pricing_rules_update_policy ON pricing_rules
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY pricing_rules_delete_policy ON pricing_rules
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Volume Discount Tiers Policies
CREATE POLICY volume_tiers_select_policy ON volume_discount_tiers
  FOR SELECT
  USING (
    pricing_rule_id IN (
      SELECT id FROM pricing_rules WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY volume_tiers_insert_policy ON volume_discount_tiers
  FOR INSERT
  WITH CHECK (
    pricing_rule_id IN (
      SELECT id FROM pricing_rules WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY volume_tiers_update_policy ON volume_discount_tiers
  FOR UPDATE
  USING (
    pricing_rule_id IN (
      SELECT id FROM pricing_rules WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY volume_tiers_delete_policy ON volume_discount_tiers
  FOR DELETE
  USING (
    pricing_rule_id IN (
      SELECT id FROM pricing_rules WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Price History Policies
CREATE POLICY price_history_select_policy ON price_history
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY price_history_insert_policy ON price_history
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Discount Approvals Policies
CREATE POLICY discount_approvals_select_policy ON discount_approvals
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY discount_approvals_insert_policy ON discount_approvals
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY discount_approvals_update_policy ON discount_approvals
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- ============================================================================
-- Triggers
-- ============================================================================

-- Update updated_at timestamp for pricing_rules
CREATE OR REPLACE FUNCTION update_pricing_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER pricing_rules_updated_at_trigger
  BEFORE UPDATE ON pricing_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_rules_updated_at();

-- Update updated_at timestamp for discount_approvals
CREATE OR REPLACE FUNCTION update_discount_approvals_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER discount_approvals_updated_at_trigger
  BEFORE UPDATE ON discount_approvals
  FOR EACH ROW
  EXECUTE FUNCTION update_discount_approvals_updated_at();

-- Auto-expire pricing rules
CREATE OR REPLACE FUNCTION auto_expire_pricing_rules()
RETURNS void AS $$
BEGIN
  UPDATE pricing_rules
  SET status = 'expired'
  WHERE status = 'active'
    AND valid_until IS NOT NULL
    AND valid_until < NOW();
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Helper Functions
-- ============================================================================

-- Function to get applicable pricing rules for a product
CREATE OR REPLACE FUNCTION get_applicable_pricing_rules(
  p_company_id UUID,
  p_product_id UUID,
  p_customer_id UUID DEFAULT NULL,
  p_quantity DECIMAL DEFAULT 1,
  p_effective_date TIMESTAMP WITH TIME ZONE DEFAULT NOW()
)
RETURNS TABLE (
  id UUID,
  rule_type VARCHAR,
  name VARCHAR,
  priority INTEGER,
  discount_type VARCHAR,
  discount_value DECIMAL,
  special_price DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pr.id,
    pr.rule_type,
    pr.name,
    pr.priority,
    pr.discount_type,
    pr.discount_value,
    pr.special_price
  FROM pricing_rules pr
  LEFT JOIN erp_products p ON p.id = p_product_id
  WHERE pr.company_id = p_company_id
    AND pr.status = 'active'
    AND pr.valid_from <= p_effective_date
    AND (pr.valid_until IS NULL OR pr.valid_until >= p_effective_date)
    AND (
      pr.rule_type = 'base'
      OR (pr.rule_type = 'customer_specific' AND pr.customer_id = p_customer_id)
      OR (pr.rule_type = 'volume_based')
      OR (pr.rule_type = 'promotional')
      OR (pr.product_id = p_product_id)
      OR (pr.product_category_id = p.category_id)
    )
    AND (pr.min_quantity IS NULL OR p_quantity >= pr.min_quantity)
    AND (pr.max_quantity IS NULL OR p_quantity <= pr.max_quantity)
  ORDER BY pr.priority DESC;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Sample Data (Optional - for testing)
-- ============================================================================

-- Insert a base pricing rule (commented out - uncomment for testing)
/*
INSERT INTO pricing_rules (
  company_id,
  rule_type,
  name,
  description,
  priority,
  status,
  valid_from,
  discount_type,
  discount_value,
  requires_approval,
  created_by
) VALUES (
  (SELECT id FROM companies LIMIT 1),
  'base',
  'Standard Pricing',
  'Default pricing for all products',
  0,
  'active',
  NOW(),
  'percentage',
  0,
  FALSE,
  (SELECT id FROM profiles LIMIT 1)
);
*/

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE pricing_rules IS 'Stores pricing rules for customer-specific, volume-based, and promotional pricing';
COMMENT ON TABLE volume_discount_tiers IS 'Defines quantity-based discount tiers for volume pricing';
COMMENT ON TABLE price_history IS 'Tracks historical price changes for products';
COMMENT ON TABLE discount_approvals IS 'Manages approval workflow for discounts exceeding thresholds';

COMMENT ON COLUMN pricing_rules.priority IS 'Higher priority rules are applied first (higher number = higher priority)';
COMMENT ON COLUMN pricing_rules.requires_approval IS 'Whether discounts from this rule require approval';
COMMENT ON COLUMN pricing_rules.approval_threshold IS 'Discount percentage threshold that triggers approval requirement';

-- ============================================================================
-- Migration Complete
-- ============================================================================
