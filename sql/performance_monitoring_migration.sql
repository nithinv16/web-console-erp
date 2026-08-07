-- ============================================================================
-- Performance Monitoring Migration
-- ============================================================================
-- This migration creates tables and functions for comprehensive performance
-- monitoring including metrics collection, slow query logging, alerting,
-- and session recording.
-- ============================================================================

-- ============================================================================
-- Performance Metrics Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS performance_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_type TEXT NOT NULL CHECK (metric_type IN ('page_load', 'api_call', 'database_query', 'render_time', 'memory_usage', 'custom')),
  metric_name TEXT NOT NULL,
  value NUMERIC NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('ms', 'mb', 'count', 'percentage')),
  metadata JSONB,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  session_id TEXT,
  url TEXT,
  user_agent TEXT,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance metrics
CREATE INDEX IF NOT EXISTS idx_performance_metrics_type ON performance_metrics(metric_type);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_timestamp ON performance_metrics(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_company ON performance_metrics(company_id);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_session ON performance_metrics(session_id);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_user ON performance_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_composite ON performance_metrics(metric_type, timestamp DESC);

-- Partition by month for better performance
-- Note: This is optional and can be enabled for high-volume systems
-- CREATE TABLE performance_metrics_y2024m01 PARTITION OF performance_metrics
--   FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');

COMMENT ON TABLE performance_metrics IS 'Stores performance metrics for monitoring application performance';
COMMENT ON COLUMN performance_metrics.metric_type IS 'Type of metric being recorded';
COMMENT ON COLUMN performance_metrics.metric_name IS 'Name or identifier of the specific metric';
COMMENT ON COLUMN performance_metrics.value IS 'Numeric value of the metric';
COMMENT ON COLUMN performance_metrics.unit IS 'Unit of measurement';
COMMENT ON COLUMN performance_metrics.metadata IS 'Additional context and metadata';

-- ============================================================================
-- Slow Query Logs Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS slow_query_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  query TEXT NOT NULL,
  duration_ms NUMERIC NOT NULL,
  table_name TEXT,
  operation_type TEXT CHECK (operation_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')),
  row_count INTEGER,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  stack_trace TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for slow query logs
CREATE INDEX IF NOT EXISTS idx_slow_query_logs_duration ON slow_query_logs(duration_ms DESC);
CREATE INDEX IF NOT EXISTS idx_slow_query_logs_timestamp ON slow_query_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_slow_query_logs_table ON slow_query_logs(table_name);
CREATE INDEX IF NOT EXISTS idx_slow_query_logs_operation ON slow_query_logs(operation_type);
CREATE INDEX IF NOT EXISTS idx_slow_query_logs_company ON slow_query_logs(company_id);

COMMENT ON TABLE slow_query_logs IS 'Logs slow database queries for performance analysis';
COMMENT ON COLUMN slow_query_logs.query IS 'The SQL query that was slow';
COMMENT ON COLUMN slow_query_logs.duration_ms IS 'Query execution time in milliseconds';
COMMENT ON COLUMN slow_query_logs.table_name IS 'Primary table involved in the query';
COMMENT ON COLUMN slow_query_logs.operation_type IS 'Type of database operation';

-- ============================================================================
-- Performance Alerts Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS performance_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  alert_type TEXT NOT NULL CHECK (alert_type IN ('slow_query', 'high_memory', 'slow_page_load', 'high_error_rate', 'api_degradation')),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  message TEXT NOT NULL,
  metric_value NUMERIC NOT NULL,
  threshold_value NUMERIC NOT NULL,
  metadata JSONB,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance alerts
CREATE INDEX IF NOT EXISTS idx_performance_alerts_type ON performance_alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_severity ON performance_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_resolved ON performance_alerts(resolved);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_timestamp ON performance_alerts(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_company ON performance_alerts(company_id);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_active ON performance_alerts(resolved, timestamp DESC) WHERE resolved = FALSE;

COMMENT ON TABLE performance_alerts IS 'Stores performance alerts when thresholds are exceeded';
COMMENT ON COLUMN performance_alerts.alert_type IS 'Type of performance issue detected';
COMMENT ON COLUMN performance_alerts.severity IS 'Severity level of the alert';
COMMENT ON COLUMN performance_alerts.metric_value IS 'The actual metric value that triggered the alert';
COMMENT ON COLUMN performance_alerts.threshold_value IS 'The threshold that was exceeded';

-- ============================================================================
-- Session Recordings Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS session_recordings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  duration_ms INTEGER,
  page_views INTEGER NOT NULL DEFAULT 0,
  interactions INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for session recordings
CREATE INDEX IF NOT EXISTS idx_session_recordings_session ON session_recordings(session_id);
CREATE INDEX IF NOT EXISTS idx_session_recordings_user ON session_recordings(user_id);
CREATE INDEX IF NOT EXISTS idx_session_recordings_company ON session_recordings(company_id);
CREATE INDEX IF NOT EXISTS idx_session_recordings_started ON session_recordings(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_session_recordings_duration ON session_recordings(duration_ms DESC);

COMMENT ON TABLE session_recordings IS 'Tracks user sessions for performance and behavior analysis';
COMMENT ON COLUMN session_recordings.session_id IS 'Unique identifier for the session';
COMMENT ON COLUMN session_recordings.page_views IS 'Number of pages viewed in the session';
COMMENT ON COLUMN session_recordings.interactions IS 'Number of user interactions in the session';
COMMENT ON COLUMN session_recordings.errors IS 'Number of errors encountered in the session';

-- ============================================================================
-- Performance Thresholds Configuration Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS performance_thresholds (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_type TEXT NOT NULL UNIQUE,
  warning_threshold NUMERIC NOT NULL,
  critical_threshold NUMERIC NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default thresholds
INSERT INTO performance_thresholds (metric_type, warning_threshold, critical_threshold, enabled)
VALUES
  ('page_load', 2000, 5000, TRUE),
  ('api_call', 1000, 3000, TRUE),
  ('database_query', 500, 2000, TRUE),
  ('memory_usage', 80, 95, TRUE),
  ('error_rate', 5, 10, TRUE)
ON CONFLICT (metric_type) DO NOTHING;

COMMENT ON TABLE performance_thresholds IS 'Configuration for performance alert thresholds';

-- ============================================================================
-- Functions for Performance Analysis
-- ============================================================================

-- Function to get performance summary
CREATE OR REPLACE FUNCTION get_performance_summary(
  p_start_date TIMESTAMPTZ,
  p_end_date TIMESTAMPTZ,
  p_company_id UUID DEFAULT NULL
)
RETURNS TABLE (
  metric_type TEXT,
  avg_value NUMERIC,
  min_value NUMERIC,
  max_value NUMERIC,
  p50_value NUMERIC,
  p95_value NUMERIC,
  p99_value NUMERIC,
  total_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    pm.metric_type,
    AVG(pm.value) as avg_value,
    MIN(pm.value) as min_value,
    MAX(pm.value) as max_value,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY pm.value) as p50_value,
    PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY pm.value) as p95_value,
    PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY pm.value) as p99_value,
    COUNT(*) as total_count
  FROM performance_metrics pm
  WHERE pm.timestamp >= p_start_date
    AND pm.timestamp <= p_end_date
    AND (p_company_id IS NULL OR pm.company_id = p_company_id)
  GROUP BY pm.metric_type
  ORDER BY pm.metric_type;
END;
$$ LANGUAGE plpgsql;

-- Function to get top slow queries
CREATE OR REPLACE FUNCTION get_top_slow_queries(
  p_start_date TIMESTAMPTZ,
  p_end_date TIMESTAMPTZ,
  p_limit INTEGER DEFAULT 10,
  p_company_id UUID DEFAULT NULL
)
RETURNS TABLE (
  query TEXT,
  avg_duration_ms NUMERIC,
  max_duration_ms NUMERIC,
  execution_count BIGINT,
  table_name TEXT,
  operation_type TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    sql.query,
    AVG(sql.duration_ms) as avg_duration_ms,
    MAX(sql.duration_ms) as max_duration_ms,
    COUNT(*) as execution_count,
    sql.table_name,
    sql.operation_type
  FROM slow_query_logs sql
  WHERE sql.timestamp >= p_start_date
    AND sql.timestamp <= p_end_date
    AND (p_company_id IS NULL OR sql.company_id = p_company_id)
  GROUP BY sql.query, sql.table_name, sql.operation_type
  ORDER BY avg_duration_ms DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to get performance trends
CREATE OR REPLACE FUNCTION get_performance_trends(
  p_metric_type TEXT,
  p_start_date TIMESTAMPTZ,
  p_end_date TIMESTAMPTZ,
  p_interval TEXT DEFAULT 'hour',
  p_company_id UUID DEFAULT NULL
)
RETURNS TABLE (
  time_bucket TIMESTAMPTZ,
  avg_value NUMERIC,
  min_value NUMERIC,
  max_value NUMERIC,
  sample_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  EXECUTE format('
    SELECT
      date_trunc(%L, pm.timestamp) as time_bucket,
      AVG(pm.value) as avg_value,
      MIN(pm.value) as min_value,
      MAX(pm.value) as max_value,
      COUNT(*) as sample_count
    FROM performance_metrics pm
    WHERE pm.metric_type = %L
      AND pm.timestamp >= %L
      AND pm.timestamp <= %L
      AND (%L IS NULL OR pm.company_id = %L)
    GROUP BY time_bucket
    ORDER BY time_bucket',
    p_interval,
    p_metric_type,
    p_start_date,
    p_end_date,
    p_company_id,
    p_company_id
  );
END;
$$ LANGUAGE plpgsql;

-- Function to clean up old performance data
CREATE OR REPLACE FUNCTION cleanup_old_performance_data(
  p_days_to_keep INTEGER DEFAULT 30
)
RETURNS TABLE (
  table_name TEXT,
  rows_deleted BIGINT
) AS $$
DECLARE
  v_cutoff_date TIMESTAMPTZ;
  v_deleted_metrics BIGINT;
  v_deleted_queries BIGINT;
  v_deleted_sessions BIGINT;
BEGIN
  v_cutoff_date := NOW() - (p_days_to_keep || ' days')::INTERVAL;
  
  -- Delete old performance metrics
  DELETE FROM performance_metrics
  WHERE timestamp < v_cutoff_date;
  GET DIAGNOSTICS v_deleted_metrics = ROW_COUNT;
  
  -- Delete old slow query logs
  DELETE FROM slow_query_logs
  WHERE timestamp < v_cutoff_date;
  GET DIAGNOSTICS v_deleted_queries = ROW_COUNT;
  
  -- Delete old session recordings
  DELETE FROM session_recordings
  WHERE started_at < v_cutoff_date;
  GET DIAGNOSTICS v_deleted_sessions = ROW_COUNT;
  
  RETURN QUERY
  SELECT 'performance_metrics'::TEXT, v_deleted_metrics
  UNION ALL
  SELECT 'slow_query_logs'::TEXT, v_deleted_queries
  UNION ALL
  SELECT 'session_recordings'::TEXT, v_deleted_sessions;
END;
$$ LANGUAGE plpgsql;

-- Function to get alert statistics
CREATE OR REPLACE FUNCTION get_alert_statistics(
  p_start_date TIMESTAMPTZ,
  p_end_date TIMESTAMPTZ,
  p_company_id UUID DEFAULT NULL
)
RETURNS TABLE (
  alert_type TEXT,
  severity TEXT,
  total_count BIGINT,
  resolved_count BIGINT,
  avg_resolution_time_hours NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    pa.alert_type,
    pa.severity,
    COUNT(*) as total_count,
    COUNT(*) FILTER (WHERE pa.resolved = TRUE) as resolved_count,
    AVG(EXTRACT(EPOCH FROM (pa.resolved_at - pa.timestamp)) / 3600) FILTER (WHERE pa.resolved = TRUE) as avg_resolution_time_hours
  FROM performance_alerts pa
  WHERE pa.timestamp >= p_start_date
    AND pa.timestamp <= p_end_date
    AND (p_company_id IS NULL OR pa.company_id = p_company_id)
  GROUP BY pa.alert_type, pa.severity
  ORDER BY pa.alert_type, pa.severity;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Materialized View for Performance Dashboard
-- ============================================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_performance_dashboard AS
SELECT
  DATE_TRUNC('hour', pm.timestamp) as hour,
  pm.metric_type,
  pm.company_id,
  AVG(pm.value) as avg_value,
  MIN(pm.value) as min_value,
  MAX(pm.value) as max_value,
  PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY pm.value) as p95_value,
  COUNT(*) as sample_count
FROM performance_metrics pm
WHERE pm.timestamp >= NOW() - INTERVAL '7 days'
GROUP BY DATE_TRUNC('hour', pm.timestamp), pm.metric_type, pm.company_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_performance_dashboard_unique 
  ON mv_performance_dashboard(hour, metric_type, COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::UUID));

CREATE INDEX IF NOT EXISTS idx_mv_performance_dashboard_hour ON mv_performance_dashboard(hour DESC);
CREATE INDEX IF NOT EXISTS idx_mv_performance_dashboard_type ON mv_performance_dashboard(metric_type);
CREATE INDEX IF NOT EXISTS idx_mv_performance_dashboard_company ON mv_performance_dashboard(company_id);

COMMENT ON MATERIALIZED VIEW mv_performance_dashboard IS 'Aggregated performance metrics for dashboard display';

-- Function to refresh performance dashboard
CREATE OR REPLACE FUNCTION refresh_performance_dashboard()
RETURNS TEXT AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_performance_dashboard;
  RETURN 'Performance dashboard refreshed at ' || NOW()::TEXT;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE performance_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE slow_query_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_thresholds ENABLE ROW LEVEL SECURITY;

-- Performance Metrics Policies
CREATE POLICY "Users can insert their own performance metrics"
  ON performance_metrics FOR INSERT
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "Users can view performance metrics for their company"
  ON performance_metrics FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    OR company_id IS NULL
  );

-- Slow Query Logs Policies
CREATE POLICY "System can insert slow query logs"
  ON slow_query_logs FOR INSERT
  WITH CHECK (TRUE);

CREATE POLICY "Users can view slow query logs for their company"
  ON slow_query_logs FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    OR company_id IS NULL
  );

-- Performance Alerts Policies
CREATE POLICY "System can insert performance alerts"
  ON performance_alerts FOR INSERT
  WITH CHECK (TRUE);

CREATE POLICY "Users can view alerts for their company"
  ON performance_alerts FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    OR company_id IS NULL
  );

CREATE POLICY "Users can resolve alerts for their company"
  ON performance_alerts FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Session Recordings Policies
CREATE POLICY "Users can insert their own session recordings"
  ON session_recordings FOR INSERT
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "Users can view session recordings for their company"
  ON session_recordings FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    OR user_id = auth.uid()
    OR company_id IS NULL
  );

