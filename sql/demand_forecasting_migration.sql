-- Demand Forecasting & Inventory Optimization Migration
-- Phase 23: AI-powered demand forecasting with seasonality awareness

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================
-- Demand Forecasts Table
-- =============================================
CREATE TABLE IF NOT EXISTS demand_forecasts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  forecast_date DATE NOT NULL,
  predicted_demand DECIMAL(15,2) NOT NULL,
  confidence_lower DECIMAL(15,2) NOT NULL,
  confidence_upper DECIMAL(15,2) NOT NULL,
  confidence_level DECIMAL(5,2) DEFAULT 95.0,
  seasonal_factor DECIMAL(10,4),
  trend_component DECIMAL(15,2),
  promotion_impact DECIMAL(15,2) DEFAULT 0,
  model_version TEXT DEFAULT 'prophet-v1',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, product_id, warehouse_id, forecast_date)
);

CREATE INDEX idx_demand_forecasts_org_product ON demand_forecasts(organization_id, product_id);
CREATE INDEX idx_demand_forecasts_date ON demand_forecasts(forecast_date);
CREATE INDEX idx_demand_forecasts_warehouse ON demand_forecasts(warehouse_id) WHERE warehouse_id IS NOT NULL;

-- =============================================
-- Forecast Accuracy Metrics Table
-- =============================================
CREATE TABLE IF NOT EXISTS forecast_accuracy_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  measurement_date DATE NOT NULL,
  mape DECIMAL(10,4), -- Mean Absolute Percentage Error
  mae DECIMAL(15,2), -- Mean Absolute Error
  rmse DECIMAL(15,2), -- Root Mean Squared Error
  bias DECIMAL(15,2), -- Forecast bias
  forecast_accuracy DECIMAL(10,4), -- 100 - MAPE
  sample_size INTEGER,
  model_version TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, product_id, warehouse_id, measurement_date)
);

CREATE INDEX idx_forecast_accuracy_org_product ON forecast_accuracy_metrics(organization_id, product_id);
CREATE INDEX idx_forecast_accuracy_date ON forecast_accuracy_metrics(measurement_date);

-- =============================================
-- Reorder Suggestions Table
-- =============================================
CREATE TABLE IF NOT EXISTS reorder_suggestions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  current_stock DECIMAL(15,2) NOT NULL,
  reorder_point DECIMAL(15,2) NOT NULL,
  safety_stock DECIMAL(15,2) NOT NULL,
  suggested_order_quantity DECIMAL(15,2) NOT NULL,
  eoq DECIMAL(15,2), -- Economic Order Quantity
  lead_time_days INTEGER NOT NULL,
  stockout_risk DECIMAL(5,2) NOT NULL, -- Percentage 0-100
  stockout_date DATE,
  days_of_stock DECIMAL(10,2),
  holding_cost DECIMAL(15,2),
  stockout_cost DECIMAL(15,2),
  urgency_level TEXT CHECK (urgency_level IN ('critical', 'high', 'medium', 'low')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'acknowledged', 'ordered', 'dismissed')),
  acknowledged_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, product_id, warehouse_id)
);

CREATE INDEX idx_reorder_suggestions_org ON reorder_suggestions(organization_id);
CREATE INDEX idx_reorder_suggestions_urgency ON reorder_suggestions(urgency_level);
CREATE INDEX idx_reorder_suggestions_status ON reorder_suggestions(status);
CREATE INDEX idx_reorder_suggestions_stockout_risk ON reorder_suggestions(stockout_risk DESC);

-- =============================================
-- Stockout Alerts Table
-- =============================================
CREATE TABLE IF NOT EXISTS stockout_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  alert_date DATE NOT NULL,
  stockout_risk DECIMAL(5,2) NOT NULL,
  estimated_stockout_date DATE NOT NULL,
  current_stock DECIMAL(15,2) NOT NULL,
  daily_demand DECIMAL(15,2) NOT NULL,
  suggested_action TEXT,
  severity TEXT CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved', 'dismissed')),
  notified_users UUID[],
  acknowledged_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_stockout_alerts_org ON stockout_alerts(organization_id);
