-- Compliance and GDPR Features Migration
-- This migration adds tables for data export requests, data deletion requests,
-- user consents, privacy policy versions, and data retention policies

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Data Export Requests Table
CREATE TABLE IF NOT EXISTS data_export_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    request_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    export_url TEXT,
    completed_date TIMESTAMP WITH TIME ZONE,
    requested_by UUID NOT NULL REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Data Deletion Requests Table (Right to be Forgotten)
CREATE TABLE IF NOT EXISTS data_deletion_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    request_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'approved', 'processing', 'completed', 'rejected')),
    reason TEXT,
    approved_by UUID REFERENCES auth.users(id),
    approved_date TIMESTAMP WITH TIME ZONE,
    completed_date TIMESTAMP WITH TIME ZONE,
    requested_by UUID NOT NULL REFERENCES auth.users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User Consents Table
CREATE TABLE IF NOT EXISTS user_consents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    consent_type VARCHAR(50) NOT NULL CHECK (consent_type IN ('privacy_policy', 'terms_of_service', 'marketing', 'data_processing', 'cookies')),
    consent_given BOOLEAN NOT NULL,
    consent_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    version VARCHAR(20),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Privacy Policy Versions Table
CREATE TABLE IF NOT EXISTS privacy_policy_versions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    version VARCHAR(20) NOT NULL UNIQUE,
    content TEXT NOT NULL,
    effective_date TIMESTAMP WITH TIME ZONE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Data Retention Policies Table
CREATE TABLE IF NOT EXISTS data_retention_policies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id),
    data_type VARCHAR(100) NOT NULL,
    retention_period_days INTEGER NOT NULL CHECK (retention_period_days > 0),
    deletion_method VARCHAR(20) NOT NULL CHECK (deletion_method IN ('soft_delete', 'hard_delete', 'anonymize')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(company_id, data_type)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_data_export_requests_user_id ON data_export_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_data_export_requests_status ON data_export_requests(status);
CREATE INDEX IF NOT EXISTS idx_data_export_requests_request_date ON data_export_requests(request_date DESC);

CREATE INDEX IF NOT EXISTS idx_data_deletion_requests_user_id ON data_deletion_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_data_deletion_requests_status ON data_deletion_requests(status);
CREATE INDEX IF NOT EXISTS idx_data_deletion_requests_request_date ON data_deletion_requests(request_date DESC);

CREATE INDEX IF NOT EXISTS idx_user_consents_user_id ON user_consents(user_id);
CREATE INDEX IF NOT EXISTS idx_user_consents_consent_type ON user_consents(consent_type);
CREATE INDEX IF NOT EXISTS idx_user_consents_consent_date ON user_consents(consent_date DESC);

CREATE INDEX IF NOT EXISTS idx_privacy_policy_versions_is_current ON privacy_policy_versions(is_current) WHERE is_current = TRUE;
CREATE INDEX IF NOT EXISTS idx_privacy_policy_versions_effective_date ON privacy_policy_versions(effective_date DESC);

CREATE INDEX IF NOT EXISTS idx_data_retention_policies_company_id ON data_retention_policies(company_id);
CREATE INDEX IF NOT EXISTS idx_data_retention_policies_is_active ON data_retention_policies(is_active) WHERE is_active = TRUE;

-- Row Level Security (RLS) Policies

-- Data Export Requests RLS
ALTER TABLE data_export_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own export requests"
    ON data_export_requests FOR SELECT
    USING (
        auth.uid() = user_id OR
        auth.uid() = requested_by OR
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Users can create export requests"
    ON data_export_requests FOR INSERT
    WITH CHECK (auth.uid() = requested_by);

CREATE POLICY "Admins can update export requests"
    ON data_export_requests FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('admin', 'super_admin')
        )
    );

-- Data Deletion Requests RLS
ALTER TABLE data_deletion_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own deletion requests"
    ON data_deletion_requests FOR SELECT
    USING (
        auth.uid() = user_id OR
        auth.uid() = requested_by OR
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Users can create deletion requests"
    ON data_deletion_requests FOR INSERT
    WITH CHECK (auth.uid() = requested_by);

CREATE POLICY "Admins can update deletion requests"
    ON data_deletion_requests FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('admin', 'super_admin')
        )
    );

-- User Consents RLS
ALTER TABLE user_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own consents"
    ON user_consents FOR SELECT
    USING (
        auth.uid() = user_id OR
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "Users can create their own consents"
    ON user_consents FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Privacy Policy Versions RLS
ALTER TABLE privacy_policy_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view privacy policy versions"
    ON privacy_policy_versions FOR SELECT
    USING (TRUE);

CREATE POLICY "Only admins can manage privacy policy versions"
    ON privacy_policy_versions FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('admin', 'super_admin')
        )
    );

-- Data Retention Policies RLS
ALTER TABLE data_retention_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view retention policies for their company"
    ON data_retention_policies FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.company_id = data_retention_policies.company_id
        )
    );

CREATE POLICY "Admins can manage retention policies"
    ON data_retention_policies FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.company_id = data_retention_policies.company_id
            AND profiles.role IN ('admin', 'super_admin')
        )
    );

