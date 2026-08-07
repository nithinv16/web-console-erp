-- =====================================================
-- Notification System Migration
-- =====================================================
-- Description: Creates tables and functions for automated notification system
-- Requirements: 20.1, 20.2, 20.3, 20.4, 20.7
-- =====================================================

-- Create notification_templates table
CREATE TABLE IF NOT EXISTS notification_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  template_code VARCHAR(100) NOT NULL,
  template_name VARCHAR(255) NOT NULL,
  notification_type VARCHAR(50) NOT NULL CHECK (notification_type IN ('email', 'sms', 'in_app', 'push')),
  subject VARCHAR(500),
  body_template TEXT NOT NULL,
  variables JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, template_code, notification_type)
);

-- Create notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  notification_type VARCHAR(50) NOT NULL CHECK (notification_type IN ('email', 'sms', 'in_app', 'push')),
  priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  category VARCHAR(100),
  title VARCHAR(500) NOT NULL,
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}'::jsonb,
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMP WITH TIME ZONE,
  sent_at TIMESTAMP WITH TIME ZONE,
  delivery_status VARCHAR(50) DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sent', 'delivered', 'failed', 'cancelled')),
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  scheduled_for TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE,
  reference_type VARCHAR(100),
  reference_id UUID,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create notification_preferences table
CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  category VARCHAR(100) NOT NULL,
  email_enabled BOOLEAN DEFAULT true,
  sms_enabled BOOLEAN DEFAULT false,
  in_app_enabled BOOLEAN DEFAULT true,
  push_enabled BOOLEAN DEFAULT true,
  frequency VARCHAR(50) DEFAULT 'immediate' CHECK (frequency IN ('immediate', 'hourly', 'daily', 'weekly', 'never')),
  quiet_hours_start TIME,
  quiet_hours_end TIME,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, company_id, category)
);

-- Create notification_subscriptions table
CREATE TABLE IF NOT EXISTS notification_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  subscription_type VARCHAR(100) NOT NULL,
  endpoint TEXT,
  keys JSONB,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create notification_logs table for audit trail
CREATE TABLE IF NOT EXISTS notification_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  notification_id UUID REFERENCES notifications(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  event_data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_company_id ON notifications(company_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_delivery_status ON notifications(delivery_status);
CREATE INDEX IF NOT EXISTS idx_notifications_scheduled_for ON notifications(scheduled_for);
CREATE INDEX IF NOT EXISTS idx_notifications_reference ON notifications(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_notification_templates_company ON notification_templates(company_id);
CREATE INDEX IF NOT EXISTS idx_notification_preferences_user ON notification_preferences(user_id, company_id);
CREATE INDEX IF NOT EXISTS idx_notification_subscriptions_user ON notification_subscriptions(user_id, company_id);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_notification_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_notification_templates_updated_at
  BEFORE UPDATE ON notification_templates
  FOR EACH ROW
  EXECUTE FUNCTION update_notification_updated_at();

CREATE TRIGGER update_notifications_updated_at
  BEFORE UPDATE ON notifications
  FOR EACH ROW
  EXECUTE FUNCTION update_notification_updated_at();

CREATE TRIGGER update_notification_preferences_updated_at
  BEFORE UPDATE ON notification_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_notification_updated_at();

CREATE TRIGGER update_notification_subscriptions_updated_at
  BEFORE UPDATE ON notification_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_notification_updated_at();

-- Create function to mark notification as read
CREATE OR REPLACE FUNCTION mark_notification_read(notification_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE notifications
  SET is_read = true,
      read_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = notification_id;
END;
$$ LANGUAGE plpgsql;

-- Create function to mark all notifications as read for a user
CREATE OR REPLACE FUNCTION mark_all_notifications_read(p_user_id UUID, p_company_id UUID)
RETURNS INTEGER AS $$
DECLARE
  affected_rows INTEGER;
BEGIN
  UPDATE notifications
  SET is_read = true,
      read_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
  WHERE user_id = p_user_id
    AND company_id = p_company_id
    AND is_read = false;
  
  GET DIAGNOSTICS affected_rows = ROW_COUNT;
  RETURN affected_rows;
END;
$$ LANGUAGE plpgsql;

-- Create function to get unread notification count
CREATE OR REPLACE FUNCTION get_unread_notification_count(p_user_id UUID, p_company_id UUID)
RETURNS INTEGER AS $$
DECLARE
  unread_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO unread_count
  FROM notifications
  WHERE user_id = p_user_id
    AND company_id = p_company_id
    AND is_read = false
    AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP);
  
  RETURN unread_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to clean up old notifications
CREATE OR REPLACE FUNCTION cleanup_old_notifications(days_to_keep INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM notifications
  WHERE created_at < CURRENT_TIMESTAMP - (days_to_keep || ' days')::INTERVAL
    AND is_read = true;
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Insert default notification templates
INSERT INTO notification_templates (company_id, template_code, template_name, notification_type, subject, body_template, variables)
SELECT 
  c.id,
  'approval_required',
  'Approval Required',
  'email',
  'Approval Required: {{entity_type}} {{entity_number}}',
  'Dear {{approver_name}},

A {{entity_type}} ({{entity_number}}) requires your approval.

Amount: {{amount}}
Requested by: {{requester_name}}
Date: {{request_date}}

Please review and approve/reject at your earliest convenience.

Best regards,
DukaaOn ERP',
  '["approver_name", "entity_type", "entity_number", "amount", "requester_name", "request_date"]'::jsonb
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates nt 
  WHERE nt.company_id = c.id 
  AND nt.template_code = 'approval_required'
  AND nt.notification_type = 'email'
);

INSERT INTO notification_templates (company_id, template_code, template_name, notification_type, subject, body_template, variables)
SELECT 
  c.id,
  'low_stock_alert',
  'Low Stock Alert',
  'email',
  'Low Stock Alert: {{product_name}}',
  'Dear {{user_name}},

The following product is running low on stock:

Product: {{product_name}}
SKU: {{product_sku}}
Current Stock: {{current_quantity}}
Reorder Point: {{reorder_point}}
Warehouse: {{warehouse_name}}

Please consider placing a purchase order.

Best regards,
DukaaOn ERP',
  '["user_name", "product_name", "product_sku", "current_quantity", "reorder_point", "warehouse_name"]'::jsonb
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates nt 
  WHERE nt.company_id = c.id 
  AND nt.template_code = 'low_stock_alert'
  AND nt.notification_type = 'email'
);

INSERT INTO notification_templates (company_id, template_code, template_name, notification_type, subject, body_template, variables)
SELECT 
  c.id,
  'expiry_alert',
  'Product Expiry Alert',
  'email',
  'Product Expiry Alert: {{product_name}}',
  'Dear {{user_name}},

The following product is approaching expiry:

Product: {{product_name}}
Batch: {{batch_number}}
Expiry Date: {{expiry_date}}
Days Until Expiry: {{days_until_expiry}}
Quantity: {{quantity}}
Warehouse: {{warehouse_name}}

Please take appropriate action.

Best regards,
DukaaOn ERP',
  '["user_name", "product_name", "batch_number", "expiry_date", "days_until_expiry", "quantity", "warehouse_name"]'::jsonb
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates nt 
  WHERE nt.company_id = c.id 
  AND nt.template_code = 'expiry_alert'
  AND nt.notification_type = 'email'
);

INSERT INTO notification_templates (company_id, template_code, template_name, notification_type, subject, body_template, variables)
SELECT 
  c.id,
  'payment_overdue',
  'Payment Overdue Reminder',
  'email',
  'Payment Overdue: Invoice {{invoice_number}}',
  'Dear {{customer_name}},

This is a reminder that the following invoice is overdue:

Invoice Number: {{invoice_number}}
Invoice Date: {{invoice_date}}
Due Date: {{due_date}}
Amount: {{amount}}
Days Overdue: {{days_overdue}}

Please arrange payment at your earliest convenience.

Best regards,
DukaaOn ERP',
  '["customer_name", "invoice_number", "invoice_date", "due_date", "amount", "days_overdue"]'::jsonb
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM notification_templates nt 
  WHERE nt.company_id = c.id 
  AND nt.template_code = 'payment_overdue'
  AND nt.notification_type = 'email'
);

