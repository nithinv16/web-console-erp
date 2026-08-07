-- A/B Testing Framework Migration
-- Requirements: 25.10 - Test different pricing strategies, compare results, roll out winning strategy

-- =====================================================
-- A/B EXPERIMENTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS ab_experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  hypothesis TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'running', 'paused', 'completed', 'cancelled')),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  allocation_method TEXT NOT NULL DEFAULT 'random' CHECK (allocation_method IN ('random', 'customer_segment', 'geographic', 'time_based')),
  allocation_percentage INTEGER NOT NULL DEFAULT 50 CHECK (allocation_percentage BETWEEN 1 AND 99),
  target_sample_size INTEGER NOT NULL DEFAULT 1000,
  primary_metric TEXT NOT NULL DEFAULT 'revenue' CHECK (primary_metric IN ('revenue', 'margin', 'conversion', 'volume', 'aov')),
  secondary_metrics TEXT[] DEFAULT ARRAY['conversion', 'margin'],
  minimum_detectable_effect NUMERIC(5,2) NOT NULL DEFAULT 5.00,
  confidence_level NUMERIC(3,2) NOT NULL DEFAULT 0.95 CHECK (confidence_level BETWEEN 0.80 AND 0.99),
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_ab_experiments_company ON ab_experiments(company_id);
CREATE INDEX IF NOT EXISTS idx_ab_experiments_status ON ab_experiments(status);
CREATE INDEX IF NOT EXISTS idx_ab_experiments_dates ON ab_experiments(start_date, end_date);

-- =====================================================
-- EXPERIMENT VARIANTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS ab_experiment_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES ab_experiments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('control', 'treatment')),
  description TEXT,
  pricing_config JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_ab_variants_experiment ON ab_experiment_variants(experiment_id);
CREATE INDEX IF NOT EXISTS idx_ab_variants_type ON ab_experiment_variants(type);

-- Ensure each experiment has at most one control and one treatment
CREATE UNIQUE INDEX IF NOT EXISTS idx_ab_variants_unique_type 
  ON ab_experiment_variants(experiment_id, type);

