-- =====================================================
-- Manufacturer Features Migration
-- =====================================================
-- Description: Creates tables and functions for manufacturer-specific features
-- Requirements: 10.1-10.10
-- =====================================================

-- =====================================================
-- Bill of Materials (BOM) Tables
-- =====================================================

-- Main BOM Table
CREATE TABLE IF NOT EXISTS bill_of_materials (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
    component_product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    quantity_required DECIMAL(15, 4) NOT NULL CHECK (quantity_required > 0),
    unit_cost DECIMAL(15, 2),
    waste_percentage DECIMAL(5, 2) DEFAULT 0 CHECK (waste_percentage >= 0 AND waste_percentage <= 100),
    is_optional BOOLEAN DEFAULT FALSE,
    notes TEXT,
    effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expiry_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT bom_product_component_unique UNIQUE(company_id, product_id, component_product_id, effective_date),
    CONSTRAINT bom_no_self_reference CHECK (product_id != component_product_id)
);

-- BOM Substitutes Table
CREATE TABLE IF NOT EXISTS bom_substitutes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bom_item_id UUID NOT NULL REFERENCES bill_of_materials(id) ON DELETE CASCADE,
    substitute_product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    priority INTEGER DEFAULT 1 CHECK (priority > 0),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT bom_substitute_unique UNIQUE(bom_item_id, substitute_product_id)
);

-- Product Types Table (for categorizing raw materials, semi-finished, finished goods)
CREATE TABLE IF NOT EXISTS product_types (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    type_category VARCHAR(50) NOT NULL CHECK (type_category IN ('raw_material', 'semi_finished', 'finished_good', 'consumable', 'by_product', 'co_product')),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT product_type_unique UNIQUE(company_id, name)
);

-- Add product_type_id to erp_products if not exists
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'erp_products' AND column_name = 'product_type_id') THEN
        ALTER TABLE erp_products ADD COLUMN product_type_id UUID REFERENCES product_types(id) ON DELETE SET NULL;
    END IF;
END $$;


-- =====================================================
-- Production Planning Tables
-- =====================================================

-- Production Plans Table
CREATE TABLE IF NOT EXISTS production_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    plan_number VARCHAR(50) NOT NULL,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    planned_quantity DECIMAL(15, 4) NOT NULL CHECK (planned_quantity > 0),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'in_progress', 'completed', 'cancelled')),
    notes TEXT,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT production_plan_unique UNIQUE(company_id, plan_number),
    CONSTRAINT production_plan_dates CHECK (end_date >= start_date)
);

-- Material Shortages Table
CREATE TABLE IF NOT EXISTS material_shortages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    production_plan_id UUID NOT NULL REFERENCES production_plans(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    required_quantity DECIMAL(15, 4) NOT NULL,
    available_quantity DECIMAL(15, 4) NOT NULL,
    shortage_quantity DECIMAL(15, 4) NOT NULL,
    purchase_requisition_id UUID,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'requisition_created', 'ordered', 'received')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- Production Stage Tracking Tables
-- =====================================================

-- Production Stages Table
CREATE TABLE IF NOT EXISTS production_stages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    stage_type VARCHAR(50) NOT NULL CHECK (stage_type IN ('material_issue', 'work_in_progress', 'quality_check', 'finished_goods_receipt', 'custom')),
    sequence_number INTEGER NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT production_stage_unique UNIQUE(company_id, name)
);

