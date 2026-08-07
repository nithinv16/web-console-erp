-- =====================================================
-- Production Completion Migration
-- =====================================================
-- Description: Creates tables and functions for production completion
-- Requirements: 9.4, 9.8
-- =====================================================

-- Finished Goods Receipts Table
CREATE TABLE IF NOT EXISTS finished_goods_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    work_order_number VARCHAR(50) NOT NULL,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    product_name VARCHAR(255) NOT NULL,
    sku VARCHAR(100) NOT NULL,
    quantity_received DECIMAL(15, 4) NOT NULL CHECK (quantity_received > 0),
    quantity_accepted DECIMAL(15, 4) NOT NULL CHECK (quantity_accepted >= 0),
    quantity_rejected DECIMAL(15, 4) DEFAULT 0 CHECK (quantity_rejected >= 0),
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    batch_number VARCHAR(100),
    serial_numbers TEXT[], -- Array of serial numbers
    received_by UUID NOT NULL REFERENCES auth.users(id),
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    quality_checked BOOLEAN DEFAULT FALSE,
    quality_check_notes TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT check_quantities CHECK (quantity_received = quantity_accepted + quantity_rejected)
);

-- Production Cost History Table
CREATE TABLE IF NOT EXISTS production_cost_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    work_order_number VARCHAR(50) NOT NULL,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    quantity_produced DECIMAL(15, 4) NOT NULL,
    material_cost DECIMAL(15, 2) DEFAULT 0,
    labor_cost DECIMAL(15, 2) DEFAULT 0,
    overhead_cost DECIMAL(15, 2) DEFAULT 0,
    scrap_cost DECIMAL(15, 2) DEFAULT 0,
    total_cost DECIMAL(15, 2) NOT NULL,
    cost_per_unit DECIMAL(15, 2) NOT NULL,
    estimated_cost DECIMAL(15, 2) DEFAULT 0,
    cost_variance DECIMAL(15, 2) DEFAULT 0,
    cost_variance_percentage DECIMAL(10, 2) DEFAULT 0,
    calculated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- Indexes
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_finished_goods_receipts_work_order ON finished_goods_receipts(work_order_id);
CREATE INDEX IF NOT EXISTS idx_finished_goods_receipts_product ON finished_goods_receipts(product_id);
CREATE INDEX IF NOT EXISTS idx_finished_goods_receipts_warehouse ON finished_goods_receipts(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_finished_goods_receipts_received_at ON finished_goods_receipts(received_at);

CREATE INDEX IF NOT EXISTS idx_production_cost_history_company ON production_cost_history(company_id);
CREATE INDEX IF NOT EXISTS idx_production_cost_history_work_order ON production_cost_history(work_order_id);
CREATE INDEX IF NOT EXISTS idx_production_cost_history_product ON production_cost_history(product_id);
CREATE INDEX IF NOT EXISTS idx_production_cost_history_calculated_at ON production_cost_history(calculated_at);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

ALTER TABLE finished_goods_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_cost_history ENABLE ROW LEVEL SECURITY;

-- Finished Goods Receipts Policies
CREATE POLICY finished_goods_receipts_select_policy ON finished_goods_receipts
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY finished_goods_receipts_insert_policy ON finished_goods_receipts
    FOR INSERT WITH CHECK (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Production Cost History Policies
CREATE POLICY production_cost_history_select_policy ON production_cost_history
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY production_cost_history_insert_policy ON production_cost_history
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- =====================================================
-- Functions
-- =====================================================

-- Function to add finished goods to inventory
CREATE OR REPLACE FUNCTION add_finished_goods_to_inventory(
    p_product_id UUID,
    p_warehouse_id UUID,
    p_quantity DECIMAL,
    p_batch_number VARCHAR DEFAULT NULL
)
RETURNS VOID AS $
BEGIN
    -- Check if inventory record exists
    IF EXISTS (
        SELECT 1 FROM inventory 
        WHERE product_id = p_product_id 
        AND warehouse_id = p_warehouse_id
        AND (p_batch_number IS NULL OR batch_number = p_batch_number)
    ) THEN
        -- Update existing inventory
        UPDATE inventory
        SET 
            quantity_on_hand = quantity_on_hand + p_quantity,
            quantity_available = quantity_available + p_quantity,
            updated_at = CURRENT_TIMESTAMP
        WHERE product_id = p_product_id
        AND warehouse_id = p_warehouse_id
        AND (p_batch_number IS NULL OR batch_number = p_batch_number);
    ELSE
        -- Insert new inventory record
        INSERT INTO inventory (
            product_id,
            warehouse_id,
            batch_number,
            quantity_on_hand,
            quantity_available,
            quantity_reserved,
            quantity_allocated
        ) VALUES (
            p_product_id,
            p_warehouse_id,
            p_batch_number,
            p_quantity,
            p_quantity,
            0,
            0
        );
    END IF;
END;
$ LANGUAGE plpgsql;

-- Function to calculate production cost
CREATE OR REPLACE FUNCTION calculate_production_cost(p_work_order_id UUID)
RETURNS TABLE (
    material_cost DECIMAL(15, 2),
    labor_cost DECIMAL(15, 2),
    overhead_cost DECIMAL(15, 2),
    scrap_cost DECIMAL(15, 2),
    total_cost DECIMAL(15, 2)
) AS $
DECLARE
    v_material_cost DECIMAL(15, 2) := 0;
    v_labor_cost DECIMAL(15, 2) := 0;
    v_overhead_cost DECIMAL(15, 2) := 0;
    v_scrap_cost DECIMAL(15, 2) := 0;
    v_total_cost DECIMAL(15, 2) := 0;
BEGIN
    -- Calculate material cost
    SELECT COALESCE(SUM(mc.quantity_consumed * p.cost), 0)
    INTO v_material_cost
    FROM material_consumptions mc
    JOIN erp_products p ON mc.product_id = p.id
    WHERE mc.work_order_id = p_work_order_id;
    
    -- Calculate labor cost
    SELECT COALESCE(SUM(labor_cost), 0)
    INTO v_labor_cost
    FROM labor_times
    WHERE work_order_id = p_work_order_id;
    
    -- Calculate scrap cost
    SELECT COALESCE(SUM(cost_impact), 0)
    INTO v_scrap_cost
    FROM scrap_records
    WHERE work_order_id = p_work_order_id;
    
    -- Calculate overhead (20% of material + labor)
    v_overhead_cost := (v_material_cost + v_labor_cost) * 0.20;
    
    -- Calculate total
    v_total_cost := v_material_cost + v_labor_cost + v_overhead_cost + v_scrap_cost;
    
    RETURN QUERY SELECT v_material_cost, v_labor_cost, v_overhead_cost, v_scrap_cost, v_total_cost;
END;
$ LANGUAGE plpgsql;

-- Function to validate material consumption
CREATE OR REPLACE FUNCTION validate_material_consumption(
    p_work_order_id UUID,
    p_quantity_produced DECIMAL,
    p_tolerance_percentage DECIMAL DEFAULT 5
)
RETURNS TABLE (
    product_id UUID,
    product_name VARCHAR,
    sku VARCHAR,
    expected_quantity DECIMAL,
    actual_quantity DECIMAL,
    variance DECIMAL,
    variance_percentage DECIMAL,
    is_within_tolerance BOOLEAN
) AS $
BEGIN
    RETURN QUERY
    SELECT 
        bi.component_id AS product_id,
        p.name AS product_name,
        p.sku,
        (bi.quantity * p_quantity_produced) AS expected_quantity,
        COALESCE(mc.total_consumed, 0) AS actual_quantity,
        COALESCE(mc.total_consumed, 0) - (bi.quantity * p_quantity_produced) AS variance,
        CASE 
            WHEN bi.quantity * p_quantity_produced > 0 THEN
                ((COALESCE(mc.total_consumed, 0) - (bi.quantity * p_quantity_produced)) / (bi.quantity * p_quantity_produced)) * 100
            ELSE 0
        END AS variance_percentage,
        CASE 
            WHEN bi.quantity * p_quantity_produced > 0 THEN
                ABS(((COALESCE(mc.total_consumed, 0) - (bi.quantity * p_quantity_produced)) / (bi.quantity * p_quantity_produced)) * 100) <= p_tolerance_percentage
            ELSE TRUE
        END AS is_within_tolerance
    FROM bom_items bi
    JOIN erp_products p ON bi.component_id = p.id
    JOIN production_orders po ON bi.bom_id = po.product_id
    LEFT JOIN (
        SELECT product_id, SUM(quantity_consumed) AS total_consumed
        FROM material_consumptions
        WHERE work_order_id = p_work_order_id
        GROUP BY product_id
    ) mc ON bi.component_id = mc.product_id
    WHERE po.id = p_work_order_id;
END;
$ LANGUAGE plpgsql;

-- Function to complete production
CREATE OR REPLACE FUNCTION complete_production_order(
    p_work_order_id UUID,
    p_quantity_accepted DECIMAL,
    p_warehouse_id UUID,
    p_batch_number VARCHAR DEFAULT NULL
)
RETURNS BOOLEAN AS $
DECLARE
    v_product_id UUID;
    v_costs RECORD;
BEGIN
    -- Get product ID
    SELECT product_id INTO v_product_id
    FROM production_orders
    WHERE id = p_work_order_id;
    
    IF v_product_id IS NULL THEN
        RAISE EXCEPTION 'Work order not found';
    END IF;
    
    -- Calculate costs
    SELECT * INTO v_costs
    FROM calculate_production_cost(p_work_order_id);
    
    -- Update work order
    UPDATE production_orders
    SET 
        status = 'completed',
        actual_end_date = CURRENT_TIMESTAMP,
        quantity_produced = p_quantity_accepted,
        actual_cost = v_costs.total_cost,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_work_order_id;
    
    -- Add finished goods to inventory
    PERFORM add_finished_goods_to_inventory(
        v_product_id,
        p_warehouse_id,
        p_quantity_accepted,
        p_batch_number
    );
    
    RETURN TRUE;
END;
$ LANGUAGE plpgsql;

-- =====================================================
-- Triggers
-- =====================================================

-- Trigger to save production cost to history on completion
CREATE OR REPLACE FUNCTION save_production_cost_on_completion()
RETURNS TRIGGER AS $
DECLARE
    v_costs RECORD;
    v_company_id UUID;
BEGIN
    IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
        -- Get company ID
        SELECT company_id INTO v_company_id
        FROM production_orders
        WHERE id = NEW.id;
        
        -- Calculate costs
        SELECT * INTO v_costs
        FROM calculate_production_cost(NEW.id);
        
        -- Save to history
        INSERT INTO production_cost_history (
            company_id,
            work_order_id,
            work_order_number,
            product_id,
            quantity_produced,
            material_cost,
            labor_cost,
            overhead_cost,
            scrap_cost,
            total_cost,
            cost_per_unit,
            estimated_cost,
            cost_variance,
            cost_variance_percentage,
            calculated_at
        ) VALUES (
            v_company_id,
            NEW.id,
            NEW.work_order_number,
            NEW.product_id,
            NEW.quantity_produced,
            v_costs.material_cost,
            v_costs.labor_cost,
            v_costs.overhead_cost,
            v_costs.scrap_cost,
            v_costs.total_cost,
            CASE WHEN NEW.quantity_produced > 0 THEN v_costs.total_cost / NEW.quantity_produced ELSE 0 END,
            COALESCE(NEW.estimated_cost, 0),
            v_costs.total_cost - COALESCE(NEW.estimated_cost, 0),
            CASE WHEN NEW.estimated_cost > 0 THEN ((v_costs.total_cost - NEW.estimated_cost) / NEW.estimated_cost) * 100 ELSE 0 END,
            CURRENT_TIMESTAMP
        );
    END IF;
    
    RETURN NEW;
END;
$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_save_production_cost_on_completion ON production_orders;
CREATE TRIGGER trigger_save_production_cost_on_completion
    AFTER UPDATE ON production_orders
    FOR EACH ROW
    EXECUTE FUNCTION save_production_cost_on_completion();

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE finished_goods_receipts IS 'Records finished goods received from production';
COMMENT ON TABLE production_cost_history IS 'Historical record of production costs';

COMMENT ON FUNCTION add_finished_goods_to_inventory IS 'Adds finished goods to inventory after production completion';
COMMENT ON FUNCTION calculate_production_cost IS 'Calculates total production cost including material, labor, overhead, and scrap';
COMMENT ON FUNCTION validate_material_consumption IS 'Validates actual material consumption against BOM requirements';
COMMENT ON FUNCTION complete_production_order IS 'Completes a production order and updates inventory';

-- =====================================================
-- Completion Message
-- =====================================================

DO $
BEGIN
    RAISE NOTICE 'Production Completion migration completed successfully';
    RAISE NOTICE 'Created tables: finished_goods_receipts, production_cost_history';
    RAISE NOTICE 'Created indexes for performance optimization';
    RAISE NOTICE 'Enabled Row Level Security (RLS) policies';
    RAISE NOTICE 'Created functions: add_finished_goods_to_inventory, calculate_production_cost, validate_material_consumption, complete_production_order';
    RAISE NOTICE 'Created trigger: save_production_cost_on_completion';
END $;
