-- =====================================================
-- RBAC and Foundation Migration Script
-- Task 1: Database Schema Enhancement
-- =====================================================
-- This script creates RBAC tables, enhances profiles,
-- adds batch/serial tracking, indexes, RLS policies,
-- and database functions for the ERP system
-- =====================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";

-- =====================================================
-- PART 1: RBAC TABLES
-- =====================================================

-- Roles table: Define system and custom roles
CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    permissions JSONB NOT NULL DEFAULT '{}',
    is_system_role BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, code)
);

-- User roles junction table: Many-to-many relationship
CREATE TABLE IF NOT EXISTS user_roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    role_id UUID REFERENCES roles(id) ON DELETE CASCADE,
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES auth.users(id),
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    UNIQUE(user_id, role_id, company_id)
);

-- =====================================================
-- PART 2: ENHANCE PROFILES TABLE
-- =====================================================

-- Add RBAC fields to profiles table
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES departments(id);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS employee_id UUID REFERENCES employees(id);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS permissions JSONB DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_login TIMESTAMP WITH TIME ZONE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP WITH TIME ZONE;

-- =====================================================
-- PART 3: BATCH AND SERIAL TRACKING TABLES
-- =====================================================

-- Batch tracking table
CREATE TABLE IF NOT EXISTS batch_tracking (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    product_id UUID REFERENCES erp_products(id) ON DELETE CASCADE,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
    batch_number VARCHAR(100) NOT NULL,
    manufacturing_date DATE,
    expiry_date DATE,
    quantity INTEGER NOT NULL DEFAULT 0,
    reserved_quantity INTEGER DEFAULT 0,
    available_quantity INTEGER GENERATED ALWAYS AS (quantity - reserved_quantity) STORED,
    unit_cost DECIMAL(12,2),
    supplier_id UUID REFERENCES suppliers(id),
    purchase_order_id UUID REFERENCES purchase_orders(id),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'quarantine', 'expired', 'consumed')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, product_id, warehouse_id, batch_number)
);

-- Serial number tracking table
CREATE TABLE IF NOT EXISTS serial_tracking (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    product_id UUID REFERENCES erp_products(id) ON DELETE CASCADE,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
    serial_number VARCHAR(100) NOT NULL,
    batch_number VARCHAR(100),
    manufacturing_date DATE,
    warranty_expiry_date DATE,
    status VARCHAR(20) DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold', 'defective', 'returned')),
    purchase_order_id UUID REFERENCES purchase_orders(id),
    sales_order_id UUID REFERENCES sales_orders(id),
    customer_id UUID REFERENCES customers(id),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, product_id, serial_number)
);

-- =====================================================
-- PART 4: ADDITIONAL TRACKING TABLES
-- =====================================================

-- Add tracking method to products
ALTER TABLE erp_products ADD COLUMN IF NOT EXISTS tracking_method VARCHAR(20) DEFAULT 'none' 
    CHECK (tracking_method IN ('none', 'batch', 'serial', 'expiry'));
ALTER TABLE erp_products ADD COLUMN IF NOT EXISTS batch_enabled BOOLEAN DEFAULT false;
ALTER TABLE erp_products ADD COLUMN IF NOT EXISTS serial_enabled BOOLEAN DEFAULT false;
ALTER TABLE erp_products ADD COLUMN IF NOT EXISTS expiry_enabled BOOLEAN DEFAULT false;

-- Expiry alerts table
CREATE TABLE IF NOT EXISTS expiry_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    product_id UUID REFERENCES erp_products(id) ON DELETE CASCADE,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
    batch_number VARCHAR(100),
    expiry_date DATE NOT NULL,
    quantity INTEGER NOT NULL,
    days_to_expiry INTEGER,
    alert_level VARCHAR(20) CHECK (alert_level IN ('critical', 'warning', 'info')),
    is_acknowledged BOOLEAN DEFAULT false,
    acknowledged_by UUID REFERENCES auth.users(id),
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, product_id, warehouse_id, batch_number, expiry_date)
);

