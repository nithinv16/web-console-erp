-- Subscription & Recurring Billing Migration
-- Phase 18: Subscription & Recurring Billing
-- Requirements: 18.1-18.10

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- Subscription Plans
-- =====================================================
CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'annual')),
  price DECIMAL(15,2) NOT NULL,
  currency TEXT DEFAULT 'INR',
  trial_days INTEGER DEFAULT 0,
  features JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  updated_by UUID REFERENCES profiles(id)
);

-- =====================================================
-- Customer Subscriptions
-- =====================================================
CREATE TABLE IF NOT EXISTS customer_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL CHECK (status IN ('trial', 'active', 'suspended', 'cancelled', 'expired')),
  start_date DATE NOT NULL,
  end_date DATE,
  trial_end_date DATE,
  next_billing_date DATE NOT NULL,
  billing_day INTEGER, -- Day of month for billing (1-31)
  auto_renew BOOLEAN DEFAULT true,
  payment_method_id TEXT, -- Reference to saved payment method
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id),
  updated_by UUID REFERENCES profiles(id)
);

-- =====================================================
-- Subscription Invoices (Auto-generated)
-- =====================================================
CREATE TABLE IF NOT EXISTS subscription_invoices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES customer_subscriptions(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id), -- Link to main invoice table
  billing_period_start DATE NOT NULL,
  billing_period_end DATE NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'paid', 'failed', 'cancelled')),
  due_date DATE NOT NULL,
  paid_date DATE,
  payment_attempts INTEGER DEFAULT 0,
  last_payment_attempt TIMESTAMP WITH TIME ZONE,
  failure_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- Subscription Changes (Upgrades/Downgrades)
-- =====================================================
CREATE TABLE IF NOT EXISTS subscription_changes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID NOT NULL REFERENCES customer_subscriptions(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL CHECK (change_type IN ('upgrade', 'downgrade', 'plan_change', 'cancellation', 'reactivation')),
  old_plan_id UUID REFERENCES subscription_plans(id),
  new_plan_id UUID REFERENCES subscription_plans(id),
  old_price DECIMAL(15,2),
  new_price DECIMAL(15,2),
  prorated_amount DECIMAL(15,2),
  effective_date DATE NOT NULL,
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id)
);

-- =====================================================
-- Subscription Metrics (for analytics)
-- =====================================================
CREATE TABLE IF NOT EXISTS subscription_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  mrr DECIMAL(15,2) DEFAULT 0, -- Monthly Recurring Revenue
  arr DECIMAL(15,2) DEFAULT 0, -- Annual Recurring Revenue
  active_subscriptions INTEGER DEFAULT 0,
  new_subscriptions INTEGER DEFAULT 0,
  cancelled_subscriptions INTEGER DEFAULT 0,
  churn_rate DECIMAL(5,2) DEFAULT 0,
  avg_customer_lifetime_value DECIMAL(15,2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- Promotional Codes
-- =====================================================
CREATE TABLE IF NOT EXISTS subscription_promo_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed_amount')),
  discount_value DECIMAL(15,2) NOT NULL,
  max_uses INTEGER,
  current_uses INTEGER DEFAULT 0,
  valid_from DATE NOT NULL,
  valid_to DATE NOT NULL,
  applicable_plans UUID[], -- Array of plan IDs
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id)
);

