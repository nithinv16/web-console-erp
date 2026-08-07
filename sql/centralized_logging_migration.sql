-- Centralized Logging System Migration
-- Requirements: 12.1, 12.2, 12.5
-- Creates tables for system logs, error groups, and health checks

-- System Logs Table
CREATE TABLE IF NOT EXISTS system_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  level TEXT NOT NULL CHECK (level IN ('ERROR', 'WARN', 'INFO', 'DEBUG')),
  severity TEXT CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  message TEXT NOT NULL,
  error_message TEXT,
  stack_trace TEXT,
  user_id UUID REFERENCES auth.users(id),
  page_url TEXT,
  user_agent TEXT,
  ip_address TEXT,
  request_id TEXT,
  context JSONB,
  error_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Error Groups Table (for grouping similar errors)
CREATE TABLE IF NOT EXISTS error_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_hash TEXT UNIQUE NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  occurrence_count INTEGER DEFAULT 1,
  first_occurred TIMESTAMPTZ NOT NULL,
  last_occurred TIMESTAMPTZ NOT NULL,
  affected_users TEXT[] DEFAULT '{}',
  resolution_status TEXT DEFAULT 'OPEN' CHECK (resolution_status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'IGNORED')),
  resolved_by UUID REFERENCES auth.users(id),
  resolved_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- API Call Logs Table (for API monitoring)
CREATE TABLE IF NOT EXISTS api_call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  method TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  status_code INTEGER,
  response_time_ms INTEGER,
  request_payload JSONB,
  response_payload JSONB,
  user_id UUID REFERENCES auth.users(id),
  ip_address TEXT,
  user_agent TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Health Check Logs Table
CREATE TABLE IF NOT EXISTS health_check_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_type TEXT NOT NULL CHECK (check_type IN ('DATABASE', 'API', 'DISK_SPACE', 'MEMORY', 'EXTERNAL_SERVICE')),
  status TEXT NOT NULL CHECK (status IN ('HEALTHY', 'DEGRADED', 'UNHEALTHY')),
  response_time_ms INTEGER,
  details JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Error Alerts Table (for tracking sent alerts)
CREATE TABLE IF NOT EXISTS error_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  error_hash TEXT NOT NULL,
  severity TEXT NOT NULL,
  alert_type TEXT NOT NULL CHECK (alert_type IN ('EMAIL', 'SMS', 'SLACK', 'WEBHOOK')),
  recipient TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT DEFAULT 'SENT' CHECK (status IN ('SENT', 'FAILED', 'PENDING')),
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Weekly Error Reports Table
CREATE TABLE IF NOT EXISTS weekly_error_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  total_errors INTEGER DEFAULT 0,
  critical_errors INTEGER DEFAULT 0,
  high_errors INTEGER DEFAULT 0,
  medium_errors INTEGER DEFAULT 0,
  low_errors INTEGER DEFAULT 0,
  top_errors JSONB,
  error_trends JSONB,
  resolution_metrics JSONB,
  generated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_system_logs_timestamp ON system_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_level ON system_logs(level);
CREATE INDEX IF NOT EXISTS idx_system_logs_severity ON system_logs(severity);
CREATE INDEX IF NOT EXISTS idx_system_logs_user_id ON system_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_error_hash ON system_logs(error_hash);
CREATE INDEX IF NOT EXISTS idx_system_logs_created_at ON system_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_error_groups_error_hash ON error_groups(error_hash);
CREATE INDEX IF NOT EXISTS idx_error_groups_severity ON error_groups(severity);
CREATE INDEX IF NOT EXISTS idx_error_groups_status ON error_groups(resolution_status);
CREATE INDEX IF NOT EXISTS idx_error_groups_last_occurred ON error_groups(last_occurred DESC);

CREATE INDEX IF NOT EXISTS idx_api_call_logs_timestamp ON api_call_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_api_call_logs_endpoint ON api_call_logs(endpoint);
CREATE INDEX IF NOT EXISTS idx_api_call_logs_status_code ON api_call_logs(status_code);
CREATE INDEX IF NOT EXISTS idx_api_call_logs_user_id ON api_call_logs(user_id);

CREATE INDEX IF NOT EXISTS idx_health_check_logs_timestamp ON health_check_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_health_check_logs_check_type ON health_check_logs(check_type);
CREATE INDEX IF NOT EXISTS idx_health_check_logs_status ON health_check_logs(status);

