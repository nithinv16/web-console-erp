-- OCR Feedback Loop Migration
-- Task: 21.4 - Implement feedback loop
-- Requirements: 22.3, 30.1-30.3

-- Table: ocr_corrections
-- Stores user corrections on OCR extractions for model improvement
CREATE TABLE IF NOT EXISTS ocr_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  correction_type TEXT NOT NULL CHECK (correction_type IN ('OCR', 'CLASSIFICATION', 'MATCHING', 'FIELD_VALUE')),
  field_name TEXT NOT NULL,
  original_value JSONB,
  corrected_value JSONB,
  confidence DECIMAL(3, 2) CHECK (confidence >= 0 AND confidence <= 1),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Indexes for performance
  CONSTRAINT ocr_corrections_document_id_idx UNIQUE (document_id, field_name, created_at)
);

CREATE INDEX IF NOT EXISTS idx_ocr_corrections_user_id ON ocr_corrections(user_id);
CREATE INDEX IF NOT EXISTS idx_ocr_corrections_created_at ON ocr_corrections(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ocr_corrections_correction_type ON ocr_corrections(correction_type);
CREATE INDEX IF NOT EXISTS idx_ocr_corrections_field_name ON ocr_corrections(field_name);

-- Table: ocr_model_versions
-- Tracks OCR model versions and their performance metrics
CREATE TABLE IF NOT EXISTS ocr_model_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL UNIQUE,
  accuracy_before DECIMAL(5, 4) CHECK (accuracy_before >= 0 AND accuracy_before <= 1),
  accuracy_after DECIMAL(5, 4) CHECK (accuracy_after >= 0 AND accuracy_after <= 1),
  improvement DECIMAL(5, 4),
  trained_on_corrections INTEGER DEFAULT 0,
  trained_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deployed_at TIMESTAMP WITH TIME ZONE,
  status TEXT NOT NULL DEFAULT 'trained' CHECK (status IN ('trained', 'active', 'inactive', 'failed')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ocr_model_versions_status ON ocr_model_versions(status);
CREATE INDEX IF NOT EXISTS idx_ocr_model_versions_trained_at ON ocr_model_versions(trained_at DESC);

-- Table: ocr_retraining_jobs
-- Tracks retraining job queue and status
CREATE TABLE IF NOT EXISTS ocr_retraining_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  model_version TEXT,
  corrections_count INTEGER DEFAULT 0,
  queued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ocr_retraining_jobs_status ON ocr_retraining_jobs(status);
CREATE INDEX IF NOT EXISTS idx_ocr_retraining_jobs_queued_at ON ocr_retraining_jobs(queued_at DESC);

-- Table: ocr_performance_metrics
-- Tracks OCR performance metrics over time
CREATE TABLE IF NOT EXISTS ocr_performance_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_version TEXT NOT NULL,
  metric_type TEXT NOT NULL CHECK (metric_type IN ('accuracy', 'precision', 'recall', 'f1_score', 'confidence')),
  metric_value DECIMAL(5, 4) CHECK (metric_value >= 0 AND metric_value <= 1),
  field_name TEXT,
  document_type TEXT,
  measured_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ocr_performance_metrics_model_version ON ocr_performance_metrics(model_version);
CREATE INDEX IF NOT EXISTS idx_ocr_performance_metrics_metric_type ON ocr_performance_metrics(metric_type);
CREATE INDEX IF NOT EXISTS idx_ocr_performance_metrics_measured_at ON ocr_performance_metrics(measured_at DESC);

-- Function: Calculate correction statistics
CREATE OR REPLACE FUNCTION get_correction_stats(
  p_start_date TIMESTAMP WITH TIME ZONE,
  p_end_date TIMESTAMP WITH TIME ZONE
)
RETURNS TABLE (
  total_corrections BIGINT,
  corrections_by_type JSONB,
  corrections_by_field JSONB,
  average_confidence DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total_corrections,
    jsonb_object_agg(correction_type, type_count) as corrections_by_type,
    jsonb_object_agg(field_name, field_count) as corrections_by_field,
    AVG(confidence)::DECIMAL as average_confidence
  FROM (
    SELECT
      correction_type,
      field_name,
      confidence,
      COUNT(*) OVER (PARTITION BY correction_type) as type_count,
      COUNT(*) OVER (PARTITION BY field_name) as field_count
    FROM ocr_corrections
    WHERE created_at BETWEEN p_start_date AND p_end_date
  ) stats;
END;
$$ LANGUAGE plpgsql;

-- Function: Get top corrected fields
CREATE OR REPLACE FUNCTION get_top_corrected_fields(
  p_start_date TIMESTAMP WITH TIME ZONE,
  p_end_date TIMESTAMP WITH TIME ZONE,
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  field_name TEXT,
  correction_count BIGINT,
  average_confidence DECIMAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.field_name,
    COUNT(*)::BIGINT as correction_count,
    AVG(c.confidence)::DECIMAL as average_confidence
  FROM ocr_corrections c
  WHERE c.created_at BETWEEN p_start_date AND p_end_date
  GROUP BY c.field_name
  ORDER BY correction_count DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function: Get model performance trend
CREATE OR REPLACE FUNCTION get_model_performance_trend(
  p_days INTEGER DEFAULT 30
)
RETURNS TABLE (
  version TEXT,
  accuracy_after DECIMAL,
  improvement DECIMAL,
  trained_at TIMESTAMP WITH TIME ZONE,
  status TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    v.version,
    v.accuracy_after,
    v.improvement,
    v.trained_at,
    v.status
  FROM ocr_model_versions v
  WHERE v.trained_at >= NOW() - (p_days || ' days')::INTERVAL
  ORDER BY v.trained_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Function: Check if retraining is needed
CREATE OR REPLACE FUNCTION should_trigger_retraining()
RETURNS BOOLEAN AS $$
DECLARE
  v_last_training_date TIMESTAMP WITH TIME ZONE;
  v_corrections_since_training BIGINT;
  v_days_since_training INTEGER;
  v_threshold INTEGER := 100;
  v_interval_days INTEGER := 7;
BEGIN
  -- Get last training date
  SELECT trained_at INTO v_last_training_date
  FROM ocr_model_versions
  ORDER BY trained_at DESC
  LIMIT 1;
  
  -- If no training yet, trigger retraining
  IF v_last_training_date IS NULL THEN
    RETURN TRUE;
  END IF;
  
  -- Count corrections since last training
  SELECT COUNT(*) INTO v_corrections_since_training
  FROM ocr_corrections
  WHERE created_at >= v_last_training_date;
  
  -- Calculate days since last training
  v_days_since_training := EXTRACT(DAY FROM NOW() - v_last_training_date);
  
  -- Trigger if threshold met or interval passed
  RETURN v_corrections_since_training >= v_threshold 
    OR v_days_since_training >= v_interval_days;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_ocr_model_versions_updated_at
  BEFORE UPDATE ON ocr_model_versions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ocr_retraining_jobs_updated_at
  BEFORE UPDATE ON ocr_retraining_jobs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security (RLS)
ALTER TABLE ocr_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocr_model_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocr_retraining_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ocr_performance_metrics ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ocr_corrections
CREATE POLICY "Users can insert their own corrections"
  ON ocr_corrections FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own corrections"
  ON ocr_corrections FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all corrections"
  ON ocr_corrections FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid()
      AND role_name IN ('admin', 'system_admin')
    )
  );

-- RLS Policies for ocr_model_versions
CREATE POLICY "Anyone can view model versions"
  ON ocr_model_versions FOR SELECT
  USING (true);

CREATE POLICY "Only admins can manage model versions"
  ON ocr_model_versions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid()
      AND role_name IN ('admin', 'system_admin')
    )
  );

-- RLS Policies for ocr_retraining_jobs
CREATE POLICY "Only admins can view retraining jobs"
  ON ocr_retraining_jobs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid()
      AND role_name IN ('admin', 'system_admin')
    )
  );

