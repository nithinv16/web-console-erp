-- Customer Interactions Migration
-- Requirements: 7.2, 7.6
-- 
-- This migration creates tables for tracking customer interactions including
-- calls, emails, meetings, and notes with timeline view support.

-- ============================================================================
-- Customer Interactions Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_interactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    interaction_type VARCHAR(20) NOT NULL CHECK (interaction_type IN ('call', 'email', 'meeting', 'note')),
    subject VARCHAR(255) NOT NULL,
    description TEXT,
    interaction_date TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Call-specific fields
    duration_minutes INTEGER,
    call_direction VARCHAR(10) CHECK (call_direction IN ('inbound', 'outbound')),
    call_status VARCHAR(20) CHECK (call_status IN ('completed', 'missed', 'voicemail')),
    
    -- Email-specific fields
    email_from VARCHAR(255),
    email_to TEXT[], -- Array of email addresses
    email_cc TEXT[], -- Array of CC email addresses
    
    -- Meeting-specific fields
    meeting_location VARCHAR(255),
    meeting_link VARCHAR(500),
    attendees TEXT[], -- Array of attendee names
    
    -- Common fields
    outcome TEXT,
    follow_up_required BOOLEAN DEFAULT FALSE,
    follow_up_date DATE,
    
    -- Audit fields
    created_by UUID NOT NULL REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- Indexes
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_customer_interactions_customer_id 
    ON customer_interactions(customer_id);

CREATE INDEX IF NOT EXISTS idx_customer_interactions_interaction_date 
    ON customer_interactions(interaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_customer_interactions_type 
    ON customer_interactions(interaction_type);

CREATE INDEX IF NOT EXISTS idx_customer_interactions_follow_up 
    ON customer_interactions(follow_up_required, follow_up_date) 
    WHERE follow_up_required = TRUE;

CREATE INDEX IF NOT EXISTS idx_customer_interactions_created_by 
    ON customer_interactions(created_by);

-- Composite index for common queries
CREATE INDEX IF NOT EXISTS idx_customer_interactions_customer_date 
    ON customer_interactions(customer_id, interaction_date DESC);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE customer_interactions ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view interactions for customers in their company
CREATE POLICY customer_interactions_select_policy ON customer_interactions
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM customers c
            INNER JOIN profiles p ON p.company_id = c.company_id
            WHERE c.id = customer_interactions.customer_id
            AND p.id = auth.uid()
        )
    );

-- Policy: Users can insert interactions for customers in their company
CREATE POLICY customer_interactions_insert_policy ON customer_interactions
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM customers c
            INNER JOIN profiles p ON p.company_id = c.company_id
            WHERE c.id = customer_interactions.customer_id
            AND p.id = auth.uid()
        )
        AND created_by = auth.uid()
    );

-- Policy: Users can update their own interactions
CREATE POLICY customer_interactions_update_policy ON customer_interactions
    FOR UPDATE
    USING (created_by = auth.uid())
    WITH CHECK (created_by = auth.uid());

-- Policy: Users can delete their own interactions
CREATE POLICY customer_interactions_delete_policy ON customer_interactions
    FOR DELETE
    USING (created_by = auth.uid());

-- ============================================================================
-- Triggers
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_customer_interactions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER customer_interactions_updated_at_trigger
    BEFORE UPDATE ON customer_interactions
    FOR EACH ROW
    EXECUTE FUNCTION update_customer_interactions_updated_at();

-- ============================================================================
-- Functions
-- ============================================================================

-- Function to get interaction statistics for a customer
CREATE OR REPLACE FUNCTION get_customer_interaction_stats(p_customer_id UUID)
RETURNS TABLE (
    total_interactions BIGINT,
    calls BIGINT,
    emails BIGINT,
    meetings BIGINT,
    notes BIGINT,
    last_interaction_date TIMESTAMP WITH TIME ZONE,
    next_follow_up_date DATE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*)::BIGINT as total_interactions,
        COUNT(*) FILTER (WHERE interaction_type = 'call')::BIGINT as calls,
        COUNT(*) FILTER (WHERE interaction_type = 'email')::BIGINT as emails,
        COUNT(*) FILTER (WHERE interaction_type = 'meeting')::BIGINT as meetings,
        COUNT(*) FILTER (WHERE interaction_type = 'note')::BIGINT as notes,
        MAX(interaction_date) as last_interaction_date,
        MIN(follow_up_date) FILTER (WHERE follow_up_required = TRUE AND follow_up_date >= CURRENT_DATE) as next_follow_up_date
    FROM customer_interactions
    WHERE customer_id = p_customer_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get upcoming follow-ups for a company
