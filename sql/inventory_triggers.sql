-- ============================================================================
-- Inventory Transaction Triggers
-- Automatic inventory balance updates when transactions are recorded
-- ============================================================================

-- Function to calculate available quantity
CREATE OR REPLACE FUNCTION calculate_available_quantity()
RETURNS TRIGGER AS $$
BEGIN
  NEW.available_quantity := NEW.quantity - NEW.reserved_quantity;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically calculate available quantity on insert/update
DROP TRIGGER IF EXISTS trigger_calculate_available_quantity ON current_inventory;
CREATE TRIGGER trigger_calculate_available_quantity
  BEFORE INSERT OR UPDATE ON current_inventory
  FOR EACH ROW
  EXECUTE FUNCTION calculate_available_quantity();

-- ============================================================================
-- Function to update inventory balance after transaction
-- ============================================================================

CREATE OR REPLACE FUNCTION update_inventory_after_transaction()
RETURNS TRIGGER AS $$
DECLARE
  v_current_inventory RECORD;
  v_new_quantity NUMERIC;
  v_new_average_cost NUMERIC;
BEGIN
  -- Get current inventory record
  SELECT * INTO v_current_inventory
  FROM current_inventory
  WHERE company_id = NEW.company_id
    AND product_id = NEW.product_id
    AND warehouse_id = NEW.warehouse_id;

  -- Calculate new quantity based on transaction type
  IF NEW.transaction_type = 'in' THEN
    IF v_current_inventory IS NULL THEN
      -- Create new inventory record
      INSERT INTO current_inventory (
        company_id,
        product_id,
        warehouse_id,
        quantity,
        reserved_quantity,
        average_cost,
        last_updated
      ) VALUES (
        NEW.company_id,
        NEW.product_id,
        NEW.warehouse_id,
        NEW.quantity,
        0,
        COALESCE(NEW.unit_cost, 0),
        NOW()
      );
    ELSE
      -- Update existing inventory
      v_new_quantity := v_current_inventory.quantity + NEW.quantity;
      
      -- Calculate weighted average cost if unit cost is provided
      IF NEW.unit_cost IS NOT NULL THEN
        v_new_average_cost := (
          (v_current_inventory.quantity * COALESCE(v_current_inventory.average_cost, 0)) +
          (NEW.quantity * NEW.unit_cost)
        ) / v_new_quantity;
      ELSE
        v_new_average_cost := v_current_inventory.average_cost;
      END IF;

      UPDATE current_inventory
      SET quantity = v_new_quantity,
          average_cost = v_new_average_cost,
          last_updated = NOW()
      WHERE id = v_current_inventory.id;
    END IF;

  ELSIF NEW.transaction_type IN ('out', 'transfer', 'adjustment') THEN
    IF v_current_inventory IS NULL THEN
      RAISE EXCEPTION 'Cannot perform outbound transaction on non-existent inventory';
    END IF;

    v_new_quantity := v_current_inventory.quantity - NEW.quantity;

    IF v_new_quantity < 0 THEN
      RAISE EXCEPTION 'Insufficient inventory. Available: %, Requested: %',
        v_current_inventory.quantity, NEW.quantity;
    END IF;

    UPDATE current_inventory
    SET quantity = v_new_quantity,
        last_updated = NOW()
    WHERE id = v_current_inventory.id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update inventory after transaction is recorded
DROP TRIGGER IF EXISTS trigger_update_inventory_after_transaction ON inventory_transactions;
CREATE TRIGGER trigger_update_inventory_after_transaction
  AFTER INSERT ON inventory_transactions
  FOR EACH ROW
  EXECUTE FUNCTION update_inventory_after_transaction();

-- ============================================================================
-- Function to check low stock and create alerts
-- ============================================================================

CREATE OR REPLACE FUNCTION check_low_stock_alert()
RETURNS TRIGGER AS $$
DECLARE
  v_product RECORD;
  v_total_quantity NUMERIC;
BEGIN
  -- Get product details
  SELECT * INTO v_product
  FROM erp_products
  WHERE id = NEW.product_id;

  -- Calculate total quantity across all warehouses
  SELECT COALESCE(SUM(quantity), 0) INTO v_total_quantity
  FROM current_inventory
  WHERE company_id = NEW.company_id
    AND product_id = NEW.product_id;

  -- Check if below reorder point
  IF v_total_quantity <= COALESCE(v_product.reorder_point, 0) THEN
    -- Insert notification (you can customize this based on your notification system)
    -- For now, we'll just log it
    RAISE NOTICE 'Low stock alert: Product % (%) is at % units, below reorder point of %',
      v_product.name, v_product.sku, v_total_quantity, v_product.reorder_point;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to check for low stock after inventory update
