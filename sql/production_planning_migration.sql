-- Production Planning Migration
-- Adds capacity resources table and related functions for production planning
-- Requirements: 9.2, 9.5, 9.6

-- =====================================================
-- CAPACITY RESOURCES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS capacity_resources (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  resource_type VARCHAR(50) NOT NULL CHECK (resource_type IN ('machine', 'labor', 'production_line', 'workstation')),
  resource_name VARCHAR(255) NOT NULL,
  resource_code VARCHAR(50),
  capacity_per_hour DECIMAL(10, 2) NOT NULL DEFAULT 0,
  capacity_per_day DECIMAL(10, 2) NOT NULL DEFAULT 0,
  available_hours_per_day DECIMAL(5, 2) NOT NULL DEFAULT 8,
  efficiency_percentage DECIMAL(5, 2) NOT NULL DEFAULT 100,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'inactive')),
  cost_per_hour DECIMAL(10, 2),
  location VARCHAR(255),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES profiles(id),
  UNIQUE(company_id, resource_code)
);

-- Indexes for capacity_resources
CREATE INDEX IF NOT EXISTS idx_capacity_resources_company ON capacity_resources(company_id);
CREATE INDEX IF NOT EXISTS idx_capacity_resources_status ON capacity_resources(status);
CREATE INDEX IF NOT EXISTS idx_capacity_resources_type ON capacity_resources(resource_type);

-- RLS Policies for capacity_resources
ALTER TABLE capacity_resources ENABLE ROW LEVEL SECURITY;

CREATE POLICY capacity_resources_select_policy ON capacity_resources
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY capacity_resources_insert_policy ON capacity_resources
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY capacity_resources_update_policy ON capacity_resources
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY capacity_resources_delete_policy ON capacity_resources
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- =====================================================
-- PRODUCTION SCHEDULES TABLE (if not exists)
-- =====================================================

CREATE TABLE IF NOT EXISTS production_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  production_line_id UUID REFERENCES capacity_resources(id) ON DELETE SET NULL,
  scheduled_date DATE NOT NULL,
  scheduled_start_time TIME,
  scheduled_end_time TIME,
  estimated_duration_hours DECIMAL(10, 2),
  priority_score INTEGER DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled', 'rescheduled')),
  actual_start_time TIMESTAMP WITH TIME ZONE,
  actual_end_time TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  created_by UUID REFERENCES profiles(id)
);

-- Indexes for production_schedules
CREATE INDEX IF NOT EXISTS idx_production_schedules_company ON production_schedules(company_id);
CREATE INDEX IF NOT EXISTS idx_production_schedules_work_order ON production_schedules(work_order_id);
CREATE INDEX IF NOT EXISTS idx_production_schedules_date ON production_schedules(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_production_schedules_status ON production_schedules(status);

-- RLS Policies for production_schedules
ALTER TABLE production_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY production_schedules_select_policy ON production_schedules
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY production_schedules_insert_policy ON production_schedules
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY production_schedules_update_policy ON production_schedules
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY production_schedules_delete_policy ON production_schedules
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- =====================================================
-- MATERIAL REQUIREMENTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS material_requirements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  required_quantity DECIMAL(15, 4) NOT NULL,
  available_quantity DECIMAL(15, 4) DEFAULT 0,
  reserved_quantity DECIMAL(15, 4) DEFAULT 0,
  allocated_quantity DECIMAL(15, 4) DEFAULT 0,
  shortage DECIMAL(15, 4) DEFAULT 0,
  unit_of_measure VARCHAR(50),
  is_available BOOLEAN DEFAULT false,
  warehouse_id UUID REFERENCES warehouses(id),
  required_date DATE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for material_requirements
CREATE INDEX IF NOT EXISTS idx_material_requirements_company ON material_requirements(company_id);
CREATE INDEX IF NOT EXISTS idx_material_requirements_work_order ON material_requirements(work_order_id);
CREATE INDEX IF NOT EXISTS idx_material_requirements_product ON material_requirements(product_id);
CREATE INDEX IF NOT EXISTS idx_material_requirements_availability ON material_requirements(is_available);

-- RLS Policies for material_requirements
ALTER TABLE material_requirements ENABLE ROW LEVEL SECURITY;

CREATE POLICY material_requirements_select_policy ON material_requirements
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY material_requirements_insert_policy ON material_requirements
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY material_requirements_update_policy ON material_requirements
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY material_requirements_delete_policy ON material_requirements
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- =====================================================
-- MATERIAL RESERVATIONS TABLE (if not exists)
-- =====================================================

CREATE TABLE IF NOT EXISTS material_reservations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  batch_number VARCHAR(100),
  serial_number VARCHAR(100),
  quantity_reserved DECIMAL(15, 4) NOT NULL,
  quantity_consumed DECIMAL(15, 4) DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'consumed', 'released')),
  reserved_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  reserved_by UUID REFERENCES profiles(id),
  consumed_at TIMESTAMP WITH TIME ZONE,
  released_at TIMESTAMP WITH TIME ZONE,
  notes TEXT
);

