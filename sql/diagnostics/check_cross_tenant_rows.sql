-- =============================================================================
-- Rows that point at ANOTHER seller's data (read-only)
-- =============================================================================
-- Before 20261031000000 the ERP RLS policies only checked a row's own seller_id, so a
-- row could reference another seller's product, warehouse, customer or order. The new
-- guard triggers stop new ones; this lists any that already exist so they can be
-- reviewed and corrected by hand. Nothing here writes.
-- =============================================================================

SELECT 'inventory_stock' AS table_name, s.id, s.seller_id,
       'product '   || s.product_id   || ' owned by ' || COALESCE(p.seller_id::TEXT, '?') AS problem
  FROM inventory_stock s LEFT JOIN products p ON p.id = s.product_id
 WHERE p.seller_id IS DISTINCT FROM s.seller_id
UNION ALL
SELECT 'inventory_stock', s.id, s.seller_id,
       'warehouse ' || s.warehouse_id || ' owned by ' || COALESCE(w.seller_id::TEXT, '?')
  FROM inventory_stock s LEFT JOIN warehouses w ON w.id = s.warehouse_id
 WHERE w.seller_id IS DISTINCT FROM s.seller_id
UNION ALL
SELECT 'inventory_transactions', t.id, t.seller_id,
       'product '   || t.product_id   || ' owned by ' || COALESCE(p.seller_id::TEXT, '?')
  FROM inventory_transactions t LEFT JOIN products p ON p.id = t.product_id
 WHERE p.seller_id IS DISTINCT FROM t.seller_id
UNION ALL
SELECT 'invoices', i.id, i.seller_id,
       'customer ' || i.customer_id || ' owned by ' || COALESCE(c.seller_id::TEXT, '?')
  FROM invoices i JOIN customers c ON c.id = i.customer_id
 WHERE c.seller_id IS DISTINCT FROM i.seller_id
UNION ALL
SELECT 'invoices', i.id, i.seller_id,
       'source order ' || i.source_order_id || ' owned by ' || COALESCE(o.seller_id::TEXT, '?')
  FROM invoices i JOIN orders o ON o.id = i.source_order_id
 WHERE o.seller_id IS DISTINCT FROM i.seller_id
UNION ALL
SELECT 'invoice_items', ii.id, i.seller_id,
       'product ' || ii.product_id || ' owned by ' || COALESCE(p.seller_id::TEXT, '?')
  FROM invoice_items ii
  JOIN invoices i ON i.id = ii.invoice_id
  JOIN products p ON p.id = ii.product_id
 WHERE p.seller_id IS DISTINCT FROM i.seller_id
UNION ALL
SELECT 'payments', pay.id, pay.seller_id,
       'invoice ' || pay.invoice_id || ' owned by ' || COALESCE(i.seller_id::TEXT, '?')
  FROM payments pay JOIN invoices i ON i.id = pay.invoice_id
 WHERE i.seller_id IS DISTINCT FROM pay.seller_id
ORDER BY 1, 3;
