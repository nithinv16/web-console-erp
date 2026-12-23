-- Selling prices include GST
--
-- Decided by the seller (23 Dec 2026): catalogue prices are GST-inclusive. The price the
-- retailer app shows is unchanged; on a bill the GST inside the price is worked out from
-- the bracket the seller picks and shown separately:
--     ₹118 at 18%  ->  taxable ₹100.00 + GST ₹18.00 = ₹118.00
--
-- erp_create_invoice already supports this (invoice_items.price_includes_tax, the line's
-- tax_inclusive, else products.tax_inclusive). What this adds:
--   1. products.tax_inclusive = TRUE for every product, and as the default for new ones.
--      All 790 live rows were FALSE, so invoices added GST on top of the price.
--   2. Sales orders: the same rule as invoices (sales_order_items.price_includes_tax), and
--      the invoice converted from an order keeps the order's choice. Before, an order
--      always added GST on top and conversion forced FALSE, so a ₹118 product became a
--      ₹139.24 order and invoice.
--   3. Quotations: lines may send tax_inclusive (quotation_items.price_includes_tax) and
--      conversion to a sales order keeps it. Purchase orders are unchanged (before GST).
--   4. company_settings.prices_include_gst: each seller's default (TRUE), used by the
--      console for new products and as the starting position of the bill switches.
--
-- Function bodies are the LIVE definitions (pg_get_functiondef, 23 Dec 2026) with only the
-- GST lines changed; settings (search_path, TimeZone) and grants are kept.
--
-- Not changed: issued invoices, orders and quotations keep their stored amounts.
--
-- Undo: ALTER TABLE products ALTER COLUMN tax_inclusive SET DEFAULT FALSE;
--       UPDATE products SET tax_inclusive = FALSE;  (and re-apply the previous functions)

BEGIN;

-- 1. Catalogue prices include GST ------------------------------------------------------
UPDATE products SET tax_inclusive = TRUE WHERE tax_inclusive IS DISTINCT FROM TRUE;
ALTER TABLE products ALTER COLUMN tax_inclusive SET DEFAULT TRUE;
COMMENT ON COLUMN products.tax_inclusive IS
    'TRUE when price already contains GST (the catalogue convention and the default). On a '
    'bill the GST is taken out of the price at the chosen rate and shown separately.';

-- 2. Lines remember whether their price contained GST ------------------------------------
ALTER TABLE sales_order_items ADD COLUMN IF NOT EXISTS price_includes_tax BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE quotation_items   ADD COLUMN IF NOT EXISTS price_includes_tax BOOLEAN NOT NULL DEFAULT FALSE;

-- Each seller's own default: new products and new bills start from it. A seller who
-- quotes trade prices "+ GST" turns it off in ERP Settings.
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS prices_include_gst BOOLEAN NOT NULL DEFAULT TRUE;
COMMENT ON COLUMN company_settings.prices_include_gst IS
    'Seller default for new products (products.tax_inclusive) and for the "Prices include GST" '
    'switch on new invoices, sales orders and quotations. Missing row = TRUE.';

