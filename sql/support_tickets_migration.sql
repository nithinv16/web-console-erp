-- Support Tickets Migration
-- Requirements: 7.8, 20.5
-- 
-- This migration creates tables for customer support ticket management with
-- assignment, routing, SLA tracking, and escalation capabilities.

-- ============================================================================
-- Support Tickets Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS support_tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number VARCHAR(50) UNIQUE NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    
    -- Ticket details
    subject VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(50),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed', 'cancelled')),
    
    -- Assignment
    assigned_to UUID REFERENCES profiles(id),
    assigned_team VARCHAR(50),
    
    -- SLA tracking
    sla_due_date TIMESTAMP WITH TIME ZONE,
    sla_breached BOOLEAN DEFAULT FALSE,
    first_response_at TIMESTAMP WITH TIME ZONE,
    first_response_sla_minutes INTEGER DEFAULT 240, -- 4 hours default
    resolution_sla_hours INTEGER DEFAULT 48, -- 48 hours default
    
    -- Escalation
    escalation_level INTEGER DEFAULT 0,
    escalated_at TIMESTAMP WITH TIME ZONE,
    escalated_to UUID REFERENCES profiles(id),
    escalation_reason TEXT,
    
    -- Resolution
    resolved_at TIMESTAMP WITH TIME ZONE,
    resolved_by UUID REFERENCES profiles(id),
    resolution_notes TEXT,
    customer_satisfaction_rating INTEGER CHECK (customer_satisfaction_rating BETWEEN 1 AND 5),
    
    -- Source
    source VARCHAR(50) DEFAULT 'portal' CHECK (source IN ('portal', 'email', 'phone', 'chat', 'web_form')),
    
    -- Audit fields
    created_by UUID NOT NULL REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    closed_at TIMESTAMP WITH TIME ZONE
);

-- ============================================================================
-- Ticket Comments Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS ticket_comments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    comment TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT FALSE, -- Internal notes not visible to customer
    is_resolution BOOLEAN DEFAULT FALSE, -- Marks this as the resolution comment
    
    -- Audit fields
    created_by UUID NOT NULL REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- Ticket Attachments Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS ticket_attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size INTEGER,
    file_type VARCHAR(100),
    
    -- Audit fields
    uploaded_by UUID NOT NULL REFERENCES profiles(id),
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- Ticket History Table (for audit trail)
-- ============================================================================

CREATE TABLE IF NOT EXISTS ticket_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_id UUID NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    field_name VARCHAR(100) NOT NULL,
    old_value TEXT,
    new_value TEXT,
    changed_by UUID NOT NULL REFERENCES profiles(id),
    changed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- SLA Configuration Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS sla_configurations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    priority VARCHAR(20) NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    first_response_minutes INTEGER NOT NULL,
    resolution_hours INTEGER NOT NULL,
    escalation_hours INTEGER,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, priority)
);

-- ============================================================================
-- Escalation Rules Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS escalation_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    priority VARCHAR(20) CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    hours_before_escalation INTEGER NOT NULL,
    escalate_to_user_id UUID REFERENCES profiles(id),
    escalate_to_team VARCHAR(50),
    notification_template TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- Indexes
-- ============================================================================

-- Support Tickets indexes
CREATE INDEX IF NOT EXISTS idx_support_tickets_ticket_number 
    ON support_tickets(ticket_number);

CREATE INDEX IF NOT EXISTS idx_support_tickets_customer_id 
    ON support_tickets(customer_id);

CREATE INDEX IF NOT EXISTS idx_support_tickets_company_id 
    ON support_tickets(company_id);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status 
    ON support_tickets(status);

CREATE INDEX IF NOT EXISTS idx_support_tickets_priority 
    ON support_tickets(priority);

CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_to 
    ON support_tickets(assigned_to);

CREATE INDEX IF NOT EXISTS idx_support_tickets_sla_due 
    ON support_tickets(sla_due_date) 
    WHERE status NOT IN ('resolved', 'closed', 'cancelled');

CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at 
    ON support_tickets(created_at DESC);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_support_tickets_company_status 
    ON support_tickets(company_id, status);

CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned_status 
    ON support_tickets(assigned_to, status) 
    WHERE assigned_to IS NOT NULL;

-- Ticket Comments indexes
CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket_id 
    ON ticket_comments(ticket_id);

CREATE INDEX IF NOT EXISTS idx_ticket_comments_created_at 
    ON ticket_comments(created_at DESC);

-- Ticket Attachments indexes
CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket_id 
    ON ticket_attachments(ticket_id);

-- Ticket History indexes
CREATE INDEX IF NOT EXISTS idx_ticket_history_ticket_id 
    ON ticket_history(ticket_id);

CREATE INDEX IF NOT EXISTS idx_ticket_history_changed_at 
    ON ticket_history(changed_at DESC);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE escalation_rules ENABLE ROW LEVEL SECURITY;

-- Support Tickets policies
CREATE POLICY support_tickets_select_policy ON support_tickets
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY support_tickets_insert_policy ON support_tickets
    FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND created_by = auth.uid()
    );

CREATE POLICY support_tickets_update_policy ON support_tickets
    FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY support_tickets_delete_policy ON support_tickets
    FOR DELETE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Ticket Comments policies
