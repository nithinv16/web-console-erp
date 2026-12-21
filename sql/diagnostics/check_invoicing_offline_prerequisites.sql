-- =============================================================================
-- Diagnostic: prerequisites for a single transactional invoice command and for
--             offline invoicing
-- =============================================================================
--
-- Read-only. Produces ONE result grid. Run the whole file and share the output.
--
-- HOW THIS FILE IS BUILT, AND WHY
--
-- Two constraints shape the structure:
--
--   1. Postgres resolves relation names at PARSE time. So the pattern
--
--          SELECT COUNT(*) FROM maybe_missing WHERE to_regclass('...') IS NOT NULL
--
--      does NOT guard anything: if the table is absent the statement fails with
--      42P01 before the WHERE clause is ever evaluated. (An earlier revision of
--      this file made that mistake on erp_products, and the same latent bug is
--      present in check_erp_command_prerequisites.sql sections 8b/8c/8d.)
--      Therefore every query that touches a table which may not exist runs
--      through EXECUTE inside a DO block. Queries against the system catalogs
--      (information_schema, pg_class, pg_proc, pg_constraint, pg_indexes,
--      pg_trigger) are always safe and stay as plain statements.
--
--   2. The Supabase SQL editor returns only the LAST statement's result set. So
--      every finding is collected into a temp table and emitted by a single
--      SELECT at the end, instead of being spread across many result grids.
--
-- ALREADY ESTABLISHED: public.erp_products does not exist. The company-scoped
-- catalogue was never deployed, so `products` is the only product table.
--
-- WHAT THIS ANSWERS
--   1. The real column list of `products` — the four invoice paths disagree.
--   2. Which invoice line-item table is real: invoice_items or invoice_line_items.
--   3. Where invoice numbers come from, and whether they have already collided.
--   4. Which stock relation an invoice must decrement, and the CHECK constraints
--      an offline sale will violate on replay.
--   5. Whether the tax reference data needed for offline GST is populated.
--   6. How much data one seller must cache locally.
-- =============================================================================

DROP TABLE IF EXISTS pg_temp.diag_out;
CREATE TEMP TABLE diag_out (
    seq     BIGSERIAL PRIMARY KEY,
    section TEXT,
    item    TEXT,
    detail  TEXT
);

