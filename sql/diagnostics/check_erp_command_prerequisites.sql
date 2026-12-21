-- =============================================================================
-- Diagnostic: prerequisites for the transactional ERP command layer
-- =============================================================================
--
-- Read-only. Every query below reads only the system catalogs, so it cannot fail
-- because of a missing table or column. Run the whole file and share the output.
--
-- Why this exists: installing the command migration surfaced two facts about the
-- target database that contradict the application's assumptions:
--
--   1. `public.current_inventory` does not exist.
--   2. `public.profiles` exists but has NO `company_id` column, even though most
--      API routes in this project resolve the tenant via `profiles.company_id`.
--
-- Section 6 is the important one: it discovers what the real tenant model is.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Which tables the ERP commands depend on exist?
-- -----------------------------------------------------------------------------
SELECT
    t.table_name,
    CASE WHEN to_regclass('public.' || t.table_name) IS NOT NULL
         THEN 'present' ELSE 'MISSING' END AS status
FROM (
    VALUES
        ('current_inventory'),
        ('inventory_transactions'),
        ('sales_orders'),
        ('sales_order_items'),
        ('invoices'),
        ('invoice_items'),
        ('payments'),
        ('work_orders'),
        ('production_orders'),
        ('companies'),
        ('customers'),
        ('warehouses'),
        ('erp_products'),
        ('products'),
        ('profiles'),
        ('user_companies')
) AS t(table_name)
ORDER BY status DESC, t.table_name;


-- -----------------------------------------------------------------------------
-- 2. Generated-column variant (the commands adapt to either form)
-- -----------------------------------------------------------------------------
SELECT table_name, column_name, is_generated, generation_expression
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
        (table_name = 'current_inventory' AND column_name = 'available_quantity')
     OR (table_name = 'invoices' AND column_name = 'balance_amount')
  )
ORDER BY table_name;


-- -----------------------------------------------------------------------------
-- 3. Which `payments` variant is deployed?
--    erp_record_payment() needs the invoice_id form. party_type/party_id means the
--    allocation-based accounts-receivable schema is in place instead.
-- -----------------------------------------------------------------------------
SELECT ordinal_position, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'payments'
ORDER BY ordinal_position;


-- -----------------------------------------------------------------------------
-- 4. Did the command layer install?
-- -----------------------------------------------------------------------------
SELECT p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef AS security_definer
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname LIKE 'erp\_%'
ORDER BY p.proname;


-- -----------------------------------------------------------------------------
-- 5. Can `anon` execute any command? (must return zero rows)
-- -----------------------------------------------------------------------------
SELECT p.proname AS function_name, 'anon can execute' AS problem
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname LIKE 'erp\_%'
  AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
  AND has_function_privilege('anon', p.oid, 'EXECUTE')
ORDER BY p.proname;


-- -----------------------------------------------------------------------------
-- 6. WHAT IS THE ACTUAL TENANT MODEL?  <-- most important section
-- -----------------------------------------------------------------------------

-- 6a. Full column list of `profiles`.
SELECT ordinal_position, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles'
ORDER BY ordinal_position;

-- 6b. Every table that has a tenant-like column. This shows how rows are scoped
--     across the database. The ERP commands themselves always use seller_id.
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name IN ('company_id', 'organization_id', 'org_id', 'tenant_id', 'seller_id', 'business_id')
ORDER BY column_name, table_name;

-- 6b-ii. Confirm every table the commands touch is scoped by seller_id.
--        The shared-tables design requires seller_id on each of these.
SELECT t.table_name,
       CASE WHEN EXISTS (
                SELECT 1 FROM information_schema.columns c
                 WHERE c.table_schema = 'public'
                   AND c.table_name = t.table_name
                   AND c.column_name = 'seller_id'
            ) THEN 'seller_id'
            ELSE '** missing seller_id **'
       END AS tenant_column
-- (order_items is intentionally excluded: it is scoped through its parent order,
--  not by a direct seller_id.)
FROM (
    VALUES ('products'), ('orders'),
           ('inventory_stock'), ('inventory_transactions'),
           ('invoices'), ('payments'), ('work_orders')
) AS t(table_name)
WHERE to_regclass('public.' || t.table_name) IS NOT NULL
ORDER BY t.table_name;

-- 6c-i. seller_details shape (owner mapping: seller_id = seller_details.user_id).
SELECT ordinal_position, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'seller_details'
ORDER BY ordinal_position;

-- 6c. Candidate membership/join tables: they carry a user reference AND a tenant
--     reference, which is what a membership check needs.
SELECT c.table_name,
       string_agg(c.column_name, ', ' ORDER BY c.ordinal_position) AS matching_columns
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.column_name IN (
        'user_id', 'auth_user_id', 'profile_id', 'id',
        'company_id', 'organization_id', 'org_id', 'tenant_id', 'seller_id'
      )
GROUP BY c.table_name
HAVING COUNT(*) FILTER (WHERE c.column_name IN ('user_id','auth_user_id','profile_id')) > 0
   AND COUNT(*) FILTER (WHERE c.column_name IN ('company_id','organization_id','org_id','tenant_id','seller_id')) > 0
ORDER BY c.table_name;

