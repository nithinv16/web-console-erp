-- =====================================================
-- Workflow Engine Migration
-- =====================================================
-- Description: Comprehensive workflow engine for automating business processes
-- Requirements: 4.3, 15.2, 15.5, 20.1
-- Version: 1.0
-- =====================================================

-- =====================================================
-- WORKFLOW DEFINITIONS
-- =====================================================

-- Workflow Definitions Table
-- Stores reusable workflow templates
CREATE TABLE IF NOT EXISTS workflow_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    workflow_code VARCHAR(100) NOT NULL,
    workflow_name VARCHAR(255) NOT NULL,
    description TEXT,
    entity_type VARCHAR(100) NOT NULL, -- 'purchase_order', 'sales_order', 'leave_request', 'expense', etc.
    workflow_type VARCHAR(50) NOT NULL DEFAULT 'approval', -- 'approval', 'sequential', 'parallel', 'conditional'
    trigger_type VARCHAR(50) NOT NULL DEFAULT 'manual', -- 'manual', 'automatic', 'scheduled'
    trigger_conditions JSONB, -- Conditions that trigger the workflow
    is_active BOOLEAN DEFAULT true,
    version INTEGER DEFAULT 1,
    created_by UUID REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, workflow_code, version)
);

-- Workflow Steps Table
-- Defines individual steps in a workflow
CREATE TABLE IF NOT EXISTS workflow_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_definition_id UUID NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
    step_number INTEGER NOT NULL,
    step_name VARCHAR(255) NOT NULL,
    step_type VARCHAR(50) NOT NULL, -- 'approval', 'notification', 'action', 'condition', 'wait'
    step_config JSONB NOT NULL, -- Configuration specific to step type
    assignee_type VARCHAR(50), -- 'user', 'role', 'department', 'dynamic'
    assignee_ids TEXT[], -- Array of user/role/department IDs
    timeout_hours INTEGER, -- Hours before escalation
    escalation_config JSONB, -- Escalation rules
    is_required BOOLEAN DEFAULT true,
    parallel_execution BOOLEAN DEFAULT false, -- Can execute in parallel with other steps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(workflow_definition_id, step_number)
);

-- Workflow Transitions Table
-- Defines transitions between workflow steps
CREATE TABLE IF NOT EXISTS workflow_transitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_definition_id UUID NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
    from_step_id UUID REFERENCES workflow_steps(id) ON DELETE CASCADE,
    to_step_id UUID REFERENCES workflow_steps(id) ON DELETE CASCADE,
    condition_type VARCHAR(50), -- 'always', 'approved', 'rejected', 'custom'
    condition_expression JSONB, -- Custom condition logic
    priority INTEGER DEFAULT 0, -- Higher priority transitions evaluated first
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(workflow_definition_id, from_step_id, to_step_id)
);

-- =====================================================
-- WORKFLOW INSTANCES
-- =====================================================

-- Workflow Instances Table
-- Tracks active workflow executions
CREATE TABLE IF NOT EXISTS workflow_instances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    workflow_definition_id UUID NOT NULL REFERENCES workflow_definitions(id),
    instance_name VARCHAR(255),
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID NOT NULL,
    entity_reference VARCHAR(255), -- Human-readable reference (e.g., PO-001)
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'in_progress', 'completed', 'cancelled', 'failed'
    current_step_id UUID REFERENCES workflow_steps(id),
    started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    cancelled_by UUID REFERENCES profiles(id),
    cancellation_reason TEXT,
    initiated_by UUID REFERENCES profiles(id),
    context_data JSONB, -- Additional context for workflow execution
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Workflow Step Instances Table
-- Tracks execution of individual workflow steps
CREATE TABLE IF NOT EXISTS workflow_step_instances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_instance_id UUID NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
    workflow_step_id UUID NOT NULL REFERENCES workflow_steps(id),
    step_number INTEGER NOT NULL,
    step_name VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending', -- 'pending', 'in_progress', 'completed', 'skipped', 'failed'
    assigned_to UUID REFERENCES profiles(id),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    completed_by UUID REFERENCES profiles(id),
    action_taken VARCHAR(50), -- 'approved', 'rejected', 'completed', 'skipped'
    comments TEXT,
    attachments JSONB, -- Array of attachment references
    execution_data JSONB, -- Data generated during step execution
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Workflow History Table
-- Audit trail of all workflow actions
CREATE TABLE IF NOT EXISTS workflow_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_instance_id UUID NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
    workflow_step_instance_id UUID REFERENCES workflow_step_instances(id),
    action_type VARCHAR(50) NOT NULL, -- 'started', 'step_completed', 'approved', 'rejected', 'escalated', 'cancelled', 'completed'
    action_by UUID REFERENCES profiles(id),
    action_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    from_status VARCHAR(50),
    to_status VARCHAR(50),
    comments TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Workflow Notifications Table
