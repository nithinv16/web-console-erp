-- Migration Sign-off and Rollback System
-- Phase 13: Additional migration features

-- =============================================
-- Migration Sign-offs Table
-- =============================================
CREATE TABLE IF NOT EXISTS migration_signoffs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  signoff_type TEXT NOT NULL CHECK (signoff_type IN ('customer', 'ca', 'technical')),
  signoff_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  signoff_email TEXT,
  signoff_name TEXT,
  signoff_role TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  comments TEXT,
  checklist_data JSONB, -- Checklist items with completion status
  signature_data TEXT, -- Digital signature or approval token
  ip_address TEXT,
  user_agent TEXT,
  signed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_migration_signoffs_project ON migration_signoffs(migration_project_id);
CREATE INDEX idx_migration_signoffs_type ON migration_signoffs(signoff_type);
CREATE INDEX idx_migration_signoffs_status ON migration_signoffs(status);

-- =============================================
-- Signoff Checklists Table
-- =============================================
CREATE TABLE IF NOT EXISTS signoff_checklists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  signoff_type TEXT NOT NULL CHECK (signoff_type IN ('customer', 'ca', 'technical')),
  item_code TEXT NOT NULL,
  item_title TEXT NOT NULL,
  item_description TEXT,
  is_mandatory BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 0,
  validation_query TEXT, -- SQL query to validate the item
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(signoff_type, item_code)
);

CREATE INDEX idx_signoff_checklists_type ON signoff_checklists(signoff_type);

-- =============================================
-- Migration Snapshots Table (for rollback)
-- =============================================
CREATE TABLE IF NOT EXISTS migration_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  snapshot_type TEXT CHECK (snapshot_type IN ('pre_cutover', 'post_cutover', 'manual')),
  snapshot_name TEXT NOT NULL,
  snapshot_size_bytes BIGINT,
  tables_included TEXT[], -- Array of table names
  row_counts JSONB, -- { "table_name": row_count }
  storage_location TEXT, -- Path or S3 URL
  compression_type TEXT DEFAULT 'gzip',
  encryption_enabled BOOLEAN DEFAULT true,
  retention_days INTEGER DEFAULT 90,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_migration_snapshots_project ON migration_snapshots(migration_project_id);
CREATE INDEX idx_migration_snapshots_type ON migration_snapshots(snapshot_type);
CREATE INDEX idx_migration_snapshots_expires ON migration_snapshots(expires_at);

-- =============================================
-- Rollback Requests Table
-- =============================================
CREATE TABLE IF NOT EXISTS rollback_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  snapshot_id UUID REFERENCES migration_snapshots(id) ON DELETE SET NULL,
  requested_by UUID NOT NULL REFERENCES profiles(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  justification TEXT,
  impact_analysis JSONB, -- Data loss, downtime estimates
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'in_progress', 'completed', 'failed')),
  approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  rollback_duration_seconds INTEGER,
  tables_restored TEXT[],
  rows_restored JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_rollback_requests_project ON rollback_requests(migration_project_id);
CREATE INDEX idx_rollback_requests_status ON rollback_requests(status);

-- =============================================
-- Migration Conflicts Table
-- =============================================
CREATE TABLE IF NOT EXISTS migration_conflicts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  conflict_type TEXT CHECK (conflict_type IN ('product_mapping', 'customer_mapping', 'account_mapping', 'duplicate_record', 'data_mismatch')),
  source_table TEXT NOT NULL,
  source_record_id TEXT,
  source_data JSONB NOT NULL,
  target_table TEXT,
  suggested_mapping JSONB, -- Suggested resolution
  mapping_confidence DECIMAL(5,2), -- 0-100
  status TEXT DEFAULT 'unresolved' CHECK (status IN ('unresolved', 'resolved', 'ignored', 'auto_resolved')),
  resolution_type TEXT CHECK (resolution_type IN ('manual', 'auto', 'bulk')),
  resolved_mapping JSONB,
  resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  severity TEXT CHECK (severity IN ('critical', 'warning', 'info')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_migration_conflicts_project ON migration_conflicts(migration_project_id);
CREATE INDEX idx_migration_conflicts_type ON migration_conflicts(conflict_type);
CREATE INDEX idx_migration_conflicts_status ON migration_conflicts(status);
CREATE INDEX idx_migration_conflicts_severity ON migration_conflicts(severity);

-- =============================================
-- Migration Progress Tracking Table
-- =============================================
CREATE TABLE IF NOT EXISTS migration_progress (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('upload', 'validate', 'map', 'import', 'reconcile', 'signoff', 'cutover', 'monitor')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'failed', 'skipped')),
  total_items INTEGER DEFAULT 0,
  processed_items INTEGER DEFAULT 0,
  successful_items INTEGER DEFAULT 0,
  failed_items INTEGER DEFAULT 0,
  warnings_count INTEGER DEFAULT 0,
  errors_count INTEGER DEFAULT 0,
  progress_percentage DECIMAL(5,2) DEFAULT 0,
  estimated_completion_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  error_message TEXT,
  metadata JSONB, -- Stage-specific data
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(migration_project_id, stage)
);

