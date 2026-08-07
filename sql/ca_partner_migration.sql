-- =====================================================
-- CA Partner Portal Database Schema
-- =====================================================
-- This migration creates tables for CA (Chartered Accountant) partner
-- collaboration system including partner management, client assignments,
-- filing tasks, and communication.
--
-- Requirements: 6.1, 6.2
-- =====================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- 1. CA Partners Table
-- =====================================================
-- Stores information about Chartered Accountants who provide
-- compliance and filing services to ERP users

CREATE TABLE IF NOT EXISTS ca_partners (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Basic Information
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  
  -- Professional Details
  pan TEXT UNIQUE,
  membership_number TEXT UNIQUE, -- ICAI membership number
  firm_name TEXT,
  
  -- Verification Status
  is_verified BOOLEAN DEFAULT false,
  verification_date TIMESTAMP WITH TIME ZONE,
  verified_by UUID REFERENCES auth.users(id),
  
  -- Digital Signature Certificate
  dsc_serial_number TEXT,
  dsc_expiry_date DATE,
  dsc_issuer TEXT,
  
  -- Address
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  
  -- Bank Details for Commission Payments
  bank_account_number TEXT,
  bank_ifsc TEXT,
  bank_name TEXT,
  bank_branch TEXT,
  
  -- Status
  status TEXT CHECK (status IN ('active', 'inactive', 'suspended')) DEFAULT 'active',
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  -- Constraints
  CONSTRAINT valid_email CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  CONSTRAINT valid_phone CHECK (phone IS NULL OR phone ~* '^\+?[0-9]{10,15}$'),
  CONSTRAINT valid_pan CHECK (pan IS NULL OR pan ~* '^[A-Z]{5}[0-9]{4}[A-Z]{1}$')
);

-- Indexes for ca_partners
CREATE INDEX idx_ca_partners_email ON ca_partners(email);
CREATE INDEX idx_ca_partners_pan ON ca_partners(pan);
CREATE INDEX idx_ca_partners_membership ON ca_partners(membership_number);
CREATE INDEX idx_ca_partners_status ON ca_partners(status);
CREATE INDEX idx_ca_partners_verified ON ca_partners(is_verified);

-- =====================================================
-- 2. Client-CA Assignments Table
-- =====================================================
-- Maps clients (ERP users) to their assigned CA partners

CREATE TABLE IF NOT EXISTS client_ca_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Relationships
  client_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ca_id UUID NOT NULL REFERENCES ca_partners(id) ON DELETE CASCADE,
  
  -- Service Types
  service_type TEXT[] DEFAULT ARRAY['gst_filing'], -- Array of services
  -- Possible values: 'gst_filing', 'tds_filing', 'audit', 'tax_planning', 'bookkeeping'
  
  -- Fee Structure (stored as JSONB for flexibility)
  fee_structure JSONB DEFAULT '{
    "type": "per_return",
    "gst_filing_fee": 500,
    "tds_filing_fee": 300,
    "audit_fee": 5000,
    "currency": "INR"
  }'::jsonb,
  
  -- Assignment Details
  assigned_date DATE NOT NULL DEFAULT CURRENT_DATE,
  assignment_status TEXT CHECK (assignment_status IN ('active', 'inactive', 'terminated')) DEFAULT 'active',
  termination_date DATE,
  termination_reason TEXT,
  
  -- Communication Preferences
  preferred_communication TEXT[] DEFAULT ARRAY['email', 'in_app'],
  -- Possible values: 'email', 'phone', 'whatsapp', 'in_app'
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  -- Constraints
  UNIQUE(client_id, ca_id, assignment_status),
  CONSTRAINT valid_dates CHECK (termination_date IS NULL OR termination_date >= assigned_date)
);

-- Indexes for client_ca_assignments
CREATE INDEX idx_client_ca_client ON client_ca_assignments(client_id);
CREATE INDEX idx_client_ca_ca ON client_ca_assignments(ca_id);
CREATE INDEX idx_client_ca_status ON client_ca_assignments(assignment_status);
CREATE INDEX idx_client_ca_assigned_date ON client_ca_assignments(assigned_date);

