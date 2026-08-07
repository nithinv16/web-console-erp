-- ============================================================================
-- Custom Report Builder Migration
-- ============================================================================
-- Description: Creates tables and functions for custom report builder
-- Requirements: 11.6
-- Version: 1.0
-- ============================================================================

-- Create custom_reports table
CREATE TABLE IF NOT EXISTS custom_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  data_source VARCHAR(50) NOT NULL,
  fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  filters JSONB NOT NULL DEFAULT '[]'::jsonb,
  grouping JSONB NOT NULL DEFAULT '[]'::jsonb,
  sorting JSONB NOT NULL DEFAULT '[]'::jsonb,
  visualization JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_template BOOLEAN DEFAULT FALSE,
  is_public BOOLEAN DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_custom_reports_company ON custom_reports(company_id);
CREATE INDEX IF NOT EXISTS idx_custom_reports_created_by ON custom_reports(created_by);
CREATE INDEX IF NOT EXISTS idx_custom_reports_data_source ON custom_reports(data_source);
CREATE INDEX IF NOT EXISTS idx_custom_reports_is_template ON custom_reports(is_template);
CREATE INDEX IF NOT EXISTS idx_custom_reports_is_public ON custom_reports(is_public);

-- Create report_executions table to track report runs
CREATE TABLE IF NOT EXISTS report_executions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID NOT NULL REFERENCES custom_reports(id) ON DELETE CASCADE,
  executed_by UUID NOT NULL REFERENCES profiles(id),
  execution_time_ms INTEGER,
  row_count INTEGER,
  parameters JSONB,
  status VARCHAR(20) DEFAULT 'success',
  error_message TEXT,
  executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for report_executions
CREATE INDEX IF NOT EXISTS idx_report_executions_report ON report_executions(report_id);
CREATE INDEX IF NOT EXISTS idx_report_executions_executed_by ON report_executions(executed_by);
CREATE INDEX IF NOT EXISTS idx_report_executions_executed_at ON report_executions(executed_at);

-- Create report_favorites table
CREATE TABLE IF NOT EXISTS report_favorites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID NOT NULL REFERENCES custom_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(report_id, user_id)
);

-- Create indexes for report_favorites
CREATE INDEX IF NOT EXISTS idx_report_favorites_report ON report_favorites(report_id);
CREATE INDEX IF NOT EXISTS idx_report_favorites_user ON report_favorites(user_id);

-- Create updated_at trigger function if not exists
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for custom_reports
DROP TRIGGER IF EXISTS update_custom_reports_updated_at ON custom_reports;
CREATE TRIGGER update_custom_reports_updated_at
  BEFORE UPDATE ON custom_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE custom_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_favorites ENABLE ROW LEVEL SECURITY;

-- RLS Policies for custom_reports
-- Users can view reports from their company or public reports
CREATE POLICY custom_reports_select_policy ON custom_reports
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    OR is_public = TRUE
  );

-- Users can insert reports for their company
CREATE POLICY custom_reports_insert_policy ON custom_reports
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND created_by = auth.uid()
  );

-- Users can update their own reports
CREATE POLICY custom_reports_update_policy ON custom_reports
  FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

-- Users can delete their own reports
CREATE POLICY custom_reports_delete_policy ON custom_reports
  FOR DELETE
  USING (created_by = auth.uid());

-- RLS Policies for report_executions
CREATE POLICY report_executions_select_policy ON report_executions
  FOR SELECT
  USING (
    report_id IN (
      SELECT id FROM custom_reports
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY report_executions_insert_policy ON report_executions
  FOR INSERT
  WITH CHECK (executed_by = auth.uid());

-- RLS Policies for report_favorites
CREATE POLICY report_favorites_select_policy ON report_favorites
  FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY report_favorites_insert_policy ON report_favorites
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY report_favorites_delete_policy ON report_favorites
  FOR DELETE
  USING (user_id = auth.uid());

-- Create function to log report execution
CREATE OR REPLACE FUNCTION log_report_execution(
  p_report_id UUID,
  p_executed_by UUID,
  p_execution_time_ms INTEGER,
  p_row_count INTEGER,
  p_parameters JSONB DEFAULT NULL,
  p_status VARCHAR DEFAULT 'success',
  p_error_message TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_execution_id UUID;
BEGIN
  INSERT INTO report_executions (
    report_id,
    executed_by,
    execution_time_ms,
    row_count,
    parameters,
    status,
    error_message
  ) VALUES (
    p_report_id,
    p_executed_by,
    p_execution_time_ms,
    p_row_count,
    p_parameters,
    p_status,
    p_error_message
  )
  RETURNING id INTO v_execution_id;
  
  RETURN v_execution_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get report statistics
CREATE OR REPLACE FUNCTION get_report_statistics(p_report_id UUID)
RETURNS TABLE (
  total_executions BIGINT,
  avg_execution_time_ms NUMERIC,
  last_executed_at TIMESTAMP WITH TIME ZONE,
  favorite_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(re.id)::BIGINT as total_executions,
    AVG(re.execution_time_ms)::NUMERIC as avg_execution_time_ms,
    MAX(re.executed_at) as last_executed_at,
    (SELECT COUNT(*)::BIGINT FROM report_favorites WHERE report_id = p_report_id) as favorite_count
  FROM report_executions re
  WHERE re.report_id = p_report_id
    AND re.status = 'success';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON custom_reports TO authenticated;
GRANT SELECT, INSERT ON report_executions TO authenticated;
GRANT SELECT, INSERT, DELETE ON report_favorites TO authenticated;
GRANT EXECUTE ON FUNCTION log_report_execution TO authenticated;
GRANT EXECUTE ON FUNCTION get_report_statistics TO authenticated;

-- Add comments
COMMENT ON TABLE custom_reports IS 'Stores custom report definitions created by users';
COMMENT ON TABLE report_executions IS 'Tracks report execution history and performance';
COMMENT ON TABLE report_favorites IS 'Stores user favorite reports';
COMMENT ON COLUMN custom_reports.fields IS 'Array of selected fields with aggregations';
COMMENT ON COLUMN custom_reports.filters IS 'Array of filter conditions';
COMMENT ON COLUMN custom_reports.grouping IS 'Array of grouping configurations';
COMMENT ON COLUMN custom_reports.sorting IS 'Array of sorting configurations';
COMMENT ON COLUMN custom_reports.visualization IS 'Chart type and visualization settings';

-- Insert sample data (optional)
-- This can be uncommented to add sample reports for testing
/*
INSERT INTO custom_reports (company_id, name, description, data_source, fields, visualization, created_by, is_template, is_public)
SELECT 
  c.id,
  'Sales Summary',
  'Summary of sales orders by status',
  'sales_orders',
  '[{"id": "status", "label": "Status", "type": "string", "aggregation": "none"}, {"id": "total_amount", "label": "Total Amount", "type": "currency", "aggregation": "sum"}]'::jsonb,
  '{"chart_type": "bar", "title": "Sales by Status"}'::jsonb,
  p.id,
  TRUE,
  TRUE
FROM companies c
CROSS JOIN profiles p
WHERE p.role = 'admin'
LIMIT 1;
*/

-- Migration complete
SELECT 'Custom Report Builder migration completed successfully' AS status;
