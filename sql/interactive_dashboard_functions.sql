-- Interactive Dashboard Database Functions
-- These functions support drill-down capabilities for interactive dashboards

-- Function: Get Dashboard Metrics
CREATE OR REPLACE FUNCTION get_dashboard_metrics(
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS JSON AS $$
DECLARE
  result JSON;
  prev_start_date DATE;
  prev_end_date DATE;
BEGIN
  -- Calculate previous period dates
  IF start_date IS NOT NULL AND end_date IS NOT NULL THEN
    prev_end_date := start_date - INTERVAL '1 day';
    prev_start_date := prev_end_date - (end_date - start_date);
  END IF;

  WITH current_period AS (
    SELECT
      COALESCE(SUM(total_amount), 0) AS total_sales,
      COUNT(DISTINCT id) AS total_orders,
      COALESCE(AVG(total_amount), 0) AS avg_order_value,
      COUNT(DISTINCT customer_id) AS unique_customers
    FROM invoices
    WHERE status != 'cancelled'
      AND (start_date IS NULL OR invoice_date >= start_date)
      AND (end_date IS NULL OR invoice_date <= end_date)
  ),
  previous_period AS (
    SELECT
      COALESCE(SUM(total_amount), 0) AS total_sales,
      COUNT(DISTINCT id) AS total_orders,
      COALESCE(AVG(total_amount), 0) AS avg_order_value
    FROM invoices
    WHERE status != 'cancelled'
      AND (prev_start_date IS NULL OR invoice_date >= prev_start_date)
      AND (prev_end_date IS NULL OR invoice_date <= prev_end_date)
  )
  SELECT json_build_object(
    'totalSales', cp.total_sales,
    'totalOrders', cp.total_orders,
    'avgOrderValue', ROUND(cp.avg_order_value, 2),
    'topCustomers', cp.unique_customers,
    'growth', json_build_object(
      'sales', CASE 
        WHEN pp.total_sales > 0 THEN ROUND(((cp.total_sales - pp.total_sales) / pp.total_sales * 100), 2)
        ELSE 0
      END,
      'orders', CASE 
        WHEN pp.total_orders > 0 THEN ROUND(((cp.total_orders - pp.total_orders)::NUMERIC / pp.total_orders * 100), 2)
        ELSE 0
      END,
      'avgOrderValue', CASE 
        WHEN pp.avg_order_value > 0 THEN ROUND(((cp.avg_order_value - pp.avg_order_value) / pp.avg_order_value * 100), 2)
        ELSE 0
      END
    )
  ) INTO result
  FROM current_period cp, previous_period pp;

  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Function: Get Sales by Category
CREATE OR REPLACE FUNCTION get_sales_by_category(
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  value NUMERIC,
  orders BIGINT,
  margin NUMERIC,
  growth NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  WITH category_sales AS (
    SELECT
      c.id,
      c.name,
      COALESCE(SUM(ili.amount), 0) AS total_sales,
      COUNT(DISTINCT i.id) AS order_count,
      COALESCE(AVG(ili.margin_percentage), 0) AS avg_margin
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    LEFT JOIN invoice_line_items ili ON ili.product_id = p.id
    LEFT JOIN invoices i ON i.id = ili.invoice_id
    WHERE i.status != 'cancelled'
      AND (start_date IS NULL OR i.invoice_date >= start_date)
      AND (end_date IS NULL OR i.invoice_date <= end_date)
    GROUP BY c.id, c.name
  )
  SELECT
    cs.id,
    cs.name,
    cs.total_sales,
    cs.order_count,
    ROUND(cs.avg_margin, 2),
    0::NUMERIC AS growth -- TODO: Calculate growth vs previous period
  FROM category_sales cs
  WHERE cs.total_sales > 0
  ORDER BY cs.total_sales DESC;
END;
$$ LANGUAGE plpgsql;

-- Function: Get Monthly Sales Trend
CREATE OR REPLACE FUNCTION get_monthly_sales_trend(
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  month TEXT,
  sales NUMERIC,
  orders BIGINT,
  customers BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    TO_CHAR(i.invoice_date, 'Mon YYYY') AS month,
    COALESCE(SUM(i.total_amount), 0) AS sales,
    COUNT(DISTINCT i.id) AS orders,
    COUNT(DISTINCT i.customer_id) AS customers
  FROM invoices i
  WHERE i.status != 'cancelled'
    AND (start_date IS NULL OR i.invoice_date >= start_date)
    AND (end_date IS NULL OR i.invoice_date <= end_date)
  GROUP BY TO_CHAR(i.invoice_date, 'Mon YYYY'), DATE_TRUNC('month', i.invoice_date)
  ORDER BY DATE_TRUNC('month', i.invoice_date);
END;
$$ LANGUAGE plpgsql;

-- Function: Get Top Customers
CREATE OR REPLACE FUNCTION get_top_customers(
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL,
  limit_count INTEGER DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  total_sales NUMERIC,
  total_orders BIGINT,
  avg_order_value NUMERIC,
  last_order_date DATE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.name,
    COALESCE(SUM(i.total_amount), 0) AS total_sales,
    COUNT(i.id) AS total_orders,
    COALESCE(AVG(i.total_amount), 0) AS avg_order_value,
    MAX(i.invoice_date) AS last_order_date
  FROM customers c
  LEFT JOIN invoices i ON i.customer_id = c.id
  WHERE i.status != 'cancelled'
    AND (start_date IS NULL OR i.invoice_date >= start_date)
    AND (end_date IS NULL OR i.invoice_date <= end_date)
  GROUP BY c.id, c.name
  ORDER BY total_sales DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- Function: Get Products by Category
CREATE OR REPLACE FUNCTION get_products_by_category(
  category_id UUID,
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  sales NUMERIC,
  orders BIGINT,
  margin NUMERIC,
  stock NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    p.name,
    COALESCE(SUM(ili.amount), 0) AS sales,
    COUNT(DISTINCT i.id) AS orders,
    COALESCE(AVG(ili.margin_percentage), 0) AS margin,
    COALESCE(SUM(s.quantity), 0) AS stock
  FROM products p
  LEFT JOIN invoice_line_items ili ON ili.product_id = p.id
  LEFT JOIN invoices i ON i.id = ili.invoice_id AND i.status != 'cancelled'
  LEFT JOIN stock s ON s.product_id = p.id
  WHERE p.category_id = get_products_by_category.category_id
    AND (start_date IS NULL OR i.invoice_date >= start_date)
    AND (end_date IS NULL OR i.invoice_date <= end_date)
  GROUP BY p.id, p.name
  ORDER BY sales DESC;
END;
$$ LANGUAGE plpgsql;

-- Function: Get Category Trend
CREATE OR REPLACE FUNCTION get_category_trend(
  category_id UUID,
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  month TEXT,
  sales NUMERIC,
  orders BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    TO_CHAR(i.invoice_date, 'Mon YYYY') AS month,
    COALESCE(SUM(ili.amount), 0) AS sales,
    COUNT(DISTINCT i.id) AS orders
  FROM invoices i
  JOIN invoice_line_items ili ON ili.invoice_id = i.id
  JOIN products p ON p.id = ili.product_id
  WHERE p.category_id = get_category_trend.category_id
    AND i.status != 'cancelled'
    AND (start_date IS NULL OR i.invoice_date >= start_date)
    AND (end_date IS NULL OR i.invoice_date <= end_date)
  GROUP BY TO_CHAR(i.invoice_date, 'Mon YYYY'), DATE_TRUNC('month', i.invoice_date)
  ORDER BY DATE_TRUNC('month', i.invoice_date);
END;
$$ LANGUAGE plpgsql;

-- Function: Get Top Customers for Category
CREATE OR REPLACE FUNCTION get_top_customers_for_category(
  category_id UUID,
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  total_sales NUMERIC,
  total_orders BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.name,
    COALESCE(SUM(ili.amount), 0) AS total_sales,
    COUNT(DISTINCT i.id) AS total_orders
  FROM customers c
  JOIN invoices i ON i.customer_id = c.id
  JOIN invoice_line_items ili ON ili.invoice_id = i.id
  JOIN products p ON p.id = ili.product_id
  WHERE p.category_id = get_top_customers_for_category.category_id
    AND i.status != 'cancelled'
    AND (start_date IS NULL OR i.invoice_date >= start_date)
    AND (end_date IS NULL OR i.invoice_date <= end_date)
  GROUP BY c.id, c.name
  ORDER BY total_sales DESC
  LIMIT 10;
END;
$$ LANGUAGE plpgsql;

-- Function: Get Product Trend
CREATE OR REPLACE FUNCTION get_product_trend(
  product_id UUID,
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  month TEXT,
  sales NUMERIC,
  orders BIGINT,
  quantity NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    TO_CHAR(i.invoice_date, 'Mon YYYY') AS month,
    COALESCE(SUM(ili.amount), 0) AS sales,
    COUNT(DISTINCT i.id) AS orders,
    COALESCE(SUM(ili.quantity), 0) AS quantity
  FROM invoices i
  JOIN invoice_line_items ili ON ili.invoice_id = i.id
  WHERE ili.product_id = get_product_trend.product_id
    AND i.status != 'cancelled'
    AND (start_date IS NULL OR i.invoice_date >= start_date)
    AND (end_date IS NULL OR i.invoice_date <= end_date)
  GROUP BY TO_CHAR(i.invoice_date, 'Mon YYYY'), DATE_TRUNC('month', i.invoice_date)
  ORDER BY DATE_TRUNC('month', i.invoice_date);
END;
$$ LANGUAGE plpgsql;

-- Function: Get Product Customer Distribution
CREATE OR REPLACE FUNCTION get_product_customer_distribution(
  product_id UUID,
  start_date DATE DEFAULT NULL,
  end_date DATE DEFAULT NULL
)
RETURNS TABLE (
  customer_id UUID,
  customer_name TEXT,
  total_sales NUMERIC,
  total_quantity NUMERIC,
  order_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id AS customer_id,
    c.name AS customer_name,
    COALESCE(SUM(ili.amount), 0) AS total_sales,
    COALESCE(SUM(ili.quantity), 0) AS total_quantity,
    COUNT(DISTINCT i.id) AS order_count
  FROM customers c
  JOIN invoices i ON i.customer_id = c.id
  JOIN invoice_line_items ili ON ili.invoice_id = i.id
  WHERE ili.product_id = get_product_customer_distribution.product_id
    AND i.status != 'cancelled'
    AND (start_date IS NULL OR i.invoice_date >= start_date)
    AND (end_date IS NULL OR i.invoice_date <= end_date)
  GROUP BY c.id, c.name
  ORDER BY total_sales DESC;
END;
$$ LANGUAGE plpgsql;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_dashboard_metrics TO authenticated;
GRANT EXECUTE ON FUNCTION get_sales_by_category TO authenticated;
GRANT EXECUTE ON FUNCTION get_monthly_sales_trend TO authenticated;
GRANT EXECUTE ON FUNCTION get_top_customers TO authenticated;
GRANT EXECUTE ON FUNCTION get_products_by_category TO authenticated;
GRANT EXECUTE ON FUNCTION get_category_trend TO authenticated;
GRANT EXECUTE ON FUNCTION get_top_customers_for_category TO authenticated;
GRANT EXECUTE ON FUNCTION get_product_trend TO authenticated;
GRANT EXECUTE ON FUNCTION get_product_customer_distribution TO authenticated;