-- =====================================================
-- 3. Filing Tasks Table
-- =====================================================
-- Tracks GST returns, TDS returns, and other compliance tasks

CREATE TABLE IF NOT EXISTS filing_tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Relationships
  client_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ca_id UUID NOT NULL REFERENCES ca_partners(id),
  assignment_id UUID REFERENCES client_ca_assignments(id),
  
  -- Task Details
  return_type TEXT NOT NULL, -- 'GSTR1', 'GSTR3B', 'GSTR9', 'TDS', etc.
  period TEXT NOT NULL, -- 'Jan-2024', 'Q1-2024', 'FY2023-24'
  financial_year TEXT NOT NULL, -- '2023-24'
  
  -- Status Workflow
  status TEXT CHECK (status IN ('draft', 'under_review', 'approved', 'filed', 'rejected', 'cancelled')) DEFAULT 'draft',
  
  -- Dates
  due_date DATE NOT NULL,
  submitted_to_ca_date TIMESTAMP WITH TIME ZONE,
  ca_review_date TIMESTAMP WITH TIME ZONE,
  approval_date TIMESTAMP WITH TIME ZONE,
  filed_date TIMESTAMP WITH TIME ZONE,
  
  -- Filing Details
  acknowledgement_number TEXT,
  arn TEXT, -- Application Reference Number from GST portal
  filing_reference TEXT,
  
  -- CA Review
  ca_comments TEXT,
  ca_requested_corrections JSONB, -- Array of correction requests
  client_response TEXT,
  
  -- Return Data (stored as JSONB)
  return_data JSONB, -- Complete return data
  
  -- Attachments
  attachment_urls TEXT[], -- URLs to supporting documents
  
  -- Fees
  filing_fee DECIMAL(15, 2),
  fee_paid BOOLEAN DEFAULT false,
  fee_payment_date DATE,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  -- Constraints
  CONSTRAINT valid_status_dates CHECK (
    (status = 'draft' OR submitted_to_ca_date IS NOT NULL) AND
    (status NOT IN ('approved', 'filed') OR approval_date IS NOT NULL) AND
    (status != 'filed' OR filed_date IS NOT NULL)
  )
);

-- Indexes for filing_tasks
CREATE INDEX idx_filing_tasks_client ON filing_tasks(client_id);
CREATE INDEX idx_filing_tasks_ca ON filing_tasks(ca_id);
CREATE INDEX idx_filing_tasks_status ON filing_tasks(status);
CREATE INDEX idx_filing_tasks_return_type ON filing_tasks(return_type);
CREATE INDEX idx_filing_tasks_period ON filing_tasks(period);
CREATE INDEX idx_filing_tasks_due_date ON filing_tasks(due_date);
CREATE INDEX idx_filing_tasks_filed_date ON filing_tasks(filed_date);

-- =====================================================
-- 4. CA Communications Table
-- =====================================================
-- Stores messages between clients and CAs

CREATE TABLE IF NOT EXISTS ca_communications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Relationships
  client_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ca_id UUID NOT NULL REFERENCES ca_partners(id),
  filing_task_id UUID REFERENCES filing_tasks(id),
  
  -- Message Details
  sender_type TEXT CHECK (sender_type IN ('client', 'ca')) NOT NULL,
  sender_id UUID NOT NULL REFERENCES auth.users(id),
  
  message_type TEXT CHECK (message_type IN ('text', 'document', 'correction_request', 'approval', 'query')) DEFAULT 'text',
  subject TEXT,
  message TEXT NOT NULL,
  
  -- Attachments
  attachment_urls TEXT[],
  
  -- Status
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMP WITH TIME ZONE,
  
  -- Priority
  priority TEXT CHECK (priority IN ('low', 'normal', 'high', 'urgent')) DEFAULT 'normal',
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for ca_communications
CREATE INDEX idx_ca_comm_client ON ca_communications(client_id);
CREATE INDEX idx_ca_comm_ca ON ca_communications(ca_id);
CREATE INDEX idx_ca_comm_filing_task ON ca_communications(filing_task_id);
CREATE INDEX idx_ca_comm_created ON ca_communications(created_at DESC);
CREATE INDEX idx_ca_comm_unread ON ca_communications(is_read) WHERE is_read = false;