CREATE INDEX idx_stockout_alerts_status ON stockout_alerts(status);
CREATE INDEX idx_stockout_alerts_severity ON stockout_alerts(severity);
CREATE INDEX idx_stockout_alerts_date ON stockout_alerts(alert_date);

-- =============================================
-- Seasonality Patterns Table
-- =============================================
CREATE TABLE IF NOT EXISTS seasonality_patterns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  pattern_type TEXT CHECK (pattern_type IN ('weekly', 'monthly', 'quarterly', 'yearly', 'festival')),
  pattern_name TEXT,
  period_index INTEGER, -- e.g., 1-7 for weekly, 1-12 for monthly
  seasonal_factor DECIMAL(10,4) NOT NULL,
  confidence_level DECIMAL(5,2),
  detected_at TIMESTAMPTZ DEFAULT NOW(),
  last_updated TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, product_id, category_id, pattern_type, period_index)
);

CREATE INDEX idx_seasonality_org_product ON seasonality_patterns(organization_id, product_id) WHERE product_id IS NOT NULL;
CREATE INDEX idx_seasonality_org_category ON seasonality_patterns(organization_id, category_id) WHERE category_id IS NOT NULL;
CREATE INDEX idx_seasonality_pattern_type ON seasonality_patterns(pattern_type);

-- =============================================
-- Slow Moving Analysis Table
-- =============================================
CREATE TABLE IF NOT EXISTS slow_moving_analysis (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  analysis_date DATE NOT NULL,
  current_stock DECIMAL(15,2) NOT NULL,
  stock_value DECIMAL(15,2) NOT NULL,
  last_sale_date DATE,
  days_since_last_sale INTEGER,
  turnover_rate DECIMAL(10,4), -- Annual inventory turns
  days_of_stock DECIMAL(10,2),
  abc_classification TEXT CHECK (abc_classification IN ('A', 'B', 'C', 'D')),
  movement_status TEXT CHECK (movement_status IN ('fast', 'medium', 'slow', 'dead')),
  clearance_recommended BOOLEAN DEFAULT FALSE,
  suggested_discount_percentage DECIMAL(5,2),
  suggested_action TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, product_id, warehouse_id, analysis_date)
);

CREATE INDEX idx_slow_moving_org ON slow_moving_analysis(organization_id);
CREATE INDEX idx_slow_moving_status ON slow_moving_analysis(movement_status);
CREATE INDEX idx_slow_moving_abc ON slow_moving_analysis(abc_classification);
CREATE INDEX idx_slow_moving_clearance ON slow_moving_analysis(clearance_recommended) WHERE clearance_recommended = TRUE;

-- =============================================
-- Forecast Jobs Table (for async processing)
-- =============================================
CREATE TABLE IF NOT EXISTS forecast_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  job_type TEXT CHECK (job_type IN ('full', 'incremental', 'single_sku', 'accuracy_check')),
  status TEXT DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  progress INTEGER DEFAULT 0,
  total_items INTEGER,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_forecast_jobs_org ON forecast_jobs(organization_id);
CREATE INDEX idx_forecast_jobs_status ON forecast_jobs(status);
CREATE INDEX idx_forecast_jobs_created ON forecast_jobs(created_at DESC);

-- =============================================
-- Indian Festival Calendar Table
-- =============================================
CREATE TABLE IF NOT EXISTS indian_festivals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  festival_name TEXT NOT NULL,
  festival_date DATE NOT NULL,
  year INTEGER NOT NULL,
  festival_type TEXT CHECK (festival_type IN ('national', 'regional', 'religious')),
  regions TEXT[], -- Array of state codes or 'all'
  impact_factor DECIMAL(10,4) DEFAULT 1.0, -- Multiplier for demand (1.5 = 50% increase)
  pre_festival_days INTEGER DEFAULT 7,
  post_festival_days INTEGER DEFAULT 3,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(festival_name, year)
);

CREATE INDEX idx_festivals_date ON indian_festivals(festival_date);
CREATE INDEX idx_festivals_year ON indian_festivals(year);

