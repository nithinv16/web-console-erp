-- =====================================================
-- Data Migration System Schema
-- =====================================================
-- Purpose: Comprehensive data migration infrastructure for customer onboarding
-- Features: Multi-source connectors, staging, mapping, validation, reconciliation
-- Version: 1.0
-- =====================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For fuzzy matching

-- =====================================================
-- 1. Migration Projects
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_projects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  source_system TEXT NOT NULL, -- 'tally', 'odoo', 'quickbooks', 'zoho', 'excel', 'custom'
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'uploading', 'staging', 'mapping', 'validating', 
    'sandbox', 'approved', 'loading', 'completed', 'failed', 'rolled_back'
  )),
  migration_type TEXT NOT NULL DEFAULT 'full' CHECK (migration_type IN ('full', 'incremental', 'delta')),
  priority TEXT DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  
  -- Metadata
  source_metadata JSONB DEFAULT '{}', -- Connection details, file info, etc.
  migration_config JSONB DEFAULT '{}', -- Configuration options
  
  -- Progress tracking
  total_records INTEGER DEFAULT 0,
  processed_records INTEGER DEFAULT 0,
  success_records INTEGER DEFAULT 0,
  failed_records INTEGER DEFAULT 0,
  warnings_count INTEGER DEFAULT 0,
  
  -- Timestamps
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  
  -- Audit
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_migration_name_per_company UNIQUE (company_id, name)
);

-- Index for performance
CREATE INDEX idx_migration_projects_company ON migration_projects(company_id);
CREATE INDEX idx_migration_projects_status ON migration_projects(status);
CREATE INDEX idx_migration_projects_created_at ON migration_projects(created_at DESC);

-- =====================================================
-- 2. Staging Tables (Raw Data Storage)
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_staging_data (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL, -- 'customer', 'product', 'invoice', 'ledger', 'stock', etc.
  source_id TEXT, -- Original ID from source system
  source_data JSONB NOT NULL, -- Raw extracted data
  normalized_data JSONB, -- After normalization
  
  -- Processing status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'normalized', 'mapped', 'validated', 'loaded', 'failed', 'skipped'
  )),
  validation_errors JSONB DEFAULT '[]',
  warnings JSONB DEFAULT '[]',
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_staging_project ON migration_staging_data(project_id);
CREATE INDEX idx_staging_entity_type ON migration_staging_data(entity_type);
CREATE INDEX idx_staging_status ON migration_staging_data(status);
CREATE INDEX idx_staging_source_id ON migration_staging_data(project_id, source_id);

-- =====================================================
-- 3. Mapping Rules
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_mapping_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  source_field TEXT NOT NULL,
  target_field TEXT NOT NULL,
  
  -- Mapping configuration
  mapping_type TEXT NOT NULL DEFAULT 'direct' CHECK (mapping_type IN (
    'direct', 'transform', 'lookup', 'calculated', 'constant', 'conditional'
  )),
  transformation_rule JSONB, -- Transformation logic
  default_value TEXT,
  is_required BOOLEAN DEFAULT false,
  
  -- Fuzzy matching config
  fuzzy_match_enabled BOOLEAN DEFAULT false,
  fuzzy_match_threshold DECIMAL(3,2) DEFAULT 0.80,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_mapping_per_field UNIQUE (project_id, entity_type, source_field, target_field)
);

-- Indexes
CREATE INDEX idx_mapping_rules_project ON migration_mapping_rules(project_id);
CREATE INDEX idx_mapping_rules_entity ON migration_mapping_rules(entity_type);

-- =====================================================
-- 4. Mapping Templates (Pre-built)
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_mapping_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  source_system TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  template_data JSONB NOT NULL, -- Complete mapping configuration
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  
  -- Usage tracking
  usage_count INTEGER DEFAULT 0,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index
CREATE INDEX idx_mapping_templates_source ON migration_mapping_templates(source_system, entity_type);

-- =====================================================
-- 5. Transformation Rules Library
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_transformation_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL, -- 'date', 'currency', 'uom', 'text', 'number'
  description TEXT,
  
  -- Transformation logic
  input_format TEXT,
  output_format TEXT,
  transformation_function TEXT NOT NULL, -- JavaScript/SQL function
  
  -- Examples
  examples JSONB DEFAULT '[]',
  
  -- Audit
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index
CREATE INDEX idx_transformation_rules_category ON migration_transformation_rules(category);

-- =====================================================
-- 6. Validation Rules
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_validation_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID REFERENCES migration_projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  field_name TEXT NOT NULL,
  
  -- Validation configuration
  validation_type TEXT NOT NULL CHECK (validation_type IN (
    'required', 'format', 'range', 'lookup', 'custom', 'business_rule'
  )),
  validation_config JSONB NOT NULL,
  error_message TEXT NOT NULL,
  severity TEXT DEFAULT 'error' CHECK (severity IN ('error', 'warning', 'info')),
  
  -- Audit
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index
CREATE INDEX idx_validation_rules_project ON migration_validation_rules(project_id);
CREATE INDEX idx_validation_rules_entity ON migration_validation_rules(entity_type);