-- Enable Row Level Security
ALTER TABLE notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for notification_templates
CREATE POLICY notification_templates_select_policy ON notification_templates
  FOR SELECT USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY notification_templates_insert_policy ON notification_templates
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY notification_templates_update_policy ON notification_templates
  FOR UPDATE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY notification_templates_delete_policy ON notification_templates
  FOR DELETE USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Create RLS policies for notifications
CREATE POLICY notifications_select_policy ON notifications
  FOR SELECT USING (
    user_id = auth.uid() OR
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY notifications_insert_policy ON notifications
  FOR INSERT WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY notifications_update_policy ON notifications
  FOR UPDATE USING (
    user_id = auth.uid() OR
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY notifications_delete_policy ON notifications
  FOR DELETE USING (
    user_id = auth.uid()
  );

-- Create RLS policies for notification_preferences
CREATE POLICY notification_preferences_select_policy ON notification_preferences
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY notification_preferences_insert_policy ON notification_preferences
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY notification_preferences_update_policy ON notification_preferences
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY notification_preferences_delete_policy ON notification_preferences
  FOR DELETE USING (user_id = auth.uid());

-- Create RLS policies for notification_subscriptions
CREATE POLICY notification_subscriptions_select_policy ON notification_subscriptions
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY notification_subscriptions_insert_policy ON notification_subscriptions
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY notification_subscriptions_update_policy ON notification_subscriptions
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY notification_subscriptions_delete_policy ON notification_subscriptions
  FOR DELETE USING (user_id = auth.uid());

-- Create RLS policies for notification_logs
CREATE POLICY notification_logs_select_policy ON notification_logs
  FOR SELECT USING (
    notification_id IN (
      SELECT id FROM notifications WHERE user_id = auth.uid()
    )
  );

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON notification_templates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON notification_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON notification_subscriptions TO authenticated;
GRANT SELECT ON notification_logs TO authenticated;

-- Create view for notification summary
CREATE OR REPLACE VIEW notification_summary AS
SELECT 
  n.user_id,
  n.company_id,
  COUNT(*) FILTER (WHERE NOT n.is_read) as unread_count,
  COUNT(*) FILTER (WHERE n.priority = 'urgent' AND NOT n.is_read) as urgent_count,
  COUNT(*) FILTER (WHERE n.created_at > CURRENT_TIMESTAMP - INTERVAL '24 hours') as today_count,
  MAX(n.created_at) as last_notification_at
FROM notifications n
WHERE n.expires_at IS NULL OR n.expires_at > CURRENT_TIMESTAMP
GROUP BY n.user_id, n.company_id;

GRANT SELECT ON notification_summary TO authenticated;

COMMENT ON TABLE notification_templates IS 'Stores notification templates for different types of notifications';
COMMENT ON TABLE notifications IS 'Stores all notifications sent to users';
COMMENT ON TABLE notification_preferences IS 'Stores user preferences for notification delivery';
COMMENT ON TABLE notification_subscriptions IS 'Stores push notification subscriptions';
COMMENT ON TABLE notification_logs IS 'Audit trail for notification events';