-- =====================================================
-- 5. CA Performance Metrics Table
-- =====================================================
-- Tracks CA performance metrics for reporting

CREATE TABLE IF NOT EXISTS ca_performance_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Relationships
  ca_id UUID NOT NULL REFERENCES ca_partners(id) ON DELETE CASCADE,
  
  -- Period
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  
  -- Metrics
  total_clients INTEGER DEFAULT 0,
  active_clients INTEGER DEFAULT 0,
  returns_filed INTEGER DEFAULT 0,
  returns_on_time INTEGER DEFAULT 0,
  returns_late INTEGER DEFAULT 0,
  average_filing_time_hours DECIMAL(10, 2), -- Average time from submission to filing
  
  -- Client Satisfaction
  client_satisfaction_score DECIMAL(3, 2), -- 0.00 to 5.00
  total_reviews INTEGER DEFAULT 0,
  
  -- Revenue
  total_fees_earned DECIMAL(15, 2) DEFAULT 0,
  total_fees_paid DECIMAL(15, 2) DEFAULT 0,
  pending_fees DECIMAL(15, 2) DEFAULT 0,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  UNIQUE(ca_id, period_start, period_end),
  CONSTRAINT valid_period CHECK (period_end >= period_start),
  CONSTRAINT valid_satisfaction CHECK (client_satisfaction_score IS NULL OR (client_satisfaction_score >= 0 AND client_satisfaction_score <= 5))
);

-- Indexes for ca_performance_metrics
CREATE INDEX idx_ca_perf_ca ON ca_performance_metrics(ca_id);
CREATE INDEX idx_ca_perf_period ON ca_performance_metrics(period_start, period_end);

-- =====================================================
-- 6. CA Fee Invoices Table
-- =====================================================
-- Tracks invoices for CA services

CREATE TABLE IF NOT EXISTS ca_fee_invoices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Relationships
  ca_id UUID NOT NULL REFERENCES ca_partners(id),
  client_id UUID NOT NULL REFERENCES profiles(id),
  filing_task_id UUID REFERENCES filing_tasks(id),
  
  -- Invoice Details
  invoice_number TEXT UNIQUE NOT NULL,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  
  -- Amounts
  subtotal DECIMAL(15, 2) NOT NULL,
  gst_amount DECIMAL(15, 2) DEFAULT 0,
  total_amount DECIMAL(15, 2) NOT NULL,
  
  -- Line Items (stored as JSONB)
  line_items JSONB NOT NULL, -- Array of services and fees
  
  -- Payment Status
  payment_status TEXT CHECK (payment_status IN ('pending', 'paid', 'overdue', 'cancelled')) DEFAULT 'pending',
  payment_date DATE,
  payment_reference TEXT,
  payment_method TEXT,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  -- Constraints
  CONSTRAINT valid_amounts CHECK (total_amount = subtotal + gst_amount),
  CONSTRAINT valid_invoice_dates CHECK (due_date >= invoice_date)
);

-- Indexes for ca_fee_invoices
CREATE INDEX idx_ca_invoices_ca ON ca_fee_invoices(ca_id);
CREATE INDEX idx_ca_invoices_client ON ca_fee_invoices(client_id);
CREATE INDEX idx_ca_invoices_status ON ca_fee_invoices(payment_status);
CREATE INDEX idx_ca_invoices_date ON ca_fee_invoices(invoice_date);
CREATE INDEX idx_ca_invoices_due_date ON ca_fee_invoices(due_date);

-- =====================================================
-- 7. CA Document Sharing Table
-- =====================================================
-- Tracks documents shared between clients and CAs

