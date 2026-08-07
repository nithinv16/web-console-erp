-- Quality Control Migration
-- Requirements: 9.7
-- Description: Quality checks, inspection checklists, defect recording, and quarantine functionality

-- =====================================================
-- Quality Check Templates
-- =====================================================

CREATE TABLE IF NOT EXISTS quality_check_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  template_name VARCHAR(255) NOT NULL,
  description TEXT,
  check_type VARCHAR(50) NOT NULL, -- 'incoming', 'in_process', 'final', 'random'
  applicable_to VARCHAR(50) NOT NULL, -- 'product', 'material', 'process'
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, template_name)
);

-- =====================================================
-- Quality Check Items (Checklist Items)
-- =====================================================

CREATE TABLE IF NOT EXISTS quality_check_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_id UUID NOT NULL REFERENCES quality_check_templates(id) ON DELETE CASCADE,
  item_sequence INTEGER NOT NULL,
  check_point VARCHAR(255) NOT NULL,
  description TEXT,
  measurement_type VARCHAR(50) NOT NULL, -- 'pass_fail', 'numeric', 'visual', 'measurement'
  specification TEXT, -- Expected value or range
  tolerance_min DECIMAL(15, 4),
  tolerance_max DECIMAL(15, 4),
  unit_of_measure VARCHAR(50),
  is_critical BOOLEAN DEFAULT false,
  is_required BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- Quality Checks
-- =====================================================

CREATE TABLE IF NOT EXISTS quality_checks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  check_number VARCHAR(50) NOT NULL,
  template_id UUID REFERENCES quality_check_templates(id),
  check_type VARCHAR(50) NOT NULL,
  reference_type VARCHAR(50), -- 'production_order', 'purchase_order', 'sales_order', 'inventory'
  reference_id UUID,
  product_id UUID REFERENCES erp_products(id),
  batch_number VARCHAR(100),
  serial_number VARCHAR(100),
  quantity_inspected DECIMAL(15, 4) NOT NULL,
  quantity_passed DECIMAL(15, 4) DEFAULT 0,
  quantity_failed DECIMAL(15, 4) DEFAULT 0,
  inspector_id UUID REFERENCES profiles(id),
  inspector_name VARCHAR(255),
  inspection_date TIMESTAMP WITH TIME ZONE NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'in_progress', 'completed', 'cancelled'
  overall_result VARCHAR(50), -- 'passed', 'failed', 'conditional'
  notes TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, check_number)
);

-- =====================================================
-- Quality Check Results
-- =====================================================

CREATE TABLE IF NOT EXISTS quality_check_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  quality_check_id UUID NOT NULL REFERENCES quality_checks(id) ON DELETE CASCADE,
  check_item_id UUID REFERENCES quality_check_items(id),
  check_point VARCHAR(255) NOT NULL,
  measurement_type VARCHAR(50) NOT NULL,
  result_value TEXT,
  numeric_value DECIMAL(15, 4),
  result_status VARCHAR(50) NOT NULL, -- 'passed', 'failed', 'na'
  is_within_spec BOOLEAN,
  deviation DECIMAL(15, 4),
  notes TEXT,
  checked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  checked_by UUID REFERENCES profiles(id)
);

-- =====================================================
-- Defects
-- =====================================================

CREATE TABLE IF NOT EXISTS defects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  defect_number VARCHAR(50) NOT NULL,
  quality_check_id UUID REFERENCES quality_checks(id),
  reference_type VARCHAR(50), -- 'production_order', 'purchase_order', 'inventory'
  reference_id UUID,
  product_id UUID REFERENCES erp_products(id),
  batch_number VARCHAR(100),
  serial_number VARCHAR(100),
  defect_type VARCHAR(100) NOT NULL, -- 'dimensional', 'visual', 'functional', 'material', 'packaging'
  defect_category VARCHAR(100), -- 'critical', 'major', 'minor'
  defect_description TEXT NOT NULL,
  quantity_affected DECIMAL(15, 4) NOT NULL,
  root_cause TEXT,
  corrective_action TEXT,
  preventive_action TEXT,
  detected_by UUID REFERENCES profiles(id),
  detected_at TIMESTAMP WITH TIME ZONE NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'open', -- 'open', 'investigating', 'resolved', 'closed'
  resolution_date TIMESTAMP WITH TIME ZONE,
  resolved_by UUID REFERENCES profiles(id),
  cost_impact DECIMAL(15, 2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, defect_number)
);

-- =====================================================
-- Quarantine Records
-- =====================================================

