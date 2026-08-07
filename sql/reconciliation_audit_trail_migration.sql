-- =====================================================
-- Reconciliation Audit Trail Migration
-- Task: 22.10 - Maintain audit trail
-- Requirements: 23.10
-- =====================================================

-- Main audit log table for all reconciliation operations
CREATE TABLE IF NOT EXISTS reconciliation_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Reconciliation context
  reconciliation_type TEXT NOT NULL CHECK (reconciliation_type IN ('bank', 'gst', 'payment', 'inventory')),
  action TEXT NOT NULL CHECK (action IN (
    'auto_match', 
    'manual_match', 
    'unmatch', 
    'review_requested',
    'review_approved',
    'review_rejected',
    'correction_applied',
    'rollback'
  )),
  
  -- Transaction references
  source_transaction_id TEXT NOT NULL,
  source_transaction_type TEXT NOT NULL,
  target_transaction_id TEXT,
  target_transaction_type TEXT,
  
  -- Match details
  confidence DECIMAL(5, 4),
  match_factors JSONB,
  match_algorithm TEXT,
  
  -- User and timestamp
  performed_by UUID NOT NULL REFERENCES profiles(id),
  performed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- State tracking
  previous_state JSONB,
  new_state JSONB,
  reason TEXT,
  notes TEXT,
  
  -- Review tracking
  review_status TEXT CHECK (review_status IN ('pending', 'approved', 'rejected', 'needs_correction')),
  reviewed_by UUID REFERENCES profiles(id),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  review_notes TEXT,
  
  -- Company and period
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tax_period DATE,
  
  -- Additional metadata
  metadata JSONB,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- CA review queue table
CREATE TABLE IF NOT EXISTS ca_review_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Reconciliation context
  reconciliation_type TEXT NOT NULL CHECK (reconciliation_type IN ('bank', 'gst', 'payment', 'inventory')),
  
  -- Transaction data (denormalized for quick access)
  source_transaction JSONB NOT NULL,
  target_transaction JSONB,
  
  -- Match details
  match_details JSONB NOT NULL,
  
  -- Audit log reference
  audit_log_id UUID NOT NULL REFERENCES reconciliation_audit_log(id) ON DELETE CASCADE,
  
  -- Review status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'needs_correction')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  
  -- Assignment
  assigned_to UUID REFERENCES profiles(id),
  assigned_at TIMESTAMP WITH TIME ZONE,
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Audit trail statistics table (for performance)
CREATE TABLE IF NOT EXISTS reconciliation_audit_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  reconciliation_type TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  
  -- Summary statistics
  total_operations INTEGER DEFAULT 0,
  auto_matches INTEGER DEFAULT 0,
  manual_matches INTEGER DEFAULT 0,
  unmatches INTEGER DEFAULT 0,
  corrections INTEGER DEFAULT 0,
  
  -- Confidence statistics
  avg_confidence DECIMAL(5, 4),
  min_confidence DECIMAL(5, 4),
  max_confidence DECIMAL(5, 4),
  
  -- Review statistics
  reviews_requested INTEGER DEFAULT 0,
  reviews_approved INTEGER DEFAULT 0,
  reviews_rejected INTEGER DEFAULT 0,
  reviews_pending INTEGER DEFAULT 0,
  
  -- Performance metrics
  avg_processing_time_ms INTEGER,
  
  -- Timestamps
  calculated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(company_id, reconciliation_type, period_start, period_end)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_reconciliation_audit_log_company 
  ON reconciliation_audit_log(company_id, performed_at DESC);

CREATE INDEX IF NOT EXISTS idx_reconciliation_audit_log_type_action 
  ON reconciliation_audit_log(reconciliation_type, action);

CREATE INDEX IF NOT EXISTS idx_reconciliation_audit_log_source_txn 
  ON reconciliation_audit_log(source_transaction_id);

CREATE INDEX IF NOT EXISTS idx_reconciliation_audit_log_target_txn 
  ON reconciliation_audit_log(target_transaction_id) WHERE target_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reconciliation_audit_log_review_status 
  ON reconciliation_audit_log(review_status) WHERE review_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_reconciliation_audit_log_confidence 
  ON reconciliation_audit_log(confidence) WHERE confidence IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ca_review_queue_status 
  ON ca_review_queue(status, priority, created_at) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_ca_review_queue_assigned 
  ON ca_review_queue(assigned_to, status) WHERE assigned_to IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reconciliation_audit_stats_company 
  ON reconciliation_audit_stats(company_id, period_start, period_end);

-- Enable RLS
ALTER TABLE reconciliation_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE ca_review_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE reconciliation_audit_stats ENABLE ROW LEVEL SECURITY;

