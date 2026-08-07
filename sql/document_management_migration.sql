-- =====================================================
-- Document Management Migration
-- Version: 1.0
-- Description: Creates tables and functions for document attachment system
-- =====================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- TABLES
-- =====================================================

-- Document Attachments Table
CREATE TABLE IF NOT EXISTS document_attachments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    
    -- File Information
    file_name VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL, -- Size in bytes
    file_type VARCHAR(100) NOT NULL, -- MIME type
    file_extension VARCHAR(10),
    storage_path TEXT NOT NULL, -- Path in Supabase Storage
    storage_bucket VARCHAR(100) NOT NULL DEFAULT 'documents',
    
    -- Document Metadata
    title VARCHAR(255),
    description TEXT,
    category VARCHAR(100), -- e.g., 'invoice', 'contract', 'receipt', 'report'
    tags TEXT[], -- Array of tags for categorization
    
    -- Reference to related entity
    reference_type VARCHAR(100), -- e.g., 'purchase_order', 'sales_order', 'invoice', 'customer', 'supplier'
    reference_id UUID, -- ID of the related entity
    
    -- Version Control
    version INTEGER DEFAULT 1,
    parent_document_id UUID REFERENCES document_attachments(id) ON DELETE SET NULL,
    is_latest_version BOOLEAN DEFAULT true,
    
    -- Status and Lifecycle
    status VARCHAR(50) DEFAULT 'active', -- 'active', 'archived', 'deleted'
    deleted_at TIMESTAMP WITH TIME ZONE,
    permanent_delete_at TIMESTAMP WITH TIME ZONE, -- 30 days after deletion
    
    -- Access Control
    is_public BOOLEAN DEFAULT false,
    access_level VARCHAR(50) DEFAULT 'company', -- 'company', 'department', 'user'
    allowed_user_ids UUID[], -- Specific users who can access
    
    -- Audit Fields
    uploaded_by UUID NOT NULL REFERENCES profiles(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Indexes
    CONSTRAINT valid_file_size CHECK (file_size > 0),
    CONSTRAINT valid_version CHECK (version > 0)
);

-- Document Access Log Table
CREATE TABLE IF NOT EXISTS document_access_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES document_attachments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    
    -- Access Details
    access_type VARCHAR(50) NOT NULL, -- 'view', 'download', 'preview', 'delete', 'update'
    ip_address INET,
    user_agent TEXT,
    
    -- Audit
    accessed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Document Categories Table (for predefined categories)
CREATE TABLE IF NOT EXISTS document_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    icon VARCHAR(50), -- Material-UI icon name
    color VARCHAR(20), -- Hex color code
    
    is_system_category BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(company_id, code)
);

-- =====================================================
-- INDEXES
-- =====================================================