-- Stock reorder alerts table
CREATE TABLE IF NOT EXISTS reorder_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    product_id UUID REFERENCES erp_products(id) ON DELETE CASCADE,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
    current_quantity INTEGER NOT NULL,
    reorder_point INTEGER NOT NULL,
    suggested_order_quantity INTEGER,
    alert_status VARCHAR(20) DEFAULT 'pending' CHECK (alert_status IN ('pending', 'ordered', 'dismissed')),
    is_acknowledged BOOLEAN DEFAULT false,
    acknowledged_by UUID REFERENCES auth.users(id),
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, product_id, warehouse_id)
);

-- =====================================================
-- PART 5: PERFORMANCE INDEXES
-- =====================================================

-- Indexes for roles and user_roles
CREATE INDEX IF NOT EXISTS idx_roles_company_id ON roles(company_id);
CREATE INDEX IF NOT EXISTS idx_roles_code ON roles(code);
CREATE INDEX IF NOT EXISTS idx_roles_active ON roles(is_active);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_company_id ON user_roles(company_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_active ON user_roles(is_active);

-- Indexes for enhanced profiles
CREATE INDEX IF NOT EXISTS idx_profiles_department_id ON profiles(department_id);
CREATE INDEX IF NOT EXISTS idx_profiles_employee_id ON profiles(employee_id);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON profiles(is_active);
CREATE INDEX IF NOT EXISTS idx_profiles_last_login ON profiles(last_login DESC);

-- Indexes for batch tracking
CREATE INDEX IF NOT EXISTS idx_batch_tracking_company_id ON batch_tracking(company_id);
CREATE INDEX IF NOT EXISTS idx_batch_tracking_product_id ON batch_tracking(product_id);
CREATE INDEX IF NOT EXISTS idx_batch_tracking_warehouse_id ON batch_tracking(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_batch_tracking_batch_number ON batch_tracking(batch_number);
CREATE INDEX IF NOT EXISTS idx_batch_tracking_expiry_date ON batch_tracking(expiry_date);
CREATE INDEX IF NOT EXISTS idx_batch_tracking_status ON batch_tracking(status);

-- Indexes for serial tracking
CREATE INDEX IF NOT EXISTS idx_serial_tracking_company_id ON serial_tracking(company_id);
CREATE INDEX IF NOT EXISTS idx_serial_tracking_product_id ON serial_tracking(product_id);
CREATE INDEX IF NOT EXISTS idx_serial_tracking_warehouse_id ON serial_tracking(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_serial_tracking_serial_number ON serial_tracking(serial_number);
CREATE INDEX IF NOT EXISTS idx_serial_tracking_status ON serial_tracking(status);
CREATE INDEX IF NOT EXISTS idx_serial_tracking_customer_id ON serial_tracking(customer_id);

-- Indexes for expiry alerts
CREATE INDEX IF NOT EXISTS idx_expiry_alerts_company_id ON expiry_alerts(company_id);
CREATE INDEX IF NOT EXISTS idx_expiry_alerts_product_id ON expiry_alerts(product_id);
CREATE INDEX IF NOT EXISTS idx_expiry_alerts_expiry_date ON expiry_alerts(expiry_date);
CREATE INDEX IF NOT EXISTS idx_expiry_alerts_acknowledged ON expiry_alerts(is_acknowledged);

-- Indexes for reorder alerts
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_company_id ON reorder_alerts(company_id);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_product_id ON reorder_alerts(product_id);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_status ON reorder_alerts(alert_status);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_acknowledged ON reorder_alerts(is_acknowledged);

-- Additional indexes for existing tables
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_batch ON inventory_transactions(batch_number);
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_expiry ON inventory_transactions(expiry_date);
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_type ON inventory_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_created_at ON inventory_transactions(created_at DESC);

-- =====================================================
-- PART 6: ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on new tables
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE serial_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE expiry_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE reorder_alerts ENABLE ROW LEVEL SECURITY;

-- RLS Policies for roles table
CREATE POLICY roles_company_isolation ON roles
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- RLS Policies for user_roles table
CREATE POLICY user_roles_company_isolation ON user_roles
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- RLS Policies for batch_tracking table
CREATE POLICY batch_tracking_company_isolation ON batch_tracking
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- RLS Policies for serial_tracking table
CREATE POLICY serial_tracking_company_isolation ON serial_tracking
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- RLS Policies for expiry_alerts table
CREATE POLICY expiry_alerts_company_isolation ON expiry_alerts
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- RLS Policies for reorder_alerts table
CREATE POLICY reorder_alerts_company_isolation ON reorder_alerts
    FOR ALL USING (
        company_id IN (
            SELECT company_id FROM user_roles 
            WHERE user_id = auth.uid() AND is_active = true
        )
    );

-- =====================================================
-- PART 7: DATABASE FUNCTIONS
-- =====================================================

-- Function to calculate current inventory for a product in a warehouse
CREATE OR REPLACE FUNCTION calculate_current_inventory(
    p_product_id UUID,
    p_warehouse_id UUID
)
RETURNS TABLE (
    quantity INTEGER,
    reserved_quantity INTEGER,
    available_quantity INTEGER,
    average_cost DECIMAL(12,2)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COALESCE(SUM(
            CASE 
                WHEN it.transaction_type IN ('in', 'adjustment') THEN it.quantity
                WHEN it.transaction_type IN ('out', 'transfer') THEN -it.quantity
                ELSE 0
            END
        ), 0)::INTEGER as quantity,
        COALESCE(ci.reserved_quantity, 0) as reserved_quantity,
        COALESCE(SUM(
            CASE 
                WHEN it.transaction_type IN ('in', 'adjustment') THEN it.quantity
                WHEN it.transaction_type IN ('out', 'transfer') THEN -it.quantity
                ELSE 0
            END
        ), 0)::INTEGER - COALESCE(ci.reserved_quantity, 0) as available_quantity,
        COALESCE(AVG(it.unit_cost) FILTER (WHERE it.unit_cost IS NOT NULL), 0) as average_cost
    FROM inventory_transactions it
    LEFT JOIN current_inventory ci ON ci.product_id = p_product_id AND ci.warehouse_id = p_warehouse_id
    WHERE it.product_id = p_product_id 
    AND it.warehouse_id = p_warehouse_id
    GROUP BY ci.reserved_quantity;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update current inventory after transaction
CREATE OR REPLACE FUNCTION update_current_inventory()
RETURNS TRIGGER AS $$
DECLARE
    v_quantity_change INTEGER;
    v_current_record RECORD;
BEGIN
    -- Calculate quantity change based on transaction type
    v_quantity_change := CASE 
        WHEN NEW.transaction_type IN ('in', 'adjustment') THEN NEW.quantity
        WHEN NEW.transaction_type IN ('out', 'transfer') THEN -NEW.quantity
        ELSE 0
    END;
    
    -- Get or create current inventory record
    SELECT * INTO v_current_record
    FROM current_inventory
    WHERE product_id = NEW.product_id 
    AND warehouse_id = NEW.warehouse_id
    FOR UPDATE;
    
    IF FOUND THEN
        -- Update existing record
        UPDATE current_inventory
        SET 
            quantity = quantity + v_quantity_change,
            average_cost = CASE 
                WHEN NEW.unit_cost IS NOT NULL AND v_quantity_change > 0 
                THEN ((average_cost * quantity) + (NEW.unit_cost * v_quantity_change)) / (quantity + v_quantity_change)
                ELSE average_cost
            END,
            last_updated = NOW()
        WHERE product_id = NEW.product_id 
        AND warehouse_id = NEW.warehouse_id;
    ELSE
        -- Insert new record
        INSERT INTO current_inventory (
            company_id, product_id, warehouse_id, quantity, average_cost
        ) VALUES (
            NEW.company_id, NEW.product_id, NEW.warehouse_id, 
            v_quantity_change, COALESCE(NEW.unit_cost, 0)
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update batch tracking after transaction
CREATE OR REPLACE FUNCTION update_batch_tracking()
RETURNS TRIGGER AS $$
DECLARE
    v_quantity_change INTEGER;
BEGIN
    -- Only process if batch number is provided
    IF NEW.batch_number IS NULL THEN
        RETURN NEW;
    END IF;
    
    -- Calculate quantity change
    v_quantity_change := CASE 
        WHEN NEW.transaction_type IN ('in', 'adjustment') THEN NEW.quantity
        WHEN NEW.transaction_type IN ('out', 'transfer') THEN -NEW.quantity
        ELSE 0
    END;
    
    -- Update or insert batch tracking
    INSERT INTO batch_tracking (
        company_id, product_id, warehouse_id, batch_number,
        expiry_date, quantity, unit_cost, purchase_order_id
    ) VALUES (
        NEW.company_id, NEW.product_id, NEW.warehouse_id, NEW.batch_number,
        NEW.expiry_date, v_quantity_change, NEW.unit_cost, 
        CASE WHEN NEW.reference_type = 'purchase' THEN NEW.reference_id ELSE NULL END
    )
    ON CONFLICT (company_id, product_id, warehouse_id, batch_number)
    DO UPDATE SET
        quantity = batch_tracking.quantity + v_quantity_change,
        updated_at = NOW();
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check and generate expiry alerts
CREATE OR REPLACE FUNCTION generate_expiry_alerts()
RETURNS INTEGER AS $$
DECLARE
    v_alert_count INTEGER := 0;
    v_batch RECORD;
BEGIN
    -- Generate alerts for batches expiring in 30, 15, and 7 days
    FOR v_batch IN 
        SELECT 
            bt.company_id, bt.product_id, bt.warehouse_id, 
            bt.batch_number, bt.expiry_date, bt.quantity,
            (bt.expiry_date - CURRENT_DATE) as days_to_expiry
        FROM batch_tracking bt
        WHERE bt.expiry_date IS NOT NULL
        AND bt.status = 'active'
        AND bt.quantity > 0
        AND bt.expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
    LOOP
        -- Insert or update alert
        INSERT INTO expiry_alerts (
            company_id, product_id, warehouse_id, batch_number,
            expiry_date, quantity, days_to_expiry, alert_level
        ) VALUES (
            v_batch.company_id, v_batch.product_id, v_batch.warehouse_id,
            v_batch.batch_number, v_batch.expiry_date, v_batch.quantity,
            v_batch.days_to_expiry,
            CASE 
                WHEN v_batch.days_to_expiry <= 7 THEN 'critical'
                WHEN v_batch.days_to_expiry <= 15 THEN 'warning'
                ELSE 'info'
            END
        )
        ON CONFLICT (company_id, product_id, warehouse_id, batch_number, expiry_date)
        DO UPDATE SET
            quantity = EXCLUDED.quantity,
            days_to_expiry = EXCLUDED.days_to_expiry,
            alert_level = EXCLUDED.alert_level,
            created_at = NOW();
        
        v_alert_count := v_alert_count + 1;
    END LOOP;
    
    RETURN v_alert_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check and generate reorder alerts
CREATE OR REPLACE FUNCTION generate_reorder_alerts()
RETURNS INTEGER AS $$
DECLARE
    v_alert_count INTEGER := 0;
    v_inventory RECORD;
BEGIN
    -- Generate alerts for products below reorder point
    FOR v_inventory IN 
        SELECT 
            ci.company_id, ci.product_id, ci.warehouse_id,
            ci.quantity, p.reorder_point, p.min_stock_level,
            (p.reorder_point - ci.quantity) as shortage,
            GREATEST(p.reorder_point * 2 - ci.quantity, p.min_stock_level) as suggested_quantity
        FROM current_inventory ci
        JOIN erp_products p ON p.id = ci.product_id
        WHERE p.reorder_point IS NOT NULL
        AND ci.quantity <= p.reorder_point
        AND p.status = 'active'
    LOOP
        -- Insert or update alert
        INSERT INTO reorder_alerts (
            company_id, product_id, warehouse_id,
            current_quantity, reorder_point, suggested_order_quantity
        ) VALUES (
            v_inventory.company_id, v_inventory.product_id, v_inventory.warehouse_id,
            v_inventory.quantity, v_inventory.reorder_point, v_inventory.suggested_quantity
        )
        ON CONFLICT (company_id, product_id, warehouse_id)
        DO UPDATE SET
            current_quantity = EXCLUDED.current_quantity,
            suggested_order_quantity = EXCLUDED.suggested_order_quantity,
            created_at = NOW()
        WHERE reorder_alerts.alert_status = 'pending';
        
        v_alert_count := v_alert_count + 1;
    END LOOP;
    
    RETURN v_alert_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get inventory valuation
CREATE OR REPLACE FUNCTION get_inventory_valuation(
    p_company_id UUID,
    p_warehouse_id UUID DEFAULT NULL
)
RETURNS TABLE (
    product_id UUID,
    product_name VARCHAR(255),
    quantity INTEGER,
    average_cost DECIMAL(12,2),
    total_value DECIMAL(15,2)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ci.product_id,
        p.name as product_name,
        ci.quantity,
        ci.average_cost,
        (ci.quantity * ci.average_cost) as total_value
    FROM current_inventory ci
    JOIN erp_products p ON p.id = ci.product_id
    WHERE ci.company_id = p_company_id
    AND (p_warehouse_id IS NULL OR ci.warehouse_id = p_warehouse_id)
    AND ci.quantity > 0
    ORDER BY total_value DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check user permission
CREATE OR REPLACE FUNCTION has_permission(
    p_user_id UUID,
    p_company_id UUID,
    p_module VARCHAR(50),
    p_action VARCHAR(50)
)
RETURNS BOOLEAN AS $$
DECLARE
    v_has_permission BOOLEAN := false;
    v_role RECORD;
BEGIN
    -- Check if user has any role with the required permission
    FOR v_role IN 
        SELECT r.permissions
        FROM user_roles ur
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = p_user_id
        AND ur.company_id = p_company_id
        AND ur.is_active = true
        AND r.is_active = true
        AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
    LOOP
        -- Check if role has the required permission
        IF v_role.permissions ? p_module THEN
            IF v_role.permissions->p_module ? p_action THEN
                v_has_permission := true;
                EXIT;
            END IF;
        END IF;
    END LOOP;
    
    RETURN v_has_permission;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- PART 8: TRIGGERS
-- =====================================================

-- Trigger to update current inventory on transaction
CREATE TRIGGER trigger_update_current_inventory
    AFTER INSERT ON inventory_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_current_inventory();

-- Trigger to update batch tracking on transaction
CREATE TRIGGER trigger_update_batch_tracking
    AFTER INSERT ON inventory_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_batch_tracking();

-- Trigger to update roles timestamp
CREATE OR REPLACE FUNCTION update_roles_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_roles_timestamp
    BEFORE UPDATE ON roles
    FOR EACH ROW
    EXECUTE FUNCTION update_roles_timestamp();

-- Trigger to update batch tracking timestamp
CREATE TRIGGER trigger_update_batch_tracking_timestamp
    BEFORE UPDATE ON batch_tracking
    FOR EACH ROW
    EXECUTE FUNCTION update_roles_timestamp();

-- Trigger to update profiles last_activity
CREATE OR REPLACE FUNCTION update_profile_activity()
RETURNS TRIGGER AS $$
BEGIN
    NEW.last_activity = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_profile_activity
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    WHEN (OLD.* IS DISTINCT FROM NEW.*)
    EXECUTE FUNCTION update_profile_activity();

-- =====================================================
-- PART 9: DEFAULT SYSTEM ROLES
-- =====================================================

-- Function to create default roles for a company
CREATE OR REPLACE FUNCTION create_default_roles(p_company_id UUID)
RETURNS VOID AS $$
BEGIN
    -- Super Admin role
    INSERT INTO roles (company_id, code, name, description, permissions, is_system_role)
    VALUES (
        p_company_id, 'super_admin', 'Super Administrator',
        'Full system access with all permissions',
        '{
            "inventory": ["create", "read", "update", "delete", "approve"],
            "sales": ["create", "read", "update", "delete", "approve"],
            "purchase": ["create", "read", "update", "delete", "approve"],
            "finance": ["create", "read", "update", "delete", "approve"],
            "hr": ["create", "read", "update", "delete", "approve"],
            "manufacturing": ["create", "read", "update", "delete", "approve"],
            "crm": ["create", "read", "update", "delete", "approve"],
            "settings": ["create", "read", "update", "delete"],
            "reports": ["read", "export"]
        }'::jsonb,
        true
    ) ON CONFLICT (company_id, code) DO NOTHING;

    -- Manager role
    INSERT INTO roles (company_id, code, name, description, permissions, is_system_role)
    VALUES (
        p_company_id, 'manager', 'Manager',
        'Department manager with approval rights',
        '{
            "inventory": ["create", "read", "update", "approve"],
            "sales": ["create", "read", "update", "approve"],
            "purchase": ["create", "read", "update", "approve"],
            "finance": ["read"],
            "hr": ["read"],
            "crm": ["create", "read", "update"],
            "reports": ["read", "export"]
        }'::jsonb,
        true
    ) ON CONFLICT (company_id, code) DO NOTHING;
    
    -- Sales Representative role
    INSERT INTO roles (company_id, code, name, description, permissions, is_system_role)
    VALUES (
        p_company_id, 'sales_rep', 'Sales Representative',
        'Sales team member with customer and order management',
        '{
            "inventory": ["read"],
            "sales": ["create", "read", "update"],
            "crm": ["create", "read", "update"],
            "reports": ["read"]
        }'::jsonb,
        true
    ) ON CONFLICT (company_id, code) DO NOTHING;
    
    -- Warehouse Staff role
    INSERT INTO roles (company_id, code, name, description, permissions, is_system_role)
    VALUES (
        p_company_id, 'warehouse_staff', 'Warehouse Staff',
        'Warehouse operations and inventory management',
        '{
            "inventory": ["create", "read", "update"],
            "purchase": ["read"],
            "sales": ["read"]
        }'::jsonb,
        true
    ) ON CONFLICT (company_id, code) DO NOTHING;
    
    -- Accountant role
    INSERT INTO roles (company_id, code, name, description, permissions, is_system_role)
    VALUES (
        p_company_id, 'accountant', 'Accountant',
        'Financial management and accounting',
        '{
            "finance": ["create", "read", "update"],
            "sales": ["read"],
            "purchase": ["read"],
            "reports": ["read", "export"]
        }'::jsonb,
        true
    ) ON CONFLICT (company_id, code) DO NOTHING;
    
    -- Viewer role
    INSERT INTO roles (company_id, code, name, description, permissions, is_system_role)
    VALUES (
        p_company_id, 'viewer', 'Viewer',
        'Read-only access to most modules',
        '{
            "inventory": ["read"],
            "sales": ["read"],
            "purchase": ["read"],
            "crm": ["read"],
            "reports": ["read"]
        }'::jsonb,
        true
    ) ON CONFLICT (company_id, code) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to create default roles when a new company is created
