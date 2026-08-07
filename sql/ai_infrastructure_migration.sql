-- AI Infrastructure Migration
-- This migration creates the foundational database schema for AI services
-- including model management, training data, user behavior tracking, and compliance records

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For fuzzy text matching

-- ============================================================================
-- AI Models Table
-- Stores metadata about trained AI/ML models
-- ============================================================================
CREATE TABLE IF NOT EXISTS ai_models (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    version VARCHAR(50) NOT NULL,
    model_type VARCHAR(100) NOT NULL, -- 'demand_forecast', 'credit_scoring', 'fraud_detection', 'nlp_intent', 'pricing_optimization'
    description TEXT,
    file_path TEXT, -- Path to model file in storage
    file_size BIGINT, -- Size in bytes
    framework VARCHAR(50), -- 'tensorflow', 'scikit-learn', 'prophet', 'pytorch'
    input_schema JSONB, -- Expected input format
    output_schema JSONB, -- Expected output format
    hyperparameters JSONB, -- Model configuration
    training_metrics JSONB, -- Accuracy, precision, recall, etc.
    status VARCHAR(50) DEFAULT 'training', -- 'training', 'active', 'deprecated', 'failed'
    trained_at TIMESTAMP WITH TIME ZONE,
    deployed_at TIMESTAMP WITH TIME ZONE,
    last_used_at TIMESTAMP WITH TIME ZONE,
    usage_count INTEGER DEFAULT 0,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    
    CONSTRAINT unique_model_version UNIQUE(name, version, company_id)
);

-- Indexes for ai_models
CREATE INDEX idx_ai_models_type ON ai_models(model_type);
CREATE INDEX idx_ai_models_status ON ai_models(status);
CREATE INDEX idx_ai_models_company ON ai_models(company_id);
CREATE INDEX idx_ai_models_created_at ON ai_models(created_at DESC);

-- ============================================================================
-- AI Training Data Table
-- Stores datasets used for training and retraining models
-- ============================================================================
CREATE TABLE IF NOT EXISTS ai_training_data (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_id UUID REFERENCES ai_models(id) ON DELETE CASCADE,
    data_type VARCHAR(100) NOT NULL, -- 'sales_history', 'payment_history', 'inventory_movements', 'customer_behavior'
    data_source VARCHAR(255), -- Source table or external system
    record_count INTEGER,
    date_range_start DATE,
    date_range_end DATE,
    features JSONB, -- Feature columns used
    labels JSONB, -- Target variables
    data_quality_score DECIMAL(5,2), -- 0-100 score
    preprocessing_steps JSONB, -- Transformations applied
    file_path TEXT, -- Path to training data file
    file_size BIGINT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Indexes for ai_training_data
CREATE INDEX idx_ai_training_data_model ON ai_training_data(model_id);
CREATE INDEX idx_ai_training_data_type ON ai_training_data(data_type);
CREATE INDEX idx_ai_training_data_company ON ai_training_data(company_id);
CREATE INDEX idx_ai_training_data_date_range ON ai_training_data(date_range_start, date_range_end);

-- ============================================================================
-- User Behavior Profiles Table
-- Tracks user interaction patterns for personalization and smart defaults
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_behavior_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    profile_type VARCHAR(100) NOT NULL, -- 'navigation', 'transaction', 'preference', 'workflow'
    behavior_data JSONB NOT NULL, -- Detailed behavior metrics
    frequency_data JSONB, -- Action frequencies
    pattern_data JSONB, -- Detected patterns
    last_action_at TIMESTAMP WITH TIME ZONE,
    action_count INTEGER DEFAULT 0,
    confidence_score DECIMAL(5,2), -- 0-100 confidence in pattern
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    
    CONSTRAINT unique_user_profile_type UNIQUE(user_id, profile_type, company_id)
);

