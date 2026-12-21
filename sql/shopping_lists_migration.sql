-- Shopping Lists Migration
-- Requirements: 8.7

-- Shopping Lists Table
CREATE TABLE IF NOT EXISTS shopping_lists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  generated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  items JSONB NOT NULL,
  total_items INTEGER NOT NULL DEFAULT 0,
  estimated_cost DECIMAL(15,2) NOT NULL DEFAULT 0,
  status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ORDERED', 'COMPLETED')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add last_ordered_at to products if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'products' AND column_name = 'last_ordered_at'
  ) THEN
    ALTER TABLE products ADD COLUMN last_ordered_at TIMESTAMP WITH TIME ZONE;
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_shopping_lists_generated_at ON shopping_lists(generated_at);
CREATE INDEX IF NOT EXISTS idx_shopping_lists_status ON shopping_lists(status);
CREATE INDEX IF NOT EXISTS idx_products_last_ordered_at ON products(last_ordered_at);

-- RLS Policies
ALTER TABLE shopping_lists ENABLE ROW LEVEL SECURITY;

CREATE POLICY shopping_lists_select_policy ON shopping_lists
  FOR SELECT
  TO authenticated USING (created_by = auth.uid());

CREATE POLICY shopping_lists_insert_policy ON shopping_lists
  FOR INSERT
  WITH CHECK (created_by = auth.uid());

-- Comments
COMMENT ON TABLE shopping_lists IS 'Generated shopping lists for reordering products';
COMMENT ON COLUMN shopping_lists.items IS 'JSON array of products that need reordering';
COMMENT ON COLUMN products.last_ordered_at IS 'Last time product was ordered';
