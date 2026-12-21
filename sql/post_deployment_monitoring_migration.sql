-- ============================================================================
-- Post-Deployment Monitoring Migration
-- ============================================================================
-- This migration creates tables for tracking application health, errors,
-- user adoption, and system performance after deployment.
--
-- Tables:
-- - error_logs: Track application errors
-- - user_adoption_metrics: Track user adoption and engagement
-- - feature_usage_logs: Track feature usage
-- - system_health_metrics: Track system health indicators
-- - user_feedback: Collect user feedback
-- - deployment_metrics: Track deployment performance
-- ============================================================================

-- ============================================================================
-- Error Logs Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS error_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    error_type VARCHAR(50) NOT NULL CHECK (error_type IN ('client', 'server', 'database', 'api', 'network')),
    error_message TEXT NOT NULL,
    error_stack TEXT,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    url TEXT,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    user_agent TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for error_logs
CREATE INDEX IF NOT EXISTS idx_error_logs_timestamp ON error_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_error_type ON error_logs(error_type);
CREATE INDEX IF NOT EXISTS idx_error_logs_severity ON error_logs(severity);
CREATE INDEX IF NOT EXISTS idx_error_logs_company_id ON error_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_error_logs_user_id ON error_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_error_logs_resolved ON error_logs(resolved);
CREATE INDEX IF NOT EXISTS idx_error_logs_error_message ON error_logs USING gin(to_tsvector('english', error_message));

-- ============================================================================
-- User Adoption Metrics Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_adoption_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    metric_type VARCHAR(50) NOT NULL CHECK (metric_type IN (
        'daily_active_users',
        'weekly_active_users',
        'monthly_active_users',
        'new_users',
        'returning_users',
        'feature_usage',
        'session_duration'
    )),
    metric_value NUMERIC NOT NULL,
    date DATE NOT NULL,
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for user_adoption_metrics
CREATE INDEX IF NOT EXISTS idx_user_adoption_metrics_date ON user_adoption_metrics(date DESC);
CREATE INDEX IF NOT EXISTS idx_user_adoption_metrics_type ON user_adoption_metrics(metric_type);
CREATE INDEX IF NOT EXISTS idx_user_adoption_metrics_company_id ON user_adoption_metrics(company_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_adoption_metrics_unique ON user_adoption_metrics(metric_type, date, company_id);

-- ============================================================================
-- Feature Usage Logs Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS feature_usage_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    feature_name VARCHAR(100) NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    time_spent_ms INTEGER,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Indexes for feature_usage_logs
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_timestamp ON feature_usage_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_feature_name ON feature_usage_logs(feature_name);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_id ON feature_usage_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_company_id ON feature_usage_logs(company_id);

-- ============================================================================
-- System Health Metrics Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS system_health_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    metric_name VARCHAR(100) NOT NULL,
    metric_value NUMERIC NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('healthy', 'warning', 'critical')),
    threshold_warning NUMERIC NOT NULL,
    threshold_critical NUMERIC NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for system_health_metrics