-- =============================================
-- Insert Common Indian Festivals (2024-2026)
-- =============================================
INSERT INTO indian_festivals (festival_name, festival_date, year, festival_type, regions, impact_factor, pre_festival_days, post_festival_days)
VALUES
  -- 2024
  ('Diwali', '2024-11-01', 2024, 'national', ARRAY['all'], 2.0, 14, 7),
  ('Holi', '2024-03-25', 2024, 'national', ARRAY['all'], 1.5, 7, 3),
  ('Raksha Bandhan', '2024-08-19', 2024, 'national', ARRAY['all'], 1.3, 5, 2),
  ('Eid ul-Fitr', '2024-04-11', 2024, 'religious', ARRAY['all'], 1.5, 7, 3),
  ('Eid ul-Adha', '2024-06-17', 2024, 'religious', ARRAY['all'], 1.4, 5, 3),
  ('Christmas', '2024-12-25', 2024, 'national', ARRAY['all'], 1.4, 10, 3),
  ('Pongal', '2024-01-15', 2024, 'regional', ARRAY['TN', 'KA', 'AP'], 1.6, 5, 3),
  ('Onam', '2024-09-15', 2024, 'regional', ARRAY['KL'], 1.5, 7, 3),
  ('Durga Puja', '2024-10-12', 2024, 'regional', ARRAY['WB', 'AS', 'OR'], 1.8, 10, 5),
  
  -- 2025
  ('Diwali', '2025-10-21', 2025, 'national', ARRAY['all'], 2.0, 14, 7),
  ('Holi', '2025-03-14', 2025, 'national', ARRAY['all'], 1.5, 7, 3),
  ('Raksha Bandhan', '2025-08-09', 2025, 'national', ARRAY['all'], 1.3, 5, 2),
  ('Christmas', '2025-12-25', 2025, 'national', ARRAY['all'], 1.4, 10, 3),
  
  -- 2026
  ('Diwali', '2026-11-09', 2026, 'national', ARRAY['all'], 2.0, 14, 7),
  ('Holi', '2026-03-04', 2026, 'national', ARRAY['all'], 1.5, 7, 3),
  ('Christmas', '2026-12-25', 2026, 'national', ARRAY['all'], 1.4, 10, 3)
ON CONFLICT (festival_name, year) DO NOTHING;

-- =============================================
-- Triggers for updated_at
-- =============================================
CREATE OR REPLACE FUNCTION update_forecasting_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_demand_forecasts_updated_at
  BEFORE UPDATE ON demand_forecasts
  FOR EACH ROW
  EXECUTE FUNCTION update_forecasting_updated_at();

CREATE TRIGGER trigger_forecast_accuracy_updated_at
  BEFORE UPDATE ON forecast_accuracy_metrics
  FOR EACH ROW
  EXECUTE FUNCTION update_forecasting_updated_at();

CREATE TRIGGER trigger_reorder_suggestions_updated_at
  BEFORE UPDATE ON reorder_suggestions
  FOR EACH ROW
  EXECUTE FUNCTION update_forecasting_updated_at();

CREATE TRIGGER trigger_stockout_alerts_updated_at
  BEFORE UPDATE ON stockout_alerts
  FOR EACH ROW
  EXECUTE FUNCTION update_forecasting_updated_at();

CREATE TRIGGER trigger_slow_moving_analysis_updated_at
  BEFORE UPDATE ON slow_moving_analysis
  FOR EACH ROW
  EXECUTE FUNCTION update_forecasting_updated_at();

CREATE TRIGGER trigger_forecast_jobs_updated_at
  BEFORE UPDATE ON forecast_jobs
  FOR EACH ROW
  EXECUTE FUNCTION update_forecasting_updated_at();

-- =============================================
-- Row Level Security (RLS)
-- =============================================
ALTER TABLE demand_forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecast_accuracy_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE reorder_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE stockout_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE seasonality_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE slow_moving_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecast_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE indian_festivals ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY demand_forecasts_org_policy ON demand_forecasts
  USING (organization_id IN (
    SELECT organization_id FROM organization_users 
    WHERE user_id = auth.uid()
  ));

CREATE POLICY forecast_accuracy_org_policy ON forecast_accuracy_metrics
  USING (organization_id IN (
    SELECT organization_id FROM organization_users 
    WHERE user_id = auth.uid()
  ));

