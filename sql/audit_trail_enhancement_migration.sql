-- =====================================================
-- Audit Trail Enhancement Migration
-- =====================================================
-- This migration enhances the audit logging system with:
-- - Audit retention policies
-- - Archive table for old logs
-- - Enhanced search and filtering
-- - Audit reports and statistics
-- Requirements: 1.4, 17.6
-- =====================================================

-- Create audit retention policies table
CREATE TABLE IF NOT EXISTS audit_retention_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    retention_days INTEGER NOT NULL DEFAULT 365,
    archive_enabled BOOLEAN NOT NULL DEFAULT false,
    archive_location TEXT,
    auto_cleanup_enabled BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id)
);

-- Create audit logs archive table (same structure as erp_audit_logs)
CREATE TABLE IF NOT EXISTS erp_audit_logs_archive (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    company_id UUID NOT NULL,
    action TEXT NOT NULL,
    module TEXT NOT NULL,
    record_id TEXT,
    old_values JSONB,
    new_values JSONB,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE,
    archived_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Add indexes for better search performance
CREATE INDEX IF NOT EXISTS idx_audit_logs_ip_address ON erp_audit_logs(ip_address);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_agent ON erp_audit_logs(user_agent);
CREATE INDEX IF NOT EXISTS idx_audit_logs_record_id ON erp_audit_logs(record_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON erp_audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_composite ON erp_audit_logs(company_id, module, created_at);

-- Add indexes for archive table
CREATE INDEX IF NOT EXISTS idx_audit_archive_company_id ON erp_audit_logs_archive(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_archive_user_id ON erp_audit_logs_archive(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_archive_created_at ON erp_audit_logs_archive(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_archive_archived_at ON erp_audit_logs_archive(archived_at);

-- Enable Row Level Security
ALTER TABLE audit_retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE erp_audit_logs_archive ENABLE ROW LEVEL SECURITY;

-- RLS Policies for audit_retention_policies
CREATE POLICY "Users can view their company's retention policy"
    ON audit_retention_policies FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY "Admins can manage retention policies"
    ON audit_retention_policies FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles p
            JOIN user_roles ur ON p.id = ur.user_id
            JOIN roles r ON ur.role_id = r.id
            WHERE p.id = auth.uid()
            AND r.code IN ('super_admin', 'admin')
            AND p.company_id = audit_retention_policies.company_id
        )
    );

-- RLS Policies for erp_audit_logs_archive
CREATE POLICY "Users can view their company's archived audit logs"
    ON erp_audit_logs_archive FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Function to generate audit reports
CREATE OR REPLACE FUNCTION generate_audit_report(
    p_company_id UUID,
    p_report_type TEXT,
    p_start_date TIMESTAMP WITH TIME ZONE,
    p_end_date TIMESTAMP WITH TIME ZONE,
    p_user_id UUID DEFAULT NULL,
    p_module TEXT DEFAULT NULL
)
RETURNS TABLE (
    report_data JSONB
) AS $$
BEGIN
    IF p_report_type = 'user_activity' THEN
        RETURN QUERY
        SELECT jsonb_build_object(
            'user_id', user_id,
            'total_actions', COUNT(*),
            'actions_by_module', jsonb_object_agg(module, module_count)
        ) as report_data
        FROM (
            SELECT 
                user_id,
                module,
                COUNT(*) as module_count
            FROM erp_audit_logs
            WHERE company_id = p_company_id
            AND created_at BETWEEN p_start_date AND p_end_date
            AND (p_user_id IS NULL OR user_id = p_user_id)
            GROUP BY user_id, module
        ) subquery
        GROUP BY user_id;
        
    ELSIF p_report_type = 'data_changes' THEN
        RETURN QUERY
        SELECT jsonb_build_object(
            'module', module,
            'total_changes', COUNT(*),
            'creates', SUM(CASE WHEN action = 'create' THEN 1 ELSE 0 END),
            'updates', SUM(CASE WHEN action = 'update' THEN 1 ELSE 0 END),
            'deletes', SUM(CASE WHEN action = 'delete' THEN 1 ELSE 0 END)
        ) as report_data
        FROM erp_audit_logs
        WHERE company_id = p_company_id
        AND created_at BETWEEN p_start_date AND p_end_date
        AND action IN ('create', 'update', 'delete')
        AND (p_module IS NULL OR module = p_module)
        GROUP BY module;
        
    ELSIF p_report_type = 'security_events' THEN
        RETURN QUERY
        SELECT jsonb_build_object(
            'event_type', action,
            'count', COUNT(*),
            'unique_users', COUNT(DISTINCT user_id),
            'unique_ips', COUNT(DISTINCT ip_address)
        ) as report_data
        FROM erp_audit_logs
        WHERE company_id = p_company_id
        AND created_at BETWEEN p_start_date AND p_end_date
        AND action IN ('login', 'logout', 'login_failed', 'session_timeout', 'permission_denied')
        GROUP BY action;
        
    ELSIF p_report_type = 'compliance' THEN
        RETURN QUERY
        SELECT jsonb_build_object(
            'date', DATE(created_at),
            'total_actions', COUNT(*),
            'users_active', COUNT(DISTINCT user_id),
            'modules_accessed', COUNT(DISTINCT module),
            'data_exports', SUM(CASE WHEN action = 'export' THEN 1 ELSE 0 END),
            'data_deletions', SUM(CASE WHEN action = 'delete' THEN 1 ELSE 0 END)
        ) as report_data
        FROM erp_audit_logs
        WHERE company_id = p_company_id
        AND created_at BETWEEN p_start_date AND p_end_date
        GROUP BY DATE(created_at)
        ORDER BY DATE(created_at);
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get audit statistics
CREATE OR REPLACE FUNCTION get_audit_statistics(
    p_company_id UUID,
    p_start_date TIMESTAMP WITH TIME ZONE,
    p_end_date TIMESTAMP WITH TIME ZONE
)
RETURNS TABLE (
    total_logs BIGINT,
    unique_users BIGINT,
    unique_ips BIGINT,
    actions_by_module JSONB,
    actions_by_type JSONB,
    top_users JSONB,
    hourly_distribution JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        (SELECT COUNT(*) FROM erp_audit_logs 
         WHERE company_id = p_company_id 
         AND created_at BETWEEN p_start_date AND p_end_date) as total_logs,
        
        (SELECT COUNT(DISTINCT user_id) FROM erp_audit_logs 
         WHERE company_id = p_company_id 
         AND created_at BETWEEN p_start_date AND p_end_date) as unique_users,
        
        (SELECT COUNT(DISTINCT ip_address) FROM erp_audit_logs 
         WHERE company_id = p_company_id 
         AND created_at BETWEEN p_start_date AND p_end_date
         AND ip_address IS NOT NULL) as unique_ips,
        
        (SELECT jsonb_object_agg(module, count)
         FROM (
             SELECT module, COUNT(*) as count
             FROM erp_audit_logs
             WHERE company_id = p_company_id 
             AND created_at BETWEEN p_start_date AND p_end_date
             GROUP BY module
         ) subquery) as actions_by_module,
        
        (SELECT jsonb_object_agg(action, count)
         FROM (
             SELECT action, COUNT(*) as count
             FROM erp_audit_logs
             WHERE company_id = p_company_id 
             AND created_at BETWEEN p_start_date AND p_end_date
             GROUP BY action
         ) subquery) as actions_by_type,
        
        (SELECT jsonb_agg(jsonb_build_object('user_id', user_id, 'count', count))
         FROM (
             SELECT user_id, COUNT(*) as count
             FROM erp_audit_logs
             WHERE company_id = p_company_id 
             AND created_at BETWEEN p_start_date AND p_end_date
             GROUP BY user_id
             ORDER BY count DESC
             LIMIT 10
         ) subquery) as top_users,
        
        (SELECT jsonb_object_agg(hour, count)
         FROM (
             SELECT EXTRACT(HOUR FROM created_at) as hour, COUNT(*) as count
             FROM erp_audit_logs
             WHERE company_id = p_company_id 
             AND created_at BETWEEN p_start_date AND p_end_date
             GROUP BY EXTRACT(HOUR FROM created_at)
             ORDER BY hour
         ) subquery) as hourly_distribution;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to automatically cleanup old logs based on retention policy
CREATE OR REPLACE FUNCTION auto_cleanup_audit_logs()
RETURNS void AS $$
DECLARE
    policy_record RECORD;
    cutoff_date TIMESTAMP WITH TIME ZONE;
BEGIN
    FOR policy_record IN 
        SELECT * FROM audit_retention_policies 
        WHERE auto_cleanup_enabled = true
    LOOP
        cutoff_date := CURRENT_TIMESTAMP - (policy_record.retention_days || ' days')::INTERVAL;
        
        -- Archive if enabled
        IF policy_record.archive_enabled THEN
            INSERT INTO erp_audit_logs_archive
            SELECT *, CURRENT_TIMESTAMP as archived_at
            FROM erp_audit_logs
            WHERE company_id = policy_record.company_id
            AND created_at < cutoff_date;
        END IF;
        
        -- Delete old logs
        DELETE FROM erp_audit_logs
        WHERE company_id = policy_record.company_id
        AND created_at < cutoff_date;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a scheduled job to run cleanup (requires pg_cron extension)
-- Uncomment if pg_cron is available:
-- SELECT cron.schedule('audit-log-cleanup', '0 2 * * *', 'SELECT auto_cleanup_audit_logs()');

-- Grant necessary permissions
GRANT SELECT ON audit_retention_policies TO authenticated;
GRANT SELECT ON erp_audit_logs_archive TO authenticated;
GRANT EXECUTE ON FUNCTION generate_audit_report TO authenticated;
GRANT EXECUTE ON FUNCTION get_audit_statistics TO authenticated;

-- Add comments for documentation
COMMENT ON TABLE audit_retention_policies IS 'Stores audit log retention policies per company';
COMMENT ON TABLE erp_audit_logs_archive IS 'Archive table for old audit logs';
COMMENT ON FUNCTION generate_audit_report IS 'Generates various types of audit reports';
COMMENT ON FUNCTION get_audit_statistics IS 'Provides statistical analysis of audit logs';
COMMENT ON FUNCTION auto_cleanup_audit_logs IS 'Automatically cleans up old audit logs based on retention policies';
