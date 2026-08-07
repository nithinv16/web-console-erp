-- =====================================================
-- Wholesaler & Distributor Features Migration
-- =====================================================
-- This migration adds support for:
-- 1. Party-wise rate contracts
-- 2. Route-wise order collection
-- 3. Picking lists
-- 4. Multi-warehouse optimization
-- 5. Consignment stock tracking
-- 6. Multi-invoice delivery challans
-- 7. Distributor dashboards
-- 8. Secondary sales tracking
-- 9. Distributor-specific reports

-- =====================================================
-- 1. Rate Contracts Table
-- =====================================================
CREATE TABLE IF NOT EXISTS rate_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_number TEXT UNIQUE NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  valid_from DATE NOT NULL,
  valid_to DATE NOT NULL,
  minimum_order_quantity DECIMAL(15,3),
  minimum_order_value DECIMAL(15,2),
  payment_terms INTEGER DEFAULT 0, -- Days
  payment_terms_description TEXT,
  credit_limit DECIMAL(15,2),
  status TEXT CHECK (status IN ('draft', 'active', 'expired', 'cancelled')) DEFAULT 'draft',
  notes TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Rate Contract Line Items (Product-specific rates)
CREATE TABLE IF NOT EXISTS rate_contract_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rate_contract_id UUID NOT NULL REFERENCES rate_contracts(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  rate DECIMAL(15,2) NOT NULL,
  minimum_quantity DECIMAL(15,3),
  maximum_quantity DECIMAL(15,3),
  discount_percentage DECIMAL(5,2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(rate_contract_id, product_id)
);

-- =====================================================
-- 2. Routes & Territories
-- =====================================================
CREATE TABLE IF NOT EXISTS sales_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_code TEXT UNIQUE NOT NULL,
  route_name TEXT NOT NULL,
  territory TEXT,
  sales_rep_id UUID REFERENCES profiles(id),
  visit_frequency TEXT, -- 'daily', 'weekly', 'biweekly', 'monthly'
  estimated_duration_minutes INTEGER,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Customer Route Assignments
CREATE TABLE IF NOT EXISTS customer_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES sales_routes(id) ON DELETE CASCADE,
  visit_day TEXT, -- 'monday', 'tuesday', etc.
  visit_sequence INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(customer_id, route_id)
);

-- Route Visits (Check-ins)
CREATE TABLE IF NOT EXISTS route_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id UUID NOT NULL REFERENCES sales_routes(id),
  sales_rep_id UUID NOT NULL REFERENCES profiles(id),
  customer_id UUID REFERENCES customers(id),
  visit_date DATE NOT NULL,
  check_in_time TIMESTAMP WITH TIME ZONE,
  check_out_time TIMESTAMP WITH TIME ZONE,
  check_in_location JSONB, -- {lat, lng, address}
  check_out_location JSONB,
  order_taken BOOLEAN DEFAULT false,
  order_id UUID REFERENCES sales_orders(id),
  notes TEXT,
  photos JSONB, -- Array of photo URLs
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- =====================================================
-- 3. Picking Lists
-- =====================================================
CREATE TABLE IF NOT EXISTS picking_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  picking_list_number TEXT UNIQUE NOT NULL,
  warehouse_id UUID REFERENCES warehouses(id),
  picker_id UUID REFERENCES profiles(id),
  status TEXT CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')) DEFAULT 'pending',
  picking_date DATE NOT NULL,
  priority TEXT CHECK (priority IN ('low', 'normal', 'high', 'urgent')) DEFAULT 'normal',
  total_items INTEGER DEFAULT 0,
  picked_items INTEGER DEFAULT 0,
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Picking List Items
CREATE TABLE IF NOT EXISTS picking_list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  picking_list_id UUID NOT NULL REFERENCES picking_lists(id) ON DELETE CASCADE,
  sales_order_id UUID REFERENCES sales_orders(id),
  product_id UUID NOT NULL REFERENCES products(id),
  location_code TEXT, -- Warehouse location/bin
  quantity_ordered DECIMAL(15,3) NOT NULL,
  quantity_picked DECIMAL(15,3) DEFAULT 0,
  status TEXT CHECK (status IN ('pending', 'picked', 'short')) DEFAULT 'pending',
  picked_at TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- 4. Consignment Stock
