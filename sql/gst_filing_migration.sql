-- AI GST Filing Preparation Schema
-- Phase 28: Automated GST Returns with CA Review

-- =============================================
-- GSTR-1 Preparation Table
-- =============================================
CREATE TABLE IF NOT EXISTS gstr1_preparations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  filing_month TEXT NOT NULL, -- 'YYYY-MM' format
  filing_year INTEGER NOT NULL,
  
  -- Data sections
  b2b_invoices JSONB, -- B2B invoices with GSTIN
  b2c_large JSONB, -- B2C >₹2.5L
  b2c_small JSONB, -- B2C <₹2.5L aggregated
  exports JSONB, -- Export invoices
  credit_debit_notes JSONB, -- Amendments
  nil_rated JSONB, -- Nil rated supplies
  
  -- Summary
  total_taxable_value DECIMAL(15,2),
  total_igst DECIMAL(15,2),
  total_cgst DECIMAL(15,2),
  total_sgst DECIMAL(15,2),
  total_cess DECIMAL(15,2),
  invoice_count INTEGER,
  
  -- Validation
  validation_status TEXT DEFAULT 'pending' CHECK (validation_status IN ('pending', 'validated', 'has_errors')),
  validation_errors JSONB,
  completeness_score DECIMAL(5,2), -- 0-100%
  
  -- Workflow
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'ca_review', 'ca_approved', 'filed', 'cancelled')),
  prepared_at TIMESTAMPTZ DEFAULT NOW(),
  prepared_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_comments TEXT,
  
  filed_at TIMESTAMPTZ,
  filing_reference TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, filing_month)
);

CREATE INDEX idx_gstr1_org ON gstr1_preparations(organization_id);
CREATE INDEX idx_gstr1_month ON gstr1_preparations(filing_month);
CREATE INDEX idx_gstr1_status ON gstr1_preparations(status);

-- =============================================
-- GSTR-2A Reconciliation Table
-- =============================================
CREATE TABLE IF NOT EXISTS gstr2a_reconciliation (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  filing_month TEXT NOT NULL,
  
  -- GSTR-2A data (from GST portal)
  gst_portal_data JSONB,
  total_portal_invoices INTEGER,
  total_portal_amount DECIMAL(15,2),
  total_portal_itc DECIMAL(15,2),
  
  -- Our purchase data
  our_invoices JSONB,
  total_our_invoices INTEGER,
  total_our_amount DECIMAL(15,2),
  total_our_itc DECIMAL(15,2),
  
  -- Reconciliation results
  matched_invoices JSONB, -- Perfect matches
  missing_in_our_books JSONB, -- In portal, not in our books
  missing_in_portal JSONB, -- In our books, not in portal
  mismatches JSONB, -- Amount/GSTIN/date differences
  
  -- Summary
  match_percentage DECIMAL(5,2),
  itc_difference DECIMAL(15,2), -- Our ITC - Portal ITC
  
  -- Status
  reconciliation_status TEXT DEFAULT 'pending' CHECK (reconciliation_status IN ('pending', 'completed', 'failed')),
  reconciled_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, filing_month)
);

CREATE INDEX idx_gstr2a_org ON gstr2a_reconciliation(organization_id);
CREATE INDEX idx_gstr2a_month ON gstr2a_reconciliation(filing_month);

-- =============================================
-- ITC (Input Tax Credit) Calculation Table
-- =============================================
CREATE TABLE IF NOT EXISTS itc_calculations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  filing_month TEXT NOT NULL,
  
  -- Purchase analysis
  total_purchases DECIMAL(15,2),
  total_gst_paid DECIMAL(15,2),
  
  -- ITC breakdown
  eligible_itc DECIMAL(15,2),
  ineligible_itc DECIMAL(15,2),
  blocked_credit_itc DECIMAL(15,2), -- Section 17(5)
  personal_use_itc DECIMAL(15,2),
  exempt_supply_itc DECIMAL(15,2),
  
  -- Reversal
  itc_to_reverse DECIMAL(15,2),
  reversal_reasons JSONB,
  
  -- Details
  eligible_invoices JSONB,
  ineligible_invoices JSONB,
  blocked_items JSONB, -- List of blocked credit items with reasons
  
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  calculated_by TEXT DEFAULT 'AI',
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, filing_month)
);

