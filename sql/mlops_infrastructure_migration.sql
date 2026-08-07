-- AI Infrastructure & MLOps Schema
-- Phase 30: Production ML Infrastructure

-- =============================================
-- ML Model Registry Table
-- =============================================
CREATE TABLE IF NOT EXISTS ml_model_registry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  model_name TEXT NOT NULL, -- 'fraud_detector', 'ocr_engine', 'voice_recognizer'
  version TEXT NOT NULL, -- 'v1.0.0', 'v1.1.0'
  
  -- Metadata
  model_type TEXT NOT NULL, -- 'classification', 'regression', 'llm', 'embedding'
  framework TEXT, -- 'pytorch', 'tensorflow', 'transformers', 'bedrock'
  model_size_mb DECIMAL(10,2),
  
  -- Training info
  trained_at TIMESTAMPTZ,
  training_dataset_id TEXT,
  training_samples_count INTEGER,
  hyperparameters JSONB,
  
  -- Performance
  validation_metrics JSONB, -- accuracy, f1, etc.
  
  -- Deployment
  stage TEXT DEFAULT 'development' CHECK (stage IN ('development', 'staging', 'production', 'archived')),
  deployment_config JSONB,
  model_artifact_url TEXT, -- S3 URL
  
  -- Serving
  endpoint_url TEXT,
  is_deployed BOOLEAN DEFAULT false,
  deployment_replicas INTEGER DEFAULT 1,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(model_name, version)
);

CREATE INDEX idx_model_registry_name ON ml_model_registry(model_name);
CREATE INDEX idx_model_registry_stage ON ml_model_registry(stage);

-- =============================================
-- ML Monitoring Metrics Table
-- =============================================
CREATE TABLE IF NOT EXISTS ml_monitoring_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  endpoint TEXT,
  
  -- Time window
  timestamp TIMESTAMPTZ NOT NULL,
  window_minutes INTEGER DEFAULT 5,
  
  -- Request metrics
  total_requests INTEGER DEFAULT 0,
  successful_requests INTEGER DEFAULT 0,
  failed_requests INTEGER DEFAULT 0,
  error_rate DECIMAL(5,2),
  
  -- Latency metrics (ms)
  p50_latency_ms INTEGER,
  p95_latency_ms INTEGER,
  p99_latency_ms INTEGER,
  avg_latency_ms INTEGER,
  max_latency_ms INTEGER,
  
  -- Throughput
  requests_per_second DECIMAL(10,2),
  
  -- Resource usage
  cpu_usage_percent DECIMAL(5,2),
  memory_usage_mb DECIMAL(10,2),
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_monitoring_model ON ml_monitoring_metrics(model_name, model_version);
CREATE INDEX idx_monitoring_timestamp ON ml_monitoring_metrics(timestamp DESC);

-- =============================================
-- ML Feature Store Table
-- =============================================
CREATE TABLE IF NOT EXISTS ml_feature_store (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  feature_group TEXT NOT NULL, -- 'customer_features', 'invoice_features'
  feature_name TEXT NOT NULL,
  feature_version INTEGER DEFAULT 1,
  
  -- Feature definition
  feature_type TEXT NOT NULL, -- 'numerical', 'categorical', 'boolean', 'embedding'
  data_type TEXT NOT NULL, -- 'float', 'integer', 'string', 'array'
  description TEXT,
  
  -- Transformation
  transformation_logic JSONB, -- SQL or function definition
  dependencies TEXT[], -- Other features needed
  
  -- Metadata
  owner TEXT,
  tags TEXT[],
  
  -- Serving
  online_serving_enabled BOOLEAN DEFAULT true,
  offline_serving_enabled BOOLEAN DEFAULT true,
  ttl_hours INTEGER, -- Cache TTL
  
  -- Statistics
  null_percentage DECIMAL(5,2),
  unique_values_count INTEGER,
  min_value DECIMAL(15,2),
  max_value DECIMAL(15,2),
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(feature_group, feature_name, feature_version)
);

CREATE INDEX idx_feature_store_group ON ml_feature_store(feature_group);
CREATE INDEX idx_feature_store_serving ON ml_feature_store(online_serving_enabled, offline_serving_enabled);

-- =============================================
-- ML Experiments Table
-- =============================================
CREATE TABLE IF NOT EXISTS ml_experiments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  experiment_name TEXT NOT NULL,
  run_id TEXT UNIQUE NOT NULL, -- UUID for this specific run
  
  -- Model info
  model_type TEXT NOT NULL,
  algorithm TEXT,
  
  -- Parameters
  hyperparameters JSONB,
  random_seed INTEGER,
  
  -- Data
  training_dataset_id TEXT,
  training_samples INTEGER,
  validation_samples INTEGER,
  test_samples INTEGER,
  
  -- Results
  metrics JSONB, -- accuracy, f1, precision, recall, etc.
  training_duration_minutes INTEGER,
  
  -- Artifacts
  model_artifact_url TEXT,
  logs_url TEXT,
  
  -- Metadata
  created_by TEXT,
  tags TEXT[],
  notes TEXT,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_experiments_name ON ml_experiments(experiment_name);
CREATE INDEX idx_experiments_created ON ml_experiments(created_at DESC);