-- =====================================================
CREATE TABLE IF NOT EXISTS consignment_stock (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consignment_number TEXT UNIQUE NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id),
  status TEXT CHECK (status IN ('sent', 'partial_sold', 'fully_sold', 'returned')) DEFAULT 'sent',
  sent_date DATE NOT NULL,
  expected_return_date DATE,
  actual_return_date DATE,
  total_value DECIMAL(15,2) DEFAULT 0,
  sold_value DECIMAL(15,2) DEFAULT 0,
  returned_value DECIMAL(15,2) DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Consignment Stock Items
CREATE TABLE IF NOT EXISTS consignment_stock_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consignment_id UUID NOT NULL REFERENCES consignment_stock(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity_sent DECIMAL(15,3) NOT NULL,
  quantity_sold DECIMAL(15,3) DEFAULT 0,
  quantity_returned DECIMAL(15,3) DEFAULT 0,
  rate DECIMAL(15,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- 5. Delivery Challans
-- =====================================================
CREATE TABLE IF NOT EXISTS delivery_challans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challan_number TEXT UNIQUE NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  warehouse_id UUID REFERENCES warehouses(id),
  delivery_date DATE NOT NULL,
  vehicle_number TEXT,
  driver_name TEXT,
  driver_phone TEXT,
  transporter_name TEXT,
  lr_number TEXT, -- Lorry Receipt Number
  lr_date DATE,
  status TEXT CHECK (status IN ('draft', 'dispatched', 'in_transit', 'delivered', 'cancelled')) DEFAULT 'draft',
  dispatched_at TIMESTAMP WITH TIME ZONE,
  delivered_at TIMESTAMP WITH TIME ZONE,
  delivery_location JSONB, -- {lat, lng, address}
  signature_image TEXT, -- URL to signature image
  delivery_notes TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- Delivery Challan Invoice Mapping (Multi-invoice support)
CREATE TABLE IF NOT EXISTS delivery_challan_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challan_id UUID NOT NULL REFERENCES delivery_challans(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(challan_id, invoice_id)
);

-- =====================================================
-- 6. Secondary Sales Tracking
-- =====================================================
CREATE TABLE IF NOT EXISTS secondary_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  distributor_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  retailer_id UUID REFERENCES customers(id),
  retailer_name TEXT NOT NULL,
  sale_date DATE NOT NULL,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity DECIMAL(15,3) NOT NULL,
  rate DECIMAL(15,2) NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  reported_by UUID REFERENCES profiles(id),
  reported_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  verified BOOLEAN DEFAULT false,
  verified_by UUID REFERENCES profiles(id),
  verified_at TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE
);

-- =====================================================
-- Indexes for Performance
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_rate_contracts_customer ON rate_contracts(customer_id);
CREATE INDEX IF NOT EXISTS idx_rate_contracts_dates ON rate_contracts(valid_from, valid_to);
CREATE INDEX IF NOT EXISTS idx_rate_contracts_status ON rate_contracts(status);
CREATE INDEX IF NOT EXISTS idx_rate_contract_items_product ON rate_contract_items(product_id);

CREATE INDEX IF NOT EXISTS idx_sales_routes_rep ON sales_routes(sales_rep_id);
CREATE INDEX IF NOT EXISTS idx_customer_routes_customer ON customer_routes(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_routes_route ON customer_routes(route_id);
CREATE INDEX IF NOT EXISTS idx_route_visits_date ON route_visits(visit_date);
CREATE INDEX IF NOT EXISTS idx_route_visits_rep ON route_visits(sales_rep_id);

CREATE INDEX IF NOT EXISTS idx_picking_lists_warehouse ON picking_lists(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_picking_lists_date ON picking_lists(picking_date);
CREATE INDEX IF NOT EXISTS idx_picking_lists_status ON picking_lists(status);
CREATE INDEX IF NOT EXISTS idx_picking_list_items_product ON picking_list_items(product_id);

CREATE INDEX IF NOT EXISTS idx_consignment_stock_customer ON consignment_stock(customer_id);
CREATE INDEX IF NOT EXISTS idx_consignment_stock_status ON consignment_stock(status);
CREATE INDEX IF NOT EXISTS idx_consignment_stock_dates ON consignment_stock(sent_date, expected_return_date);

CREATE INDEX IF NOT EXISTS idx_delivery_challans_customer ON delivery_challans(customer_id);
CREATE INDEX IF NOT EXISTS idx_delivery_challans_date ON delivery_challans(delivery_date);
CREATE INDEX IF NOT EXISTS idx_delivery_challans_status ON delivery_challans(status);

CREATE INDEX IF NOT EXISTS idx_secondary_sales_distributor ON secondary_sales(distributor_id);
CREATE INDEX IF NOT EXISTS idx_secondary_sales_date ON secondary_sales(sale_date);
CREATE INDEX IF NOT EXISTS idx_secondary_sales_product ON secondary_sales(product_id);

-- =====================================================
-- Row Level Security (RLS) Policies
-- =====================================================

-- Rate Contracts
ALTER TABLE rate_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY rate_contracts_company_isolation ON rate_contracts
  USING (company_id = current_setting('app.current_company_id')::uuid);

ALTER TABLE rate_contract_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY rate_contract_items_company_isolation ON rate_contract_items
  USING (
    rate_contract_id IN (
      SELECT id FROM rate_contracts 
      WHERE company_id = current_setting('app.current_company_id')::uuid
    )
  );

-- Sales Routes
ALTER TABLE sales_routes ENABLE ROW LEVEL SECURITY;
CREATE POLICY sales_routes_company_isolation ON sales_routes
  USING (company_id = current_setting('app.current_company_id')::uuid);

ALTER TABLE customer_routes ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_routes_company_isolation ON customer_routes
  USING (
    route_id IN (
      SELECT id FROM sales_routes 
      WHERE company_id = current_setting('app.current_company_id')::uuid
    )
  );

ALTER TABLE route_visits ENABLE ROW LEVEL SECURITY;
CREATE POLICY route_visits_company_isolation ON route_visits
  USING (company_id = current_setting('app.current_company_id')::uuid);

-- Picking Lists
ALTER TABLE picking_lists ENABLE ROW LEVEL SECURITY;
CREATE POLICY picking_lists_company_isolation ON picking_lists
  USING (company_id = current_setting('app.current_company_id')::uuid);

ALTER TABLE picking_list_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY picking_list_items_company_isolation ON picking_list_items
  USING (
    picking_list_id IN (
      SELECT id FROM picking_lists 
      WHERE company_id = current_setting('app.current_company_id')::uuid
    )
  );

-- Consignment Stock
ALTER TABLE consignment_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY consignment_stock_company_isolation ON consignment_stock
  USING (company_id = current_setting('app.current_company_id')::uuid);

ALTER TABLE consignment_stock_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY consignment_stock_items_company_isolation ON consignment_stock_items
  USING (
    consignment_id IN (
      SELECT id FROM consignment_stock 
      WHERE company_id = current_setting('app.current_company_id')::uuid
    )
  );

-- Delivery Challans
ALTER TABLE delivery_challans ENABLE ROW LEVEL SECURITY;
CREATE POLICY delivery_challans_company_isolation ON delivery_challans
  USING (company_id = current_setting('app.current_company_id')::uuid);

ALTER TABLE delivery_challan_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY delivery_challan_invoices_company_isolation ON delivery_challan_invoices
  USING (
    challan_id IN (
      SELECT id FROM delivery_challans 
      WHERE company_id = current_setting('app.current_company_id')::uuid
    )
  );

-- Secondary Sales
ALTER TABLE secondary_sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY secondary_sales_company_isolation ON secondary_sales
  USING (company_id = current_setting('app.current_company_id')::uuid);

-- =====================================================
-- Triggers for Updated At
-- =====================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_rate_contracts_updated_at BEFORE UPDATE ON rate_contracts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_rate_contract_items_updated_at BEFORE UPDATE ON rate_contract_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sales_routes_updated_at BEFORE UPDATE ON sales_routes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_picking_lists_updated_at BEFORE UPDATE ON picking_lists
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_consignment_stock_updated_at BEFORE UPDATE ON consignment_stock
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_consignment_stock_items_updated_at BEFORE UPDATE ON consignment_stock_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_delivery_challans_updated_at BEFORE UPDATE ON delivery_challans
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- Functions for Business Logic
-- =====================================================

-- Function to check if rate contract is valid for a customer
CREATE OR REPLACE FUNCTION is_rate_contract_valid(
  p_customer_id UUID,
  p_check_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  contract_id UUID,
  contract_number TEXT,
  valid_from DATE,
  valid_to DATE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    rc.id,
    rc.contract_number,
    rc.valid_from,
    rc.valid_to
  FROM rate_contracts rc
  WHERE rc.customer_id = p_customer_id
    AND rc.status = 'active'
    AND rc.valid_from <= p_check_date
    AND rc.valid_to >= p_check_date
    AND rc.company_id = current_setting('app.current_company_id')::uuid
  ORDER BY rc.valid_from DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get rate for a product under a contract
CREATE OR REPLACE FUNCTION get_contract_rate(
  p_contract_id UUID,
  p_product_id UUID,
  p_quantity DECIMAL DEFAULT 1
)
RETURNS DECIMAL AS $$
DECLARE
  v_rate DECIMAL;
BEGIN
  SELECT rate INTO v_rate
  FROM rate_contract_items
  WHERE rate_contract_id = p_contract_id
    AND product_id = p_product_id
    AND (minimum_quantity IS NULL OR minimum_quantity <= p_quantity)
    AND (maximum_quantity IS NULL OR maximum_quantity >= p_quantity)
  ORDER BY rate ASC
  LIMIT 1;
  
  RETURN v_rate;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update consignment stock totals
CREATE OR REPLACE FUNCTION update_consignment_totals()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE consignment_stock
  SET 
    total_value = (
      SELECT COALESCE(SUM(quantity_sent * rate), 0)
      FROM consignment_stock_items
      WHERE consignment_id = NEW.consignment_id
    ),
    sold_value = (
      SELECT COALESCE(SUM(quantity_sold * rate), 0)
      FROM consignment_stock_items
      WHERE consignment_id = NEW.consignment_id
    ),
    returned_value = (
      SELECT COALESCE(SUM(quantity_returned * rate), 0)
      FROM consignment_stock_items
      WHERE consignment_id = NEW.consignment_id
    )
  WHERE id = NEW.consignment_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_consignment_totals_trigger
AFTER INSERT OR UPDATE ON consignment_stock_items
FOR EACH ROW EXECUTE FUNCTION update_consignment_totals();

-- =====================================================
-- Sample Data (Optional - for testing)
-- =====================================================
-- Uncomment to insert sample data

-- INSERT INTO sales_routes (route_code, route_name, territory, visit_frequency, company_id)
-- VALUES 
--   ('R001', 'North Zone Route 1', 'North Delhi', 'daily', current_setting('app.current_company_id')::uuid),
--   ('R002', 'South Zone Route 1', 'South Delhi', 'weekly', current_setting('app.current_company_id')::uuid);