-- Document Attachments Indexes
CREATE INDEX IF NOT EXISTS idx_document_attachments_company ON document_attachments(company_id);
CREATE INDEX IF NOT EXISTS idx_document_attachments_reference ON document_attachments(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_document_attachments_uploaded_by ON document_attachments(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_document_attachments_status ON document_attachments(status);
CREATE INDEX IF NOT EXISTS idx_document_attachments_category ON document_attachments(category);
CREATE INDEX IF NOT EXISTS idx_document_attachments_parent ON document_attachments(parent_document_id);
CREATE INDEX IF NOT EXISTS idx_document_attachments_created_at ON document_attachments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_document_attachments_tags ON document_attachments USING GIN(tags);

-- Full-text search index on document metadata
CREATE INDEX IF NOT EXISTS idx_document_attachments_search ON document_attachments 
USING GIN(to_tsvector('english', COALESCE(title, '') || ' ' || COALESCE(description, '') || ' ' || COALESCE(file_name, '')));

-- Document Access Logs Indexes
CREATE INDEX IF NOT EXISTS idx_document_access_logs_document ON document_access_logs(document_id);
CREATE INDEX IF NOT EXISTS idx_document_access_logs_user ON document_access_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_document_access_logs_accessed_at ON document_access_logs(accessed_at DESC);

-- Document Categories Indexes
CREATE INDEX IF NOT EXISTS idx_document_categories_company ON document_categories(company_id);
CREATE INDEX IF NOT EXISTS idx_document_categories_code ON document_categories(code);

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_document_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to handle document versioning
CREATE OR REPLACE FUNCTION create_document_version()
RETURNS TRIGGER AS $$
BEGIN
    -- If this is a new version of an existing document
    IF NEW.parent_document_id IS NOT NULL THEN
        -- Mark all previous versions as not latest
        UPDATE document_attachments
        SET is_latest_version = false
        WHERE id = NEW.parent_document_id 
           OR parent_document_id = NEW.parent_document_id;
        
        -- Set version number
        SELECT COALESCE(MAX(version), 0) + 1 INTO NEW.version
        FROM document_attachments
        WHERE id = NEW.parent_document_id 
           OR parent_document_id = NEW.parent_document_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to soft delete documents (move to recycle bin)
CREATE OR REPLACE FUNCTION soft_delete_document()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'deleted' AND OLD.status != 'deleted' THEN
        NEW.deleted_at = NOW();
        NEW.permanent_delete_at = NOW() + INTERVAL '30 days';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to permanently delete old documents
CREATE OR REPLACE FUNCTION cleanup_deleted_documents()
RETURNS void AS $$
BEGIN
    -- Permanently delete documents that have been in recycle bin for 30+ days
    DELETE FROM document_attachments
    WHERE status = 'deleted' 
      AND permanent_delete_at IS NOT NULL 
      AND permanent_delete_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Function to get document storage usage by company
CREATE OR REPLACE FUNCTION get_company_storage_usage(p_company_id UUID)
RETURNS TABLE(
    total_documents BIGINT,
    total_size_bytes BIGINT,
    total_size_mb NUMERIC,
    total_size_gb NUMERIC,
    active_documents BIGINT,
    deleted_documents BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(*)::BIGINT as total_documents,
        COALESCE(SUM(file_size), 0)::BIGINT as total_size_bytes,
        ROUND(COALESCE(SUM(file_size), 0) / 1024.0 / 1024.0, 2) as total_size_mb,
        ROUND(COALESCE(SUM(file_size), 0) / 1024.0 / 1024.0 / 1024.0, 2) as total_size_gb,
        COUNT(*) FILTER (WHERE status = 'active')::BIGINT as active_documents,
        COUNT(*) FILTER (WHERE status = 'deleted')::BIGINT as deleted_documents
    FROM document_attachments
    WHERE company_id = p_company_id;
END;
$$ LANGUAGE plpgsql;

-- Function to search documents
CREATE OR REPLACE FUNCTION search_documents(
    p_company_id UUID,
    p_search_term TEXT,
    p_category VARCHAR DEFAULT NULL,
    p_reference_type VARCHAR DEFAULT NULL,
    p_limit INTEGER DEFAULT 50
)
RETURNS TABLE(
    id UUID,
    file_name VARCHAR,
    title VARCHAR,
    description TEXT,
    category VARCHAR,
    reference_type VARCHAR,
    reference_id UUID,
    file_size BIGINT,
    created_at TIMESTAMP WITH TIME ZONE,
    rank REAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        da.id,
        da.file_name,
        da.title,
        da.description,
        da.category,
        da.reference_type,
        da.reference_id,
        da.file_size,
        da.created_at,
        ts_rank(
            to_tsvector('english', COALESCE(da.title, '') || ' ' || COALESCE(da.description, '') || ' ' || COALESCE(da.file_name, '')),
            plainto_tsquery('english', p_search_term)
        ) as rank
    FROM document_attachments da
    WHERE da.company_id = p_company_id
      AND da.status = 'active'
      AND (p_category IS NULL OR da.category = p_category)
      AND (p_reference_type IS NULL OR da.reference_type = p_reference_type)
      AND to_tsvector('english', COALESCE(da.title, '') || ' ' || COALESCE(da.description, '') || ' ' || COALESCE(da.file_name, '')) 
          @@ plainto_tsquery('english', p_search_term)
    ORDER BY rank DESC, da.created_at DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Trigger to update updated_at on document_attachments
DROP TRIGGER IF EXISTS trigger_update_document_updated_at ON document_attachments;
CREATE TRIGGER trigger_update_document_updated_at
    BEFORE UPDATE ON document_attachments
    FOR EACH ROW
    EXECUTE FUNCTION update_document_updated_at();

-- Trigger to handle document versioning
DROP TRIGGER IF EXISTS trigger_create_document_version ON document_attachments;
CREATE TRIGGER trigger_create_document_version
    BEFORE INSERT ON document_attachments
    FOR EACH ROW
    EXECUTE FUNCTION create_document_version();

-- Trigger to handle soft delete
DROP TRIGGER IF EXISTS trigger_soft_delete_document ON document_attachments;
CREATE TRIGGER trigger_soft_delete_document
    BEFORE UPDATE ON document_attachments
    FOR EACH ROW
    EXECUTE FUNCTION soft_delete_document();

-- Trigger to update updated_at on document_categories
DROP TRIGGER IF EXISTS trigger_update_category_updated_at ON document_categories;
CREATE TRIGGER trigger_update_category_updated_at
    BEFORE UPDATE ON document_categories
    FOR EACH ROW
    EXECUTE FUNCTION update_document_updated_at();

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS
ALTER TABLE document_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_categories ENABLE ROW LEVEL SECURITY;

-- Document Attachments Policies
CREATE POLICY "Users can view documents from their company"
    ON document_attachments FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND status != 'deleted'
    );

CREATE POLICY "Users can insert documents to their company"
    ON document_attachments FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND uploaded_by = auth.uid()
    );

CREATE POLICY "Users can update their own documents"
    ON document_attachments FOR UPDATE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND (uploaded_by = auth.uid() OR EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND permissions ? 'documents.manage'
        ))
    );

