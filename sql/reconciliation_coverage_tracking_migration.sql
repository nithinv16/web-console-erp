-- Reconciliation Coverage Tracking Migration
-- Task: 22.8 - Track reconciliation coverage
-- Requirements: 23.8

-- =====================================================
-- RECONCILIATION COVERAGE ALERTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS reconciliation_coverage_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  
  -- Alert details
  type TEXT NOT NULL CHECK (type IN ('coverage_below_threshold', 'declining_trend', 'critical_coverage')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  message TEXT NOT NULL,
  
  -- Coverage metrics
  coverage_percentage DECIMAL(5,4) NOT NULL,
  threshold DECIMAL(5,4) NOT NULL,
  period TEXT NOT NULL, -- Format: YYYY-MM
  
  -- Status
  acknowledged BOOLEAN DEFAULT FALSE,
  acknowledged_at TIMESTAMP WITH TIME ZONE,
  acknowledged_by UUID REFERENCES profiles(id),
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_coverage_alerts_company ON reconciliation_coverage_alerts(company_id);
CREATE INDEX idx_coverage_alerts_period ON reconciliation_coverage_alerts(period);
CREATE INDEX idx_coverage_alerts_acknowledged ON reconciliation_coverage_alerts(acknowledged);
CREATE INDEX idx_coverage_alerts_severity ON reconciliation_coverage_alerts(severity);
CREATE INDEX idx_coverage_alerts_created ON reconciliation_coverage_alerts(created_at DESC);

-- RLS Policies
ALTER TABLE reconciliation_coverage_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view alerts for their company"
  ON reconciliation_coverage_alerts FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM user_companies WHERE user_id = auth.uid()
  ));

CREATE POLICY "Users can acknowledge alerts for their company"
  ON reconciliation_coverage_alerts FOR UPDATE
  USING (company_id IN (
    SELECT company_id FROM user_companies WHERE user_id = auth.uid()
  ));

-- =====================================================
-- RECONCILIATION COVERAGE HISTORY TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS reconciliation_coverage_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  
  -- Period
  period TEXT NOT NULL, -- Format: YYYY-MM
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  
  -- Overall metrics
  total_transactions INTEGER NOT NULL DEFAULT 0,
  reconciled_transactions INTEGER NOT NULL DEFAULT 0,
  unreconciled_transactions INTEGER NOT NULL DEFAULT 0,
  coverage_percentage DECIMAL(5,4) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('excellent', 'good', 'warning', 'critical')),
  
  -- Bank reconciliation breakdown
  bank_total INTEGER NOT NULL DEFAULT 0,
  bank_reconciled INTEGER NOT NULL DEFAULT 0,
  bank_auto_matched INTEGER NOT NULL DEFAULT 0,
  bank_manually_matched INTEGER NOT NULL DEFAULT 0,
  bank_in_review INTEGER NOT NULL DEFAULT 0,
  bank_percentage DECIMAL(5,4) NOT NULL DEFAULT 0,
  
  -- GST reconciliation breakdown
  gst_total INTEGER NOT NULL DEFAULT 0,
  gst_reconciled INTEGER NOT NULL DEFAULT 0,
  gst_auto_matched INTEGER NOT NULL DEFAULT 0,
  gst_manually_matched INTEGER NOT NULL DEFAULT 0,
  gst_in_review INTEGER NOT NULL DEFAULT 0,
  gst_percentage DECIMAL(5,4) NOT NULL DEFAULT 0,
  
  -- Metadata
  calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Unique constraint: one record per company per period
  UNIQUE(company_id, period)
);

-- Indexes
CREATE INDEX idx_coverage_history_company ON reconciliation_coverage_history(company_id);
CREATE INDEX idx_coverage_history_period ON reconciliation_coverage_history(period);
CREATE INDEX idx_coverage_history_status ON reconciliation_coverage_history(status);
CREATE INDEX idx_coverage_history_calculated ON reconciliation_coverage_history(calculated_at DESC);

-- RLS Policies
ALTER TABLE reconciliation_coverage_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view coverage history for their company"
  ON reconciliation_coverage_history FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM user_companies WHERE user_id = auth.uid()
  ));

-- =====================================================
-- VENDOR COVERAGE TRACKING TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS vendor_reconciliation_coverage (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  
  -- Period
  period TEXT NOT NULL, -- Format: YYYY-MM
  
  -- Coverage metrics
  total_transactions INTEGER NOT NULL DEFAULT 0,
  reconciled_transactions INTEGER NOT NULL DEFAULT 0,
  coverage_percentage DECIMAL(5,4) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('excellent', 'good', 'warning', 'critical')),
  
  -- Last reconciliation
  last_reconciled_at TIMESTAMP WITH TIME ZONE,
  
  -- Metadata
  calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Unique constraint: one record per company per vendor per period
  UNIQUE(company_id, vendor_id, period)
);

-- Indexes
CREATE INDEX idx_vendor_coverage_company ON vendor_reconciliation_coverage(company_id);
CREATE INDEX idx_vendor_coverage_vendor ON vendor_reconciliation_coverage(vendor_id);
CREATE INDEX idx_vendor_coverage_period ON vendor_reconciliation_coverage(period);
CREATE INDEX idx_vendor_coverage_status ON vendor_reconciliation_coverage(status);
CREATE INDEX idx_vendor_coverage_percentage ON vendor_reconciliation_coverage(coverage_percentage);

-- RLS Policies
ALTER TABLE vendor_reconciliation_coverage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view vendor coverage for their company"
  ON vendor_reconciliation_coverage FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM user_companies WHERE user_id = auth.uid()
  ));

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update coverage history
CREATE OR REPLACE FUNCTION update_coverage_history()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for coverage alerts
CREATE TRIGGER update_coverage_alerts_updated_at
  BEFORE UPDATE ON reconciliation_coverage_alerts
  FOR EACH ROW
  EXECUTE FUNCTION update_coverage_history();

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE reconciliation_coverage_alerts IS 'Stores alerts for reconciliation coverage falling below thresholds';
COMMENT ON TABLE reconciliation_coverage_history IS 'Historical record of reconciliation coverage metrics by period';
COMMENT ON TABLE vendor_reconciliation_coverage IS 'Vendor-wise reconciliation coverage tracking';

COMMENT ON COLUMN reconciliation_coverage_alerts.coverage_percentage IS 'Coverage percentage that triggered the alert (0.0 to 1.0)';
COMMENT ON COLUMN reconciliation_coverage_alerts.threshold IS 'Threshold that was breached (0.0 to 1.0)';
COMMENT ON COLUMN reconciliation_coverage_history.coverage_percentage IS 'Overall coverage percentage for the period (0.0 to 1.0)';
COMMENT ON COLUMN vendor_reconciliation_coverage.coverage_percentage IS 'Vendor-specific coverage percentage (0.0 to 1.0)';
