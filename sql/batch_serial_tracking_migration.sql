-- Migration: Batch and Serial Number Tracking
-- Description: Add tables and functions for batch and serial number tracking
-- Requirements: 3.2, 18.6

-- ============================================================================
-- Batch Tracking Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS batch_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  batch_number VARCHAR(100) NOT NULL,
  quantity DECIMAL(15, 4) NOT NULL DEFAULT 0,
  manufacturing_date DATE,
  expiry_date DATE,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
  notes TEXT,
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'expired', 'recalled', 'depleted')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure unique batch numbers per product per warehouse per company
  CONSTRAINT unique_batch_per_product_warehouse UNIQUE (company_id, product_id, warehouse_id, batch_number)
);

-- Indexes for batch_tracking
CREATE INDEX idx_batch_tracking_company ON batch_tracking(company_id);
CREATE INDEX idx_batch_tracking_product ON batch_tracking(product_id);
CREATE INDEX idx_batch_tracking_warehouse ON batch_tracking(warehouse_id);
CREATE INDEX idx_batch_tracking_batch_number ON batch_tracking(batch_number);
CREATE INDEX idx_batch_tracking_expiry_date ON batch_tracking(expiry_date);
CREATE INDEX idx_batch_tracking_status ON batch_tracking(status);

-- ============================================================================
-- Serial Number Tracking Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS serial_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  serial_number VARCHAR(100) NOT NULL,
  batch_number VARCHAR(100),
  status VARCHAR(20) DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold', 'defective', 'returned', 'scrapped')),
  purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
  sales_order_id UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  warranty_expiry_date DATE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure unique serial numbers per company
  CONSTRAINT unique_serial_number UNIQUE (company_id, serial_number)
);

-- Indexes for serial_tracking
CREATE INDEX idx_serial_tracking_company ON serial_tracking(company_id);
CREATE INDEX idx_serial_tracking_product ON serial_tracking(product_id);
CREATE INDEX idx_serial_tracking_warehouse ON serial_tracking(warehouse_id);
CREATE INDEX idx_serial_tracking_serial_number ON serial_tracking(serial_number);
CREATE INDEX idx_serial_tracking_status ON serial_tracking(status);
CREATE INDEX idx_serial_tracking_batch_number ON serial_tracking(batch_number);

-- ============================================================================
-- Batch/Serial Transaction History Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS batch_serial_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tracking_type VARCHAR(10) NOT NULL CHECK (tracking_type IN ('batch', 'serial')),
  tracking_id UUID NOT NULL, -- References either batch_tracking.id or serial_tracking.id
  transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('received', 'issued', 'transferred', 'adjusted', 'returned', 'scrapped')),
  quantity DECIMAL(15, 4), -- For batch tracking
  from_warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  to_warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
  reference_type VARCHAR(50), -- e.g., 'purchase_order', 'sales_order', 'stock_transfer'
  reference_id UUID,
  notes TEXT,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for batch_serial_history
CREATE INDEX idx_batch_serial_history_company ON batch_serial_history(company_id);
CREATE INDEX idx_batch_serial_history_tracking ON batch_serial_history(tracking_type, tracking_id);
CREATE INDEX idx_batch_serial_history_reference ON batch_serial_history(reference_type, reference_id);
CREATE INDEX idx_batch_serial_history_created_at ON batch_serial_history(created_at DESC);

-- ============================================================================
-- Functions
-- ============================================================================

-- Function to update batch quantity
CREATE OR REPLACE FUNCTION update_batch_quantity()
RETURNS TRIGGER AS $$
BEGIN
  -- Update batch status based on quantity
  IF NEW.quantity <= 0 THEN
    NEW.status := 'depleted';
  ELSIF NEW.expiry_date IS NOT NULL AND NEW.expiry_date < CURRENT_DATE THEN
    NEW.status := 'expired';
  ELSE
    NEW.status := 'active';
  END IF;
  
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for batch quantity updates
DROP TRIGGER IF EXISTS trigger_update_batch_quantity ON batch_tracking;
CREATE TRIGGER trigger_update_batch_quantity
  BEFORE UPDATE OF quantity ON batch_tracking
  FOR EACH ROW
  EXECUTE FUNCTION update_batch_quantity();

