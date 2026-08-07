-- ============================================================================
-- Report Scheduling & Distribution Migration
-- ============================================================================
-- Description: Creates tables and functions for report scheduling and distribution
-- Requirements: 11.7, 11.8, 20.8
-- Version: 1.0
-- ============================================================================

-- Create report_schedules table
CREATE TABLE IF NOT EXISTS report_schedules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  report_id UUID NOT NULL REFERENCES custom_reports(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  frequency VARCHAR(20) NOT NULL CHECK (frequency IN ('once', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
  schedule_time TIME NOT NULL DEFAULT '09:00:00',
  schedule_day_of_week INTEGER CHECK (schedule_day_of_week BETWEEN 0 AND 6), -- 0 = Sunday
  schedule_day_of_month INTEGER CHECK (schedule_day_of_month BETWEEN 1 AND 31),
  schedule_month INTEGER CHECK (schedule_month BETWEEN 1 AND 12),
  schedule_date DATE, -- For 'once' frequency
  timezone VARCHAR(50) DEFAULT 'UTC',
  format VARCHAR(10) NOT NULL DEFAULT 'pdf' CHECK (format IN ('pdf', 'excel', 'csv', 'json')),
  parameters JSONB DEFAULT '{}'::jsonb,
  is_active BOOLEAN DEFAULT TRUE,
  last_run_at TIMESTAMP WITH TIME ZONE,
  next_run_at TIMESTAMP WITH TIME ZONE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_report_schedules_company ON report_schedules(company_id);
CREATE INDEX IF NOT EXISTS idx_report_schedules_report ON report_schedules(report_id);
CREATE INDEX IF NOT EXISTS idx_report_schedules_created_by ON report_schedules(created_by);
CREATE INDEX IF NOT EXISTS idx_report_schedules_is_active ON report_schedules(is_active);
CREATE INDEX IF NOT EXISTS idx_report_schedules_next_run ON report_schedules(next_run_at) WHERE is_active = TRUE;

-- Create distribution_lists table
CREATE TABLE IF NOT EXISTS distribution_lists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  recipients JSONB NOT NULL DEFAULT '[]'::jsonb, -- Array of {email, name, type}
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(company_id, name)
);

-- Create indexes for distribution_lists
CREATE INDEX IF NOT EXISTS idx_distribution_lists_company ON distribution_lists(company_id);
CREATE INDEX IF NOT EXISTS idx_distribution_lists_created_by ON distribution_lists(created_by);

-- Create schedule_recipients junction table
CREATE TABLE IF NOT EXISTS schedule_recipients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  schedule_id UUID NOT NULL REFERENCES report_schedules(id) ON DELETE CASCADE,
  recipient_type VARCHAR(20) NOT NULL CHECK (recipient_type IN ('email', 'user', 'distribution_list')),
  recipient_value TEXT NOT NULL, -- Email address, user_id, or distribution_list_id
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for schedule_recipients
CREATE INDEX IF NOT EXISTS idx_schedule_recipients_schedule ON schedule_recipients(schedule_id);
CREATE INDEX IF NOT EXISTS idx_schedule_recipients_type ON schedule_recipients(recipient_type);

-- Create report_generation_queue table
CREATE TABLE IF NOT EXISTS report_generation_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  schedule_id UUID REFERENCES report_schedules(id) ON DELETE SET NULL,
  report_id UUID NOT NULL REFERENCES custom_reports(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES profiles(id),
  format VARCHAR(10) NOT NULL CHECK (format IN ('pdf', 'excel', 'csv', 'json')),
  parameters JSONB DEFAULT '{}'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled')),
  priority INTEGER DEFAULT 5 CHECK (priority BETWEEN 1 AND 10), -- 1 = highest
  file_url TEXT,
  file_size_bytes BIGINT,
  error_message TEXT,
  processing_started_at TIMESTAMP WITH TIME ZONE,
  processing_completed_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for report_generation_queue
CREATE INDEX IF NOT EXISTS idx_report_queue_schedule ON report_generation_queue(schedule_id);
CREATE INDEX IF NOT EXISTS idx_report_queue_report ON report_generation_queue(report_id);
CREATE INDEX IF NOT EXISTS idx_report_queue_company ON report_generation_queue(company_id);
CREATE INDEX IF NOT EXISTS idx_report_queue_requested_by ON report_generation_queue(requested_by);
CREATE INDEX IF NOT EXISTS idx_report_queue_status ON report_generation_queue(status);
CREATE INDEX IF NOT EXISTS idx_report_queue_priority ON report_generation_queue(priority, created_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_report_queue_expires ON report_generation_queue(expires_at) WHERE status = 'completed';

-- Create report_history table for archiving
CREATE TABLE IF NOT EXISTS report_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  schedule_id UUID REFERENCES report_schedules(id) ON DELETE SET NULL,
  report_id UUID NOT NULL REFERENCES custom_reports(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  report_name VARCHAR(255) NOT NULL,
  format VARCHAR(10) NOT NULL,
  file_url TEXT NOT NULL,
  file_size_bytes BIGINT,
  generated_by UUID REFERENCES profiles(id),
  generation_time_ms INTEGER,
  row_count INTEGER,
  parameters JSONB,
  recipients JSONB, -- Array of recipients who received this report
  sent_at TIMESTAMP WITH TIME ZONE,
  archived_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for report_history
CREATE INDEX IF NOT EXISTS idx_report_history_schedule ON report_history(schedule_id);
CREATE INDEX IF NOT EXISTS idx_report_history_report ON report_history(report_id);
CREATE INDEX IF NOT EXISTS idx_report_history_company ON report_history(company_id);
CREATE INDEX IF NOT EXISTS idx_report_history_generated_by ON report_history(generated_by);
CREATE INDEX IF NOT EXISTS idx_report_history_archived_at ON report_history(archived_at);
CREATE INDEX IF NOT EXISTS idx_report_history_expires ON report_history(expires_at);

-- Create updated_at trigger for report_schedules
DROP TRIGGER IF EXISTS update_report_schedules_updated_at ON report_schedules;
CREATE TRIGGER update_report_schedules_updated_at
  BEFORE UPDATE ON report_schedules
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Create updated_at trigger for distribution_lists
DROP TRIGGER IF EXISTS update_distribution_lists_updated_at ON distribution_lists;
CREATE TRIGGER update_distribution_lists_updated_at
  BEFORE UPDATE ON distribution_lists
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE report_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_generation_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for report_schedules
CREATE POLICY report_schedules_select_policy ON report_schedules
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY report_schedules_insert_policy ON report_schedules
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND created_by = auth.uid()
  );

CREATE POLICY report_schedules_update_policy ON report_schedules
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY report_schedules_delete_policy ON report_schedules
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- RLS Policies for distribution_lists
CREATE POLICY distribution_lists_select_policy ON distribution_lists
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY distribution_lists_insert_policy ON distribution_lists
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND created_by = auth.uid()
  );

CREATE POLICY distribution_lists_update_policy ON distribution_lists
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY distribution_lists_delete_policy ON distribution_lists
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- RLS Policies for schedule_recipients
CREATE POLICY schedule_recipients_select_policy ON schedule_recipients
  FOR SELECT
  USING (
    schedule_id IN (
      SELECT id FROM report_schedules
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY schedule_recipients_insert_policy ON schedule_recipients
  FOR INSERT
  WITH CHECK (
    schedule_id IN (
      SELECT id FROM report_schedules
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY schedule_recipients_delete_policy ON schedule_recipients
  FOR DELETE
  USING (
    schedule_id IN (
      SELECT id FROM report_schedules
      WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- RLS Policies for report_generation_queue
CREATE POLICY report_queue_select_policy ON report_generation_queue
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY report_queue_insert_policy ON report_generation_queue
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND requested_by = auth.uid()
  );

CREATE POLICY report_queue_update_policy ON report_generation_queue
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- RLS Policies for report_history
CREATE POLICY report_history_select_policy ON report_history
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY report_history_insert_policy ON report_history
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Function to calculate next run time
CREATE OR REPLACE FUNCTION calculate_next_run_time(
  p_frequency VARCHAR,
  p_schedule_time TIME,
  p_schedule_day_of_week INTEGER,
  p_schedule_day_of_month INTEGER,
  p_schedule_month INTEGER,
  p_schedule_date DATE,
  p_timezone VARCHAR,
  p_from_time TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
)
RETURNS TIMESTAMP WITH TIME ZONE AS $
DECLARE
  v_next_run TIMESTAMP WITH TIME ZONE;
  v_base_date DATE;
  v_current_date DATE;
BEGIN
  v_current_date := (p_from_time AT TIME ZONE p_timezone)::DATE;
  
  CASE p_frequency
    WHEN 'once' THEN
      v_next_run := (p_schedule_date + p_schedule_time) AT TIME ZONE p_timezone;
      IF v_next_run <= p_from_time THEN
        RETURN NULL; -- One-time schedule already passed
      END IF;
      
    WHEN 'daily' THEN
      v_base_date := v_current_date;
      v_next_run := (v_base_date + p_schedule_time) AT TIME ZONE p_timezone;
      IF v_next_run <= p_from_time THEN
        v_next_run := v_next_run + INTERVAL '1 day';
      END IF;
      
    WHEN 'weekly' THEN
      v_base_date := v_current_date + ((p_schedule_day_of_week - EXTRACT(DOW FROM v_current_date)::INTEGER + 7) % 7);
      v_next_run := (v_base_date + p_schedule_time) AT TIME ZONE p_timezone;
      IF v_next_run <= p_from_time THEN
        v_next_run := v_next_run + INTERVAL '7 days';
      END IF;
      
    WHEN 'monthly' THEN
      v_base_date := DATE_TRUNC('month', v_current_date)::DATE + (p_schedule_day_of_month - 1);
      v_next_run := (v_base_date + p_schedule_time) AT TIME ZONE p_timezone;
      IF v_next_run <= p_from_time THEN
        v_next_run := (DATE_TRUNC('month', v_current_date + INTERVAL '1 month')::DATE + (p_schedule_day_of_month - 1) + p_schedule_time) AT TIME ZONE p_timezone;
      END IF;
      
    WHEN 'quarterly' THEN
      -- Find next quarter start
      v_base_date := DATE_TRUNC('quarter', v_current_date)::DATE + (p_schedule_day_of_month - 1);
      v_next_run := (v_base_date + p_schedule_time) AT TIME ZONE p_timezone;
      IF v_next_run <= p_from_time THEN
        v_next_run := (DATE_TRUNC('quarter', v_current_date + INTERVAL '3 months')::DATE + (p_schedule_day_of_month - 1) + p_schedule_time) AT TIME ZONE p_timezone;
      END IF;
      
    WHEN 'yearly' THEN
      v_base_date := MAKE_DATE(EXTRACT(YEAR FROM v_current_date)::INTEGER, p_schedule_month, p_schedule_day_of_month);
      v_next_run := (v_base_date + p_schedule_time) AT TIME ZONE p_timezone;
      IF v_next_run <= p_from_time THEN
        v_base_date := MAKE_DATE(EXTRACT(YEAR FROM v_current_date)::INTEGER + 1, p_schedule_month, p_schedule_day_of_month);
        v_next_run := (v_base_date + p_schedule_time) AT TIME ZONE p_timezone;
      END IF;
  END CASE;
  
  RETURN v_next_run;
END;
$ LANGUAGE plpgsql IMMUTABLE;

-- Function to update next_run_at when schedule is created or updated
CREATE OR REPLACE FUNCTION update_schedule_next_run()
RETURNS TRIGGER AS $
BEGIN
  NEW.next_run_at := calculate_next_run_time(
    NEW.frequency,
    NEW.schedule_time,
    NEW.schedule_day_of_week,
    NEW.schedule_day_of_month,
    NEW.schedule_month,
    NEW.schedule_date,
    NEW.timezone,
    COALESCE(NEW.last_run_at, CURRENT_TIMESTAMP)
  );
  RETURN NEW;
END;
$ LANGUAGE plpgsql;

-- Create trigger to auto-update next_run_at
DROP TRIGGER IF EXISTS trigger_update_schedule_next_run ON report_schedules;
CREATE TRIGGER trigger_update_schedule_next_run
  BEFORE INSERT OR UPDATE OF frequency, schedule_time, schedule_day_of_week, 
    schedule_day_of_month, schedule_month, schedule_date, timezone, last_run_at, is_active
  ON report_schedules
  FOR EACH ROW
  WHEN (NEW.is_active = TRUE)
  EXECUTE FUNCTION update_schedule_next_run();

-- Function to queue report generation
CREATE OR REPLACE FUNCTION queue_report_generation(
  p_schedule_id UUID,
  p_report_id UUID,
  p_company_id UUID,
  p_requested_by UUID,
  p_format VARCHAR,
  p_parameters JSONB DEFAULT '{}'::jsonb,
  p_priority INTEGER DEFAULT 5
)
RETURNS UUID AS $
DECLARE
  v_queue_id UUID;
BEGIN
  INSERT INTO report_generation_queue (
    schedule_id,
    report_id,
    company_id,
    requested_by,
    format,
    parameters,
    priority,
    expires_at
  ) VALUES (
    p_schedule_id,
    p_report_id,
    p_company_id,
    p_requested_by,
    p_format,
    p_parameters,
    p_priority,
    CURRENT_TIMESTAMP + INTERVAL '7 days' -- Reports expire after 7 days
  )
  RETURNING id INTO v_queue_id;
  
  RETURN v_queue_id;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to archive completed report
CREATE OR REPLACE FUNCTION archive_report(
  p_queue_id UUID,
  p_file_url TEXT,
  p_file_size_bytes BIGINT,
  p_generation_time_ms INTEGER,
  p_row_count INTEGER,
  p_recipients JSONB
)
RETURNS UUID AS $
DECLARE
  v_history_id UUID;
  v_queue_record RECORD;
BEGIN
  -- Get queue record
  SELECT * INTO v_queue_record
  FROM report_generation_queue
  WHERE id = p_queue_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Queue record not found';
  END IF;
  
  -- Insert into history
  INSERT INTO report_history (
    schedule_id,
    report_id,
    company_id,
    report_name,
    format,
    file_url,
    file_size_bytes,
    generated_by,
    generation_time_ms,
    row_count,
    parameters,
    recipients,
    sent_at,
    expires_at
  )
  SELECT
    v_queue_record.schedule_id,
    v_queue_record.report_id,
    v_queue_record.company_id,
    cr.name,
    v_queue_record.format,
    p_file_url,
    p_file_size_bytes,
    v_queue_record.requested_by,
    p_generation_time_ms,
    p_row_count,
    v_queue_record.parameters,
    p_recipients,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP + INTERVAL '90 days' -- Archive for 90 days
  FROM custom_reports cr
  WHERE cr.id = v_queue_record.report_id
  RETURNING id INTO v_history_id;
  
  RETURN v_history_id;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to clean up expired reports
CREATE OR REPLACE FUNCTION cleanup_expired_reports()
RETURNS INTEGER AS $
DECLARE
  v_deleted_count INTEGER;
BEGIN
  -- Delete expired queue items
  DELETE FROM report_generation_queue
  WHERE status = 'completed'
    AND expires_at < CURRENT_TIMESTAMP;
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  
  -- Delete expired history items
  DELETE FROM report_history
  WHERE expires_at < CURRENT_TIMESTAMP;
  
  GET DIAGNOSTICS v_deleted_count = v_deleted_count + ROW_COUNT;
  
  RETURN v_deleted_count;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get schedules due for execution
CREATE OR REPLACE FUNCTION get_due_schedules()
RETURNS TABLE (
  schedule_id UUID,
  report_id UUID,
  company_id UUID,
  format VARCHAR,
  parameters JSONB,
  recipients JSONB
) AS $
BEGIN
  RETURN QUERY
  SELECT
    rs.id,
    rs.report_id,
    rs.company_id,
    rs.format,
    rs.parameters,
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'type', sr.recipient_type,
          'value', sr.recipient_value
        )
      ) FILTER (WHERE sr.id IS NOT NULL),
      '[]'::jsonb
    ) as recipients
  FROM report_schedules rs
  LEFT JOIN schedule_recipients sr ON sr.schedule_id = rs.id
  WHERE rs.is_active = TRUE
    AND rs.next_run_at <= CURRENT_TIMESTAMP
  GROUP BY rs.id, rs.report_id, rs.company_id, rs.format, rs.parameters;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON report_schedules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON distribution_lists TO authenticated;
GRANT SELECT, INSERT, DELETE ON schedule_recipients TO authenticated;
GRANT SELECT, INSERT, UPDATE ON report_generation_queue TO authenticated;
GRANT SELECT, INSERT ON report_history TO authenticated;

GRANT EXECUTE ON FUNCTION calculate_next_run_time TO authenticated;
GRANT EXECUTE ON FUNCTION queue_report_generation TO authenticated;
GRANT EXECUTE ON FUNCTION archive_report TO authenticated;
GRANT EXECUTE ON FUNCTION cleanup_expired_reports TO authenticated;
GRANT EXECUTE ON FUNCTION get_due_schedules TO authenticated;

-- Add comments
COMMENT ON TABLE report_schedules IS 'Stores scheduled report configurations';
COMMENT ON TABLE distribution_lists IS 'Stores email distribution lists for reports';
COMMENT ON TABLE schedule_recipients IS 'Links schedules to recipients';
COMMENT ON TABLE report_generation_queue IS 'Queue for async report generation';
COMMENT ON TABLE report_history IS 'Archives generated reports';

COMMENT ON COLUMN report_schedules.frequency IS 'How often the report runs: once, daily, weekly, monthly, quarterly, yearly';
COMMENT ON COLUMN report_schedules.schedule_time IS 'Time of day to run the report';
COMMENT ON COLUMN report_schedules.schedule_day_of_week IS 'Day of week for weekly schedules (0=Sunday)';
COMMENT ON COLUMN report_schedules.schedule_day_of_month IS 'Day of month for monthly/quarterly/yearly schedules';
COMMENT ON COLUMN report_schedules.schedule_month IS 'Month for yearly schedules';
COMMENT ON COLUMN report_schedules.next_run_at IS 'Calculated next execution time';

-- Migration complete
SELECT 'Report Scheduling & Distribution migration completed successfully' AS status;
