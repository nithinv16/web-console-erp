-- ============================================================================
-- Stock Reorder Management Migration
-- ============================================================================
-- Description: Creates tables and functions for stock reorder management,
--              including purchase requisitions and reorder alerts
-- Version: 1.0
-- Date: 2024-01-10
-- ============================================================================

-- ============================================================================
-- 1. Purchase Requisitions Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_requisitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  requisition_number VARCHAR(50) NOT NULL,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE RESTRICT,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  quantity DECIMAL(15, 3) NOT NULL CHECK (quantity > 0),
  estimated_cost DECIMAL(15, 2) NOT NULL DEFAULT 0,
  priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'converted', 'cancelled')),
  notes TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id),
  approved_at TIMESTAMPTZ,
  converted_to_po_id UUID REFERENCES purchase_orders(id),
  converted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT unique_requisition_number UNIQUE (company_id, requisition_number)
);

-- Create indexes for purchase_requisitions
CREATE INDEX IF NOT EXISTS idx_purchase_requisitions_company ON purchase_requisitions(company_id);
CREATE INDEX IF NOT EXISTS idx_purchase_requisitions_product ON purchase_requisitions(product_id);
CREATE INDEX IF NOT EXISTS idx_purchase_requisitions_warehouse ON purchase_requisitions(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_purchase_requisitions_status ON purchase_requisitions(status);
CREATE INDEX IF NOT EXISTS idx_purchase_requisitions_priority ON purchase_requisitions(priority);
CREATE INDEX IF NOT EXISTS idx_purchase_requisitions_created_by ON purchase_requisitions(created_by);
CREATE INDEX IF NOT EXISTS idx_purchase_requisitions_created_at ON purchase_requisitions(created_at DESC);

-- Add RLS policies for purchase_requisitions
ALTER TABLE purchase_requisitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view purchase requisitions in their company"
  ON purchase_requisitions FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can create purchase requisitions in their company"
  ON purchase_requisitions FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update purchase requisitions in their company"
  ON purchase_requisitions FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can delete draft purchase requisitions in their company"
  ON purchase_requisitions FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
    AND status = 'draft'
  );