CREATE TABLE IF NOT EXISTS ca_document_sharing (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  
  -- Relationships
  client_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ca_id UUID NOT NULL REFERENCES ca_partners(id),
  filing_task_id UUID REFERENCES filing_tasks(id),
  
  -- Document Details
  document_name TEXT NOT NULL,
  document_type TEXT, -- 'invoice', 'receipt', 'bank_statement', 'gst_return', etc.
  document_url TEXT NOT NULL,
  file_size_bytes BIGINT,
  mime_type TEXT,
  
  -- Sharing Details
  shared_by_type TEXT CHECK (shared_by_type IN ('client', 'ca')) NOT NULL,
  shared_by UUID NOT NULL REFERENCES auth.users(id),
  shared_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Access Control
  is_confidential BOOLEAN DEFAULT false,
  expiry_date DATE,
  
  -- Status
  is_viewed BOOLEAN DEFAULT false,
  viewed_at TIMESTAMP WITH TIME ZONE,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for ca_document_sharing
CREATE INDEX idx_ca_docs_client ON ca_document_sharing(client_id);
CREATE INDEX idx_ca_docs_ca ON ca_document_sharing(ca_id);
CREATE INDEX idx_ca_docs_filing_task ON ca_document_sharing(filing_task_id);
CREATE INDEX idx_ca_docs_shared_at ON ca_document_sharing(shared_at DESC);

-- =====================================================
-- 8. Triggers for Updated At
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply triggers to all tables
CREATE TRIGGER update_ca_partners_updated_at BEFORE UPDATE ON ca_partners
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_client_ca_assignments_updated_at BEFORE UPDATE ON client_ca_assignments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_filing_tasks_updated_at BEFORE UPDATE ON filing_tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ca_communications_updated_at BEFORE UPDATE ON ca_communications
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ca_performance_metrics_updated_at BEFORE UPDATE ON ca_performance_metrics
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ca_fee_invoices_updated_at BEFORE UPDATE ON ca_fee_invoices
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ca_document_sharing_updated_at BEFORE UPDATE ON ca_document_sharing
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 9. Row Level Security (RLS) Policies
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE ca_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_ca_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE filing_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ca_communications ENABLE ROW LEVEL SECURITY;
ALTER TABLE ca_performance_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE ca_fee_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE ca_document_sharing ENABLE ROW LEVEL SECURITY;

-- CA Partners: CAs can view their own profile, admins can view all
CREATE POLICY ca_partners_select_policy ON ca_partners
  FOR SELECT USING (
    auth.uid() = created_by OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY ca_partners_insert_policy ON ca_partners
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'ca'))
  );