-- Indexes for user_behavior_profiles
CREATE INDEX idx_user_behavior_user ON user_behavior_profiles(user_id);
CREATE INDEX idx_user_behavior_type ON user_behavior_profiles(profile_type);
CREATE INDEX idx_user_behavior_company ON user_behavior_profiles(company_id);
CREATE INDEX idx_user_behavior_updated ON user_behavior_profiles(updated_at DESC);
CREATE INDEX idx_user_behavior_data ON user_behavior_profiles USING gin(behavior_data);

-- ============================================================================
-- Seasonal Patterns Table
-- Stores detected seasonal and festival-based demand patterns
-- ============================================================================
CREATE TABLE IF NOT EXISTS seasonal_patterns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pattern_type VARCHAR(100) NOT NULL, -- 'festival', 'seasonal', 'weekly', 'monthly'
    pattern_name VARCHAR(255) NOT NULL, -- 'Diwali', 'Summer', 'Weekend', etc.
    region VARCHAR(100), -- 'north', 'south', 'east', 'west', 'all'
    product_category VARCHAR(255),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    demand_multiplier DECIMAL(10,4) NOT NULL, -- e.g., 2.5 for 150% increase
    start_date DATE,
    end_date DATE,
    peak_date DATE,
    historical_data JSONB, -- Past years' data
    confidence_level DECIMAL(5,2), -- 0-100 confidence
    affected_categories TEXT[], -- Array of category names
    notes TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Indexes for seasonal_patterns
CREATE INDEX idx_seasonal_patterns_type ON seasonal_patterns(pattern_type);
CREATE INDEX idx_seasonal_patterns_region ON seasonal_patterns(region);
CREATE INDEX idx_seasonal_patterns_category ON seasonal_patterns(product_category);
CREATE INDEX idx_seasonal_patterns_product ON seasonal_patterns(product_id);
CREATE INDEX idx_seasonal_patterns_dates ON seasonal_patterns(start_date, end_date);
CREATE INDEX idx_seasonal_patterns_company ON seasonal_patterns(company_id);
CREATE INDEX idx_seasonal_patterns_active ON seasonal_patterns(is_active) WHERE is_active = true;

-- ============================================================================
-- GST Compliance Records Table
-- Audit trail for all GST-related AI operations and validations
-- ============================================================================
CREATE TABLE IF NOT EXISTS gst_compliance_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    record_type VARCHAR(100) NOT NULL, -- 'classification', 'validation', 'filing', 'reconciliation'
    transaction_id UUID, -- Reference to invoice, purchase, etc.
    transaction_type VARCHAR(50), -- 'sale', 'purchase', 'expense'
    gstin VARCHAR(15),
    gstin_validation_status VARCHAR(50), -- 'valid', 'invalid', 'pending', 'not_checked'
    gstin_validation_date TIMESTAMP WITH TIME ZONE,
    hsn_code VARCHAR(20),
    gst_rate DECIMAL(5,2),
    gst_classification VARCHAR(100), -- 'B2B', 'B2C', 'export', 'import'
    cgst_amount DECIMAL(15,2),
    sgst_amount DECIMAL(15,2),
    igst_amount DECIMAL(15,2),
    cess_amount DECIMAL(15,2),
    itc_eligible BOOLEAN,
    itc_amount DECIMAL(15,2),
    place_of_supply VARCHAR(100),
    reverse_charge BOOLEAN DEFAULT false,
    ai_confidence DECIMAL(5,2), -- AI classification confidence
    manual_override BOOLEAN DEFAULT false,
    override_reason TEXT,
    filing_period VARCHAR(10), -- MMYYYY format
    filing_status VARCHAR(50), -- 'pending', 'filed', 'accepted', 'rejected'
    filing_date TIMESTAMP WITH TIME ZONE,
    reconciliation_status VARCHAR(50), -- 'matched', 'mismatched', 'pending'
    reconciliation_notes TEXT,
    error_details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Indexes for gst_compliance_records
