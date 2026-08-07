-- =====================================================
-- GST Reconciliation Migration
-- Task: 22.5 - Implement GST reconciliation
-- Requirements: 23.5
-- =====================================================

-- Table to cache GSTR-2A/2B data fetched from GST portal
CREATE TABLE IF NOT EXISTS gstr_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tax_period DATE NOT NULL,
  gstr_type TEXT NOT NULL CHECK (gstr_type IN ('GSTR2A', 'GSTR2B')),
  entries JSONB NOT NULL DEFAULT '[]',
  fetched_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE,
  source TEXT DEFAULT 'gsp_api',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(company_id, tax_period, gstr_type)
);

-- Table to store reconciliation results
CREATE TABLE IF NOT EXISTS gst_reconciliation_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tax_period DATE NOT NULL,
  gstr_type TEXT NOT NULL CHECK (gstr_type IN ('GSTR2A', 'GSTR2B')),
  
  -- Summary statistics
  summary JSONB NOT NULL DEFAULT '{}',
  matched_count INTEGER DEFAULT 0,
  mismatch_count INTEGER DEFAULT 0,
  unmatched_gstr_count INTEGER DEFAULT 0,
  unmatched_purchases_count INTEGER DEFAULT 0,
  
  -- ITC analysis
  itc_analysis JSONB NOT NULL DEFAULT '{}',
  
  -- Processing metadata
  processing_time_ms INTEGER,
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES profiles(id)
);

-- Table to store individual match records for audit trail
CREATE TABLE IF NOT EXISTS gst_reconciliation_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_id UUID NOT NULL REFERENCES gst_reconciliation_results(id) ON DELETE CASCADE,
  
  -- GSTR entry details
  gstr_supplier_gstin TEXT NOT NULL,
  gstr_supplier_name TEXT,
  gstr_invoice_number TEXT NOT NULL,
  gstr_invoice_date DATE,
  gstr_invoice_value DECIMAL(15, 2),
  gstr_tax_amount DECIMAL(15, 2),

  -- Purchase invoice details
  purchase_invoice_id UUID,
  purchase_invoice_number TEXT,
  purchase_invoice_date DATE,
  purchase_invoice_value DECIMAL(15, 2),
  purchase_tax_amount DECIMAL(15, 2),
  
  -- Match details
  match_status TEXT NOT NULL CHECK (match_status IN ('matched', 'mismatch', 'unmatched_gstr', 'unmatched_purchase')),
  confidence DECIMAL(5, 4),
  match_type TEXT,
  match_factors JSONB,
  auto_matched BOOLEAN DEFAULT false,
  
  -- Mismatch details (if applicable)
  mismatch_type TEXT,
  mismatch_details JSONB,
  suggested_action TEXT,
  priority TEXT CHECK (priority IN ('high', 'medium', 'low')),
  
  -- Resolution tracking
  resolved BOOLEAN DEFAULT false,
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolved_by UUID REFERENCES profiles(id),
  resolution_notes TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Table to track ITC alerts
CREATE TABLE IF NOT EXISTS gst_itc_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  reconciliation_id UUID REFERENCES gst_reconciliation_results(id) ON DELETE SET NULL,
  tax_period DATE NOT NULL,
  
  alert_type TEXT NOT NULL CHECK (alert_type IN ('excess_claim', 'unclaimed', 'ineligible', 'blocked', 'mismatch')),
  message TEXT NOT NULL,
  amount DECIMAL(15, 2) NOT NULL,
  supplier_gstin TEXT,
  invoice_number TEXT,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  
  -- Status tracking
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved', 'ignored')),
  acknowledged_at TIMESTAMP WITH TIME ZONE,
  acknowledged_by UUID REFERENCES profiles(id),
  resolved_at TIMESTAMP WITH TIME ZONE,
  resolved_by UUID REFERENCES profiles(id),
  resolution_notes TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_gstr_cache_company_period 
  ON gstr_cache(company_id, tax_period);

CREATE INDEX IF NOT EXISTS idx_gst_reconciliation_results_company 
  ON gst_reconciliation_results(company_id, tax_period);

CREATE INDEX IF NOT EXISTS idx_gst_reconciliation_matches_reconciliation 
  ON gst_reconciliation_matches(reconciliation_id);

CREATE INDEX IF NOT EXISTS idx_gst_reconciliation_matches_status 
  ON gst_reconciliation_matches(match_status);

CREATE INDEX IF NOT EXISTS idx_gst_itc_alerts_company 
  ON gst_itc_alerts(company_id, tax_period);

CREATE INDEX IF NOT EXISTS idx_gst_itc_alerts_status 
  ON gst_itc_alerts(status) WHERE status = 'open';

-- Enable RLS
ALTER TABLE gstr_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_reconciliation_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_reconciliation_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_itc_alerts ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their company's GSTR cache"
  ON gstr_cache FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can manage their company's GSTR cache"
  ON gstr_cache FOR ALL
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can view their company's reconciliation results"
  ON gst_reconciliation_results FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can manage their company's reconciliation results"
  ON gst_reconciliation_results FOR ALL
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can view their company's reconciliation matches"
  ON gst_reconciliation_matches FOR SELECT
  USING (reconciliation_id IN (
    SELECT id FROM gst_reconciliation_results 
    WHERE company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
  ));

CREATE POLICY "Users can view their company's ITC alerts"
  ON gst_itc_alerts FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can manage their company's ITC alerts"
  ON gst_itc_alerts FOR ALL
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

-- Comments
COMMENT ON TABLE gstr_cache IS 'Caches GSTR-2A/2B data fetched from GST portal for reconciliation';
COMMENT ON TABLE gst_reconciliation_results IS 'Stores GST reconciliation results and summaries';
COMMENT ON TABLE gst_reconciliation_matches IS 'Stores individual match records for audit trail';
COMMENT ON TABLE gst_itc_alerts IS 'Tracks ITC-related alerts from reconciliation';
