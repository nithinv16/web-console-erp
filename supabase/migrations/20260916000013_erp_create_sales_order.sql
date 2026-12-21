-- =============================================================================
-- erp_create_sales_order — one transactional, idempotent, offline-replayable command
-- =============================================================================
--
-- The single entry point for creating a sales order, mirroring erp_create_invoice
-- (20260916000002) but deliberately simpler: a sales order is a pre-invoice
-- commitment, so this command does NOT move stock, does NOT compute a GST
-- CGST/SGST/IGST split, and does NOT take payment. It writes the header and the
-- lines in ONE transaction and is replayable by request_id so a queued offline
-- order can be flushed more than once without duplicating.
--
-- WHY A COMMAND AND NOT PLAIN INSERTS
--
--   The screen that replaced its stubbed save could otherwise write the header,
--   then the lines, as separate statements — the same non-transactional pattern
--   that left orphaned invoices before erp_create_invoice existed. A failure
--   between the two would leave a header with no lines. One function, one
--   transaction, no partial orders.
--
-- TAX AT THE ORDER STAGE
--
--   A line's tax_rate is used only to show an indicative order value. If the caller
--   supplies a rate it is used; otherwise products.tax_rate; otherwise the line is
--   simply untaxed (tax_amount 0). Unlike erp_create_invoice this does NOT raise on
--   a missing rate and does NOT block an unregistered seller, because a sales order
--   is not a GST document — the tax invoice raised later from this order is, and
--   erp_create_invoice enforces all of that at that point.
--
-- NUMBERING
--
--   Online: p_so_number is NULL and the number is allocated atomically by
--   erp_next_document_number with doc_type 'sales_order', prefix 'SO'.
--
--   Offline: the device allocates 'SO-<device>-<YYYYMMDD>-<NNNN>' itself and passes
--   it in; each device gets its own series (doc_type 'sales_order:<device>'), and
--   erp_reserve_document_number advances the server counter past it on sync so a
--   number already shown to a customer is never reissued. Identical mechanism to
--   invoices.
--
-- Requires: 20260916000012 (sales_orders + sales_order_items) and the shared helpers
-- in 20260901000000. Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Guard
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF to_regclass('public.sales_orders') IS NULL THEN
        v_missing := array_append(v_missing, 'sales_orders (20260916000012)');
    END IF;
    IF to_regclass('public.sales_order_items') IS NULL THEN
        v_missing := array_append(v_missing, 'sales_order_items (20260916000012)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                    WHERE n.nspname='public' AND p.proname='erp_assert_seller_owner') THEN
        v_missing := array_append(v_missing, 'erp_assert_seller_owner (20260901000000)');
    END IF;
    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'Prerequisites not met: %', array_to_string(v_missing, ', ');
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. erp_create_sales_order
--
-- p_lines is a JSONB array. Per element:
--   product_id           UUID     optional (NULL for a free-text / service line)
--   quantity             NUMERIC  required, > 0
--   unit_price           NUMERIC  optional, else products.price, else 0
--   description          TEXT     optional, defaults to the product name
--   discount_percentage  NUMERIC  optional, default 0
--   tax_rate             NUMERIC  optional (indicative), else products.tax_rate, else untaxed
--   hsn_code             TEXT     optional, else products.hsn_code
--   unit                 TEXT     optional, else products.unit
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_create_sales_order(
    p_seller_id          UUID,
    p_lines              JSONB,
    p_customer_id        UUID        DEFAULT NULL,
    p_status             TEXT        DEFAULT 'draft',
    p_order_date         DATE        DEFAULT NULL,
    p_delivery_date      DATE        DEFAULT NULL,
    p_reference_number   TEXT        DEFAULT NULL,
    p_payment_terms      TEXT        DEFAULT NULL,
    p_notes              TEXT        DEFAULT NULL,
    p_so_number          TEXT        DEFAULT NULL,
    p_device_id          TEXT        DEFAULT NULL,
    p_created_offline_at TIMESTAMPTZ DEFAULT NULL,
    p_created_by         UUID        DEFAULT NULL,
    p_request_id         TEXT        DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing        JSONB;
    v_order_id        UUID;
    v_so_number       TEXT;
    v_doc_type        TEXT;
    v_prefix          TEXT;
    v_period          TEXT;
    v_order_date      DATE := COALESCE(p_order_date, CURRENT_DATE);
    v_status          TEXT := COALESCE(NULLIF(TRIM(p_status), ''), 'draft');

    v_elem            JSONB;
    v_product         RECORD;
    v_has_product     BOOLEAN;
    v_sort            INTEGER := 0;

    v_qty             NUMERIC(14,3);
    v_price           NUMERIC(12,2);
    v_disc_pct        NUMERIC(5,2);
    v_gross           NUMERIC(14,2);
    v_disc_amt        NUMERIC(14,2);
    v_taxable         NUMERIC(14,2);
    v_rate            NUMERIC(5,2);
    v_tax             NUMERIC(14,2);
    v_line_total      NUMERIC(14,2);
    v_desc            TEXT;
    v_hsn             TEXT;
    v_unit            TEXT;

    v_sum_gross       NUMERIC(15,2) := 0;
    v_sum_disc        NUMERIC(15,2) := 0;
    v_sum_taxable     NUMERIC(15,2) := 0;
    v_sum_tax         NUMERIC(15,2) := 0;
    v_grand           NUMERIC(15,2);
    v_line_count      INTEGER := 0;
    v_result          JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    -- 1a. Idempotent replay, before any write.
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_sales_order', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    -- 1b. Validate the envelope.
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'A sales order needs at least one line' USING ERRCODE = '22023';
    END IF;

    IF v_status NOT IN ('draft','confirmed','processing','shipped','delivered','cancelled') THEN
        RAISE EXCEPTION 'status must be one of draft/confirmed/processing/shipped/delivered/cancelled, got %',
            v_status USING ERRCODE = '22023';
    END IF;

    -- 1c. Customer must belong to this seller. Tenancy enforced here as well as by
    --     RLS because this function is SECURITY DEFINER.
    IF p_customer_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM customers
                        WHERE id = p_customer_id AND seller_id = p_seller_id) THEN
            RAISE EXCEPTION 'Customer % not found for this seller', p_customer_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    -- 1d. Order number. Each device gets its own series so two offline machines
    --     cannot collide (same mechanism as invoices).
    v_doc_type := 'sales_order' || COALESCE(':' || p_device_id, '');
    v_prefix   := 'SO' || COALESCE('-' || p_device_id, '');
    v_period   := to_char(v_order_date, 'YYYYMMDD');

    IF p_so_number IS NOT NULL THEN
        v_so_number := p_so_number;
        PERFORM erp_reserve_document_number(
            p_seller_id, v_doc_type, v_period,
            COALESCE(NULLIF(regexp_replace(p_so_number, '^.*[^0-9]', ''), '')::BIGINT, 0));
    ELSE
        v_so_number := erp_next_document_number(p_seller_id, v_doc_type, v_prefix, v_period);
    END IF;

    -- 1e. Header, with zero totals; filled after the line loop.
    INSERT INTO sales_orders (
        seller_id, customer_id, so_number, reference_number,
        order_date, delivery_date, status, payment_terms, notes,
        device_id, created_offline_at, created_by,
        subtotal, discount_amount, tax_amount, total_amount)
    VALUES (
        p_seller_id, p_customer_id, v_so_number, p_reference_number,
        v_order_date, p_delivery_date, v_status, p_payment_terms, p_notes,
        p_device_id, p_created_offline_at, p_created_by,
        0, 0, 0, 0)
    RETURNING id INTO v_order_id;

    -- 1f. Lines.
    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;

        -- product_id is optional. When present it must belong to the seller and its
        -- catalogue values fill any gaps; when absent the line is free-text and needs
        -- an explicit description and price.
        v_has_product := NULLIF(v_elem ->> 'product_id', '') IS NOT NULL;

        IF v_has_product THEN
            SELECT * INTO v_product FROM products
             WHERE id = (v_elem ->> 'product_id')::UUID AND seller_id = p_seller_id;
            IF v_product IS NULL THEN
                RAISE EXCEPTION 'Line %: product % does not belong to this seller',
                    v_sort, v_elem ->> 'product_id' USING ERRCODE = 'P0002';
            END IF;
        END IF;

        v_qty      := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        v_price    := COALESCE(
                        NULLIF(v_elem ->> 'unit_price', '')::NUMERIC,
                        CASE WHEN v_has_product THEN v_product.price END,
                        0);
        v_disc_pct := COALESCE(NULLIF(v_elem ->> 'discount_percentage', '')::NUMERIC, 0);

        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line %: quantity must be greater than 0', v_sort
                USING ERRCODE = '22023';
        END IF;
        IF v_price < 0 THEN
            RAISE EXCEPTION 'Line %: unit_price cannot be negative', v_sort
                USING ERRCODE = '22023';
        END IF;

        v_desc := COALESCE(
                    NULLIF(v_elem ->> 'description', ''),
                    CASE WHEN v_has_product THEN v_product.name END);

        IF v_desc IS NULL OR v_desc = '' THEN
            RAISE EXCEPTION 'Line %: a free-text line needs a description', v_sort
                USING ERRCODE = '22023';
        END IF;

        -- Indicative tax only: caller rate, else product rate, else untaxed. No
        -- fallback rate and no split — the invoice is the GST document.
        v_rate := COALESCE(
                    NULLIF(v_elem ->> 'tax_rate', '')::NUMERIC,
                    CASE WHEN v_has_product THEN v_product.tax_rate END);

        IF v_rate IS NOT NULL AND v_rate < 0 THEN
            RAISE EXCEPTION 'Line %: tax_rate cannot be negative', v_sort
                USING ERRCODE = '22023';
        END IF;

        v_hsn  := COALESCE(NULLIF(v_elem ->> 'hsn_code', ''),
                           CASE WHEN v_has_product THEN v_product.hsn_code END);
        v_unit := COALESCE(NULLIF(v_elem ->> 'unit', ''),
                           CASE WHEN v_has_product THEN v_product.unit END);

        v_gross    := ROUND(v_qty * v_price, 2);
        v_disc_amt := ROUND(v_gross * v_disc_pct / 100.0, 2);
        v_taxable  := v_gross - v_disc_amt;
        v_tax      := ROUND(v_taxable * COALESCE(v_rate, 0) / 100.0, 2);
        v_line_total := v_taxable + v_tax;

        INSERT INTO sales_order_items (
            sales_order_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount, total_amount, sort_order)
        VALUES (
            v_order_id,
            CASE WHEN v_has_product THEN v_product.id END,
            v_desc, v_hsn, v_unit,
            v_qty, v_price, v_disc_pct, v_disc_amt,
            v_taxable, v_rate, v_tax, v_line_total, v_sort);

        v_sum_gross   := v_sum_gross   + v_gross;
        v_sum_disc    := v_sum_disc    + v_disc_amt;
        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_tax     := v_sum_tax     + v_tax;
        v_line_count  := v_line_count + 1;
    END LOOP;

    -- 1g. Header totals. total_amount is taxable + indicative tax, rounded to rupee.
    v_grand := ROUND(v_sum_taxable + v_sum_tax, 0);

    UPDATE sales_orders
       SET subtotal        = v_sum_gross,
           discount_amount = v_sum_disc,
           tax_amount      = v_sum_tax,
           total_amount    = v_grand,
           updated_at      = NOW()
     WHERE id = v_order_id AND seller_id = p_seller_id;

    v_result := jsonb_build_object(
        'sales_order_id',  v_order_id,
        'so_number',       v_so_number,
        'status',          v_status,
        'order_date',      v_order_date,
        'delivery_date',   p_delivery_date,
        'customer_id',     p_customer_id,
        'line_count',      v_line_count,
        'subtotal',        v_sum_gross,
        'discount_amount', v_sum_disc,
        'tax_amount',      v_sum_tax,
        'total_amount',    v_grand,
        'created_offline', p_created_offline_at IS NOT NULL);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_sales_order', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION erp_create_sales_order IS
    'Single transactional entry point for sales-order creation. Header + lines in one '
    'transaction, idempotent by p_request_id for offline replay. Does not move stock, '
    'split GST, or take payment — a sales order is a pre-invoice document; the tax '
    'invoice raised later from it (invoices.source_order_id) is the GST document.';


-- -----------------------------------------------------------------------------
-- 2. Grants — same policy as erp_create_invoice.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'erp_create_sales_order'
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn); END IF;
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 3. Summary
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                WHERE n.nspname='public' AND p.proname='erp_create_sales_order') THEN
        RAISE NOTICE 'erp_create_sales_order installed.';
    ELSE
        RAISE WARNING 'erp_create_sales_order did not install';
    END IF;
END;
$$;
