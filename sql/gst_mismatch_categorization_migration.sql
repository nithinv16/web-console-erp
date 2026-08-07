-- GST Mismatch Categorization Migration
-- Task: 22.6 - Categorize GST mismatches
-- Requirements: 23.6
--
-- This migration creates tables for storing categorized GST mismatches
-- with detailed categorization, resolution tracking, and audit trail.

-- =====================================================
-- CATEGORIZED MISMATCHES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS gst_categorized_mismatches (
  id TEXT PRIMARY KEY,
  reconciliation_id UUID REFERENCES gst_reconciliation_results(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tax_period TEXT NOT NULL,
  
  -- Categorization
  category TEXT NOT NULL CHECK (category IN (
    'missing_invoice',
    'extra_invoice',
    'rate_difference',
    'amount_difference',
    'taxable_value_diff',
    'tax_amount_diff',
    'date_difference',
    'gstin_mismatch',
    'hsn_mismatch',
    'duplicate_entry',
    'cancelled_invoice',
    'reverse_charge_diff',
    'place_of_supply_diff',
    'itc_eligibility_diff',
    'multiple_issues'
  )),
  subcategories TEXT[] DEFAULT '{}',
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low', 'info')),
  
  -- Source references
  gstr_entry_id TEXT,
  purchase_invoice_id UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
  
  -- Mismatch details
  details JSONB NOT NULL DEFAULT '[]',
  total_difference DECIMAL(15, 2) NOT NULL DEFAULT 0,
  itc_impact DECIMAL(15, 2) NOT NULL DEFAULT 0,
  suggested_actions JSONB NOT NULL DEFAULT '[]',
  
  -- Resolution tracking
  resolution_status TEXT NOT NULL DEFAULT 'pending' CHECK (resolution_status IN (
    'pending', 'in_progress', 'resolved', 'accepted', 'rejected'
  )),
  resolution_notes TEXT,
  resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  
  -- Metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_gst_mismatches_company_period 
  ON gst_categorized_mismatches(company_id, tax_period);

CREATE INDEX IF NOT EXISTS idx_gst_mismatches_category 
  ON gst_categorized_mismatches(category);

CREATE INDEX IF NOT EXISTS idx_gst_mismatches_severity 
  ON gst_categorized_mismatches(severity);

CREATE INDEX IF NOT EXISTS idx_gst_mismatches_status 
  ON gst_categorized_mismatches(resolution_status);

CREATE INDEX IF NOT EXISTS idx_gst_mismatches_reconciliation 
  ON gst_categorized_mismatches(reconciliation_id);

CREATE INDEX IF NOT EXISTS idx_gst_mismatches_amount 
  ON gst_categorized_mismatches(total_difference DESC);

-- =====================================================
-- MISMATCH RESOLUTION HISTORY TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS gst_mismatch_resolutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mismatch_id TEXT NOT NULL REFERENCES gst_categorized_mismatches(id) ON DELETE CASCADE,
  
  -- Resolution details
  status TEXT NOT NULL CHECK (status IN (
    'pending', 'in_progress', 'resolved', 'accepted', 'rejected'
  )),
  notes TEXT,
  resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  
  -- Audit
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mismatch_resolutions_mismatch 
  ON gst_mismatch_resolutions(mismatch_id);

-- =====================================================
-- MISMATCH SUMMARY VIEW
-- =====================================================

CREATE OR REPLACE VIEW gst_mismatch_summary AS
SELECT 
  company_id,
  tax_period,
  COUNT(*) as total_mismatches,
  COUNT(*) FILTER (WHERE category = 'missing_invoice') as missing_invoices,
  COUNT(*) FILTER (WHERE category = 'extra_invoice') as extra_invoices,
  COUNT(*) FILTER (WHERE category = 'rate_difference') as rate_differences,
  COUNT(*) FILTER (WHERE category = 'amount_difference') as amount_differences,
  COUNT(*) FILTER (WHERE category = 'duplicate_entry') as duplicates,
  COUNT(*) FILTER (WHERE severity = 'critical') as critical_count,
  COUNT(*) FILTER (WHERE severity = 'high') as high_count,
  COUNT(*) FILTER (WHERE severity = 'medium') as medium_count,
  COUNT(*) FILTER (WHERE severity = 'low') as low_count,
  COUNT(*) FILTER (WHERE resolution_status = 'pending') as pending_count,
  COUNT(*) FILTER (WHERE resolution_status = 'resolved') as resolved_count,
  SUM(total_difference) as total_amount_difference,
  SUM(itc_impact) as total_itc_impact,
  SUM(ABS(itc_impact)) FILTER (WHERE itc_impact < 0) as excess_itc_claimed,
  SUM(itc_impact) FILTER (WHERE itc_impact > 0) as unclaimed_itc
FROM gst_categorized_mismatches
GROUP BY company_id, tax_period;

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to get mismatch statistics by category
CREATE OR REPLACE FUNCTION get_mismatch_stats_by_category(
  p_company_id UUID,
  p_tax_period TEXT DEFAULT NULL
)
RETURNS TABLE (
  category TEXT,
  count BIGINT,
  total_difference DECIMAL,
  itc_impact DECIMAL,
  critical_count BIGINT,
  pending_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    m.category,
    COUNT(*)::BIGINT as count,
    COALESCE(SUM(m.total_difference), 0) as total_difference,
    COALESCE(SUM(m.itc_impact), 0) as itc_impact,
    COUNT(*) FILTER (WHERE m.severity = 'critical')::BIGINT as critical_count,
    COUNT(*) FILTER (WHERE m.resolution_status = 'pending')::BIGINT as pending_count
  FROM gst_categorized_mismatches m
  WHERE m.company_id = p_company_id
    AND (p_tax_period IS NULL OR m.tax_period = p_tax_period)
  GROUP BY m.category
  ORDER BY count DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get high-priority mismatches requiring immediate action
CREATE OR REPLACE FUNCTION get_priority_mismatches(
  p_company_id UUID,
  p_limit INT DEFAULT 10
)
RETURNS SETOF gst_categorized_mismatches AS $$
BEGIN
  RETURN QUERY
  SELECT *
  FROM gst_categorized_mismatches
  WHERE company_id = p_company_id
    AND resolution_status = 'pending'
    AND severity IN ('critical', 'high')
  ORDER BY 
    CASE severity 
      WHEN 'critical' THEN 1 
      WHEN 'high' THEN 2 
      ELSE 3 
    END,
    total_difference DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to auto-resolve minor mismatches
CREATE OR REPLACE FUNCTION auto_resolve_minor_mismatches(
  p_company_id UUID,
  p_tax_period TEXT,
  p_threshold DECIMAL DEFAULT 10
)
RETURNS INT AS $$
DECLARE
  resolved_count INT;
BEGIN
  UPDATE gst_categorized_mismatches
  SET 
    resolution_status = 'accepted',
    resolution_notes = 'Auto-accepted: Amount within tolerance threshold',
    resolved_at = NOW()
  WHERE company_id = p_company_id
    AND tax_period = p_tax_period
    AND resolution_status = 'pending'
    AND severity IN ('low', 'info')
    AND ABS(total_difference) <= p_threshold;
  
  GET DIAGNOSTICS resolved_count = ROW_COUNT;
  RETURN resolved_count;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_mismatch_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_mismatch_timestamp
  BEFORE UPDATE ON gst_categorized_mismatches
  FOR EACH ROW
  EXECUTE FUNCTION update_mismatch_timestamp();

-- Trigger to log resolution changes
CREATE OR REPLACE FUNCTION log_mismatch_resolution()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.resolution_status IS DISTINCT FROM NEW.resolution_status THEN
    INSERT INTO gst_mismatch_resolutions (
      mismatch_id,
      status,
      notes,
      resolved_by,
      resolved_at
    ) VALUES (
      NEW.id,
      NEW.resolution_status,
      NEW.resolution_notes,
      NEW.resolved_by,
      NEW.resolved_at
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_log_mismatch_resolution
  AFTER UPDATE ON gst_categorized_mismatches
  FOR EACH ROW
  EXECUTE FUNCTION log_mismatch_resolution();

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE gst_categorized_mismatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_mismatch_resolutions ENABLE ROW LEVEL SECURITY;

-- Policy for company-based access
CREATE POLICY gst_mismatches_company_policy ON gst_categorized_mismatches
  FOR ALL
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY gst_resolutions_company_policy ON gst_mismatch_resolutions
  FOR ALL
  USING (
    mismatch_id IN (
      SELECT id FROM gst_categorized_mismatches 
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- =====================================================
-- SAMPLE DATA FOR TESTING
-- =====================================================

-- Note: Uncomment and modify for testing purposes
/*
INSERT INTO gst_categorized_mismatches (
  id, company_id, tax_period, category, severity,
  details, total_difference, itc_impact, suggested_actions
) VALUES 
(
  'test-missing-001',
  '00000000-0000-0000-0000-000000000001',
  '2024-01',
  'missing_invoice',
  'high',
  '[{"field": "invoice", "fieldLabel": "Invoice", "gstrValue": "INV-001", "booksValue": "Not found", "isSignificant": true}]'::jsonb,
  50000,
  9000,
  '[{"action": "create_purchase_entry", "description": "Create purchase entry", "priority": "immediate"}]'::jsonb
),
(
  'test-rate-001',
  '00000000-0000-0000-0000-000000000001',
  '2024-01',
  'rate_difference',
  'medium',
  '[{"field": "taxRate", "fieldLabel": "Tax Rate", "gstrValue": "18%", "booksValue": "12%", "difference": 6}]'::jsonb,
  0,
  3000,
  '[{"action": "verify_hsn_classification", "description": "Verify HSN code", "priority": "immediate"}]'::jsonb
);
*/

COMMENT ON TABLE gst_categorized_mismatches IS 'Stores categorized GST mismatches from GSTR-2A/2B reconciliation';
COMMENT ON TABLE gst_mismatch_resolutions IS 'Audit trail for mismatch resolution status changes';
COMMENT ON VIEW gst_mismatch_summary IS 'Summary view of GST mismatches by company and tax period';