CREATE OR REPLACE FUNCTION trigger_create_default_roles()
RETURNS TRIGGER AS $$
BEGIN
    PERFORM create_default_roles(NEW.id);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_company_default_roles
    AFTER INSERT ON companies
    FOR EACH ROW
    EXECUTE FUNCTION trigger_create_default_roles();

-- =====================================================
-- PART 10: HELPER VIEWS
-- =====================================================

-- View for user permissions (denormalized for quick access)
CREATE OR REPLACE VIEW user_permissions_view AS
SELECT 
    ur.user_id,
    ur.company_id,
    r.code as role_code,
    r.name as role_name,
    r.permissions,
    ur.is_active,
    ur.expires_at
FROM user_roles ur
JOIN roles r ON r.id = ur.role_id
WHERE ur.is_active = true
AND r.is_active = true
AND (ur.expires_at IS NULL OR ur.expires_at > NOW());

-- View for inventory with batch details
CREATE OR REPLACE VIEW inventory_with_batches AS
SELECT 
    ci.company_id,
    ci.product_id,
    p.name as product_name,
    p.sku,
    ci.warehouse_id,
    w.name as warehouse_name,
    ci.quantity as total_quantity,
    ci.reserved_quantity,
    ci.available_quantity,
    ci.average_cost,
    bt.batch_number,
    bt.expiry_date,
    bt.quantity as batch_quantity,
    bt.status as batch_status