-- ============================================================================
-- 2. Reorder Alerts Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS reorder_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES erp_products(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  alert_type VARCHAR(30) NOT NULL CHECK (alert_type IN ('below_reorder_point', 'below_min_stock', 'out_of_stock')),
  current_quantity DECIMAL(15, 3) NOT NULL DEFAULT 0,
  threshold_quantity DECIMAL(15, 3) NOT NULL DEFAULT 0,
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  is_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged_by UUID REFERENCES auth.users(id),
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for reorder_alerts
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_company ON reorder_alerts(company_id);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_product ON reorder_alerts(product_id);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_warehouse ON reorder_alerts(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_alert_type ON reorder_alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_severity ON reorder_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_acknowledged ON reorder_alerts(is_acknowledged);
CREATE INDEX IF NOT EXISTS idx_reorder_alerts_created_at ON reorder_alerts(created_at DESC);

-- Add RLS policies for reorder_alerts
ALTER TABLE reorder_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view reorder alerts in their company"
  ON reorder_alerts FOR SELECT
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "System can create reorder alerts"
  ON reorder_alerts FOR INSERT
  WITH CHECK (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can update reorder alerts in their company"
  ON reorder_alerts FOR UPDATE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "Users can delete reorder alerts in their company"
  ON reorder_alerts FOR DELETE
  USING (
    company_id IN (
      SELECT company_id FROM profiles WHERE id = auth.uid()
    )
  );

-- ============================================================================
-- 3. Triggers
-- ============================================================================

-- Trigger to update updated_at timestamp for purchase_requisitions
CREATE OR REPLACE FUNCTION update_purchase_requisitions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_purchase_requisitions_updated_at
  BEFORE UPDATE ON purchase_requisitions
  FOR EACH ROW
  EXECUTE FUNCTION update_purchase_requisitions_updated_at();

-- Trigger to update updated_at timestamp for reorder_alerts
CREATE OR REPLACE FUNCTION update_reorder_alerts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_reorder_alerts_updated_at
  BEFORE UPDATE ON reorder_alerts
  FOR EACH ROW
  EXECUTE FUNCTION update_reorder_alerts_updated_at();

-- ============================================================================
-- 4. Functions for Reorder Management
-- ============================================================================

-- Function to check if product needs reordering
CREATE OR REPLACE FUNCTION check_reorder_needed(
  p_product_id UUID,
  p_warehouse_id UUID
)
RETURNS TABLE (
  needs_reorder BOOLEAN,
  current_qty DECIMAL,
  reorder_point DECIMAL,
  min_stock DECIMAL,
  suggested_qty DECIMAL
) AS $$
DECLARE
  v_current_qty DECIMAL;
  v_reorder_point DECIMAL;
  v_min_stock DECIMAL;
  v_max_stock DECIMAL;
  v_suggested_qty DECIMAL;
BEGIN
  -- Get current inventory
  SELECT quantity INTO v_current_qty
  FROM current_inventory
  WHERE product_id = p_product_id AND warehouse_id = p_warehouse_id;
  
  -- Get product reorder settings
  SELECT 
    COALESCE(reorder_point, 0),
    COALESCE(min_stock_level, 0),
    max_stock_level
  INTO v_reorder_point, v_min_stock, v_max_stock
  FROM erp_products
  WHERE id = p_product_id;
  
  -- Calculate suggested order quantity
  IF v_max_stock IS NOT NULL THEN
    v_suggested_qty := GREATEST(0, v_max_stock - COALESCE(v_current_qty, 0));
  ELSE
    v_suggested_qty := GREATEST(0, GREATEST(v_reorder_point * 2, v_min_stock * 3) - COALESCE(v_current_qty, 0));
  END IF;
  
  -- Return results
  RETURN QUERY SELECT
    COALESCE(v_current_qty, 0) <= v_reorder_point,
    COALESCE(v_current_qty, 0),
    v_reorder_point,
    v_min_stock,
    v_suggested_qty;
END;
$$ LANGUAGE plpgsql;

-- Function to auto-generate purchase requisitions for low stock items
CREATE OR REPLACE FUNCTION auto_generate_purchase_requisitions(
  p_company_id UUID,
  p_created_by UUID
)
RETURNS TABLE (
  requisition_id UUID,
  product_id UUID,
  warehouse_id UUID,
  quantity DECIMAL
) AS $$
DECLARE
  v_record RECORD;
  v_requisition_id UUID;
  v_requisition_number VARCHAR(50);
  v_counter INTEGER := 0;
BEGIN
  -- Get all products that need reordering
  FOR v_record IN
    SELECT 
      ci.product_id,
      ci.warehouse_id,
      ci.quantity as current_qty,
      p.reorder_point,
      p.min_stock_level,
      p.max_stock_level,
      p.cost_price,
      CASE 
        WHEN p.max_stock_level IS NOT NULL THEN GREATEST(0, p.max_stock_level - ci.quantity)
        ELSE GREATEST(0, GREATEST(COALESCE(p.reorder_point, 0) * 2, COALESCE(p.min_stock_level, 0) * 3) - ci.quantity)
      END as suggested_qty
    FROM current_inventory ci
    INNER JOIN erp_products p ON ci.product_id = p.id
    WHERE ci.company_id = p_company_id
      AND ci.quantity <= COALESCE(p.reorder_point, 0)
      AND p.status = 'active'
      -- Don't create if there's already a pending requisition
      AND NOT EXISTS (
        SELECT 1 FROM purchase_requisitions pr
        WHERE pr.product_id = ci.product_id
          AND pr.warehouse_id = ci.warehouse_id
          AND pr.status IN ('draft', 'pending_approval', 'approved')
      )
  LOOP
    -- Generate requisition number
    v_counter := v_counter + 1;
    v_requisition_number := 'PR-AUTO-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(v_counter::TEXT, 4, '0');
    
    -- Create purchase requisition
    INSERT INTO purchase_requisitions (
      company_id,
      requisition_number,
      product_id,
      warehouse_id,
      quantity,
      estimated_cost,
      priority,
      status,
      notes,
      created_by
    ) VALUES (
      p_company_id,
      v_requisition_number,
      v_record.product_id,
      v_record.warehouse_id,
      v_record.suggested_qty,
      v_record.suggested_qty * COALESCE(v_record.cost_price, 0),
      CASE 
        WHEN v_record.current_qty = 0 THEN 'urgent'
        WHEN v_record.current_qty < COALESCE(v_record.min_stock_level, 0) THEN 'high'
        ELSE 'medium'
      END,
      'draft',
      'Auto-generated purchase requisition',
      p_created_by
    )
    RETURNING id INTO v_requisition_id;
    
    -- Return the created requisition
    RETURN QUERY SELECT 
      v_requisition_id,
      v_record.product_id,
      v_record.warehouse_id,
      v_record.suggested_qty;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. Comments
-- ============================================================================

COMMENT ON TABLE purchase_requisitions IS 'Stores purchase requisitions for products that need reordering';
COMMENT ON TABLE reorder_alerts IS 'Stores alerts for products that have fallen below reorder points';
COMMENT ON FUNCTION check_reorder_needed IS 'Checks if a product needs reordering and calculates suggested quantity';
COMMENT ON FUNCTION auto_generate_purchase_requisitions IS 'Automatically generates purchase requisitions for all low stock items';

-- ============================================================================
-- Migration Complete
-- ============================================================================