CREATE INDEX IF NOT EXISTS idx_system_health_metrics_timestamp ON system_health_metrics(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_health_metrics_metric_name ON system_health_metrics(metric_name);
CREATE INDEX IF NOT EXISTS idx_system_health_metrics_status ON system_health_metrics(status);

-- ============================================================================
-- User Feedback Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    feedback_type VARCHAR(50) NOT NULL CHECK (feedback_type IN (
        'bug',
        'feature_request',
        'improvement',
        'praise',
        'complaint'
    )),
    category VARCHAR(100),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    priority VARCHAR(20) NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    status VARCHAR(50) NOT NULL DEFAULT 'new' CHECK (status IN (
        'new',
        'acknowledged',
        'in_progress',
        'resolved',
        'closed'
    )),
    assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    metadata JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for user_feedback
CREATE INDEX IF NOT EXISTS idx_user_feedback_created_at ON user_feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_feedback_user_id ON user_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_company_id ON user_feedback(company_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_feedback_type ON user_feedback(feedback_type);
CREATE INDEX IF NOT EXISTS idx_user_feedback_status ON user_feedback(status);
CREATE INDEX IF NOT EXISTS idx_user_feedback_priority ON user_feedback(priority);
CREATE INDEX IF NOT EXISTS idx_user_feedback_assigned_to ON user_feedback(assigned_to);

-- ============================================================================
-- Deployment Metrics Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS deployment_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    deployment_id VARCHAR(100) NOT NULL UNIQUE,
    deployment_date TIMESTAMPTZ NOT NULL,
    version VARCHAR(50) NOT NULL,
    error_rate_before NUMERIC NOT NULL,
    error_rate_after NUMERIC NOT NULL,
    avg_response_time_before NUMERIC NOT NULL,
    avg_response_time_after NUMERIC NOT NULL,
    user_satisfaction_before NUMERIC,
    user_satisfaction_after NUMERIC,
    rollback_required BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for deployment_metrics
CREATE INDEX IF NOT EXISTS idx_deployment_metrics_deployment_date ON deployment_metrics(deployment_date DESC);
CREATE INDEX IF NOT EXISTS idx_deployment_metrics_version ON deployment_metrics(version);
CREATE INDEX IF NOT EXISTS idx_deployment_metrics_rollback_required ON deployment_metrics(rollback_required);

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS
ALTER TABLE error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_adoption_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE feature_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_health_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE deployment_metrics ENABLE ROW LEVEL SECURITY;

-- Error Logs Policies
CREATE POLICY error_logs_select_policy ON error_logs
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        OR auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY error_logs_insert_policy ON error_logs
    FOR INSERT
    TO authenticated WITH CHECK (user_id IS NULL OR user_id = auth.uid());

CREATE POLICY error_logs_update_policy ON error_logs
    FOR UPDATE
    USING (
        auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

-- User Adoption Metrics Policies
CREATE POLICY user_adoption_metrics_select_policy ON user_adoption_metrics
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        OR auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY user_adoption_metrics_insert_policy ON user_adoption_metrics
    FOR INSERT
    TO service_role
    WITH CHECK (true); -- Allow system to insert metrics

-- Feature Usage Logs Policies
CREATE POLICY feature_usage_logs_select_policy ON feature_usage_logs
    FOR SELECT
    USING (
        user_id = auth.uid()
        OR company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        OR auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY feature_usage_logs_insert_policy ON feature_usage_logs
    FOR INSERT
    WITH CHECK (
        user_id = auth.uid()
        OR auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

-- System Health Metrics Policies
CREATE POLICY system_health_metrics_select_policy ON system_health_metrics
    FOR SELECT
    USING (
        auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY system_health_metrics_insert_policy ON system_health_metrics
    FOR INSERT
    TO service_role
    WITH CHECK (true); -- Allow system to insert metrics

-- User Feedback Policies
CREATE POLICY user_feedback_select_policy ON user_feedback
    FOR SELECT
    USING (
        user_id = auth.uid()
        OR assigned_to = auth.uid()
        OR company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        OR auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY user_feedback_insert_policy ON user_feedback
    FOR INSERT
    WITH CHECK (
        user_id = auth.uid()
        OR auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY user_feedback_update_policy ON user_feedback
    FOR UPDATE
    USING (
        user_id = auth.uid()
        OR assigned_to = auth.uid()
        OR auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

-- Deployment Metrics Policies
CREATE POLICY deployment_metrics_select_policy ON deployment_metrics
    FOR SELECT
    USING (
        auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY deployment_metrics_insert_policy ON deployment_metrics
    FOR INSERT
    WITH CHECK (
        auth.uid() IN (
            SELECT id FROM profiles WHERE role IN ('admin', 'super_admin')
        )
    );

-- ============================================================================
-- Functions
-- ============================================================================

-- Function to calculate error rate
CREATE OR REPLACE FUNCTION calculate_error_rate(
    p_start_date TIMESTAMPTZ,
    p_end_date TIMESTAMPTZ,
    p_company_id UUID DEFAULT NULL
)
RETURNS TABLE (
    total_errors BIGINT,
    total_requests BIGINT,
    error_rate NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    WITH error_count AS (
        SELECT COUNT(*) as errors
        FROM error_logs
        WHERE timestamp >= p_start_date
        AND timestamp <= p_end_date
        AND (p_company_id IS NULL OR company_id = p_company_id)
    ),
    request_count AS (
        SELECT COUNT(*) as requests
        FROM performance_metrics
        WHERE timestamp >= p_start_date
        AND timestamp <= p_end_date
        AND metric_type = 'api_call'
        AND (p_company_id IS NULL OR company_id = p_company_id)
    )
    SELECT 
        ec.errors,
        rc.requests,
        CASE 
            WHEN rc.requests > 0 THEN (ec.errors::NUMERIC / rc.requests::NUMERIC) * 100
            ELSE 0
        END as rate
    FROM error_count ec, request_count rc;
END;
$$ LANGUAGE plpgsql;

-- Function to get active users count
CREATE OR REPLACE FUNCTION get_active_users_count(
    p_period VARCHAR,
    p_date TIMESTAMPTZ,
    p_company_id UUID DEFAULT NULL
)
RETURNS INTEGER AS $$
DECLARE
    v_start_date TIMESTAMPTZ;
    v_count INTEGER;
BEGIN
    -- Calculate start date based on period
    CASE p_period
        WHEN 'daily' THEN
            v_start_date := p_date - INTERVAL '1 day';
        WHEN 'weekly' THEN
            v_start_date := p_date - INTERVAL '7 days';
        WHEN 'monthly' THEN
            v_start_date := p_date - INTERVAL '1 month';
        ELSE
            v_start_date := p_date - INTERVAL '1 day';
    END CASE;

    -- Count unique users
    SELECT COUNT(DISTINCT user_id) INTO v_count
    FROM erp_audit_logs
    WHERE created_at >= v_start_date
    AND created_at <= p_date
    AND (p_company_id IS NULL OR company_id = p_company_id);

    RETURN COALESCE(v_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to clean old monitoring data
CREATE OR REPLACE FUNCTION clean_old_monitoring_data(
    p_days_to_keep INTEGER DEFAULT 90
)
RETURNS TABLE (
    table_name TEXT,
    rows_deleted BIGINT
) AS $$
DECLARE
    v_cutoff_date TIMESTAMPTZ;
    v_deleted BIGINT;
BEGIN
    v_cutoff_date := NOW() - (p_days_to_keep || ' days')::INTERVAL;

    -- Clean error_logs
    DELETE FROM error_logs WHERE timestamp < v_cutoff_date;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    table_name := 'error_logs';
    rows_deleted := v_deleted;
    RETURN NEXT;

    -- Clean feature_usage_logs
    DELETE FROM feature_usage_logs WHERE timestamp < v_cutoff_date;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    table_name := 'feature_usage_logs';
    rows_deleted := v_deleted;
    RETURN NEXT;

    -- Clean system_health_metrics
    DELETE FROM system_health_metrics WHERE timestamp < v_cutoff_date;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    table_name := 'system_health_metrics';
    rows_deleted := v_deleted;
    RETURN NEXT;

    RETURN;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Triggers
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_monitoring_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER error_logs_updated_at
    BEFORE UPDATE ON error_logs
    FOR EACH ROW
    EXECUTE FUNCTION update_monitoring_updated_at();

CREATE TRIGGER user_feedback_updated_at
    BEFORE UPDATE ON user_feedback
    FOR EACH ROW
    EXECUTE FUNCTION update_monitoring_updated_at();

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE error_logs IS 'Tracks application errors for monitoring and debugging';
COMMENT ON TABLE user_adoption_metrics IS 'Tracks user adoption and engagement metrics';
COMMENT ON TABLE feature_usage_logs IS 'Logs feature usage for adoption analysis';
COMMENT ON TABLE system_health_metrics IS 'Tracks system health indicators';
COMMENT ON TABLE user_feedback IS 'Collects and manages user feedback';
COMMENT ON TABLE deployment_metrics IS 'Tracks deployment performance metrics';

COMMENT ON FUNCTION calculate_error_rate IS 'Calculates error rate for a given time period';
COMMENT ON FUNCTION get_active_users_count IS 'Gets count of active users for a given period';
COMMENT ON FUNCTION clean_old_monitoring_data IS 'Cleans old monitoring data to manage storage';
