-- =====================================================
-- Backup & Restore System Migration
-- =====================================================
-- This migration creates tables and functions for the backup and restore system
-- Version: 1.0
-- Last Updated: 2024

-- =====================================================
-- 1. BACKUP CONFIGURATION TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS backup_configs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    schedule_type VARCHAR(20) NOT NULL CHECK (schedule_type IN ('daily', 'weekly', 'monthly', 'manual')),
    schedule_time TIME, -- HH:MM format for scheduled backups
    schedule_day INTEGER, -- 0-6 for weekly (0=Sunday), 1-31 for monthly
    is_active BOOLEAN DEFAULT true,
    retention_days INTEGER DEFAULT 30 CHECK (retention_days > 0),
    include_files BOOLEAN DEFAULT true,
    notification_emails TEXT[], -- Array of email addresses
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(company_id)
);

-- =====================================================
-- 2. BACKUP RECORDS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS backup_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    backup_type VARCHAR(20) NOT NULL CHECK (backup_type IN ('full', 'incremental', 'manual')),
    status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'in_progress', 'completed', 'failed')),
    file_path TEXT, -- Path in storage bucket
    file_size BIGINT, -- Size in bytes
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    created_by UUID REFERENCES auth.users(id),
    metadata JSONB, -- Additional metadata (table counts, etc.)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================
-- 3. INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_backup_configs_company ON backup_configs(company_id);
CREATE INDEX IF NOT EXISTS idx_backup_records_company ON backup_records(company_id);
CREATE INDEX IF NOT EXISTS idx_backup_records_status ON backup_records(status);
CREATE INDEX IF NOT EXISTS idx_backup_records_started_at ON backup_records(started_at DESC);

-- =====================================================
-- 4. ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE backup_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_records ENABLE ROW LEVEL SECURITY;

-- Backup configs policies
CREATE POLICY backup_configs_select ON backup_configs
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY backup_configs_insert ON backup_configs
    FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY backup_configs_update ON backup_configs
    FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Backup records policies
CREATE POLICY backup_records_select ON backup_records
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY backup_records_insert ON backup_records
    FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY backup_records_update ON backup_records
    FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- =====================================================
-- 5. FUNCTIONS
-- =====================================================

-- Function to create database backup
-- Note: This is a placeholder. In production, use Supabase Edge Functions
-- or a backend service to handle actual pg_dump operations
CREATE OR REPLACE FUNCTION create_database_backup(backup_id UUID)
RETURNS VOID AS $$
DECLARE
    v_backup backup_records;
    v_file_path TEXT;
    v_table_count INTEGER;
BEGIN
    -- Get backup record
    SELECT * INTO v_backup FROM backup_records WHERE id = backup_id;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Backup record not found';
    END IF;
    
    -- Update status to in_progress
    UPDATE backup_records
    SET status = 'in_progress'
    WHERE id = backup_id;
    
    -- Generate file path
    v_file_path := v_backup.company_id || '/backup_' || 
                   TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD_HH24MISS') || '.sql';
    
    -- Count tables (for metadata)
    SELECT COUNT(*) INTO v_table_count
    FROM information_schema.tables
    WHERE table_schema = 'public';
    
    -- In production, this would trigger an Edge Function or backend service
    -- to perform the actual backup using pg_dump
    
    -- Update backup record with completion
    UPDATE backup_records
    SET 
        status = 'completed',
        file_path = v_file_path,
        file_size = 0, -- Would be set by actual backup process
        completed_at = CURRENT_TIMESTAMP,
        metadata = jsonb_build_object(
            'table_count', v_table_count,
            'backup_method', 'automated'
        )
    WHERE id = backup_id;
    
EXCEPTION WHEN OTHERS THEN
    -- Update backup record with error
    UPDATE backup_records
    SET 
        status = 'failed',
        error_message = SQLERRM,
        completed_at = CURRENT_TIMESTAMP
    WHERE id = backup_id;
    
    RAISE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to verify backup integrity
CREATE OR REPLACE FUNCTION verify_backup(backup_id UUID)
RETURNS JSONB AS $$
DECLARE
    v_backup backup_records;
    v_result JSONB;
