-- API Authentication & Security Migration
-- This migration adds tables and functions for API key management, rate limiting, and request logging

-- =====================================================
-- API Keys Table
-- =====================================================

CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  key_prefix VARCHAR(20) NOT NULL,
  key_hash VARCHAR(64) NOT NULL,
  permissions TEXT[] NOT NULL DEFAULT '{}',
  rate_limit INTEGER NOT NULL DEFAULT 1000,
  ip_whitelist TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for API keys
CREATE INDEX IF NOT EXISTS idx_api_keys_company ON api_keys(company_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_prefix_hash ON api_keys(key_prefix, key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_active ON api_keys(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_api_keys_expires ON api_keys(expires_at) WHERE expires_at IS NOT NULL;

-- =====================================================
-- API Request Logs Table
-- =====================================================

CREATE TABLE IF NOT EXISTS api_request_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  identifier VARCHAR(255) NOT NULL, -- API key ID or user ID
  endpoint VARCHAR(500) NOT NULL,
  method VARCHAR(10) NOT NULL,
  status_code INTEGER NOT NULL,
  response_time_ms INTEGER NOT NULL,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for request logs
CREATE INDEX IF NOT EXISTS idx_api_request_logs_identifier ON api_request_logs(identifier);
CREATE INDEX IF NOT EXISTS idx_api_request_logs_created_at ON api_request_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_request_logs_identifier_created ON api_request_logs(identifier, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_request_logs_endpoint ON api_request_logs(endpoint);

-- Partition by month for better performance (optional, for high-volume systems)
-- CREATE TABLE api_request_logs_y2024m01 PARTITION OF api_request_logs
--   FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');

-- =====================================================
-- IP Whitelist Table
-- =====================================================

CREATE TABLE IF NOT EXISTS ip_whitelist (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  ip_address VARCHAR(45) NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(company_id, ip_address)
);

-- Indexes for IP whitelist
CREATE INDEX IF NOT EXISTS idx_ip_whitelist_company ON ip_whitelist(company_id);
CREATE INDEX IF NOT EXISTS idx_ip_whitelist_active ON ip_whitelist(is_active) WHERE is_active = true;

-- =====================================================
-- Functions
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_api_keys_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for api_keys
DROP TRIGGER IF EXISTS trigger_api_keys_updated_at ON api_keys;
CREATE TRIGGER trigger_api_keys_updated_at
  BEFORE UPDATE ON api_keys
  FOR EACH ROW
  EXECUTE FUNCTION update_api_keys_updated_at();

-- Function to clean up old request logs (run periodically)
CREATE OR REPLACE FUNCTION cleanup_old_api_request_logs(days_to_keep INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM api_request_logs
  WHERE created_at < NOW() - (days_to_keep || ' days')::INTERVAL;
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Function to get rate limit statistics
CREATE OR REPLACE FUNCTION get_rate_limit_stats(
  p_identifier VARCHAR,
  p_window_minutes INTEGER DEFAULT 60
)
RETURNS TABLE (
  total_requests BIGINT,
  avg_response_time NUMERIC,
  error_rate NUMERIC,
  requests_per_minute NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total_requests,
    ROUND(AVG(response_time_ms)::NUMERIC, 2) as avg_response_time,
    ROUND((COUNT(*) FILTER (WHERE status_code >= 400)::NUMERIC / NULLIF(COUNT(*), 0) * 100), 2) as error_rate,
    ROUND((COUNT(*)::NUMERIC / p_window_minutes), 2) as requests_per_minute
  FROM api_request_logs
  WHERE identifier = p_identifier
    AND created_at >= NOW() - (p_window_minutes || ' minutes')::INTERVAL;
END;
$$ LANGUAGE plpgsql;

-- Function to check if API key is valid
CREATE OR REPLACE FUNCTION is_api_key_valid(
  p_key_prefix VARCHAR,
  p_key_hash VARCHAR
)
RETURNS BOOLEAN AS $$
DECLARE
  v_is_valid BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM api_keys
    WHERE key_prefix = p_key_prefix
      AND key_hash = p_key_hash
      AND is_active = true
      AND (expires_at IS NULL OR expires_at > NOW())
  ) INTO v_is_valid;
  
  RETURN v_is_valid;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================

-- Enable RLS
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_request_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ip_whitelist ENABLE ROW LEVEL SECURITY;

-- API Keys policies
CREATE POLICY api_keys_select_policy ON api_keys
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY api_keys_insert_policy ON api_keys
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND created_by = auth.uid()
  );

CREATE POLICY api_keys_update_policy ON api_keys
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY api_keys_delete_policy ON api_keys
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- API Request Logs policies (read-only for users)
CREATE POLICY api_request_logs_select_policy ON api_request_logs
  FOR SELECT
  USING (
    identifier IN (
      SELECT id::TEXT FROM api_keys
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
    OR identifier = auth.uid()::TEXT
  );

-- Service role can insert logs
CREATE POLICY api_request_logs_insert_policy ON api_request_logs
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- IP Whitelist policies
CREATE POLICY ip_whitelist_select_policy ON ip_whitelist
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY ip_whitelist_insert_policy ON ip_whitelist
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND created_by = auth.uid()
  );

CREATE POLICY ip_whitelist_update_policy ON ip_whitelist
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY ip_whitelist_delete_policy ON ip_whitelist
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- =====================================================
-- Comments
-- =====================================================

COMMENT ON TABLE api_keys IS 'Stores API keys for external integrations';
COMMENT ON TABLE api_request_logs IS 'Logs all API requests for rate limiting and analytics';
COMMENT ON TABLE ip_whitelist IS 'IP addresses allowed to access the API';

COMMENT ON COLUMN api_keys.key_prefix IS 'First 8 characters of the API key for identification';
COMMENT ON COLUMN api_keys.key_hash IS 'SHA-256 hash of the full API key';
COMMENT ON COLUMN api_keys.permissions IS 'Array of permission strings (e.g., products:read, orders:write)';
COMMENT ON COLUMN api_keys.rate_limit IS 'Maximum requests per hour';
COMMENT ON COLUMN api_keys.ip_whitelist IS 'Array of allowed IP addresses (optional)';

COMMENT ON COLUMN api_request_logs.identifier IS 'API key ID or user ID making the request';
COMMENT ON COLUMN api_request_logs.response_time_ms IS 'Response time in milliseconds';

-- =====================================================
-- Sample Data (for development/testing)
-- =====================================================

-- Note: In production, API keys should be generated through the application
-- This is just for reference

-- Example: Create a test API key (DO NOT USE IN PRODUCTION)
-- INSERT INTO api_keys (
--   company_id,
--   name,
--   key_prefix,
--   key_hash,
--   permissions,
--   rate_limit,
--   created_by
-- ) VALUES (
--   'your-company-id',
--   'Test API Key',
--   'sk_test_',
--   'hash-of-your-key',
--   ARRAY['products:read', 'orders:read'],
--   1000,
--   'your-user-id'
-- );

-- =====================================================
-- Maintenance
-- =====================================================

-- Schedule cleanup of old logs (run daily via cron or pg_cron)
-- SELECT cron.schedule('cleanup-api-logs', '0 2 * * *', 'SELECT cleanup_old_api_request_logs(90)');

-- =====================================================
-- Grants
-- =====================================================

-- Grant necessary permissions to authenticated users
GRANT SELECT, INSERT, UPDATE, DELETE ON api_keys TO authenticated;
GRANT SELECT ON api_request_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ip_whitelist TO authenticated;

-- Grant service role full access
GRANT ALL ON api_keys TO service_role;
GRANT ALL ON api_request_logs TO service_role;
GRANT ALL ON ip_whitelist TO service_role;