-- 3. Sales orders -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_create_sales_order(p_seller_id uuid, p_lines jsonb, p_customer_id uuid DEFAULT NULL::uuid, p_status text DEFAULT 'draft'::text, p_order_date date DEFAULT NULL::date, p_delivery_date date DEFAULT NULL::date, p_reference_number text DEFAULT NULL::text, p_payment_terms text DEFAULT NULL::text, p_notes text DEFAULT NULL::text, p_so_number text DEFAULT NULL::text, p_device_id text DEFAULT NULL::text, p_created_offline_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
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
    v_net             NUMERIC(14,2);
    v_inclusive       BOOLEAN;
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
        IF v_disc_pct < 0 OR v_disc_pct > 100 THEN
            RAISE EXCEPTION 'Line %: discount_percentage must be between 0 and 100, got %',
                v_sort, v_disc_pct USING ERRCODE = '22023';
        END IF;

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

        -- GST-inclusive price: caller's flag, else the product's, else FALSE (free text),
        -- the same rule as erp_create_invoice. An inclusive price already contains the
        -- GST, so it is taken out (taxable = price x 100 / (100 + rate), GST = the rest)
        -- and the line total equals the price.
        v_inclusive := COALESCE(NULLIF(v_elem ->> 'tax_inclusive', '')::BOOLEAN,
                                CASE WHEN v_has_product THEN v_product.tax_inclusive END,
                                FALSE);

        v_gross    := ROUND(v_qty * v_price, 2);
        v_disc_amt := ROUND(v_gross * v_disc_pct / 100.0, 2);
        v_net      := v_gross - v_disc_amt;
        IF v_inclusive AND COALESCE(v_rate, 0) > 0 THEN
            v_taxable := ROUND(v_net * 100.0 / (100.0 + v_rate), 2);
            v_tax     := v_net - v_taxable;
        ELSE
            v_taxable := v_net;
            v_tax     := ROUND(v_taxable * COALESCE(v_rate, 0) / 100.0, 2);
        END IF;
        v_line_total := v_taxable + v_tax;

        INSERT INTO sales_order_items (
            sales_order_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount, total_amount, sort_order,
            price_includes_tax)
        VALUES (
            v_order_id,
            CASE WHEN v_has_product THEN v_product.id END,
            v_desc, v_hsn, v_unit,
            v_qty, v_price, v_disc_pct, v_disc_amt,
            v_taxable, v_rate, v_tax, v_line_total, v_sort,
            v_inclusive);

        v_sum_gross   := v_sum_gross   + v_taxable + v_disc_amt;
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
$function$;

CREATE OR REPLACE FUNCTION public.erp_convert_sales_order_to_invoice(p_seller_id uuid, p_sales_order_id uuid, p_invoice_date date DEFAULT NULL::date, p_due_date date DEFAULT NULL::date, p_warehouse_id uuid DEFAULT NULL::uuid, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing JSONB;
    v_so       RECORD;
    v_lines    JSONB;
    v_invoice  JSONB;
    v_result   JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'convert_sales_order', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    SELECT * INTO v_so FROM sales_orders
     WHERE id = p_sales_order_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_so IS NULL THEN
        RAISE EXCEPTION 'Sales order % not found', p_sales_order_id USING ERRCODE = 'P0002';
    END IF;
    IF v_so.invoice_id IS NOT NULL THEN
        RAISE EXCEPTION 'Sales order % is already invoiced (%)', v_so.so_number,
            (SELECT invoice_number FROM invoices WHERE id = v_so.invoice_id)
            USING ERRCODE = '23505';
    END IF;
    IF v_so.status IN ('draft', 'cancelled') THEN
        RAISE EXCEPTION 'Sales order % is %; confirm it before invoicing', v_so.so_number, v_so.status
            USING ERRCODE = '23514';
    END IF;

    SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'product_id',          i.product_id,
               'description',         i.description,
               'hsn_code',            i.hsn_code,
               'unit',                i.unit,
               'quantity',            i.quantity,
               'unit_price',          i.unit_price,
               'discount_percentage', i.discount_percentage,
               'tax_rate',            i.tax_rate,
               'tax_rate_source',     CASE WHEN i.tax_rate IS NOT NULL THEN 'manual' END,
               'tax_inclusive',       i.price_includes_tax))
           ORDER BY i.sort_order, i.created_at)
      INTO v_lines
      FROM sales_order_items i
     WHERE i.sales_order_id = v_so.id;

    IF v_lines IS NULL OR jsonb_array_length(v_lines) = 0 THEN
        RAISE EXCEPTION 'Sales order % has no lines', v_so.so_number USING ERRCODE = '22023';
    END IF;

    v_invoice := erp_create_invoice(
        p_seller_id            => p_seller_id,
        p_lines                => v_lines,
        p_customer_id          => v_so.customer_id,
        p_invoice_type         => 'sales',
        p_invoice_date         => p_invoice_date,
        p_due_date             => p_due_date,
        p_payment_terms        => v_so.payment_terms,
        p_notes                => 'Against sales order ' || v_so.so_number
                                  || COALESCE(E'\n' || NULLIF(TRIM(v_so.notes), ''), ''),
        p_warehouse_id         => p_warehouse_id,
        -- A sales order reserves nothing and ships nothing, so the invoice moves the stock.
        p_apply_stock_movement => TRUE,
        p_created_by           => p_created_by,
        p_request_id           => CASE WHEN p_request_id IS NULL THEN NULL
                                       ELSE p_request_id || ':invoice' END);

    UPDATE invoices SET source_sales_order_id = v_so.id
     WHERE id = (v_invoice ->> 'invoice_id')::UUID AND seller_id = p_seller_id;

    UPDATE sales_orders
       SET invoice_id = (v_invoice ->> 'invoice_id')::UUID,
           invoiced_at = NOW(),
           updated_at = NOW()
     WHERE id = v_so.id;

    v_result := v_invoice || jsonb_build_object(
        'sales_order_id', v_so.id, 'so_number', v_so.so_number);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'convert_sales_order', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$function$;

