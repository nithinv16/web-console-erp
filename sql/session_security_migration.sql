-- Session Security Migration
-- Implements secure session management with device tracking and hijacking prevention

-- Create session_devices table for tracking user sessions
CREATE TABLE IF NOT EXISTS session_devices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('desktop', 'mobile', 'tablet')),
  browser TEXT NOT NULL,
  os TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  last_activity TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  terminated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_session_devices_user_id ON session_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_session_devices_session_id ON session_devices(session_id);
CREATE INDEX IF NOT EXISTS idx_session_devices_is_active ON session_devices(is_active);
CREATE INDEX IF NOT EXISTS idx_session_devices_last_activity ON session_devices(last_activity);
CREATE INDEX IF NOT EXISTS idx_session_devices_device_fingerprint ON session_devices(device_fingerprint);

-- Create composite index for common queries
CREATE INDEX IF NOT EXISTS idx_session_devices_user_active 
  ON session_devices(user_id, is_active, last_activity DESC);

-- Add session security configuration to system settings
-- This will be stored in erp_system_settings table with key 'session_security_config'

-- Create function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_session_devices_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
DROP TRIGGER IF EXISTS trigger_update_session_devices_updated_at ON session_devices;
CREATE TRIGGER trigger_update_session_devices_updated_at
  BEFORE UPDATE ON session_devices
  FOR EACH ROW
  EXECUTE FUNCTION update_session_devices_updated_at();

-- Create function to clean up expired sessions
CREATE OR REPLACE FUNCTION cleanup_expired_sessions(timeout_minutes INTEGER DEFAULT 30)
RETURNS INTEGER AS $$
DECLARE
  expired_count INTEGER;
BEGIN
  WITH updated AS (
    UPDATE session_devices
    SET 
      is_active = FALSE,
      terminated_at = NOW()
    WHERE 
      is_active = TRUE
      AND last_activity < NOW() - (timeout_minutes || ' minutes')::INTERVAL
    RETURNING id
  )
  SELECT COUNT(*) INTO expired_count FROM updated;
  
  RETURN expired_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to enforce concurrent session limits
CREATE OR REPLACE FUNCTION enforce_session_limit(
  p_user_id UUID,
  p_max_sessions INTEGER DEFAULT 3
)
RETURNS INTEGER AS $$
DECLARE
  terminated_count INTEGER;
BEGIN
  WITH ranked_sessions AS (
    SELECT 
      id,
      ROW_NUMBER() OVER (ORDER BY last_activity DESC) as rn
    FROM session_devices
    WHERE user_id = p_user_id AND is_active = TRUE
  ),
  sessions_to_terminate AS (
    SELECT id
    FROM ranked_sessions
    WHERE rn > p_max_sessions
  ),
  updated AS (
    UPDATE session_devices
    SET 
      is_active = FALSE,
      terminated_at = NOW()
    WHERE id IN (SELECT id FROM sessions_to_terminate)
    RETURNING id
  )
  SELECT COUNT(*) INTO terminated_count FROM updated;
  
  RETURN terminated_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to get active session count for a user
CREATE OR REPLACE FUNCTION get_active_session_count(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  session_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO session_count
  FROM session_devices
  WHERE user_id = p_user_id AND is_active = TRUE;
  
  RETURN session_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to detect suspicious session activity
CREATE OR REPLACE FUNCTION detect_suspicious_session(
  p_session_id TEXT,
  p_current_ip TEXT,
  p_current_fingerprint TEXT
)
RETURNS TABLE (
  is_suspicious BOOLEAN,
  reason TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    CASE
      WHEN sd.ip_address != p_current_ip THEN TRUE
      WHEN sd.device_fingerprint != p_current_fingerprint THEN TRUE
      ELSE FALSE
    END as is_suspicious,
    CASE
      WHEN sd.ip_address != p_current_ip THEN 'IP address mismatch'
      WHEN sd.device_fingerprint != p_current_fingerprint THEN 'Device fingerprint mismatch'
      ELSE 'No suspicious activity'
    END as reason
  FROM session_devices sd
  WHERE sd.session_id = p_session_id AND sd.is_active = TRUE
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Create view for session statistics
CREATE OR REPLACE VIEW session_statistics AS
SELECT 
  user_id,
  COUNT(*) as total_sessions,
  COUNT(*) FILTER (WHERE is_active = TRUE) as active_sessions,
  COUNT(*) FILTER (WHERE device_type = 'desktop') as desktop_sessions,
  COUNT(*) FILTER (WHERE device_type = 'mobile') as mobile_sessions,
  COUNT(*) FILTER (WHERE device_type = 'tablet') as tablet_sessions,
  MAX(last_activity) as last_activity,
  MIN(created_at) as first_session_at
FROM session_devices
GROUP BY user_id;

-- Enable Row Level Security
ALTER TABLE session_devices ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
-- Users can only view their own sessions
CREATE POLICY session_devices_select_own
  ON session_devices
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own sessions
CREATE POLICY session_devices_insert_own
  ON session_devices
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own sessions
CREATE POLICY session_devices_update_own
  ON session_devices
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can delete their own sessions
CREATE POLICY session_devices_delete_own
  ON session_devices
  FOR DELETE
  USING (auth.uid() = user_id);

-- Admins can view all sessions
CREATE POLICY session_devices_admin_all
  ON session_devices
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'super_admin')
    )
  );

-- Create scheduled job to clean up expired sessions (if pg_cron is available)
-- This is optional and depends on your PostgreSQL setup
-- SELECT cron.schedule(
--   'cleanup-expired-sessions',
--   '*/15 * * * *', -- Run every 15 minutes
--   $$SELECT cleanup_expired_sessions(30)$$
-- );

-- Add comments for documentation
COMMENT ON TABLE session_devices IS 'Tracks user sessions for security monitoring and concurrent session management';
COMMENT ON COLUMN session_devices.device_fingerprint IS 'SHA-256 hash of user agent and IP address for device identification';
COMMENT ON COLUMN session_devices.last_activity IS 'Timestamp of last session activity for timeout detection';
COMMENT ON FUNCTION cleanup_expired_sessions IS 'Terminates sessions that have been inactive for specified minutes';
COMMENT ON FUNCTION enforce_session_limit IS 'Terminates oldest sessions when user exceeds maximum concurrent sessions';
COMMENT ON FUNCTION detect_suspicious_session IS 'Detects potential session hijacking by comparing IP and device fingerprint';

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON session_devices TO authenticated;
GRANT EXECUTE ON FUNCTION cleanup_expired_sessions TO authenticated;
GRANT EXECUTE ON FUNCTION enforce_session_limit TO authenticated;
GRANT EXECUTE ON FUNCTION get_active_session_count TO authenticated;
GRANT EXECUTE ON FUNCTION detect_suspicious_session TO authenticated;
GRANT SELECT ON session_statistics TO authenticated;