-- Indexes for material_reservations
CREATE INDEX IF NOT EXISTS idx_material_reservations_company ON material_reservations(company_id);
CREATE INDEX IF NOT EXISTS idx_material_reservations_work_order ON material_reservations(work_order_id);
CREATE INDEX IF NOT EXISTS idx_material_reservations_product ON material_reservations(product_id);
CREATE INDEX IF NOT EXISTS idx_material_reservations_status ON material_reservations(status);

-- RLS Policies for material_reservations
ALTER TABLE material_reservations ENABLE ROW LEVEL SECURITY;

CREATE POLICY material_reservations_select_policy ON material_reservations
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY material_reservations_insert_policy ON material_reservations
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY material_reservations_update_policy ON material_reservations
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY material_reservations_delete_policy ON material_reservations
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update inventory reservation
CREATE OR REPLACE FUNCTION update_inventory_reservation(
  p_product_id UUID,
  p_warehouse_id UUID,
  p_quantity DECIMAL
)
RETURNS VOID AS $$
BEGIN
  UPDATE current_inventory
  SET 
    reserved_quantity = reserved_quantity + p_quantity,
    available_quantity = quantity - (reserved_quantity + p_quantity),
    updated_at = CURRENT_TIMESTAMP
  WHERE product_id = p_product_id
    AND warehouse_id = p_warehouse_id;
    
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory record not found for product % in warehouse %', p_product_id, p_warehouse_id;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate resource utilization
CREATE OR REPLACE FUNCTION calculate_resource_utilization(
  p_resource_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS TABLE (
  total_capacity DECIMAL,
  allocated_capacity DECIMAL,
  available_capacity DECIMAL,
  utilization_percentage DECIMAL
) AS $$
DECLARE
  v_capacity_per_day DECIMAL;
  v_working_days INTEGER;
  v_total_capacity DECIMAL;
  v_allocated DECIMAL;
BEGIN
  -- Get resource capacity
  SELECT capacity_per_day INTO v_capacity_per_day
  FROM capacity_resources
  WHERE id = p_resource_id;
  
  -- Calculate working days (simplified - excludes weekends)
  v_working_days := (p_end_date - p_start_date) * 5 / 7;
  v_total_capacity := v_capacity_per_day * v_working_days;
  
  -- Calculate allocated capacity from schedules
  SELECT COALESCE(SUM(estimated_duration_hours), 0) INTO v_allocated
  FROM production_schedules
  WHERE production_line_id = p_resource_id
    AND scheduled_date BETWEEN p_start_date AND p_end_date
    AND status IN ('scheduled', 'in_progress');
  
  RETURN QUERY SELECT
    v_total_capacity,
    v_allocated,
    v_total_capacity - v_allocated,
    CASE WHEN v_total_capacity > 0 THEN (v_allocated / v_total_capacity * 100) ELSE 0 END;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_capacity_resources_updated_at
  BEFORE UPDATE ON capacity_resources
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_production_schedules_updated_at
  BEFORE UPDATE ON production_schedules
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_material_requirements_updated_at
  BEFORE UPDATE ON material_requirements
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- SAMPLE DATA (Optional - for testing)
-- =====================================================

-- Insert sample capacity resources
-- Uncomment to add sample data
/*
INSERT INTO capacity_resources (company_id, resource_type, resource_name, resource_code, capacity_per_hour, capacity_per_day, available_hours_per_day, efficiency_percentage, status)
SELECT 
  c.id,
  'production_line',
  'Production Line 1',
  'PL-001',
  10,
  80,
  8,
  95,
  'active'
FROM companies c
LIMIT 1;

INSERT INTO capacity_resources (company_id, resource_type, resource_name, resource_code, capacity_per_hour, capacity_per_day, available_hours_per_day, efficiency_percentage, status)
SELECT 
  c.id,
  'machine',
  'CNC Machine 1',
  'CNC-001',
  5,
  40,
  8,
  90,
  'active'
FROM companies c
LIMIT 1;
*/

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE capacity_resources IS 'Stores production capacity resources (machines, labor, production lines)';
COMMENT ON TABLE production_schedules IS 'Stores production schedules for work orders';
COMMENT ON TABLE material_requirements IS 'Stores material requirements for production orders';
COMMENT ON TABLE material_reservations IS 'Stores material reservations for production orders';

COMMENT ON FUNCTION update_inventory_reservation IS 'Updates inventory reserved quantity';
COMMENT ON FUNCTION calculate_resource_utilization IS 'Calculates resource utilization for a date range';