-- =====================================================
-- 7. Reconciliation Data
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_reconciliation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  
  -- Reconciliation type
  recon_type TEXT NOT NULL CHECK (recon_type IN (
    'trial_balance', 'stock_value', 'sales_total', 'purchase_total', 
    'customer_count', 'product_count', 'invoice_count'
  )),
  
  -- Values
  source_value DECIMAL(20,2),
  target_value DECIMAL(20,2),
  difference DECIMAL(20,2),
  difference_percentage DECIMAL(5,2),
  
  -- Status
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'matched', 'variance', 'investigating')),
  notes TEXT,
  
  -- Details
  details JSONB DEFAULT '{}',
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index
CREATE INDEX idx_reconciliation_project ON migration_reconciliation(project_id);
CREATE INDEX idx_reconciliation_type ON migration_reconciliation(recon_type);

-- =====================================================
-- 8. Exception Queue
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_exceptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  staging_data_id UUID REFERENCES migration_staging_data(id) ON DELETE CASCADE,
  
  -- Exception details
  exception_type TEXT NOT NULL CHECK (exception_type IN (
    'validation_error', 'mapping_error', 'duplicate', 'missing_reference', 
    'business_rule_violation', 'data_quality', 'unknown'
  )),
  severity TEXT DEFAULT 'error' CHECK (severity IN ('error', 'warning', 'info')),
  error_message TEXT NOT NULL,
  error_details JSONB DEFAULT '{}',
  
  -- Resolution
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'ignored', 'escalated')),
  resolution_action TEXT, -- 'map_to_existing', 'create_new', 'skip', 'manual_fix'
  resolution_data JSONB,
  resolved_by UUID REFERENCES profiles(id),
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolution_notes TEXT,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_exceptions_project ON migration_exceptions(project_id);
CREATE INDEX idx_exceptions_status ON migration_exceptions(status);
CREATE INDEX idx_exceptions_type ON migration_exceptions(exception_type);
CREATE INDEX idx_exceptions_severity ON migration_exceptions(severity);

-- =====================================================
-- 9. Audit Trail & Rollback
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_audit_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  
  -- Action details
  action_type TEXT NOT NULL CHECK (action_type IN (
    'upload', 'normalize', 'map', 'validate', 'load', 'rollback', 'approve', 'reject'
  )),
  entity_type TEXT,
  entity_id UUID,
  
  -- Change tracking
  old_value JSONB,
  new_value JSONB,
  diff JSONB,
  
  -- Context
  user_id UUID REFERENCES profiles(id),
  ip_address INET,
  user_agent TEXT,
  notes TEXT,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_audit_log_project ON migration_audit_log(project_id);
CREATE INDEX idx_audit_log_action ON migration_audit_log(action_type);
CREATE INDEX idx_audit_log_created ON migration_audit_log(created_at DESC);

-- =====================================================
-- 10. Snapshots (for rollback)
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  
  -- Snapshot details
  snapshot_type TEXT NOT NULL CHECK (snapshot_type IN ('pre_migration', 'post_staging', 'post_load')),
  snapshot_data JSONB NOT NULL, -- Compressed snapshot of data state
  
  -- Metadata
  record_count INTEGER,
  data_size_bytes BIGINT,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index
CREATE INDEX idx_snapshots_project ON migration_snapshots(project_id);
CREATE INDEX idx_snapshots_type ON migration_snapshots(snapshot_type);

-- =====================================================
-- 11. Migration Manifest
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_manifests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  
  -- Manifest data
  manifest_data JSONB NOT NULL, -- Complete migration configuration
  
  -- Includes: mappings, transformations, validation rules, source metadata
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index
CREATE INDEX idx_manifests_project ON migration_manifests(project_id);

-- =====================================================
-- 12. Sandbox Tenants
-- =====================================================

CREATE TABLE IF NOT EXISTS migration_sandbox_tenants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  
  -- Sandbox details
  sandbox_name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  expires_at TIMESTAMP WITH TIME ZONE,
  
  -- Data loaded
  data_loaded_at TIMESTAMP WITH TIME ZONE,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_sandbox_per_project UNIQUE (project_id)
);

-- Index
CREATE INDEX idx_sandbox_tenants_project ON migration_sandbox_tenants(project_id);
CREATE INDEX idx_sandbox_tenants_company ON migration_sandbox_tenants(company_id);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE migration_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_staging_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_mapping_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_mapping_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_transformation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_validation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_reconciliation ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_manifests ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_sandbox_tenants ENABLE ROW LEVEL SECURITY;

