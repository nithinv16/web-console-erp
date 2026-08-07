-- Subscription Payment Failures Migration
-- Tracks payment failures and retry attempts
-- Requirements: 18.5

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- Payment Failures Table
-- =====================================================
CREATE TABLE IF NOT EXISTS payment_failures (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_invoice_id UUID NOT NULL REFERENCES subscription_invoices(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES customer_subscriptions(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number >= 1 AND attempt_number <= 3),
  failure_reason TEXT NOT NULL,
  next_retry_date DATE,
  status TEXT NOT NULL CHECK (status IN ('pending_retry', 'max_retries_reached', 'resolved')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- Subscription Config Table (for payment retry settings)
-- =====================================================
CREATE TABLE IF NOT EXISTS subscription_config (
  id INTEGER PRIMARY KEY DEFAULT 1,
  payment_retry_enabled BOOLEAN DEFAULT true,
  max_retry_attempts INTEGER DEFAULT 3,
  retry_schedule JSONB DEFAULT '[
    {"attempt": 1, "days_after_failure": 1},
    {"attempt": 2, "days_after_failure": 3},
    {"attempt": 3, "days_after_failure": 7}
  ]'::jsonb,
  auto_suspend_after_max_retries BOOLEAN DEFAULT true,
  payment_reminders_config JSONB DEFAULT '{
    "enabled": true,
    "sevenDaysBefore": true,
    "onBillingDate": true,
    "sendTime": "09:00",
    "includePaymentLink": true
  }'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT single_config_row CHECK (id = 1)
);

-- Insert default config
INSERT INTO subscription_config (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- =====================================================
-- Indexes
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_payment_failures_subscription_invoice 
  ON payment_failures(subscription_invoice_id);

CREATE INDEX IF NOT EXISTS idx_payment_failures_subscription 
  ON payment_failures(subscription_id);

CREATE INDEX IF NOT EXISTS idx_payment_failures_customer 
  ON payment_failures(customer_id);

CREATE INDEX IF NOT EXISTS idx_payment_failures_status 
  ON payment_failures(status);

CREATE INDEX IF NOT EXISTS idx_payment_failures_next_retry 
  ON payment_failures(next_retry_date) 
  WHERE status = 'pending_retry';

CREATE INDEX IF NOT EXISTS idx_payment_failures_created_at 
  ON payment_failures(created_at);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================
ALTER TABLE payment_failures ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_config ENABLE ROW LEVEL SECURITY;

-- RLS Policies for payment_failures
CREATE POLICY payment_failures_select ON payment_failures
  FOR SELECT USING (
    subscription_id IN (
      SELECT id FROM customer_subscriptions WHERE company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY payment_failures_insert ON payment_failures
  FOR INSERT WITH CHECK (
    subscription_id IN (
      SELECT id FROM customer_subscriptions WHERE company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY payment_failures_update ON payment_failures
  FOR UPDATE USING (
    subscription_id IN (
      SELECT id FROM customer_subscriptions WHERE company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

-- RLS Policies for subscription_config (admin only)
CREATE POLICY subscription_config_select ON subscription_config
  FOR SELECT USING (true); -- All authenticated users can read config

CREATE POLICY subscription_config_update ON subscription_config
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM profiles 
      WHERE id = auth.uid() 
      AND role IN ('admin', 'super_admin')
    )
  );

-- =====================================================
-- Functions
-- =====================================================

-- Function to get next retry date based on attempt number
CREATE OR REPLACE FUNCTION get_next_retry_date(
  attempt_number INTEGER,
  failure_date TIMESTAMP WITH TIME ZONE DEFAULT NOW()
) RETURNS DATE AS $$
DECLARE
  retry_config JSONB;
  days_to_add INTEGER;
BEGIN
  -- Get retry schedule from config
  SELECT retry_schedule INTO retry_config
  FROM subscription_config
  WHERE id = 1;

  -- Find days to add for this attempt
  SELECT (elem->>'days_after_failure')::INTEGER INTO days_to_add
  FROM jsonb_array_elements(retry_config) AS elem
  WHERE (elem->>'attempt')::INTEGER = attempt_number;

  -- Default to 1 day if not found
  IF days_to_add IS NULL THEN
    days_to_add := 1;
  END IF;

  RETURN (failure_date + (days_to_add || ' days')::INTERVAL)::DATE;
END;
$$ LANGUAGE plpgsql;

-- Function to check if subscription should be suspended
CREATE OR REPLACE FUNCTION should_suspend_subscription(
  p_subscription_id UUID
) RETURNS BOOLEAN AS $$
DECLARE
  max_attempts INTEGER;
  current_attempts INTEGER;
  auto_suspend BOOLEAN;
BEGIN
  -- Get config
  SELECT max_retry_attempts, auto_suspend_after_max_retries
  INTO max_attempts, auto_suspend
  FROM subscription_config
  WHERE id = 1;

  -- Get current failure count
  SELECT COUNT(*)
  INTO current_attempts
  FROM payment_failures
  WHERE subscription_id = p_subscription_id
  AND status IN ('pending_retry', 'max_retries_reached');

  RETURN auto_suspend AND current_attempts >= max_attempts;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Triggers
-- =====================================================

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_payment_failure_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payment_failures_updated_at
  BEFORE UPDATE ON payment_failures
  FOR EACH ROW
  EXECUTE FUNCTION update_payment_failure_updated_at();

CREATE TRIGGER subscription_config_updated_at
  BEFORE UPDATE ON subscription_config
  FOR EACH ROW
  EXECUTE FUNCTION update_payment_failure_updated_at();

-- Trigger to auto-set next_retry_date when failure is logged
CREATE OR REPLACE FUNCTION set_next_retry_date()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'pending_retry' AND NEW.next_retry_date IS NULL THEN
    NEW.next_retry_date := get_next_retry_date(NEW.attempt_number, NEW.created_at);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payment_failures_set_retry_date
  BEFORE INSERT ON payment_failures
  FOR EACH ROW
  EXECUTE FUNCTION set_next_retry_date();

-- =====================================================
-- Views
-- =====================================================

-- View for pending retries
CREATE OR REPLACE VIEW pending_payment_retries AS
SELECT 
  pf.*,
  si.amount,
  si.due_date,
  cs.customer_id,
  c.name AS customer_name,
  c.email AS customer_email,
  c.phone AS customer_phone,
  sp.name AS plan_name,
  sp.price AS plan_price
FROM payment_failures pf
JOIN subscription_invoices si ON pf.subscription_invoice_id = si.id
JOIN customer_subscriptions cs ON pf.subscription_id = cs.id
JOIN customers c ON cs.customer_id = c.id
JOIN subscription_plans sp ON cs.plan_id = sp.id
WHERE pf.status = 'pending_retry'
AND pf.next_retry_date <= CURRENT_DATE
ORDER BY pf.next_retry_date, pf.attempt_number;

-- View for failure statistics
CREATE OR REPLACE VIEW payment_failure_stats AS
SELECT 
  cs.company_id,
  DATE_TRUNC('day', pf.created_at) AS failure_date,
  COUNT(*) AS total_failures,
  COUNT(*) FILTER (WHERE pf.status = 'pending_retry') AS pending_retries,
  COUNT(*) FILTER (WHERE pf.status = 'resolved') AS resolved,
  COUNT(*) FILTER (WHERE pf.status = 'max_retries_reached') AS max_retries_reached,
  AVG(pf.attempt_number) FILTER (WHERE pf.status = 'resolved') AS avg_retries_to_success,
  jsonb_object_agg(
    pf.failure_reason, 
    COUNT(*)
  ) AS failures_by_reason
FROM payment_failures pf
JOIN customer_subscriptions cs ON pf.subscription_id = cs.id
GROUP BY cs.company_id, DATE_TRUNC('day', pf.created_at);

-- =====================================================
-- Comments
-- =====================================================
COMMENT ON TABLE payment_failures IS 'Tracks payment failures and retry attempts for subscriptions';
COMMENT ON TABLE subscription_config IS 'Configuration for subscription payment retry logic';
COMMENT ON COLUMN payment_failures.attempt_number IS 'Retry attempt number (1-3)';
COMMENT ON COLUMN payment_failures.next_retry_date IS 'Date when next retry should be attempted';
COMMENT ON COLUMN payment_failures.status IS 'Status: pending_retry, max_retries_reached, or resolved';
COMMENT ON FUNCTION get_next_retry_date IS 'Calculates next retry date based on attempt number and config';
COMMENT ON FUNCTION should_suspend_subscription IS 'Checks if subscription should be suspended due to payment failures';
COMMENT ON VIEW pending_payment_retries IS 'View of all payment failures pending retry';
COMMENT ON VIEW payment_failure_stats IS 'Daily statistics of payment failures by company';