-- 6d. Row counts for whichever tenant sources exist. Fully guarded: checks both
--     the table and the column before running anything.
--     seller_details is the confirmed model: tenant = seller_details.id,
--     owner = seller_details.user_id.
DO $$
DECLARE
    v_candidates TEXT[][] := ARRAY[
        ARRAY['seller_details', 'id'],
        ARRAY['seller_details', 'user_id'],
        ARRAY['profiles', 'company_id'],
        ARRAY['profiles', 'seller_id'],
        ARRAY['user_companies', 'company_id'],
        ARRAY['company_users', 'company_id'],
        ARRAY['employees', 'company_id'],
        ARRAY['user_roles', 'company_id']
    ];
    v_table TEXT;
    v_col TEXT;
    v_count BIGINT;
    i INT;
BEGIN
    FOR i IN 1 .. array_length(v_candidates, 1) LOOP
        -- Element-wise indexing: v_candidates[i:i][1:2] keeps 2 dimensions, so
        -- [1]/[2] would be NULL. Index each element directly instead.
        v_table := v_candidates[i][1];
        v_col   := v_candidates[i][2];

        IF to_regclass('public.' || v_table) IS NULL THEN
            RAISE NOTICE '% : table absent', v_table;
            CONTINUE;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public'
               AND table_name = v_table
               AND column_name = v_col
        ) THEN
            RAISE NOTICE '%.% : column absent', v_table, v_col;
            CONTINUE;
        END IF;

        EXECUTE format('SELECT COUNT(*) FROM public.%I WHERE %I IS NOT NULL',
                       v_table, v_col)
          INTO v_count;

        RAISE NOTICE '%.% : % non-null rows', v_table, v_col, v_count;
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 7. Overall inventory of public tables, for orientation.
-- -----------------------------------------------------------------------------
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;


-- =============================================================================
-- 8. POST-INSTALL CHECKS (run after applying both migrations)
--
-- Reflects the SHARED-TABLES design: the ERP uses products / orders / order_items
-- / customers directly. There is no erp_products mirror and no sales_orders table.
-- Per-warehouse stock lives in inventory_stock; products.stock_available is a
-- derived rollup. Every check below is guarded with to_regclass so a not-yet-
-- created table reports cleanly instead of aborting the batch.
-- =============================================================================

-- 8a. High-level connectivity: products, warehouses, inventory rows.
DO $$
DECLARE v_products BIGINT; v_warehouses BIGINT; v_stock BIGINT; v_stocked_products BIGINT;
BEGIN
    IF to_regclass('public.inventory_stock') IS NULL THEN
        RAISE NOTICE '8a: inventory_stock does not exist yet - schema migration not applied';
        RETURN;
    END IF;

    SELECT COUNT(*) INTO v_products    FROM products;
    SELECT COUNT(*) INTO v_warehouses  FROM warehouses;
    SELECT COUNT(*) INTO v_stock       FROM inventory_stock;
    SELECT COUNT(DISTINCT product_id) INTO v_stocked_products FROM inventory_stock;

    RAISE NOTICE '8a: % products, % warehouses, % inventory rows across % distinct products',
        v_products, v_warehouses, v_stock, v_stocked_products;
END;
$$;

-- 8b. Any product with NO inventory row anywhere? (backfill should have seeded one)
--     Expect zero rows after a clean install.
SELECT p.id, p.seller_id, p.name
FROM products p
LEFT JOIN inventory_stock s ON s.product_id = p.id
WHERE to_regclass('public.inventory_stock') IS NOT NULL
  AND s.id IS NULL
LIMIT 20;

-- 8c. Does products.stock_available equal the ERP rollup (sum of available)?
--     Every row returned is a product whose rollup drifted; expect zero.
SELECT p.id, p.name,
       p.stock_available                      AS console_value,
       COALESCE(SUM(s.available_quantity), 0) AS erp_rollup
FROM products p
LEFT JOIN inventory_stock s ON s.product_id = p.id
WHERE to_regclass('public.inventory_stock') IS NOT NULL
GROUP BY p.id, p.name, p.stock_available
HAVING p.stock_available IS DISTINCT FROM COALESCE(SUM(s.available_quantity), 0)
LIMIT 20;

-- 8d. Is every inventory seller_id a registered seller? (expect zero rows)
SELECT DISTINCT s.seller_id
FROM inventory_stock s
LEFT JOIN seller_details sd ON sd.user_id = s.seller_id
WHERE to_regclass('public.inventory_stock') IS NOT NULL
  AND sd.user_id IS NULL
LIMIT 20;

-- 8e. Additive ERP columns present on the shared orders table?
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'orders'
  AND column_name IN ('erp_warehouse_id','erp_fulfillment_status','erp_reserved','erp_payment_status')
ORDER BY column_name;

-- 8f. RLS enabled on every new ERP table? (rls_enabled must be true for all)
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
        'warehouses','inventory_stock','inventory_transactions',
        'suppliers','purchase_orders','purchase_order_items',
        'invoices','invoice_items','payments','work_orders'
  )
ORDER BY c.relname;

-- 8g. Did the transactional commands install, and can anon reach them? (second query zero rows)
SELECT p.proname AS function_name
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname LIKE 'erp\_%'
ORDER BY p.proname;

SELECT p.proname AS function_name, 'anon can execute' AS problem
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname LIKE 'erp\_%'
  AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
  AND has_function_privilege('anon', p.oid, 'EXECUTE')
ORDER BY p.proname;
