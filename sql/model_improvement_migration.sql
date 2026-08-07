-- AI Model Training & Improvement Schema
-- Phase 29: Continuous Learning from Feedback

-- =============================================
-- Model Corrections Table
-- =============================================
CREATE TABLE IF NOT EXISTS model_corrections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Model info
  model_type TEXT NOT NULL, -- 'ocr', 'classification', 'voice_transcription', 'product_recognition', 'fraud_detection'
  model_version TEXT,
  
  -- Prediction
  original_input JSONB NOT NULL, -- Input data
  predicted_output JSONB NOT NULL, -- AI prediction
  predicted_confidence DECIMAL(5,2),
  
  -- Correction
  corrected_output JSONB NOT NULL, -- Human correction
  corrected_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  correction_time_seconds INTEGER, -- Time taken to correct
  
  -- Learning
  used_for_training BOOLEAN DEFAULT false,
  training_batch_id TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_corrections_org ON model_corrections(organization_id);
CREATE INDEX idx_corrections_model ON model_corrections(model_type);
CREATE INDEX idx_corrections_training ON model_corrections(used_for_training);
CREATE INDEX idx_corrections_created ON model_corrections(created_at DESC);

-- =============================================
-- Model Performance Metrics Table
-- =============================================
CREATE TABLE IF NOT EXISTS model_performance_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  model_type TEXT NOT NULL,
  model_version TEXT NOT NULL,
  
  -- Time period
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  
  -- Metrics
  total_predictions INTEGER DEFAULT 0,
  correct_predictions INTEGER DEFAULT 0,
  accuracy DECIMAL(5,2), -- 0-100%
  precision_score DECIMAL(5,2),
  recall_score DECIMAL(5,2),
  f1_score DECIMAL(5,2),
  
  -- Performance
  avg_latency_ms INTEGER,
  p95_latency_ms INTEGER,
  error_rate DECIMAL(5,2),
  
  -- Cost
  total_cost_usd DECIMAL(10,4),
  
  calculated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(model_type, model_version, period_start)
);

CREATE INDEX idx_metrics_model ON model_performance_metrics(model_type, model_version);
CREATE INDEX idx_metrics_period ON model_performance_metrics(period_start, period_end);
CREATE INDEX idx_metrics_accuracy ON model_performance_metrics(accuracy DESC);

-- =============================================
-- Model Drift Detection Table
-- =============================================
CREATE TABLE IF NOT EXISTS model_drift_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  model_type TEXT NOT NULL,
  model_version TEXT NOT NULL,
  
  -- Drift detection
  baseline_accuracy DECIMAL(5,2),
  current_accuracy DECIMAL(5,2),
  accuracy_drop DECIMAL(5,2), -- Percentage drop
  
  drift_severity TEXT CHECK (drift_severity IN ('low', 'medium', 'high', 'critical')),
  drift_detected_at TIMESTAMPTZ NOT NULL,
  
  -- Actions
  retraining_triggered BOOLEAN DEFAULT false,
  retraining_scheduled_at TIMESTAMPTZ,
  
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'retraining', 'resolved')),
  resolved_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_drift_model ON model_drift_alerts(model_type, model_version);
CREATE INDEX idx_drift_status ON model_drift_alerts(status);
CREATE INDEX idx_drift_severity ON model_drift_alerts(drift_severity);

-- =============================================
-- Active Learning Queue Table
-- =============================================
CREATE TABLE IF NOT EXISTS active_learning_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  
  model_type TEXT NOT NULL,
  
  -- Prediction needing review
  input_data JSONB NOT NULL,
  predicted_output JSONB NOT NULL,
  confidence_score DECIMAL(5,2),
  uncertainty_score DECIMAL(5,2), -- Higher = more uncertain
  
  -- Prioritization
  priority INTEGER DEFAULT 5, -- 1-10, higher = more important
  embedding_diversity_score DECIMAL(5,2), -- For diverse sampling
  
  -- Review
  review_status TEXT DEFAULT 'pending' CHECK (review_status IN ('pending', 'reviewed', 'skipped')),
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  expert_label JSONB,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_active_learning_status ON active_learning_queue(review_status);
CREATE INDEX idx_active_learning_priority ON active_learning_queue(priority DESC, uncertainty_score DESC);
CREATE INDEX idx_active_learning_model ON active_learning_queue(model_type);

