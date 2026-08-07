-- =====================================================
-- Database Query Optimization Script
-- Task 85: Database Query Optimization
-- =====================================================
-- This script implements comprehensive query optimization
-- including indexes, materialized views, query caching,
-- and connection pooling configuration
-- =====================================================

-- =====================================================
-- PART 1: ANALYZE EXISTING TABLES
-- =====================================================

-- Update table statistics for query planner
ANALYZE roles;
ANALYZE user_roles;
ANALYZE profiles;
ANALYZE companies;
ANALYZE warehouses;
ANALYZE erp_products;
ANALYZE product_categories;
ANALYZE inventory_transactions;
ANALYZE current_inventory;
ANALYZE batch_tracking;
ANALYZE serial_tracking;
ANALYZE purchase_orders;
ANALYZE purchase_order_items;
ANALYZE sales_orders;
ANALYZE sales_order_items;
ANALYZE customers;
ANALYZE suppliers;
ANALYZE quotations;
ANALYZE quotation_items;
ANALYZE invoices;
ANALYZE invoice_items;
ANALYZE journal_entries;
ANALYZE journal_entry_lines;
ANALYZE chart_of_accounts;

-- =====================================================
-- PART 2: COMPOSITE INDEXES FOR COMMON QUERY PATTERNS
-- =====================================================

-- Inventory queries often filter by company, product, and warehouse
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_company_product_warehouse 
ON inventory_transactions(company_id, product_id, warehouse_id);

CREATE INDEX IF NOT EXISTS idx_current_inventory_company_product_warehouse 
ON current_inventory(company_id, product_id, warehouse_id);

-- Date range queries on transactions
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_company_date 
ON inventory_transactions(company_id, created_at DESC);

