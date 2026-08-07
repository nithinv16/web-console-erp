-- =====================================================
-- B2C Invoice Workflow Migration
-- Adds tables and fields for B2C invoice management
-- =====================================================

-- B2C Invoice Metadata table
CREATE TABLE IF NOT EXISTS b2c_invoice_metadata (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  customer_gstin VARCHAR(15), -- Optional for B2C
  simplified_format BOOLEAN DEFAULT true,
  payment_method VARCHAR(20) CHECK (payment_method IN ('cash', 'upi', 'card', 'credit')),
  receipt_generated BOOLEAN DEFAULT false,
  receipt_number VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(invoice_id)
);

-- B2C Payment Records table
CREATE TABLE IF NOT EXISTS b2c_payment_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  payment_method VARCHAR(20) CHECK (payment_method IN ('cash', 'upi', 'card')) NOT NULL,
  payment_amount DECIMAL(15,2) NOT NULL CHECK (payment_amount > 0),
  payment_reference VARCHAR(255), -- UPI transaction ID, card reference, etc.
  payment_date DATE NOT NULL,
  recorded_by UUID NOT NULL REFERENCES auth.users(id),
  receipt_number VARCHAR(50) NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(receipt_number)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_b2c_metadata_invoice ON b2c_invoice_metadata(invoice_id);
CREATE INDEX IF NOT EXISTS idx_b2c_metadata_payment_method ON b2c_invoice_metadata(payment_method);
CREATE INDEX IF NOT EXISTS idx_b2c_metadata_receipt_number ON b2c_invoice_metadata(receipt_number);
CREATE INDEX IF NOT EXISTS idx_b2c_payment_records_invoice ON b2c_payment_records(invoice_id);
CREATE INDEX IF NOT EXISTS idx_b2c_payment_records_payment_date ON b2c_payment_records(payment_date);
CREATE INDEX IF NOT EXISTS idx_b2c_payment_records_receipt_number ON b2c_payment_records(receipt_number);
CREATE INDEX IF NOT EXISTS idx_b2c_payment_records_payment_method ON b2c_payment_records(payment_method);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_b2c_metadata_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for b2c_invoice_metadata
DROP TRIGGER IF EXISTS trigger_update_b2c_metadata_updated_at ON b2c_invoice_metadata;
CREATE TRIGGER trigger_update_b2c_metadata_updated_at
  BEFORE UPDATE ON b2c_invoice_metadata
  FOR EACH ROW
  EXECUTE FUNCTION update_b2c_metadata_updated_at();

-- RLS Policies for b2c_invoice_metadata
ALTER TABLE b2c_invoice_metadata ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view B2C metadata for invoices in their company
CREATE POLICY b2c_metadata_select_policy ON b2c_invoice_metadata
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2c_invoice_metadata.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can insert B2C metadata for invoices in their company
CREATE POLICY b2c_metadata_insert_policy ON b2c_invoice_metadata
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2c_invoice_metadata.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can update B2C metadata for invoices in their company
CREATE POLICY b2c_metadata_update_policy ON b2c_invoice_metadata
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2c_invoice_metadata.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- RLS Policies for b2c_payment_records
ALTER TABLE b2c_payment_records ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view payment records for invoices in their company
CREATE POLICY b2c_payment_records_select_policy ON b2c_payment_records
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2c_payment_records.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can insert payment records for invoices in their company
CREATE POLICY b2c_payment_records_insert_policy ON b2c_payment_records
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2c_payment_records.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Policy: Users can update payment records for invoices in their company
CREATE POLICY b2c_payment_records_update_policy ON b2c_payment_records
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM invoices
      WHERE invoices.id = b2c_payment_records.invoice_id
      AND invoices.company_id IN (
        SELECT company_id FROM user_companies
        WHERE user_id = auth.uid()
      )
    )
  );

-- Comments for documentation
COMMENT ON TABLE b2c_invoice_metadata IS 'Stores B2C-specific invoice metadata including optional GSTIN, payment method, and receipt tracking';
COMMENT ON TABLE b2c_payment_records IS 'Tracks instant payments (cash/UPI/card) for B2C invoices with automatic receipt generation';
COMMENT ON COLUMN b2c_invoice_metadata.customer_gstin IS 'Optional customer GSTIN (15-character format) for B2C invoices';
COMMENT ON COLUMN b2c_invoice_metadata.simplified_format IS 'Indicates if invoice uses simplified B2C format (default: true)';
COMMENT ON COLUMN b2c_invoice_metadata.payment_method IS 'Payment method: cash, upi, card, or credit';
COMMENT ON COLUMN b2c_payment_records.payment_reference IS 'UPI transaction ID, card reference number, or other payment identifier';
COMMENT ON COLUMN b2c_payment_records.receipt_number IS 'Unique receipt number in format RCP-YYYY-NNNN';
