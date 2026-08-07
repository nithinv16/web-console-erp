-- Pricing Optimization and Scheme Management
-- Phase 24: AI Pricing & Scheme Optimization

-- =============================================
-- Price Elasticity Metrics Table
-- =============================================
CREATE TABLE IF NOT EXISTS price_elasticity_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  category_id UUID REFERENCES product_categories(id) ON DELETE CASCADE,
  elasticity_coefficient DECIMAL(10,4), -- % change in quantity / % change in price
  sample_size INTEGER, -- Number of price-quantity observations
  r_squared DECIMAL(5,4), -- Model fit quality (0-1)
  calculation_method TEXT DEFAULT 'linear_regression',
  baseline_price DECIMAL(15,2),
  baseline_quantity DECIMAL(15,2),
  price_range_min DECIMAL(15,2),
  price_range_max DECIMAL(15,2),
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT one_metric_per_entity CHECK (
    (product_id IS NOT NULL AND category_id IS NULL) OR
    (product_id IS NULL AND category_id IS NOT NULL)
  )
);

CREATE INDEX idx_price_elasticity_org ON price_elasticity_metrics(organization_id);
CREATE INDEX idx_price_elasticity_product ON price_elasticity_metrics(product_id);
CREATE INDEX idx_price_elasticity_category ON price_elasticity_metrics(category_id);

-- =============================================
-- Scheme Simulations Table
-- =============================================
CREATE TABLE IF NOT EXISTS scheme_simulations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  scheme_id UUID REFERENCES schemes(id) ON DELETE SET NULL,
  simulation_name TEXT NOT NULL,
  scheme_config JSONB NOT NULL, -- Scheme parameters (discount, products, duration)
  baseline_revenue DECIMAL(15,2),
  projected_revenue DECIMAL(15,2),
  revenue_change_pct DECIMAL(5,2),
  baseline_margin DECIMAL(15,2),
  projected_margin DECIMAL(15,2),
  margin_change_pct DECIMAL(5,2),
  baseline_volume INTEGER,
  projected_volume INTEGER,
  volume_change_pct DECIMAL(5,2),
  confidence_level DECIMAL(5,2) DEFAULT 80, -- % confidence (e.g., 80%)
  simulation_method TEXT DEFAULT 'elasticity_based',
  assumptions JSONB, -- Key assumptions made
  simulated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  simulated_at TIMESTAMPTZ DEFAULT NOW(),
  activated BOOLEAN DEFAULT false,
  activation_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_scheme_simulations_org ON scheme_simulations(organization_id);
CREATE INDEX idx_scheme_simulations_scheme ON scheme_simulations(scheme_id);
CREATE INDEX idx_scheme_simulations_date ON scheme_simulations(simulated_at);

-- =============================================
-- Margin Alerts Table
-- =============================================
CREATE TABLE IF NOT EXISTS margin_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  alert_type TEXT CHECK (alert_type IN ('negative_margin', 'below_threshold', 'excessive_discount')),
  severity TEXT CHECK (severity IN ('info', 'warning', 'critical')),
  scheme_id UUID REFERENCES schemes(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  expected_margin_pct DECIMAL(5,2),
  minimum_margin_pct DECIMAL(5,2) DEFAULT 3.0,
  violation_amount DECIMAL(15,2),
  message TEXT NOT NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'approved', 'rejected', 'resolved')),
  approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approval_reason TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_margin_alerts_org ON margin_alerts(organization_id);
CREATE INDEX idx_margin_alerts_scheme ON margin_alerts(scheme_id);
CREATE INDEX idx_margin_alerts_status ON margin_alerts(status);
CREATE INDEX idx_margin_alerts_severity ON margin_alerts(severity);

-- =============================================
-- Scheme ROI Tracking Table
-- =============================================
CREATE TABLE IF NOT EXISTS scheme_roi_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  scheme_id UUID NOT NULL REFERENCES schemes(id) ON DELETE CASCADE,
  tracking_period_start DATE NOT NULL,
  tracking_period_end DATE NOT NULL,
  baseline_revenue DECIMAL(15,2), -- Revenue without scheme (projected)
  actual_revenue DECIMAL(15,2), -- Actual revenue during scheme
  incremental_revenue DECIMAL(15,2), -- actual - baseline
  total_discount_given DECIMAL(15,2),
  roi_percentage DECIMAL(10,2), -- (incremental - discount) / discount * 100
  roi_absolute DECIMAL(15,2), -- incremental - discount
  volume_sold INTEGER,
  baseline_volume INTEGER,
  volume_lift_pct DECIMAL(5,2),
  margin_impact DECIMAL(15,2),
  customer_acquisition_count INTEGER DEFAULT 0,
  repeat_purchase_rate DECIMAL(5,2),
  performance_rating TEXT CHECK (performance_rating IN ('excellent', 'good', 'fair', 'poor')),
  recommendations TEXT,
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_scheme_roi_org ON scheme_roi_tracking(organization_id);
CREATE INDEX idx_scheme_roi_scheme ON scheme_roi_tracking(scheme_id);
CREATE INDEX idx_scheme_roi_period ON scheme_roi_tracking(tracking_period_start, tracking_period_end);

