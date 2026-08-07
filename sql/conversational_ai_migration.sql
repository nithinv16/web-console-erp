-- Conversational AI Assistant Schema
-- Phase 25: AI Conversational Assistant with RAG

-- Enable pgvector extension for vector embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- =============================================
-- Conversation Sessions Table
-- =============================================
CREATE TABLE IF NOT EXISTS conversation_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT, -- Auto-generated from first query
  context JSONB DEFAULT '[]'::jsonb, -- Last 10 messages for context
  metadata JSONB, -- Additional session data
  is_active BOOLEAN DEFAULT true,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  last_message_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conversation_sessions_org ON conversation_sessions(organization_id);
CREATE INDEX idx_conversation_sessions_user ON conversation_sessions(user_id);
CREATE INDEX idx_conversation_sessions_active ON conversation_sessions(is_active);

-- =============================================
-- Conversation Messages Table
-- =============================================
CREATE TABLE IF NOT EXISTS conversation_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES conversation_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  intent TEXT, -- Classified intent: 'financial_query', 'gst_query', 'invoice_search', etc.
  entities JSONB, -- Extracted entities: dates, amounts, party names
  confidence_score DECIMAL(5,2), -- 0-100 confidence for assistant messages
  citations JSONB, -- Document references [{doc_id, doc_type, excerpt, relevance}]
  tokens_used INTEGER, -- Token count for cost tracking
  response_time_ms INTEGER, -- Response time in milliseconds
  feedback_rating INTEGER CHECK (feedback_rating BETWEEN 1 AND 5),
  feedback_text TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conversation_messages_session ON conversation_messages(session_id);
CREATE INDEX idx_conversation_messages_created ON conversation_messages(created_at);
CREATE INDEX idx_conversation_messages_intent ON conversation_messages(intent);

-- =============================================
-- Document Embeddings Table (for RAG)
-- =============================================
CREATE TABLE IF NOT EXISTS document_embeddings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL, -- 'invoice', 'ledger', 'gst_circular', 'transaction', etc.
  document_id UUID, -- Reference to actual document
  content_chunk TEXT NOT NULL, -- Text chunk (max 500 tokens)
  chunk_index INTEGER DEFAULT 0, -- Chunk number within document
  embedding vector(1024), -- AWS Bedrock Titan embedding dimension (1024)
  metadata JSONB, -- {title, date, amount, party_name, etc.}
  indexed_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_document_embeddings_org ON document_embeddings(organization_id);
CREATE INDEX idx_document_embeddings_type ON document_embeddings(document_type);
CREATE INDEX idx_document_embeddings_doc ON document_embeddings(document_id);

-- Vector similarity index for fast semantic search
CREATE INDEX idx_document_embeddings_vector 
  ON document_embeddings 
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- =============================================
-- Assistant Feedback Table
-- =============================================
CREATE TABLE IF NOT EXISTS assistant_feedback (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  message_id UUID NOT NULL REFERENCES conversation_messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE SET NULL,
  feedback_type TEXT CHECK (feedback_type IN ('correction', 'helpful', 'not_helpful', 'incomplete')),
  original_answer TEXT,
  corrected_answer TEXT,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_assistant_feedback_org ON assistant_feedback(organization_id);
CREATE INDEX idx_assistant_feedback_message ON assistant_feedback(message_id);
CREATE INDEX idx_assistant_feedback_type ON assistant_feedback(feedback_type);

-- =============================================
-- Query Intents Table
-- =============================================
CREATE TABLE IF NOT EXISTS query_intents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  intent_name TEXT UNIQUE NOT NULL,
  description TEXT,
  example_queries TEXT[], -- Sample queries for this intent
  sql_template TEXT, -- SQL template for structured queries
  requires_clarification BOOLEAN DEFAULT false,
  confidence_threshold DECIMAL(5,2) DEFAULT 70.0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pre-populate common intents
INSERT INTO query_intents (intent_name, description, example_queries, requires_clarification) VALUES
  ('financial_query', 'P&L, balance sheet, financial reports', ARRAY['Show P&L for last quarter', 'What is my revenue this month', 'Balance sheet'], false),
  ('invoice_search', 'Search and filter invoices', ARRAY['Show invoices for November', 'Which invoices are above 50000', 'Find invoice for ABC Traders'], false),
  ('gst_query', 'GST compliance and tax queries', ARRAY['Show GSTR-1 summary', 'Which invoices missing GSTIN', 'GST payable this month'], false),
  ('gst_rule_explain', 'Explain GST rules and regulations', ARRAY['Explain ITC reversal', 'What is reverse charge', 'HSN code for laptops'], true),
  ('payment_status', 'Outstanding payments and receivables', ARRAY['Who owes me money', 'Pending payments from customers', 'Overdue invoices'], false),
  ('inventory_query', 'Stock levels and inventory', ARRAY['Stock level of Product X', 'Low stock items', 'Inventory value'], false),
  ('anomaly_detection', 'Detect data issues and anomalies', ARRAY['Find duplicate invoices', 'Missing GSTINs', 'Tax calculation errors'], false),
  ('general_accounting', 'General accounting questions', ARRAY['How to record expense', 'What is depreciation', 'Accounting for advance'], true)
ON CONFLICT (intent_name) DO NOTHING;

-- =============================================
-- Confidence Escalations Table
-- =============================================
CREATE TABLE IF NOT EXISTS confidence_escalations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  message_id UUID NOT NULL REFERENCES conversation_messages(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  assistant_response TEXT,
  confidence_score DECIMAL(5,2),
  escalation_reason TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'answered', 'dismissed')),
  expert_response TEXT,
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_confidence_escalations_org ON confidence_escalations(organization_id);
CREATE INDEX idx_confidence_escalations_status ON confidence_escalations(status);
CREATE INDEX idx_confidence_escalations_created ON confidence_escalations(created_at);