-- Purchase order queries by status and date
CREATE INDEX IF NOT EXISTS idx_purchase_orders_company_status_date 
ON purchase_orders(company_id, status, order_date DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier_status 
ON purchase_orders(supplier_id, status) WHERE status != 'cancelled';

-- Sales order queries by status and date
CREATE INDEX IF NOT EXISTS idx_sales_orders_company_status_date 
ON sales_orders(company_id, status, order_date DESC);

CREATE INDEX IF NOT EXISTS idx_sales_orders_customer_status 
ON sales_orders(customer_id, status) WHERE status != 'cancelled';

-- Invoice queries by status and due date
CREATE INDEX IF NOT EXISTS idx_invoices_company_status_due 
ON invoices(company_id, status, due_date) WHERE status IN ('sent', 'partial', 'overdue');

CREATE INDEX IF NOT EXISTS idx_invoices_customer_status 
ON invoices(customer_id, status) WHERE status != 'cancelled';

-- Product searches by SKU and name
CREATE INDEX IF NOT EXISTS idx_products_company_sku 
ON erp_products(company_id, sku) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_products_company_name 
ON erp_products(company_id, name) WHERE status = 'active';

-- Full-text search on product names
CREATE INDEX IF NOT EXISTS idx_products_name_trgm 
ON erp_products USING gin(name gin_trgm_ops);

-- Customer and supplier searches
CREATE INDEX IF NOT EXISTS idx_customers_company_name 
ON customers(company_id, name) WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_suppliers_company_name 
ON suppliers(company_id, name) WHERE status = 'active';

-- Journal entry queries by date and status
CREATE INDEX IF NOT EXISTS idx_journal_entries_company_date_status 
ON journal_entries(company_id, entry_date DESC, status);

-- Account balance queries
CREATE INDEX IF NOT EXISTS idx_journal_lines_account_date 
ON journal_entry_lines(account_id, created_at DESC);

-- Batch tracking expiry queries
CREATE INDEX IF NOT EXISTS idx_batch_tracking_company_expiry_status 
ON batch_tracking(company_id, expiry_date, status) 
WHERE status = 'active' AND expiry_date IS NOT NULL;

-- Serial tracking status queries
CREATE INDEX IF NOT EXISTS idx_serial_tracking_company_status 
ON serial_tracking(company_id, status) WHERE status IN ('available', 'reserved');

-- User role lookups
CREATE INDEX IF NOT EXISTS idx_user_roles_user_company_active 
ON user_roles(user_id, company_id, is_active) 
WHERE is_active = true AND (expires_at IS NULL OR expires_at > NOW());

-- Approval workflow queries
CREATE INDEX IF NOT EXISTS idx_approval_requests_company_status 
ON approval_requests(company_id, status, created_at DESC) 
WHERE status IN ('pending', 'in_progress');

CREATE INDEX IF NOT EXISTS idx_approval_requests_entity 
ON approval_requests(entity_type, entity_id, status);

-- Notification queries
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_date 
ON notifications(user_id, is_read, created_at DESC);

-- Document attachment queries
CREATE INDEX IF NOT EXISTS idx_document_attachments_entity 
ON document_attachments(entity_type, entity_id, created_at DESC);

-- =====================================================
-- PART 3: PARTIAL INDEXES FOR SPECIFIC CONDITIONS
-- =====================================================

-- Active products only
CREATE INDEX IF NOT EXISTS idx_products_active_company 
ON erp_products(company_id, category_id) WHERE status = 'active';

-- Pending approvals only
CREATE INDEX IF NOT EXISTS idx_approval_requests_pending 
ON approval_requests(company_id, current_approver_id, created_at DESC) 
WHERE status = 'pending';

-- Overdue invoices only
CREATE INDEX IF NOT EXISTS idx_invoices_overdue 
ON invoices(company_id, customer_id, due_date) 
WHERE status = 'overdue';

-- Low stock products
CREATE INDEX IF NOT EXISTS idx_current_inventory_low_stock 
ON current_inventory(company_id, product_id, warehouse_id) 
WHERE quantity <= 10;

-- =====================================================
-- PART 4: COVERING INDEXES FOR COMMON QUERIES
-- =====================================================

-- Product list with basic info (covering index)
CREATE INDEX IF NOT EXISTS idx_products_list_covering 
ON erp_products(company_id, status, name, sku, selling_price, category_id);

-- Customer list with basic info
CREATE INDEX IF NOT EXISTS idx_customers_list_covering 
ON customers(company_id, status, name, email, phone, customer_code);

-- Supplier list with basic info
CREATE INDEX IF NOT EXISTS idx_suppliers_list_covering 
ON suppliers(company_id, status, name, email, phone, supplier_code);

-- =====================================================
-- PART 5: MATERIALIZED VIEWS FOR EXPENSIVE QUERIES
-- =====================================================

-- Materialized view for inventory valuation
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_inventory_valuation AS
SELECT 
    ci.company_id,
    ci.warehouse_id,
    w.name as warehouse_name,
    ci.product_id,
    p.name as product_name,
    p.sku,
    p.category_id,
    pc.name as category_name,
    ci.quantity,
    ci.reserved_quantity,
    ci.available_quantity,
    ci.average_cost,
    (ci.quantity * ci.average_cost) as total_value,
    p.selling_price,
    (ci.quantity * p.selling_price) as potential_revenue,
    ((ci.quantity * p.selling_price) - (ci.quantity * ci.average_cost)) as potential_profit
FROM current_inventory ci
JOIN erp_products p ON p.id = ci.product_id
JOIN warehouses w ON w.id = ci.warehouse_id
LEFT JOIN product_categories pc ON pc.id = p.category_id
WHERE ci.quantity > 0 AND p.status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_inventory_valuation_unique 
ON mv_inventory_valuation(company_id, warehouse_id, product_id);

CREATE INDEX IF NOT EXISTS idx_mv_inventory_valuation_company 
ON mv_inventory_valuation(company_id, total_value DESC);

-- Materialized view for sales analytics
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_sales_analytics AS
SELECT 
    so.company_id,
    so.customer_id,
    c.name as customer_name,
    c.customer_type,
    DATE_TRUNC('month', so.order_date) as month,
    COUNT(so.id) as order_count,
    SUM(so.total_amount) as total_revenue,
    AVG(so.total_amount) as avg_order_value,
    SUM(so.total_amount) - SUM(so.discount_amount) as net_revenue,
    SUM(so.discount_amount) as total_discounts
FROM sales_orders so
JOIN customers c ON c.id = so.customer_id
WHERE so.status NOT IN ('cancelled', 'draft')
GROUP BY so.company_id, so.customer_id, c.name, c.customer_type, DATE_TRUNC('month', so.order_date);

CREATE INDEX IF NOT EXISTS idx_mv_sales_analytics_company_month 
ON mv_sales_analytics(company_id, month DESC);

CREATE INDEX IF NOT EXISTS idx_mv_sales_analytics_customer 
ON mv_sales_analytics(customer_id, month DESC);

-- Materialized view for purchase analytics
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_purchase_analytics AS
SELECT 
    po.company_id,
    po.supplier_id,
    s.name as supplier_name,
    DATE_TRUNC('month', po.order_date) as month,
    COUNT(po.id) as order_count,
    SUM(po.total_amount) as total_spend,
    AVG(po.total_amount) as avg_order_value,
    AVG(EXTRACT(DAY FROM (po.received_date - po.order_date))) as avg_lead_time_days
FROM purchase_orders po
JOIN suppliers s ON s.id = po.supplier_id
WHERE po.status NOT IN ('cancelled', 'draft')
GROUP BY po.company_id, po.supplier_id, s.name, DATE_TRUNC('month', po.order_date);

CREATE INDEX IF NOT EXISTS idx_mv_purchase_analytics_company_month 
ON mv_purchase_analytics(company_id, month DESC);

CREATE INDEX IF NOT EXISTS idx_mv_purchase_analytics_supplier 
ON mv_purchase_analytics(supplier_id, month DESC);

-- Materialized view for product performance
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_product_performance AS
SELECT 
    soi.product_id,
    p.name as product_name,
    p.sku,
    p.company_id,
    DATE_TRUNC('month', so.order_date) as month,
    COUNT(DISTINCT so.id) as order_count,
    SUM(soi.quantity) as total_quantity_sold,
    SUM(soi.total_amount) as total_revenue,
    AVG(soi.unit_price) as avg_selling_price,
    SUM(soi.total_amount) / NULLIF(SUM(soi.quantity), 0) as revenue_per_unit
FROM sales_order_items soi
JOIN sales_orders so ON so.id = soi.sales_order_id
JOIN erp_products p ON p.id = soi.product_id
WHERE so.status NOT IN ('cancelled', 'draft')
GROUP BY soi.product_id, p.name, p.sku, p.company_id, DATE_TRUNC('month', so.order_date);

CREATE INDEX IF NOT EXISTS idx_mv_product_performance_company_month 
ON mv_product_performance(company_id, month DESC, total_revenue DESC);

CREATE INDEX IF NOT EXISTS idx_mv_product_performance_product 
ON mv_product_performance(product_id, month DESC);

-- Materialized view for customer aging
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_customer_aging AS
SELECT 
    i.company_id,
    i.customer_id,
    c.name as customer_name,
    c.credit_limit,
    COUNT(i.id) as invoice_count,
    SUM(i.balance_amount) as total_outstanding,
    SUM(CASE WHEN i.due_date >= CURRENT_DATE THEN i.balance_amount ELSE 0 END) as current_amount,
    SUM(CASE WHEN i.due_date < CURRENT_DATE AND i.due_date >= CURRENT_DATE - INTERVAL '30 days' 
        THEN i.balance_amount ELSE 0 END) as days_1_30,
    SUM(CASE WHEN i.due_date < CURRENT_DATE - INTERVAL '30 days' AND i.due_date >= CURRENT_DATE - INTERVAL '60 days' 
        THEN i.balance_amount ELSE 0 END) as days_31_60,
    SUM(CASE WHEN i.due_date < CURRENT_DATE - INTERVAL '60 days' AND i.due_date >= CURRENT_DATE - INTERVAL '90 days' 
        THEN i.balance_amount ELSE 0 END) as days_61_90,
    SUM(CASE WHEN i.due_date < CURRENT_DATE - INTERVAL '90 days' 
        THEN i.balance_amount ELSE 0 END) as days_over_90
FROM invoices i
JOIN customers c ON c.id = i.customer_id
WHERE i.status IN ('sent', 'partial', 'overdue') AND i.balance_amount > 0
GROUP BY i.company_id, i.customer_id, c.name, c.credit_limit;

CREATE INDEX IF NOT EXISTS idx_mv_customer_aging_company 
ON mv_customer_aging(company_id, total_outstanding DESC);

CREATE INDEX IF NOT EXISTS idx_mv_customer_aging_customer 
ON mv_customer_aging(customer_id);

-- =====================================================
-- PART 6: FUNCTIONS TO REFRESH MATERIALIZED VIEWS
-- =====================================================

-- Function to refresh all materialized views
CREATE OR REPLACE FUNCTION refresh_all_materialized_views()
RETURNS TEXT AS $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    duration INTERVAL;
BEGIN
    start_time := clock_timestamp();
    
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_inventory_valuation;
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_sales_analytics;
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_purchase_analytics;
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_product_performance;
    REFRESH MATERIALIZED VIEW CONCURRENTLY mv_customer_aging;
    
    end_time := clock_timestamp();
    duration := end_time - start_time;
    
    RETURN 'All materialized views refreshed in ' || duration;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to refresh specific materialized view
CREATE OR REPLACE FUNCTION refresh_materialized_view(view_name TEXT)
RETURNS TEXT AS $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    duration INTERVAL;
BEGIN
    start_time := clock_timestamp();
    
    EXECUTE 'REFRESH MATERIALIZED VIEW CONCURRENTLY ' || view_name;
    
    end_time := clock_timestamp();
    duration := end_time - start_time;
    
    RETURN 'Materialized view ' || view_name || ' refreshed in ' || duration;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- PART 7: QUERY OPTIMIZATION FUNCTIONS
-- =====================================================

-- Function to get slow queries
CREATE OR REPLACE FUNCTION get_slow_queries(min_duration_ms INTEGER DEFAULT 1000)
RETURNS TABLE (
    query TEXT,
    calls BIGINT,
    total_time DOUBLE PRECISION,
    mean_time DOUBLE PRECISION,
    max_time DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pss.query,
        pss.calls,
        pss.total_exec_time as total_time,
        pss.mean_exec_time as mean_time,
        pss.max_exec_time as max_time
    FROM pg_stat_statements pss
    WHERE pss.mean_exec_time > min_duration_ms
    ORDER BY pss.mean_exec_time DESC
    LIMIT 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get table sizes
CREATE OR REPLACE FUNCTION get_table_sizes()
RETURNS TABLE (
    table_name TEXT,
    row_count BIGINT,
    total_size TEXT,
    table_size TEXT,
    indexes_size TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        schemaname || '.' || tablename AS table_name,
        n_live_tup AS row_count,
        pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS total_size,
        pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) AS table_size,
        pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename) - pg_relation_size(schemaname||'.'||tablename)) AS indexes_size
    FROM pg_stat_user_tables
    ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get index usage statistics
