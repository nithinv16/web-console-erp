-- ============================================================================
-- Dynamic Pricing Rules Migration
-- ============================================================================
-- Description: Creates tables for AI-powered dynamic pricing rules
-- Requirements: 6.3, 6.4
-- Author: AI Integration Team
-- Date: 2024
-- ============================================================================

-- Create dynamic_pricing_rules table
CREATE TABLE IF NOT EXISTS dynamic_pricing_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  condition VARCHAR(50) NOT NULL CHECK (condition IN ('high_stock', 'low_stock', 'seasonal_peak', 'seasonal_low', 'competitor_change')),
  price_adjustment DECIMAL(5, 2) NOT NULL CHECK (price_adjustment >= -50 AND price_adjustment <= 50),
  max_discount DECIMAL(5, 2) NOT NULL DEFAULT 0 CHECK (max_discount >= 0 AND max_discount <= 100),
  min_margin DECIMAL(5, 2) NOT NULL DEFAULT 0 CHECK (min_margin >= 0 AND min_margin <= 100),
  enabled BOOLEAN NOT NULL DEFAULT true,
  priority INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES auth.users(id),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Create price_history table to track price changes
CREATE TABLE IF NOT EXISTS price_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  old_price DECIMAL(15, 2) NOT NULL,
  new_price DECIMAL(15, 2) NOT NULL,
  reason TEXT,
  applied_rule VARCHAR(255),
  changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  changed_by UUID REFERENCES auth.users(id),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Create competitor_prices table if not exists
CREATE TABLE IF NOT EXISTS competitor_prices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  competitor_name VARCHAR(255) NOT NULL,
  price DECIMAL(15, 2) NOT NULL,
  source VARCHAR(50) NOT NULL CHECK (source IN ('manual', 'automated')),
  url TEXT,
  recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_dynamic_pricing_rules_company ON dynamic_pricing_rules(company_id);
CREATE INDEX IF NOT EXISTS idx_dynamic_pricing_rules_enabled ON dynamic_pricing_rules(enabled);
CREATE INDEX IF NOT EXISTS idx_dynamic_pricing_rules_priority ON dynamic_pricing_rules(priority);
CREATE INDEX IF NOT EXISTS idx_dynamic_pricing_rules_condition ON dynamic_pricing_rules(condition);

CREATE INDEX IF NOT EXISTS idx_price_history_product ON price_history(product_id);
CREATE INDEX IF NOT EXISTS idx_price_history_changed_at ON price_history(changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_price_history_company ON price_history(company_id);

CREATE INDEX IF NOT EXISTS idx_competitor_prices_product ON competitor_prices(product_id);
CREATE INDEX IF NOT EXISTS idx_competitor_prices_recorded_at ON competitor_prices(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_competitor_prices_company ON competitor_prices(company_id);

-- Create updated_at trigger for dynamic_pricing_rules
CREATE OR REPLACE FUNCTION update_dynamic_pricing_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_dynamic_pricing_rules_updated_at
  BEFORE UPDATE ON dynamic_pricing_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_dynamic_pricing_rules_updated_at();

-- Enable Row Level Security
ALTER TABLE dynamic_pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE competitor_prices ENABLE ROW LEVEL SECURITY;

-- RLS Policies for dynamic_pricing_rules
CREATE POLICY "Users can view pricing rules for their company"
  ON dynamic_pricing_rules FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can insert pricing rules"
  ON dynamic_pricing_rules FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT uc.company_id FROM user_companies uc
      JOIN user_roles ur ON ur.user_id = uc.user_id
      JOIN roles r ON r.id = ur.role_id
      WHERE uc.user_id = auth.uid()
      AND r.name IN ('admin', 'owner', 'manager')
    )
  );

CREATE POLICY "Admins can update pricing rules"
  ON dynamic_pricing_rules FOR UPDATE
  USING (
    company_id IN (
      SELECT uc.company_id FROM user_companies uc
      JOIN user_roles ur ON ur.user_id = uc.user_id
      JOIN roles r ON r.id = ur.role_id
      WHERE uc.user_id = auth.uid()
      AND r.name IN ('admin', 'owner', 'manager')
    )
  );

CREATE POLICY "Admins can delete pricing rules"
  ON dynamic_pricing_rules FOR DELETE
  USING (
    company_id IN (
      SELECT uc.company_id FROM user_companies uc
      JOIN user_roles ur ON ur.user_id = uc.user_id
      JOIN roles r ON r.id = ur.role_id
      WHERE uc.user_id = auth.uid()
      AND r.name IN ('admin', 'owner', 'manager')
    )
  );

-- RLS Policies for price_history
CREATE POLICY "Users can view price history for their company"
  ON price_history FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert price history"
  ON price_history FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

-- RLS Policies for competitor_prices
CREATE POLICY "Users can view competitor prices for their company"
  ON competitor_prices FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert competitor prices"
  ON competitor_prices FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update competitor prices"
  ON competitor_prices FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete competitor prices"
  ON competitor_prices FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

-- Insert default pricing rules (optional - can be done via application)
-- These are examples for Indian MSME context
INSERT INTO dynamic_pricing_rules (name, condition, price_adjustment, max_discount, min_margin, enabled, priority)
VALUES 
  ('High Stock Clearance', 'high_stock', -10.00, 25.00, 10.00, true, 1),
  ('Low Stock Premium', 'low_stock', 5.00, 0.00, 15.00, true, 2),
  ('Seasonal Peak Pricing', 'seasonal_peak', 8.00, 0.00, 20.00, true, 3),
  ('Monsoon Discount', 'seasonal_low', -5.00, 15.00, 12.00, true, 4),
  ('Competitive Adjustment', 'competitor_change', -3.00, 10.00, 15.00, false, 5)
ON CONFLICT DO NOTHING;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON dynamic_pricing_rules TO authenticated;
GRANT SELECT, INSERT ON price_history TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON competitor_prices TO authenticated;

-- Add comments for documentation
COMMENT ON TABLE dynamic_pricing_rules IS 'AI-powered dynamic pricing rules for automatic price adjustments';
COMMENT ON TABLE price_history IS 'Historical record of all price changes with reasons';
COMMENT ON TABLE competitor_prices IS 'Competitor pricing data for market analysis';

COMMENT ON COLUMN dynamic_pricing_rules.condition IS 'Condition that triggers the rule: high_stock, low_stock, seasonal_peak, seasonal_low, competitor_change';
COMMENT ON COLUMN dynamic_pricing_rules.price_adjustment IS 'Percentage adjustment to apply (positive for increase, negative for decrease)';
COMMENT ON COLUMN dynamic_pricing_rules.max_discount IS 'Maximum discount percentage allowed';
COMMENT ON COLUMN dynamic_pricing_rules.min_margin IS 'Minimum profit margin percentage required';
COMMENT ON COLUMN dynamic_pricing_rules.priority IS 'Rule priority (lower number = higher priority)';

-- ============================================================================
-- End of Migration
-- ============================================================================