-- Tracks notifications sent during workflow execution
CREATE TABLE IF NOT EXISTS workflow_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_instance_id UUID NOT NULL REFERENCES workflow_instances(id) ON DELETE CASCADE,
    workflow_step_instance_id UUID REFERENCES workflow_step_instances(id),
    notification_type VARCHAR(50) NOT NULL, -- 'assignment', 'reminder', 'escalation', 'completion'
    recipient_id UUID NOT NULL REFERENCES profiles(id),
    channel VARCHAR(50) NOT NULL, -- 'email', 'sms', 'in_app', 'push'
    subject VARCHAR(255),
    message TEXT NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE,
    read_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'sent', 'failed', 'read'
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- INDEXES
-- =====================================================

-- Workflow Definitions
CREATE INDEX IF NOT EXISTS idx_workflow_definitions_company_id ON workflow_definitions(company_id);
CREATE INDEX IF NOT EXISTS idx_workflow_definitions_entity_type ON workflow_definitions(entity_type);
CREATE INDEX IF NOT EXISTS idx_workflow_definitions_is_active ON workflow_definitions(is_active);
CREATE INDEX IF NOT EXISTS idx_workflow_definitions_workflow_code ON workflow_definitions(workflow_code);

-- Workflow Steps
CREATE INDEX IF NOT EXISTS idx_workflow_steps_definition_id ON workflow_steps(workflow_definition_id);
CREATE INDEX IF NOT EXISTS idx_workflow_steps_step_number ON workflow_steps(workflow_definition_id, step_number);

-- Workflow Transitions
CREATE INDEX IF NOT EXISTS idx_workflow_transitions_definition_id ON workflow_transitions(workflow_definition_id);
CREATE INDEX IF NOT EXISTS idx_workflow_transitions_from_step ON workflow_transitions(from_step_id);
CREATE INDEX IF NOT EXISTS idx_workflow_transitions_to_step ON workflow_transitions(to_step_id);

