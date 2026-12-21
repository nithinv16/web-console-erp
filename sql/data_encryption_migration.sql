-- =====================================================
-- Data Encryption Migration
-- =====================================================
-- Description: Database schema for encryption key management
-- Requirements: 17.2, 17.3
-- =====================================================

-- Create encryption_keys table for key metadata
CREATE TABLE IF NOT EXISTS encryption_keys (
    id TEXT PRIMARY KEY,
    version TEXT NOT NULL,
    algorithm TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    status TEXT NOT NULL CHECK (status IN ('active', 'rotated', 'revoked')),
    purpose TEXT NOT NULL,
    created_by UUID REFERENCES auth.users(id),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_encryption_keys_status ON encryption_keys(status);
CREATE INDEX IF NOT EXISTS idx_encryption_keys_purpose ON encryption_keys(purpose);
CREATE INDEX IF NOT EXISTS idx_encryption_keys_created_at ON encryption_keys(created_at);
CREATE INDEX IF NOT EXISTS idx_encryption_keys_expires_at ON encryption_keys(expires_at);

-- Add RLS policies
ALTER TABLE encryption_keys ENABLE ROW LEVEL SECURITY;

-- Only system admins can view encryption keys
CREATE POLICY "System admins can view encryption keys"
    ON encryption_keys
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'system_admin'
        )
    );

-- Only system admins can insert encryption keys
CREATE POLICY "System admins can insert encryption keys"
    ON encryption_keys
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'system_admin'
        )
    );

-- Only system admins can update encryption keys
CREATE POLICY "System admins can update encryption keys"
    ON encryption_keys
    FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'system_admin'
        )
    );

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_encryption_keys_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
CREATE TRIGGER encryption_keys_updated_at
    BEFORE UPDATE ON encryption_keys
    FOR EACH ROW
    EXECUTE FUNCTION update_encryption_keys_updated_at();

-- Create audit log for encryption key operations
CREATE TABLE IF NOT EXISTS encryption_key_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key_id TEXT NOT NULL,
    operation TEXT NOT NULL CHECK (operation IN ('created', 'rotated', 'revoked', 'accessed')),
    performed_by UUID REFERENCES auth.users(id),
    performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    details JSONB,
    ip_address TEXT,
    user_agent TEXT
);

-- Create index for audit log
CREATE INDEX IF NOT EXISTS idx_encryption_key_audit_key_id ON encryption_key_audit(key_id);
CREATE INDEX IF NOT EXISTS idx_encryption_key_audit_performed_at ON encryption_key_audit(performed_at);
CREATE INDEX IF NOT EXISTS idx_encryption_key_audit_operation ON encryption_key_audit(operation);

-- Add RLS policies for audit log
ALTER TABLE encryption_key_audit ENABLE ROW LEVEL SECURITY;

-- Only system admins can view audit logs
CREATE POLICY "System admins can view encryption key audit"
    ON encryption_key_audit
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'system_admin'
        )
    );

-- System can insert audit logs
CREATE POLICY "System can insert encryption key audit"
    ON encryption_key_audit
    FOR INSERT
    TO service_role
    WITH CHECK (true);

-- Create function to log encryption key operations
CREATE OR REPLACE FUNCTION log_encryption_key_operation(
    p_key_id TEXT,
    p_operation TEXT,
    p_details JSONB DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_audit_id UUID;
BEGIN
    INSERT INTO encryption_key_audit (
        key_id,
        operation,
        performed_by,
        details
    ) VALUES (
        p_key_id,
        p_operation,
        auth.uid(),
        p_details
    )
    RETURNING id INTO v_audit_id;
    
    RETURN v_audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to check if key rotation is needed
CREATE OR REPLACE FUNCTION check_key_rotation_needed(
    p_rotation_days INTEGER DEFAULT 90
)
RETURNS TABLE (
    key_id TEXT,
    purpose TEXT,
    created_at TIMESTAMPTZ,
    days_since_creation INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ek.id,
        ek.purpose,
        ek.created_at,
        EXTRACT(DAY FROM NOW() - ek.created_at)::INTEGER as days_since_creation
    FROM encryption_keys ek
    WHERE ek.status = 'active'
    AND EXTRACT(DAY FROM NOW() - ek.created_at) >= p_rotation_days
    ORDER BY ek.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to cleanup expired keys
CREATE OR REPLACE FUNCTION cleanup_expired_encryption_keys()
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    -- Delete expired rotated keys
    WITH deleted AS (
        DELETE FROM encryption_keys
        WHERE status = 'rotated'
        AND expires_at IS NOT NULL
        AND expires_at < NOW()
        RETURNING id
    )
    SELECT COUNT(*) INTO v_deleted_count FROM deleted;
    
    -- Log the cleanup
    IF v_deleted_count > 0 THEN
        PERFORM log_encryption_key_operation(
            'system',
            'cleanup',
            jsonb_build_object('deleted_count', v_deleted_count)
        );
    END IF;
    
    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create view for encryption key statistics
CREATE OR REPLACE VIEW encryption_key_stats AS
SELECT
    COUNT(*) as total_keys,
    COUNT(*) FILTER (WHERE status = 'active') as active_keys,
    COUNT(*) FILTER (WHERE status = 'rotated') as rotated_keys,
    COUNT(*) FILTER (WHERE status = 'revoked') as revoked_keys,
    COUNT(*) FILTER (
        WHERE status = 'active' 
        AND EXTRACT(DAY FROM NOW() - created_at) >= 90
    ) as keys_needing_rotation,
    MIN(created_at) FILTER (WHERE status = 'active') as oldest_active_key,
    MAX(created_at) as newest_key
FROM encryption_keys;

-- Grant permissions
GRANT SELECT ON encryption_key_stats TO authenticated;

-- Add comments
COMMENT ON TABLE encryption_keys IS 'Metadata for encryption keys (does not store actual keys)';
COMMENT ON TABLE encryption_key_audit IS 'Audit log for encryption key operations';
COMMENT ON FUNCTION log_encryption_key_operation IS 'Log encryption key operations for audit trail';
COMMENT ON FUNCTION check_key_rotation_needed IS 'Check which keys need rotation based on age';
COMMENT ON FUNCTION cleanup_expired_encryption_keys IS 'Remove expired rotated keys';
COMMENT ON VIEW encryption_key_stats IS 'Statistics about encryption keys';

-- Insert initial master key metadata (if not exists)
INSERT INTO encryption_keys (
    id,
    version,
    algorithm,
    status,
    purpose
) VALUES (
    'master_key_v1',
    'v1',
    'aes-256-gcm',
    'active',
    'master'
) ON CONFLICT (id) DO NOTHING;

-- Log the migration
DO $$
BEGIN
    PERFORM log_encryption_key_operation(
        'system',
        'created',
        jsonb_build_object(
            'migration', 'data_encryption_migration',
            'timestamp', NOW()
        )
    );
END $$;