CREATE POLICY "Users can delete their own documents"
    ON document_attachments FOR DELETE
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND (uploaded_by = auth.uid() OR EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND permissions ? 'documents.manage'
        ))
    );

-- Document Access Logs Policies
CREATE POLICY "Users can view access logs for their company"
    ON document_access_logs FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY "Users can insert access logs"
    ON document_access_logs FOR INSERT
    WITH CHECK (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND user_id = auth.uid()
    );

-- Document Categories Policies
CREATE POLICY "Users can view categories from their company"
    ON document_categories FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
    );

CREATE POLICY "Admins can manage categories"
    ON document_categories FOR ALL
    USING (
        company_id IN (
            SELECT company_id FROM profiles WHERE id = auth.uid()
        )
        AND EXISTS (
            SELECT 1 FROM profiles 
            WHERE id = auth.uid() 
            AND permissions ? 'settings.manage'
        )
    );

-- =====================================================
-- SEED DATA
-- =====================================================

-- Insert default document categories (will be inserted per company)
-- This is a template - actual insertion should be done when a company is created

-- Example categories:
-- INSERT INTO document_categories (company_id, code, name, description, icon, color, is_system_category) VALUES
-- (company_id, 'invoice', 'Invoices', 'Sales and purchase invoices', 'Receipt', '#4CAF50', true),
-- (company_id, 'contract', 'Contracts', 'Legal contracts and agreements', 'Description', '#2196F3', true),
-- (company_id, 'receipt', 'Receipts', 'Payment receipts and acknowledgments', 'ReceiptLong', '#FF9800', true),
-- (company_id, 'report', 'Reports', 'Business reports and analytics', 'Assessment', '#9C27B0', true),
-- (company_id, 'certificate', 'Certificates', 'Certificates and licenses', 'CardMembership', '#F44336', true),
-- (company_id, 'other', 'Other', 'Miscellaneous documents', 'InsertDriveFile', '#607D8B', true);

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE document_attachments IS 'Stores document attachments with versioning and soft delete support';
COMMENT ON TABLE document_access_logs IS 'Audit trail for document access';
COMMENT ON TABLE document_categories IS 'Predefined categories for document organization';

COMMENT ON COLUMN document_attachments.storage_path IS 'Full path in Supabase Storage bucket';
COMMENT ON COLUMN document_attachments.reference_type IS 'Type of entity this document is attached to';
COMMENT ON COLUMN document_attachments.reference_id IS 'ID of the entity this document is attached to';
COMMENT ON COLUMN document_attachments.parent_document_id IS 'ID of the parent document for versioning';
COMMENT ON COLUMN document_attachments.is_latest_version IS 'Flag indicating if this is the latest version';
COMMENT ON COLUMN document_attachments.permanent_delete_at IS 'Date when document will be permanently deleted (30 days after soft delete)';

-- =====================================================
-- GRANTS
-- =====================================================

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON document_attachments TO authenticated;
GRANT SELECT, INSERT ON document_access_logs TO authenticated;
GRANT SELECT ON document_categories TO authenticated;
GRANT INSERT, UPDATE, DELETE ON document_categories TO authenticated;

-- Grant usage on sequences
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- =====================================================
-- COMPLETION
-- =====================================================

-- Verify tables were created
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'document_attachments') THEN
        RAISE NOTICE 'Document Management migration completed successfully';
    ELSE
        RAISE EXCEPTION 'Document Management migration failed - tables not created';
    END IF;
END $$;
