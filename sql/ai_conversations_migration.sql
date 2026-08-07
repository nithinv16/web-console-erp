-- AI Conversations Migration
-- Stores conversation history for AI assistant

-- Create ai_conversations table
CREATE TABLE IF NOT EXISTS ai_conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  message_type TEXT NOT NULL CHECK (message_type IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_ai_conversations_conversation_id ON ai_conversations(conversation_id);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_id ON ai_conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_company_id ON ai_conversations(company_id);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_created_at ON ai_conversations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_created ON ai_conversations(user_id, created_at DESC);

-- Create updated_at trigger
CREATE TRIGGER update_ai_conversations_updated_at
  BEFORE UPDATE ON ai_conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their own conversations"
  ON ai_conversations
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own conversations"
  ON ai_conversations
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own conversations"
  ON ai_conversations
  FOR DELETE
  USING (auth.uid() = user_id);

-- Create function to get conversation summary
CREATE OR REPLACE FUNCTION get_conversation_summary(
  p_user_id UUID,
  p_limit INT DEFAULT 20
)
RETURNS TABLE (
  conversation_id TEXT,
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE,
  message_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.conversation_id,
    (
      SELECT content 
      FROM ai_conversations 
      WHERE conversation_id = c.conversation_id 
      ORDER BY created_at DESC 
      LIMIT 1
    ) as last_message,
    MAX(c.created_at) as last_message_at,
    COUNT(*) as message_count
  FROM ai_conversations c
  WHERE c.user_id = p_user_id
  GROUP BY c.conversation_id
  ORDER BY last_message_at DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to clean old conversations
CREATE OR REPLACE FUNCTION clean_old_conversations(
  p_days_old INT DEFAULT 90
)
RETURNS INT AS $$
DECLARE
  v_deleted_count INT;
BEGIN
  DELETE FROM ai_conversations
  WHERE created_at < NOW() - (p_days_old || ' days')::INTERVAL;
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  
  RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions
GRANT SELECT, INSERT, DELETE ON ai_conversations TO authenticated;
GRANT EXECUTE ON FUNCTION get_conversation_summary TO authenticated;
GRANT EXECUTE ON FUNCTION clean_old_conversations TO service_role;

-- Add comments
COMMENT ON TABLE ai_conversations IS 'Stores conversation history for AI assistant';
COMMENT ON COLUMN ai_conversations.conversation_id IS 'Unique identifier for conversation thread';
COMMENT ON COLUMN ai_conversations.message_type IS 'Type of message: user, assistant, or system';
COMMENT ON COLUMN ai_conversations.content IS 'Message content';
COMMENT ON COLUMN ai_conversations.metadata IS 'Additional metadata like suggestions, actions, tokens used';
COMMENT ON FUNCTION get_conversation_summary IS 'Get summary of user conversations';
COMMENT ON FUNCTION clean_old_conversations IS 'Clean conversations older than specified days';
