-- =====================================================
-- Document Categories & Tags Enhancement Migration
-- Version: 1.0
-- Description: Adds document tags, templates, and expiry tracking
-- Task: 62 - Document Categories & Tags
-- =====================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- TABLES
-- =====================================================

-- Document Tags Table
CREATE TABLE IF NOT EXISTS document_tags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    
    name VARCHAR(100) NOT NULL,
    color VARCHAR(20), -- Hex color code for visual identification
    description TEXT,
    usage_count INTEGER DEFAULT 0, -- Track how many documents use this tag
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(company_id, name)
);

-- Document Templates Table
CREATE TABLE IF NOT EXISTS document_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(100), -- Link to document category
    
    -- Template File
    file_name VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    storage_path TEXT NOT NULL,
    storage_bucket VARCHAR(100) NOT NULL DEFAULT 'documents',
    
    -- Template Configuration
    template_fields JSONB, -- Define fields that can be filled in the template
    
    is_active BOOLEAN DEFAULT true,
    
    -- Audit Fields
    created_by UUID NOT NULL REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(company_id, name)
);

-- =====================================================
-- ALTER EXISTING TABLES
-- =====================================================

-- Add expiry tracking to document_attachments
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'document_attachments' 
        AND column_name = 'expiry_date'
    ) THEN
        ALTER TABLE document_attachments 
        ADD COLUMN expiry_date DATE,
        ADD COLUMN expiry_reminder_sent BOOLEAN DEFAULT false;
    END IF;
END $$;

-- =====================================================
-- INDEXES
-- =====================================================

-- Document Tags Indexes
CREATE INDEX IF NOT EXISTS idx_document_tags_company ON document_tags(company_id);
CREATE INDEX IF NOT EXISTS idx_document_tags_name ON document_tags(name);
CREATE INDEX IF NOT EXISTS idx_document_tags_usage ON document_tags(usage_count DESC);

-- Document Templates Indexes
CREATE INDEX IF NOT EXISTS idx_document_templates_company ON document_templates(company_id);
CREATE INDEX IF NOT EXISTS idx_document_templates_category ON document_templates(category);
CREATE INDEX IF NOT EXISTS idx_document_templates_active ON document_templates(is_active);