FROM current_inventory ci
JOIN erp_products p ON p.id = ci.product_id
JOIN warehouses w ON w.id = ci.warehouse_id
LEFT JOIN batch_tracking bt ON bt.product_id = ci.product_id 
    AND bt.warehouse_id = ci.warehouse_id
    AND bt.status = 'active';

-- View for products needing reorder
CREATE OR REPLACE VIEW products_needing_reorder AS
SELECT 
    ci.company_id,
    ci.product_id,
    p.name as product_name,
    p.sku,
    ci.warehouse_id,
    w.name as warehouse_name,
    ci.quantity as current_quantity,
    p.reorder_point,
    p.min_stock_level,
    (p.reorder_point - ci.quantity) as shortage,
    p.lead_time_days
FROM current_inventory ci
JOIN erp_products p ON p.id = ci.product_id
JOIN warehouses w ON w.id = ci.warehouse_id
WHERE p.reorder_point IS NOT NULL
AND ci.quantity <= p.reorder_point
AND p.status = 'active';

-- View for expiring products
CREATE OR REPLACE VIEW expiring_products AS
SELECT 
    bt.company_id,
    bt.product_id,
    p.name as product_name,
    p.sku,
    bt.warehouse_id,
    w.name as warehouse_name,
    bt.batch_number,
    bt.expiry_date,
    bt.quantity,
    (bt.expiry_date - CURRENT_DATE) as days_to_expiry,
    CASE 
        WHEN (bt.expiry_date - CURRENT_DATE) <= 7 THEN 'critical'
        WHEN (bt.expiry_date - CURRENT_DATE) <= 15 THEN 'warning'
        WHEN (bt.expiry_date - CURRENT_DATE) <= 30 THEN 'info'
        ELSE 'normal'
    END as alert_level
