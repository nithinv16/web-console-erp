-- AI Fraud & Anomaly Detection Schema
-- Phase 26: Fraud Detection with >90% Accuracy

-- =============================================
-- Fraud Detection Alerts Table
-- =============================================
CREATE TABLE IF NOT EXISTS fraud_detection_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL CHECK (alert_type IN (
    'duplicate_invoice', 'invalid_gstin', 'unusual_returns', 'round_number_billing',
    'employee_behavior', 'inventory_shrinkage', 'payment_anomaly', 'bank_mismatch',
    'pricing_anomaly', 'vendor_risk'
  )),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  risk_score DECIMAL(5,2) CHECK (risk_score BETWEEN 0 AND 100),
  affected_entity_type TEXT, -- 'invoice', 'vendor', 'employee', 'customer', 'product'
  affected_entity_id UUID,
  affected_entity_name TEXT,
  description TEXT NOT NULL,
  evidence JSONB, -- Supporting data for the alert
  suggested_action TEXT,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'false_positive', 'ignored')),
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  review_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_fraud_alerts_org ON fraud_detection_alerts(organization_id);
CREATE INDEX idx_fraud_alerts_type ON fraud_detection_alerts(alert_type);
CREATE INDEX idx_fraud_alerts_severity ON fraud_detection_alerts(severity);
CREATE INDEX idx_fraud_alerts_status ON fraud_detection_alerts(status);
CREATE INDEX idx_fraud_alerts_risk_score ON fraud_detection_alerts(risk_score DESC);
CREATE INDEX idx_fraud_alerts_created ON fraud_detection_alerts(created_at DESC);

-- =============================================
-- Vendor Risk Scores Table
-- =============================================
CREATE TABLE IF NOT EXISTS vendor_risk_scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  overall_risk_score DECIMAL(5,2) CHECK (overall_risk_score BETWEEN 0 AND 100),
  risk_level TEXT CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  
  -- Individual risk factors
  duplicate_invoice_score DECIMAL(5,2) DEFAULT 0,
  gstin_validity_score DECIMAL(5,2) DEFAULT 0,
  round_number_score DECIMAL(5,2) DEFAULT 0,
  bank_verification_score DECIMAL(5,2) DEFAULT 0,
  payment_pattern_score DECIMAL(5,2) DEFAULT 0,
  pricing_anomaly_score DECIMAL(5,2) DEFAULT 0,
  
  -- Supporting metrics
  total_invoices INTEGER DEFAULT 0,
  duplicate_count INTEGER DEFAULT 0,
  round_number_count INTEGER DEFAULT 0,
  below_cost_count INTEGER DEFAULT 0,
  
  last_calculated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, vendor_id)
);

CREATE INDEX idx_vendor_risk_org ON vendor_risk_scores(organization_id);
CREATE INDEX idx_vendor_risk_vendor ON vendor_risk_scores(vendor_id);
CREATE INDEX idx_vendor_risk_score ON vendor_risk_scores(overall_risk_score DESC);
CREATE INDEX idx_vendor_risk_level ON vendor_risk_scores(risk_level);

-- =============================================
-- Employee Behavior Monitoring Table
-- =============================================
CREATE TABLE IF NOT EXISTS employee_behavior_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  monitoring_period_start DATE NOT NULL,
  monitoring_period_end DATE NOT NULL,
  
  -- Discount metrics
  total_discounts_given DECIMAL(15,2) DEFAULT 0,
  avg_discount_percentage DECIMAL(5,2),
  max_discount_percentage DECIMAL(5,2),
  discount_count INTEGER DEFAULT 0,
  
  -- Transaction patterns
  after_hours_transactions INTEGER DEFAULT 0,
  void_refund_count INTEGER DEFAULT 0,
  total_transactions INTEGER DEFAULT 0,
  
  -- Risk indicators
  excessive_discount_flag BOOLEAN DEFAULT false,
  after_hours_flag BOOLEAN DEFAULT false,
  unusual_pattern_flag BOOLEAN DEFAULT false,
  risk_score DECIMAL(5,2) DEFAULT 0,
  
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, employee_id, monitoring_period_start)
);

