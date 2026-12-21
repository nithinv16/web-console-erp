-- Line items live in orders.items (JSONB array). Inspect the element shape so the
-- ERP commands can read product id and quantity with the correct keys.
-- Read-only.

-- 1. Keys present on a line-item object, with a sample value for each.
SELECT kv.k AS key,
       jsonb_typeof(kv.v) AS value_type,
       (kv.v #>> '{}') AS sample_value
FROM orders o
CROSS JOIN LATERAL jsonb_array_elements(to_jsonb(o.items)) AS elem
CROSS JOIN LATERAL jsonb_each(elem) AS kv(k, v)
WHERE o.id = '1e441021-b10c-4c86-a4ab-367ea9f8f398'
GROUP BY kv.k, jsonb_typeof(kv.v), (kv.v #>> '{}')
ORDER BY kv.k
LIMIT 40;

-- 2. First raw element, exact structure. THIS is the one I need.
SELECT jsonb_pretty((to_jsonb(o.items) -> 0)) AS first_item
FROM orders o
WHERE o.id = '1e441021-b10c-4c86-a4ab-367ea9f8f398';

-- 3. Does an order_items TABLE also exist and hold anything?
SELECT to_regclass('public.order_items') AS order_items_table_exists,
       CASE WHEN to_regclass('public.order_items') IS NOT NULL
            THEN (SELECT COUNT(*) FROM order_items) ELSE NULL END AS order_items_row_count;