-- Reusable formatter for a column definition.
CREATE OR REPLACE FUNCTION pg_temp.fmt_col(
    p_data_type TEXT, p_len INT, p_num_precision INT, p_num_scale INT,
    p_nullable TEXT, p_generated TEXT, p_default TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
    SELECT p_data_type
        || CASE WHEN p_len IS NOT NULL THEN '(' || p_len || ')'
                WHEN p_num_precision IS NOT NULL AND p_data_type = 'numeric'
                     THEN '(' || p_num_precision || ',' || COALESCE(p_num_scale, 0) || ')'
                ELSE '' END
        || CASE WHEN p_nullable = 'NO' THEN ' NOT NULL' ELSE '' END
        || CASE WHEN p_generated = 'ALWAYS' THEN ' [GENERATED]' ELSE '' END
        || COALESCE(' DEFAULT ' || p_default, '');
$$;


-- -----------------------------------------------------------------------------
-- 01. THE PRODUCTS TABLE — full column list (authoritative)
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '01 products.columns',
       LPAD(ordinal_position::TEXT, 3, '0') || ' ' || column_name,
       pg_temp.fmt_col(data_type, character_maximum_length, numeric_precision,
                       numeric_scale, is_nullable, is_generated, column_default)
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'products'
ORDER BY ordinal_position;


-- -----------------------------------------------------------------------------
-- 02. PRODUCTS — presence of the columns the code paths disagree about
--
-- pos-interface.ts:313 selects selling_price / tax_rate / quantity_on_hand.
-- products-repository.ts:31-46 uses price / stock_available.
-- Correct GST on an invoice line additionally needs tax_rate and hsn_code.
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '02 products.expected',
       RPAD(c.column_name, 18) || ' -> ' ||
       CASE WHEN EXISTS (
                SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema = 'public'
                   AND ic.table_name = 'products'
                   AND ic.column_name = c.column_name
            ) THEN 'present' ELSE '** MISSING **' END,
       c.needed_by
FROM (
    VALUES
        ('seller_id',        'tenancy (= auth.uid())'),
        ('price',            'products-repository'),
        ('stock_available',  'products-repository + rollup trigger (DERIVED)'),
        ('unit',             'products-repository / invoice line UOM'),
        ('status',           'products-repository'),
        ('is_active',        'products-repository'),
        ('barcode',          'POS scan'),
        ('selling_price',    'pos-interface searchProducts'),
        ('quantity_on_hand', 'pos-interface searchProducts'),
        ('tax_rate',         'invoice tax — ONLINE source'),
        ('hsn_code',         'invoice tax + GSTR-1'),
        ('cost_price',       'margin / valuation'),
        ('mrp',              'B2C invoice printing'),
        ('sku',              'invoice line reference')
) AS c(column_name, needed_by)
ORDER BY c.column_name;


-- -----------------------------------------------------------------------------
-- 03. RELATION EXISTENCE AND KIND
--
-- Safe: to_regclass returns NULL for a missing relation and the relation is never
-- named directly.
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '03 relations',
       RPAD(t.rel, 24) || ' -> ' ||
       COALESCE(
           (SELECT CASE c.relkind
                       WHEN 'r' THEN 'TABLE'
                       WHEN 'v' THEN 'VIEW'
                       WHEN 'm' THEN 'MATVIEW'
                       WHEN 'p' THEN 'PARTITIONED TABLE'
                       WHEN 'f' THEN 'FOREIGN TABLE'
                       ELSE c.relkind::TEXT END
              FROM pg_class c WHERE c.oid = to_regclass('public.' || t.rel)),
           '** MISSING **'),
       t.referenced_by
FROM (
    VALUES
        ('products',              'canonical catalogue'),
        ('erp_products',          'company-scoped catalogue (known absent)'),
        ('invoices',              'all four invoice paths'),
        ('invoice_items',         'accounting page, /api/erp/invoices, invoiceService'),
        ('invoice_line_items',    'pos-interface.ts:227'),
        ('payments',              'pos-interface.ts:236, erp_record_payment'),
        ('customers',             'invoice header'),
        ('companies',             'PDF generator + company_id tenancy'),
        ('audit_logs',            '/api/erp/invoices best-effort insert'),
        ('inventory_stock',       'migration 20260831 (canonical stock)'),
        ('current_inventory',     'compatibility view'),
        ('inventory',             'pos-interface.ts:279 updateInventory'),
        ('inventory_transactions','erp_apply_stock_movement ledger'),
        ('warehouses',            'stock location'),
        ('erp_document_sequences','atomic numbering'),
        ('erp_operation_log',     'idempotency / offline replay'),
        ('hsn_tax_rates',         'tax engine rate lookup'),
        ('hsn_codes',             'HSN master'),
        ('tax_rates',             'tax master'),
        ('state_tax_rules',       'place-of-supply rules'),
        ('seller_details',        'seller state for place of supply'),
        ('profiles',              'auth profile')
) AS t(rel, referenced_by)
ORDER BY t.rel;


-- -----------------------------------------------------------------------------
-- 04. ROW COUNTS — dynamic, so a missing table cannot abort the batch
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_rel TEXT;
    v_count BIGINT;
BEGIN
    FOREACH v_rel IN ARRAY ARRAY[
        'products','erp_products','invoices','invoice_items','invoice_line_items',
        'payments','customers','companies','inventory_stock','current_inventory',
        'inventory','inventory_transactions','warehouses','erp_document_sequences',
        'erp_operation_log','hsn_tax_rates','hsn_codes','tax_rates',
        'state_tax_rules','seller_details','profiles','price_lists',
        'product_prices','volume_discount_tiers','pincode_master'
    ] LOOP
        IF to_regclass('public.' || v_rel) IS NULL THEN
            INSERT INTO diag_out (section, item, detail)
            VALUES ('04 row counts', RPAD(v_rel, 24), 'relation absent');
            CONTINUE;
        END IF;

        EXECUTE format('SELECT COUNT(*) FROM public.%I', v_rel) INTO v_count;

        INSERT INTO diag_out (section, item, detail)
        VALUES ('04 row counts', RPAD(v_rel, 24), v_count || ' rows');
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 05. INVOICES — full column list
--
-- Shows the tenancy column (seller_id vs company_id), whether balance_amount is
-- GENERATED (erp_column_is_generated branches on this), and which of the fields
-- /api/erp/invoices JSON-stuffs into `notes` have real columns: cgst_amount,
-- sgst_amount, igst_amount, round_off, place_of_supply, discount_amount,
-- payment_method, payment_status.
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '05 invoices.columns',
       LPAD(ordinal_position::TEXT, 3, '0') || ' ' || column_name,
       pg_temp.fmt_col(data_type, character_maximum_length, numeric_precision,
                       numeric_scale, is_nullable, is_generated, column_default)
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'invoices'
ORDER BY ordinal_position;

-- 05b. Which of the GST fields exist as real columns rather than notes JSON.
INSERT INTO diag_out (section, item, detail)
SELECT '05b invoices.gst_fields',
       RPAD(c.col, 20) || ' -> ' ||
       CASE WHEN EXISTS (
                SELECT 1 FROM information_schema.columns ic
                 WHERE ic.table_schema='public' AND ic.table_name='invoices'
                   AND ic.column_name = c.col
            ) THEN 'real column' ELSE '** only in notes JSON **' END,
       NULL::TEXT
FROM (VALUES ('cgst_amount'),('sgst_amount'),('igst_amount'),('round_off'),
             ('place_of_supply'),('discount_amount'),('payment_method'),
             ('payment_status'),('billing_address'),('shipping_address'),
             ('terms_conditions'),('invoice_type'),('source_order_id')
) AS c(col)
ORDER BY c.col;


-- -----------------------------------------------------------------------------
-- 06. LINE-ITEM TABLES — column lists for whichever exist
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '06 ' || table_name,
       LPAD(ordinal_position::TEXT, 3, '0') || ' ' || column_name,
       pg_temp.fmt_col(data_type, character_maximum_length, numeric_precision,
                       numeric_scale, is_nullable, is_generated, column_default)
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('invoice_items', 'invoice_line_items')
ORDER BY table_name, ordinal_position;


-- -----------------------------------------------------------------------------
-- 07. INVOICE NUMBERING
--
-- The POS path inserts an invoice with NO invoice_number and reads the value back,
-- so it needs a column default or a BEFORE INSERT trigger. If 07a shows no
-- default and 07b shows no trigger, that path inserts NULL into a NOT NULL column
-- and has never worked against this database.
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '07a number.default',
       column_name,
       'nullable=' || is_nullable || ', default=' || COALESCE(column_default, '<none>')
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'invoices'
  AND column_name = 'invoice_number';

INSERT INTO diag_out (section, item, detail)
SELECT '07b invoices.triggers',
       t.tgname,
       CASE WHEN (t.tgtype::INT & 2) = 2 THEN 'BEFORE ' ELSE 'AFTER ' END
       || p.proname || ' | ' || pg_get_triggerdef(t.oid)
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE n.nspname = 'public' AND c.relname = 'invoices' AND NOT t.tgisinternal
ORDER BY t.tgname;

-- 07c. Constraints on invoices. Per-device offline series depend on knowing
--      whether the uniqueness on invoice_number includes the tenant column.
INSERT INTO diag_out (section, item, detail)
SELECT '07c invoices.constraints',
       CASE con.contype WHEN 'p' THEN 'PK  ' WHEN 'u' THEN 'UNQ '
                        WHEN 'c' THEN 'CHK ' WHEN 'f' THEN 'FK  '
                        ELSE con.contype::TEXT || '   ' END || con.conname,
       pg_get_constraintdef(con.oid)
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'invoices'
ORDER BY con.contype, con.conname;

INSERT INTO diag_out (section, item, detail)
SELECT '07d invoices.indexes', indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'invoices'
ORDER BY indexname;

-- 07e. Existing invoice-number shapes, duplicate check, and sequence state.
--      Dynamic: reads invoices / erp_document_sequences only if present, and
--      discovers the tenant column rather than assuming it.
DO $$
DECLARE
    v_tenant TEXT;
    v_rec RECORD;
    v_dupes BIGINT;
BEGIN
    IF to_regclass('public.invoices') IS NULL THEN
        INSERT INTO diag_out (section, item, detail)
        VALUES ('07e numbering', 'invoices', 'relation absent');
    ELSE
        -- Distinct number shapes already in circulation. Constrains the series
        -- format a per-device scheme can safely adopt.
        FOR v_rec IN EXECUTE $q$
            SELECT regexp_replace(invoice_number, '[0-9]+', 'N', 'g') AS shape,
                   COUNT(*) AS n,
                   MIN(invoice_number) AS example,
                   MIN(created_at)::DATE AS first_seen,
                   MAX(created_at)::DATE AS last_seen
              FROM invoices
             WHERE invoice_number IS NOT NULL
             GROUP BY 1 ORDER BY 2 DESC LIMIT 20
        $q$ LOOP
            INSERT INTO diag_out (section, item, detail)
            VALUES ('07e number shapes',
                    v_rec.shape || '  (x' || v_rec.n || ')',
                    'eg ' || v_rec.example || ' | ' || v_rec.first_seen || ' .. ' || v_rec.last_seen);
        END LOOP;

        -- Has the count(*)-based numbering already collided in production?
        SELECT column_name INTO v_tenant
          FROM information_schema.columns
         WHERE table_schema='public' AND table_name='invoices'
           AND column_name IN ('seller_id','company_id')
         ORDER BY CASE column_name WHEN 'seller_id' THEN 1 ELSE 2 END
         LIMIT 1;

        IF v_tenant IS NULL THEN
            INSERT INTO diag_out (section, item, detail)
            VALUES ('07e duplicates', 'tenant column', 'neither seller_id nor company_id present');
        ELSE
            EXECUTE format($q$
                SELECT COUNT(*) FROM (
                    SELECT %I, invoice_number FROM invoices
                     WHERE invoice_number IS NOT NULL
                     GROUP BY %I, invoice_number HAVING COUNT(*) > 1) d
            $q$, v_tenant, v_tenant) INTO v_dupes;

            INSERT INTO diag_out (section, item, detail)
            VALUES ('07e duplicates',
                    'tenant column = ' || v_tenant,
                    v_dupes || ' duplicate (tenant, invoice_number) pairs');
        END IF;
    END IF;

    -- Sequence allocator state. Expect doc_type='payment' only, since
    -- erp_next_document_number is currently called for nothing else.
    IF to_regclass('public.erp_document_sequences') IS NULL THEN
        INSERT INTO diag_out (section, item, detail)
        VALUES ('07f sequences', 'erp_document_sequences', 'relation absent');
    ELSE
        FOR v_rec IN EXECUTE $q$
            SELECT doc_type, period, COUNT(*) AS sellers, MAX(last_value) AS highest
              FROM erp_document_sequences
             GROUP BY doc_type, period ORDER BY doc_type, period DESC LIMIT 20
        $q$ LOOP
            INSERT INTO diag_out (section, item, detail)
            VALUES ('07f sequences',
                    v_rec.doc_type || ' / ' || v_rec.period,
                    v_rec.sellers || ' sellers, highest last_value=' || v_rec.highest);
        END LOOP;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 08. STOCK — columns, and the constraints an offline sale will violate
--
-- available_quantity must be GENERATED (never written directly). The CHECKs
-- quantity >= 0 and reserved_quantity <= quantity are what erp_apply_stock_movement
-- raises 23514 on, and therefore what the auto-adjustment policy must handle.
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '08 ' || table_name,
       LPAD(ordinal_position::TEXT, 3, '0') || ' ' || column_name,
       pg_temp.fmt_col(data_type, character_maximum_length, numeric_precision,
                       numeric_scale, is_nullable, is_generated, column_default)
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('inventory_stock', 'current_inventory', 'inventory')
ORDER BY table_name, ordinal_position;

INSERT INTO diag_out (section, item, detail)
SELECT '08b stock.constraints',
       c.relname || ' | ' ||
       CASE con.contype WHEN 'p' THEN 'PK  ' WHEN 'u' THEN 'UNQ '
                        WHEN 'c' THEN 'CHK ' WHEN 'f' THEN 'FK  '
                        ELSE con.contype::TEXT END || ' ' || con.conname,
       pg_get_constraintdef(con.oid)
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('inventory_stock', 'inventory_transactions')
ORDER BY c.relname, con.contype, con.conname;

-- 08c. Warehouse coverage. A seller with no warehouse cannot hold stock;
--      erp_ensure_default_warehouse creates a MAIN one on demand.
DO $$
DECLARE v_total BIGINT; v_sellers BIGINT; v_default BIGINT;
BEGIN
    IF to_regclass('public.warehouses') IS NULL THEN
        INSERT INTO diag_out (section, item, detail)
        VALUES ('08c warehouses', 'warehouses', 'relation absent');
        RETURN;
    END IF;
    EXECUTE 'SELECT COUNT(*), COUNT(DISTINCT seller_id), COUNT(*) FILTER (WHERE is_default) FROM warehouses'
      INTO v_total, v_sellers, v_default;
    INSERT INTO diag_out (section, item, detail)
    VALUES ('08c warehouses', 'coverage',
            v_total || ' rows, ' || v_sellers || ' distinct sellers, ' || v_default || ' default');
END;
$$;


-- -----------------------------------------------------------------------------
-- 09. TAX REFERENCE DATA — the offline half of the rate lookup
--
-- tax-calculation-engine.ts reads hsn_tax_rates and state_tax_rules and falls back
-- to a hardcoded 18% when the lookup misses. If these are empty, "resolve tax from
-- the cached HSN table when offline" has nothing to resolve against.
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '09 ' || table_name,
       LPAD(ordinal_position::TEXT, 3, '0') || ' ' || column_name,
       pg_temp.fmt_col(data_type, character_maximum_length, numeric_precision,
                       numeric_scale, is_nullable, is_generated, column_default)
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('hsn_tax_rates', 'hsn_codes', 'tax_rates', 'state_tax_rules')
ORDER BY table_name, ordinal_position;

-- 09b. Seller and customer fields that carry state / GSTIN. Without these every
--      invoice defaults to intrastate CGST+SGST regardless of the engine.
INSERT INTO diag_out (section, item, detail)
SELECT '09b place_of_supply', table_name || '.' || column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('seller_details', 'customers', 'companies', 'warehouses')
  AND (column_name ILIKE '%state%' OR column_name ILIKE '%address%'
       OR column_name ILIKE '%gst%' OR column_name ILIKE '%pin%'
       OR column_name ILIKE '%city%')
ORDER BY table_name, column_name;

-- 09c. How complete is the customer GSTIN data in practice?
DO $$
DECLARE v_total BIGINT; v_with_gst BIGINT;
BEGIN
    IF to_regclass('public.customers') IS NULL THEN
        INSERT INTO diag_out (section, item, detail)
        VALUES ('09c customer data', 'customers', 'relation absent');
        RETURN;
    END IF;

    EXECUTE 'SELECT COUNT(*) FROM customers' INTO v_total;

    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema='public' AND table_name='customers'
                  AND column_name='gst_number') THEN
        EXECUTE $q$SELECT COUNT(*) FROM customers
                    WHERE NULLIF(TRIM(gst_number), '') IS NOT NULL$q$ INTO v_with_gst;
        INSERT INTO diag_out (section, item, detail)
        VALUES ('09c customer data', 'GSTIN coverage',
                v_with_gst || ' of ' || v_total || ' customers have a GSTIN');
    ELSE
        INSERT INTO diag_out (section, item, detail)
        VALUES ('09c customer data', 'GSTIN coverage',
                v_total || ' customers, no gst_number column');
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 10. OFFLINE CACHE SIZING
--
-- What one seller must hold locally. If the busiest seller has a few thousand
-- products, IndexedDB in the browser is comfortable and no desktop app is needed.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_max BIGINT; v_avg NUMERIC; v_sellers BIGINT;
BEGIN
    IF to_regclass('public.products') IS NOT NULL THEN
        EXECUTE $q$
            SELECT COALESCE(MAX(n), 0), COALESCE(ROUND(AVG(n), 1), 0), COUNT(*)
              FROM (SELECT seller_id, COUNT(*) AS n FROM products
                     WHERE seller_id IS NOT NULL GROUP BY seller_id) s
        $q$ INTO v_max, v_avg, v_sellers;
        INSERT INTO diag_out (section, item, detail)
        VALUES ('10 cache sizing', 'products per seller',
                'sellers=' || v_sellers || ', max=' || v_max || ', avg=' || v_avg);
    END IF;

    IF to_regclass('public.inventory_stock') IS NOT NULL THEN
        EXECUTE $q$
            SELECT COALESCE(MAX(n), 0), COALESCE(ROUND(AVG(n), 1), 0), COUNT(*)
              FROM (SELECT seller_id, COUNT(*) AS n FROM inventory_stock
                     GROUP BY seller_id) s
        $q$ INTO v_max, v_avg, v_sellers;
        INSERT INTO diag_out (section, item, detail)
        VALUES ('10 cache sizing', 'inventory_stock per seller',
                'sellers=' || v_sellers || ', max=' || v_max || ', avg=' || v_avg);
    END IF;