DROP TRIGGER IF EXISTS trigger_check_low_stock_alert ON current_inventory;
CREATE TRIGGER trigger_check_low_stock_alert
  AFTER INSERT OR UPDATE ON current_inventory
  FOR EACH ROW
  EXECUTE FUNCTION check_low_stock_alert();

-- ============================================================================
-- Function to validate inventory transaction
-- ============================================================================

CREATE OR REPLACE FUNCTION validate_inventory_transaction()
RETURNS TRIGGER AS $$
DECLARE
  v_available_quantity NUMERIC;
BEGIN
  -- Validate quantity is positive
  IF NEW.quantity <= 0 THEN
    RAISE EXCEPTION 'Transaction quantity must be greater than 0';
  END IF;

  -- For outbound transactions, check if sufficient inventory exists
  IF NEW.transaction_type IN ('out', 'transfer') THEN
    SELECT COALESCE(available_quantity, 0) INTO v_available_quantity
    FROM current_inventory
    WHERE company_id = NEW.company_id
      AND product_id = NEW.product_id
      AND warehouse_id = NEW.warehouse_id;

    IF v_available_quantity < NEW.quantity THEN
      RAISE EXCEPTION 'Insufficient available inventory. Available: %, Requested: %',
        v_available_quantity, NEW.quantity;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to validate transaction before insert
DROP TRIGGER IF EXISTS trigger_validate_inventory_transaction ON inventory_transactions;
CREATE TRIGGER trigger_validate_inventory_transaction
  BEFORE INSERT ON inventory_transactions
  FOR EACH ROW
  EXECUTE FUNCTION validate_inventory_transaction();

-- ============================================================================
-- Function to update warehouse utilization
-- ============================================================================

CREATE OR REPLACE FUNCTION update_warehouse_utilization()
RETURNS TRIGGER AS $$
DECLARE
  v_total_quantity NUMERIC;
BEGIN
  -- Calculate total quantity in warehouse
  SELECT COALESCE(SUM(quantity), 0) INTO v_total_quantity
  FROM current_inventory
  WHERE warehouse_id = NEW.warehouse_id;

  -- Update warehouse utilization
  UPDATE warehouses
  SET current_utilization = v_total_quantity,
      updated_at = NOW()
  WHERE id = NEW.warehouse_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update warehouse utilization after inventory change
DROP TRIGGER IF EXISTS trigger_update_warehouse_utilization ON current_inventory;
CREATE TRIGGER trigger_update_warehouse_utilization
  AFTER INSERT OR UPDATE OR DELETE ON current_inventory
  FOR EACH ROW
  EXECUTE FUNCTION update_warehouse_utilization();

-- ============================================================================
-- Function to track batch inventory
-- ============================================================================

CREATE OR REPLACE FUNCTION track_batch_inventory()
RETURNS TRIGGER AS $$
BEGIN
  -- If batch number is provided and transaction is inbound
  IF NEW.batch_number IS NOT NULL AND NEW.transaction_type = 'in' THEN
    -- Insert or update batch tracking
    INSERT INTO batch_tracking (
      company_id,
      product_id,
      warehouse_id,
      batch_number,
      quantity,
      expiry_date,
      created_at,
      updated_at
    ) VALUES (
      NEW.company_id,
      NEW.product_id,
      NEW.warehouse_id,
      NEW.batch_number,
      NEW.quantity,
      NEW.expiry_date,
      NOW(),
      NOW()
    )
    ON CONFLICT (company_id, product_id, warehouse_id, batch_number)
    DO UPDATE SET
      quantity = batch_tracking.quantity + NEW.quantity,
      updated_at = NOW();

  ELSIF NEW.batch_number IS NOT NULL AND NEW.transaction_type IN ('out', 'transfer') THEN
    -- Decrease batch quantity
    UPDATE batch_tracking
    SET quantity = quantity - NEW.quantity,
        updated_at = NOW()
    WHERE company_id = NEW.company_id
      AND product_id = NEW.product_id
      AND warehouse_id = NEW.warehouse_id
      AND batch_number = NEW.batch_number;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to track batch inventory
DROP TRIGGER IF EXISTS trigger_track_batch_inventory ON inventory_transactions;
CREATE TRIGGER trigger_track_batch_inventory
  AFTER INSERT ON inventory_transactions
  FOR EACH ROW
  EXECUTE FUNCTION track_batch_inventory();

-- ============================================================================
-- Indexes for performance optimization
-- ============================================================================

-- Indexes on inventory_transactions
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_company_product 
  ON inventory_transactions(company_id, product_id);

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_warehouse 
  ON inventory_transactions(warehouse_id);

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_type 
  ON inventory_transactions(transaction_type);

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_created_at 
  ON inventory_transactions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_reference 
  ON inventory_transactions(reference_type, reference_id);