-- 4. Quotations ---------------------------------------------------------------------------
-- The return type gains price_includes_tax, so the function is dropped and recreated.
-- erp_save_purchase_order selects named columns and is unaffected.
DROP FUNCTION IF EXISTS public.erp_resolve_lines(uuid, jsonb);
CREATE OR REPLACE FUNCTION public.erp_resolve_lines(p_seller_id uuid, p_lines jsonb)
 RETURNS TABLE(product_id uuid, description text, unit text, quantity numeric, unit_price numeric, discount_percentage numeric, tax_rate numeric, taxable_amount numeric, tax_amount numeric, total_amount numeric, sort_order integer, price_includes_tax boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_line JSONB;
    v_idx INT := 0;
    -- Scalars, not a RECORD: a free-text line has no product, and reading a field of an
    -- unassigned RECORD raises.
    v_pname TEXT;
    v_punit TEXT;
    v_pprice NUMERIC;
    v_prate NUMERIC;
    v_pid UUID;
    v_qty NUMERIC;
    v_price NUMERIC;
    v_disc NUMERIC;
    v_rate NUMERIC;
    v_gross NUMERIC;
    v_net NUMERIC;
    v_incl BOOLEAN;
BEGIN
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'At least one line is required' USING ERRCODE = '22023';
    END IF;
    FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        v_idx := v_idx + 1;
        v_pid := NULLIF(v_line->>'product_id', '')::UUID;
        v_pname := NULL; v_punit := NULL; v_pprice := NULL; v_prate := NULL;
        IF v_pid IS NOT NULL THEN
            SELECT p.name, p.unit, p.price, p.tax_rate INTO v_pname, v_punit, v_pprice, v_prate
              FROM products p WHERE p.id = v_pid AND p.seller_id = p_seller_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Line %: product % is not one of your products', v_idx, v_pid
                    USING ERRCODE = '42501';
            END IF;
        END IF;
        v_qty := (v_line->>'quantity')::NUMERIC;
        IF v_qty IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'Line %: quantity must be greater than 0', v_idx USING ERRCODE = '22023';
        END IF;
        v_price := COALESCE(NULLIF(v_line->>'unit_price', '')::NUMERIC, v_pprice);
        IF v_price IS NULL OR v_price < 0 THEN
            RAISE EXCEPTION 'Line %: price is required', v_idx USING ERRCODE = '22023';
        END IF;
        v_disc := COALESCE(NULLIF(v_line->>'discount_percentage', '')::NUMERIC, 0);
        IF v_disc < 0 OR v_disc > 100 THEN
            RAISE EXCEPTION 'Line %: discount must be between 0 and 100', v_idx USING ERRCODE = '22023';
        END IF;
        v_rate := COALESCE(NULLIF(v_line->>'tax_rate', '')::NUMERIC, v_prate, 0);
        IF v_rate < 0 OR v_rate > 100 THEN
            RAISE EXCEPTION 'Line %: tax rate must be between 0 and 100', v_idx USING ERRCODE = '22023';
        END IF;
        v_gross := ROUND(v_qty * v_price, 2);
        product_id := v_pid;
        description := COALESCE(NULLIF(TRIM(v_line->>'description'), ''), v_pname);
        IF description IS NULL THEN
            RAISE EXCEPTION 'Line %: description is required', v_idx USING ERRCODE = '22023';
        END IF;
        unit := COALESCE(NULLIF(TRIM(v_line->>'unit'), ''), v_punit);
        quantity := v_qty;
        unit_price := v_price;
        discount_percentage := v_disc;
        tax_rate := v_rate;
        -- tax_inclusive is only ever sent by quotations; purchase orders stay before GST.
        v_incl := COALESCE(NULLIF(v_line->>'tax_inclusive', '')::BOOLEAN, FALSE);
        v_net := ROUND(v_gross * (1 - v_disc / 100), 2);
        IF v_incl AND v_rate > 0 THEN
            taxable_amount := ROUND(v_net * 100 / (100 + v_rate), 2);
            tax_amount := v_net - taxable_amount;
        ELSE
            taxable_amount := v_net;
            tax_amount := ROUND(taxable_amount * v_rate / 100, 2);
        END IF;
        total_amount := taxable_amount + tax_amount;
        price_includes_tax := v_incl;
        sort_order := v_idx;
        RETURN NEXT;
    END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.erp_resolve_lines(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.erp_resolve_lines(uuid, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.erp_save_quotation(p_seller_id uuid, p_lines jsonb, p_quotation_id uuid DEFAULT NULL::uuid, p_customer_id uuid DEFAULT NULL::uuid, p_quotation_date date DEFAULT NULL::date, p_valid_until date DEFAULT NULL::date, p_notes text DEFAULT NULL::text, p_terms text DEFAULT NULL::text, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing JSONB;
    v_id UUID := p_quotation_id;
    v_number TEXT;
    v_status TEXT;
    v_date DATE := COALESCE(p_quotation_date, CURRENT_DATE);
    v_valid DATE;
    v_days INT;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'save_quotation', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');

    SELECT COALESCE(cs.quotation_valid_days, 15) INTO v_days FROM company_settings cs WHERE cs.seller_id = p_seller_id;
    v_valid := COALESCE(p_valid_until, v_date + COALESCE(v_days, 15));

    IF v_id IS NULL THEN
        v_number := erp_next_document_number(p_seller_id, 'quotation', 'QT', erp_financial_year_label(v_date));
        INSERT INTO quotations (seller_id, quotation_number, customer_id, quotation_date, valid_until,
                                notes, terms_conditions, created_by)
        VALUES (p_seller_id, v_number, p_customer_id, v_date, v_valid, p_notes, p_terms, p_created_by)
        RETURNING id INTO v_id;
    ELSE
        SELECT status, quotation_number INTO v_status, v_number
          FROM quotations WHERE id = v_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Quotation % not found', v_id USING ERRCODE = 'P0002'; END IF;
        IF v_status <> 'draft' THEN
            RAISE EXCEPTION 'Only draft quotations can be edited (this one is %)', v_status USING ERRCODE = '42501';
        END IF;
        UPDATE quotations SET customer_id = p_customer_id, quotation_date = v_date, valid_until = v_valid,
               notes = p_notes, terms_conditions = p_terms
         WHERE id = v_id;
        DELETE FROM quotation_items WHERE quotation_id = v_id;
    END IF;

    INSERT INTO quotation_items (quotation_id, product_id, description, unit, quantity, unit_price,
                                 discount_percentage, tax_rate, taxable_amount, tax_amount, total_amount, sort_order,
                                 price_includes_tax)
    SELECT v_id, l.product_id, l.description, l.unit, l.quantity, l.unit_price, l.discount_percentage,
           l.tax_rate, l.taxable_amount, l.tax_amount, l.total_amount, l.sort_order, l.price_includes_tax
      FROM erp_resolve_lines(p_seller_id, p_lines) l;

    UPDATE quotations q SET
        -- Discount = gross - amount after discount. For an inclusive line the amount after
        -- discount is the line total (it contains the GST), not the taxable value.
        subtotal        = t.taxable + t.disc,
        discount_amount = t.disc,
        tax_amount      = t.tax,
        total_amount    = t.taxable + t.tax
      FROM (SELECT COALESCE(SUM(ROUND(quantity * unit_price, 2)
                                - CASE WHEN price_includes_tax THEN total_amount ELSE taxable_amount END), 0) disc,
                   COALESCE(SUM(taxable_amount), 0) taxable, COALESCE(SUM(tax_amount), 0) tax
              FROM quotation_items WHERE quotation_id = v_id) t
     WHERE q.id = v_id;

    SELECT jsonb_build_object('quotation_id', q.id, 'quotation_number', q.quotation_number,
                              'total_amount', q.total_amount)
      INTO v_result FROM quotations q WHERE q.id = v_id;
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'save_quotation', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.erp_convert_quotation_to_sales_order(p_seller_id uuid, p_quotation_id uuid, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_q RECORD;
    v_lines JSONB;
    v_so JSONB;
    v_so_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO v_q FROM quotations WHERE id = p_quotation_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Quotation % not found', p_quotation_id USING ERRCODE = 'P0002'; END IF;
    IF v_q.sales_order_id IS NOT NULL THEN
        RETURN jsonb_build_object('sales_order_id', v_q.sales_order_id, 'already_converted', TRUE);
    END IF;
    IF v_q.status NOT IN ('sent', 'accepted', 'draft') THEN
        RAISE EXCEPTION 'A % quotation cannot be converted', v_q.status USING ERRCODE = '42501';
    END IF;
    SELECT jsonb_agg(jsonb_build_object(
               'product_id', product_id, 'description', description, 'unit', unit,
               'quantity', quantity, 'unit_price', unit_price,
               'discount_percentage', discount_percentage, 'tax_rate', tax_rate,
               'tax_inclusive', price_includes_tax)
             ORDER BY sort_order)
      INTO v_lines FROM quotation_items WHERE quotation_id = p_quotation_id;
    v_so := erp_create_sales_order(
        p_seller_id => p_seller_id, p_lines => v_lines, p_customer_id => v_q.customer_id,
        p_status => 'confirmed', p_reference_number => v_q.quotation_number,
        p_notes => 'From quotation ' || v_q.quotation_number, p_created_by => p_created_by,
        p_request_id => COALESCE(p_request_id, 'quotation:' || p_quotation_id::TEXT));
    v_so_id := (v_so->>'sales_order_id')::UUID;
    UPDATE quotations SET status = 'converted', sales_order_id = v_so_id WHERE id = p_quotation_id;
    RETURN v_so || jsonb_build_object('quotation_id', p_quotation_id);
END;
$function$;

COMMIT;