-- =============================================
-- GST Knowledge Base Table
-- =============================================
CREATE TABLE IF NOT EXISTS gst_knowledge_base (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  topic TEXT NOT NULL,
  section_reference TEXT, -- e.g., "Section 17(5)", "Rule 86B"
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  simplified_explanation TEXT, -- Layman's explanation
  examples JSONB, -- Practical examples
  applicable_states TEXT[], -- State-specific rules
  effective_from DATE,
  embedding vector(1024),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_gst_knowledge_topic ON gst_knowledge_base(topic);
CREATE INDEX idx_gst_knowledge_vector 
  ON gst_knowledge_base 
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 50);

-- Pre-populate common GST topics
INSERT INTO gst_knowledge_base (topic, section_reference, title, description, simplified_explanation) VALUES
  ('ITC', 'Section 17(5)', 'ITC Reversal - Personal Use', 
   'Input Tax Credit cannot be claimed on goods/services for personal consumption', 
   'You cannot claim GST paid on items used personally (e.g., employee personal laptop, family health insurance)'),
  ('Reverse Charge', 'Section 9(3)', 'Reverse Charge Mechanism', 
   'Recipient pays GST instead of supplier in specific cases',
   'In reverse charge, YOU pay the GST even though seller should normally pay. Applies to: unregistered suppliers, legal services, director remuneration'),
  ('GSTR-1', 'Rule 59', 'GSTR-1 Filing', 
   'Monthly/quarterly return of outward supplies', 
   'Report all your sales invoices in GSTR-1 by 11th of next month. Include B2B, B2C, exports, credit notes'),
  ('GSTR-3B', 'Rule 61', 'GSTR-3B Summary Return', 
   'Monthly summary of sales, purchases, and tax liability',
   'Pay your GST by 20th of next month. Show total sales, ITC claimed, and net tax payable')
ON CONFLICT DO NOTHING;

-- =============================================
-- Anomaly Detection Results Table
-- =============================================
CREATE TABLE IF NOT EXISTS anomaly_detection_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  anomaly_type TEXT NOT NULL, -- 'missing_gstin', 'duplicate_invoice', 'tax_mismatch', etc.
  severity TEXT CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  affected_document_type TEXT,
  affected_document_id UUID,
  description TEXT NOT NULL,
  suggested_action TEXT,
  auto_detected BOOLEAN DEFAULT true,
  status TEXT DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved', 'ignored')),
  resolved_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_anomaly_detection_org ON anomaly_detection_results(organization_id);
CREATE INDEX idx_anomaly_detection_type ON anomaly_detection_results(anomaly_type);
CREATE INDEX idx_anomaly_detection_status ON anomaly_detection_results(status);
CREATE INDEX idx_anomaly_detection_severity ON anomaly_detection_results(severity);

-- =============================================
-- Triggers for updated_at
-- =============================================
CREATE OR REPLACE FUNCTION update_conversation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_conversation_sessions_updated_at
  BEFORE UPDATE ON conversation_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_conversation_updated_at();

CREATE TRIGGER trigger_query_intents_updated_at
  BEFORE UPDATE ON query_intents
  FOR EACH ROW
  EXECUTE FUNCTION update_conversation_updated_at();

CREATE TRIGGER trigger_gst_knowledge_updated_at
  BEFORE UPDATE ON gst_knowledge_base
  FOR EACH ROW
  EXECUTE FUNCTION update_conversation_updated_at();

-- =============================================
-- Row Level Security
-- =============================================
ALTER TABLE conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE confidence_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE anomaly_detection_results ENABLE ROW LEVEL SECURITY;

-- Policies (organization-based access)
CREATE POLICY conversation_sessions_policy ON conversation_sessions
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY conversation_messages_policy ON conversation_messages
  USING (session_id IN (
    SELECT id FROM conversation_sessions WHERE organization_id IN (
      SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY document_embeddings_policy ON document_embeddings
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY assistant_feedback_policy ON assistant_feedback
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY confidence_escalations_policy ON confidence_escalations
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

CREATE POLICY anomaly_detection_policy ON anomaly_detection_results
  USING (organization_id IN (
    SELECT organization_id FROM organization_users WHERE user_id = auth.uid()
  ));

-- GST knowledge base is public (no RLS needed - contains general rules)
-- query_intents is public (contains intent templates)

COMMENT ON TABLE conversation_sessions IS 'Multi-turn conversation tracking for AI assistant';
COMMENT ON TABLE conversation_messages IS 'Individual messages with intent, entities, and confidence scores';
COMMENT ON TABLE document_embeddings IS 'Vector embeddings for RAG semantic search (pgvector)';
COMMENT ON TABLE assistant_feedback IS 'User feedback for learning and improvement';
COMMENT ON TABLE query_intents IS 'Pre-defined query intent patterns';
COMMENT ON TABLE confidence_escalations IS 'Low-confidence queries routed to human experts';
COMMENT ON TABLE gst_knowledge_base IS 'GST rules and compliance knowledge with embeddings';
COMMENT ON TABLE anomaly_detection_results IS 'Proactively detected data anomalies and issues';