CREATE POLICY ticket_comments_select_policy ON ticket_comments
    FOR SELECT
    USING (
        ticket_id IN (
            SELECT id FROM support_tickets 
            WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY ticket_comments_insert_policy ON ticket_comments
    FOR INSERT
    WITH CHECK (
        ticket_id IN (
            SELECT id FROM support_tickets 
            WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
        AND created_by = auth.uid()
    );

-- Ticket Attachments policies
CREATE POLICY ticket_attachments_select_policy ON ticket_attachments
    FOR SELECT
    USING (
        ticket_id IN (
            SELECT id FROM support_tickets 
            WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

CREATE POLICY ticket_attachments_insert_policy ON ticket_attachments
    FOR INSERT
    WITH CHECK (
        ticket_id IN (
            SELECT id FROM support_tickets 
            WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
        AND uploaded_by = auth.uid()
    );

-- Ticket History policies
CREATE POLICY ticket_history_select_policy ON ticket_history
    FOR SELECT
    USING (
        ticket_id IN (
            SELECT id FROM support_tickets 
            WHERE company_id IN (
                SELECT company_id FROM profiles WHERE id = auth.uid()
            )
        )
    );

-- SLA Configurations policies
CREATE POLICY sla_configurations_select_policy ON sla_configurations
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY sla_configurations_insert_policy ON sla_configurations
    FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY sla_configurations_update_policy ON sla_configurations
    FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Escalation Rules policies
CREATE POLICY escalation_rules_select_policy ON escalation_rules
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY escalation_rules_insert_policy ON escalation_rules
    FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY escalation_rules_update_policy ON escalation_rules
    FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- ============================================================================
-- Triggers
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_support_tickets_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER support_tickets_updated_at_trigger
    BEFORE UPDATE ON support_tickets
    FOR EACH ROW
    EXECUTE FUNCTION update_support_tickets_updated_at();

-- Trigger to calculate SLA due date
CREATE OR REPLACE FUNCTION calculate_sla_due_date()
RETURNS TRIGGER AS $$
DECLARE
    sla_hours INTEGER;
BEGIN
    -- Get SLA hours for the priority
    SELECT resolution_hours INTO sla_hours
    FROM sla_configurations
    WHERE company_id = NEW.company_id
    AND priority = NEW.priority
    AND is_active = TRUE
    LIMIT 1;
    
    -- If no SLA config found, use default from ticket
    IF sla_hours IS NULL THEN
        sla_hours := NEW.resolution_sla_hours;
    END IF;
    
    -- Calculate SLA due date
    NEW.sla_due_date := NEW.created_at + (sla_hours || ' hours')::INTERVAL;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_sla_trigger
    BEFORE INSERT ON support_tickets
    FOR EACH ROW
    EXECUTE FUNCTION calculate_sla_due_date();

-- Trigger to track ticket history
CREATE OR REPLACE FUNCTION track_ticket_changes()
RETURNS TRIGGER AS $$
BEGIN
    -- Track status changes
    IF OLD.status IS DISTINCT FROM NEW.status THEN
        INSERT INTO ticket_history (ticket_id, field_name, old_value, new_value, changed_by)
        VALUES (NEW.id, 'status', OLD.status, NEW.status, auth.uid());
    END IF;
    
    -- Track priority changes
    IF OLD.priority IS DISTINCT FROM NEW.priority THEN
        INSERT INTO ticket_history (ticket_id, field_name, old_value, new_value, changed_by)
        VALUES (NEW.id, 'priority', OLD.priority, NEW.priority, auth.uid());
    END IF;
    
    -- Track assignment changes
    IF OLD.assigned_to IS DISTINCT FROM NEW.assigned_to THEN
        INSERT INTO ticket_history (ticket_id, field_name, old_value, new_value, changed_by)
        VALUES (NEW.id, 'assigned_to', OLD.assigned_to::TEXT, NEW.assigned_to::TEXT, auth.uid());
    END IF;
    
    -- Track escalation
    IF OLD.escalation_level IS DISTINCT FROM NEW.escalation_level THEN
        INSERT INTO ticket_history (ticket_id, field_name, old_value, new_value, changed_by)
        VALUES (NEW.id, 'escalation_level', OLD.escalation_level::TEXT, NEW.escalation_level::TEXT, auth.uid());
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER track_ticket_changes_trigger
    AFTER UPDATE ON support_tickets
    FOR EACH ROW
    EXECUTE FUNCTION track_ticket_changes();

-- Trigger to check SLA breach
CREATE OR REPLACE FUNCTION check_sla_breach()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status NOT IN ('resolved', 'closed', 'cancelled') THEN
        IF NEW.sla_due_date < NOW() AND NEW.sla_breached = FALSE THEN
            NEW.sla_breached = TRUE;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER check_sla_breach_trigger
    BEFORE UPDATE ON support_tickets
    FOR EACH ROW
    EXECUTE FUNCTION check_sla_breach();

-- ============================================================================
-- Functions
-- ============================================================================

-- Function to generate ticket number
CREATE OR REPLACE FUNCTION generate_ticket_number(p_company_id UUID)
RETURNS VARCHAR AS $$
DECLARE
    ticket_count INTEGER;
    ticket_number VARCHAR;
BEGIN
    -- Get count of tickets for this company
    SELECT COUNT(*) INTO ticket_count
    FROM support_tickets
    WHERE company_id = p_company_id;
    
    -- Generate ticket number: TKT-YYYYMMDD-NNNN
    ticket_number := 'TKT-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD((ticket_count + 1)::TEXT, 4, '0');
    
    RETURN ticket_number;
END;
$$ LANGUAGE plpgsql;

-- Function to get ticket statistics
CREATE OR REPLACE FUNCTION get_ticket_stats(p_company_id UUID)
RETURNS TABLE (
    total_tickets BIGINT,
    open_tickets BIGINT,
    in_progress_tickets BIGINT,
    resolved_tickets BIGINT,
    closed_tickets BIGINT,
    sla_breached_tickets BIGINT,
    avg_resolution_time_hours NUMERIC,
    avg_first_response_minutes NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*)::BIGINT as total_tickets,
        COUNT(*) FILTER (WHERE status = 'open')::BIGINT as open_tickets,
        COUNT(*) FILTER (WHERE status = 'in_progress')::BIGINT as in_progress_tickets,
        COUNT(*) FILTER (WHERE status = 'resolved')::BIGINT as resolved_tickets,
        COUNT(*) FILTER (WHERE status = 'closed')::BIGINT as closed_tickets,
        COUNT(*) FILTER (WHERE sla_breached = TRUE)::BIGINT as sla_breached_tickets,
        AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600) FILTER (WHERE resolved_at IS NOT NULL) as avg_resolution_time_hours,
        AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 60) FILTER (WHERE first_response_at IS NOT NULL) as avg_first_response_minutes
    FROM support_tickets
    WHERE company_id = p_company_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get tickets due for escalation
CREATE OR REPLACE FUNCTION get_tickets_for_escalation(p_company_id UUID)
RETURNS TABLE (
    ticket_id UUID,
    ticket_number VARCHAR,
    priority VARCHAR,
    hours_open NUMERIC,
    escalation_threshold INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        st.id as ticket_id,
        st.ticket_number,
        st.priority,
        EXTRACT(EPOCH FROM (NOW() - st.created_at)) / 3600 as hours_open,
        er.hours_before_escalation as escalation_threshold
    FROM support_tickets st
    INNER JOIN escalation_rules er ON er.company_id = st.company_id 
        AND (er.priority = st.priority OR er.priority IS NULL)
        AND er.is_active = TRUE
    WHERE st.company_id = p_company_id
    AND st.status NOT IN ('resolved', 'closed', 'cancelled')
    AND EXTRACT(EPOCH FROM (NOW() - st.created_at)) / 3600 >= er.hours_before_escalation
    AND (st.escalation_level = 0 OR st.escalated_at < NOW() - (er.hours_before_escalation || ' hours')::INTERVAL)
    ORDER BY st.priority DESC, st.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to escalate ticket
CREATE OR REPLACE FUNCTION escalate_ticket(
    p_ticket_id UUID,
    p_escalated_to UUID,
    p_escalation_reason TEXT
)
RETURNS VOID AS $$
BEGIN
    UPDATE support_tickets
    SET 
        escalation_level = escalation_level + 1,
        escalated_at = NOW(),
        escalated_to = p_escalated_to,
        escalation_reason = p_escalation_reason,
        updated_at = NOW()
    WHERE id = p_ticket_id;
    
    -- Log escalation in history
    INSERT INTO ticket_history (ticket_id, field_name, old_value, new_value, changed_by)
    VALUES (p_ticket_id, 'escalated', 'false', 'true', auth.uid());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- Default SLA Configurations
-- ============================================================================

-- Note: These should be inserted per company during setup
-- Example:
-- INSERT INTO sla_configurations (company_id, priority, first_response_minutes, resolution_hours, escalation_hours)
-- VALUES 
--     ('company-uuid', 'urgent', 30, 4, 2),
--     ('company-uuid', 'high', 60, 8, 4),
--     ('company-uuid', 'medium', 240, 48, 24),
--     ('company-uuid', 'low', 480, 120, 72);

-- ============================================================================
-- Grants
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON support_tickets TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_comments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ticket_attachments TO authenticated;
GRANT SELECT ON ticket_history TO authenticated;
GRANT SELECT, INSERT, UPDATE ON sla_configurations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON escalation_rules TO authenticated;

GRANT EXECUTE ON FUNCTION generate_ticket_number(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_ticket_stats(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_tickets_for_escalation(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION escalate_ticket(UUID, UUID, TEXT) TO authenticated;

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE support_tickets IS 'Customer support tickets with SLA tracking and escalation';
COMMENT ON TABLE ticket_comments IS 'Comments and updates on support tickets';
COMMENT ON TABLE ticket_attachments IS 'File attachments for support tickets';
COMMENT ON TABLE ticket_history IS 'Audit trail of ticket changes';
COMMENT ON TABLE sla_configurations IS 'SLA configurations by priority level';
COMMENT ON TABLE escalation_rules IS 'Rules for automatic ticket escalation';

COMMENT ON COLUMN support_tickets.sla_breached IS 'Whether the SLA has been breached';
COMMENT ON COLUMN support_tickets.escalation_level IS 'Number of times ticket has been escalated';
COMMENT ON COLUMN ticket_comments.is_internal IS 'Internal notes not visible to customers';
COMMENT ON COLUMN ticket_comments.is_resolution IS 'Marks this comment as the resolution';