CREATE TABLE IF NOT EXISTS quarantine_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  quarantine_number VARCHAR(50) NOT NULL,
  product_id UUID NOT NULL REFERENCES erp_products(id),
  warehouse_id UUID REFERENCES warehouses(id),
  batch_number VARCHAR(100),
  serial_number VARCHAR(100),
  quantity_quarantined DECIMAL(15, 4) NOT NULL,
  quantity_released DECIMAL(15, 4) DEFAULT 0,
  quantity_scrapped DECIMAL(15, 4) DEFAULT 0,
  reason VARCHAR(255) NOT NULL,
  quality_check_id UUID REFERENCES quality_checks(id),
  defect_id UUID REFERENCES defects(id),
  quarantined_by UUID REFERENCES profiles(id),
  quarantined_at TIMESTAMP WITH TIME ZONE NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'quarantined', -- 'quarantined', 'released', 'scrapped', 'reworked'
  disposition VARCHAR(50), -- 'release', 'scrap', 'rework', 'return_to_supplier'
  disposition_notes TEXT,
  released_by UUID REFERENCES profiles(id),
  released_at TIMESTAMP WITH TIME ZONE,
  location VARCHAR(255), -- Physical location in warehouse
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, quarantine_number)
);

-- =====================================================
-- Quality Metrics
-- =====================================================

CREATE TABLE IF NOT EXISTS quality_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  product_id UUID REFERENCES erp_products(id),
  total_inspected DECIMAL(15, 4) DEFAULT 0,
  total_passed DECIMAL(15, 4) DEFAULT 0,
  total_failed DECIMAL(15, 4) DEFAULT 0,
  pass_rate DECIMAL(5, 2) DEFAULT 0, -- Percentage
  defect_count INTEGER DEFAULT 0,
  critical_defects INTEGER DEFAULT 0,
  major_defects INTEGER DEFAULT 0,
  minor_defects INTEGER DEFAULT 0,
  quarantine_count INTEGER DEFAULT 0,
  quarantine_quantity DECIMAL(15, 4) DEFAULT 0,
  scrap_quantity DECIMAL(15, 4) DEFAULT 0,
  rework_quantity DECIMAL(15, 4) DEFAULT 0,
  cost_of_quality DECIMAL(15, 2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(company_id, metric_date, product_id)
);