-- RLS Policies for migration_projects
CREATE POLICY migration_projects_select ON migration_projects
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY migration_projects_insert ON migration_projects
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY migration_projects_update ON migration_projects
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM user_companies 
      WHERE user_id = auth.uid()
    )
  );

-- Similar policies for other tables (simplified for brevity)
-- In production, each table should have appropriate RLS policies

-- =====================================================
-- Helper Functions
-- =====================================================

-- Function to calculate migration progress
CREATE OR REPLACE FUNCTION calculate_migration_progress(p_project_id UUID)
RETURNS DECIMAL(5,2) AS $$
DECLARE
  v_total INTEGER;
  v_processed INTEGER;
BEGIN
  SELECT total_records, processed_records 
  INTO v_total, v_processed
  FROM migration_projects
  WHERE id = p_project_id;
  
  IF v_total = 0 THEN
    RETURN 0;
  END IF;
  
  RETURN ROUND((v_processed::DECIMAL / v_total::DECIMAL) * 100, 2);
END;
$$ LANGUAGE plpgsql;

-- Function to update project statistics
CREATE OR REPLACE FUNCTION update_migration_stats(p_project_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE migration_projects
  SET 
    total_records = (
      SELECT COUNT(*) FROM migration_staging_data 
      WHERE project_id = p_project_id
    ),
    processed_records = (
      SELECT COUNT(*) FROM migration_staging_data 
      WHERE project_id = p_project_id 
      AND status IN ('validated', 'loaded')
    ),
    success_records = (
      SELECT COUNT(*) FROM migration_staging_data 
      WHERE project_id = p_project_id 
      AND status = 'loaded'
    ),
    failed_records = (
      SELECT COUNT(*) FROM migration_staging_data 
      WHERE project_id = p_project_id 
      AND status = 'failed'
    ),
    warnings_count = (
      SELECT COUNT(*) FROM migration_exceptions 
      WHERE project_id = p_project_id 
      AND severity = 'warning'
    ),
    updated_at = NOW()
  WHERE id = p_project_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update stats automatically
CREATE OR REPLACE FUNCTION trigger_update_migration_stats()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM update_migration_stats(NEW.project_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER staging_data_stats_trigger
AFTER INSERT OR UPDATE ON migration_staging_data
FOR EACH ROW
EXECUTE FUNCTION trigger_update_migration_stats();

-- =====================================================
-- Seed Data: Pre-built Templates
-- =====================================================

-- Tally XML Template
INSERT INTO migration_mapping_templates (name, source_system, entity_type, template_data, description)
VALUES (
  'Tally XML - Ledgers',
  'tally',
  'ledger',
  '{
    "mappings": [
      {"source": "NAME", "target": "name", "type": "direct"},
      {"source": "PARENT", "target": "parent_account", "type": "lookup"},
      {"source": "OPENINGBALANCE", "target": "opening_balance", "type": "transform", "transform": "currency"}
    ]
  }'::jsonb,
  'Standard mapping for Tally ledger accounts'
)
ON CONFLICT (name) DO NOTHING;

-- Excel Template
INSERT INTO migration_mapping_templates (name, source_system, entity_type, template_data, description)
VALUES (
  'Excel - Products',
  'excel',
  'product',
  '{
    "mappings": [
      {"source": "Product Name", "target": "name", "type": "direct"},
      {"source": "SKU", "target": "sku", "type": "direct"},
      {"source": "Price", "target": "price", "type": "transform", "transform": "currency"},
      {"source": "HSN Code", "target": "hsn_code", "type": "direct"}
    ]
  }'::jsonb,
  'Standard mapping for Excel product imports'
)
ON CONFLICT (name) DO NOTHING;

-- =====================================================
-- Seed Data: Common Transformation Rules
-- =====================================================

INSERT INTO migration_transformation_rules (name, category, description, input_format, output_format, transformation_function)
VALUES 
  (
    'Indian Date Format',
    'date',
    'Convert DD/MM/YYYY to ISO format',
    'DD/MM/YYYY',
    'YYYY-MM-DD',
    'function transform(value) { const parts = value.split("/"); return `${parts[2]}-${parts[1]}-${parts[0]}`; }'
  ),
  (
    'Currency Cleanup',
    'currency',
    'Remove currency symbols and convert to decimal',
    '₹1,234.56',
    '1234.56',
    'function transform(value) { return parseFloat(value.replace(/[₹,]/g, "")); }'
  ),
  (
    'UoM Standardization',
    'uom',
    'Standardize unit of measurement',
    'Various',
    'Standard',
    'function transform(value) { const map = {"pc": "PCS", "pcs": "PCS", "piece": "PCS", "kg": "KG", "kgs": "KG"}; return map[value.toLowerCase()] || value.toUpperCase(); }'
  )