CREATE INDEX idx_migration_progress_project ON migration_progress(migration_project_id);
CREATE INDEX idx_migration_progress_stage ON migration_progress(stage);
CREATE INDEX idx_migration_progress_status ON migration_progress(status);

-- =============================================
-- Specialist Assignments Table
-- =============================================
CREATE TABLE IF NOT EXISTS migration_specialist_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  specialist_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  assignment_type TEXT DEFAULT 'primary' CHECK (assignment_type IN ('primary', 'secondary', 'consultant')),
  assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  task_description TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'reassigned')),
  hours_estimated DECIMAL(10,2),
  hours_spent DECIMAL(10,2) DEFAULT 0,
  assigned_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_specialist_assignments_project ON migration_specialist_assignments(migration_project_id);
CREATE INDEX idx_specialist_assignments_specialist ON migration_specialist_assignments(specialist_id);
CREATE INDEX idx_specialist_assignments_status ON migration_specialist_assignments(status);

-- =============================================
-- Specialist Tasks Table
-- =============================================
CREATE TABLE IF NOT EXISTS migration_specialist_tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  assignment_id UUID NOT NULL REFERENCES migration_specialist_assignments(id) ON DELETE CASCADE,
  task_title TEXT NOT NULL,
  task_description TEXT,
  task_type TEXT CHECK (task_type IN ('validation', 'mapping', 'review', 'communication', 'reconciliation', 'other')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'blocked')),
  due_date TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  time_spent_minutes INTEGER DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_specialist_tasks_assignment ON migration_specialist_tasks(assignment_id);
CREATE INDEX idx_specialist_tasks_status ON migration_specialist_tasks(status);
CREATE INDEX idx_specialist_tasks_priority ON migration_specialist_tasks(priority);