FROM batch_tracking bt
JOIN erp_products p ON p.id = bt.product_id
JOIN warehouses w ON w.id = bt.warehouse_id
WHERE bt.expiry_date IS NOT NULL
AND bt.status = 'active'
AND bt.quantity > 0
AND bt.expiry_date >= CURRENT_DATE
ORDER BY bt.expiry_date ASC;

-- =====================================================
-- PART 11: GRANT PERMISSIONS
-- =====================================================

-- Grant permissions to authenticated users
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- =====================================================
-- PART 12: COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE roles IS 'System and custom roles for RBAC';
COMMENT ON TABLE user_roles IS 'User-role assignments with company context';
COMMENT ON TABLE batch_tracking IS 'Batch/lot number tracking for inventory';
COMMENT ON TABLE serial_tracking IS 'Serial number tracking for individual items';
COMMENT ON TABLE expiry_alerts IS 'Automated alerts for expiring products';
COMMENT ON TABLE reorder_alerts IS 'Automated alerts for low stock levels';

COMMENT ON FUNCTION calculate_current_inventory IS 'Calculate real-time inventory levels';
COMMENT ON FUNCTION update_current_inventory IS 'Trigger function to update inventory on transactions';
COMMENT ON FUNCTION update_batch_tracking IS 'Trigger function to update batch quantities';
COMMENT ON FUNCTION generate_expiry_alerts IS 'Generate alerts for products approaching expiry';
COMMENT ON FUNCTION generate_reorder_alerts IS 'Generate alerts for products below reorder point';
COMMENT ON FUNCTION get_inventory_valuation IS 'Calculate total inventory value';
COMMENT ON FUNCTION has_permission IS 'Check if user has specific permission';
COMMENT ON FUNCTION create_default_roles IS 'Create default system roles for a company';

COMMENT ON VIEW user_permissions_view IS 'Denormalized view of user permissions';
COMMENT ON VIEW inventory_with_batches IS 'Inventory with batch tracking details';
COMMENT ON VIEW products_needing_reorder IS 'Products below reorder point';
COMMENT ON VIEW expiring_products IS 'Products approaching expiry date';

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
-- This migration script has created:
-- 1. RBAC tables (roles, user_roles)
-- 2. Enhanced profiles table with RBAC fields
-- 3. Batch and serial tracking tables
-- 4. Expiry and reorder alert tables
-- 5. Performance indexes on all tables
-- 6. RLS policies for data isolation
-- 7. Database functions for inventory and permissions
-- 8. Triggers for automated updates
-- 9. Default system roles
-- 10. Helper views for common queries
-- =====================================================