-- =============================================
-- ML Cost Tracking Table
-- =============================================
CREATE TABLE IF NOT EXISTS ml_cost_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Resource identifier
  resource_type TEXT NOT NULL, -- 'bedrock_llm', 'bedrock_embedding', 'compute', 'storage'
  resource_name TEXT, -- Model name or service
  
  -- Time period
  billing_date DATE NOT NULL,
  billing_hour INTEGER, -- 0-23 for hourly tracking
  
  -- Usage
  request_count INTEGER DEFAULT 0,
  tokens_consumed BIGINT DEFAULT 0,
  compute_hours DECIMAL(10,4) DEFAULT 0,
  storage_gb DECIMAL(10,2) DEFAULT 0,
  
  -- Cost (USD)
  cost_usd DECIMAL(10,4) DEFAULT 0,
  
  -- Breakdown
  cost_breakdown JSONB, -- Detailed cost components
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(resource_type, resource_name, billing_date, billing_hour)
);

CREATE INDEX idx_cost_tracking_date ON ml_cost_tracking(billing_date DESC);
CREATE INDEX idx_cost_tracking_resource ON ml_cost_tracking(resource_type, resource_name);

-- =============================================
-- Compliance Audit Log Table
-- =============================================
CREATE TABLE IF NOT EXISTS compliance_audit_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Event info
  event_type TEXT NOT NULL, -- 'model_inference', 'data_access', 'model_training', 'api_call'
  event_category TEXT, -- 'ai_operation', 'data_processing', 'user_action'
  
  -- Actor
  user_id UUID,
  organization_id UUID,
  ip_address INET,
  user_agent TEXT,
  
  -- Resource
  resource_type TEXT, -- 'model', 'data', 'api_endpoint'
  resource_id TEXT,
  
  -- Action
  action TEXT NOT NULL, -- 'predict', 'train', 'read', 'write', 'delete'
  action_details JSONB,
  
  -- Data governance
  data_classification TEXT, -- 'public', 'internal', 'confidential', 'restricted'
  data_region TEXT, -- 'ap-south-1', 'us-east-1'
  contains_pii BOOLEAN DEFAULT false,
  
  -- Compliance
  gdpr_compliant BOOLEAN DEFAULT true,
  retention_days INTEGER,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_log_event ON compliance_audit_log(event_type);
CREATE INDEX idx_audit_log_user ON compliance_audit_log(user_id);
CREATE INDEX idx_audit_log_org ON compliance_audit_log(organization_id);
CREATE INDEX idx_audit_log_created ON compliance_audit_log(created_at DESC);
CREATE INDEX idx_audit_log_pii ON compliance_audit_log(contains_pii);

-- =============================================
-- ML Pipeline Runs Table
-- =============================================
CREATE TABLE IF NOT EXISTS ml_pipeline_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  pipeline_name TEXT NOT NULL, -- 'data_ingestion', 'feature_engineering', 'model_training'
  run_id TEXT UNIQUE NOT NULL,
  
  -- Configuration
  pipeline_config JSONB,
  
  -- Status
  status TEXT DEFAULT 'running' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  duration_minutes INTEGER,
  
  -- Results
  output_artifacts JSONB, -- URLs to output files
  metrics JSONB,
  error_message TEXT,
  
  -- Lineage
  upstream_run_ids TEXT[], -- Dependencies
  downstream_run_ids TEXT[], -- Consumers
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_pipeline_runs_name ON ml_pipeline_runs(pipeline_name);
CREATE INDEX idx_pipeline_runs_status ON ml_pipeline_runs(status);

-- =============================================
-- ML Alerts Table
-- =============================================
CREATE TABLE IF NOT EXISTS ml_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  alert_type TEXT NOT NULL, -- 'high_latency', 'high_error_rate', 'cost_spike', 'drift', 'downtime'
  severity TEXT CHECK (severity IN ('info', 'warning', 'error', 'critical')),
  
  -- Subject
  model_name TEXT,
  endpoint TEXT,
  
  -- Alert details
  title TEXT NOT NULL,
  description TEXT,
  metric_value DECIMAL(15,2),
  threshold_value DECIMAL(15,2),
  
  -- Status
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  acknowledged_by TEXT,
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  
  -- Notifications
  notification_sent BOOLEAN DEFAULT false,
  notification_channels TEXT[], -- 'email', 'slack', 'pagerduty'
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ml_alerts_type ON ml_alerts(alert_type);
CREATE INDEX idx_ml_alerts_severity ON ml_alerts(severity);
CREATE INDEX idx_ml_alerts_status ON ml_alerts(status);

-- =============================================
-- Triggers
-- =============================================
CREATE OR REPLACE FUNCTION update_mlops_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_model_registry_updated_at
  BEFORE UPDATE ON ml_model_registry
  FOR EACH ROW
  EXECUTE FUNCTION update_mlops_updated_at();

CREATE TRIGGER trigger_feature_store_updated_at
  BEFORE UPDATE ON ml_feature_store
  FOR EACH ROW
  EXECUTE FUNCTION update_mlops_updated_at();

COMMENT ON TABLE ml_model_registry IS 'MLOps model registry with versioning and deployment tracking';
COMMENT ON TABLE ml_monitoring_metrics IS 'Real-time model performance and infrastructure metrics';
COMMENT ON TABLE ml_feature_store IS 'Centralized feature management with online/offline serving';
COMMENT ON TABLE ml_experiments IS 'Experiment tracking for reproducibility';
COMMENT ON TABLE ml_cost_tracking IS 'AI infrastructure cost monitoring and optimization';
COMMENT ON TABLE compliance_audit_log IS 'Complete audit trail for compliance (GDPR-ready)';
COMMENT ON TABLE ml_pipeline_runs IS 'Data pipeline execution tracking with lineage';
COMMENT ON TABLE ml_alerts IS 'Automated alerting for ML infrastructure issues';
