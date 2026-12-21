-- End-of-Day Summaries Migration
-- Requirements: 8.8

CREATE TABLE IF NOT EXISTS end_of_day_summaries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  date DATE NOT NULL UNIQUE,
  total_sales DECIMAL(15,2) NOT NULL DEFAULT 0,
  cash_sales DECIMAL(15,2) NOT NULL DEFAULT 0,
  upi_sales DECIMAL(15,2) NOT NULL DEFAULT 0,
  card_sales DECIMAL(15,2) NOT NULL DEFAULT 0,
  credit_sales DECIMAL(15,2) NOT NULL DEFAULT 0,
  total_expenses DECIMAL(15,2) NOT NULL DEFAULT 0,
  gross_profit DECIMAL(15,2) NOT NULL DEFAULT 0,
  net_profit DECIMAL(15,2) NOT NULL DEFAULT 0,
  transaction_count INTEGER NOT NULL DEFAULT 0,
  average_transaction_value DECIMAL(15,2) NOT NULL DEFAULT 0,
  top_selling_products JSONB,
  payment_method_breakdown JSONB,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_end_of_day_summaries_date ON end_of_day_summaries(date);

ALTER TABLE end_of_day_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY end_of_day_summaries_select_policy ON end_of_day_summaries
  FOR SELECT
  TO authenticated USING (created_by = auth.uid());

CREATE POLICY end_of_day_summaries_insert_policy ON end_of_day_summaries
  FOR INSERT
  WITH CHECK (created_by = auth.uid());

COMMENT ON TABLE end_of_day_summaries IS 'Daily sales and profit summaries for retailers';