-- RLS Policies for audit log
CREATE POLICY "Users can view their company's audit log"
  ON reconciliation_audit_log FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can insert audit log entries for their company"
  ON reconciliation_audit_log FOR INSERT
  WITH CHECK (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

CREATE POLICY "Users can update audit log entries for their company"
  ON reconciliation_audit_log FOR UPDATE
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

-- RLS Policies for CA review queue
CREATE POLICY "Users can view their company's review queue"
  ON ca_review_queue FOR SELECT
  USING (audit_log_id IN (
    SELECT id FROM reconciliation_audit_log 
    WHERE company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
  ));

CREATE POLICY "Users can manage their company's review queue"
  ON ca_review_queue FOR ALL
  USING (audit_log_id IN (
    SELECT id FROM reconciliation_audit_log 
    WHERE company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
  ));

-- RLS Policies for audit stats
CREATE POLICY "Users can view their company's audit stats"
  ON reconciliation_audit_stats FOR SELECT
  USING (company_id IN (
    SELECT company_id FROM profiles WHERE id = auth.uid()
  ));

-- Function to update audit stats
CREATE OR REPLACE FUNCTION update_reconciliation_audit_stats()
RETURNS TRIGGER AS $$
BEGIN
  -- Update or insert stats for the company and period
  INSERT INTO reconciliation_audit_stats (
    company_id,
    reconciliation_type,
    period_start,
    period_end,
    total_operations,
    auto_matches,
    manual_matches,
    unmatches,
    corrections,
    reviews_requested,
    reviews_approved,
    reviews_rejected,
    reviews_pending,
    calculated_at
  )
  SELECT
    NEW.company_id,
    NEW.reconciliation_type,
    DATE_TRUNC('month', NEW.performed_at)::DATE,
    (DATE_TRUNC('month', NEW.performed_at) + INTERVAL '1 month - 1 day')::DATE,
    COUNT(*),
    COUNT(*) FILTER (WHERE action = 'auto_match'),
    COUNT(*) FILTER (WHERE action = 'manual_match'),
    COUNT(*) FILTER (WHERE action = 'unmatch'),
    COUNT(*) FILTER (WHERE action = 'correction_applied'),
    COUNT(*) FILTER (WHERE action = 'review_requested'),
    COUNT(*) FILTER (WHERE action = 'review_approved'),
    COUNT(*) FILTER (WHERE action = 'review_rejected'),
    COUNT(*) FILTER (WHERE review_status = 'pending'),
    NOW()
  FROM reconciliation_audit_log
  WHERE company_id = NEW.company_id
    AND reconciliation_type = NEW.reconciliation_type
    AND performed_at >= DATE_TRUNC('month', NEW.performed_at)
    AND performed_at < DATE_TRUNC('month', NEW.performed_at) + INTERVAL '1 month'
  ON CONFLICT (company_id, reconciliation_type, period_start, period_end)
  DO UPDATE SET
    total_operations = EXCLUDED.total_operations,
    auto_matches = EXCLUDED.auto_matches,
    manual_matches = EXCLUDED.manual_matches,
    unmatches = EXCLUDED.unmatches,
    corrections = EXCLUDED.corrections,
    reviews_requested = EXCLUDED.reviews_requested,
    reviews_approved = EXCLUDED.reviews_approved,
    reviews_rejected = EXCLUDED.reviews_rejected,
    reviews_pending = EXCLUDED.reviews_pending,
    calculated_at = EXCLUDED.calculated_at;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update stats on audit log insert
CREATE TRIGGER trigger_update_reconciliation_audit_stats
  AFTER INSERT ON reconciliation_audit_log
  FOR EACH ROW
  EXECUTE FUNCTION update_reconciliation_audit_stats();

-- Function to get audit trail for a transaction
CREATE OR REPLACE FUNCTION get_transaction_audit_trail(
  p_transaction_id TEXT,
  p_company_id UUID
)
RETURNS TABLE (
  id UUID,
  reconciliation_type TEXT,
  action TEXT,
  confidence DECIMAL,
  performed_by UUID,
  performed_at TIMESTAMP WITH TIME ZONE,
  review_status TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reason TEXT,
  notes TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ral.id,
    ral.reconciliation_type,
    ral.action,
    ral.confidence,
    ral.performed_by,
    ral.performed_at,
    ral.review_status,
    ral.reviewed_by,
    ral.reviewed_at,
    ral.reason,
    ral.notes
  FROM reconciliation_audit_log ral
  WHERE ral.company_id = p_company_id
    AND (ral.source_transaction_id = p_transaction_id 
         OR ral.target_transaction_id = p_transaction_id)
  ORDER BY ral.performed_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get CA review queue summary
CREATE OR REPLACE FUNCTION get_ca_review_queue_summary(
  p_company_id UUID
)
RETURNS TABLE (
  total_pending INTEGER,
  high_priority INTEGER,
  medium_priority INTEGER,
  low_priority INTEGER,
  avg_age_hours NUMERIC,
  oldest_item_age_hours NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::INTEGER AS total_pending,
    COUNT(*) FILTER (WHERE priority = 'high')::INTEGER AS high_priority,
    COUNT(*) FILTER (WHERE priority = 'medium')::INTEGER AS medium_priority,
    COUNT(*) FILTER (WHERE priority = 'low')::INTEGER AS low_priority,
    AVG(EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600)::NUMERIC AS avg_age_hours,
    MAX(EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600)::NUMERIC AS oldest_item_age_hours
  FROM ca_review_queue crq
  JOIN reconciliation_audit_log ral ON crq.audit_log_id = ral.id
  WHERE ral.company_id = p_company_id
    AND crq.status = 'pending';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Comments
COMMENT ON TABLE reconciliation_audit_log IS 'Complete audit trail for all reconciliation operations including auto-matches, manual matches, and CA reviews';
COMMENT ON TABLE ca_review_queue IS 'Queue of reconciliation matches requiring CA review and approval';
COMMENT ON TABLE reconciliation_audit_stats IS 'Aggregated statistics for reconciliation audit trail performance';

COMMENT ON COLUMN reconciliation_audit_log.confidence IS 'Match confidence score (0.0 to 1.0) for auto-matched transactions';
COMMENT ON COLUMN reconciliation_audit_log.match_factors IS 'JSON array of match factors with scores and weights';
COMMENT ON COLUMN reconciliation_audit_log.match_algorithm IS 'Algorithm used for matching (e.g., fuzzy_matcher_v1, exact_match)';
COMMENT ON COLUMN reconciliation_audit_log.review_status IS 'Status of CA review if applicable';

COMMENT ON FUNCTION get_transaction_audit_trail IS 'Retrieves complete audit trail for a specific transaction';
COMMENT ON FUNCTION get_ca_review_queue_summary IS 'Returns summary statistics for CA review queue';

