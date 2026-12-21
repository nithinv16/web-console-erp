-- OCR Email Integration Migration
-- Task: 21.10 - Implement email integration
-- Requirements: 22.9

-- Table to store email processing records
CREATE TABLE IF NOT EXISTS ocr_email_processing (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email_id TEXT NOT NULL UNIQUE,
  from_email TEXT NOT NULL,
  subject TEXT,
  received_at TIMESTAMPTZ NOT NULL,
  total_attachments INTEGER NOT NULL DEFAULT 0,
  processed_attachments INTEGER NOT NULL DEFAULT 0,
  invoices_extracted INTEGER NOT NULL DEFAULT 0,
  processing_status TEXT NOT NULL CHECK (processing_status IN ('success', 'partial', 'failed', 'no_invoices')),
  batch_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table to store individual attachment processing results
CREATE TABLE IF NOT EXISTS ocr_email_attachments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email_processing_id UUID NOT NULL REFERENCES ocr_email_processing(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  is_invoice BOOLEAN NOT NULL DEFAULT FALSE,
  error_message TEXT,
  
  -- Extracted invoice data
  vendor_name TEXT,
  vendor_gstin TEXT,
  invoice_number TEXT,
  invoice_date DATE,
  total_amount DECIMAL(15, 2),
  confidence_score DECIMAL(5, 4),
  needs_review BOOLEAN NOT NULL DEFAULT FALSE,
  
  -- Metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_ocr_email_processing_from_email ON ocr_email_processing(from_email);
CREATE INDEX IF NOT EXISTS idx_ocr_email_processing_received_at ON ocr_email_processing(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_ocr_email_processing_status ON ocr_email_processing(processing_status);
CREATE INDEX IF NOT EXISTS idx_ocr_email_processing_batch_id ON ocr_email_processing(batch_id);

CREATE INDEX IF NOT EXISTS idx_ocr_email_attachments_email_id ON ocr_email_attachments(email_processing_id);
CREATE INDEX IF NOT EXISTS idx_ocr_email_attachments_is_invoice ON ocr_email_attachments(is_invoice);
CREATE INDEX IF NOT EXISTS idx_ocr_email_attachments_needs_review ON ocr_email_attachments(needs_review);
CREATE INDEX IF NOT EXISTS idx_ocr_email_attachments_vendor_gstin ON ocr_email_attachments(vendor_gstin);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_ocr_email_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_ocr_email_processing_updated_at
  BEFORE UPDATE ON ocr_email_processing
  FOR EACH ROW
  EXECUTE FUNCTION update_ocr_email_updated_at();

CREATE TRIGGER update_ocr_email_attachments_updated_at
  BEFORE UPDATE ON ocr_email_attachments
  FOR EACH ROW
  EXECUTE FUNCTION update_ocr_email_updated_at();

-- Row Level Security (RLS)
ALTER TABLE ocr_email_processing ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocr_email_attachments ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Allow authenticated users to view email processing records
CREATE POLICY "Users can view email processing records"
  ON ocr_email_processing
  FOR SELECT
  TO authenticated
  -- No owner column exists: these rows come from a shared inbox. Readable by the service
  -- role only until an owner (seller_id) is added.
  USING (false);

-- Allow authenticated users to view attachment records
CREATE POLICY "Users can view attachment records"
  ON ocr_email_attachments
  FOR SELECT
  TO authenticated
  USING (false);

-- Allow service role to insert/update email processing records
CREATE POLICY "Service role can manage email processing"
  ON ocr_email_processing
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role can manage attachments"
  ON ocr_email_attachments
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Comments
COMMENT ON TABLE ocr_email_processing IS 'Stores records of emails processed for invoice OCR';
COMMENT ON TABLE ocr_email_attachments IS 'Stores individual attachment processing results from emails';

COMMENT ON COLUMN ocr_email_processing.email_id IS 'Unique identifier from email provider';
COMMENT ON COLUMN ocr_email_processing.from_email IS 'Sender email address';
COMMENT ON COLUMN ocr_email_processing.processing_status IS 'Overall processing status: success, partial, failed, no_invoices';
COMMENT ON COLUMN ocr_email_processing.batch_id IS 'Reference to OCR batch processing job';

COMMENT ON COLUMN ocr_email_attachments.needs_review IS 'Whether the extracted data needs manual review';
COMMENT ON COLUMN ocr_email_attachments.confidence_score IS 'Overall confidence score from OCR (0-1)';