-- Production Stage Tracking Table
CREATE TABLE IF NOT EXISTS production_stage_tracking (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    stage_id UUID NOT NULL REFERENCES production_stages(id) ON DELETE RESTRICT,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed', 'skipped')),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    performed_by UUID REFERENCES auth.users(id),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================
-- Production Cost Calculation Tables
-- =====================================================

-- Production Cost Components Table
CREATE TABLE IF NOT EXISTS production_cost_components (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    cost_type VARCHAR(50) NOT NULL CHECK (cost_type IN ('raw_material', 'labor', 'overhead', 'packing', 'other')),
    description VARCHAR(255) NOT NULL,
    quantity DECIMAL(15, 4),
    unit_cost DECIMAL(15, 2),
    total_cost DECIMAL(15, 2) NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Labor Cost Tracking Table
CREATE TABLE IF NOT EXISTS labor_costs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    employee_id UUID REFERENCES auth.users(id),
    hours_worked DECIMAL(8, 2) NOT NULL CHECK (hours_worked > 0),
    hourly_rate DECIMAL(10, 2) NOT NULL,
    total_cost DECIMAL(15, 2) NOT NULL,
    work_date DATE NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Overhead Allocation Table
CREATE TABLE IF NOT EXISTS overhead_allocations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    work_order_id UUID REFERENCES production_orders(id) ON DELETE CASCADE,
    overhead_type VARCHAR(50) NOT NULL CHECK (overhead_type IN ('fixed', 'variable', 'semi_variable')),
    description VARCHAR(255) NOT NULL,
    allocation_basis VARCHAR(50) CHECK (allocation_basis IN ('labor_hours', 'machine_hours', 'units_produced', 'direct_cost')),
    allocation_rate DECIMAL(15, 4),
    allocated_amount DECIMAL(15, 2) NOT NULL,
    period_start DATE,
    period_end DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- Batch Manufacturing Tables
-- =====================================================

-- Production Batches Table
CREATE TABLE IF NOT EXISTS production_batches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    batch_number VARCHAR(100) NOT NULL,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    quantity_produced DECIMAL(15, 4) NOT NULL CHECK (quantity_produced > 0),
    manufacturing_date DATE NOT NULL,
    expiry_date DATE,
    status VARCHAR(20) DEFAULT 'in_production' CHECK (status IN ('in_production', 'completed', 'quarantined', 'released', 'scrapped')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT production_batch_unique UNIQUE(company_id, batch_number)
);

-- Batch Traceability Table
CREATE TABLE IF NOT EXISTS batch_traceability (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    production_batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
    input_batch_id UUID REFERENCES production_batches(id) ON DELETE SET NULL,
    input_product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    input_batch_number VARCHAR(100),
    quantity_used DECIMAL(15, 4) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================
-- Job Work Tracking Tables
-- =====================================================

-- Job Work Orders Table
CREATE TABLE IF NOT EXISTS job_work_orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    job_work_number VARCHAR(50) NOT NULL,
    job_worker_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    work_order_id UUID REFERENCES production_orders(id) ON DELETE SET NULL,
    job_type VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'in_progress', 'completed', 'cancelled')),
    sent_date DATE,
    expected_return_date DATE,
    actual_return_date DATE,
    total_cost DECIMAL(15, 2),
    notes TEXT,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT job_work_order_unique UNIQUE(company_id, job_work_number)
);