-- Function to validate serial number uniqueness
CREATE OR REPLACE FUNCTION validate_serial_number()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if serial number already exists for this company
  IF EXISTS (
    SELECT 1 FROM serial_tracking 
    WHERE company_id = NEW.company_id 
    AND serial_number = NEW.serial_number 
    AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
  ) THEN
    RAISE EXCEPTION 'Serial number % already exists for this company', NEW.serial_number;
  END IF;
  
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for serial number validation
DROP TRIGGER IF EXISTS trigger_validate_serial_number ON serial_tracking;
CREATE TRIGGER trigger_validate_serial_number
  BEFORE INSERT OR UPDATE ON serial_tracking
  FOR EACH ROW
  EXECUTE FUNCTION validate_serial_number();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

-- Enable RLS
ALTER TABLE batch_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE serial_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch_serial_history ENABLE ROW LEVEL SECURITY;

-- Batch Tracking Policies
CREATE POLICY "Users can view batch tracking for their company"
  ON batch_tracking FOR SELECT
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

CREATE POLICY "Users can insert batch tracking for their company"
  ON batch_tracking FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

CREATE POLICY "Users can update batch tracking for their company"
  ON batch_tracking FOR UPDATE
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

-- Serial Tracking Policies
CREATE POLICY "Users can view serial tracking for their company"
  ON serial_tracking FOR SELECT
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

CREATE POLICY "Users can insert serial tracking for their company"
  ON serial_tracking FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

CREATE POLICY "Users can update serial tracking for their company"
  ON serial_tracking FOR UPDATE
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

-- Batch/Serial History Policies
CREATE POLICY "Users can view batch/serial history for their company"
  ON batch_serial_history FOR SELECT
  USING (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

CREATE POLICY "Users can insert batch/serial history for their company"
  ON batch_serial_history FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT business_details->>'company_id'
      FROM profiles
      WHERE id = auth.uid()
    )::UUID
  );

-- ============================================================================
-- Helper Functions
-- ============================================================================

-- Function to get available batches for a product (FEFO - First Expiry First Out)
CREATE OR REPLACE FUNCTION get_available_batches(
  p_company_id UUID,
  p_product_id UUID,
  p_warehouse_id UUID
)
RETURNS TABLE (
  batch_id UUID,
  batch_number VARCHAR,
  quantity DECIMAL,
  expiry_date DATE,
  manufacturing_date DATE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    bt.id,
    bt.batch_number,
    bt.quantity,
    bt.expiry_date,
    bt.manufacturing_date
  FROM batch_tracking bt
  WHERE bt.company_id = p_company_id
    AND bt.product_id = p_product_id
    AND bt.warehouse_id = p_warehouse_id
    AND bt.status = 'active'
    AND bt.quantity > 0
  ORDER BY 
    CASE WHEN bt.expiry_date IS NULL THEN 1 ELSE 0 END, -- Non-expiring items last
    bt.expiry_date ASC, -- Earliest expiry first
    bt.manufacturing_date ASC; -- Oldest manufacturing first
END;
$$ LANGUAGE plpgsql;

-- Function to get available serial numbers for a product
CREATE OR REPLACE FUNCTION get_available_serial_numbers(
  p_company_id UUID,
  p_product_id UUID,
  p_warehouse_id UUID
)
RETURNS TABLE (
  serial_id UUID,
  serial_number VARCHAR,
  batch_number VARCHAR,
  warranty_expiry_date DATE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    st.id,
    st.serial_number,
    st.batch_number,
    st.warranty_expiry_date
  FROM serial_tracking st
  WHERE st.company_id = p_company_id
    AND st.product_id = p_product_id
    AND st.warehouse_id = p_warehouse_id
    AND st.status = 'available'
  ORDER BY st.created_at ASC; -- FIFO
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE batch_tracking IS 'Tracks batch/lot numbers for products with batch tracking enabled';
COMMENT ON TABLE serial_tracking IS 'Tracks individual serial numbers for products with serial tracking enabled';
COMMENT ON TABLE batch_serial_history IS 'Audit trail for all batch and serial number movements';
COMMENT ON FUNCTION get_available_batches IS 'Returns available batches for a product using FEFO (First Expiry First Out) logic';
COMMENT ON FUNCTION get_available_serial_numbers IS 'Returns available serial numbers for a product using FIFO logic';
