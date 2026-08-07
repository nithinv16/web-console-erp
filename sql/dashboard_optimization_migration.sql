-- Dashboard Optimization Migration
-- This migration creates SQL functions for aggregated statistics queries
-- and adds database indexes for improved dashboard performance

-- ============================================================================
-- SQL FUNCTIONS FOR AGGREGATED STATISTICS
-- ============================================================================

-- Function to get order statistics for a seller
-- Returns aggregated order data including counts, revenue, and customer metrics
CREATE OR REPLACE FUNCTION get_order_stats(seller_id UUID)
RETURNS TABLE (
  total BIGINT,
  pending BIGINT,
  today_revenue NUMERIC,
  month_revenue NUMERIC,
  year_revenue NUMERIC,
  unique_customers BIGINT,
  new_customers BIGINT,
  repeat_customers BIGINT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total,
    COUNT(*) FILTER (WHERE LOWER(o.status) = 'pending')::BIGINT as pending,
    COALESCE(SUM(o.total_amount) FILTER (WHERE DATE(o.created_at) = CURRENT_DATE), 0) as today_revenue,
    COALESCE(SUM(o.total_amount) FILTER (WHERE DATE_TRUNC('month', o.created_at) = DATE_TRUNC('month', CURRENT_DATE)), 0) as month_revenue,
    COALESCE(SUM(o.total_amount) FILTER (WHERE DATE_TRUNC('year', o.created_at) = DATE_TRUNC('year', CURRENT_DATE)), 0) as year_revenue,
    COUNT(DISTINCT o.retailer_id)::BIGINT as unique_customers,
    COUNT(DISTINCT o.retailer_id) FILTER (WHERE DATE_TRUNC('month', o.created_at) = DATE_TRUNC('month', CURRENT_DATE))::BIGINT as new_customers,
    (COUNT(DISTINCT o.retailer_id) - COUNT(DISTINCT o.retailer_id) FILTER (WHERE DATE_TRUNC('month', o.created_at) = DATE_TRUNC('month', CURRENT_DATE)))::BIGINT as repeat_customers
  FROM orders o
  WHERE o.seller_id = get_order_stats.seller_id;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_order_stats(UUID) TO authenticated;

-- Add comment for documentation
COMMENT ON FUNCTION get_order_stats(UUID) IS 
'Aggregates order statistics for a seller including total orders, pending orders (only status = pending), revenue metrics, and customer counts. Used for dashboard performance optimization.';


-- Function to get product statistics for a seller
-- Returns aggregated product data including total count and low stock count
CREATE OR REPLACE FUNCTION get_product_stats(seller_id UUID)
RETURNS TABLE (
  total BIGINT,
  low_stock BIGINT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT as total,
    COUNT(*) FILTER (WHERE stock_available < 10)::BIGINT as low_stock
  FROM products
  WHERE products.seller_id = get_product_stats.seller_id;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION get_product_stats(UUID) TO authenticated;

-- Add comment for documentation
COMMENT ON FUNCTION get_product_stats(UUID) IS 
'Aggregates product statistics for a seller including total products and low stock count. Used for dashboard performance optimization.';


-- ============================================================================
-- DATABASE INDEXES FOR PERFORMANCE
-- ============================================================================

-- Index for master_products full-text search
-- GIN index enables fast text search across name, brand, and category
CREATE INDEX IF NOT EXISTS idx_master_products_search 
ON master_products 
USING gin(to_tsvector('english', COALESCE(name, '') || ' ' || COALESCE(brand, '') || ' ' || COALESCE(category, '')));

COMMENT ON INDEX idx_master_products_search IS 
'Full-text search index for master_products to optimize Quick Add modal search functionality';


-- Index for master_products category filtering
-- B-tree index for fast category-based filtering
CREATE INDEX IF NOT EXISTS idx_master_products_category 
ON master_products(category);

COMMENT ON INDEX idx_master_products_category IS 
'Category filter index for master_products to optimize Quick Add modal category filtering';


-- Index for master_products name ordering
-- Supports alphabetical sorting in Quick Add modal
CREATE INDEX IF NOT EXISTS idx_master_products_name 
ON master_products(name);

COMMENT ON INDEX idx_master_products_name IS 
'Name index for master_products to optimize alphabetical sorting in Quick Add modal';


-- Composite index for orders queries
-- Optimizes dashboard queries that filter by seller and sort by date
CREATE INDEX IF NOT EXISTS idx_orders_seller_created 
ON orders(seller_id, created_at DESC);

COMMENT ON INDEX idx_orders_seller_created IS 
'Composite index for orders to optimize dashboard recent orders query';


-- Index for orders status filtering
-- Speeds up pending orders count
CREATE INDEX IF NOT EXISTS idx_orders_seller_status 
ON orders(seller_id, status);

COMMENT ON INDEX idx_orders_seller_status IS 
'Status index for orders to optimize pending orders count in dashboard stats';


-- Index for products stock queries
-- Optimizes low stock product queries
CREATE INDEX IF NOT EXISTS idx_products_seller_stock 
ON products(seller_id, stock_available);

COMMENT ON INDEX idx_products_seller_stock IS 
'Stock index for products to optimize low stock alerts in dashboard';


-- Composite index for orders revenue calculations
-- Optimizes date-based revenue aggregations
CREATE INDEX IF NOT EXISTS idx_orders_seller_date_amount 
ON orders(seller_id, created_at, total_amount) 
WHERE total_amount IS NOT NULL;

COMMENT ON INDEX idx_orders_seller_date_amount IS 
'Composite index for orders to optimize revenue calculations by date range';


-- Index for orders retailer relationship
-- Speeds up customer-related statistics
CREATE INDEX IF NOT EXISTS idx_orders_seller_retailer 
ON orders(seller_id, retailer_id, created_at);

COMMENT ON INDEX idx_orders_seller_retailer IS 
'Composite index for orders to optimize customer statistics calculations';


-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Verify functions were created successfully
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc 
    WHERE proname = 'get_order_stats' 
    AND pronargs = 1
  ) THEN
    RAISE NOTICE 'Function get_order_stats created successfully';
  ELSE
    RAISE EXCEPTION 'Function get_order_stats was not created';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc 
    WHERE proname = 'get_product_stats' 
    AND pronargs = 1
  ) THEN
    RAISE NOTICE 'Function get_product_stats created successfully';
  ELSE
    RAISE EXCEPTION 'Function get_product_stats was not created';
  END IF;
END $$;

-- Verify indexes were created successfully
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_master_products_search'
  ) THEN
    RAISE NOTICE 'Index idx_master_products_search created successfully';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_master_products_category'
  ) THEN
    RAISE NOTICE 'Index idx_master_products_category created successfully';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_orders_seller_created'
  ) THEN
    RAISE NOTICE 'Index idx_orders_seller_created created successfully';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_products_seller_stock'
  ) THEN
    RAISE NOTICE 'Index idx_products_seller_stock created successfully';
  END IF;
END $$;

-- ============================================================================
-- ROLLBACK SCRIPT (for reference)
-- ============================================================================

-- To rollback this migration, run:
-- DROP FUNCTION IF EXISTS get_order_stats(UUID);
-- DROP FUNCTION IF EXISTS get_product_stats(UUID);
-- DROP INDEX IF EXISTS idx_master_products_search;
-- DROP INDEX IF EXISTS idx_master_products_category;
-- DROP INDEX IF EXISTS idx_master_products_name;
-- DROP INDEX IF EXISTS idx_orders_seller_created;
-- DROP INDEX IF EXISTS idx_orders_seller_status;
-- DROP INDEX IF EXISTS idx_products_seller_stock;
-- DROP INDEX IF EXISTS idx_orders_seller_date_amount;
-- DROP INDEX IF EXISTS idx_orders_seller_retailer;
