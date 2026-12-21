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

-- Quick Check and Fix for get_order_stats Function
-- Run this to verify the function exists and recreate it if needed

-- Check if function exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc 
    WHERE proname = 'get_order_stats' 
    AND pronargs = 1
  ) THEN
    RAISE NOTICE 'Function get_order_stats does not exist. Creating it now...';
    
    -- Create the function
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
    
    -- Grant permissions
    GRANT EXECUTE ON FUNCTION get_order_stats(uuid) TO authenticated;
    
    RAISE NOTICE 'Function get_order_stats created successfully!';
  ELSE
    RAISE NOTICE 'Function get_order_stats already exists.';
  END IF;
END $$;

-- Also check and create get_product_stats if needed
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc 
    WHERE proname = 'get_product_stats' 
    AND pronargs = 1
  ) THEN
    RAISE NOTICE 'Function get_product_stats does not exist. Creating it now...';
    
    CREATE OR REPLACE FUNCTION get_product_stats(seller_id uuid)
    RETURNS TABLE (
      total bigint,
      low_stock bigint
    )
    LANGUAGE plpgsql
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
    
    GRANT EXECUTE ON FUNCTION get_product_stats(uuid) TO authenticated;
    
    RAISE NOTICE 'Function get_product_stats created successfully!';
  ELSE
    RAISE NOTICE 'Function get_product_stats already exists.';
  END IF;
END $$;

-- Test the functions (optional - uncomment to test)
-- SELECT * FROM get_order_stats('YOUR_USER_ID_HERE');
-- SELECT * FROM get_product_stats('YOUR_USER_ID_HERE');

