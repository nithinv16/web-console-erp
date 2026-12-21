-- Subscription Payment Reminders Migration
-- Requirements: 18.3
-- 
-- This migration adds support for automated subscription payment reminders
-- Reminders are sent 7 days before billing and on billing date

-- Create subscription_payment_reminders table
CREATE TABLE IF NOT EXISTS subscription_payment_reminders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID NOT NULL REFERENCES customer_subscriptions(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL CHECK (reminder_type IN ('seven_days_before', 'on_billing_date')),
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure we don't send duplicate reminders
  UNIQUE(subscription_id, reminder_type, DATE(sent_at))
);

-- Create subscription_config table for reminder configuration
CREATE TABLE IF NOT EXISTS subscription_config (
  id INTEGER PRIMARY KEY DEFAULT 1,
  payment_reminders_config JSONB DEFAULT '{
    "enabled": true,
    "sevenDaysBefore": true,
    "onBillingDate": true,
    "sendTime": "09:00",
    "includePaymentLink": true
  }'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure only one config row exists
  CONSTRAINT single_config_row CHECK (id = 1)
);

-- Insert default configuration
INSERT INTO subscription_config (id, payment_reminders_config)
VALUES (1, '{
  "enabled": true,
  "sevenDaysBefore": true,
  "onBillingDate": true,
  "sendTime": "09:00",
  "includePaymentLink": true
}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_subscription_payment_reminders_subscription 
  ON subscription_payment_reminders(subscription_id);

CREATE INDEX IF NOT EXISTS idx_subscription_payment_reminders_sent_at 
  ON subscription_payment_reminders(sent_at);

CREATE INDEX IF NOT EXISTS idx_subscription_payment_reminders_type_status 
  ON subscription_payment_reminders(reminder_type, status);

-- Add RLS policies
ALTER TABLE subscription_payment_reminders ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view reminders for their company's subscriptions
CREATE POLICY subscription_payment_reminders_select_policy ON subscription_payment_reminders
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM customer_subscriptions cs
      WHERE cs.id = subscription_payment_reminders.subscription_id
      AND cs.company_id = auth.uid()
    )
  );

-- Policy: System can insert reminders (for cron jobs)
CREATE POLICY subscription_payment_reminders_insert_policy ON subscription_payment_reminders
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Add RLS policies for subscription_config
ALTER TABLE subscription_config ENABLE ROW LEVEL SECURITY;

-- Policy: All authenticated users can view config
CREATE POLICY subscription_config_select_policy ON subscription_config
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- Policy: Only admins can update config
CREATE POLICY subscription_config_update_policy ON subscription_config
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Create function to get upcoming subscription reminders
CREATE OR REPLACE FUNCTION get_upcoming_subscription_reminders(days_ahead INTEGER DEFAULT 7)
RETURNS TABLE (
  subscription_id UUID,
  customer_name TEXT,
  plan_name TEXT,
  billing_date DATE,
  days_until_billing INTEGER,
  reminder_needed TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cs.id AS subscription_id,
    c.name AS customer_name,
    sp.name AS plan_name,
    cs.next_billing_date::DATE AS billing_date,
    (cs.next_billing_date::DATE - CURRENT_DATE) AS days_until_billing,
    CASE 
      WHEN (cs.next_billing_date::DATE - CURRENT_DATE) = 7 THEN 'seven_days_before'
      WHEN (cs.next_billing_date::DATE - CURRENT_DATE) = 0 THEN 'on_billing_date'
      ELSE 'none'
    END AS reminder_needed
  FROM customer_subscriptions cs
  JOIN customers c ON c.id = cs.customer_id
  JOIN subscription_plans sp ON sp.id = cs.plan_id
  WHERE cs.status = 'active'
    AND cs.auto_renew = true
    AND cs.next_billing_date::DATE BETWEEN CURRENT_DATE AND CURRENT_DATE + days_ahead
    AND c.whatsapp_enabled = true
  ORDER BY cs.next_billing_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to check if reminder was sent
CREATE OR REPLACE FUNCTION is_subscription_reminder_sent(
  p_subscription_id UUID,
  p_reminder_type TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  reminder_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM subscription_payment_reminders
    WHERE subscription_id = p_subscription_id
      AND reminder_type = p_reminder_type
      AND status = 'sent'
      AND DATE(sent_at) = CURRENT_DATE
  ) INTO reminder_exists;
  
  RETURN reminder_exists;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create view for reminder analytics
CREATE OR REPLACE VIEW subscription_reminder_analytics AS
SELECT 
  DATE(sent_at) AS reminder_date,
  reminder_type,
  status,
  COUNT(*) AS count,
  COUNT(*) FILTER (WHERE status = 'sent') AS sent_count,
  COUNT(*) FILTER (WHERE status = 'failed') AS failed_count,
  ROUND(
    COUNT(*) FILTER (WHERE status = 'sent')::NUMERIC / 
    NULLIF(COUNT(*), 0) * 100, 
    2
  ) AS success_rate
FROM subscription_payment_reminders
GROUP BY DATE(sent_at), reminder_type, status
ORDER BY reminder_date DESC, reminder_type;

-- Grant permissions
GRANT SELECT ON subscription_reminder_analytics TO authenticated;
GRANT EXECUTE ON FUNCTION get_upcoming_subscription_reminders TO authenticated;
GRANT EXECUTE ON FUNCTION is_subscription_reminder_sent TO authenticated;

-- Add comments
COMMENT ON TABLE subscription_payment_reminders IS 'Tracks subscription payment reminders sent to customers';
COMMENT ON TABLE subscription_config IS 'Configuration for subscription payment reminders';
COMMENT ON FUNCTION get_upcoming_subscription_reminders IS 'Returns subscriptions that need reminders in the next N days';
COMMENT ON FUNCTION is_subscription_reminder_sent IS 'Checks if a reminder was already sent today for a subscription';
COMMENT ON VIEW subscription_reminder_analytics IS 'Analytics view for subscription reminder performance';