-- Indexes on current_inventory
CREATE INDEX IF NOT EXISTS idx_current_inventory_company_product_warehouse 
  ON current_inventory(company_id, product_id, warehouse_id);

CREATE INDEX IF NOT EXISTS idx_current_inventory_available_quantity 
  ON current_inventory(available_quantity);

-- Indexes on batch_tracking
CREATE INDEX IF NOT EXISTS idx_batch_tracking_company_product 
  ON batch_tracking(company_id, product_id);

CREATE INDEX IF NOT EXISTS idx_batch_tracking_expiry_date 
  ON batch_tracking(expiry_date) WHERE expiry_date IS NOT NULL;

-- ============================================================================
-- Views for common queries
-- ============================================================================

-- View for inventory summary by product
CREATE OR REPLACE VIEW v_inventory_summary AS
SELECT 
  ci.company_id,
  ci.product_id,
  p.sku,
  p.name AS product_name,
  p.reorder_point,
  SUM(ci.quantity) AS total_quantity,
  SUM(ci.reserved_quantity) AS total_reserved,
  SUM(ci.available_quantity) AS total_available,
  AVG(ci.average_cost) AS weighted_average_cost,
  COUNT(DISTINCT ci.warehouse_id) AS warehouse_count,
  CASE 
    WHEN SUM(ci.quantity) <= COALESCE(p.reorder_point, 0) THEN true
    ELSE false
  END AS is_low_stock
FROM current_inventory ci
JOIN erp_products p ON ci.product_id = p.id
GROUP BY ci.company_id, ci.product_id, p.sku, p.name, p.reorder_point;

-- View for inventory by warehouse
CREATE OR REPLACE VIEW v_inventory_by_warehouse AS
SELECT 
  ci.company_id,
  ci.warehouse_id,
  w.name AS warehouse_name,
  ci.product_id,
  p.sku,
  p.name AS product_name,
  ci.quantity,
  ci.reserved_quantity,
  ci.available_quantity,
  ci.average_cost,
  ci.quantity * ci.average_cost AS total_value,
  ci.last_updated
FROM current_inventory ci
JOIN warehouses w ON ci.warehouse_id = w.id
JOIN erp_products p ON ci.product_id = p.id;

-- View for expiring batches
CREATE OR REPLACE VIEW v_expiring_batches AS
SELECT 
  bt.company_id,
  bt.product_id,
  p.sku,
  p.name AS product_name,
  bt.warehouse_id,
  w.name AS warehouse_name,
  bt.batch_number,
  bt.quantity,
  bt.expiry_date,
  CASE 
    WHEN bt.expiry_date <= CURRENT_DATE THEN 'expired'
    WHEN bt.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'critical'
    WHEN bt.expiry_date <= CURRENT_DATE + INTERVAL '15 days' THEN 'warning'
    WHEN bt.expiry_date <= CURRENT_DATE + INTERVAL '30 days' THEN 'attention'
    ELSE 'ok'
  END AS alert_level,
  bt.expiry_date - CURRENT_DATE AS days_until_expiry
FROM batch_tracking bt
JOIN erp_products p ON bt.product_id = p.id
JOIN warehouses w ON bt.warehouse_id = w.id
WHERE bt.expiry_date IS NOT NULL
  AND bt.quantity > 0
ORDER BY bt.expiry_date;

-- ============================================================================
-- Grant permissions
-- ============================================================================

-- Grant access to views
GRANT SELECT ON v_inventory_summary TO authenticated;
GRANT SELECT ON v_inventory_by_warehouse TO authenticated;
GRANT SELECT ON v_expiring_batches TO authenticated;

-- ============================================================================
-- Comments for documentation
-- ============================================================================

COMMENT ON FUNCTION calculate_available_quantity() IS 
  'Automatically calculates available quantity as quantity minus reserved quantity';

COMMENT ON FUNCTION update_inventory_after_transaction() IS 
  'Updates current_inventory table after an inventory transaction is recorded';

COMMENT ON FUNCTION check_low_stock_alert() IS 
  'Checks if product stock is below reorder point and creates alerts';

COMMENT ON FUNCTION validate_inventory_transaction() IS 
  'Validates inventory transactions before they are recorded';

COMMENT ON FUNCTION update_warehouse_utilization() IS 
  'Updates warehouse utilization based on total inventory quantity';

COMMENT ON FUNCTION track_batch_inventory() IS 
  'Tracks batch quantities when batch numbers are provided in transactions';

COMMENT ON VIEW v_inventory_summary IS 
  'Summary of inventory quantities across all warehouses by product';

COMMENT ON VIEW v_inventory_by_warehouse IS 
  'Detailed inventory view by warehouse with product information';

COMMENT ON VIEW v_expiring_batches IS 
  'View of batches approaching expiry with alert levels';
