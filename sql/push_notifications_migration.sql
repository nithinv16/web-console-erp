-- Push Notifications Migration
-- Adds support for Web Push Notifications
-- Requirements: 13.7

-- Create push_subscriptions table
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  keys JSONB NOT NULL, -- Contains p256dh and auth keys
  user_agent TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, company_id, endpoint)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_company 
  ON push_subscriptions(user_id, company_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active 
  ON push_subscriptions(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_endpoint 
  ON push_subscriptions(endpoint);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_push_subscriptions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER push_subscriptions_updated_at
  BEFORE UPDATE ON push_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_push_subscriptions_updated_at();

-- Enable Row Level Security
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for push_subscriptions
-- Users can view their own subscriptions
CREATE POLICY push_subscriptions_select_own
  ON push_subscriptions
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own subscriptions
CREATE POLICY push_subscriptions_insert_own
  ON push_subscriptions
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own subscriptions
CREATE POLICY push_subscriptions_update_own
  ON push_subscriptions
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can delete their own subscriptions
CREATE POLICY push_subscriptions_delete_own
  ON push_subscriptions
  FOR DELETE
  USING (auth.uid() = user_id);

-- Admins can view all subscriptions in their company
CREATE POLICY push_subscriptions_select_company_admin
  ON push_subscriptions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.company_id = push_subscriptions.company_id
      AND profiles.role IN ('admin', 'super_admin')
    )
  );

-- Function to cleanup old inactive subscriptions
CREATE OR REPLACE FUNCTION cleanup_inactive_push_subscriptions(days_old INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM push_subscriptions
  WHERE is_active = false
  AND updated_at < CURRENT_TIMESTAMP - (days_old || ' days')::INTERVAL;
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get active subscription count for a user
CREATE OR REPLACE FUNCTION get_user_push_subscription_count(
  p_user_id UUID,
  p_company_id UUID
)
RETURNS INTEGER AS $$
DECLARE
  subscription_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO subscription_count
  FROM push_subscriptions
  WHERE user_id = p_user_id
  AND company_id = p_company_id
  AND is_active = true;
  
  RETURN subscription_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to deactivate subscription by endpoint
CREATE OR REPLACE FUNCTION deactivate_push_subscription(
  p_user_id UUID,
  p_company_id UUID,
  p_endpoint TEXT
)
RETURNS BOOLEAN AS $$
BEGIN
  UPDATE push_subscriptions
  SET is_active = false,
      updated_at = CURRENT_TIMESTAMP
  WHERE user_id = p_user_id
  AND company_id = p_company_id
  AND endpoint = p_endpoint;
  
  RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add push notification statistics view
CREATE OR REPLACE VIEW push_subscription_stats AS
SELECT
  company_id,
  COUNT(*) as total_subscriptions,
  COUNT(*) FILTER (WHERE is_active = true) as active_subscriptions,
  COUNT(*) FILTER (WHERE is_active = false) as inactive_subscriptions,
  COUNT(DISTINCT user_id) as unique_users,
  MAX(created_at) as last_subscription_date
FROM push_subscriptions
GROUP BY company_id;

-- Grant permissions
GRANT SELECT ON push_subscription_stats TO authenticated;

-- Add comments
COMMENT ON TABLE push_subscriptions IS 'Stores Web Push API subscriptions for users';
COMMENT ON COLUMN push_subscriptions.endpoint IS 'Push service endpoint URL';
COMMENT ON COLUMN push_subscriptions.keys IS 'Encryption keys for push messages (p256dh and auth)';
COMMENT ON COLUMN push_subscriptions.user_agent IS 'Browser user agent string for debugging';
COMMENT ON COLUMN push_subscriptions.is_active IS 'Whether the subscription is currently active';

-- Insert sample data for testing (optional)
-- Uncomment if you want to add test data
/*
INSERT INTO push_subscriptions (user_id, company_id, endpoint, keys, user_agent)
SELECT 
  id,
  company_id,
  'https://fcm.googleapis.com/fcm/send/test-endpoint-' || id,
  '{"p256dh": "test-key", "auth": "test-auth"}'::jsonb,
  'Mozilla/5.0 (Test Browser)'
FROM profiles
WHERE role = 'admin'
LIMIT 1;
*/

