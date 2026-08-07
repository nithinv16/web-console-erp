-- Job Queue Migration
-- Implements asynchronous job processing system for heavy operations
-- Requirements: 16.3 - Async processing for heavy operations

-- Create job_queue table
CREATE TABLE IF NOT EXISTS job_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  job_type VARCHAR(50) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  priority VARCHAR(20) NOT NULL DEFAULT 'normal',
  payload JSONB NOT NULL DEFAULT '{}',
  result JSONB,
  error TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT valid_job_type CHECK (job_type IN (
    'report_generation',
    'bulk_import',
    'bulk_export',
    'email_batch',
    'backup',
    'data_sync',
    'inventory_calculation',
    'payroll_processing',
    'invoice_generation'
  )),
  
  CONSTRAINT valid_status CHECK (status IN (
    'pending',
    'processing',
    'completed',
    'failed',
    'cancelled',
    'retrying'
  )),
  
  CONSTRAINT valid_priority CHECK (priority IN (
    'low',
    'normal',
    'high',
    'urgent'
  )),
  
  CONSTRAINT valid_retry_count CHECK (retry_count >= 0 AND retry_count <= max_retries)
);

-- Create job_progress table for tracking job progress
CREATE TABLE IF NOT EXISTS job_progress (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id UUID NOT NULL REFERENCES job_queue(id) ON DELETE CASCADE,
  progress_percentage INTEGER NOT NULL DEFAULT 0,
  current_step TEXT,
  total_steps INTEGER,
  message TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT valid_progress CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
  CONSTRAINT unique_job_progress UNIQUE (job_id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_job_queue_company_id ON job_queue(company_id);
CREATE INDEX IF NOT EXISTS idx_job_queue_status ON job_queue(status);
CREATE INDEX IF NOT EXISTS idx_job_queue_job_type ON job_queue(job_type);
CREATE INDEX IF NOT EXISTS idx_job_queue_priority ON job_queue(priority);
CREATE INDEX IF NOT EXISTS idx_job_queue_created_by ON job_queue(created_by);
CREATE INDEX IF NOT EXISTS idx_job_queue_created_at ON job_queue(created_at);
CREATE INDEX IF NOT EXISTS idx_job_queue_scheduled_at ON job_queue(scheduled_at) WHERE scheduled_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_job_queue_pending ON job_queue(priority DESC, created_at ASC) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_job_progress_job_id ON job_progress(job_id);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_job_queue_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
DROP TRIGGER IF EXISTS trigger_update_job_queue_updated_at ON job_queue;
CREATE TRIGGER trigger_update_job_queue_updated_at
  BEFORE UPDATE ON job_queue
  FOR EACH ROW
  EXECUTE FUNCTION update_job_queue_updated_at();

-- Create function to automatically retry failed jobs
CREATE OR REPLACE FUNCTION auto_retry_failed_job()
RETURNS TRIGGER AS $$
BEGIN
  -- If job failed and hasn't exceeded max retries, schedule for retry
  IF NEW.status = 'failed' AND NEW.retry_count < NEW.max_retries THEN
    -- Schedule retry with exponential backoff (2^retry_count minutes)
    NEW.scheduled_at = NOW() + (POWER(2, NEW.retry_count) || ' minutes')::INTERVAL;
    NEW.status = 'retrying';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for auto retry
DROP TRIGGER IF EXISTS trigger_auto_retry_failed_job ON job_queue;
CREATE TRIGGER trigger_auto_retry_failed_job
  BEFORE UPDATE ON job_queue
  FOR EACH ROW
  WHEN (NEW.status = 'failed' AND OLD.status != 'failed')
  EXECUTE FUNCTION auto_retry_failed_job();

-- Create function to get next job for processing
CREATE OR REPLACE FUNCTION get_next_job_for_processing()
RETURNS TABLE (
  id UUID,
  company_id UUID,
  job_type VARCHAR,
  payload JSONB,
  priority VARCHAR,
  retry_count INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    jq.id,
    jq.company_id,
    jq.job_type,
    jq.payload,
    jq.priority,
    jq.retry_count
  FROM job_queue jq
  WHERE jq.status IN ('pending', 'retrying')
    AND (jq.scheduled_at IS NULL OR jq.scheduled_at <= NOW())
  ORDER BY 
    CASE jq.priority
      WHEN 'urgent' THEN 1
      WHEN 'high' THEN 2
      WHEN 'normal' THEN 3
      WHEN 'low' THEN 4
    END,
    jq.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;
END;
$$ LANGUAGE plpgsql;

-- Create function to clean up old jobs
CREATE OR REPLACE FUNCTION cleanup_old_jobs(days_to_keep INTEGER DEFAULT 30)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM job_queue
  WHERE status IN ('completed', 'cancelled')
    AND completed_at < NOW() - (days_to_keep || ' days')::INTERVAL;
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to get job statistics
CREATE OR REPLACE FUNCTION get_job_statistics(
  p_company_id UUID,
  p_date_from TIMESTAMPTZ DEFAULT NULL,
  p_date_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  total_jobs BIGINT,
  pending_jobs BIGINT,
  processing_jobs BIGINT,
  completed_jobs BIGINT,
  failed_jobs BIGINT,
  cancelled_jobs BIGINT,
  success_rate NUMERIC,
  avg_processing_time INTERVAL
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total_jobs,
    COUNT(*) FILTER (WHERE status = 'pending')::BIGINT as pending_jobs,
    COUNT(*) FILTER (WHERE status = 'processing')::BIGINT as processing_jobs,
    COUNT(*) FILTER (WHERE status = 'completed')::BIGINT as completed_jobs,
    COUNT(*) FILTER (WHERE status = 'failed')::BIGINT as failed_jobs,
    COUNT(*) FILTER (WHERE status = 'cancelled')::BIGINT as cancelled_jobs,
    CASE 
      WHEN COUNT(*) FILTER (WHERE status IN ('completed', 'failed')) > 0 THEN
        ROUND(
          (COUNT(*) FILTER (WHERE status = 'completed')::NUMERIC / 
           COUNT(*) FILTER (WHERE status IN ('completed', 'failed'))::NUMERIC) * 100,
          2
        )
      ELSE 0
    END as success_rate,
    AVG(completed_at - started_at) FILTER (WHERE status = 'completed') as avg_processing_time
  FROM job_queue
  WHERE company_id = p_company_id
    AND (p_date_from IS NULL OR created_at >= p_date_from)
    AND (p_date_to IS NULL OR created_at <= p_date_to);
END;
$$ LANGUAGE plpgsql;

-- Enable Row Level Security
ALTER TABLE job_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_progress ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for job_queue
CREATE POLICY job_queue_select_policy ON job_queue
  FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY job_queue_insert_policy ON job_queue
  FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND created_by = auth.uid()
  );

CREATE POLICY job_queue_update_policy ON job_queue
  FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY job_queue_delete_policy ON job_queue
  FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- Create RLS policies for job_progress
CREATE POLICY job_progress_select_policy ON job_progress
  FOR SELECT
  USING (
    job_id IN (
      SELECT id FROM job_queue WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY job_progress_insert_policy ON job_progress
  FOR INSERT
  WITH CHECK (
    job_id IN (
      SELECT id FROM job_queue WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

CREATE POLICY job_progress_update_policy ON job_progress
  FOR UPDATE
  USING (
    job_id IN (
      SELECT id FROM job_queue WHERE company_id IN (
        SELECT company_id FROM profiles WHERE id = auth.uid()
      )
    )
  );

-- Create comments for documentation
COMMENT ON TABLE job_queue IS 'Stores asynchronous jobs for background processing';
COMMENT ON TABLE job_progress IS 'Tracks progress of running jobs';
COMMENT ON COLUMN job_queue.job_type IS 'Type of job to be processed';
COMMENT ON COLUMN job_queue.status IS 'Current status of the job';
COMMENT ON COLUMN job_queue.priority IS 'Priority level for job processing';
COMMENT ON COLUMN job_queue.payload IS 'Job input data and parameters';
COMMENT ON COLUMN job_queue.result IS 'Job output data and results';
COMMENT ON COLUMN job_queue.retry_count IS 'Number of times job has been retried';
COMMENT ON COLUMN job_queue.max_retries IS 'Maximum number of retry attempts';
COMMENT ON COLUMN job_queue.scheduled_at IS 'When the job should be processed';
COMMENT ON COLUMN job_progress.progress_percentage IS 'Job completion percentage (0-100)';