-- Document Attachments Expiry Index
CREATE INDEX IF NOT EXISTS idx_document_attachments_expiry ON document_attachments(expiry_date) 
WHERE expiry_date IS NOT NULL AND status = 'active';

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update tag usage count
CREATE OR REPLACE FUNCTION update_tag_usage_count()
RETURNS TRIGGER AS $$
BEGIN
    -- When a document is created or updated with tags
    IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
        -- Increment usage count for new tags
        IF NEW.tags IS NOT NULL THEN
            UPDATE document_tags
            SET usage_count = (
                SELECT COUNT(*) 
                FROM document_attachments 
                WHERE company_id = NEW.company_id 
                AND tags @> ARRAY[document_tags.name]
                AND status = 'active'
            )
            WHERE company_id = NEW.company_id
            AND name = ANY(NEW.tags);
        END IF;
        
        -- Decrement usage count for removed tags (on UPDATE)
        IF TG_OP = 'UPDATE' AND OLD.tags IS NOT NULL THEN
            UPDATE document_tags
            SET usage_count = (
                SELECT COUNT(*) 
                FROM document_attachments 
                WHERE company_id = OLD.company_id 
                AND tags @> ARRAY[document_tags.name]
                AND status = 'active'
            )
            WHERE company_id = OLD.company_id
            AND name = ANY(OLD.tags)
            AND NOT (name = ANY(COALESCE(NEW.tags, ARRAY[]::TEXT[])));
        END IF;
    END IF;
    
    -- When a document is deleted
    IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW.status = 'deleted' AND OLD.status != 'deleted') THEN
        IF OLD.tags IS NOT NULL THEN
            UPDATE document_tags
            SET usage_count = GREATEST(usage_count - 1, 0)
            WHERE company_id = OLD.company_id
            AND name = ANY(OLD.tags);
        END IF;
    END IF;
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Function to get expiring documents
CREATE OR REPLACE FUNCTION get_expiring_documents(
    p_company_id UUID,
    p_days_ahead INTEGER DEFAULT 30
)
RETURNS TABLE(
    id UUID,
    file_name VARCHAR,
    title VARCHAR,
    category VARCHAR,
    expiry_date DATE,
    days_until_expiry INTEGER,
    reference_type VARCHAR,
    reference_id UUID
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        da.id,
        da.file_name,
        da.title,
        da.category,
        da.expiry_date,
        (da.expiry_date - CURRENT_DATE)::INTEGER as days_until_expiry,
        da.reference_type,
        da.reference_id
    FROM document_attachments da
    WHERE da.company_id = p_company_id
      AND da.status = 'active'
      AND da.expiry_date IS NOT NULL
      AND da.expiry_date <= CURRENT_DATE + p_days_ahead
      AND da.expiry_date >= CURRENT_DATE
    ORDER BY da.expiry_date ASC;
END;
$$ LANGUAGE plpgsql;

-- Function to get expired documents
CREATE OR REPLACE FUNCTION get_expired_documents(p_company_id UUID)
RETURNS TABLE(
    id UUID,
    file_name VARCHAR,
    title VARCHAR,
    category VARCHAR,
    expiry_date DATE,
    days_expired INTEGER,
    reference_type VARCHAR,
    reference_id UUID
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        da.id,
        da.file_name,
        da.title,
        da.category,
        da.expiry_date,
        (CURRENT_DATE - da.expiry_date)::INTEGER as days_expired,
        da.reference_type,
        da.reference_id
    FROM document_attachments da
    WHERE da.company_id = p_company_id
      AND da.status = 'active'
      AND da.expiry_date IS NOT NULL
      AND da.expiry_date < CURRENT_DATE
    ORDER BY da.expiry_date DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get popular tags
CREATE OR REPLACE FUNCTION get_popular_tags(
    p_company_id UUID,
    p_limit INTEGER DEFAULT 20
)
RETURNS TABLE(
    id UUID,
    name VARCHAR,
    color VARCHAR,
    usage_count INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        dt.id,
        dt.name,
        dt.color,
        dt.usage_count
    FROM document_tags dt
    WHERE dt.company_id = p_company_id
    ORDER BY dt.usage_count DESC, dt.name ASC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Function to create document from template
CREATE OR REPLACE FUNCTION create_document_from_template(
    p_template_id UUID,
    p_user_id UUID,
    p_title VARCHAR,
    p_reference_type VARCHAR DEFAULT NULL,
    p_reference_id UUID DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_template document_templates;
    v_document_id UUID;
BEGIN
    -- Get template details
    SELECT * INTO v_template
    FROM document_templates
    WHERE id = p_template_id AND is_active = true;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Template not found or inactive';
    END IF;
    
    -- Create new document based on template
    INSERT INTO document_attachments (
        company_id,
        file_name,
        file_size,
        file_type,
        file_extension,
        storage_path,
        storage_bucket,
        title,
        description,
        category,
        reference_type,
        reference_id,
        uploaded_by,
        status
    ) VALUES (
        v_template.company_id,
        v_template.file_name,
        v_template.file_size,
        v_template.file_type,
        split_part(v_template.file_name, '.', 2),
        v_template.storage_path,
        v_template.storage_bucket,
        p_title,
        'Created from template: ' || v_template.name,
        v_template.category,
        p_reference_type,
        p_reference_id,
        p_user_id,
        'active'
    ) RETURNING id INTO v_document_id;
    
    RETURN v_document_id;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Trigger to update tag usage count
DROP TRIGGER IF EXISTS trigger_update_tag_usage ON document_attachments;
CREATE TRIGGER trigger_update_tag_usage
    AFTER INSERT OR UPDATE OR DELETE ON document_attachments
    FOR EACH ROW
    EXECUTE FUNCTION update_tag_usage_count();

-- Trigger to update updated_at on document_tags
DROP TRIGGER IF EXISTS trigger_update_tag_updated_at ON document_tags;
CREATE TRIGGER trigger_update_tag_updated_at
    BEFORE UPDATE ON document_tags
    FOR EACH ROW
    EXECUTE FUNCTION update_document_updated_at();

-- Trigger to update updated_at on document_templates
DROP TRIGGER IF EXISTS trigger_update_template_updated_at ON document_templates;
CREATE TRIGGER trigger_update_template_updated_at
    BEFORE UPDATE ON document_templates
    FOR EACH ROW
    EXECUTE FUNCTION update_document_updated_at();

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS
ALTER TABLE document_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_templates ENABLE ROW LEVEL SECURITY;

-- Document Tags Policies
CREATE POLICY "Users can view tags from their company"
    ON document_tags FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY "Users can manage tags in their company"
    ON document_tags FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

-- Document Templates Policies
CREATE POLICY "Users can view templates from their company"
    ON document_templates FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND is_active = true
    );

CREATE POLICY "Admins can manage templates"
    ON document_templates FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND permissions ? 'documents.manage'
        )
    );

-- =====================================================
-- SEED DATA
-- =====================================================

-- Insert default tags (will be inserted per company)
-- Example tags:
-- INSERT INTO document_tags (company_id, name, color) VALUES
-- (company_id, 'Important', '#F44336'),
-- (company_id, 'Urgent', '#FF9800'),
-- (company_id, 'Confidential', '#9C27B0'),
-- (company_id, 'Legal', '#2196F3'),
-- (company_id, 'Financial', '#4CAF50'),
-- (company_id, 'HR', '#00BCD4');

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE document_tags IS 'Reusable tags for document organization';
COMMENT ON TABLE document_templates IS 'Document templates for quick document creation';

COMMENT ON COLUMN document_attachments.expiry_date IS 'Date when document expires (e.g., license, certificate)';
COMMENT ON COLUMN document_attachments.expiry_reminder_sent IS 'Flag to track if expiry reminder has been sent';
COMMENT ON COLUMN document_tags.usage_count IS 'Number of active documents using this tag';
COMMENT ON COLUMN document_templates.template_fields IS 'JSON configuration for template variables';

-- =====================================================
-- GRANTS
-- =====================================================

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON document_tags TO authenticated;
GRANT SELECT ON document_templates TO authenticated;
GRANT INSERT, UPDATE, DELETE ON document_templates TO authenticated;

-- Grant usage on sequences
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- =====================================================
-- COMPLETION
-- =====================================================

-- Verify tables were created
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name IN ('document_tags', 'document_templates')
    ) THEN
        RAISE NOTICE 'Document Categories & Tags migration completed successfully';
    ELSE
        RAISE EXCEPTION 'Document Categories & Tags migration failed - tables not created';
    END IF;
END $$;