CREATE INDEX idx_gst_compliance_type ON gst_compliance_records(record_type);
CREATE INDEX idx_gst_compliance_transaction ON gst_compliance_records(transaction_id);
CREATE INDEX idx_gst_compliance_gstin ON gst_compliance_records(gstin);
CREATE INDEX idx_gst_compliance_period ON gst_compliance_records(filing_period);
CREATE INDEX idx_gst_compliance_status ON gst_compliance_records(filing_status);
CREATE INDEX idx_gst_compliance_company ON gst_compliance_records(company_id);
CREATE INDEX idx_gst_compliance_created ON gst_compliance_records(created_at DESC);
CREATE INDEX idx_gst_compliance_validation ON gst_compliance_records(gstin_validation_status);

-- ============================================================================
-- AI Predictions Audit Trail Table
-- Tracks all AI predictions for monitoring and improvement
-- ============================================================================
CREATE TABLE IF NOT EXISTS ai_predictions_audit (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_id UUID REFERENCES ai_models(id) ON DELETE SET NULL,
    prediction_type VARCHAR(100) NOT NULL, -- 'demand_forecast', 'credit_score', 'fraud_alert', 'price_recommendation'
    input_data JSONB NOT NULL,
    prediction_output JSONB NOT NULL,
    confidence_score DECIMAL(5,2),
    actual_outcome JSONB, -- Actual result for accuracy tracking
    prediction_accuracy DECIMAL(5,2), -- Calculated after outcome known
    execution_time_ms INTEGER, -- Prediction latency
    user_feedback VARCHAR(50), -- 'accepted', 'rejected', 'modified'
    user_feedback_notes TEXT,
    context JSONB, -- Additional context about the prediction
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    outcome_recorded_at TIMESTAMP WITH TIME ZONE,
    user_id UUID REFERENCES auth.users(id),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Indexes for ai_predictions_audit
CREATE INDEX idx_ai_predictions_model ON ai_predictions_audit(model_id);
CREATE INDEX idx_ai_predictions_type ON ai_predictions_audit(prediction_type);
CREATE INDEX idx_ai_predictions_user ON ai_predictions_audit(user_id);
CREATE INDEX idx_ai_predictions_company ON ai_predictions_audit(company_id);
CREATE INDEX idx_ai_predictions_created ON ai_predictions_audit(created_at DESC);
CREATE INDEX idx_ai_predictions_feedback ON ai_predictions_audit(user_feedback);
CREATE INDEX idx_ai_predictions_accuracy ON ai_predictions_audit(prediction_accuracy) WHERE prediction_accuracy IS NOT NULL;

-- ============================================================================
-- AI Service Logs Table
-- Operational logs for AI services monitoring
-- ============================================================================
CREATE TABLE IF NOT EXISTS ai_service_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    service_name VARCHAR(100) NOT NULL, -- 'inventory_intelligence', 'gst_engine', 'nlp_engine', etc.
    operation VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL, -- 'success', 'error', 'warning'
    execution_time_ms INTEGER,
    error_message TEXT,
    error_stack TEXT,
    request_data JSONB,
    response_data JSONB,
    user_id UUID REFERENCES auth.users(id),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for ai_service_logs
CREATE INDEX idx_ai_service_logs_service ON ai_service_logs(service_name);
CREATE INDEX idx_ai_service_logs_status ON ai_service_logs(status);
CREATE INDEX idx_ai_service_logs_created ON ai_service_logs(created_at DESC);
CREATE INDEX idx_ai_service_logs_company ON ai_service_logs(company_id);

-- ============================================================================
-- AI Feature Flags Table
-- Control AI feature rollout and A/B testing
-- ============================================================================
CREATE TABLE IF NOT EXISTS ai_feature_flags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    feature_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_enabled BOOLEAN DEFAULT false,
    rollout_percentage INTEGER DEFAULT 0, -- 0-100
    target_companies UUID[], -- Specific companies to enable for
    target_users UUID[], -- Specific users to enable for
    config JSONB, -- Feature-specific configuration
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id)
);

-- Indexes for ai_feature_flags
CREATE INDEX idx_ai_feature_flags_enabled ON ai_feature_flags(is_enabled);
CREATE INDEX idx_ai_feature_flags_name ON ai_feature_flags(feature_name);