-- =============================================
-- Competitor Pricing Table
-- =============================================
CREATE TABLE IF NOT EXISTS competitor_pricing (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  competitor_name TEXT NOT NULL,
  competitor_location TEXT,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL, -- In case product not in our catalog
  our_price DECIMAL(15,2),
  competitor_price DECIMAL(15,2) NOT NULL,
  price_difference DECIMAL(15,2), -- our_price - competitor_price
  price_difference_pct DECIMAL(5,2),
  data_source TEXT CHECK (data_source IN ('manual', 'web_scraping', 'api', 'customer_report')),
  source_url TEXT,
  scraping_method TEXT, -- CSS selector, API endpoint, etc.
  verified BOOLEAN DEFAULT false,
  verified_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  price_date DATE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_competitor_pricing_org ON competitor_pricing(organization_id);
CREATE INDEX idx_competitor_pricing_product ON competitor_pricing(product_id);
CREATE INDEX idx_competitor_pricing_competitor ON competitor_pricing(competitor_name);
CREATE INDEX idx_competitor_pricing_date ON competitor_pricing(price_date);

-- =============================================
-- Customer Lifetime Value Table
-- =============================================
CREATE TABLE IF NOT EXISTS customer_lifetime_value (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  total_revenue DECIMAL(15,2) DEFAULT 0,
  total_orders INTEGER DEFAULT 0,
  average_order_value DECIMAL(15,2),
  first_purchase_date DATE,
  last_purchase_date DATE,
  customer_age_days INTEGER, -- Days since first purchase
  purchase_frequency DECIMAL(10,2), -- Orders per month
  recency_days INTEGER, -- Days since last purchase
  rfm_score INTEGER, -- Combined RFM score (1-5)
  recency_score INTEGER CHECK (recency_score BETWEEN 1 AND 5),
  frequency_score INTEGER CHECK (frequency_score BETWEEN 1 AND 5),
  monetary_score INTEGER CHECK (monetary_score BETWEEN 1 AND 5),
  clv_12_months DECIMAL(15,2), -- Predicted CLV next 12 months
  clv_lifetime DECIMAL(15,2), -- Total predicted lifetime value
  segment TEXT CHECK (segment IN ('platinum', 'gold', 'silver', 'bronze', 'dormant')),
  churn_risk_score DECIMAL(5,2), -- 0-100, higher = more likely to churn
  churn_risk_level TEXT CHECK (churn_risk_level IN ('low', 'medium', 'high')),
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, customer_id)
);

CREATE INDEX idx_clv_org ON customer_lifetime_value(organization_id);
CREATE INDEX idx_clv_customer ON customer_lifetime_value(customer_id);
CREATE INDEX idx_clv_segment ON customer_lifetime_value(segment);
CREATE INDEX idx_clv_churn_risk ON customer_lifetime_value(churn_risk_level);