-- =====================================================
-- EXPERIMENT ASSIGNMENTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS ab_experiment_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES ab_experiments(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES ab_experiment_variants(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id),
  session_id TEXT,
  assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

-- Indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_ab_assignments_experiment ON ab_experiment_assignments(experiment_id);
CREATE INDEX IF NOT EXISTS idx_ab_assignments_variant ON ab_experiment_assignments(variant_id);
CREATE INDEX IF NOT EXISTS idx_ab_assignments_customer ON ab_experiment_assignments(customer_id);
CREATE INDEX IF NOT EXISTS idx_ab_assignments_session ON ab_experiment_assignments(session_id);

-- Ensure unique assignment per customer/session per experiment
CREATE UNIQUE INDEX IF NOT EXISTS idx_ab_assignments_unique_customer 
  ON ab_experiment_assignments(experiment_id, customer_id) 
  WHERE customer_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_ab_assignments_unique_session 
  ON ab_experiment_assignments(experiment_id, session_id) 
  WHERE session_id IS NOT NULL AND customer_id IS NULL;

-- =====================================================
-- EXPERIMENT EVENTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS ab_experiment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES ab_experiments(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES ab_experiment_variants(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES ab_experiment_assignments(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('view', 'add_to_cart', 'purchase', 'conversion')),
  event_data JSONB DEFAULT '{}',
  revenue NUMERIC(15,2),
  quantity INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for faster lookups and aggregations
CREATE INDEX IF NOT EXISTS idx_ab_events_experiment ON ab_experiment_events(experiment_id);
CREATE INDEX IF NOT EXISTS idx_ab_events_variant ON ab_experiment_events(variant_id);
CREATE INDEX IF NOT EXISTS idx_ab_events_type ON ab_experiment_events(event_type);
CREATE INDEX IF NOT EXISTS idx_ab_events_created ON ab_experiment_events(created_at);

-- =====================================================
-- EXPERIMENT ROLLOUTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS ab_experiment_rollouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL REFERENCES ab_experiments(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES ab_experiment_variants(id) ON DELETE CASCADE,
  rolled_out_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  rolled_out_by UUID NOT NULL REFERENCES profiles(id),
  rollback_at TIMESTAMP WITH TIME ZONE,
  rollback_by UUID REFERENCES profiles(id),
  notes TEXT
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_ab_rollouts_experiment ON ab_experiment_rollouts(experiment_id);

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE ab_experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ab_experiment_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE ab_experiment_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ab_experiment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ab_experiment_rollouts ENABLE ROW LEVEL SECURITY;

-- Policies for ab_experiments
CREATE POLICY "Users can view experiments in their company" ON ab_experiments
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can create experiments in their company" ON ab_experiments
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update experiments in their company" ON ab_experiments
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policies for ab_experiment_variants
CREATE POLICY "Users can view variants for their experiments" ON ab_experiment_variants
  FOR SELECT USING (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can manage variants for their experiments" ON ab_experiment_variants
  FOR ALL USING (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Policies for ab_experiment_assignments
CREATE POLICY "Users can view assignments for their experiments" ON ab_experiment_assignments
  FOR SELECT USING (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create assignments for their experiments" ON ab_experiment_assignments
  FOR INSERT WITH CHECK (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Policies for ab_experiment_events
CREATE POLICY "Users can view events for their experiments" ON ab_experiment_events
  FOR SELECT USING (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create events for their experiments" ON ab_experiment_events
  FOR INSERT WITH CHECK (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Policies for ab_experiment_rollouts
CREATE POLICY "Users can view rollouts for their experiments" ON ab_experiment_rollouts
  FOR SELECT USING (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create rollouts for their experiments" ON ab_experiment_rollouts
  FOR INSERT WITH CHECK (
    experiment_id IN (
      SELECT id FROM ab_experiments WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get experiment metrics summary
CREATE OR REPLACE FUNCTION get_experiment_metrics(p_experiment_id UUID)
RETURNS TABLE (
  variant_id UUID,
  variant_name TEXT,
  variant_type TEXT,
  sample_size BIGINT,
  conversions BIGINT,
  conversion_rate NUMERIC,
  total_revenue NUMERIC,
  average_order_value NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    v.id AS variant_id,
    v.name AS variant_name,
    v.type AS variant_type,
    COUNT(DISTINCT a.id) AS sample_size,
    COUNT(DISTINCT CASE WHEN e.event_type = 'purchase' THEN e.id END) AS conversions,
    CASE 
      WHEN COUNT(DISTINCT a.id) > 0 
      THEN ROUND(COUNT(DISTINCT CASE WHEN e.event_type = 'purchase' THEN e.id END)::NUMERIC / COUNT(DISTINCT a.id) * 100, 2)
      ELSE 0 
    END AS conversion_rate,
    COALESCE(SUM(CASE WHEN e.event_type = 'purchase' THEN e.revenue ELSE 0 END), 0) AS total_revenue,
    CASE 
      WHEN COUNT(DISTINCT CASE WHEN e.event_type = 'purchase' THEN e.id END) > 0 
      THEN ROUND(SUM(CASE WHEN e.event_type = 'purchase' THEN e.revenue ELSE 0 END) / COUNT(DISTINCT CASE WHEN e.event_type = 'purchase' THEN e.id END), 2)
      ELSE 0 
    END AS average_order_value
  FROM ab_experiment_variants v
  LEFT JOIN ab_experiment_assignments a ON a.variant_id = v.id
  LEFT JOIN ab_experiment_events e ON e.assignment_id = a.id
  WHERE v.experiment_id = p_experiment_id
  GROUP BY v.id, v.name, v.type
  ORDER BY v.type;
END;
$$ LANGUAGE plpgsql;

-- Function to auto-complete experiments that have reached target sample size
CREATE OR REPLACE FUNCTION check_experiment_completion()
RETURNS TRIGGER AS $$
DECLARE
  v_experiment ab_experiments%ROWTYPE;
  v_total_assignments BIGINT;
BEGIN
  -- Get experiment details
  SELECT * INTO v_experiment 
  FROM ab_experiments 
  WHERE id = NEW.experiment_id;
  
  -- Only check running experiments
  IF v_experiment.status = 'running' THEN
    -- Count total assignments
    SELECT COUNT(*) INTO v_total_assignments
    FROM ab_experiment_assignments
    WHERE experiment_id = NEW.experiment_id;
    
    -- Auto-complete if target reached
    IF v_total_assignments >= v_experiment.target_sample_size THEN
      UPDATE ab_experiments 
      SET status = 'completed', 
          end_date = CURRENT_DATE,
          updated_at = NOW()
      WHERE id = NEW.experiment_id;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to check experiment completion on new assignments
CREATE TRIGGER trigger_check_experiment_completion
  AFTER INSERT ON ab_experiment_assignments
  FOR EACH ROW
  EXECUTE FUNCTION check_experiment_completion();

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE ab_experiments IS 'A/B testing experiments for pricing strategies';
COMMENT ON TABLE ab_experiment_variants IS 'Variants (control/treatment) for A/B experiments';
COMMENT ON TABLE ab_experiment_assignments IS 'Customer/session assignments to experiment variants';
COMMENT ON TABLE ab_experiment_events IS 'Events tracked during A/B experiments (views, purchases, etc.)';
COMMENT ON TABLE ab_experiment_rollouts IS 'Record of winning variant rollouts';

COMMENT ON COLUMN ab_experiments.allocation_method IS 'Method for assigning users: random, customer_segment, geographic, time_based';
COMMENT ON COLUMN ab_experiments.allocation_percentage IS 'Percentage of traffic to send to treatment variant';
COMMENT ON COLUMN ab_experiments.minimum_detectable_effect IS 'Minimum % change to detect (statistical power)';
COMMENT ON COLUMN ab_experiments.confidence_level IS 'Statistical confidence level (e.g., 0.95 for 95%)';
COMMENT ON COLUMN ab_experiment_variants.pricing_config IS 'JSON config for variant pricing: {type, price_list_id, discount_percentage, etc.}';