-- Functions

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_compliance_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_data_export_requests_updated_at
    BEFORE UPDATE ON data_export_requests
    FOR EACH ROW
    EXECUTE FUNCTION update_compliance_updated_at();

CREATE TRIGGER update_data_deletion_requests_updated_at
    BEFORE UPDATE ON data_deletion_requests
    FOR EACH ROW
    EXECUTE FUNCTION update_compliance_updated_at();

CREATE TRIGGER update_data_retention_policies_updated_at
    BEFORE UPDATE ON data_retention_policies
    FOR EACH ROW
    EXECUTE FUNCTION update_compliance_updated_at();

-- Function to check if user has valid consent
CREATE OR REPLACE FUNCTION has_valid_consent(
    p_user_id UUID,
    p_consent_type VARCHAR,
    p_required_version VARCHAR DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
    v_consent user_consents;
BEGIN
    SELECT * INTO v_consent
    FROM user_consents
    WHERE user_id = p_user_id
    AND consent_type = p_consent_type
    ORDER BY consent_date DESC
    LIMIT 1;

    IF v_consent IS NULL OR NOT v_consent.consent_given THEN
        RETURN FALSE;
    END IF;

    IF p_required_version IS NOT NULL AND v_consent.version != p_required_version THEN
        RETURN FALSE;
    END IF;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get expired data based on retention policies
CREATE OR REPLACE FUNCTION get_expired_data(p_company_id UUID)
RETURNS TABLE (
    policy_id UUID,
    data_type VARCHAR,
    retention_period_days INTEGER,
    cutoff_date TIMESTAMP WITH TIME ZONE,
    deletion_method VARCHAR
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        drp.id,
        drp.data_type,
        drp.retention_period_days,
        NOW() - (drp.retention_period_days || ' days')::INTERVAL,
        drp.deletion_method
    FROM data_retention_policies drp
    WHERE drp.company_id = p_company_id
    AND drp.is_active = TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Insert default retention policies for common data types
INSERT INTO data_retention_policies (company_id, data_type, retention_period_days, deletion_method, is_active)
SELECT 
    c.id,
    'audit_logs',
    2555, -- 7 years
    'hard_delete',
    TRUE
FROM companies c
WHERE NOT EXISTS (
    SELECT 1 FROM data_retention_policies
    WHERE company_id = c.id AND data_type = 'audit_logs'
);

INSERT INTO data_retention_policies (company_id, data_type, retention_period_days, deletion_method, is_active)
SELECT 
    c.id,
    'session_logs',
    90, -- 90 days
    'hard_delete',
    TRUE
FROM companies c
WHERE NOT EXISTS (
    SELECT 1 FROM data_retention_policies
    WHERE company_id = c.id AND data_type = 'session_logs'
);

-- Insert initial privacy policy version
INSERT INTO privacy_policy_versions (version, content, effective_date, is_current)
VALUES (
    '1.0',
    'Privacy Policy Version 1.0 - Initial version. Please update with your actual privacy policy content.',
    NOW(),
    TRUE
)
ON CONFLICT (version) DO NOTHING;

-- Comments for documentation
COMMENT ON TABLE data_export_requests IS 'Tracks GDPR data export requests from users';
COMMENT ON TABLE data_deletion_requests IS 'Tracks right to be forgotten requests (GDPR Article 17)';
COMMENT ON TABLE user_consents IS 'Records user consent for various purposes (GDPR compliance)';
COMMENT ON TABLE privacy_policy_versions IS 'Stores different versions of privacy policy';
COMMENT ON TABLE data_retention_policies IS 'Defines data retention periods and deletion methods';

COMMENT ON COLUMN data_export_requests.export_url IS 'URL or path to the exported data file';
COMMENT ON COLUMN data_deletion_requests.reason IS 'Reason for deletion request or rejection';
COMMENT ON COLUMN user_consents.version IS 'Version of the policy/terms that user consented to';
COMMENT ON COLUMN data_retention_policies.retention_period_days IS 'Number of days to retain data before deletion';
COMMENT ON COLUMN data_retention_policies.deletion_method IS 'Method to use when deleting expired data';

-- Grant necessary permissions
GRANT SELECT, INSERT ON data_export_requests TO authenticated;
GRANT SELECT, INSERT ON data_deletion_requests TO authenticated;
GRANT SELECT, INSERT ON user_consents TO authenticated;
GRANT SELECT ON privacy_policy_versions TO authenticated;
GRANT SELECT ON data_retention_policies TO authenticated;

-- Completion message
DO $$
BEGIN
    RAISE NOTICE 'Compliance migration completed successfully';
    RAISE NOTICE 'Created tables: data_export_requests, data_deletion_requests, user_consents, privacy_policy_versions, data_retention_policies';
    RAISE NOTICE 'Created indexes for performance optimization';
    RAISE NOTICE 'Enabled Row Level Security (RLS) on all tables';
    RAISE NOTICE 'Created helper functions for consent checking and data retention';
END $$;
