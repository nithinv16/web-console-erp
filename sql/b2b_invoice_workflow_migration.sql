-- =====================================================
-- B2B Invoice Workflow Migration
-- Adds tables and fields for B2B invoice management
-- =====================================================

-- B2B Invoice Metadata table
CREATE TABLE IF NOT EXISTS b2b_invoice_metadata (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  customer_gstin VARCHAR(15) NOT NULL,
  place_of_supply VARCHAR(2) NOT NULL, -- State code
  interest_rate DECIMAL(5,2) DEFAULT 18.00, -- Annual interest rate
  reminder_sent_count INTEGER DEFAULT 0,
  last_reminder_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(invoice_id)
);

-- Payment Reminders table
CREATE TABLE IF NOT EXISTS payment_reminders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  reminder_type VARCHAR(20) CHECK (reminder_type IN ('initial', '3_days', '1_day', 'overdue')),
  sent_date TIMESTAMP WITH TIME ZONE NOT NULL,
  sent_via VARCHAR(20) CHECK (sent_via IN ('email', 'sms', 'whatsapp')),
  status VARCHAR(20) CHECK (status IN ('sent', 'failed', 'pending')) DEFAULT 'pending',
  recipient_email VARCHAR(255),
  recipient_phone VARCHAR(20),
  message_content TEXT,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_b2b_metadata_invoice ON b2b_invoice_metadata(invoice_id);
CREATE INDEX IF NOT EXISTS idx_b2b_metadata_gstin ON b2b_invoice_metadata(customer_gstin);
CREATE INDEX IF NOT EXISTS idx_payment_reminders_invoice ON payment_reminders(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_reminders_sent_date ON payment_reminders(sent_date);
CREATE INDEX IF NOT EXISTS idx_payment_reminders_status ON payment_reminders(status);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_b2b_metadata_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for b2b_invoice_metadata
DROP TRIGGER IF EXISTS trigger_update_b2b_metadata_updated_at ON b2b_invoice_metadata;
CREATE TRIGGER trigger_update_b2b_metadata_updated_at
  BEFORE UPDATE ON b2b_invoice_metadata
  FOR EACH ROW
  EXECUTE FUNCTION update_b2b_metadata_updated_at();

-- RLS Policies for b2b_invoice_metadata
ALTER TABLE b2b_invoice_metadata ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view B2B metadata for invoices in their company
CREATE POLICY b2b_metadata_select_policy ON b2b_invoice_metadata
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2b_invoice_metadata.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can insert B2B metadata for invoices in their company
CREATE POLICY b2b_metadata_insert_policy ON b2b_invoice_metadata
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2b_invoice_metadata.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can update B2B metadata for invoices in their company
CREATE POLICY b2b_metadata_update_policy ON b2b_invoice_metadata
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2b_invoice_metadata.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- RLS Policies for payment_reminders
ALTER TABLE payment_reminders ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view payment reminders for invoices in their company
CREATE POLICY payment_reminders_select_policy ON payment_reminders
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = payment_reminders.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can insert payment reminders for invoices in their company
CREATE POLICY payment_reminders_insert_policy ON payment_reminders
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = payment_reminders.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can update payment reminders for invoices in their company
CREATE POLICY payment_reminders_update_policy ON payment_reminders
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = payment_reminders.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Comments for documentation
COMMENT ON TABLE b2b_invoice_metadata IS 'Stores B2B-specific invoice metadata including GSTIN, place of supply, and reminder tracking';
COMMENT ON TABLE payment_reminders IS 'Tracks automated payment reminders sent for invoices';
COMMENT ON COLUMN b2b_invoice_metadata.customer_gstin IS 'Customer GSTIN (15-character format)';
COMMENT ON COLUMN b2b_invoice_metadata.place_of_supply IS 'State code (2 digits) for tax calculation';
COMMENT ON COLUMN b2b_invoice_metadata.interest_rate IS 'Annual interest rate for overdue amounts (default 18%)';
COMMENT ON COLUMN payment_reminders.reminder_type IS 'Type of reminder: initial (7 days before), 3_days, 1_day, or overdue';