CREATE POLICY ca_partners_update_policy ON ca_partners
  FOR UPDATE USING (
    auth.uid() = created_by OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Client-CA Assignments: Clients and their assigned CAs can view
CREATE POLICY client_ca_assignments_select_policy ON client_ca_assignments
  FOR SELECT USING (
    auth.uid() = client_id OR
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY client_ca_assignments_insert_policy ON client_ca_assignments
  FOR INSERT WITH CHECK (
    auth.uid() = client_id OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY client_ca_assignments_update_policy ON client_ca_assignments
  FOR UPDATE USING (
    auth.uid() = client_id OR
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Filing Tasks: Clients and their assigned CAs can view
CREATE POLICY filing_tasks_select_policy ON filing_tasks
  FOR SELECT USING (
    auth.uid() = client_id OR
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY filing_tasks_insert_policy ON filing_tasks
  FOR INSERT WITH CHECK (
    auth.uid() = client_id OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY filing_tasks_update_policy ON filing_tasks
  FOR UPDATE USING (
    auth.uid() = client_id OR
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- CA Communications: Clients and CAs involved can view
CREATE POLICY ca_communications_select_policy ON ca_communications
  FOR SELECT USING (
    auth.uid() = client_id OR
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY ca_communications_insert_policy ON ca_communications
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id
  );

-- CA Performance Metrics: CAs can view their own, admins can view all
CREATE POLICY ca_performance_metrics_select_policy ON ca_performance_metrics
  FOR SELECT USING (
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- CA Fee Invoices: Clients and CAs involved can view
CREATE POLICY ca_fee_invoices_select_policy ON ca_fee_invoices
  FOR SELECT USING (
    auth.uid() = client_id OR
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY ca_fee_invoices_insert_policy ON ca_fee_invoices
  FOR INSERT WITH CHECK (
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- CA Document Sharing: Clients and CAs involved can view
CREATE POLICY ca_document_sharing_select_policy ON ca_document_sharing
  FOR SELECT USING (
    auth.uid() = client_id OR
    ca_id IN (SELECT id FROM ca_partners WHERE created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY ca_document_sharing_insert_policy ON ca_document_sharing
  FOR INSERT WITH CHECK (
    auth.uid() = shared_by
  );

-- =====================================================
-- 10. Helper Functions
-- =====================================================

-- Function to get CA dashboard summary
CREATE OR REPLACE FUNCTION get_ca_dashboard_summary(p_ca_id UUID)
RETURNS JSON AS $$
DECLARE
  result JSON;
BEGIN
  SELECT json_build_object(
    'total_clients', (
      SELECT COUNT(DISTINCT client_id)
      FROM client_ca_assignments
      WHERE ca_id = p_ca_id AND assignment_status = 'active'
    ),
    'pending_tasks', (
      SELECT COUNT(*)
      FROM filing_tasks
      WHERE ca_id = p_ca_id AND status IN ('draft', 'under_review')
    ),
    'upcoming_deadlines', (
      SELECT COUNT(*)
      FROM filing_tasks
      WHERE ca_id = p_ca_id 
        AND status NOT IN ('filed', 'cancelled')
        AND due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days'
    ),
    'unread_messages', (
      SELECT COUNT(*)
      FROM ca_communications
      WHERE ca_id = p_ca_id AND is_read = false
    ),
    'pending_fees', (
      SELECT COALESCE(SUM(total_amount), 0)
      FROM ca_fee_invoices
      WHERE ca_id = p_ca_id AND payment_status = 'pending'
    )
  ) INTO result;
  
  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update filing task status with validation
CREATE OR REPLACE FUNCTION update_filing_task_status(
  p_task_id UUID,
  p_new_status TEXT,
  p_ca_comments TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  current_status TEXT;
BEGIN
  -- Get current status
  SELECT status INTO current_status FROM filing_tasks WHERE id = p_task_id;
  
  -- Validate status transition
  IF current_status = 'draft' AND p_new_status NOT IN ('under_review', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status transition from draft to %', p_new_status;
  END IF;
  
  IF current_status = 'under_review' AND p_new_status NOT IN ('approved', 'rejected', 'draft') THEN
    RAISE EXCEPTION 'Invalid status transition from under_review to %', p_new_status;
  END IF;
  
  IF current_status = 'approved' AND p_new_status NOT IN ('filed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status transition from approved to %', p_new_status;
  END IF;
  
  -- Update status
  UPDATE filing_tasks
  SET 
    status = p_new_status,
    ca_comments = COALESCE(p_ca_comments, ca_comments),
    ca_review_date = CASE WHEN p_new_status = 'under_review' THEN NOW() ELSE ca_review_date END,
    approval_date = CASE WHEN p_new_status = 'approved' THEN NOW() ELSE approval_date END,
    filed_date = CASE WHEN p_new_status = 'filed' THEN NOW() ELSE filed_date END
  WHERE id = p_task_id;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 11. Comments
-- =====================================================

COMMENT ON TABLE ca_partners IS 'Stores Chartered Accountant partner information';
COMMENT ON TABLE client_ca_assignments IS 'Maps clients to their assigned CA partners';
COMMENT ON TABLE filing_tasks IS 'Tracks GST returns and other compliance filing tasks';
COMMENT ON TABLE ca_communications IS 'Stores messages between clients and CAs';
COMMENT ON TABLE ca_performance_metrics IS 'Tracks CA performance metrics for reporting';
COMMENT ON TABLE ca_fee_invoices IS 'Tracks invoices for CA services';
COMMENT ON TABLE ca_document_sharing IS 'Tracks documents shared between clients and CAs';

-- =====================================================
-- Migration Complete
-- =====================================================