CREATE OR REPLACE FUNCTION get_upcoming_follow_ups(
    p_company_id UUID,
    p_days_ahead INTEGER DEFAULT 7
)
RETURNS TABLE (
    id UUID,
    customer_id UUID,
    customer_name VARCHAR,
    interaction_type VARCHAR,
    subject VARCHAR,
    follow_up_date DATE,
    days_until_follow_up INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ci.id,
        ci.customer_id,
        c.name as customer_name,
        ci.interaction_type,
        ci.subject,
        ci.follow_up_date,
        (ci.follow_up_date - CURRENT_DATE)::INTEGER as days_until_follow_up
    FROM customer_interactions ci
    INNER JOIN customers c ON c.id = ci.customer_id
    WHERE c.company_id = p_company_id
    AND ci.follow_up_required = TRUE
    AND ci.follow_up_date >= CURRENT_DATE
    AND ci.follow_up_date <= CURRENT_DATE + p_days_ahead
    ORDER BY ci.follow_up_date ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get overdue follow-ups for a company
CREATE OR REPLACE FUNCTION get_overdue_follow_ups(p_company_id UUID)
RETURNS TABLE (
    id UUID,
    customer_id UUID,
    customer_name VARCHAR,
    interaction_type VARCHAR,
    subject VARCHAR,
    follow_up_date DATE,
    days_overdue INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ci.id,
        ci.customer_id,
        c.name as customer_name,
        ci.interaction_type,
        ci.subject,
        ci.follow_up_date,
        (CURRENT_DATE - ci.follow_up_date)::INTEGER as days_overdue
    FROM customer_interactions ci
    INNER JOIN customers c ON c.id = ci.customer_id
    WHERE c.company_id = p_company_id
    AND ci.follow_up_required = TRUE
    AND ci.follow_up_date < CURRENT_DATE
    ORDER BY ci.follow_up_date ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- Sample Data (Optional - for testing)
-- ============================================================================

-- Note: Sample data should be inserted after customers and profiles exist
-- Example:
-- INSERT INTO customer_interactions (
--     customer_id,
--     interaction_type,
--     subject,
--     description,
--     interaction_date,
--     created_by
-- ) VALUES (
--     'customer-uuid',
--     'call',
--     'Initial Contact',
--     'Discussed product requirements',
--     NOW(),
--     'user-uuid'
-- );

-- ============================================================================
-- Grants
-- ============================================================================

-- Grant access to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON customer_interactions TO authenticated;
GRANT USAGE ON SEQUENCE customer_interactions_id_seq TO authenticated;

-- Grant execute on functions
GRANT EXECUTE ON FUNCTION get_customer_interaction_stats(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_upcoming_follow_ups(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_overdue_follow_ups(UUID) TO authenticated;

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE customer_interactions IS 'Stores all customer interactions including calls, emails, meetings, and notes';
COMMENT ON COLUMN customer_interactions.interaction_type IS 'Type of interaction: call, email, meeting, or note';
COMMENT ON COLUMN customer_interactions.call_direction IS 'For calls: inbound or outbound';
COMMENT ON COLUMN customer_interactions.call_status IS 'For calls: completed, missed, or voicemail';
COMMENT ON COLUMN customer_interactions.email_to IS 'Array of recipient email addresses';
COMMENT ON COLUMN customer_interactions.attendees IS 'Array of meeting attendee names';
COMMENT ON COLUMN customer_interactions.follow_up_required IS 'Whether this interaction requires a follow-up';
COMMENT ON COLUMN customer_interactions.follow_up_date IS 'Date when follow-up is scheduled';

COMMENT ON FUNCTION get_customer_interaction_stats(UUID) IS 'Returns interaction statistics for a specific customer';
COMMENT ON FUNCTION get_upcoming_follow_ups(UUID, INTEGER) IS 'Returns upcoming follow-ups for a company within specified days';
COMMENT ON FUNCTION get_overdue_follow_ups(UUID) IS 'Returns overdue follow-ups for a company';
