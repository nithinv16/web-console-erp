-- WhatsApp Business Integration Migration
-- Creates tables for tracking WhatsApp messages and webhooks

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- WhatsApp Messages Table
-- Stores all outgoing WhatsApp messages
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  message_id TEXT UNIQUE NOT NULL, -- WhatsApp message ID
  recipient TEXT NOT NULL, -- Phone number in E.164 format
  message_type TEXT NOT NULL CHECK (message_type IN ('text', 'template', 'document', 'image')),
  content TEXT NOT NULL, -- Message content or template JSON
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'read', 'failed')),
  error_message TEXT,
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  delivered_at TIMESTAMP WITH TIME ZONE,
  read_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  company_id UUID REFERENCES companies(id),
  
  -- Metadata
  metadata JSONB DEFAULT '{}'::jsonb,
  
  -- Indexes
  CONSTRAINT whatsapp_messages_pkey PRIMARY KEY (id)
);

-- Incoming WhatsApp Messages Table
-- Stores all incoming WhatsApp messages from customers
CREATE TABLE IF NOT EXISTS whatsapp_incoming_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  message_id TEXT UNIQUE NOT NULL, -- WhatsApp message ID
  from_number TEXT NOT NULL, -- Sender phone number
  message_type TEXT NOT NULL, -- text, image, document, etc.
  content JSONB NOT NULL, -- Full message payload
  received_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  processed BOOLEAN DEFAULT FALSE,
  processed_at TIMESTAMP WITH TIME ZONE,
  response_sent BOOLEAN DEFAULT FALSE,
  response_message_id TEXT,
  
  -- Customer matching
  customer_id UUID REFERENCES customers(id),
  
  -- Metadata
  metadata JSONB DEFAULT '{}'::jsonb,
  
  CONSTRAINT whatsapp_incoming_messages_pkey PRIMARY KEY (id)
);

-- WhatsApp Templates Table
-- Stores approved message templates
CREATE TABLE IF NOT EXISTS whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  category TEXT NOT NULL CHECK (category IN ('MARKETING', 'UTILITY', 'AUTHENTICATION')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  template_json JSONB NOT NULL,
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  CONSTRAINT whatsapp_templates_pkey PRIMARY KEY (id)
);

-- WhatsApp Configuration Table
-- Stores WhatsApp Business API configuration per company
CREATE TABLE IF NOT EXISTS whatsapp_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID UNIQUE REFERENCES companies(id),
  phone_number_id TEXT NOT NULL,
  business_account_id TEXT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  webhook_url TEXT,
  webhook_verify_token TEXT,
  
  -- Features enabled
  auto_invoice_sharing BOOLEAN DEFAULT FALSE,
  auto_payment_reminders BOOLEAN DEFAULT FALSE,
  auto_order_confirmations BOOLEAN DEFAULT FALSE,
  daily_summary_enabled BOOLEAN DEFAULT FALSE,
  daily_summary_time TIME DEFAULT '09:00:00',
  
  -- Rate limiting
  messages_per_day INTEGER DEFAULT 1000,
  messages_sent_today INTEGER DEFAULT 0,
  last_reset_date DATE DEFAULT CURRENT_DATE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT whatsapp_config_pkey PRIMARY KEY (id)
);

-- WhatsApp Message Queue Table
-- Queue for scheduled or failed messages
CREATE TABLE IF NOT EXISTS whatsapp_message_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipient TEXT NOT NULL,
  message_type TEXT NOT NULL,
  content JSONB NOT NULL,
  scheduled_for TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed')),
  error_message TEXT,
  sent_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id),
  
  CONSTRAINT whatsapp_message_queue_pkey PRIMARY KEY (id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_recipient ON whatsapp_messages(recipient);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_status ON whatsapp_messages(status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_sent_at ON whatsapp_messages(sent_at);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_company_id ON whatsapp_messages(company_id);

CREATE INDEX IF NOT EXISTS idx_whatsapp_incoming_from ON whatsapp_incoming_messages(from_number);
CREATE INDEX IF NOT EXISTS idx_whatsapp_incoming_processed ON whatsapp_incoming_messages(processed);
CREATE INDEX IF NOT EXISTS idx_whatsapp_incoming_received_at ON whatsapp_incoming_messages(received_at);
CREATE INDEX IF NOT EXISTS idx_whatsapp_incoming_customer_id ON whatsapp_incoming_messages(customer_id);

CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_status ON whatsapp_message_queue(status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_scheduled ON whatsapp_message_queue(scheduled_for);
CREATE INDEX IF NOT EXISTS idx_whatsapp_queue_company_id ON whatsapp_message_queue(company_id);

-- Row Level Security (RLS)
ALTER TABLE whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_incoming_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_message_queue ENABLE ROW LEVEL SECURITY;

-- RLS Policies for whatsapp_messages
CREATE POLICY "Users can view their company's WhatsApp messages"
  ON whatsapp_messages FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can insert WhatsApp messages for their company"
  ON whatsapp_messages FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- RLS Policies for whatsapp_incoming_messages
CREATE POLICY "Users can view their company's incoming messages"
  ON whatsapp_incoming_messages FOR SELECT
  USING (
    customer_id IN (
      SELECT id FROM customers WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- RLS Policies for whatsapp_config
CREATE POLICY "Users can view their company's WhatsApp config"
  ON whatsapp_config FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Admins can update their company's WhatsApp config"
  ON whatsapp_config FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles 
      WHERE id = auth.uid() 
      AND role IN ('admin', 'owner')
    )
  );

-- Function to update message status
CREATE OR REPLACE FUNCTION update_whatsapp_message_status()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'delivered' AND OLD.status != 'delivered' THEN
    NEW.delivered_at = NOW();
  END IF;
  
  IF NEW.status = 'read' AND OLD.status != 'read' THEN
    NEW.read_at = NOW();
  END IF;
  
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for message status updates
CREATE TRIGGER update_whatsapp_message_status_trigger
  BEFORE UPDATE ON whatsapp_messages
  FOR EACH ROW
  EXECUTE FUNCTION update_whatsapp_message_status();

-- Function to reset daily message count
CREATE OR REPLACE FUNCTION reset_daily_whatsapp_count()
RETURNS void AS $$
BEGIN
  UPDATE whatsapp_config
  SET messages_sent_today = 0,
      last_reset_date = CURRENT_DATE
  WHERE last_reset_date < CURRENT_DATE;
END;
$$ LANGUAGE plpgsql;

-- Function to increment message count
CREATE OR REPLACE FUNCTION increment_whatsapp_count(p_company_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE whatsapp_config
  SET messages_sent_today = messages_sent_today + 1
  WHERE company_id = p_company_id;
END;
$$ LANGUAGE plpgsql;

-- Comments
COMMENT ON TABLE whatsapp_messages IS 'Stores all outgoing WhatsApp messages with delivery status';
COMMENT ON TABLE whatsapp_incoming_messages IS 'Stores all incoming WhatsApp messages from customers';
COMMENT ON TABLE whatsapp_templates IS 'Stores approved WhatsApp message templates';
COMMENT ON TABLE whatsapp_config IS 'Stores WhatsApp Business API configuration per company';
COMMENT ON TABLE whatsapp_message_queue IS 'Queue for scheduled or failed WhatsApp messages';
