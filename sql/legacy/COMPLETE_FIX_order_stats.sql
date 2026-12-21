-- =============================================================================
-- SUPERSEDED - DO NOT RUN.
-- Moved out of supabase/migrations on 2026-10-31. Its effects are now owned by
-- supabase/migrations/20261031000000_security_hardening.sql, which this script would
-- partially undo (e.g. re-create SECURITY DEFINER stats functions with no ownership
-- check, or a WITH CHECK (true) audit-log policy). Kept for history only.
-- =============================================================================
DO $guard$ BEGIN
    RAISE EXCEPTION 'Superseded by 20261031000000_security_hardening.sql; do not run %', 'this script';
END $guard$;

-- COMPLETE FIX for get_order_stats function
-- Run this entire script in Supabase SQL Editor to fix all issues

-- Step 1: Drop existing functions
DROP FUNCTION IF EXISTS get_order_stats(uuid);
DROP FUNCTION IF EXISTS get_product_stats(uuid);

-- Step 2: Create get_order_stats function with proper table aliases
CREATE OR REPLACE FUNCTION get_order_stats(seller_id uuid)
RETURNS TABLE (
  total bigint,
  pending bigint,
  today_revenue numeric,
  month_revenue numeric,
  year_revenue numeric,
  unique_customers bigint,
  new_customers bigint,
  repeat_customers bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  WITH order_stats AS (
    SELECT
      COUNT(*) as total_orders,
      COUNT(*) FILTER (WHERE LOWER(o.status) = 'pending') as pending_orders,
      COALESCE(SUM(o.total_amount) FILTER (WHERE DATE(o.created_at) = CURRENT_DATE), 0) as revenue_today,
      COALESCE(SUM(o.total_amount) FILTER (WHERE DATE_TRUNC('month', o.created_at) = DATE_TRUNC('month', CURRENT_DATE)), 0) as revenue_month,
      COALESCE(SUM(o.total_amount) FILTER (WHERE DATE_TRUNC('year', o.created_at) = DATE_TRUNC('year', CURRENT_DATE)), 0) as revenue_year,
      COUNT(DISTINCT o.retailer_id) as customers_unique,
      COUNT(DISTINCT o.retailer_id) FILTER (WHERE DATE_TRUNC('month', o.created_at) = DATE_TRUNC('month', CURRENT_DATE)) as customers_new,
      COUNT(DISTINCT o.retailer_id) FILTER (WHERE o.retailer_id IN (
        SELECT o2.retailer_id 
        FROM orders o2
        WHERE o2.seller_id = $1 
        GROUP BY o2.retailer_id 
        HAVING COUNT(*) > 1
      )) as customers_repeat
    FROM orders o
    WHERE o.seller_id = $1
  )
  SELECT
    total_orders::bigint,
    pending_orders::bigint,
    revenue_today::numeric,
    revenue_month::numeric,
    revenue_year::numeric,
    customers_unique::bigint,
    customers_new::bigint,
    customers_repeat::bigint
  FROM order_stats;
END;
$$;

-- Step 3: Create get_product_stats function
CREATE OR REPLACE FUNCTION get_product_stats(seller_id uuid)
RETURNS TABLE (
  total bigint,
  low_stock bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::bigint as total_products,
    COUNT(*) FILTER (WHERE stock_available <= min_quantity)::bigint as low_stock_products
  FROM products
  WHERE products.seller_id = $1;
END;
$$;

-- Step 4: Grant execute permissions
GRANT EXECUTE ON FUNCTION get_order_stats(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_product_stats(uuid) TO authenticated;

-- Step 5: Add comments
COMMENT ON FUNCTION get_order_stats(uuid) IS 
'Get order statistics for a seller. Pending orders only include orders with status: pending.';

COMMENT ON FUNCTION get_product_stats(uuid) IS 
'Get product statistics for a seller including total and low stock counts.';

-- Step 6: Verify functions were created
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc 
    WHERE proname = 'get_order_stats' 
    AND pronargs = 1
  ) THEN
    RAISE NOTICE '✅ Function get_order_stats created successfully!';
  ELSE
    RAISE EXCEPTION '❌ Function get_order_stats was NOT created!';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc 
    WHERE proname = 'get_product_stats' 
    AND pronargs = 1
  ) THEN
    RAISE NOTICE '✅ Function get_product_stats created successfully!';
  ELSE
    RAISE EXCEPTION '❌ Function get_product_stats was NOT created!';
  END IF;
END $$;

-- Step 7: Test the function (optional - replace YOUR_USER_ID with actual user ID)
-- SELECT * FROM get_order_stats('YOUR_USER_ID_HERE');
-- SELECT * FROM get_product_stats('YOUR_USER_ID_HERE');