-- Function to update error groups
CREATE OR REPLACE FUNCTION update_error_groups()
RETURNS TRIGGER AS $$
BEGIN
  -- Only process ERROR level logs with error_hash
  IF NEW.level = 'ERROR' AND NEW.error_hash IS NOT NULL THEN
    INSERT INTO error_groups (
      error_hash,
      message,
      severity,
      occurrence_count,
      first_occurred,
      last_occurred,
      affected_users
    )
    VALUES (
      NEW.error_hash,
      NEW.message,
      NEW.severity,
      1,
      NEW.timestamp,
      NEW.timestamp,
      CASE WHEN NEW.user_id IS NOT NULL THEN ARRAY[NEW.user_id::TEXT] ELSE '{}' END
    )
    ON CONFLICT (error_hash) DO UPDATE SET
      occurrence_count = error_groups.occurrence_count + 1,
      last_occurred = NEW.timestamp,
      affected_users = CASE 
        WHEN NEW.user_id IS NOT NULL AND NOT (NEW.user_id::TEXT = ANY(error_groups.affected_users))
        THEN array_append(error_groups.affected_users, NEW.user_id::TEXT)
        ELSE error_groups.affected_users
      END,
      updated_at = NOW();
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update error groups
DROP TRIGGER IF EXISTS trigger_update_error_groups ON system_logs;
CREATE TRIGGER trigger_update_error_groups
  AFTER INSERT ON system_logs
  FOR EACH ROW
  EXECUTE FUNCTION update_error_groups();

-- Function to clean old logs (keep last 90 days)
CREATE OR REPLACE FUNCTION clean_old_logs()
RETURNS void AS $$
BEGIN
  -- Delete logs older than 90 days (except CRITICAL errors)
  DELETE FROM system_logs
  WHERE created_at < NOW() - INTERVAL '90 days'
    AND severity != 'CRITICAL';
  
  -- Delete API logs older than 30 days
  DELETE FROM api_call_logs
  WHERE created_at < NOW() - INTERVAL '30 days';
  
  -- Delete health check logs older than 7 days
  DELETE FROM health_check_logs
  WHERE created_at < NOW() - INTERVAL '7 days';
END;
$$ LANGUAGE plpgsql;

-- Function to generate weekly error report
CREATE OR REPLACE FUNCTION generate_weekly_error_report(
  p_week_start DATE,
  p_week_end DATE
)
RETURNS UUID AS $$
DECLARE
  v_report_id UUID;
  v_total_errors INTEGER;
  v_critical_errors INTEGER;
  v_high_errors INTEGER;
  v_medium_errors INTEGER;
  v_low_errors INTEGER;
  v_top_errors JSONB;
  v_error_trends JSONB;
  v_resolution_metrics JSONB;
BEGIN
  -- Count errors by severity
  SELECT 
    COUNT(*),
    COUNT(*) FILTER (WHERE severity = 'CRITICAL'),
    COUNT(*) FILTER (WHERE severity = 'HIGH'),
    COUNT(*) FILTER (WHERE severity = 'MEDIUM'),
    COUNT(*) FILTER (WHERE severity = 'LOW')
  INTO 
    v_total_errors,
    v_critical_errors,
    v_high_errors,
    v_medium_errors,
    v_low_errors
  FROM system_logs
  WHERE level = 'ERROR'
    AND timestamp >= p_week_start
    AND timestamp < p_week_end + INTERVAL '1 day';
  
  -- Get top errors
  SELECT jsonb_agg(row_to_json(t))
  INTO v_top_errors
  FROM (
    SELECT 
      error_hash,
      message,
      severity,
      COUNT(*) as count
    FROM system_logs
    WHERE level = 'ERROR'
      AND timestamp >= p_week_start
      AND timestamp < p_week_end + INTERVAL '1 day'
      AND error_hash IS NOT NULL
    GROUP BY error_hash, message, severity
    ORDER BY count DESC
    LIMIT 10
  ) t;
  
  -- Get error trends (daily counts)
  SELECT jsonb_agg(row_to_json(t))
  INTO v_error_trends
  FROM (
    SELECT 
      DATE(timestamp) as date,
      COUNT(*) as count,
      COUNT(*) FILTER (WHERE severity = 'CRITICAL') as critical_count
    FROM system_logs
    WHERE level = 'ERROR'
      AND timestamp >= p_week_start
      AND timestamp < p_week_end + INTERVAL '1 day'
    GROUP BY DATE(timestamp)
    ORDER BY date
  ) t;
  
  -- Get resolution metrics
  SELECT jsonb_build_object(
    'total_groups', COUNT(*),
    'resolved', COUNT(*) FILTER (WHERE resolution_status = 'RESOLVED'),
    'in_progress', COUNT(*) FILTER (WHERE resolution_status = 'IN_PROGRESS'),
    'open', COUNT(*) FILTER (WHERE resolution_status = 'OPEN'),
    'ignored', COUNT(*) FILTER (WHERE resolution_status = 'IGNORED')
  )
  INTO v_resolution_metrics
  FROM error_groups
  WHERE last_occurred >= p_week_start
    AND last_occurred < p_week_end + INTERVAL '1 day';
  
  -- Insert report
  INSERT INTO weekly_error_reports (
    week_start,
    week_end,
    total_errors,
    critical_errors,
    high_errors,
    medium_errors,
    low_errors,
    top_errors,
    error_trends,
    resolution_metrics
  )
  VALUES (
    p_week_start,
    p_week_end,
    v_total_errors,
    v_critical_errors,
    v_high_errors,
    v_medium_errors,
    v_low_errors,
    v_top_errors,
    v_error_trends,
    v_resolution_metrics
  )
  RETURNING id INTO v_report_id;
  
  RETURN v_report_id;
