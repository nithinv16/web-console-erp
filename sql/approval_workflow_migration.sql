-- Approval Workflow Migration
-- Requirements: 4.3, 20.1

-- =====================================================
-- APPROVAL WORKFLOWS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS approval_workflows (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    workflow_name VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('purchase_order', 'purchase_requisition', 'sales_order', 'expense', 'leave_request')),
    approval_threshold DECIMAL(15, 2) NOT NULL DEFAULT 0,
    requires_approval BOOLEAN NOT NULL DEFAULT true,
    approval_levels INTEGER NOT NULL DEFAULT 1 CHECK (approval_levels > 0 AND approval_levels <= 5),
    approver_roles TEXT[], -- Array of role IDs
    approver_users TEXT[], -- Array of user IDs
    escalation_hours INTEGER DEFAULT 24,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id, entity_type)
);

-- Indexes for approval_workflows
CREATE INDEX idx_approval_workflows_company ON approval_workflows(company_id);
CREATE INDEX idx_approval_workflows_entity_type ON approval_workflows(entity_type);
CREATE INDEX idx_approval_workflows_active ON approval_workflows(is_active);

-- =====================================================
-- APPROVAL REQUESTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS approval_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    workflow_id UUID NOT NULL REFERENCES approval_workflows(id) ON DELETE RESTRICT,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    entity_number VARCHAR(50) NOT NULL,
    requested_by UUID NOT NULL REFERENCES profiles(id),
    requested_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    current_level INTEGER NOT NULL DEFAULT 1,
    total_levels INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    amount DECIMAL(15, 2),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for approval_requests
CREATE INDEX idx_approval_requests_company ON approval_requests(company_id);
CREATE INDEX idx_approval_requests_workflow ON approval_requests(workflow_id);
CREATE INDEX idx_approval_requests_entity ON approval_requests(entity_type, entity_id);
CREATE INDEX idx_approval_requests_requested_by ON approval_requests(requested_by);
CREATE INDEX idx_approval_requests_status ON approval_requests(status);

-- =====================================================
-- APPROVAL STEPS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS approval_steps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    approval_request_id UUID NOT NULL REFERENCES approval_requests(id) ON DELETE CASCADE,
    level INTEGER NOT NULL CHECK (level > 0),
    approver_id UUID NOT NULL REFERENCES profiles(id),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'skipped')),
    approved_at TIMESTAMP WITH TIME ZONE,
    rejection_reason TEXT,
    comments TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(approval_request_id, level)
);

-- Indexes for approval_steps
CREATE INDEX idx_approval_steps_request ON approval_steps(approval_request_id);
CREATE INDEX idx_approval_steps_approver ON approval_steps(approver_id);
CREATE INDEX idx_approval_steps_status ON approval_steps(status);
CREATE INDEX idx_approval_steps_level ON approval_steps(level);

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_approval_workflows_updated_at
BEFORE UPDATE ON approval_workflows
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_approval_requests_updated_at
BEFORE UPDATE ON approval_requests
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_approval_steps_updated_at
BEFORE UPDATE ON approval_steps
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS
ALTER TABLE approval_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_steps ENABLE ROW LEVEL SECURITY;

-- RLS Policies for approval_workflows
CREATE POLICY approval_workflows_select_policy ON approval_workflows
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY approval_workflows_insert_policy ON approval_workflows
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY approval_workflows_update_policy ON approval_workflows
    FOR UPDATE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY approval_workflows_delete_policy ON approval_workflows
    FOR DELETE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- RLS Policies for approval_requests
CREATE POLICY approval_requests_select_policy ON approval_requests
    FOR SELECT USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY approval_requests_insert_policy ON approval_requests
    FOR INSERT WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY approval_requests_update_policy ON approval_requests
    FOR UPDATE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY approval_requests_delete_policy ON approval_requests
    FOR DELETE USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- RLS Policies for approval_steps
CREATE POLICY approval_steps_select_policy ON approval_steps
    FOR SELECT USING (
        approval_request_id IN (
            SELECT id FROM approval_requests WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY approval_steps_insert_policy ON approval_steps
    FOR INSERT WITH CHECK (
        approval_request_id IN (
            SELECT id FROM approval_requests WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY approval_steps_update_policy ON approval_steps
    FOR UPDATE USING (
        approval_request_id IN (
            SELECT id FROM approval_requests WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY approval_steps_delete_policy ON approval_steps
    FOR DELETE USING (
        approval_request_id IN (
            SELECT id FROM approval_requests WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE approval_workflows IS 'Stores approval workflow configurations for different entity types';
COMMENT ON TABLE approval_requests IS 'Stores approval requests for entities requiring approval';
COMMENT ON TABLE approval_steps IS 'Stores individual approval steps within an approval request';

-- =====================================================
-- SAMPLE DATA (Optional - for testing)
-- =====================================================

-- Insert default approval workflow for purchase orders
-- Note: This would be customized per company in production
-- INSERT INTO approval_workflows (company_id, workflow_name, entity_type, approval_threshold, approval_levels, approver_users)
-- VALUES (
--     'company-uuid-here',
--     'Purchase Order Approval',
--     'purchase_order',
--     50000.00,
--     2,
--     ARRAY['approver1-uuid', 'approver2-uuid']
-- );