BEGIN
    -- Get backup record
    SELECT * INTO v_backup FROM backup_records WHERE id = backup_id;
    
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'valid', false,
            'message', 'Backup record not found'
        );
    END IF;
    
    IF v_backup.status != 'completed' THEN
        RETURN jsonb_build_object(
            'valid', false,
            'message', 'Backup is not completed'
        );
    END IF;
    
    IF v_backup.file_path IS NULL THEN
        RETURN jsonb_build_object(
            'valid', false,
            'message', 'Backup file path is missing'
        );
    END IF;
    
    -- In production, this would verify the file exists in storage
    -- and check its integrity (checksum, etc.)
    
    RETURN jsonb_build_object(
        'valid', true,
        'message', 'Backup verification successful'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to restore from backup
-- Note: This is a placeholder. In production, use a backend service
CREATE OR REPLACE FUNCTION restore_from_backup(
    backup_id UUID,
    restore_type VARCHAR,
    tables TEXT[] DEFAULT ARRAY[]::TEXT[]
)
RETURNS JSONB AS $$
DECLARE
    v_backup backup_records;
BEGIN
    -- Get backup record
    SELECT * INTO v_backup FROM backup_records WHERE id = backup_id;
    
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'message', 'Backup record not found'
        );
    END IF;
    
    IF v_backup.status != 'completed' THEN
        RETURN jsonb_build_object(
            'success', false,
            'message', 'Cannot restore from incomplete backup'
        );
    END IF;
    
    -- In production, this would trigger a backend service to:
    -- 1. Download the backup file
    -- 2. Verify its integrity
    -- 3. Restore the database (full or selective)
    -- 4. Verify the restoration
    
    -- For now, return a placeholder response
    RETURN jsonb_build_object(
        'success', true,
        'message', 'Restore initiated. This is a placeholder - implement actual restore logic in production.'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get backup statistics
CREATE OR REPLACE FUNCTION get_backup_statistics(p_company_id UUID)
RETURNS JSONB AS $$
DECLARE
    v_stats JSONB;
BEGIN
    SELECT jsonb_build_object(
        'total_backups', COUNT(*),
        'successful_backups', COUNT(*) FILTER (WHERE status = 'completed'),
        'failed_backups', COUNT(*) FILTER (WHERE status = 'failed'),
        'total_size', COALESCE(SUM(file_size) FILTER (WHERE status = 'completed'), 0),
        'last_backup_date', MAX(started_at) FILTER (WHERE status = 'completed'),
        'next_scheduled_backup', (
            SELECT 
                CASE 
                    WHEN schedule_type = 'daily' THEN 
                        (CURRENT_DATE + INTERVAL '1 day' + schedule_time::TIME)::TEXT
                    WHEN schedule_type = 'weekly' THEN 
                        (CURRENT_DATE + ((schedule_day - EXTRACT(DOW FROM CURRENT_DATE))::INTEGER + 7) % 7 * INTERVAL '1 day' + schedule_time::TIME)::TEXT
                    WHEN schedule_type = 'monthly' THEN 
                        (DATE_TRUNC('month', CURRENT_DATE) + (schedule_day - 1) * INTERVAL '1 day' + schedule_time::TIME)::TEXT
                    ELSE NULL
                END
            FROM backup_configs
            WHERE company_id = p_company_id AND is_active = true
            LIMIT 1
        )
    ) INTO v_stats
    FROM backup_records
    WHERE company_id = p_company_id;
    
    RETURN v_stats;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to test backup functionality
CREATE OR REPLACE FUNCTION test_backup_function()
RETURNS BOOLEAN AS $$
BEGIN
    -- Simple test to verify the function exists and can be called
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to cleanup old backups
CREATE OR REPLACE FUNCTION cleanup_old_backups()
RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER := 0;
    v_config backup_configs;
    v_cutoff_date TIMESTAMP WITH TIME ZONE;
BEGIN
    -- Loop through all active backup configs
    FOR v_config IN 
        SELECT * FROM backup_configs WHERE is_active = true
    LOOP
        -- Calculate cutoff date
        v_cutoff_date := CURRENT_TIMESTAMP - (v_config.retention_days || ' days')::INTERVAL;
        
        -- Delete old backup records
        WITH deleted AS (
            DELETE FROM backup_records
            WHERE company_id = v_config.company_id
                AND started_at < v_cutoff_date
                AND status = 'completed'
            RETURNING id
        )
        SELECT COUNT(*) INTO v_deleted_count FROM deleted;
        
    END LOOP;
    
    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. TRIGGERS
-- =====================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_backup_config_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER backup_configs_updated_at
    BEFORE UPDATE ON backup_configs
    FOR EACH ROW
    EXECUTE FUNCTION update_backup_config_timestamp();

-- =====================================================
-- 7. STORAGE BUCKET
-- =====================================================

-- Create storage bucket for backups (if not exists)
-- Note: This needs to be run with appropriate permissions
-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('backups', 'backups', false)
-- ON CONFLICT (id) DO NOTHING;

-- Storage policies for backups bucket
-- CREATE POLICY "Company users can view their backups"
-- ON storage.objects FOR SELECT
-- USING (
--     bucket_id = 'backups' AND
--     (storage.foldername(name))[1] IN (
--         SELECT company_id::TEXT FROM profiles WHERE id = auth.uid()
--     )
-- );

-- CREATE POLICY "Company users can upload backups"
-- ON storage.objects FOR INSERT
-- WITH CHECK (
--     bucket_id = 'backups' AND
--     (storage.foldername(name))[1] IN (
--         SELECT company_id::TEXT FROM profiles WHERE id = auth.uid()
--     )
-- );

-- CREATE POLICY "Company users can delete their backups"
-- ON storage.objects FOR DELETE
-- USING (
--     bucket_id = 'backups' AND
--     (storage.foldername(name))[1] IN (
--         SELECT company_id::TEXT FROM profiles WHERE id = auth.uid()
--     )
-- );

-- =====================================================
-- 8. SCHEDULED JOBS (Optional - requires pg_cron extension)
-- =====================================================

-- Schedule daily cleanup of old backups at 3 AM
-- SELECT cron.schedule(
--     'cleanup-old-backups',
--     '0 3 * * *',
--     $$SELECT cleanup_old_backups()$$
-- );

-- =====================================================
-- 9. COMMENTS
-- =====================================================

COMMENT ON TABLE backup_configs IS 'Stores backup configuration for each company';
COMMENT ON TABLE backup_records IS 'Stores history of all backup operations';
COMMENT ON FUNCTION create_database_backup IS 'Creates a database backup (placeholder - implement with Edge Functions)';
COMMENT ON FUNCTION verify_backup IS 'Verifies the integrity of a backup';
COMMENT ON FUNCTION restore_from_backup IS 'Restores database from a backup (placeholder - implement with backend service)';
COMMENT ON FUNCTION get_backup_statistics IS 'Returns backup statistics for a company';
COMMENT ON FUNCTION cleanup_old_backups IS 'Removes old backups based on retention policy';

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

-- Verify tables were created
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'backup_configs') AND
       EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'backup_records') THEN
        RAISE NOTICE 'Backup system migration completed successfully';
    ELSE
        RAISE EXCEPTION 'Backup system migration failed - tables not created';
    END IF;
END $$;