-- ============================================================================
-- Update Triggers
-- ============================================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply update triggers
CREATE TRIGGER update_ai_models_updated_at BEFORE UPDATE ON ai_models
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_behavior_profiles_updated_at BEFORE UPDATE ON user_behavior_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_seasonal_patterns_updated_at BEFORE UPDATE ON seasonal_patterns
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_gst_compliance_records_updated_at BEFORE UPDATE ON gst_compliance_records
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ai_feature_flags_updated_at BEFORE UPDATE ON ai_feature_flags
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE ai_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_training_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_behavior_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE seasonal_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE gst_compliance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_predictions_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_service_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_feature_flags ENABLE ROW LEVEL SECURITY;

-- Policies for ai_models
CREATE POLICY ai_models_company_isolation ON ai_models
    FOR ALL USING (company_id = current_setting('app.current_company_id')::UUID);

-- Policies for ai_training_data
CREATE POLICY ai_training_data_company_isolation ON ai_training_data
    FOR ALL USING (company_id = current_setting('app.current_company_id')::UUID);

-- Policies for user_behavior_profiles
CREATE POLICY user_behavior_profiles_company_isolation ON user_behavior_profiles
    FOR ALL USING (company_id = current_setting('app.current_company_id')::UUID);

-- Policies for seasonal_patterns
CREATE POLICY seasonal_patterns_company_isolation ON seasonal_patterns
    FOR ALL USING (company_id = current_setting('app.current_company_id')::UUID);

-- Policies for gst_compliance_records
CREATE POLICY gst_compliance_records_company_isolation ON gst_compliance_records
    FOR ALL USING (company_id = current_setting('app.current_company_id')::UUID);

-- Policies for ai_predictions_audit
CREATE POLICY ai_predictions_audit_company_isolation ON ai_predictions_audit
    FOR ALL USING (company_id = current_setting('app.current_company_id')::UUID);

-- Policies for ai_service_logs
CREATE POLICY ai_service_logs_company_isolation ON ai_service_logs
    FOR ALL USING (company_id = current_setting('app.current_company_id')::UUID);

-- Policies for ai_feature_flags (global, no company isolation)
CREATE POLICY ai_feature_flags_read_all ON ai_feature_flags
    FOR SELECT USING (true);

CREATE POLICY ai_feature_flags_admin_only ON ai_feature_flags
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM user_roles ur
            JOIN roles r ON ur.role_id = r.id
            WHERE ur.user_id = auth.uid()
            AND r.name = 'admin'
        )
    );

-- ============================================================================
-- Helper Functions
-- ============================================================================

-- Function to get active AI model by type
CREATE OR REPLACE FUNCTION get_active_ai_model(p_model_type VARCHAR)
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    version VARCHAR,
    file_path TEXT,
    hyperparameters JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        m.id,
        m.name,
        m.version,
        m.file_path,
        m.hyperparameters
    FROM ai_models m
    WHERE m.model_type = p_model_type
    AND m.status = 'active'
    AND m.company_id = current_setting('app.current_company_id')::UUID
    ORDER BY m.deployed_at DESC
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to log AI prediction
CREATE OR REPLACE FUNCTION log_ai_prediction(
    p_model_id UUID,
    p_prediction_type VARCHAR,
    p_input_data JSONB,
    p_prediction_output JSONB,
    p_confidence_score DECIMAL,
    p_user_id UUID,
    p_company_id UUID
) RETURNS UUID AS $$
DECLARE
    v_prediction_id UUID;
BEGIN
    INSERT INTO ai_predictions_audit (
        model_id,
        prediction_type,
        input_data,
        prediction_output,
        confidence_score,
        user_id,
        company_id
    ) VALUES (
        p_model_id,
        p_prediction_type,
        p_input_data,
        p_prediction_output,
        p_confidence_score,
        p_user_id,
        p_company_id
    ) RETURNING id INTO v_prediction_id;
    
    -- Update model usage count
    UPDATE ai_models
    SET usage_count = usage_count + 1,
        last_used_at = NOW()
    WHERE id = p_model_id;
    
    RETURN v_prediction_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update prediction accuracy