-- =============================================
-- Personalized Pricing Recommendations Table
-- =============================================
CREATE TABLE IF NOT EXISTS personalized_pricing_recommendations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  category_id UUID REFERENCES product_categories(id) ON DELETE CASCADE,
  standard_price DECIMAL(15,2) NOT NULL,
  recommended_price DECIMAL(15,2) NOT NULL,
  discount_pct DECIMAL(5,2),
  rationale TEXT, -- Why this price is recommended
  customer_clv DECIMAL(15,2),
  customer_segment TEXT,
  price_sensitivity TEXT CHECK (price_sensitivity IN ('low', 'medium', 'high')),
  win_probability DECIMAL(5,2), -- Probability of closing at recommended price
  margin_pct DECIMAL(5,2),
  recommendation_type TEXT CHECK (recommendation_type IN ('retention', 'acquisition', 'upsell', 'winback')),
  valid_from DATE DEFAULT CURRENT_DATE,
  valid_until DATE,
  applied BOOLEAN DEFAULT false,
  applied_at TIMESTAMPTZ,
  actual_sale_price DECIMAL(15,2),
  outcome TEXT CHECK (outcome IN ('won', 'lost', 'pending')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_personalized_pricing_org ON personalized_pricing_recommendations(organization_id);
CREATE INDEX idx_personalized_pricing_customer ON personalized_pricing_recommendations(customer_id);
CREATE INDEX idx_personalized_pricing_product ON personalized_pricing_recommendations(product_id);
CREATE INDEX idx_personalized_pricing_valid ON personalized_pricing_recommendations(valid_from, valid_until);

-- =============================================
-- Competitor Scraping Configs Table
-- =============================================
CREATE TABLE IF NOT EXISTS competitor_scraping_configs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  competitor_name TEXT NOT NULL,
  website_url TEXT NOT NULL,
  scraping_method TEXT CHECK (scraping_method IN ('css_selector', 'xpath', 'api', 'headless_browser')),
  price_selector TEXT, -- CSS selector or XPath for price
  product_name_selector TEXT,
  update_frequency TEXT DEFAULT 'daily' CHECK (update_frequency IN ('hourly', 'daily', 'weekly')),
  is_active BOOLEAN DEFAULT true,
  last_scraped_at TIMESTAMPTZ,
  last_scrape_status TEXT,
  error_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_competitor_scraping_org ON competitor_scraping_configs(organization_id);
CREATE INDEX idx_competitor_scraping_active ON competitor_scraping_configs(is_active);

-- =============================================
-- Triggers for updated_at
-- =============================================
CREATE OR REPLACE FUNCTION update_pricing_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_price_elasticity_updated_at
  BEFORE UPDATE ON price_elasticity_metrics
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_updated_at();

CREATE TRIGGER trigger_margin_alerts_updated_at
  BEFORE UPDATE ON margin_alerts
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_updated_at();

CREATE TRIGGER trigger_scheme_roi_updated_at
  BEFORE UPDATE ON scheme_roi_tracking
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_updated_at();

CREATE TRIGGER trigger_competitor_pricing_updated_at
  BEFORE UPDATE ON competitor_pricing
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_updated_at();

CREATE TRIGGER trigger_clv_updated_at
  BEFORE UPDATE ON customer_lifetime_value
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_updated_at();

CREATE TRIGGER trigger_personalized_pricing_updated_at
  BEFORE UPDATE ON personalized_pricing_recommendations
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_updated_at();

CREATE TRIGGER trigger_competitor_scraping_updated_at
  BEFORE UPDATE ON competitor_scraping_configs
  FOR EACH ROW
  EXECUTE FUNCTION update_pricing_updated_at();

-- =============================================
-- Row Level Security
-- =============================================
ALTER TABLE price_elasticity_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheme_simulations ENABLE ROW LEVEL SECURITY;
ALTER TABLE margin_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE scheme_roi_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE competitor_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_lifetime_value ENABLE ROW LEVEL SECURITY;
ALTER TABLE personalized_pricing_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE competitor_scraping_configs ENABLE ROW LEVEL SECURITY;

-- Policies (simplified - check organization membership)
CREATE POLICY price_elasticity_policy ON price_elasticity_metrics
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY scheme_simulations_policy ON scheme_simulations
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY margin_alerts_policy ON margin_alerts
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY scheme_roi_policy ON scheme_roi_tracking
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY competitor_pricing_policy ON competitor_pricing
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY clv_policy ON customer_lifetime_value
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY personalized_pricing_policy ON personalized_pricing_recommendations
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY competitor_scraping_policy ON competitor_scraping_configs
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

COMMENT ON TABLE price_elasticity_metrics IS 'Price elasticity coefficients for products and categories';
COMMENT ON TABLE scheme_simulations IS 'Simulation results for pricing schemes before activation';
COMMENT ON TABLE margin_alerts IS 'Alerts for margin violations and excessive discounts';
COMMENT ON TABLE scheme_roi_tracking IS 'ROI tracking for active and past pricing schemes';
COMMENT ON TABLE competitor_pricing IS 'Competitor price tracking (manual + automated)';
COMMENT ON TABLE customer_lifetime_value IS 'Customer lifetime value and RFM segmentation';
COMMENT ON TABLE personalized_pricing_recommendations IS 'Customer-specific pricing recommendations';
COMMENT ON TABLE competitor_scraping_configs IS 'Automated competitor price scraping configurations';