-- =====================================================
-- Indexes
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_quality_check_templates_company ON quality_check_templates(company_id);
CREATE INDEX IF NOT EXISTS idx_quality_check_items_template ON quality_check_items(template_id);
CREATE INDEX IF NOT EXISTS idx_quality_checks_company ON quality_checks(company_id);
CREATE INDEX IF NOT EXISTS idx_quality_checks_product ON quality_checks(product_id);
CREATE INDEX IF NOT EXISTS idx_quality_checks_reference ON quality_checks(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_quality_checks_date ON quality_checks(inspection_date);
CREATE INDEX IF NOT EXISTS idx_quality_check_results_check ON quality_check_results(quality_check_id);
CREATE INDEX IF NOT EXISTS idx_defects_company ON defects(company_id);
CREATE INDEX IF NOT EXISTS idx_defects_product ON defects(product_id);
CREATE INDEX IF NOT EXISTS idx_defects_quality_check ON defects(quality_check_id);
CREATE INDEX IF NOT EXISTS idx_defects_status ON defects(status);
CREATE INDEX IF NOT EXISTS idx_quarantine_company ON quarantine_records(company_id);
CREATE INDEX IF NOT EXISTS idx_quarantine_product ON quarantine_records(product_id);
CREATE INDEX IF NOT EXISTS idx_quarantine_warehouse ON quarantine_records(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_quarantine_status ON quarantine_records(status);
CREATE INDEX IF NOT EXISTS idx_quality_metrics_company_date ON quality_metrics(company_id, metric_date);
CREATE INDEX IF NOT EXISTS idx_quality_metrics_product ON quality_metrics(product_id);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

ALTER TABLE quality_check_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_check_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_check_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE defects ENABLE ROW LEVEL SECURITY;
ALTER TABLE quarantine_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_metrics ENABLE ROW LEVEL SECURITY;

-- Quality Check Templates Policies
CREATE POLICY quality_check_templates_select ON quality_check_templates
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_check_templates_insert ON quality_check_templates
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_check_templates_update ON quality_check_templates
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_check_templates_delete ON quality_check_templates
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Quality Check Items Policies
CREATE POLICY quality_check_items_select ON quality_check_items
  FOR SELECT USING (
    template_id IN (
      SELECT id FROM quality_check_templates WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY quality_check_items_insert ON quality_check_items
  FOR INSERT WITH CHECK (
    template_id IN (
      SELECT id FROM quality_check_templates WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY quality_check_items_update ON quality_check_items
  FOR UPDATE USING (
    template_id IN (
      SELECT id FROM quality_check_templates WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY quality_check_items_delete ON quality_check_items
  FOR DELETE USING (
    template_id IN (
      SELECT id FROM quality_check_templates WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Quality Checks Policies
CREATE POLICY quality_checks_select ON quality_checks
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_checks_insert ON quality_checks
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_checks_update ON quality_checks
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_checks_delete ON quality_checks
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Quality Check Results Policies
CREATE POLICY quality_check_results_select ON quality_check_results
  FOR SELECT USING (
    quality_check_id IN (
      SELECT id FROM quality_checks WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY quality_check_results_insert ON quality_check_results
  FOR INSERT WITH CHECK (
    quality_check_id IN (
      SELECT id FROM quality_checks WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY quality_check_results_update ON quality_check_results
  FOR UPDATE USING (
    quality_check_id IN (
      SELECT id FROM quality_checks WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY quality_check_results_delete ON quality_check_results
  FOR DELETE USING (
    quality_check_id IN (
      SELECT id FROM quality_checks WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Defects Policies
CREATE POLICY defects_select ON defects
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY defects_insert ON defects
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY defects_update ON defects
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY defects_delete ON defects
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Quarantine Records Policies
CREATE POLICY quarantine_records_select ON quarantine_records
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quarantine_records_insert ON quarantine_records
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quarantine_records_update ON quarantine_records
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quarantine_records_delete ON quarantine_records
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Quality Metrics Policies
CREATE POLICY quality_metrics_select ON quality_metrics
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_metrics_insert ON quality_metrics
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_metrics_update ON quality_metrics
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY quality_metrics_delete ON quality_metrics
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- =====================================================
-- Functions
-- =====================================================

-- Generate Quality Check Number
CREATE OR REPLACE FUNCTION generate_quality_check_number(p_company_id UUID)
RETURNS VARCHAR(50) AS $$
DECLARE
  v_count INTEGER;
  v_number VARCHAR(50);
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM quality_checks
  WHERE company_id = p_company_id
    AND EXTRACT(YEAR FROM created_at) = EXTRACT(YEAR FROM NOW());
  
  v_number := 'QC-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD((v_count + 1)::TEXT, 5, '0');
  
  RETURN v_number;
END;
$$ LANGUAGE plpgsql;

-- Generate Defect Number
CREATE OR REPLACE FUNCTION generate_defect_number(p_company_id UUID)
RETURNS VARCHAR(50) AS $$
DECLARE
  v_count INTEGER;
  v_number VARCHAR(50);
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM defects
  WHERE company_id = p_company_id
    AND EXTRACT(YEAR FROM created_at) = EXTRACT(YEAR FROM NOW());
  
  v_number := 'DEF-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD((v_count + 1)::TEXT, 5, '0');
  
  RETURN v_number;
END;
$$ LANGUAGE plpgsql;

-- Generate Quarantine Number
CREATE OR REPLACE FUNCTION generate_quarantine_number(p_company_id UUID)
RETURNS VARCHAR(50) AS $$
DECLARE
  v_count INTEGER;
  v_number VARCHAR(50);
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM quarantine_records
  WHERE company_id = p_company_id
    AND EXTRACT(YEAR FROM created_at) = EXTRACT(YEAR FROM NOW());
  
  v_number := 'QTN-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD((v_count + 1)::TEXT, 5, '0');
  
  RETURN v_number;
END;
$$ LANGUAGE plpgsql;

-- Update Quality Metrics
CREATE OR REPLACE FUNCTION update_quality_metrics()
RETURNS TRIGGER AS $$
BEGIN
  -- Update metrics when quality check is completed
  IF NEW.status = 'completed' AND (OLD.status IS NULL OR OLD.status != 'completed') THEN
    INSERT INTO quality_metrics (
      company_id,
      metric_date,
      product_id,
      total_inspected,
      total_passed,
      total_failed,
      pass_rate
    )
    VALUES (
      NEW.company_id,
      DATE(NEW.inspection_date),
      NEW.product_id,
      NEW.quantity_inspected,
      NEW.quantity_passed,
      NEW.quantity_failed,
      CASE WHEN NEW.quantity_inspected > 0 
        THEN (NEW.quantity_passed / NEW.quantity_inspected * 100)
        ELSE 0 
      END
    )
    ON CONFLICT (company_id, metric_date, product_id)
    DO UPDATE SET
      total_inspected = quality_metrics.total_inspected + EXCLUDED.total_inspected,
      total_passed = quality_metrics.total_passed + EXCLUDED.total_passed,
      total_failed = quality_metrics.total_failed + EXCLUDED.total_failed,
      pass_rate = CASE WHEN (quality_metrics.total_inspected + EXCLUDED.total_inspected) > 0
        THEN ((quality_metrics.total_passed + EXCLUDED.total_passed) / 
              (quality_metrics.total_inspected + EXCLUDED.total_inspected) * 100)
        ELSE 0
      END,
      updated_at = NOW();
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_quality_metrics
AFTER INSERT OR UPDATE ON quality_checks
FOR EACH ROW
EXECUTE FUNCTION update_quality_metrics();

-- Update Defect Metrics
CREATE OR REPLACE FUNCTION update_defect_metrics()
RETURNS TRIGGER AS $$
BEGIN
  -- Update metrics when defect is recorded
  INSERT INTO quality_metrics (
    company_id,
    metric_date,
    product_id,
    defect_count,
    critical_defects,
    major_defects,
    minor_defects,
    cost_of_quality
  )
  VALUES (
    NEW.company_id,
    DATE(NEW.detected_at),
    NEW.product_id,
    1,
    CASE WHEN NEW.defect_category = 'critical' THEN 1 ELSE 0 END,
    CASE WHEN NEW.defect_category = 'major' THEN 1 ELSE 0 END,
    CASE WHEN NEW.defect_category = 'minor' THEN 1 ELSE 0 END,
    NEW.cost_impact
  )
  ON CONFLICT (company_id, metric_date, product_id)
  DO UPDATE SET
    defect_count = quality_metrics.defect_count + 1,
    critical_defects = quality_metrics.critical_defects + 
      CASE WHEN EXCLUDED.critical_defects > 0 THEN 1 ELSE 0 END,
    major_defects = quality_metrics.major_defects + 
      CASE WHEN EXCLUDED.major_defects > 0 THEN 1 ELSE 0 END,
    minor_defects = quality_metrics.minor_defects + 
      CASE WHEN EXCLUDED.minor_defects > 0 THEN 1 ELSE 0 END,
    cost_of_quality = quality_metrics.cost_of_quality + EXCLUDED.cost_of_quality,
    updated_at = NOW();
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_defect_metrics
AFTER INSERT ON defects
FOR EACH ROW
EXECUTE FUNCTION update_defect_metrics();

-- Update Quarantine Metrics
CREATE OR REPLACE FUNCTION update_quarantine_metrics()
RETURNS TRIGGER AS $$
BEGIN
  -- Update metrics when item is quarantined
  IF NEW.status = 'quarantined' AND (OLD.status IS NULL OR OLD.status != 'quarantined') THEN
    INSERT INTO quality_metrics (
      company_id,
      metric_date,
      product_id,
      quarantine_count,
      quarantine_quantity
    )
    VALUES (
      NEW.company_id,
      DATE(NEW.quarantined_at),
      NEW.product_id,
      1,
      NEW.quantity_quarantined
    )
    ON CONFLICT (company_id, metric_date, product_id)
    DO UPDATE SET
      quarantine_count = quality_metrics.quarantine_count + 1,
      quarantine_quantity = quality_metrics.quarantine_quantity + EXCLUDED.quarantine_quantity,
      updated_at = NOW();
  END IF;
  
  -- Update scrap/rework quantities
  IF NEW.status IN ('scrapped', 'reworked') AND OLD.status != NEW.status THEN
    UPDATE quality_metrics
    SET
      scrap_quantity = CASE WHEN NEW.status = 'scrapped' 
        THEN scrap_quantity + NEW.quantity_scrapped ELSE scrap_quantity END,
      rework_quantity = CASE WHEN NEW.status = 'reworked' 
        THEN rework_quantity + (NEW.quantity_quarantined - NEW.quantity_released - NEW.quantity_scrapped)
        ELSE rework_quantity END,
      updated_at = NOW()
    WHERE company_id = NEW.company_id
      AND metric_date = DATE(NEW.quarantined_at)
      AND product_id = NEW.product_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_quarantine_metrics
AFTER INSERT OR UPDATE ON quarantine_records
FOR EACH ROW
EXECUTE FUNCTION update_quarantine_metrics();

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE quality_check_templates IS 'Templates for quality inspection checklists';
COMMENT ON TABLE quality_check_items IS 'Individual check points in quality inspection templates';
COMMENT ON TABLE quality_checks IS 'Quality inspection records';
COMMENT ON TABLE quality_check_results IS 'Results of individual check points in quality inspections';
COMMENT ON TABLE defects IS 'Defect records with root cause and corrective actions';
COMMENT ON TABLE quarantine_records IS 'Quarantined inventory records';
COMMENT ON TABLE quality_metrics IS 'Aggregated quality metrics by date and product';