END;
$$;

-- 10b. Approximate on-disk size of the cacheable datasets. Catalog-only, safe.
INSERT INTO diag_out (section, item, detail)
SELECT '10b dataset size', c.relname,
       pg_size_pretty(pg_total_relation_size(c.oid))
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname IN ('products','customers','inventory_stock','invoices',
                    'invoice_items','invoice_line_items','payments','hsn_tax_rates')
ORDER BY pg_total_relation_size(c.oid) DESC;


-- -----------------------------------------------------------------------------
-- 11. COMMAND LAYER READINESS
--
-- erp_create_invoice will be built on these. Confirms the exact signatures before
-- anything is written against them.
-- -----------------------------------------------------------------------------
INSERT INTO diag_out (section, item, detail)
SELECT '11 erp functions', p.proname,
       '(' || pg_get_function_identity_arguments(p.oid) || ') RETURNS '
       || pg_get_function_result(p.oid)
       || CASE WHEN p.prosecdef THEN ' [SECURITY DEFINER]' ELSE '' END
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname LIKE 'erp\_%'
ORDER BY p.proname;

-- 11b. Idempotency log usage so far.
DO $$
DECLARE v_rec RECORD;
BEGIN
    IF to_regclass('public.erp_operation_log') IS NULL THEN
        INSERT INTO diag_out (section, item, detail)
        VALUES ('11b operation log', 'erp_operation_log', 'relation absent');
        RETURN;
    END IF;
    FOR v_rec IN EXECUTE $q$
        SELECT operation, COUNT(*) AS n, MAX(created_at) AS latest
          FROM erp_operation_log GROUP BY operation ORDER BY operation
    $q$ LOOP
        INSERT INTO diag_out (section, item, detail)
        VALUES ('11b operation log', v_rec.operation,
                v_rec.n || ' logged requests, latest ' || v_rec.latest);
    END LOOP;
END;
$$;

-- 11c. RLS state on every table an invoice command writes. All should be enabled
--      with at least one policy.
INSERT INTO diag_out (section, item, detail)
SELECT '11c rls', c.relname,
       'rls_enabled=' || c.relrowsecurity
       || ', policies=' || (SELECT COUNT(*) FROM pg_policy pol WHERE pol.polrelid = c.oid)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname IN ('invoices','invoice_items','invoice_line_items','payments',
                    'inventory_stock','inventory_transactions','products',
                    'customers','erp_document_sequences','erp_operation_log')
ORDER BY c.relname;


-- =============================================================================
-- FINAL OUTPUT — the only result grid. Share all of it.
-- =============================================================================
SELECT section, item, detail
FROM diag_out
ORDER BY seq;