CREATE POLICY "Users can update their own session recordings"
  ON session_recordings FOR UPDATE
  USING (auth.uid() = user_id OR user_id IS NULL);

-- Performance Thresholds Policies
CREATE POLICY "Users can view performance thresholds"
  ON performance_thresholds FOR SELECT
  USING (TRUE);

CREATE POLICY "Admins can manage performance thresholds"
  ON performance_thresholds FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid()
      AND (
        role = 'admin'
        OR role = 'system_admin'
      )
    )
  );

-- ============================================================================
-- Triggers
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_performance_thresholds_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_performance_thresholds_updated_at
  BEFORE UPDATE ON performance_thresholds
  FOR EACH ROW
  EXECUTE FUNCTION update_performance_thresholds_updated_at();

-- ============================================================================
-- Grants
-- ============================================================================

-- Grant access to authenticated users
GRANT SELECT, INSERT ON performance_metrics TO authenticated;
GRANT SELECT, INSERT ON slow_query_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON performance_alerts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON session_recordings TO authenticated;
GRANT SELECT ON performance_thresholds TO authenticated;
GRANT SELECT ON mv_performance_dashboard TO authenticated;

-- Grant execute on functions
GRANT EXECUTE ON FUNCTION get_performance_summary TO authenticated;
GRANT EXECUTE ON FUNCTION get_top_slow_queries TO authenticated;
GRANT EXECUTE ON FUNCTION get_performance_trends TO authenticated;
GRANT EXECUTE ON FUNCTION get_alert_statistics TO authenticated;
GRANT EXECUTE ON FUNCTION refresh_performance_dashboard TO authenticated;

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON FUNCTION get_performance_summary IS 'Get aggregated performance metrics summary';
COMMENT ON FUNCTION get_top_slow_queries IS 'Get the slowest queries within a time range';
COMMENT ON FUNCTION get_performance_trends IS 'Get performance trends over time';
COMMENT ON FUNCTION cleanup_old_performance_data IS 'Clean up old performance data to save space';
COMMENT ON FUNCTION get_alert_statistics IS 'Get statistics about performance alerts';
COMMENT ON FUNCTION refresh_performance_dashboard IS 'Refresh the performance dashboard materialized view';

-- ============================================================================
-- Migration Complete
-- ============================================================================

-- Log migration
DO $$
BEGIN
  RAISE NOTICE 'Performance Monitoring Migration completed successfully';
  RAISE NOTICE 'Created tables: performance_metrics, slow_query_logs, performance_alerts, session_recordings, performance_thresholds';
  RAISE NOTICE 'Created materialized view: mv_performance_dashboard';
  RAISE NOTICE 'Created functions: get_performance_summary, get_top_slow_queries, get_performance_trends, cleanup_old_performance_data, get_alert_statistics, refresh_performance_dashboard';
END $$;