CREATE INDEX idx_employee_behavior_org ON employee_behavior_metrics(organization_id);
CREATE INDEX idx_employee_behavior_emp ON employee_behavior_metrics(employee_id);
CREATE INDEX idx_employee_behavior_risk ON employee_behavior_metrics(risk_score DESC);
CREATE INDEX idx_employee_behavior_period ON employee_behavior_metrics(monitoring_period_start, monitoring_period_end);

-- =====================================================
-- Inventory Shrinkage Tracking Table
-- =============================================
CREATE TABLE IF NOT EXISTS inventory_shrinkage (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  
  -- Stock comparison
  system_stock DECIMAL(15,2) NOT NULL,
  physical_stock DECIMAL(15,2) NOT NULL,
  shrinkage_quantity DECIMAL(15,2) NOT NULL, -- system - physical
  shrinkage_percentage DECIMAL(5,2),
  shrinkage_value DECIMAL(15,2), -- quantity × cost
  
  -- Context
  last_physical_count_date DATE,
  count_method TEXT, -- 'full_count', 'cycle_count', 'spot_check'
  notes TEXT,
  
  -- Status
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'adjusted', 'written_off')),
  investigated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  resolved_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_inv_shrinkage_org ON inventory_shrinkage(organization_id);
CREATE INDEX idx_inv_shrinkage_product ON inventory_shrinkage(product_id);
CREATE INDEX idx_inv_shrinkage_warehouse ON inventory_shrinkage(warehouse_id);
CREATE INDEX idx_inv_shrinkage_percentage ON inventory_shrinkage(shrinkage_percentage DESC);
CREATE INDEX idx_inv_shrinkage_status ON inventory_shrinkage(status);

-- =============================================
-- GSTIN Validation Cache Table
-- =============================================
CREATE TABLE IF NOT EXISTS gstin_validation_cache (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  gstin TEXT UNIQUE NOT NULL,
  is_valid BOOLEAN NOT NULL,
  status TEXT, -- 'active', 'cancelled', 'suspended', 'invalid_format'
  legal_name TEXT,
  trade_name TEXT,
  registration_date DATE,
  cancellation_date DATE,
  state_code TEXT,
  taxpayer_type TEXT,
  validation_source TEXT DEFAULT 'gst_portal', -- 'gst_portal', 'api', 'manual'
  last_validated_at TIMESTAMPTZ NOT NULL,
  validation_expires_at TIMESTAMPTZ, -- Cache for 30 days
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_gstin_validation_gstin ON gstin_validation_cache(gstin);
CREATE INDEX idx_gstin_validation_status ON gstin_validation_cache(status);
CREATE INDEX idx_gstin_validation_expires ON gstin_validation_cache(validation_expires_at);

-- =============================================
-- Payment Fraud Detection Table
-- =============================================
CREATE TABLE IF NOT EXISTS payment_fraud_checks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  payment_id UUID, -- Reference to payment record
  vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  
  -- Payment details
  payment_amount DECIMAL(15,2) NOT NULL,
  payment_date DATE NOT NULL,
  beneficiary_account_number TEXT,
  beneficiary_ifsc TEXT,
  beneficiary_name TEXT,
  
  -- Fraud checks
  is_new_vendor BOOLEAN DEFAULT false,
  has_purchase_order BOOLEAN DEFAULT false,
  amount_within_limits BOOLEAN DEFAULT true,
  bank_details_verified BOOLEAN DEFAULT false,
  gstin_account_match BOOLEAN DEFAULT false,
  
  -- Risk assessment
  risk_score DECIMAL(5,2) DEFAULT 0,
  risk_factors JSONB, -- Array of detected risk factors
  approval_required BOOLEAN DEFAULT false,
  approved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'paid')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payment_fraud_org ON payment_fraud_checks(organization_id);
CREATE INDEX idx_payment_fraud_vendor ON payment_fraud_checks(vendor_id);
CREATE INDEX idx_payment_fraud_risk ON payment_fraud_checks(risk_score DESC);
CREATE INDEX idx_payment_fraud_status ON payment_fraud_checks(status);
CREATE INDEX idx_payment_fraud_date ON payment_fraud_checks(payment_date);