ON CONFLICT (name) DO NOTHING;

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE migration_projects IS 'Main migration project tracking table';
COMMENT ON TABLE migration_staging_data IS 'Staging area for raw extracted data before processing';
COMMENT ON TABLE migration_mapping_rules IS 'Field mapping rules from source to target system';
COMMENT ON TABLE migration_mapping_templates IS 'Pre-built mapping templates for common source systems';
COMMENT ON TABLE migration_transformation_rules IS 'Reusable transformation rules library';
COMMENT ON TABLE migration_validation_rules IS 'Business validation rules for data quality';
COMMENT ON TABLE migration_reconciliation IS 'Reconciliation data comparing source vs target totals';
COMMENT ON TABLE migration_exceptions IS 'Exception queue for manual review and resolution';
COMMENT ON TABLE migration_audit_log IS 'Complete audit trail of all migration actions';
COMMENT ON TABLE migration_snapshots IS 'Point-in-time snapshots for rollback capability';
COMMENT ON TABLE migration_manifests IS 'Complete migration configuration manifest';
COMMENT ON TABLE migration_sandbox_tenants IS 'Sandbox environments for dry-run testing';


-- =====================================================
-- Cutover Scheduling and Management
-- =====================================================

CREATE TABLE IF NOT EXISTS cutover_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN (
    'scheduled', 'in_progress', 'completed', 'failed', 'cancelled'
  )),
  pre_flight_checks JSONB DEFAULT '[]',
  
  -- Execution details
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  
  -- Audit
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_cutover_schedules_project ON cutover_schedules(migration_project_id);
CREATE INDEX idx_cutover_schedules_status ON cutover_schedules(status);
CREATE INDEX idx_cutover_schedules_scheduled_time ON cutover_schedules(scheduled_time);

-- Migration Backups
CREATE TABLE IF NOT EXISTS migration_backups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  backup_type TEXT NOT NULL CHECK (backup_type IN ('full', 'incremental', 'snapshot')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed')),
  backup_location TEXT,
  backup_size_bytes BIGINT,
  
  -- Metadata
  tables_backed_up TEXT[],
  record_counts JSONB DEFAULT '{}',
  
  -- Timestamps
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  
  -- Audit
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_migration_backups_project ON migration_backups(project_id);
CREATE INDEX idx_migration_backups_status ON migration_backups(status);

-- Migration Approvals
CREATE TABLE IF NOT EXISTS migration_approvals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  approver_type TEXT NOT NULL CHECK (approver_type IN ('customer', 'ca', 'admin')),
  approver_id UUID REFERENCES profiles(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  comments TEXT,
  approved_at TIMESTAMP WITH TIME ZONE,
  
  -- Audit
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_migration_approvals_project ON migration_approvals(project_id);
CREATE INDEX idx_migration_approvals_status ON migration_approvals(status);

-- Rollback Plans
CREATE TABLE IF NOT EXISTS migration_rollback_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'executed', 'failed')),
  rollback_steps JSONB DEFAULT '[]',
  backup_reference UUID REFERENCES migration_backups(id),
  
  -- Execution details
  executed_at TIMESTAMP WITH TIME ZONE,
  execution_log TEXT,
  
  -- Audit
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_rollback_plans_project ON migration_rollback_plans(project_id);
CREATE INDEX idx_rollback_plans_status ON migration_rollback_plans(status);

-- =====================================================
-- RLS Policies for Cutover Tables
-- =====================================================

-- Enable RLS
ALTER TABLE cutover_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_rollback_plans ENABLE ROW LEVEL SECURITY;

-- Cutover Schedules Policies
CREATE POLICY "Users can view cutover schedules for their company"
  ON cutover_schedules FOR SELECT
  USING (
    migration_project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create cutover schedules for their company"
  ON cutover_schedules FOR INSERT
  WITH CHECK (
    migration_project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update cutover schedules for their company"
  ON cutover_schedules FOR UPDATE
  USING (
    migration_project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Migration Backups Policies
CREATE POLICY "Users can view backups for their company"
  ON migration_backups FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create backups for their company"
  ON migration_backups FOR INSERT
  WITH CHECK (
    project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Migration Approvals Policies
CREATE POLICY "Users can view approvals for their company"
  ON migration_approvals FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create approvals for their company"
  ON migration_approvals FOR INSERT
  WITH CHECK (
    project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update their own approvals"
  ON migration_approvals FOR UPDATE
  USING (approver_id = auth.uid());

-- Rollback Plans Policies
CREATE POLICY "Users can view rollback plans for their company"
  ON migration_rollback_plans FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can create rollback plans for their company"
  ON migration_rollback_plans FOR INSERT
  WITH CHECK (
    project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update rollback plans for their company"
  ON migration_rollback_plans FOR UPDATE
  USING (
    project_id IN (
      SELECT id FROM migration_projects 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );
