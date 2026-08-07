-- =====================================================
-- Work Order & Shop Floor Migration
-- =====================================================
-- Description: Creates tables and functions for work order execution and shop floor management
-- Requirements: 9.3
-- =====================================================

-- Work Order Executions Table
CREATE TABLE IF NOT EXISTS work_order_executions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    operation_sequence INTEGER DEFAULT 1,
    operation_name VARCHAR(255),
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'paused')),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    paused_at TIMESTAMP WITH TIME ZONE,
    assigned_to UUID REFERENCES auth.users(id),
    workstation_id UUID,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Material Consumptions Table
CREATE TABLE IF NOT EXISTS material_consumptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    product_name VARCHAR(255) NOT NULL,
    sku VARCHAR(100) NOT NULL,
    quantity_consumed DECIMAL(15, 4) NOT NULL CHECK (quantity_consumed > 0),
    unit_of_measure VARCHAR(50),
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    batch_number VARCHAR(100),
    serial_number VARCHAR(100),
    consumed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    consumed_by UUID NOT NULL REFERENCES auth.users(id),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Labor Times Table
CREATE TABLE IF NOT EXISTS labor_times (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES auth.users(id),
    employee_name VARCHAR(255) NOT NULL,
    operation_name VARCHAR(255),
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE,
    duration_hours DECIMAL(10, 2),
    hourly_rate DECIMAL(10, 2),
    labor_cost DECIMAL(15, 2),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Scrap Records Table
CREATE TABLE IF NOT EXISTS scrap_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    quantity_scrapped DECIMAL(15, 4) NOT NULL CHECK (quantity_scrapped > 0),
    reason TEXT NOT NULL,
    scrap_type VARCHAR(20) NOT NULL CHECK (scrap_type IN ('material', 'production', 'quality')),
    cost_impact DECIMAL(15, 2) DEFAULT 0,
    recorded_by UUID NOT NULL REFERENCES auth.users(id),
    recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- Indexes
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_work_order_executions_work_order ON work_order_executions(work_order_id);
CREATE INDEX IF NOT EXISTS idx_work_order_executions_status ON work_order_executions(status);
CREATE INDEX IF NOT EXISTS idx_work_order_executions_assigned_to ON work_order_executions(assigned_to);

CREATE INDEX IF NOT EXISTS idx_material_consumptions_work_order ON material_consumptions(work_order_id);
CREATE INDEX IF NOT EXISTS idx_material_consumptions_product ON material_consumptions(product_id);
CREATE INDEX IF NOT EXISTS idx_material_consumptions_warehouse ON material_consumptions(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_material_consumptions_consumed_at ON material_consumptions(consumed_at);

CREATE INDEX IF NOT EXISTS idx_labor_times_work_order ON labor_times(work_order_id);
CREATE INDEX IF NOT EXISTS idx_labor_times_employee ON labor_times(employee_id);
CREATE INDEX IF NOT EXISTS idx_labor_times_start_time ON labor_times(start_time);

CREATE INDEX IF NOT EXISTS idx_scrap_records_work_order ON scrap_records(work_order_id);
CREATE INDEX IF NOT EXISTS idx_scrap_records_product ON scrap_records(product_id);
CREATE INDEX IF NOT EXISTS idx_scrap_records_type ON scrap_records(scrap_type);
CREATE INDEX IF NOT EXISTS idx_scrap_records_recorded_at ON scrap_records(recorded_at);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

ALTER TABLE work_order_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_consumptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE labor_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE scrap_records ENABLE ROW LEVEL SECURITY;

-- Work Order Executions Policies
CREATE POLICY work_order_executions_select_policy ON work_order_executions
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY work_order_executions_insert_policy ON work_order_executions
    FOR INSERT WITH CHECK (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY work_order_executions_update_policy ON work_order_executions
    FOR UPDATE USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Material Consumptions Policies
CREATE POLICY material_consumptions_select_policy ON material_consumptions
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY material_consumptions_insert_policy ON material_consumptions
    FOR INSERT WITH CHECK (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Labor Times Policies
CREATE POLICY labor_times_select_policy ON labor_times
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY labor_times_insert_policy ON labor_times
    FOR INSERT WITH CHECK (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY labor_times_update_policy ON labor_times
    FOR UPDATE USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Scrap Records Policies
CREATE POLICY scrap_records_select_policy ON scrap_records
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY scrap_records_insert_policy ON scrap_records
    FOR INSERT WITH CHECK (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- =====================================================
-- Functions
-- =====================================================

-- Function to consume inventory
CREATE OR REPLACE FUNCTION consume_inventory(
    p_product_id UUID,
    p_warehouse_id UUID,
    p_quantity DECIMAL,
    p_batch_number VARCHAR DEFAULT NULL
)
RETURNS VOID AS $
BEGIN
    UPDATE inventory
    SET 
        quantity_on_hand = quantity_on_hand - p_quantity,
        quantity_available = quantity_available - p_quantity,
        updated_at = CURRENT_TIMESTAMP
    WHERE product_id = p_product_id
    AND warehouse_id = p_warehouse_id
    AND (p_batch_number IS NULL OR batch_number = p_batch_number);
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inventory not found for product % in warehouse %', p_product_id, p_warehouse_id;
    END IF;
END;
$ LANGUAGE plpgsql;

-- Function to update work order execution timestamp
CREATE OR REPLACE FUNCTION update_work_order_execution_timestamp()
RETURNS TRIGGER AS $
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$ LANGUAGE plpgsql;

-- Trigger for work order executions
DROP TRIGGER IF EXISTS trigger_update_work_order_execution_timestamp ON work_order_executions;
CREATE TRIGGER trigger_update_work_order_execution_timestamp
    BEFORE UPDATE ON work_order_executions
    FOR EACH ROW
    EXECUTE FUNCTION update_work_order_execution_timestamp();

-- Function to update labor time timestamp
CREATE OR REPLACE FUNCTION update_labor_time_timestamp()
RETURNS TRIGGER AS $
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$ LANGUAGE plpgsql;

-- Trigger for labor times
DROP TRIGGER IF EXISTS trigger_update_labor_time_timestamp ON labor_times;
CREATE TRIGGER trigger_update_labor_time_timestamp
    BEFORE UPDATE ON labor_times
    FOR EACH ROW
    EXECUTE FUNCTION update_labor_time_timestamp();

-- =====================================================
-- Views
-- =====================================================

-- Work in Progress View
CREATE OR REPLACE VIEW work_in_progress_view AS
SELECT 
    po.id AS work_order_id,
    po.company_id,
    po.work_order_number,
    po.product_id,
    p.name AS product_name,
    po.quantity_to_produce - po.quantity_produced AS quantity_in_progress,
    po.quantity_produced AS quantity_completed,
    COALESCE(SUM(sr.quantity_scrapped), 0) AS quantity_scrapped,
    po.status,
    woe.operation_name AS current_operation,
    CASE 
        WHEN po.quantity_to_produce > 0 THEN 
            (po.quantity_produced / po.quantity_to_produce * 100)
        ELSE 0 
    END AS progress_percentage,
    po.planned_end_date AS estimated_completion,
    COALESCE(SUM(mc.quantity_consumed * p2.cost), 0) AS material_cost,
    COALESCE(SUM(lt.labor_cost), 0) AS labor_cost,
    0 AS overhead_cost,
    COALESCE(SUM(mc.quantity_consumed * p2.cost), 0) + COALESCE(SUM(lt.labor_cost), 0) AS total_cost,
    po.created_at,
    po.updated_at
FROM production_orders po
LEFT JOIN erp_products p ON po.product_id = p.id
LEFT JOIN work_order_executions woe ON po.id = woe.work_order_id AND woe.status = 'in_progress'
LEFT JOIN material_consumptions mc ON po.id = mc.work_order_id
LEFT JOIN erp_products p2 ON mc.product_id = p2.id
LEFT JOIN labor_times lt ON po.id = lt.work_order_id
LEFT JOIN scrap_records sr ON po.id = sr.work_order_id
WHERE po.status IN ('in_progress', 'on_hold')
GROUP BY 
    po.id, po.company_id, po.work_order_number, po.product_id, p.name,
    po.quantity_to_produce, po.quantity_produced, po.status, woe.operation_name,
    po.planned_end_date, po.created_at, po.updated_at;

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE work_order_executions IS 'Stores work order execution details and status';
COMMENT ON TABLE material_consumptions IS 'Records material consumption during production';
COMMENT ON TABLE labor_times IS 'Tracks labor time spent on work orders';
COMMENT ON TABLE scrap_records IS 'Records scrap and waste during production';

COMMENT ON VIEW work_in_progress_view IS 'Provides real-time view of work in progress with costs';

COMMENT ON FUNCTION consume_inventory IS 'Consumes inventory for production';

-- =====================================================
-- Completion Message
-- =====================================================

DO $
BEGIN
    RAISE NOTICE 'Work Order & Shop Floor migration completed successfully';
    RAISE NOTICE 'Created tables: work_order_executions, material_consumptions, labor_times, scrap_records';
    RAISE NOTICE 'Created view: work_in_progress_view';
    RAISE NOTICE 'Created indexes for performance optimization';
    RAISE NOTICE 'Enabled Row Level Security (RLS) policies';
    RAISE NOTICE 'Created functions: consume_inventory';
END $;