CREATE OR REPLACE FUNCTION get_index_usage()
RETURNS TABLE (
    table_name TEXT,
    index_name TEXT,
    index_scans BIGINT,
    rows_read BIGINT,
    rows_fetched BIGINT,
    index_size TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        schemaname || '.' || tablename AS table_name,
        indexrelname AS index_name,
        idx_scan AS index_scans,
        idx_tup_read AS rows_read,
        idx_tup_fetch AS rows_fetched,
        pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
    FROM pg_stat_user_indexes
    ORDER BY idx_scan ASC, pg_relation_size(indexrelid) DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to find missing indexes
CREATE OR REPLACE FUNCTION find_missing_indexes()
RETURNS TABLE (
    table_name TEXT,
    seq_scans BIGINT,
    seq_rows_read BIGINT,
    index_scans BIGINT,
    rows_in_table BIGINT,
    recommendation TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        schemaname || '.' || tablename AS table_name,
        seq_scan AS seq_scans,
        seq_tup_read AS seq_rows_read,
        idx_scan AS index_scans,
        n_live_tup AS rows_in_table,
        CASE 
            WHEN seq_scan > 1000 AND seq_tup_read > 100000 AND idx_scan < seq_scan 
            THEN 'Consider adding index - high sequential scans'
            WHEN seq_scan > 100 AND n_live_tup > 10000 AND idx_scan = 0 
            THEN 'No indexes used - add indexes'
            ELSE 'OK'
        END AS recommendation
    FROM pg_stat_user_tables
    WHERE schemaname = 'public'
    ORDER BY seq_scan DESC, seq_tup_read DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- PART 8: VACUUM AND ANALYZE AUTOMATION
-- =====================================================

-- Function to perform maintenance on all tables
CREATE OR REPLACE FUNCTION perform_database_maintenance()
RETURNS TEXT AS $$
DECLARE
    table_record RECORD;
    maintenance_log TEXT := '';
BEGIN
    FOR table_record IN 
        SELECT schemaname, tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
    LOOP
        EXECUTE 'VACUUM ANALYZE ' || quote_ident(table_record.schemaname) || '.' || quote_ident(table_record.tablename);
        maintenance_log := maintenance_log || 'Vacuumed and analyzed: ' || table_record.tablename || E'\n';
    END LOOP;
    
    RETURN maintenance_log;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- PART 9: CONNECTION POOLING RECOMMENDATIONS
-- =====================================================

-- View current connection statistics
CREATE OR REPLACE VIEW connection_stats AS
SELECT 
    datname as database,
    usename as username,
    application_name,
    client_addr,
    state,
    COUNT(*) as connection_count,
    MAX(backend_start) as latest_connection,
    MAX(state_change) as latest_state_change
FROM pg_stat_activity
WHERE datname IS NOT NULL
GROUP BY datname, usename, application_name, client_addr, state;

-- =====================================================
-- PART 10: QUERY CACHING CONFIGURATION
-- =====================================================

-- Enable shared_preload_libraries for pg_stat_statements (requires restart)
-- Add to postgresql.conf:
-- shared_preload_libraries = 'pg_stat_statements'
-- pg_stat_statements.track = all
-- pg_stat_statements.max = 10000

-- Set work_mem for complex queries (per connection)
-- work_mem = 16MB (adjust based on available RAM)

-- Set effective_cache_size (total RAM available for caching)
-- effective_cache_size = 4GB (adjust based on server RAM)

-- Set shared_buffers (PostgreSQL shared memory)
-- shared_buffers = 1GB (25% of RAM for dedicated DB server)

-- Set maintenance_work_mem (for VACUUM, CREATE INDEX)
-- maintenance_work_mem = 256MB

-- =====================================================
-- PART 11: COMMENTS AND DOCUMENTATION
-- =====================================================

COMMENT ON MATERIALIZED VIEW mv_inventory_valuation IS 'Cached inventory valuation with profit calculations';
COMMENT ON MATERIALIZED VIEW mv_sales_analytics IS 'Monthly sales analytics by customer';
COMMENT ON MATERIALIZED VIEW mv_purchase_analytics IS 'Monthly purchase analytics by supplier';
COMMENT ON MATERIALIZED VIEW mv_product_performance IS 'Product sales performance metrics';
COMMENT ON MATERIALIZED VIEW mv_customer_aging IS 'Customer accounts receivable aging analysis';

COMMENT ON FUNCTION refresh_all_materialized_views IS 'Refresh all materialized views concurrently';
COMMENT ON FUNCTION refresh_materialized_view IS 'Refresh specific materialized view';
COMMENT ON FUNCTION get_slow_queries IS 'Get queries with execution time above threshold';
COMMENT ON FUNCTION get_table_sizes IS 'Get size information for all tables';
COMMENT ON FUNCTION get_index_usage IS 'Get index usage statistics';
COMMENT ON FUNCTION find_missing_indexes IS 'Identify tables that might benefit from indexes';
COMMENT ON FUNCTION perform_database_maintenance IS 'Run VACUUM ANALYZE on all tables';

-- =====================================================
-- PART 12: GRANT PERMISSIONS
-- =====================================================

GRANT SELECT ON mv_inventory_valuation TO authenticated;
GRANT SELECT ON mv_sales_analytics TO authenticated;
GRANT SELECT ON mv_purchase_analytics TO authenticated;
GRANT SELECT ON mv_product_performance TO authenticated;
GRANT SELECT ON mv_customer_aging TO authenticated;
GRANT SELECT ON connection_stats TO authenticated;

GRANT EXECUTE ON FUNCTION refresh_all_materialized_views TO authenticated;
GRANT EXECUTE ON FUNCTION refresh_materialized_view TO authenticated;
GRANT EXECUTE ON FUNCTION get_slow_queries TO authenticated;
GRANT EXECUTE ON FUNCTION get_table_sizes TO authenticated;
GRANT EXECUTE ON FUNCTION get_index_usage TO authenticated;
GRANT EXECUTE ON FUNCTION find_missing_indexes TO authenticated;

-- =====================================================
-- OPTIMIZATION COMPLETE
-- =====================================================
-- This optimization script has implemented:
-- 1. Composite indexes for common query patterns
-- 2. Partial indexes for specific conditions
-- 3. Covering indexes for frequently accessed columns
-- 4. Materialized views for expensive aggregations
-- 5. Functions to refresh materialized views
-- 6. Query performance monitoring functions
-- 7. Index usage analysis functions
-- 8. Database maintenance automation
-- 9. Connection pooling recommendations
-- 10. Query caching configuration guidelines
-- =====================================================