CREATE INDEX idx_itc_org ON itc_calculations(organization_id);
CREATE INDEX idx_itc_month ON itc_calculations(filing_month);

-- =============================================
-- GSTR-3B Preparation Table
-- =============================================
CREATE TABLE IF NOT EXISTS gstr3b_preparations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  filing_month TEXT NOT NULL,
  filing_year INTEGER NOT NULL,
  
  -- 3.1 Outward taxable supplies
  outward_taxable_supplies DECIMAL(15,2),
  outward_taxable_igst DECIMAL(15,2),
  outward_taxable_cgst DECIMAL(15,2),
  outward_taxable_sgst DECIMAL(15,2),
  outward_taxable_cess DECIMAL(15,2),
  
  -- 3.2 Inter-state supplies
  inter_state_supplies JSONB,
  
  -- 4. ITC Available
  itc_available DECIMAL(15,2),
  itc_import DECIMAL(15,2),
  itc_reverse_charge DECIMAL(15,2),
  itc_other DECIMAL(15,2),
  
  -- 5. ITC Reversal
  itc_reversal DECIMAL(15,2),
  itc_reversal_rules JSONB,
  
  -- Net ITC
  net_itc DECIMAL(15,2),
  
  -- Tax liability
  tax_liability_igst DECIMAL(15,2),
  tax_liability_cgst DECIMAL(15,2),
  tax_liability_sgst DECIMAL(15,2),
  tax_liability_cess DECIMAL(15,2),
  
  -- Interest
  interest_payable DECIMAL(15,2),
  late_fee DECIMAL(15,2),
  
  -- Payment
  total_payment_due DECIMAL(15,2),
  
  -- Validation
  validation_status TEXT DEFAULT 'pending' CHECK (validation_status IN ('pending', 'validated', 'has_errors')),
  validation_errors JSONB,
  
  -- Workflow
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'ca_review', 'ca_approved', 'filed', 'cancelled')),
  prepared_at TIMESTAMPTZ DEFAULT NOW(),
  prepared_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_comments TEXT,
  
  filed_at TIMESTAMPTZ,
  filing_reference TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, filing_month)
);

CREATE INDEX idx_gstr3b_org ON gstr3b_preparations(organization_id);
CREATE INDEX idx_gstr3b_month ON gstr3b_preparations(filing_month);
CREATE INDEX idx_gstr3b_status ON gstr3b_preparations(status);

-- =============================================
-- GST Anomalies Table
-- =============================================
CREATE TABLE IF NOT EXISTS gst_anomalies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  filing_month TEXT NOT NULL,
  anomaly_type TEXT NOT NULL,
  severity TEXT CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  
  description TEXT NOT NULL,
  explanation TEXT,
  suggested_correction TEXT,
  corrective_entry JSONB,
  
  amount_difference DECIMAL(15,2),
  
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved', 'ignored')),
  resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_gst_anomalies_org ON gst_anomalies(organization_id);
CREATE INDEX idx_gst_anomalies_month ON gst_anomalies(filing_month);

-- =============================================
-- CA Review Comments & Audit Trail Tables
-- =============================================
CREATE TABLE IF NOT EXISTS ca_review_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  filing_month TEXT NOT NULL,
  return_type TEXT NOT NULL,
  
  ca_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  comment_text TEXT NOT NULL,
  
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'addressed', 'closed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gst_filing_audit_trail (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  filing_month TEXT NOT NULL,
  action_type TEXT NOT NULL,
  action_by TEXT NOT NULL,
  action_description TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS Policies
ALTER TABLE gstr1_preparations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gstr3b_preparations ENABLE ROW LEVEL SECURITY;

CREATE POLICY gstr1_policy ON gstr1_preparations
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY gstr3b_policy ON gstr3b_preparations
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));
