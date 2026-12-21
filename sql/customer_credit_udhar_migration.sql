-- Customer Credit (Udhar) Tracking Migration
-- Requirements: 8.5

-- Customer Credit Transactions Table
CREATE TABLE IF NOT EXISTS customer_credit_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('CREDIT_SALE', 'PAYMENT')),
  amount DECIMAL(15,2) NOT NULL,
  balance DECIMAL(15,2) NOT NULL,
  invoice_id UUID REFERENCES invoices(id),
  payment_id UUID REFERENCES payments(id),
  description TEXT NOT NULL,
  date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  due_date TIMESTAMP WITH TIME ZONE,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Customer Credit Reminders Table
CREATE TABLE IF NOT EXISTS customer_credit_reminders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  balance DECIMAL(15,2) NOT NULL,
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  sent_by UUID NOT NULL REFERENCES auth.users(id),
  method VARCHAR(20) DEFAULT 'SMS' CHECK (method IN ('SMS', 'WHATSAPP', 'EMAIL', 'CALL')),
  status VARCHAR(20) DEFAULT 'SENT' CHECK (status IN ('SENT', 'DELIVERED', 'FAILED')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_customer_credit_transactions_customer ON customer_credit_transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_credit_transactions_type ON customer_credit_transactions(type);
CREATE INDEX IF NOT EXISTS idx_customer_credit_transactions_date ON customer_credit_transactions(date);
CREATE INDEX IF NOT EXISTS idx_customer_credit_transactions_due_date ON customer_credit_transactions(due_date);
CREATE INDEX IF NOT EXISTS idx_customer_credit_reminders_customer ON customer_credit_reminders(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_credit_reminders_sent_at ON customer_credit_reminders(sent_at);

-- RLS Policies
ALTER TABLE customer_credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_credit_reminders ENABLE ROW LEVEL SECURITY;

-- Users can view credit transactions
CREATE POLICY customer_credit_transactions_select_policy ON customer_credit_transactions
  FOR SELECT
  TO authenticated USING (created_by = auth.uid());

-- Users can create credit transactions
CREATE POLICY customer_credit_transactions_insert_policy ON customer_credit_transactions
  FOR INSERT
  WITH CHECK (created_by = auth.uid());

-- Users can view reminders
CREATE POLICY customer_credit_reminders_select_policy ON customer_credit_reminders
  FOR SELECT
  TO authenticated USING (sent_by = auth.uid());

-- Users can create reminders
CREATE POLICY customer_credit_reminders_insert_policy ON customer_credit_reminders
  FOR INSERT
  WITH CHECK (sent_by = auth.uid());

-- Add credit_limit column to customers table if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'customers' AND column_name = 'credit_limit'
  ) THEN
    ALTER TABLE customers ADD COLUMN credit_limit DECIMAL(15,2) DEFAULT 0;
  END IF;
END $$;

-- Comments
COMMENT ON TABLE customer_credit_transactions IS 'Customer credit (udhar) transactions tracking';
COMMENT ON TABLE customer_credit_reminders IS 'Payment reminder history for customers with credit';
COMMENT ON COLUMN customer_credit_transactions.type IS 'CREDIT_SALE for new credit, PAYMENT for payment received';
COMMENT ON COLUMN customer_credit_transactions.balance IS 'Running balance after this transaction';
COMMENT ON COLUMN customer_credit_transactions.due_date IS 'Payment due date for credit sales';
COMMENT ON COLUMN customers.credit_limit IS 'Maximum credit limit allowed for customer';