-- =============================================
-- Model Versions Table
-- =============================================
CREATE TABLE IF NOT EXISTS model_versions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  model_type TEXT NOT NULL,
  version TEXT NOT NULL, -- 'v1', 'v2', 'v3', etc.
  
  -- Training info
  training_started_at TIMESTAMPTZ,
  training_completed_at TIMESTAMPTZ,
  training_duration_minutes INTEGER,
  training_samples_count INTEGER,
  
  -- Performance
  validation_accuracy DECIMAL(5,2),
  validation_f1_score DECIMAL(5,2),
  
  -- Deployment
  deployment_status TEXT DEFAULT 'training' CHECK (deployment_status IN ('training', 'testing', 'shadow', 'active', 'deprecated')),
  deployed_at TIMESTAMPTZ,
  traffic_percentage INTEGER DEFAULT 0, -- For A/B testing
  
  -- Metadata
  model_config JSONB,
  training_data_lineage JSONB, -- What data was used
  
  created_by TEXT DEFAULT 'automated',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(model_type, version)
);

CREATE INDEX idx_versions_model ON model_versions(model_type);
CREATE INDEX idx_versions_status ON model_versions(deployment_status);
CREATE INDEX idx_versions_performance ON model_versions(validation_accuracy DESC);

-- =============================================
-- A/B Test Results Table
-- =============================================
CREATE TABLE IF NOT EXISTS ab_test_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  model_type TEXT NOT NULL,
  control_version TEXT NOT NULL, -- Current model
  treatment_version TEXT NOT NULL, -- New model
  
  -- Test period
  test_started_at TIMESTAMPTZ NOT NULL,
  test_ended_at TIMESTAMPTZ,
  
  -- Results
  control_accuracy DECIMAL(5,2),
  treatment_accuracy DECIMAL(5,2),
  accuracy_improvement DECIMAL(5,2),
  
  control_latency_ms INTEGER,
  treatment_latency_ms INTEGER,
  
  statistical_significance BOOLEAN,
  p_value DECIMAL(5,4),
  
  -- Decision
  winner TEXT, -- 'control', 'treatment', 'inconclusive'
  rollout_decision TEXT CHECK (rollout_decision IN ('rollback', 'gradual_rollout', 'full_rollout', 'continue_testing')),
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ab_test_model ON ab_test_results(model_type);
CREATE INDEX idx_ab_test_period ON ab_test_results(test_started_at, test_ended_at);

-- =============================================
-- Retraining Schedule Table
-- =============================================
CREATE TABLE IF NOT EXISTS retraining_schedule (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  model_type TEXT NOT NULL,
  current_version TEXT NOT NULL,
  
  -- Schedule
  schedule_type TEXT CHECK (schedule_type IN ('weekly', 'correction_threshold', 'drift_triggered', 'manual')),
  next_retraining_date TIMESTAMPTZ,
  
  -- Trigger conditions
  correction_threshold INTEGER, -- Retrain after N corrections
  current_corrections_count INTEGER DEFAULT 0,
  drift_threshold DECIMAL(5,2), -- Accuracy drop percentage
  
  -- Status
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'running', 'completed', 'failed')),
  last_retrained_at TIMESTAMPTZ,
  last_retrain_duration_minutes INTEGER,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(model_type)
);

CREATE INDEX idx_retrain_schedule_model ON retraining_schedule(model_type);
CREATE INDEX idx_retrain_schedule_next ON retraining_schedule(next_retraining_date);

-- =============================================
-- Row Level Security
-- =============================================
ALTER TABLE model_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE active_learning_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY corrections_policy ON model_corrections
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY active_learning_policy ON active_learning_queue
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

-- Other tables are global (not organization-specific)

COMMENT ON TABLE model_corrections IS 'User corrections for AI model improvement';
COMMENT ON TABLE model_performance_metrics IS 'Model performance tracking over time';
COMMENT ON TABLE model_drift_alerts IS 'Model drift detection and retraining triggers';
COMMENT ON TABLE active_learning_queue IS 'Uncertain predictions for expert review';
COMMENT ON TABLE model_versions IS 'Model version control and deployment tracking';
COMMENT ON TABLE ab_test_results IS 'A/B testing results for model comparison';
COMMENT ON TABLE retraining_schedule IS 'Automatic retraining schedule and triggers';
