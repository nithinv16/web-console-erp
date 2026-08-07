-- Cash Drawer Management Migration
-- Requirements: 8.4

-- Cash Drawer Sessions Table
CREATE TABLE IF NOT EXISTS cash_drawer_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0,
  closing_balance DECIMAL(15,2),
  expected_cash DECIMAL(15,2),
  actual_cash DECIMAL(15,2),
  variance DECIMAL(15,2),
  opened_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  opened_by UUID NOT NULL REFERENCES auth.users(id),
  closed_at TIMESTAMP WITH TIME ZONE,
  closed_by UUID REFERENCES auth.users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  denomination_count JSONB,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Cash Drawer Transactions Table
CREATE TABLE IF NOT EXISTS cash_drawer_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES cash_drawer_sessions(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('SALE', 'EXPENSE', 'CASH_IN', 'CASH_OUT')),
  amount DECIMAL(15,2) NOT NULL,
  description TEXT NOT NULL,
  reference VARCHAR(255),
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_cash_drawer_sessions_status ON cash_drawer_sessions(status);
CREATE INDEX IF NOT EXISTS idx_cash_drawer_sessions_opened_by ON cash_drawer_sessions(opened_by);
CREATE INDEX IF NOT EXISTS idx_cash_drawer_sessions_opened_at ON cash_drawer_sessions(opened_at);
CREATE INDEX IF NOT EXISTS idx_cash_drawer_transactions_session ON cash_drawer_transactions(session_id);
CREATE INDEX IF NOT EXISTS idx_cash_drawer_transactions_type ON cash_drawer_transactions(type);
CREATE INDEX IF NOT EXISTS idx_cash_drawer_transactions_timestamp ON cash_drawer_transactions(timestamp);

-- RLS Policies
ALTER TABLE cash_drawer_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash_drawer_transactions ENABLE ROW LEVEL SECURITY;

-- Users can view their own sessions
CREATE POLICY cash_drawer_sessions_select_policy ON cash_drawer_sessions
  FOR SELECT
  USING (opened_by = auth.uid());

-- Users can create sessions
CREATE POLICY cash_drawer_sessions_insert_policy ON cash_drawer_sessions
  FOR INSERT
  WITH CHECK (opened_by = auth.uid());

-- Users can update their own open sessions
CREATE POLICY cash_drawer_sessions_update_policy ON cash_drawer_sessions
  FOR UPDATE
  USING (opened_by = auth.uid() AND status = 'OPEN');

-- Users can view transactions for their sessions
CREATE POLICY cash_drawer_transactions_select_policy ON cash_drawer_transactions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM cash_drawer_sessions
      WHERE cash_drawer_sessions.id = cash_drawer_transactions.session_id
      AND cash_drawer_sessions.opened_by = auth.uid()
    )
  );

-- Users can create transactions for their open sessions
CREATE POLICY cash_drawer_transactions_insert_policy ON cash_drawer_transactions
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM cash_drawer_sessions
      WHERE cash_drawer_sessions.id = cash_drawer_transactions.session_id
      AND cash_drawer_sessions.opened_by = auth.uid()
      AND cash_drawer_sessions.status = 'OPEN'
    )
  );

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_cash_drawer_sessions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
CREATE TRIGGER cash_drawer_sessions_updated_at_trigger
  BEFORE UPDATE ON cash_drawer_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_cash_drawer_sessions_updated_at();

-- Function to prevent reopening closed sessions
CREATE OR REPLACE FUNCTION prevent_reopen_closed_session()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'CLOSED' AND NEW.status = 'OPEN' THEN
    RAISE EXCEPTION 'Cannot reopen a closed cash drawer session';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to prevent reopening
CREATE TRIGGER prevent_reopen_trigger
  BEFORE UPDATE ON cash_drawer_sessions
  FOR EACH ROW
  EXECUTE FUNCTION prevent_reopen_closed_session();

-- Comments
COMMENT ON TABLE cash_drawer_sessions IS 'Cash drawer sessions for tracking daily cash operations';
COMMENT ON TABLE cash_drawer_transactions IS 'Individual transactions within cash drawer sessions';
COMMENT ON COLUMN cash_drawer_sessions.opening_balance IS 'Cash amount at the start of the session';
COMMENT ON COLUMN cash_drawer_sessions.closing_balance IS 'Actual cash counted at the end of the session';
COMMENT ON COLUMN cash_drawer_sessions.expected_cash IS 'Expected cash based on transactions';
COMMENT ON COLUMN cash_drawer_sessions.variance IS 'Difference between expected and actual cash';
COMMENT ON COLUMN cash_drawer_sessions.denomination_count IS 'JSON object with denomination breakdown';
COMMENT ON COLUMN cash_drawer_transactions.type IS 'Type of transaction: SALE, EXPENSE, CASH_IN, CASH_OUT';