-- =============================================
-- Round Number Detection Tracking
-- =============================================
CREATE TABLE IF NOT EXISTS round_number_analysis (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE,
  analysis_period_start DATE NOT NULL,
  analysis_period_end DATE NOT NULL,
  
  -- Round number statistics
  total_invoices INTEGER DEFAULT 0,
  round_number_invoices INTEGER DEFAULT 0, -- Ending in 00 or 000
  round_percentage DECIMAL(5,2),
  
  -- Round amount distribution
  round_1000_count INTEGER DEFAULT 0, -- ₹1,000, ₹2,000, etc.
  round_10000_count INTEGER DEFAULT 0, -- ₹10,000, ₹20,000, etc.
  round_100000_count INTEGER DEFAULT 0, -- ₹1,00,000, etc.
  
  -- Risk assessment
  is_suspicious BOOLEAN DEFAULT false,
  risk_score DECIMAL(5,2) DEFAULT 0,
  
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, vendor_id, analysis_period_start)
);

CREATE INDEX idx_round_number_org ON round_number_analysis(organization_id);
CREATE INDEX idx_round_number_vendor ON round_number_analysis(vendor_id);
CREATE INDEX idx_round_number_suspicious ON round_number_analysis(is_suspicious);
CREATE INDEX idx_round_number_period ON round_number_analysis(analysis_period_start, analysis_period_end);

-- =============================================
-- Triggers for updated_at
-- =============================================
CREATE OR REPLACE FUNCTION update_fraud_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_fraud_alerts_updated_at
  BEFORE UPDATE ON fraud_detection_alerts
  FOR EACH ROW
  EXECUTE FUNCTION update_fraud_updated_at();

CREATE TRIGGER trigger_vendor_risk_updated_at
  BEFORE UPDATE ON vendor_risk_scores
  FOR EACH ROW
  EXECUTE FUNCTION update_fraud_updated_at();

CREATE TRIGGER trigger_inv_shrinkage_updated_at
  BEFORE UPDATE ON inventory_shrinkage
  FOR EACH ROW
  EXECUTE FUNCTION update_fraud_updated_at();

CREATE TRIGGER trigger_gstin_validation_updated_at
  BEFORE UPDATE ON gstin_validation_cache
  FOR EACH ROW
  EXECUTE FUNCTION update_fraud_updated_at();

CREATE TRIGGER trigger_payment_fraud_updated_at
  BEFORE UPDATE ON payment_fraud_checks
  FOR EACH ROW
  EXECUTE FUNCTION update_fraud_updated_at();

-- =============================================
-- Row Level Security
-- =============================================
ALTER TABLE fraud_detection_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_risk_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_behavior_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_shrinkage ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_fraud_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE round_number_analysis ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY fraud_alerts_policy ON fraud_detection_alerts
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY vendor_risk_policy ON vendor_risk_scores
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY employee_behavior_policy ON employee_behavior_metrics
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY inv_shrinkage_policy ON inventory_shrinkage
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY payment_fraud_policy ON payment_fraud_checks
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY round_number_policy ON round_number_analysis
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

-- GSTIN validation cache is organization-independent (public data)

COMMENT ON TABLE fraud_detection_alerts IS 'AI-detected fraud and anomaly alerts with risk scoring';
COMMENT ON TABLE vendor_risk_scores IS 'Multi-factor vendor risk scores (0-100)';
COMMENT ON TABLE employee_behavior_metrics IS 'Employee behavior monitoring for fraud detection';
COMMENT ON TABLE inventory_shrinkage IS 'System vs physical stock discrepancy tracking';
COMMENT ON TABLE gstin_validation_cache IS 'GSTIN validation results cache (30-day expiry)';
COMMENT ON TABLE payment_fraud_checks IS'Payment fraud prevention with bank account validation';
COMMENT ON TABLE round_number_analysis IS 'Round-number billing pattern detection';