CREATE POLICY "Only admins can manage retraining jobs"
  ON ocr_retraining_jobs FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid()
      AND role_name IN ('admin', 'system_admin')
    )
  );

-- RLS Policies for ocr_performance_metrics
CREATE POLICY "Anyone can view performance metrics"
  ON ocr_performance_metrics FOR SELECT
  USING (true);

CREATE POLICY "Only admins can insert performance metrics"
  ON ocr_performance_metrics FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_id = auth.uid()
      AND role_name IN ('admin', 'system_admin')
    )
  );

-- Comments
COMMENT ON TABLE ocr_corrections IS 'Stores user corrections on OCR extractions for continuous model improvement';
COMMENT ON TABLE ocr_model_versions IS 'Tracks OCR model versions and their performance metrics';
COMMENT ON TABLE ocr_retraining_jobs IS 'Manages the queue of model retraining jobs';
COMMENT ON TABLE ocr_performance_metrics IS 'Tracks detailed performance metrics for OCR models over time';

COMMENT ON FUNCTION get_correction_stats IS 'Calculate correction statistics for a given time period';
COMMENT ON FUNCTION get_top_corrected_fields IS 'Get the most frequently corrected fields';
COMMENT ON FUNCTION get_model_performance_trend IS 'Get model performance trend over time';
COMMENT ON FUNCTION should_trigger_retraining IS 'Check if model retraining should be triggered based on corrections and time';
