-- =====================================================
-- CUSTOM FIELDS MIGRATION
-- =====================================================
-- Description: Custom fields system for extending standard forms
-- Requirements: 15.3
-- Version: 1.0
-- =====================================================

-- =====================================================
-- CUSTOM FIELD DEFINITIONS TABLE
-- =====================================================
-- Stores custom field definitions for different entity types

CREATE TABLE IF NOT EXISTS custom_field_definitions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  entity_type VARCHAR(100) NOT NULL, -- 'product', 'customer', 'supplier', 'sales_order', 'purchase_order', etc.
  field_name VARCHAR(100) NOT NULL,
  field_label VARCHAR(200) NOT NULL,
  field_type VARCHAR(50) NOT NULL, -- 'text', 'number', 'date', 'dropdown', 'checkbox', 'textarea', 'email', 'phone', 'url'
  field_config JSONB DEFAULT '{}', -- Configuration like dropdown options, validation rules, etc.
  default_value TEXT,
  is_required BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  display_order INTEGER DEFAULT 0,
  help_text TEXT,
  validation_rules JSONB DEFAULT '{}', -- min, max, pattern, etc.
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_field_per_entity UNIQUE(company_id, entity_type, field_name)
);

-- =====================================================
-- CUSTOM FIELD VALUES TABLE
-- =====================================================
-- Stores actual custom field values for entity records

CREATE TABLE IF NOT EXISTS custom_field_values (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  field_definition_id UUID NOT NULL REFERENCES custom_field_definitions(id) ON DELETE CASCADE,
  entity_type VARCHAR(100) NOT NULL,
  entity_id UUID NOT NULL,
  field_value TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_value_per_entity UNIQUE(field_definition_id, entity_id)
);

-- =====================================================
-- INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_custom_field_definitions_company 
  ON custom_field_definitions(company_id);

CREATE INDEX IF NOT EXISTS idx_custom_field_definitions_entity_type 
  ON custom_field_definitions(entity_type);

CREATE INDEX IF NOT EXISTS idx_custom_field_definitions_active 
  ON custom_field_definitions(is_active) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_custom_field_values_company 
  ON custom_field_values(company_id);

CREATE INDEX IF NOT EXISTS idx_custom_field_values_entity 
  ON custom_field_values(entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_custom_field_values_field_definition 
  ON custom_field_values(field_definition_id);

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

ALTER TABLE custom_field_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_field_values ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view custom field definitions for their company
CREATE POLICY custom_field_definitions_select_policy ON custom_field_definitions
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policy: Users can insert custom field definitions for their company
CREATE POLICY custom_field_definitions_insert_policy ON custom_field_definitions
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policy: Users can update custom field definitions for their company
CREATE POLICY custom_field_definitions_update_policy ON custom_field_definitions
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policy: Users can delete custom field definitions for their company
CREATE POLICY custom_field_definitions_delete_policy ON custom_field_definitions
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policy: Users can view custom field values for their company
CREATE POLICY custom_field_values_select_policy ON custom_field_values
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policy: Users can insert custom field values for their company
CREATE POLICY custom_field_values_insert_policy ON custom_field_values
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policy: Users can update custom field values for their company
CREATE POLICY custom_field_values_update_policy ON custom_field_values
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Policy: Users can delete custom field values for their company
CREATE POLICY custom_field_values_delete_policy ON custom_field_values
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to get custom fields for an entity
CREATE OR REPLACE FUNCTION get_custom_fields_for_entity(
  p_company_id UUID,
  p_entity_type VARCHAR,
  p_entity_id UUID
)
RETURNS TABLE (
  field_id UUID,
  field_name VARCHAR,
  field_label VARCHAR,
  field_type VARCHAR,
  field_config JSONB,
  field_value TEXT,
  is_required BOOLEAN,
  help_text TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cfd.id AS field_id,
    cfd.field_name,
    cfd.field_label,
    cfd.field_type,
    cfd.field_config,
    cfv.field_value,
    cfd.is_required,
    cfd.help_text
  FROM custom_field_definitions cfd
  LEFT JOIN custom_field_values cfv 
    ON cfd.id = cfv.field_definition_id 
    AND cfv.entity_id = p_entity_id
  WHERE cfd.company_id = p_company_id
    AND cfd.entity_type = p_entity_type
    AND cfd.is_active = TRUE
  ORDER BY cfd.display_order, cfd.field_label;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to save custom field values
CREATE OR REPLACE FUNCTION save_custom_field_values(
  p_company_id UUID,
  p_entity_type VARCHAR,
  p_entity_id UUID,
  p_field_values JSONB
)
RETURNS VOID AS $$
DECLARE
  field_record RECORD;
BEGIN
  -- Loop through each field value
  FOR field_record IN 
    SELECT 
      key AS field_definition_id,
      value AS field_value
    FROM jsonb_each_text(p_field_values)
  LOOP
    -- Insert or update the field value
    INSERT INTO custom_field_values (
      company_id,
      field_definition_id,
      entity_type,
      entity_id,
      field_value
    ) VALUES (
      p_company_id,
      field_record.field_definition_id::UUID,
      p_entity_type,
      p_entity_id,
      field_record.field_value
    )
    ON CONFLICT (field_definition_id, entity_id)
    DO UPDATE SET
      field_value = EXCLUDED.field_value,
      updated_at = NOW();
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_custom_fields_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER custom_field_definitions_updated_at
  BEFORE UPDATE ON custom_field_definitions
  FOR EACH ROW
  EXECUTE FUNCTION update_custom_fields_updated_at();

CREATE TRIGGER custom_field_values_updated_at
  BEFORE UPDATE ON custom_field_values
  FOR EACH ROW
  EXECUTE FUNCTION update_custom_fields_updated_at();

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON TABLE custom_field_definitions IS 'Stores custom field definitions for extending standard forms';
COMMENT ON TABLE custom_field_values IS 'Stores actual custom field values for entity records';
COMMENT ON FUNCTION get_custom_fields_for_entity IS 'Retrieves custom fields and their values for a specific entity';
COMMENT ON FUNCTION save_custom_field_values IS 'Saves or updates custom field values for an entity';

-- =====================================================
-- SAMPLE DATA (Optional - for testing)
-- =====================================================

-- Example: Add custom fields for products
-- INSERT INTO custom_field_definitions (company_id, entity_type, field_name, field_label, field_type, field_config, display_order)
-- VALUES 
--   ('company-uuid', 'product', 'warranty_period', 'Warranty Period', 'number', '{"unit": "months", "min": 0, "max": 120}', 1),
--   ('company-uuid', 'product', 'country_of_origin', 'Country of Origin', 'dropdown', '{"options": ["India", "China", "USA", "Germany", "Japan"]}', 2),
--   ('company-uuid', 'product', 'certification', 'Certification', 'text', '{}', 3);

