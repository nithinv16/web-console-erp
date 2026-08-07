-- E-Invoice and E-Waybill Migration
-- Requirements: 7.1-7.10

-- Add e-invoice fields to invoices table
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS einvoice_irn TEXT,
ADD COLUMN IF NOT EXISTS einvoice_ack_no TEXT,
ADD COLUMN IF NOT EXISTS einvoice_ack_date TEXT,
ADD COLUMN IF NOT EXISTS einvoice_qr_code TEXT,
ADD COLUMN IF NOT EXISTS einvoice_signed_invoice TEXT,
ADD COLUMN IF NOT EXISTS einvoice_generated_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS einvoice_cancelled_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS einvoice_cancel_reason TEXT;

-- Add e-waybill fields to invoices table
ALTER TABLE invoices
ADD COLUMN IF NOT EXISTS ewaybill_no TEXT,
ADD COLUMN IF NOT EXISTS ewaybill_date TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS ewaybill_valid_upto TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS ewaybill_vehicle_no TEXT,
ADD COLUMN IF NOT EXISTS ewaybill_transporter_id TEXT,
ADD COLUMN IF NOT EXISTS ewaybill_transporter_name TEXT,
ADD COLUMN IF NOT EXISTS ewaybill_distance INTEGER,
ADD COLUMN IF NOT EXISTS ewaybill_part_b_updated_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS ewaybill_cancelled_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS ewaybill_cancel_reason TEXT;

-- Create e-invoice generation errors table
CREATE TABLE IF NOT EXISTS einvoice_generation_errors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  error_code TEXT NOT NULL,
  error_message TEXT NOT NULL,
  error_details TEXT,
  retry_count INTEGER DEFAULT 0,
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create e-invoice generation log table
CREATE TABLE IF NOT EXISTS einvoice_generation_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  irn TEXT,
  ack_no TEXT,
  ack_date TEXT,
  time_taken_ms INTEGER,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create e-waybill generation errors table
CREATE TABLE IF NOT EXISTS ewaybill_generation_errors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  error_code TEXT NOT NULL,
  error_message TEXT NOT NULL,
  error_details TEXT,
  retry_count INTEGER DEFAULT 0,
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create e-waybill generation log table
CREATE TABLE IF NOT EXISTS ewaybill_generation_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  ewaybill_no TEXT,
  time_taken_ms INTEGER,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create e-waybill part-B updates table
CREATE TABLE IF NOT EXISTS ewaybill_part_b_updates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  ewaybill_no TEXT NOT NULL,
  vehicle_no TEXT NOT NULL,
  transporter_id TEXT,
  transporter_name TEXT,
  update_reason TEXT,
  gps_location TEXT,
  updated_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create e-waybill alerts table
CREATE TABLE IF NOT EXISTS ewaybill_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  ewaybill_no TEXT NOT NULL,
  alert_type TEXT NOT NULL CHECK (alert_type IN ('expiring_soon', 'expired', 'part_b_required')),
  message TEXT NOT NULL,
  hours_remaining NUMERIC,
  valid_upto TIMESTAMPTZ NOT NULL,
  acknowledged BOOLEAN DEFAULT FALSE,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create e-invoice and e-waybill register view
CREATE OR REPLACE VIEW einvoice_ewaybill_register AS
SELECT 
  i.id,
  i.invoice_number,
  i.invoice_date,
  i.customer_name,
  i.customer_gstin,
  i.total_amount,
  i.einvoice_irn,
  i.einvoice_ack_no,
  i.einvoice_ack_date,
  i.einvoice_generated_at,
  i.einvoice_cancelled_at,
  i.ewaybill_no,
  i.ewaybill_date,
  i.ewaybill_valid_upto,
  i.ewaybill_vehicle_no,
  i.ewaybill_transporter_name,
  i.ewaybill_distance,
  i.ewaybill_cancelled_at,
  CASE 
    WHEN i.einvoice_cancelled_at IS NOT NULL THEN 'Cancelled'
    WHEN i.einvoice_irn IS NOT NULL THEN 'Generated'
    ELSE 'Pending'
  END as einvoice_status,
  CASE 
    WHEN i.ewaybill_cancelled_at IS NOT NULL THEN 'Cancelled'
    WHEN i.ewaybill_no IS NOT NULL AND i.ewaybill_valid_upto < NOW() THEN 'Expired'
    WHEN i.ewaybill_no IS NOT NULL THEN 'Active'
    ELSE 'Pending'
  END as ewaybill_status
