-- =====================================================
-- Production Order Management Migration
-- =====================================================
-- Description: Creates tables and functions for production order management
-- Requirements: 9.2, 9.6, 9.9
-- =====================================================

-- Production Orders Table
CREATE TABLE IF NOT EXISTS production_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    work_order_number VARCHAR(50) NOT NULL,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    sales_order_id UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
    quantity_to_produce DECIMAL(15, 4) NOT NULL CHECK (quantity_to_produce > 0),
    quantity_produced DECIMAL(15, 4) DEFAULT 0 CHECK (quantity_produced >= 0),
    status VARCHAR(20) DEFAULT 'planned' CHECK (status IN ('planned', 'released', 'in_progress', 'completed', 'cancelled', 'on_hold')),
    priority VARCHAR(20) DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    production_line_id UUID,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
    planned_start_date DATE,
    planned_end_date DATE,
    actual_start_date TIMESTAMP WITH TIME ZONE,
    actual_end_date TIMESTAMP WITH TIME ZONE,
    due_date DATE,
    estimated_cost DECIMAL(15, 2),
    actual_cost DECIMAL(15, 2),
    notes TEXT,
    created_by UUID REFERENCES auth.users(id),
    assigned_to UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, work_order_number)
);

-- Material Requirements Table
CREATE TABLE IF NOT EXISTS material_requirements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    product_name VARCHAR(255) NOT NULL,
    sku VARCHAR(100) NOT NULL,
    required_quantity DECIMAL(15, 4) NOT NULL,
    available_quantity DECIMAL(15, 4) DEFAULT 0,
    reserved_quantity DECIMAL(15, 4) DEFAULT 0,
    allocated_quantity DECIMAL(15, 4) DEFAULT 0,
    shortage DECIMAL(15, 4) DEFAULT 0,
    unit_of_measure VARCHAR(50),
    is_available BOOLEAN DEFAULT FALSE,
    warehouse_id UUID REFERENCES warehouses(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Material Reservations Table
CREATE TABLE IF NOT EXISTS material_reservations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    batch_number VARCHAR(100),
    serial_number VARCHAR(100),
    quantity_reserved DECIMAL(15, 4) NOT NULL,
    quantity_consumed DECIMAL(15, 4) DEFAULT 0,
    reserved_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    reserved_by UUID NOT NULL REFERENCES auth.users(id),
    status VARCHAR(20) DEFAULT 'reserved' CHECK (status IN ('reserved', 'consumed', 'released')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Production Schedules Table
CREATE TABLE IF NOT EXISTS production_schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    production_line_id UUID,
    scheduled_date DATE NOT NULL,
    scheduled_start_time TIME,
    scheduled_end_time TIME,
    estimated_duration_hours DECIMAL(8, 2),
    priority_score INTEGER DEFAULT 0,
    status VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled', 'rescheduled')),
    actual_start_time TIMESTAMP WITH TIME ZONE,
    actual_end_time TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- Indexes
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_production_orders_company ON production_orders(company_id);
CREATE INDEX IF NOT EXISTS idx_production_orders_product ON production_orders(product_id);
CREATE INDEX IF NOT EXISTS idx_production_orders_status ON production_orders(status);
CREATE INDEX IF NOT EXISTS idx_production_orders_priority ON production_orders(priority);
CREATE INDEX IF NOT EXISTS idx_production_orders_warehouse ON production_orders(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_production_orders_due_date ON production_orders(due_date);
CREATE INDEX IF NOT EXISTS idx_production_orders_sales_order ON production_orders(sales_order_id);

CREATE INDEX IF NOT EXISTS idx_material_requirements_work_order ON material_requirements(work_order_id);
CREATE INDEX IF NOT EXISTS idx_material_requirements_product ON material_requirements(product_id);
CREATE INDEX IF NOT EXISTS idx_material_requirements_warehouse ON material_requirements(warehouse_id);

CREATE INDEX IF NOT EXISTS idx_material_reservations_work_order ON material_reservations(work_order_id);
CREATE INDEX IF NOT EXISTS idx_material_reservations_product ON material_reservations(product_id);
CREATE INDEX IF NOT EXISTS idx_material_reservations_warehouse ON material_reservations(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_material_reservations_status ON material_reservations(status);

CREATE INDEX IF NOT EXISTS idx_production_schedules_company ON production_schedules(company_id);
CREATE INDEX IF NOT EXISTS idx_production_schedules_work_order ON production_schedules(work_order_id);
CREATE INDEX IF NOT EXISTS idx_production_schedules_date ON production_schedules(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_production_schedules_status ON production_schedules(status);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

ALTER TABLE production_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_schedules ENABLE ROW LEVEL SECURITY;

-- Production Orders Policies
CREATE POLICY production_orders_select_policy ON production_orders
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY production_orders_insert_policy ON production_orders
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY production_orders_update_policy ON production_orders
    FOR UPDATE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY production_orders_delete_policy ON production_orders
    FOR DELETE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Material Requirements Policies
CREATE POLICY material_requirements_select_policy ON material_requirements
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY material_requirements_insert_policy ON material_requirements
    FOR INSERT WITH CHECK (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY material_requirements_update_policy ON material_requirements
    FOR UPDATE USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Material Reservations Policies
CREATE POLICY material_reservations_select_policy ON material_reservations
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY material_reservations_insert_policy ON material_reservations
    FOR INSERT WITH CHECK (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY material_reservations_update_policy ON material_reservations
    FOR UPDATE USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Production Schedules Policies
CREATE POLICY production_schedules_select_policy ON production_schedules
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY production_schedules_insert_policy ON production_schedules
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY production_schedules_update_policy ON production_schedules
    FOR UPDATE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- =====================================================
-- Functions
-- =====================================================

-- Function to generate work order number
CREATE OR REPLACE FUNCTION generate_work_order_number(p_company_id UUID)
RETURNS VARCHAR AS $
DECLARE
    v_count INTEGER;
    v_number VARCHAR;
BEGIN
    -- Get count of production orders for this company
    SELECT COUNT(*) INTO v_count
    FROM production_orders
    WHERE company_id = p_company_id;
    
    -- Generate number with format WO-YYYYMMDD-XXXX
    v_number := 'WO-' || TO_CHAR(CURRENT_DATE, 'YYYYMMDD') || '-' || LPAD((v_count + 1)::TEXT, 4, '0');
    
    RETURN v_number;
END;
$ LANGUAGE plpgsql;

-- Function to update production order timestamps
CREATE OR REPLACE FUNCTION update_production_order_timestamp()
RETURNS TRIGGER AS $
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$ LANGUAGE plpgsql;

-- Trigger for production orders
DROP TRIGGER IF EXISTS trigger_update_production_order_timestamp ON production_orders;
CREATE TRIGGER trigger_update_production_order_timestamp
    BEFORE UPDATE ON production_orders
    FOR EACH ROW
    EXECUTE FUNCTION update_production_order_timestamp();

-- Function to update inventory reservation
CREATE OR REPLACE FUNCTION update_inventory_reservation(
    p_product_id UUID,
    p_warehouse_id UUID,
    p_quantity DECIMAL
)
RETURNS VOID AS $
BEGIN
    UPDATE inventory
    SET 
        quantity_reserved = quantity_reserved + p_quantity,
        quantity_available = quantity_available - p_quantity,
        updated_at = CURRENT_TIMESTAMP
    WHERE product_id = p_product_id
    AND warehouse_id = p_warehouse_id;
END;
$ LANGUAGE plpgsql;

-- Function to calculate priority score for scheduling
CREATE OR REPLACE FUNCTION calculate_priority_score(
    p_priority VARCHAR,
    p_due_date DATE
)
RETURNS INTEGER AS $
DECLARE
    v_priority_score INTEGER := 0;
    v_days_until_due INTEGER;
BEGIN
    -- Base score from priority
    CASE p_priority
        WHEN 'urgent' THEN v_priority_score := 100;
        WHEN 'high' THEN v_priority_score := 75;
        WHEN 'medium' THEN v_priority_score := 50;
        WHEN 'low' THEN v_priority_score := 25;
    END CASE;
    
    -- Add urgency based on due date
    IF p_due_date IS NOT NULL THEN
        v_days_until_due := p_due_date - CURRENT_DATE;
        
        IF v_days_until_due < 0 THEN
            -- Overdue
            v_priority_score := v_priority_score + 50;
        ELSIF v_days_until_due <= 3 THEN
            -- Due within 3 days
            v_priority_score := v_priority_score + 30;
        ELSIF v_days_until_due <= 7 THEN
            -- Due within a week
            v_priority_score := v_priority_score + 15;
        END IF;
    END IF;
    
    RETURN v_priority_score;
END;
$ LANGUAGE plpgsql;

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE production_orders IS 'Stores production orders (work orders) for manufacturing';
COMMENT ON TABLE material_requirements IS 'Stores material requirements for production orders';
COMMENT ON TABLE material_reservations IS 'Stores material reservations for production orders';
COMMENT ON TABLE production_schedules IS 'Stores production schedules for work orders';

COMMENT ON FUNCTION generate_work_order_number IS 'Generates unique work order numbers';
COMMENT ON FUNCTION update_inventory_reservation IS 'Updates inventory reservation quantities';
COMMENT ON FUNCTION calculate_priority_score IS 'Calculates priority score for production scheduling';

-- =====================================================
-- Completion Message
-- =====================================================

DO $
BEGIN
    RAISE NOTICE 'Production Order Management migration completed successfully';
    RAISE NOTICE 'Created tables: production_orders, material_requirements, material_reservations, production_schedules';
    RAISE NOTICE 'Created indexes for performance optimization';
    RAISE NOTICE 'Enabled Row Level Security (RLS) policies';
    RAISE NOTICE 'Created functions: generate_work_order_number, update_inventory_reservation, calculate_priority_score';
END $;