-- Job Work Materials Sent Table
CREATE TABLE IF NOT EXISTS job_work_materials_sent (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_work_order_id UUID NOT NULL REFERENCES job_work_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    quantity_sent DECIMAL(15, 4) NOT NULL CHECK (quantity_sent > 0),
    batch_number VARCHAR(100),
    unit_cost DECIMAL(15, 2),
    total_cost DECIMAL(15, 2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Job Work Finished Goods Received Table
CREATE TABLE IF NOT EXISTS job_work_finished_goods (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_work_order_id UUID NOT NULL REFERENCES job_work_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    quantity_received DECIMAL(15, 4) NOT NULL CHECK (quantity_received > 0),
    batch_number VARCHAR(100),
    received_date DATE NOT NULL,
    quality_status VARCHAR(20) DEFAULT 'pending' CHECK (quality_status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- Quality Control Tables
-- =====================================================

-- Quality Check Templates Table
CREATE TABLE IF NOT EXISTS quality_check_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    product_id UUID REFERENCES erp_products(id) ON DELETE CASCADE,
    check_type VARCHAR(50) NOT NULL CHECK (check_type IN ('incoming', 'in_process', 'final', 'random')),
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT quality_template_unique UNIQUE(company_id, name)
);

-- Quality Check Parameters Table
CREATE TABLE IF NOT EXISTS quality_check_parameters (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    template_id UUID NOT NULL REFERENCES quality_check_templates(id) ON DELETE CASCADE,
    parameter_name VARCHAR(100) NOT NULL,
    parameter_type VARCHAR(50) NOT NULL CHECK (parameter_type IN ('numeric', 'text', 'boolean', 'pass_fail')),
    min_value DECIMAL(15, 4),
    max_value DECIMAL(15, 4),
    target_value DECIMAL(15, 4),
    unit_of_measure VARCHAR(50),
    is_mandatory BOOLEAN DEFAULT TRUE,
    sequence_number INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);


-- Quality Inspection Records Table
CREATE TABLE IF NOT EXISTS quality_inspection_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    template_id UUID NOT NULL REFERENCES quality_check_templates(id) ON DELETE RESTRICT,
    work_order_id UUID REFERENCES production_orders(id) ON DELETE SET NULL,
    batch_id UUID REFERENCES production_batches(id) ON DELETE SET NULL,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    inspection_date DATE NOT NULL,
    inspector_id UUID REFERENCES auth.users(id),
    overall_result VARCHAR(20) NOT NULL CHECK (overall_result IN ('pass', 'fail', 'conditional_pass')),
    quantity_inspected DECIMAL(15, 4),
    quantity_accepted DECIMAL(15, 4),
    quantity_rejected DECIMAL(15, 4),
    defect_quantity DECIMAL(15, 4),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Quality Inspection Results Table
CREATE TABLE IF NOT EXISTS quality_inspection_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    inspection_id UUID NOT NULL REFERENCES quality_inspection_records(id) ON DELETE CASCADE,
    parameter_id UUID NOT NULL REFERENCES quality_check_parameters(id) ON DELETE RESTRICT,
    measured_value DECIMAL(15, 4),
    text_value TEXT,
    boolean_value BOOLEAN,
    result VARCHAR(20) NOT NULL CHECK (result IN ('pass', 'fail', 'na')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Defective Items Table
CREATE TABLE IF NOT EXISTS defective_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    inspection_id UUID REFERENCES quality_inspection_records(id) ON DELETE SET NULL,
    work_order_id UUID REFERENCES production_orders(id) ON DELETE SET NULL,
    batch_id UUID REFERENCES production_batches(id) ON DELETE SET NULL,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    quantity DECIMAL(15, 4) NOT NULL CHECK (quantity > 0),
    defect_type VARCHAR(100) NOT NULL,
    defect_description TEXT,
    disposition VARCHAR(50) NOT NULL CHECK (disposition IN ('quarantine', 'rework', 'scrap', 'return_to_supplier')),
    status VARCHAR(20) DEFAULT 'quarantined' CHECK (status IN ('quarantined', 'rework_in_progress', 'reworked', 'scrapped', 'returned')),
    rework_order_id UUID REFERENCES production_orders(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- By-Product and Co-Product Tables
-- =====================================================

-- Production Outputs Table (for by-products and co-products)
CREATE TABLE IF NOT EXISTS production_outputs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    work_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
    output_type VARCHAR(50) NOT NULL CHECK (output_type IN ('main_product', 'by_product', 'co_product', 'waste')),
    quantity_produced DECIMAL(15, 4) NOT NULL CHECK (quantity_produced > 0),
    batch_number VARCHAR(100),
    unit_cost DECIMAL(15, 2),
    total_cost DECIMAL(15, 2),
    cost_allocation_method VARCHAR(50) CHECK (cost_allocation_method IN ('sales_value', 'physical_quantity', 'net_realizable_value', 'standard_cost')),
    allocated_cost DECIMAL(15, 2),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);


-- =====================================================
-- Production Dashboard Views
-- =====================================================

-- Production Efficiency View
CREATE OR REPLACE VIEW production_efficiency_view AS
SELECT 
    po.id AS work_order_id,
    po.work_order_number,
    po.company_id,
    po.product_id,
    p.name AS product_name,
    po.quantity_to_produce,
    po.quantity_produced,
    po.status,
    po.planned_start_date,
    po.planned_end_date,
    po.actual_start_date,
    po.actual_end_date,
    po.estimated_cost,
    po.actual_cost,
    CASE 
        WHEN po.quantity_to_produce > 0 THEN 
            (po.quantity_produced / po.quantity_to_produce * 100)
        ELSE 0 
    END AS production_completion_percentage,
    CASE 
        WHEN po.estimated_cost > 0 THEN 
            ((po.actual_cost - po.estimated_cost) / po.estimated_cost * 100)
        ELSE 0 
    END AS cost_variance_percentage,
    CASE 
        WHEN po.actual_end_date IS NOT NULL AND po.planned_end_date IS NOT NULL THEN
            EXTRACT(DAY FROM (po.actual_end_date::date - po.planned_end_date))
        ELSE NULL
    END AS schedule_variance_days
FROM production_orders po
JOIN erp_products p ON po.product_id = p.id;

-- Material Consumption Variance View
CREATE OR REPLACE VIEW material_consumption_variance_view AS
SELECT 
    po.id AS work_order_id,
    po.work_order_number,
    po.company_id,
    mr.product_id AS material_id,
    p.name AS material_name,
    mr.required_quantity AS planned_quantity,
    COALESCE(mr.allocated_quantity, 0) AS actual_quantity,
    (COALESCE(mr.allocated_quantity, 0) - mr.required_quantity) AS variance_quantity,
    CASE 
        WHEN mr.required_quantity > 0 THEN 
            ((COALESCE(mr.allocated_quantity, 0) - mr.required_quantity) / mr.required_quantity * 100)
        ELSE 0 
    END AS variance_percentage
FROM production_orders po
JOIN material_requirements mr ON po.id = mr.work_order_id
JOIN erp_products p ON mr.product_id = p.id;

-- =====================================================
-- Indexes
-- =====================================================

-- BOM Indexes
CREATE INDEX IF NOT EXISTS idx_bom_company ON bill_of_materials(company_id);
CREATE INDEX IF NOT EXISTS idx_bom_product ON bill_of_materials(product_id);
CREATE INDEX IF NOT EXISTS idx_bom_component ON bill_of_materials(component_product_id);
CREATE INDEX IF NOT EXISTS idx_bom_effective_date ON bill_of_materials(effective_date);
CREATE INDEX IF NOT EXISTS idx_bom_expiry_date ON bill_of_materials(expiry_date);

CREATE INDEX IF NOT EXISTS idx_bom_substitutes_item ON bom_substitutes(bom_item_id);
CREATE INDEX IF NOT EXISTS idx_bom_substitutes_product ON bom_substitutes(substitute_product_id);

CREATE INDEX IF NOT EXISTS idx_product_types_company ON product_types(company_id);
CREATE INDEX IF NOT EXISTS idx_product_types_category ON product_types(type_category);

-- Production Planning Indexes
CREATE INDEX IF NOT EXISTS idx_production_plans_company ON production_plans(company_id);
CREATE INDEX IF NOT EXISTS idx_production_plans_product ON production_plans(product_id);
CREATE INDEX IF NOT EXISTS idx_production_plans_status ON production_plans(status);
CREATE INDEX IF NOT EXISTS idx_production_plans_dates ON production_plans(start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_material_shortages_plan ON material_shortages(production_plan_id);
CREATE INDEX IF NOT EXISTS idx_material_shortages_product ON material_shortages(product_id);
CREATE INDEX IF NOT EXISTS idx_material_shortages_status ON material_shortages(status);

-- Production Stage Indexes
CREATE INDEX IF NOT EXISTS idx_production_stages_company ON production_stages(company_id);
CREATE INDEX IF NOT EXISTS idx_production_stages_type ON production_stages(stage_type);

CREATE INDEX IF NOT EXISTS idx_stage_tracking_work_order ON production_stage_tracking(work_order_id);
CREATE INDEX IF NOT EXISTS idx_stage_tracking_stage ON production_stage_tracking(stage_id);
CREATE INDEX IF NOT EXISTS idx_stage_tracking_status ON production_stage_tracking(status);


-- Production Cost Indexes
CREATE INDEX IF NOT EXISTS idx_cost_components_work_order ON production_cost_components(work_order_id);
CREATE INDEX IF NOT EXISTS idx_cost_components_type ON production_cost_components(cost_type);

CREATE INDEX IF NOT EXISTS idx_labor_costs_work_order ON labor_costs(work_order_id);
CREATE INDEX IF NOT EXISTS idx_labor_costs_employee ON labor_costs(employee_id);
CREATE INDEX IF NOT EXISTS idx_labor_costs_date ON labor_costs(work_date);

CREATE INDEX IF NOT EXISTS idx_overhead_allocations_company ON overhead_allocations(company_id);
CREATE INDEX IF NOT EXISTS idx_overhead_allocations_work_order ON overhead_allocations(work_order_id);

-- Batch Manufacturing Indexes
CREATE INDEX IF NOT EXISTS idx_production_batches_company ON production_batches(company_id);
CREATE INDEX IF NOT EXISTS idx_production_batches_work_order ON production_batches(work_order_id);
CREATE INDEX IF NOT EXISTS idx_production_batches_product ON production_batches(product_id);
CREATE INDEX IF NOT EXISTS idx_production_batches_number ON production_batches(batch_number);
CREATE INDEX IF NOT EXISTS idx_production_batches_status ON production_batches(status);
CREATE INDEX IF NOT EXISTS idx_production_batches_mfg_date ON production_batches(manufacturing_date);
CREATE INDEX IF NOT EXISTS idx_production_batches_expiry_date ON production_batches(expiry_date);

CREATE INDEX IF NOT EXISTS idx_batch_traceability_batch ON batch_traceability(production_batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_traceability_input ON batch_traceability(input_batch_id);

-- Job Work Indexes
CREATE INDEX IF NOT EXISTS idx_job_work_orders_company ON job_work_orders(company_id);
CREATE INDEX IF NOT EXISTS idx_job_work_orders_worker ON job_work_orders(job_worker_id);
CREATE INDEX IF NOT EXISTS idx_job_work_orders_work_order ON job_work_orders(work_order_id);
CREATE INDEX IF NOT EXISTS idx_job_work_orders_status ON job_work_orders(status);

CREATE INDEX IF NOT EXISTS idx_job_work_materials_order ON job_work_materials_sent(job_work_order_id);
CREATE INDEX IF NOT EXISTS idx_job_work_materials_product ON job_work_materials_sent(product_id);

CREATE INDEX IF NOT EXISTS idx_job_work_finished_order ON job_work_finished_goods(job_work_order_id);
CREATE INDEX IF NOT EXISTS idx_job_work_finished_product ON job_work_finished_goods(product_id);

-- Quality Control Indexes
CREATE INDEX IF NOT EXISTS idx_quality_templates_company ON quality_check_templates(company_id);
CREATE INDEX IF NOT EXISTS idx_quality_templates_product ON quality_check_templates(product_id);
CREATE INDEX IF NOT EXISTS idx_quality_templates_type ON quality_check_templates(check_type);

CREATE INDEX IF NOT EXISTS idx_quality_parameters_template ON quality_check_parameters(template_id);

CREATE INDEX IF NOT EXISTS idx_quality_inspections_company ON quality_inspection_records(company_id);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_template ON quality_inspection_records(template_id);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_work_order ON quality_inspection_records(work_order_id);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_batch ON quality_inspection_records(batch_id);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_product ON quality_inspection_records(product_id);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_date ON quality_inspection_records(inspection_date);
CREATE INDEX IF NOT EXISTS idx_quality_inspections_result ON quality_inspection_records(overall_result);

CREATE INDEX IF NOT EXISTS idx_quality_results_inspection ON quality_inspection_results(inspection_id);
CREATE INDEX IF NOT EXISTS idx_quality_results_parameter ON quality_inspection_results(parameter_id);

CREATE INDEX IF NOT EXISTS idx_defective_items_company ON defective_items(company_id);
CREATE INDEX IF NOT EXISTS idx_defective_items_inspection ON defective_items(inspection_id);
CREATE INDEX IF NOT EXISTS idx_defective_items_work_order ON defective_items(work_order_id);
CREATE INDEX IF NOT EXISTS idx_defective_items_batch ON defective_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_defective_items_product ON defective_items(product_id);
CREATE INDEX IF NOT EXISTS idx_defective_items_disposition ON defective_items(disposition);
CREATE INDEX IF NOT EXISTS idx_defective_items_status ON defective_items(status);

-- Production Outputs Indexes
CREATE INDEX IF NOT EXISTS idx_production_outputs_work_order ON production_outputs(work_order_id);
CREATE INDEX IF NOT EXISTS idx_production_outputs_product ON production_outputs(product_id);
CREATE INDEX IF NOT EXISTS idx_production_outputs_type ON production_outputs(output_type);


-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

-- BOM Tables
ALTER TABLE bill_of_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE bom_substitutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY bom_select_policy ON bill_of_materials
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY bom_insert_policy ON bill_of_materials
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY bom_update_policy ON bill_of_materials
    FOR UPDATE USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY bom_delete_policy ON bill_of_materials
    FOR DELETE USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY bom_substitutes_select_policy ON bom_substitutes
    FOR SELECT USING (
        bom_item_id IN (
            SELECT id FROM bill_of_materials WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY bom_substitutes_insert_policy ON bom_substitutes
    FOR INSERT WITH CHECK (
        bom_item_id IN (
            SELECT id FROM bill_of_materials WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY product_types_select_policy ON product_types
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY product_types_insert_policy ON product_types
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

-- Production Planning Tables
ALTER TABLE production_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_shortages ENABLE ROW LEVEL SECURITY;

CREATE POLICY production_plans_select_policy ON production_plans
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY production_plans_insert_policy ON production_plans
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY production_plans_update_policy ON production_plans
    FOR UPDATE USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY material_shortages_select_policy ON material_shortages
    FOR SELECT USING (
        production_plan_id IN (
            SELECT id FROM production_plans WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );


-- Production Stage Tables
ALTER TABLE production_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_stage_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY production_stages_select_policy ON production_stages
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY production_stages_insert_policy ON production_stages
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY stage_tracking_select_policy ON production_stage_tracking
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Production Cost Tables
ALTER TABLE production_cost_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE labor_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE overhead_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY cost_components_select_policy ON production_cost_components
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY labor_costs_select_policy ON labor_costs
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY overhead_allocations_select_policy ON overhead_allocations
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

-- Batch Manufacturing Tables
ALTER TABLE production_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch_traceability ENABLE ROW LEVEL SECURITY;

CREATE POLICY production_batches_select_policy ON production_batches
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY production_batches_insert_policy ON production_batches
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY batch_traceability_select_policy ON batch_traceability
    FOR SELECT USING (
        production_batch_id IN (
            SELECT id FROM production_batches WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- Job Work Tables
ALTER TABLE job_work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_work_materials_sent ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_work_finished_goods ENABLE ROW LEVEL SECURITY;

CREATE POLICY job_work_orders_select_policy ON job_work_orders
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY job_work_orders_insert_policy ON job_work_orders
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));


-- Quality Control Tables
ALTER TABLE quality_check_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_check_parameters ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_inspection_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE quality_inspection_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE defective_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY quality_templates_select_policy ON quality_check_templates
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY quality_templates_insert_policy ON quality_check_templates
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY quality_inspections_select_policy ON quality_inspection_records
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY quality_inspections_insert_policy ON quality_inspection_records
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY defective_items_select_policy ON defective_items
    FOR SELECT USING (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY defective_items_insert_policy ON defective_items
    FOR INSERT WITH CHECK (company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid()));

-- Production Outputs Table
ALTER TABLE production_outputs ENABLE ROW LEVEL SECURITY;

CREATE POLICY production_outputs_select_policy ON production_outputs
    FOR SELECT USING (
        work_order_id IN (
            SELECT id FROM production_orders WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY production_outputs_insert_policy ON production_outputs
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

-- Function to update BOM timestamp
CREATE OR REPLACE FUNCTION update_bom_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for BOM
DROP TRIGGER IF EXISTS trigger_update_bom_timestamp ON bill_of_materials;
CREATE TRIGGER trigger_update_bom_timestamp
    BEFORE UPDATE ON bill_of_materials
    FOR EACH ROW
    EXECUTE FUNCTION update_bom_timestamp();

-- Function to calculate production cost
CREATE OR REPLACE FUNCTION calculate_production_cost(p_work_order_id UUID)
RETURNS DECIMAL AS $$
DECLARE
    v_total_cost DECIMAL := 0;
BEGIN
    SELECT COALESCE(SUM(total_cost), 0) INTO v_total_cost
    FROM production_cost_components
    WHERE work_order_id = p_work_order_id;
    
    RETURN v_total_cost;
END;
$$ LANGUAGE plpgsql;


-- Function to generate production plan number
CREATE OR REPLACE FUNCTION generate_production_plan_number(p_company_id UUID)
RETURNS VARCHAR AS $$
DECLARE
    v_count INTEGER;
    v_number VARCHAR;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM production_plans
    WHERE company_id = p_company_id;
    
    v_number := 'PP-' || TO_CHAR(CURRENT_DATE, 'YYYYMMDD') || '-' || LPAD((v_count + 1)::TEXT, 4, '0');
    
    RETURN v_number;
END;
$$ LANGUAGE plpgsql;

-- Function to generate job work number
CREATE OR REPLACE FUNCTION generate_job_work_number(p_company_id UUID)
RETURNS VARCHAR AS $$
DECLARE
    v_count INTEGER;
    v_number VARCHAR;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM job_work_orders
    WHERE company_id = p_company_id;
    
    v_number := 'JW-' || TO_CHAR(CURRENT_DATE, 'YYYYMMDD') || '-' || LPAD((v_count + 1)::TEXT, 4, '0');
    
    RETURN v_number;
END;
$$ LANGUAGE plpgsql;

-- Function to check material availability for production
CREATE OR REPLACE FUNCTION check_material_availability(
    p_company_id UUID,
    p_product_id UUID,
    p_quantity DECIMAL,
    p_warehouse_id UUID
)
RETURNS TABLE (
    material_id UUID,
    material_name VARCHAR,
    required_quantity DECIMAL,
    available_quantity DECIMAL,
    shortage DECIMAL,
    is_available BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    WITH bom_materials AS (
        SELECT 
            bom.component_product_id,
            p.name,
            bom.quantity_required * p_quantity AS required_qty
        FROM bill_of_materials bom
        JOIN erp_products p ON bom.component_product_id = p.id
        WHERE bom.company_id = p_company_id
        AND bom.product_id = p_product_id
        AND bom.effective_date <= CURRENT_DATE
        AND (bom.expiry_date IS NULL OR bom.expiry_date >= CURRENT_DATE)
    ),
    inventory_levels AS (
        SELECT 
            product_id,
            COALESCE(SUM(quantity_available), 0) AS available_qty
        FROM inventory
        WHERE company_id = p_company_id
        AND warehouse_id = p_warehouse_id
        GROUP BY product_id
    )
    SELECT 
        bm.component_product_id,
        bm.name,
        bm.required_qty,
        COALESCE(il.available_qty, 0),
        GREATEST(bm.required_qty - COALESCE(il.available_qty, 0), 0),
        COALESCE(il.available_qty, 0) >= bm.required_qty
    FROM bom_materials bm
    LEFT JOIN inventory_levels il ON bm.component_product_id = il.product_id;
END;
$$ LANGUAGE plpgsql;

-- Function to allocate production costs to by-products and co-products
CREATE OR REPLACE FUNCTION allocate_production_costs(
    p_work_order_id UUID,
    p_allocation_method VARCHAR
)
RETURNS VOID AS $$
DECLARE
    v_total_cost DECIMAL;
    v_total_allocation_base DECIMAL;
    v_output RECORD;
BEGIN
    -- Get total production cost
    v_total_cost := calculate_production_cost(p_work_order_id);
    
    -- Calculate total allocation base based on method
    IF p_allocation_method = 'sales_value' THEN
        SELECT SUM(quantity_produced * COALESCE(p.selling_price, 0)) INTO v_total_allocation_base
        FROM production_outputs po
        JOIN erp_products p ON po.product_id = p.id
        WHERE po.work_order_id = p_work_order_id;
    ELSIF p_allocation_method = 'physical_quantity' THEN
        SELECT SUM(quantity_produced) INTO v_total_allocation_base
        FROM production_outputs
        WHERE work_order_id = p_work_order_id;
    END IF;
    
    -- Allocate costs to each output
    IF v_total_allocation_base > 0 THEN
        FOR v_output IN 
            SELECT id, quantity_produced, product_id
            FROM production_outputs
            WHERE work_order_id = p_work_order_id
        LOOP
            IF p_allocation_method = 'sales_value' THEN
                UPDATE production_outputs
                SET allocated_cost = v_total_cost * (
                    (quantity_produced * (SELECT selling_price FROM erp_products WHERE id = v_output.product_id)) 
                    / v_total_allocation_base
                )
                WHERE id = v_output.id;
            ELSIF p_allocation_method = 'physical_quantity' THEN
                UPDATE production_outputs
                SET allocated_cost = v_total_cost * (quantity_produced / v_total_allocation_base)
                WHERE id = v_output.id;
            END IF;
        END LOOP;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE bill_of_materials IS 'Stores bill of materials (BOM) for products';
COMMENT ON TABLE bom_substitutes IS 'Stores substitute materials for BOM items';
COMMENT ON TABLE product_types IS 'Categorizes products as raw materials, semi-finished, or finished goods';
COMMENT ON TABLE production_plans IS 'Stores production planning information';
COMMENT ON TABLE material_shortages IS 'Tracks material shortages for production plans';
COMMENT ON TABLE production_stages IS 'Defines production stages for tracking';
COMMENT ON TABLE production_stage_tracking IS 'Tracks progress through production stages';
COMMENT ON TABLE production_cost_components IS 'Stores detailed production cost breakdown';
COMMENT ON TABLE labor_costs IS 'Tracks labor costs for production orders';
COMMENT ON TABLE overhead_allocations IS 'Stores overhead cost allocations';
COMMENT ON TABLE production_batches IS 'Stores production batch information';
COMMENT ON TABLE batch_traceability IS 'Tracks material traceability for batches';
COMMENT ON TABLE job_work_orders IS 'Stores job work orders for outsourced production';
COMMENT ON TABLE job_work_materials_sent IS 'Tracks materials sent to job workers';
COMMENT ON TABLE job_work_finished_goods IS 'Tracks finished goods received from job workers';
COMMENT ON TABLE quality_check_templates IS 'Stores quality check templates';
COMMENT ON TABLE quality_check_parameters IS 'Stores quality check parameters';
COMMENT ON TABLE quality_inspection_records IS 'Stores quality inspection records';
COMMENT ON TABLE quality_inspection_results IS 'Stores detailed quality inspection results';
COMMENT ON TABLE defective_items IS 'Tracks defective items and their disposition';
COMMENT ON TABLE production_outputs IS 'Stores production outputs including by-products and co-products';

-- =====================================================
-- Completion Message
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Manufacturer Features migration completed successfully';
    RAISE NOTICE 'Created comprehensive manufacturing tables for BOM, production planning, costing, batches, job work, quality control, and by-products';
    RAISE NOTICE 'Created indexes for performance optimization';
    RAISE NOTICE 'Enabled Row Level Security (RLS) policies';
    RAISE NOTICE 'Created functions for cost calculation, material availability checking, and cost allocation';
END $$;