CREATE OR REPLACE FUNCTION update_prediction_accuracy(
    p_prediction_id UUID,
    p_actual_outcome JSONB,
    p_accuracy DECIMAL
) RETURNS VOID AS $$
BEGIN
    UPDATE ai_predictions_audit
    SET actual_outcome = p_actual_outcome,
        prediction_accuracy = p_accuracy,
        outcome_recorded_at = NOW()
    WHERE id = p_prediction_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- Initial Data - Indian Festivals
-- ============================================================================

-- Insert common Indian festivals as seasonal patterns
INSERT INTO seasonal_patterns (pattern_type, pattern_name, region, demand_multiplier, start_date, end_date, peak_date, affected_categories, company_id)
SELECT 
    'festival',
    festival_name,
    festival_region,
    multiplier,
    start_dt,
    end_dt,
    peak_dt,
    categories,
    c.id
FROM (VALUES
    ('Diwali', 'all', 2.5, '2024-10-20'::DATE, '2024-11-05'::DATE, '2024-11-01'::DATE, ARRAY['sweets', 'gifts', 'electronics', 'clothing', 'decorations']),
    ('Holi', 'north', 1.8, '2024-03-20'::DATE, '2024-03-28'::DATE, '2024-03-25'::DATE, ARRAY['colors', 'sweets', 'beverages', 'snacks']),
    ('Eid', 'all', 2.0, '2024-04-05'::DATE, '2024-04-15'::DATE, '2024-04-11'::DATE, ARRAY['clothing', 'food', 'gifts', 'sweets']),
    ('Pongal', 'south', 1.9, '2024-01-12'::DATE, '2024-01-18'::DATE, '2024-01-15'::DATE, ARRAY['rice', 'sugarcane', 'traditional-items', 'clothing']),
    ('Onam', 'kerala', 2.2, '2024-09-10'::DATE, '2024-09-20'::DATE, '2024-09-15'::DATE, ARRAY['flowers', 'vegetables', 'clothing', 'traditional-items']),
    ('Durga Puja', 'east', 2.3, '2024-10-05'::DATE, '2024-10-15'::DATE, '2024-10-10'::DATE, ARRAY['clothing', 'jewelry', 'sweets', 'decorations']),
    ('Christmas', 'all', 1.7, '2024-12-15'::DATE, '2024-12-31'::DATE, '2024-12-25'::DATE, ARRAY['gifts', 'decorations', 'food', 'clothing']),
    ('Raksha Bandhan', 'north', 1.5, '2024-08-15'::DATE, '2024-08-22'::DATE, '2024-08-19'::DATE, ARRAY['gifts', 'sweets', 'clothing'])
) AS festivals(festival_name, festival_region, multiplier, start_dt, end_dt, peak_dt, categories)
CROSS JOIN companies c
WHERE NOT EXISTS (
    SELECT 1 FROM seasonal_patterns sp
    WHERE sp.pattern_name = festivals.festival_name
    AND sp.company_id = c.id
);

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE ai_models IS 'Stores metadata about trained AI/ML models used across the system';
COMMENT ON TABLE ai_training_data IS 'Datasets used for training and retraining AI models';
COMMENT ON TABLE user_behavior_profiles IS 'User interaction patterns for personalization and smart defaults';
COMMENT ON TABLE seasonal_patterns IS 'Seasonal and festival-based demand patterns for inventory forecasting';
COMMENT ON TABLE gst_compliance_records IS 'Audit trail for GST-related AI operations and validations';
COMMENT ON TABLE ai_predictions_audit IS 'Tracks all AI predictions for monitoring and accuracy measurement';
COMMENT ON TABLE ai_service_logs IS 'Operational logs for AI services monitoring and debugging';
COMMENT ON TABLE ai_feature_flags IS 'Controls AI feature rollout and A/B testing';

-- Migration complete