-- =====================================================
-- Subscription Usage (for usage-based billing)
-- =====================================================
CREATE TABLE IF NOT EXISTS subscription_usage (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID NOT NULL REFERENCES customer_subscriptions(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  metric_name TEXT NOT NULL, -- e.g., 'api_calls', 'storage_gb', 'users'
  quantity DECIMAL(15,2) NOT NULL,
  unit_price DECIMAL(15,2),
  total_amount DECIMAL(15,2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- Indexes
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_subscription_plans_company ON subscription_plans(company_id);
CREATE INDEX IF NOT EXISTS idx_customer_subscriptions_company ON customer_subscriptions(company_id);
CREATE INDEX IF NOT EXISTS idx_customer_subscriptions_customer ON customer_subscriptions(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_subscriptions_status ON customer_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_customer_subscriptions_next_billing ON customer_subscriptions(next_billing_date);
CREATE INDEX IF NOT EXISTS idx_subscription_invoices_subscription ON subscription_invoices(subscription_id);
CREATE INDEX IF NOT EXISTS idx_subscription_invoices_status ON subscription_invoices(status);
CREATE INDEX IF NOT EXISTS idx_subscription_invoices_due_date ON subscription_invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_subscription_changes_subscription ON subscription_changes(subscription_id);
CREATE INDEX IF NOT EXISTS idx_subscription_metrics_company_date ON subscription_metrics(company_id, metric_date);
CREATE INDEX IF NOT EXISTS idx_subscription_usage_subscription ON subscription_usage(subscription_id);

-- =====================================================
-- Row Level Security (RLS)
-- =====================================================
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_usage ENABLE ROW LEVEL SECURITY;

-- RLS Policies for subscription_plans
CREATE POLICY subscription_plans_select ON subscription_plans
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY subscription_plans_insert ON subscription_plans
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY subscription_plans_update ON subscription_plans
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

-- RLS Policies for customer_subscriptions
CREATE POLICY customer_subscriptions_select ON customer_subscriptions
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY customer_subscriptions_insert ON customer_subscriptions
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY customer_subscriptions_update ON customer_subscriptions
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

-- RLS Policies for subscription_invoices
CREATE POLICY subscription_invoices_select ON subscription_invoices
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY subscription_invoices_insert ON subscription_invoices
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY subscription_invoices_update ON subscription_invoices
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

-- Similar RLS policies for other tables...
CREATE POLICY subscription_changes_select ON subscription_changes
  FOR SELECT USING (
    subscription_id IN (
      SELECT id FROM customer_subscriptions WHERE company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY subscription_metrics_select ON subscription_metrics
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY subscription_promo_codes_select ON subscription_promo_codes
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM user_companies WHERE user_id = auth.uid()
    )
  );

CREATE POLICY subscription_usage_select ON subscription_usage
  FOR SELECT USING (
    subscription_id IN (
      SELECT id FROM customer_subscriptions WHERE company_id IN (
        SELECT company_id FROM user_companies WHERE user_id = auth.uid()
      )
    )
  );

-- =====================================================
-- Functions
-- =====================================================

-- Function to calculate next billing date
CREATE OR REPLACE FUNCTION calculate_next_billing_date(
  current_date DATE,
  billing_cycle TEXT,
  billing_day INTEGER DEFAULT NULL
) RETURNS DATE AS $$
BEGIN
  CASE billing_cycle
    WHEN 'monthly' THEN
      IF billing_day IS NOT NULL THEN
        RETURN (current_date + INTERVAL '1 month')::DATE;
      ELSE
        RETURN (current_date + INTERVAL '1 month')::DATE;
      END IF;
    WHEN 'quarterly' THEN
      RETURN (current_date + INTERVAL '3 months')::DATE;
    WHEN 'annual' THEN
      RETURN (current_date + INTERVAL '1 year')::DATE;
    ELSE
      RETURN current_date;
  END CASE;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate prorated amount
CREATE OR REPLACE FUNCTION calculate_prorated_amount(
  old_price DECIMAL,
  new_price DECIMAL,
  days_remaining INTEGER,
  total_days INTEGER
) RETURNS DECIMAL AS $$
BEGIN
  RETURN ((new_price - old_price) * days_remaining / total_days);
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Triggers
-- =====================================================

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_subscription_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER subscription_plans_updated_at
  BEFORE UPDATE ON subscription_plans
  FOR EACH ROW
  EXECUTE FUNCTION update_subscription_updated_at();

CREATE TRIGGER customer_subscriptions_updated_at
  BEFORE UPDATE ON customer_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_subscription_updated_at();

CREATE TRIGGER subscription_invoices_updated_at
  BEFORE UPDATE ON subscription_invoices
  FOR EACH ROW
  EXECUTE FUNCTION update_subscription_updated_at();

-- =====================================================
-- Comments
-- =====================================================
COMMENT ON TABLE subscription_plans IS 'Subscription plan definitions with pricing and features';
COMMENT ON TABLE customer_subscriptions IS 'Active customer subscriptions with billing information';
COMMENT ON TABLE subscription_invoices IS 'Auto-generated invoices for subscriptions';
COMMENT ON TABLE subscription_changes IS 'History of subscription plan changes and upgrades';
COMMENT ON TABLE subscription_metrics IS 'Daily subscription metrics for analytics';
COMMENT ON TABLE subscription_promo_codes IS 'Promotional codes for discounts';
COMMENT ON TABLE subscription_usage IS 'Usage tracking for usage-based billing';
