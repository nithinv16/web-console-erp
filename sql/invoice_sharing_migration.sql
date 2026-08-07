-- Invoice Sharing via WhatsApp Migration
-- Requirements: 15.2

-- Create invoice_sharing_log table
CREATE TABLE IF NOT EXISTS invoice_sharing_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  whatsapp_message_id TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  payment_link TEXT,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'read', 'failed')),
  shared_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  
  CONSTRAINT invoice_sharing_log_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  CONSTRAINT invoice_sharing_log_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES customers(id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_invoice_sharing_log_invoice_id ON invoice_sharing_log(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_sharing_log_customer_id ON invoice_sharing_log(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoice_sharing_log_message_id ON invoice_sharing_log(whatsapp_message_id);
CREATE INDEX IF NOT EXISTS idx_invoice_sharing_log_status ON invoice_sharing_log(status);
CREATE INDEX IF NOT EXISTS idx_invoice_sharing_log_shared_at ON invoice_sharing_log(shared_at DESC);

-- Create payment_links table if not exists
CREATE TABLE IF NOT EXISTS payment_links (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  link_url TEXT NOT NULL,
  amount DECIMAL(15, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired', 'cancelled')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  
  CONSTRAINT payment_links_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices(id)
);

-- Create indexes for payment_links
CREATE INDEX IF NOT EXISTS idx_payment_links_invoice_id ON payment_links(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_links_status ON payment_links(status);
CREATE INDEX IF NOT EXISTS idx_payment_links_expires_at ON payment_links(expires_at);

-- Enable RLS
ALTER TABLE invoice_sharing_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_links ENABLE ROW LEVEL SECURITY;

-- RLS Policies for invoice_sharing_log
CREATE POLICY "Users can view invoice sharing log for their company"
  ON invoice_sharing_log FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_company_roles
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert invoice sharing log for their company"
  ON invoice_sharing_log FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_company_roles
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update invoice sharing log for their company"
  ON invoice_sharing_log FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_roles
      WHERE user_id = auth.uid()
    )
  );

-- RLS Policies for payment_links
CREATE POLICY "Users can view payment links for their company"
  ON payment_links FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM user_company_roles
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert payment links for their company"
  ON payment_links FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM user_company_roles
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update payment links for their company"
  ON payment_links FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM user_company_roles
      WHERE user_id = auth.uid()
    )
  );

-- Function to auto-expire payment links
CREATE OR REPLACE FUNCTION expire_payment_links()
RETURNS void AS $$
BEGIN
  UPDATE payment_links
  SET status = 'expired',
      updated_at = NOW()
  WHERE status = 'active'
    AND expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_invoice_sharing_log_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER invoice_sharing_log_updated_at
  BEFORE UPDATE ON invoice_sharing_log
  FOR EACH ROW
  EXECUTE FUNCTION update_invoice_sharing_log_updated_at();

CREATE TRIGGER payment_links_updated_at
  BEFORE UPDATE ON payment_links
  FOR EACH ROW
  EXECUTE FUNCTION update_invoice_sharing_log_updated_at();

-- Comments
COMMENT ON TABLE invoice_sharing_log IS 'Tracks invoice sharing via WhatsApp with delivery status';
COMMENT ON TABLE payment_links IS 'Stores payment links for invoices with expiry tracking';
COMMENT ON COLUMN invoice_sharing_log.status IS 'Message delivery status: sent, delivered, read, failed';
COMMENT ON COLUMN payment_links.status IS 'Payment link status: active, used, expired, cancelled';
