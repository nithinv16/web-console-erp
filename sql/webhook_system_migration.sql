-- =====================================================
-- Webhook System Migration
-- =====================================================
-- Description: Creates tables and functions for webhook management
-- Requirements: 14.3
-- Version: 1.0
-- =====================================================

-- =====================================================
-- TABLES
-- =====================================================

-- Webhook Registrations Table
CREATE TABLE IF NOT EXISTS webhook_registrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  url TEXT NOT NULL,
  secret_key VARCHAR(255) NOT NULL, -- For signature verification
  events TEXT[] NOT NULL, -- Array of event types to subscribe to
  is_active BOOLEAN DEFAULT true,
  headers JSONB DEFAULT '{}', -- Custom headers to include in webhook requests
  retry_config JSONB DEFAULT '{"max_retries": 3, "retry_delay_seconds": 60}',
  timeout_seconds INTEGER DEFAULT 30,
  description TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_triggered_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT webhook_registrations_company_name_key UNIQUE(company_id, name)
);

-- Webhook Events Table (Log of all webhook deliveries)
CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  webhook_registration_id UUID NOT NULL REFERENCES webhook_registrations(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  event_data JSONB NOT NULL,
  status VARCHAR(50) DEFAULT 'pending', -- pending, sent, failed, cancelled
  http_status_code INTEGER,
  response_body TEXT,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  next_retry_at TIMESTAMP WITH TIME ZONE,
  sent_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Webhook Event Types Table (Catalog of available events)
CREATE TABLE IF NOT EXISTS webhook_event_types (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_type VARCHAR(100) NOT NULL UNIQUE,
  category VARCHAR(50) NOT NULL, -- order, inventory, customer, payment, etc.
  description TEXT,
  payload_schema JSONB, -- JSON schema for the event payload
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_webhook_registrations_company ON webhook_registrations(company_id);
CREATE INDEX IF NOT EXISTS idx_webhook_registrations_active ON webhook_registrations(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_webhook_events_registration ON webhook_events(webhook_registration_id);
CREATE INDEX IF NOT EXISTS idx_webhook_events_company ON webhook_events(company_id);
CREATE INDEX IF NOT EXISTS idx_webhook_events_status ON webhook_events(status);
CREATE INDEX IF NOT EXISTS idx_webhook_events_event_type ON webhook_events(event_type);
CREATE INDEX IF NOT EXISTS idx_webhook_events_next_retry ON webhook_events(next_retry_at) WHERE status = 'pending' AND next_retry_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_webhook_event_types_category ON webhook_event_types(category);

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_webhook_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
DROP TRIGGER IF EXISTS webhook_registrations_updated_at ON webhook_registrations;
CREATE TRIGGER webhook_registrations_updated_at
  BEFORE UPDATE ON webhook_registrations
  FOR EACH ROW
  EXECUTE FUNCTION update_webhook_updated_at();

DROP TRIGGER IF EXISTS webhook_events_updated_at ON webhook_events;
CREATE TRIGGER webhook_events_updated_at
  BEFORE UPDATE ON webhook_events
  FOR EACH ROW
  EXECUTE FUNCTION update_webhook_updated_at();

DROP TRIGGER IF EXISTS webhook_event_types_updated_at ON webhook_event_types;
CREATE TRIGGER webhook_event_types_updated_at
  BEFORE UPDATE ON webhook_event_types
  FOR EACH ROW
  EXECUTE FUNCTION update_webhook_updated_at();

-- Function to get pending webhook events for retry
CREATE OR REPLACE FUNCTION get_pending_webhook_events(
  p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
  id UUID,
  webhook_registration_id UUID,
  company_id UUID,
  event_type VARCHAR,
  event_data JSONB,
  retry_count INTEGER,
  webhook_url TEXT,
  webhook_secret TEXT,
  webhook_headers JSONB,
  timeout_seconds INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    we.id,
    we.webhook_registration_id,
    we.company_id,
    we.event_type,
    we.event_data,
    we.retry_count,
    wr.url as webhook_url,
    wr.secret_key as webhook_secret,
    wr.headers as webhook_headers,
    wr.timeout_seconds
  FROM webhook_events we
  JOIN webhook_registrations wr ON we.webhook_registration_id = wr.id
  WHERE we.status = 'pending'
    AND wr.is_active = true
    AND (we.next_retry_at IS NULL OR we.next_retry_at <= CURRENT_TIMESTAMP)
  ORDER BY we.created_at ASC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to update webhook event status
CREATE OR REPLACE FUNCTION update_webhook_event_status(
  p_event_id UUID,
  p_status VARCHAR,
  p_http_status_code INTEGER DEFAULT NULL,
  p_response_body TEXT DEFAULT NULL,
  p_error_message TEXT DEFAULT NULL,
  p_next_retry_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  UPDATE webhook_events
  SET 
    status = p_status,
    http_status_code = p_http_status_code,
    response_body = p_response_body,
    error_message = p_error_message,
    next_retry_at = p_next_retry_at,
    sent_at = CASE WHEN p_status = 'sent' THEN CURRENT_TIMESTAMP ELSE sent_at END,
    updated_at = CURRENT_TIMESTAMP
  WHERE id = p_event_id;
END;
$$ LANGUAGE plpgsql;

-- Function to increment webhook retry count
CREATE OR REPLACE FUNCTION increment_webhook_retry_count(
  p_event_id UUID
)
RETURNS INTEGER AS $$
DECLARE
  v_new_count INTEGER;
BEGIN
  UPDATE webhook_events
  SET retry_count = retry_count + 1
  WHERE id = p_event_id
  RETURNING retry_count INTO v_new_count;
  
  RETURN v_new_count;
END;
$$ LANGUAGE plpgsql;

-- Function to get webhook statistics
CREATE OR REPLACE FUNCTION get_webhook_statistics(
  p_company_id UUID,
  p_webhook_id UUID DEFAULT NULL,
  p_days INTEGER DEFAULT 30
)
RETURNS TABLE (
  total_events BIGINT,
  successful_events BIGINT,
  failed_events BIGINT,
  pending_events BIGINT,
  success_rate NUMERIC,
  average_retry_count NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_events,
    COUNT(*) FILTER (WHERE status = 'sent') as successful_events,
    COUNT(*) FILTER (WHERE status = 'failed') as failed_events,
    COUNT(*) FILTER (WHERE status = 'pending') as pending_events,
    ROUND(
      (COUNT(*) FILTER (WHERE status = 'sent')::NUMERIC / NULLIF(COUNT(*), 0)) * 100,
      2
    ) as success_rate,
    ROUND(AVG(retry_count), 2) as average_retry_count
  FROM webhook_events
  WHERE company_id = p_company_id
    AND (p_webhook_id IS NULL OR webhook_registration_id = p_webhook_id)
    AND created_at >= CURRENT_TIMESTAMP - (p_days || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql;

-- Function to cleanup old webhook events
CREATE OR REPLACE FUNCTION cleanup_old_webhook_events(
  p_days_to_keep INTEGER DEFAULT 90
)
RETURNS INTEGER AS $$
DECLARE
  v_deleted_count INTEGER;
BEGIN
  DELETE FROM webhook_events
  WHERE created_at < CURRENT_TIMESTAMP - (p_days_to_keep || ' days')::INTERVAL
    AND status IN ('sent', 'failed', 'cancelled');
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- SEED DATA - Default Event Types
-- =====================================================

INSERT INTO webhook_event_types (event_type, category, description, is_active) VALUES
  -- Order Events
  ('order.created', 'order', 'Triggered when a new order is created', true),
  ('order.confirmed', 'order', 'Triggered when an order is confirmed', true),
  ('order.cancelled', 'order', 'Triggered when an order is cancelled', true),
  ('order.shipped', 'order', 'Triggered when an order is shipped', true),
  ('order.delivered', 'order', 'Triggered when an order is delivered', true),
  
  -- Inventory Events
  ('inventory.low_stock', 'inventory', 'Triggered when inventory falls below reorder point', true),
  ('inventory.out_of_stock', 'inventory', 'Triggered when inventory reaches zero', true),
  ('inventory.adjusted', 'inventory', 'Triggered when inventory is manually adjusted', true),
  ('inventory.transferred', 'inventory', 'Triggered when inventory is transferred between warehouses', true),
  
  -- Customer Events
  ('customer.created', 'customer', 'Triggered when a new customer is created', true),
  ('customer.updated', 'customer', 'Triggered when customer information is updated', true),
  
  -- Payment Events
  ('payment.received', 'payment', 'Triggered when a payment is received', true),
  ('payment.failed', 'payment', 'Triggered when a payment fails', true),
  ('invoice.created', 'payment', 'Triggered when an invoice is created', true),
  ('invoice.overdue', 'payment', 'Triggered when an invoice becomes overdue', true),
  
  -- Purchase Order Events
  ('purchase_order.created', 'purchase', 'Triggered when a purchase order is created', true),
  ('purchase_order.approved', 'purchase', 'Triggered when a purchase order is approved', true),
  ('purchase_order.received', 'purchase', 'Triggered when goods are received', true),
  
  -- Production Events
  ('production.started', 'production', 'Triggered when production starts', true),
  ('production.completed', 'production', 'Triggered when production is completed', true),
  
  -- Shipment Events
  ('shipment.created', 'shipment', 'Triggered when a shipment is created', true),
  ('shipment.in_transit', 'shipment', 'Triggered when shipment is in transit', true),
  ('shipment.delivered', 'shipment', 'Triggered when shipment is delivered', true)
ON CONFLICT (event_type) DO NOTHING;

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE webhook_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_event_types ENABLE ROW LEVEL SECURITY;

-- Webhook Registrations Policies
CREATE POLICY webhook_registrations_select_policy ON webhook_registrations
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY webhook_registrations_insert_policy ON webhook_registrations
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY webhook_registrations_update_policy ON webhook_registrations
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY webhook_registrations_delete_policy ON webhook_registrations
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Webhook Events Policies
CREATE POLICY webhook_events_select_policy ON webhook_events
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY webhook_events_insert_policy ON webhook_events
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Webhook Event Types Policies (read-only for all authenticated users)
CREATE POLICY webhook_event_types_select_policy ON webhook_event_types
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE webhook_registrations IS 'Stores webhook endpoint registrations for external integrations';
COMMENT ON TABLE webhook_events IS 'Logs all webhook delivery attempts and their results';
COMMENT ON TABLE webhook_event_types IS 'Catalog of available webhook event types';

COMMENT ON COLUMN webhook_registrations.secret_key IS 'Secret key used for HMAC signature verification';
COMMENT ON COLUMN webhook_registrations.events IS 'Array of event types this webhook subscribes to';
COMMENT ON COLUMN webhook_registrations.retry_config IS 'Configuration for retry logic (max_retries, retry_delay_seconds)';
COMMENT ON COLUMN webhook_events.status IS 'Delivery status: pending, sent, failed, cancelled';
COMMENT ON COLUMN webhook_events.next_retry_at IS 'Timestamp for next retry attempt';

-- =====================================================
-- GRANTS
-- =====================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON webhook_registrations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON webhook_events TO authenticated;
GRANT SELECT ON webhook_event_types TO authenticated;

-- =====================================================
-- END OF MIGRATION
-- =====================================================