END;
$$ LANGUAGE plpgsql;

-- RLS Policies
ALTER TABLE system_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE error_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE health_check_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE error_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_error_reports ENABLE ROW LEVEL SECURITY;

-- Admin users can view all logs
CREATE POLICY "Admins can view all logs" ON system_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Users can view their own logs
CREATE POLICY "Users can view own logs" ON system_logs
  FOR SELECT
  USING (user_id = auth.uid());

-- Admin users can view all error groups
CREATE POLICY "Admins can view all error groups" ON error_groups
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Admin users can update error groups
CREATE POLICY "Admins can update error groups" ON error_groups
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Admin users can view API logs
CREATE POLICY "Admins can view API logs" ON api_call_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Admin users can view health check logs
CREATE POLICY "Admins can view health check logs" ON health_check_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Admin users can view error alerts
CREATE POLICY "Admins can view error alerts" ON error_alerts
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Admin users can view weekly reports
CREATE POLICY "Admins can view weekly reports" ON weekly_error_reports
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- User Issues Table (for user-reported issues)
CREATE TABLE IF NOT EXISTS user_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  error_context JSONB,
  screenshot_url TEXT,
  attachment_urls TEXT[] DEFAULT '{}',
  status TEXT DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
  priority TEXT DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  assigned_to UUID REFERENCES auth.users(id),
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for user issues
CREATE INDEX IF NOT EXISTS idx_user_issues_user_id ON user_issues(user_id);
CREATE INDEX IF NOT EXISTS idx_user_issues_status ON user_issues(status);
CREATE INDEX IF NOT EXISTS idx_user_issues_priority ON user_issues(priority);
CREATE INDEX IF NOT EXISTS idx_user_issues_created_at ON user_issues(created_at DESC);

-- RLS for user issues
ALTER TABLE user_issues ENABLE ROW LEVEL SECURITY;

-- Users can view their own issues
CREATE POLICY "Users can view own issues" ON user_issues
  FOR SELECT
  USING (user_id = auth.uid());

-- Users can create issues
CREATE POLICY "Users can create issues" ON user_issues
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Admins can view all issues
CREATE POLICY "Admins can view all issues" ON user_issues
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Admins can update issues
CREATE POLICY "Admins can update issues" ON user_issues
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role IN ('ADMIN', 'SUPER_ADMIN')
    )
  );

-- Comments
COMMENT ON TABLE system_logs IS 'Centralized system logs with error tracking';
COMMENT ON TABLE error_groups IS 'Grouped errors for dashboard and analysis';
COMMENT ON TABLE api_call_logs IS 'API call logs for monitoring and debugging';
COMMENT ON TABLE health_check_logs IS 'System health check results';
COMMENT ON TABLE error_alerts IS 'Tracking of sent error alerts';
COMMENT ON TABLE weekly_error_reports IS 'Weekly error summary reports';
COMMENT ON TABLE user_issues IS 'User-reported issues with attachments';