FROM invoices i
WHERE i.customer_type = 'B2B'
ORDER BY i.invoice_date DESC;

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_invoices_einvoice_irn ON invoices(einvoice_irn) WHERE einvoice_irn IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_ewaybill_no ON invoices(ewaybill_no) WHERE ewaybill_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_einvoice_errors_invoice_id ON einvoice_generation_errors(invoice_id);
CREATE INDEX IF NOT EXISTS idx_einvoice_errors_resolved ON einvoice_generation_errors(resolved_at) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ewaybill_errors_invoice_id ON ewaybill_generation_errors(invoice_id);
CREATE INDEX IF NOT EXISTS idx_ewaybill_errors_resolved ON ewaybill_generation_errors(resolved_at) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ewaybill_part_b_ewaybill_no ON ewaybill_part_b_updates(ewaybill_no);
CREATE INDEX IF NOT EXISTS idx_ewaybill_valid_upto ON invoices(ewaybill_valid_upto) WHERE ewaybill_valid_upto IS NOT NULL;

-- Create function to check e-waybill expiry
CREATE OR REPLACE FUNCTION check_ewaybill_expiry()
RETURNS TABLE (
  invoice_id UUID,
  invoice_number TEXT,
  ewaybill_no TEXT,
  valid_upto TIMESTAMPTZ,
  hours_remaining NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.id,
    i.invoice_number,
    i.ewaybill_no,
    i.ewaybill_valid_upto,
    EXTRACT(EPOCH FROM (i.ewaybill_valid_upto - NOW())) / 3600 as hours_remaining
  FROM invoices i
  WHERE i.ewaybill_no IS NOT NULL
    AND i.ewaybill_valid_upto IS NOT NULL
    AND i.ewaybill_cancelled_at IS NULL
    AND i.ewaybill_valid_upto > NOW()
    AND i.ewaybill_valid_upto < NOW() + INTERVAL '12 hours'
  ORDER BY i.ewaybill_valid_upto ASC;
END;
$$ LANGUAGE plpgsql;

-- Create function to get e-invoice statistics
CREATE OR REPLACE FUNCTION get_einvoice_statistics(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  total_invoices BIGINT,
  einvoices_generated BIGINT,
  einvoices_pending BIGINT,
  einvoices_cancelled BIGINT,
  generation_success_rate NUMERIC,
  avg_generation_time_ms NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_invoices,
    COUNT(i.einvoice_irn) as einvoices_generated,
    COUNT(*) FILTER (WHERE i.einvoice_irn IS NULL AND i.total_amount >= 1000000) as einvoices_pending,
    COUNT(*) FILTER (WHERE i.einvoice_cancelled_at IS NOT NULL) as einvoices_cancelled,
    ROUND(COUNT(i.einvoice_irn)::NUMERIC / NULLIF(COUNT(*), 0) * 100, 2) as generation_success_rate,
    ROUND(AVG(l.time_taken_ms), 0) as avg_generation_time_ms
  FROM invoices i
  LEFT JOIN einvoice_generation_log l ON i.id = l.invoice_id AND l.status = 'success'
  WHERE i.customer_type = 'B2B'
    AND (p_start_date IS NULL OR i.invoice_date >= p_start_date)
    AND (p_end_date IS NULL OR i.invoice_date <= p_end_date);
END;
$$ LANGUAGE plpgsql;

-- Create function to get e-waybill statistics
CREATE OR REPLACE FUNCTION get_ewaybill_statistics(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  total_invoices BIGINT,
  ewaybills_generated BIGINT,
  ewaybills_pending BIGINT,
  ewaybills_active BIGINT,
  ewaybills_expired BIGINT,
  ewaybills_cancelled BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_invoices,
    COUNT(i.ewaybill_no) as ewaybills_generated,
    COUNT(*) FILTER (WHERE i.ewaybill_no IS NULL AND i.total_amount >= 50000) as ewaybills_pending,
    COUNT(*) FILTER (WHERE i.ewaybill_no IS NOT NULL AND i.ewaybill_valid_upto > NOW() AND i.ewaybill_cancelled_at IS NULL) as ewaybills_active,
    COUNT(*) FILTER (WHERE i.ewaybill_no IS NOT NULL AND i.ewaybill_valid_upto <= NOW() AND i.ewaybill_cancelled_at IS NULL) as ewaybills_expired,
    COUNT(*) FILTER (WHERE i.ewaybill_cancelled_at IS NOT NULL) as ewaybills_cancelled
  FROM invoices i
  WHERE i.customer_type = 'B2B'
    AND (p_start_date IS NULL OR i.invoice_date >= p_start_date)
    AND (p_end_date IS NULL OR i.invoice_date <= p_end_date);
END;
$$ LANGUAGE plpgsql;

-- Enable RLS on new tables
ALTER TABLE einvoice_generation_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE einvoice_generation_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE ewaybill_generation_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE ewaybill_generation_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE ewaybill_part_b_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE ewaybill_alerts ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for einvoice_generation_errors
CREATE POLICY "Users can view their company's e-invoice errors"
  ON einvoice_generation_errors FOR SELECT
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can insert e-invoice errors for their company"
  ON einvoice_generation_errors FOR INSERT
  WITH CHECK (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update their company's e-invoice errors"
  ON einvoice_generation_errors FOR UPDATE
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Create RLS policies for einvoice_generation_log
CREATE POLICY "Users can view their company's e-invoice log"
  ON einvoice_generation_log FOR SELECT
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can insert e-invoice log for their company"
  ON einvoice_generation_log FOR INSERT
  WITH CHECK (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Create RLS policies for ewaybill_generation_errors
CREATE POLICY "Users can view their company's e-waybill errors"
  ON ewaybill_generation_errors FOR SELECT
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can insert e-waybill errors for their company"
  ON ewaybill_generation_errors FOR INSERT
  WITH CHECK (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update their company's e-waybill errors"
  ON ewaybill_generation_errors FOR UPDATE
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Create RLS policies for ewaybill_generation_log
CREATE POLICY "Users can view their company's e-waybill log"
  ON ewaybill_generation_log FOR SELECT
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can insert e-waybill log for their company"
  ON ewaybill_generation_log FOR INSERT
  WITH CHECK (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Create RLS policies for ewaybill_part_b_updates
CREATE POLICY "Users can view their company's e-waybill Part-B updates"
  ON ewaybill_part_b_updates FOR SELECT
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can insert e-waybill Part-B updates for their company"
  ON ewaybill_part_b_updates FOR INSERT
  WITH CHECK (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Create RLS policies for ewaybill_alerts
CREATE POLICY "Users can view their company's e-waybill alerts"
  ON ewaybill_alerts FOR SELECT
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can insert e-waybill alerts for their company"
  ON ewaybill_alerts FOR INSERT
  WITH CHECK (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY "Users can update their company's e-waybill alerts"
  ON ewaybill_alerts FOR UPDATE
  USING (
    invoice_id IN (
      SELECT id FROM invoices WHERE company_id = (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Add comments
COMMENT ON TABLE einvoice_generation_errors IS 'Stores e-invoice generation errors for retry and tracking';
COMMENT ON TABLE einvoice_generation_log IS 'Audit log for all e-invoice generation attempts';
COMMENT ON TABLE ewaybill_generation_errors IS 'Stores e-waybill generation errors for retry and tracking';
COMMENT ON TABLE ewaybill_generation_log IS 'Audit log for all e-waybill generation attempts';
COMMENT ON TABLE ewaybill_part_b_updates IS 'Tracks Part-B updates for e-waybills (vehicle changes during transit)';
COMMENT ON TABLE ewaybill_alerts IS 'Stores alerts for expiring e-waybills and other e-waybill events';
COMMENT ON VIEW einvoice_ewaybill_register IS 'Consolidated view of e-invoices and e-waybills for audit and reporting';
COMMENT ON FUNCTION check_ewaybill_expiry() IS 'Returns e-waybills expiring within 12 hours';
COMMENT ON FUNCTION get_einvoice_statistics(DATE, DATE) IS 'Returns e-invoice generation statistics for a date range';
COMMENT ON FUNCTION get_ewaybill_statistics(DATE, DATE) IS 'Returns e-waybill generation statistics for a date range';
