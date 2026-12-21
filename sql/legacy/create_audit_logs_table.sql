-- =============================================================================
-- SUPERSEDED - DO NOT RUN.
-- Moved out of supabase/migrations on 2026-10-31. Its effects are now owned by
-- supabase/migrations/20261031000000_security_hardening.sql, which this script would
-- partially undo (e.g. re-create SECURITY DEFINER stats functions with no ownership
-- check, or a WITH CHECK (true) audit-log policy). Kept for history only.
-- =============================================================================
DO $guard$ BEGIN
    RAISE EXCEPTION 'Superseded by 20261031000000_security_hardening.sql; do not run %', 'this script';
END $guard$;

-- Create Audit Logs Table (Optional)
-- This table is used for tracking user actions and changes in the system
-- It's optional - the app will work without it

-- Create erp_audit_logs table
CREATE TABLE IF NOT EXISTS erp_audit_logs (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  company_id text,
  action text NOT NULL,
  module text NOT NULL,
  record_id text,
  old_values jsonb,
  new_values jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON erp_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_id ON erp_audit_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON erp_audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON erp_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON erp_audit_logs(created_at DESC);

-- Enable Row Level Security
ALTER TABLE erp_audit_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS Policies
-- Users can view their own audit logs
CREATE POLICY "Users can view their own audit logs" ON erp_audit_logs
  FOR SELECT USING (auth.uid() = user_id);

-- Only authenticated users can insert audit logs
CREATE POLICY "Authenticated users can create audit logs" ON erp_audit_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- System can insert audit logs (for system actions)
CREATE POLICY "System can create audit logs" ON erp_audit_logs
  FOR INSERT WITH CHECK (true);

-- Add comment
COMMENT ON TABLE erp_audit_logs IS 'Audit trail for user actions and system changes';