-- =============================================
-- Post-Migration Monitoring Table
-- =============================================
CREATE TABLE IF NOT EXISTS post_migration_monitoring (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  migration_project_id UUID NOT NULL REFERENCES migration_projects(id) ON DELETE CASCADE,
  check_type TEXT CHECK (check_type IN ('health', 'anomaly', 'validation', 'performance')),
  check_name TEXT NOT NULL,
  check_status TEXT CHECK (check_status IN ('pass', 'fail', 'warning')),
  check_result JSONB, -- Detailed results
  severity TEXT CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  alert_sent BOOLEAN DEFAULT false,
  alert_sent_at TIMESTAMPTZ,
  checked_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_post_migration_monitoring_project ON post_migration_monitoring(migration_project_id);
CREATE INDEX idx_post_migration_monitoring_type ON post_migration_monitoring(check_type);
CREATE INDEX idx_post_migration_monitoring_status ON post_migration_monitoring(check_status);
CREATE INDEX idx_post_migration_monitoring_severity ON post_migration_monitoring(severity);

-- =============================================
-- Triggers for updated_at
-- =============================================
CREATE OR REPLACE FUNCTION update_migration_extras_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_migration_signoffs_updated_at
  BEFORE UPDATE ON migration_signoffs
  FOR EACH ROW
  EXECUTE FUNCTION update_migration_extras_updated_at();

CREATE TRIGGER trigger_rollback_requests_updated_at
  BEFORE UPDATE ON rollback_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_migration_extras_updated_at();

CREATE TRIGGER trigger_migration_conflicts_updated_at
  BEFORE UPDATE ON migration_conflicts
  FOR EACH ROW
  EXECUTE FUNCTION update_migration_extras_updated_at();

CREATE TRIGGER trigger_migration_progress_updated_at
  BEFORE UPDATE ON migration_progress
  FOR EACH ROW
  EXECUTE FUNCTION update_migration_extras_updated_at();

CREATE TRIGGER trigger_specialist_assignments_updated_at
  BEFORE UPDATE ON migration_specialist_assignments
  FOR EACH ROW
  EXECUTE FUNCTION update_migration_extras_updated_at();

CREATE TRIGGER trigger_specialist_tasks_updated_at
  BEFORE UPDATE ON migration_specialist_tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_migration_extras_updated_at();

-- =============================================
-- Row Level Security
-- =============================================
ALTER TABLE migration_signoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE signoff_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE rollback_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_specialist_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_specialist_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_migration_monitoring ENABLE ROW LEVEL SECURITY;

-- Policies (simplified - check migration project ownership)
CREATE POLICY migration_signoffs_policy ON migration_signoffs
  USING (migration_project_id IN (
    SELECT id FROM migration_projects WHERE organization_id IN (
      SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY signoff_checklists_policy ON signoff_checklists
  FOR SELECT
  USING (true); -- Public read for checklist templates

CREATE POLICY migration_snapshots_policy ON migration_snapshots
  USING (migration_project_id IN (
    SELECT id FROM migration_projects WHERE organization_id IN (
      SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY rollback_requests_policy ON rollback_requests
  USING (migration_project_id IN (
    SELECT id FROM migration_projects WHERE organization_id IN (
      SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY migration_conflicts_policy ON migration_conflicts
  USING (migration_project_id IN (
    SELECT id FROM migration_projects WHERE organization_id IN (
      SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY migration_progress_policy ON migration_progress
  USING (migration_project_id IN (
    SELECT id FROM migration_projects WHERE organization_id IN (
      SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY specialist_assignments_policy ON migration_specialist_assignments
  USING (
    specialist_id = auth.uid() OR
    migration_project_id IN (
      SELECT id FROM migration_projects WHERE organization_id IN (
        SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY specialist_tasks_policy ON migration_specialist_tasks
  USING (assignment_id IN (
    SELECT id FROM migration_specialist_assignments WHERE specialist_id = auth.uid()
  ));

CREATE POLICY post_migration_monitoring_policy ON post_migration_monitoring
  USING (migration_project_id IN (
    SELECT id FROM migration_projects WHERE organization_id IN (
      SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
    )
  ));

-- =============================================
-- Insert Default Checklist Items
-- =============================================
INSERT INTO signoff_checklists (signoff_type, item_code, item_title, item_description, is_mandatory, display_order) VALUES
-- Customer Checklist
('customer', 'DATA_ACCURACY', 'Data Accuracy Verified', 'All imported data matches source system records', true, 1),
('customer', 'COMPLETENESS', 'Data Completeness Confirmed', 'No missing records or transactions', true, 2),
('customer', 'BALANCES', 'Opening Balances Correct', 'Opening stock and ledger balances are accurate', true, 3),
('customer', 'FUNCTIONALITY', 'System Functionality Tested', 'Key workflows have been tested and work correctly', true, 4),
('customer', 'TRAINING', 'User Training Completed', 'Team has been trained on the new system', false, 5),
('customer', 'BACKUP', 'Legacy System Backup Confirmed', 'Original data is backed up and accessible', true, 6),

-- CA Checklist
('ca', 'TRIAL_BALANCE', 'Trial Balance Matches', 'Debits equal credits, matches source system', true, 1),
('ca', 'GST_DATA', 'GST Data Validated', 'GSTIN, tax rates, and amounts are correct', true, 2),
('ca', 'STOCK_VALUATION', 'Stock Valuation Verified', 'Opening stock value matches source', true, 3),
('ca', 'TRANSACTIONS', 'Transaction Count Validated', 'All transactions imported successfully', true, 4),
('ca', 'COMPLIANCE', 'Compliance Requirements Met', 'GST, TDS, and statutory requirements are satisfied', true, 5),
('ca', 'RECONCILIATION', 'Reconciliation Report Reviewed', 'All discrepancies have been resolved', true, 6),

-- Technical Checklist
('technical', 'DATA_INTEGRITY', 'Data Integrity Checks Passed', 'No orphaned records or broken references', true, 1),
('technical', 'PERFORMANCE', 'Performance Benchmarks Met', 'System response times are acceptable', true, 2),
('technical', 'SECURITY', 'Security Audit Completed', 'Access controls and encryption are in place', true, 3),
('technical', 'BACKUP_RESTORE', 'Backup/Restore Tested', 'Rollback capability has been verified', true, 4),
('technical', 'INTEGRATIONS', 'Integrations Tested', 'Payment gateways, GST portal, etc. are working', false, 5),
('technical', 'MONITORING', 'Monitoring Configured', 'Alerts and health checks are active', true, 6)
ON CONFLICT (signoff_type, item_code) DO NOTHING;

COMMENT ON TABLE migration_signoffs IS 'Customer and CA sign-offs before go-live';
COMMENT ON TABLE migration_snapshots IS 'Database snapshots for rollback capability';
COMMENT ON TABLE rollback_requests IS 'Rollback requests with approval workflow';
COMMENT ON TABLE migration_conflicts IS 'Mapping conflicts requiring resolution';
COMMENT ON TABLE migration_progress IS 'Real-time migration progress tracking';
COMMENT ON TABLE migration_specialist_assignments IS 'Specialist assignments for assisted migration';
COMMENT ON TABLE post_migration_monitoring IS 'Post-migration health and anomaly checks';