CREATE POLICY reorder_suggestions_org_policy ON reorder_suggestions
  USING (organization_id IN (
    SELECT organization_id FROM organization_users 
    WHERE user_id = auth.uid()
  ));

CREATE POLICY stockout_alerts_org_policy ON stockout_alerts
  USING (organization_id IN (
    SELECT organization_id FROM organization_users 
    WHERE user_id = auth.uid()
  ));

CREATE POLICY seasonality_patterns_org_policy ON seasonality_patterns
  USING (organization_id IN (
    SELECT organization_id FROM organization_users 
    WHERE user_id = auth.uid()
  ));

CREATE POLICY slow_moving_org_policy ON slow_moving_analysis
  USING (organization_id IN (
    SELECT organization_id FROM organization_users 
    WHERE user_id = auth.uid()
  ));

CREATE POLICY forecast_jobs_org_policy ON forecast_jobs
  USING (organization_id IN (
    SELECT organization_id FROM organization_users 
    WHERE user_id = auth.uid()
  ));

-- Indian festivals are public
CREATE POLICY indian_festivals_public_policy ON indian_festivals
  FOR SELECT
  USING (true);

-- =============================================
-- Helper Functions
-- =============================================

-- Calculate MAPE (Mean Absolute Percentage Error)
CREATE OR REPLACE FUNCTION calculate_mape(
  p_organization_id UUID,
  p_product_id UUID,
  p_start_date DATE,
  p_end_date DATE
) RETURNS DECIMAL AS $$
DECLARE
  v_mape DECIMAL;
BEGIN
  SELECT AVG(ABS(actual - predicted) / NULLIF(actual, 0) * 100)
  INTO v_mape
  FROM (
    SELECT 
      df.predicted_demand as predicted,
      COALESCE(SUM(si.quantity), 0) as actual
    FROM demand_forecasts df
    LEFT JOIN sales_invoices si ON 
      si.organization_id = df.organization_id AND
      si.product_id = df.product_id AND
      si.invoice_date = df.forecast_date
    WHERE df.organization_id = p_organization_id
      AND df.product_id = p_product_id
      AND df.forecast_date BETWEEN p_start_date AND p_end_date
    GROUP BY df.forecast_date, df.predicted_demand
  ) t
  WHERE actual > 0;
  
  RETURN COALESCE(v_mape, 0);
END;
$$ LANGUAGE plpgsql;

-- Get products needing reorder
CREATE OR REPLACE FUNCTION get_products_needing_reorder(
  p_organization_id UUID,
  p_risk_threshold DECIMAL DEFAULT 20.0
) RETURNS TABLE (
  product_id UUID,
  product_name TEXT,
  current_stock DECIMAL,
  reorder_point DECIMAL,
  suggested_quantity DECIMAL,
  stockout_risk DECIMAL,
  urgency_level TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    rs.product_id,
    p.name as product_name,
    rs.current_stock,
    rs.reorder_point,
    rs.suggested_order_quantity,
    rs.stockout_risk,
    rs.urgency_level
  FROM reorder_suggestions rs
  JOIN products p ON p.id = rs.product_id
  WHERE rs.organization_id = p_organization_id
    AND rs.stockout_risk >= p_risk_threshold
    AND rs.status = 'pending'
  ORDER BY rs.stockout_risk DESC, rs.urgency_level;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE demand_forecasts IS 'AI-generated demand forecasts with confidence intervals';
COMMENT ON TABLE forecast_accuracy_metrics IS 'Tracks forecast accuracy over time (MAPE, MAE, RMSE)';
COMMENT ON TABLE reorder_suggestions IS 'Optimal reorder points and quantities based on forecasts';
COMMENT ON TABLE stockout_alerts IS 'Proactive alerts when stockout risk exceeds threshold';
COMMENT ON TABLE seasonality_patterns IS 'Detected seasonal patterns for products and categories';
COMMENT ON TABLE slow_moving_analysis IS 'Identifies slow-moving and dead stock for clearance';
COMMENT ON TABLE indian_festivals IS 'Indian festival calendar for demand spike modeling';
