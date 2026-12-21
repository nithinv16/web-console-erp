-- ============================================================================
-- Agentic AI Scheduling - Simple Supabase Approach
-- ============================================================================
-- This uses Supabase's native capabilities for scheduling:
-- 1. Database triggers for real-time events
-- 2. Simple cron jobs that call internal functions
--
-- For calling your Next.js API, you'll need to set up Supabase Edge Functions
-- or use Supabase's Webhook feature from the dashboard.
-- ============================================================================

-- Enable pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ============================================================================
-- Create scheduled job tracking table
-- ============================================================================

CREATE TABLE IF NOT EXISTS ai_scheduled_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_name TEXT NOT NULL,
    job_type TEXT NOT NULL CHECK (job_type IN ('daily_summary', 'payment_reminders', 'stock_alerts', 'gst_alerts')),
    schedule TEXT NOT NULL,
    last_run_at TIMESTAMPTZ,
    next_run_at TIMESTAMPTZ,
    status TEXT DEFAULT 'pending',
    enabled BOOLEAN DEFAULT true,
    config JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default jobs
INSERT INTO ai_scheduled_jobs (job_name, job_type, schedule, next_run_at, config) VALUES
    ('Daily Business Summary', 'daily_summary', '8:00 AM IST', 
     (NOW() AT TIME ZONE 'Asia/Kolkata')::date + INTERVAL '8 hours',
     '{"send_via": "whatsapp", "language": "hinglish"}'::jsonb),
    ('Payment Reminders', 'payment_reminders', '10:00 AM IST',
     (NOW() AT TIME ZONE 'Asia/Kolkata')::date + INTERVAL '10 hours',
     '{"reminder_days": [3, 1, 0]}'::jsonb),
    ('Stock Alerts', 'stock_alerts', '6:00 AM IST',
     (NOW() AT TIME ZONE 'Asia/Kolkata')::date + INTERVAL '6 hours',
     '{"threshold": "reorder_point"}'::jsonb),
    ('GST Deadline Alerts', 'gst_alerts', 'Monday 9:00 AM IST',
     (NOW() AT TIME ZONE 'Asia/Kolkata')::date + INTERVAL '9 hours',
     '{"days_before": [7, 3, 1]}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- Create a function to mark jobs as pending (to be picked up by API call)
-- ============================================================================

CREATE OR REPLACE FUNCTION check_pending_jobs()
RETURNS TABLE (
    job_id UUID,
    job_name TEXT,
    job_type TEXT,
    config JSONB
) AS $$
BEGIN
    -- Return jobs that are due (next_run_at is in the past and enabled)
    RETURN QUERY
    SELECT 
        j.id,
        j.job_name,
        j.job_type,
        j.config
    FROM ai_scheduled_jobs j
    WHERE j.enabled = true
      AND j.next_run_at <= NOW()
      AND (j.last_run_at IS NULL OR j.last_run_at < NOW() - INTERVAL '1 hour');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Function to mark job as completed and schedule next run
-- ============================================================================

CREATE OR REPLACE FUNCTION complete_scheduled_job(p_job_id UUID, p_status TEXT DEFAULT 'success')
RETURNS VOID AS $$
DECLARE
    v_job_type TEXT;
BEGIN
    SELECT job_type INTO v_job_type FROM ai_scheduled_jobs WHERE id = p_job_id;
    
    UPDATE ai_scheduled_jobs
    SET 
        last_run_at = NOW(),
        status = p_status,
        next_run_at = CASE 
            WHEN job_type = 'gst_alerts' THEN 
                -- Next Monday at same time
                NOW() + INTERVAL '7 days'
            ELSE 
                -- Tomorrow at same time
                NOW() + INTERVAL '1 day'
        END,
        updated_at = NOW()
    WHERE id = p_job_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- WhatsApp Message Tracking Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id TEXT UNIQUE,
    recipient TEXT NOT NULL,
    message_type TEXT NOT NULL,
    content TEXT,
    status TEXT DEFAULT 'pending',
    provider TEXT DEFAULT 'authkey',
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_recipient ON whatsapp_messages(recipient);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_status ON whatsapp_messages(status);

-- ============================================================================
-- Incoming WhatsApp Messages Table (for AI agent context)
-- ============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_incoming_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id TEXT UNIQUE,
    from_phone TEXT NOT NULL,
    message_type TEXT DEFAULT 'text',
    content JSONB NOT NULL,
    processed BOOLEAN DEFAULT false,
    agent_response TEXT,
    received_at TIMESTAMPTZ DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_incoming_from ON whatsapp_incoming_messages(from_phone);
CREATE INDEX IF NOT EXISTS idx_whatsapp_incoming_processed ON whatsapp_incoming_messages(processed);

-- ============================================================================
-- RLS Policies
-- ============================================================================

ALTER TABLE ai_scheduled_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_incoming_messages ENABLE ROW LEVEL SECURITY;

-- Service role can access all
CREATE POLICY "Service role access" ON ai_scheduled_jobs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role access" ON whatsapp_messages FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role access" ON whatsapp_incoming_messages FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================================
-- INSTRUCTIONS FOR SUPABASE DASHBOARD SETUP:
-- ============================================================================
-- 1. Go to Supabase Dashboard > Database > Webhooks
-- 2. Create a new webhook:
--    - Name: "AI Scheduler Check"
--    - Table: ai_scheduled_jobs
--    - Events: INSERT, UPDATE
--    - HTTP Request: POST to https://your-domain.com/api/cron/scheduled-jobs
--    - Headers: Authorization: Bearer YOUR_CRON_SECRET
--
-- 3. Alternative: Set up Edge Function with cron schedule
--    - Go to Edge Functions in Supabase dashboard
--    - Create function that calls your API
--    - Schedule it using Supabase's cron feature
-- ============================================================================

COMMENT ON TABLE ai_scheduled_jobs IS 'Scheduled AI job definitions for kirana ERP';
COMMENT ON TABLE whatsapp_messages IS 'Outgoing WhatsApp message log via authkey.io';
COMMENT ON TABLE whatsapp_incoming_messages IS 'Incoming WhatsApp messages for AI agent processing';