-- Workflow Instances
CREATE INDEX IF NOT EXISTS idx_workflow_instances_company_id ON workflow_instances(company_id);
CREATE INDEX IF NOT EXISTS idx_workflow_instances_definition_id ON workflow_instances(workflow_definition_id);
CREATE INDEX IF NOT EXISTS idx_workflow_instances_entity ON workflow_instances(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_workflow_instances_status ON workflow_instances(status);
CREATE INDEX IF NOT EXISTS idx_workflow_instances_initiated_by ON workflow_instances(initiated_by);

-- Workflow Step Instances
CREATE INDEX IF NOT EXISTS idx_workflow_step_instances_instance_id ON workflow_step_instances(workflow_instance_id);
CREATE INDEX IF NOT EXISTS idx_workflow_step_instances_assigned_to ON workflow_step_instances(assigned_to);
CREATE INDEX IF NOT EXISTS idx_workflow_step_instances_status ON workflow_step_instances(status);

-- Workflow History
CREATE INDEX IF NOT EXISTS idx_workflow_history_instance_id ON workflow_history(workflow_instance_id);
CREATE INDEX IF NOT EXISTS idx_workflow_history_action_by ON workflow_history(action_by);
CREATE INDEX IF NOT EXISTS idx_workflow_history_action_at ON workflow_history(action_at);

-- Workflow Notifications
CREATE INDEX IF NOT EXISTS idx_workflow_notifications_instance_id ON workflow_notifications(workflow_instance_id);
CREATE INDEX IF NOT EXISTS idx_workflow_notifications_recipient_id ON workflow_notifications(recipient_id);
CREATE INDEX IF NOT EXISTS idx_workflow_notifications_status ON workflow_notifications(status);

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE workflow_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_step_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_notifications ENABLE ROW LEVEL SECURITY;

-- Workflow Definitions Policies
CREATE POLICY workflow_definitions_select ON workflow_definitions
    FOR SELECT USING (company_id IN (SELECT get_user_company_ids()));

CREATE POLICY workflow_definitions_insert ON workflow_definitions
    FOR INSERT WITH CHECK (company_id IN (SELECT get_user_company_ids()));

CREATE POLICY workflow_definitions_update ON workflow_definitions
    FOR UPDATE USING (company_id IN (SELECT get_user_company_ids()));

CREATE POLICY workflow_definitions_delete ON workflow_definitions
    FOR DELETE USING (company_id IN (SELECT get_user_company_ids()));

-- Workflow Steps Policies
CREATE POLICY workflow_steps_select ON workflow_steps
    FOR SELECT USING (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_steps_insert ON workflow_steps
    FOR INSERT WITH CHECK (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_steps_update ON workflow_steps
    FOR UPDATE USING (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_steps_delete ON workflow_steps
    FOR DELETE USING (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

-- Workflow Transitions Policies
CREATE POLICY workflow_transitions_select ON workflow_transitions
    FOR SELECT USING (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_transitions_insert ON workflow_transitions
    FOR INSERT WITH CHECK (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_transitions_update ON workflow_transitions
    FOR UPDATE USING (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_transitions_delete ON workflow_transitions
    FOR DELETE USING (
        workflow_definition_id IN (
            SELECT id FROM workflow_definitions WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

-- Workflow Instances Policies
CREATE POLICY workflow_instances_select ON workflow_instances
    FOR SELECT USING (company_id IN (SELECT get_user_company_ids()));

CREATE POLICY workflow_instances_insert ON workflow_instances
    FOR INSERT WITH CHECK (company_id IN (SELECT get_user_company_ids()));

CREATE POLICY workflow_instances_update ON workflow_instances
    FOR UPDATE USING (company_id IN (SELECT get_user_company_ids()));

CREATE POLICY workflow_instances_delete ON workflow_instances
    FOR DELETE USING (company_id IN (SELECT get_user_company_ids()));

-- Workflow Step Instances Policies
CREATE POLICY workflow_step_instances_select ON workflow_step_instances
    FOR SELECT USING (
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_step_instances_insert ON workflow_step_instances
    FOR INSERT WITH CHECK (
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_step_instances_update ON workflow_step_instances
    FOR UPDATE USING (
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_step_instances_delete ON workflow_step_instances
    FOR DELETE USING (
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

-- Workflow History Policies
CREATE POLICY workflow_history_select ON workflow_history
    FOR SELECT USING (
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_history_insert ON workflow_history
    FOR INSERT WITH CHECK (
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

-- Workflow Notifications Policies
CREATE POLICY workflow_notifications_select ON workflow_notifications
    FOR SELECT USING (
        recipient_id = auth.uid() OR
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_notifications_insert ON workflow_notifications
    FOR INSERT WITH CHECK (
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

CREATE POLICY workflow_notifications_update ON workflow_notifications
    FOR UPDATE USING (
        recipient_id = auth.uid() OR
        workflow_instance_id IN (
            SELECT id FROM workflow_instances WHERE company_id IN (SELECT get_user_company_ids())
        )
    );

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to get pending workflow tasks for a user
CREATE OR REPLACE FUNCTION get_user_pending_workflow_tasks(user_id UUID)
RETURNS TABLE (
    workflow_instance_id UUID,
    workflow_step_instance_id UUID,
    entity_type VARCHAR,
    entity_reference VARCHAR,
    step_name VARCHAR,
    assigned_at TIMESTAMP WITH TIME ZONE,
    timeout_hours INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        wi.id as workflow_instance_id,
        wsi.id as workflow_step_instance_id,
        wi.entity_type,
        wi.entity_reference,
        wsi.step_name,
        wsi.created_at as assigned_at,
        ws.timeout_hours
    FROM workflow_step_instances wsi
    JOIN workflow_instances wi ON wsi.workflow_instance_id = wi.id
    JOIN workflow_steps ws ON wsi.workflow_step_id = ws.id
    WHERE wsi.assigned_to = user_id
    AND wsi.status = 'pending'
    AND wi.status IN ('pending', 'in_progress')
    ORDER BY wsi.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if workflow step is overdue
CREATE OR REPLACE FUNCTION is_workflow_step_overdue(step_instance_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    step_created TIMESTAMP WITH TIME ZONE;
    timeout_hrs INTEGER;
BEGIN
    SELECT wsi.created_at, ws.timeout_hours
    INTO step_created, timeout_hrs
    FROM workflow_step_instances wsi
    JOIN workflow_steps ws ON wsi.workflow_step_id = ws.id
    WHERE wsi.id = step_instance_id;
    
    IF timeout_hrs IS NULL THEN
        RETURN FALSE;
    END IF;
    
    RETURN NOW() > (step_created + (timeout_hrs || ' hours')::INTERVAL);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_workflow_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER workflow_definitions_updated_at
    BEFORE UPDATE ON workflow_definitions
    FOR EACH ROW EXECUTE FUNCTION update_workflow_updated_at();

CREATE TRIGGER workflow_steps_updated_at
    BEFORE UPDATE ON workflow_steps
    FOR EACH ROW EXECUTE FUNCTION update_workflow_updated_at();

CREATE TRIGGER workflow_instances_updated_at
    BEFORE UPDATE ON workflow_instances
    FOR EACH ROW EXECUTE FUNCTION update_workflow_updated_at();

CREATE TRIGGER workflow_step_instances_updated_at
    BEFORE UPDATE ON workflow_step_instances
    FOR EACH ROW EXECUTE FUNCTION update_workflow_updated_at();

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE workflow_definitions IS 'Stores reusable workflow templates for various business processes';
COMMENT ON TABLE workflow_steps IS 'Defines individual steps in a workflow definition';
COMMENT ON TABLE workflow_transitions IS 'Defines valid transitions between workflow steps';
COMMENT ON TABLE workflow_instances IS 'Tracks active executions of workflow definitions';
COMMENT ON TABLE workflow_step_instances IS 'Tracks execution of individual workflow steps';
COMMENT ON TABLE workflow_history IS 'Audit trail of all workflow actions and state changes';
COMMENT ON TABLE workflow_notifications IS 'Tracks notifications sent during workflow execution';
