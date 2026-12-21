-- Product Localizations Migration
-- Requirements: 8.9

CREATE TABLE IF NOT EXISTS product_localizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE UNIQUE,
  localized_name JSONB NOT NULL,
  localized_category JSONB,
  localized_description JSONB,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_localizations_product ON product_localizations(product_id);

ALTER TABLE product_localizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY product_localizations_select_policy ON product_localizations
  FOR SELECT
  USING (true);

CREATE POLICY product_localizations_insert_policy ON product_localizations
  FOR INSERT
  TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.seller_id = auth.uid()));

CREATE POLICY product_localizations_update_policy ON product_localizations
  FOR UPDATE
  TO authenticated USING (EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.seller_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.seller_id = auth.uid()));

COMMENT ON TABLE product_localizations IS 'Localized product names and descriptions for regional languages';
COMMENT ON COLUMN product_localizations.localized_name IS 'JSON object with language codes as keys (en, hi, mr, gu, ta, te, bn)';
