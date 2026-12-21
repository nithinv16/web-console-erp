-- =============================================================================
-- GST-inclusive pricing, and sellers who do not charge GST at all
--
-- Supersedes the erp_create_invoice body from 20260916000005. Signature unchanged, so
-- this is a true CREATE OR REPLACE and no dependent function needs touching.
-- =============================================================================
--
-- PROBLEM 1: PRICES THAT ALREADY CONTAIN TAX
--
-- Retail and wholesale pricing in India is commonly quoted GST-inclusive — the MRP on
-- the pack is what the customer pays. The previous body treated every price as
-- EXCLUSIVE:
--
--     taxable = qty * price - discount
--     tax     = taxable * rate / 100
--
-- For a product priced 118 that already contains 18% GST, that produced
-- taxable 118, tax 21.24, total 139.24 — over-charging the customer on every line and
-- overstating output tax in GSTR-1. The correct treatment back-calculates:
--
--     inclusive = qty * price - discount        (discount applies to the shelf price)
--     taxable   = ROUND(inclusive * 100 / (100 + rate), 2)
--     tax       = inclusive - taxable           (exact by subtraction)
--
-- so 118 becomes taxable 100.00 + tax 18.00, and the line total is still exactly 118 —
-- which is what the customer was quoted.
--
-- Deriving `tax` by subtraction rather than a second ROUND is deliberate: it guarantees
-- taxable + tax = the quoted price to the paisa, with no drift for the customer to
-- query.
--
-- PROBLEM 2: SELLERS WHO DO NOT CHARGE GST
--
-- 15 of 20 seller_details rows have no GSTIN. An unregistered dealer issues a bill of
-- supply and charges no GST at all. The previous body raised 42501 whenever a line
-- carried a rate and the seller had no GSTIN — correct in spirit, but it forced every
-- such seller to set tax_rate = 0 on every product before they could bill anything, and
-- a NULL rate raised a different error.
--
-- Now the seller's registration decides:
--
--   * No GSTIN  -> every line is zero-rated, whatever the product or line says. Nothing
--                  to configure. `tax_applicable` comes back false in the result so the
--                  caller can print BILL OF SUPPLY.
--   * Has GSTIN -> a NULL rate is still an ERROR. Silently zero-rating a taxable supply
--                  is a compliance problem, and this is what catches a half-configured
--                  catalogue.
--
-- Requires: 20260916000005. Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Flags
-- -----------------------------------------------------------------------------
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS tax_inclusive BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN products.tax_inclusive IS
    'TRUE when `price` already contains GST (typical MRP pricing), so tax is '
    'back-calculated out of it rather than added on top. Defaults FALSE, which preserves '
    'the behaviour of every invoice raised before this column existed.';

-- Recorded per line so a reprint or an audit can see how the line was priced. Without it
-- an inclusive line and an exclusive one are indistinguishable after the fact, and the
-- stored taxable/tax values cannot be re-derived from the unit price.
ALTER TABLE invoice_items
    ADD COLUMN IF NOT EXISTS price_includes_tax BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN invoice_items.price_includes_tax IS
    'How this line was priced when issued. TRUE means unit_price contained the tax and '
    'taxable_amount was back-calculated from it.';


-- -----------------------------------------------------------------------------
-- 2. erp_create_invoice
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_create_invoice(
    p_seller_id          UUID,
    p_lines              JSONB,
    p_customer_id        UUID        DEFAULT NULL,
    p_supplier_id        UUID        DEFAULT NULL,
    p_invoice_type       TEXT        DEFAULT 'sales',
    p_supply_segment     TEXT        DEFAULT NULL,
    p_is_interstate      BOOLEAN     DEFAULT NULL,
    p_place_of_supply    TEXT        DEFAULT NULL,
    p_invoice_date       DATE        DEFAULT NULL,
    p_due_date           DATE        DEFAULT NULL,
    p_payment_terms      TEXT        DEFAULT NULL,
    p_notes              TEXT        DEFAULT NULL,
    p_warehouse_id       UUID        DEFAULT NULL,
    p_source_order_id    UUID        DEFAULT NULL,
    p_apply_stock_movement BOOLEAN   DEFAULT NULL,
    p_amount_paid        NUMERIC     DEFAULT 0,
    p_payment_method     TEXT        DEFAULT NULL,
    p_invoice_number     TEXT        DEFAULT NULL,
    p_device_id          TEXT        DEFAULT NULL,
    p_created_offline_at TIMESTAMPTZ DEFAULT NULL,
    p_created_by         UUID        DEFAULT NULL,
    p_request_id         TEXT        DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing        JSONB;
    v_invoice_id      UUID;
    v_invoice_number  TEXT;
    v_doc_type        TEXT;
    v_prefix          TEXT;
    v_period          TEXT;
    v_invoice_date    DATE := COALESCE(p_invoice_date, CURRENT_DATE);
    v_warehouse       UUID;
    v_apply_stock     BOOLEAN;
    v_is_offline      BOOLEAN := p_created_offline_at IS NOT NULL;
    v_segment         TEXT;
    v_pos             TEXT;
    v_seller_state    TEXT;
    v_tax_applicable  BOOLEAN;
    v_interstate      BOOLEAN;
    v_cust_state      TEXT;
    v_cust_gstin      TEXT;

    v_elem            JSONB;
    v_product         RECORD;
    v_product_id      UUID;
    v_is_service      BOOLEAN;
    v_inclusive       BOOLEAN;
    v_sort            INTEGER := 0;

    v_qty             NUMERIC(14,3);
    v_price           NUMERIC(12,2);
    v_disc_pct        NUMERIC(5,2);
    v_gross           NUMERIC(14,2);
    v_disc_amt        NUMERIC(14,2);
    v_net             NUMERIC(14,2);
    v_taxable         NUMERIC(14,2);
    v_rate            NUMERIC(5,2);
    v_rate_source     TEXT;
    v_tax             NUMERIC(14,2);
    v_cgst            NUMERIC(14,2);
    v_sgst            NUMERIC(14,2);
    v_igst            NUMERIC(14,2);
    v_line_total      NUMERIC(14,2);
    v_hsn             TEXT;
    v_unit            TEXT;
    v_label           TEXT;

    v_sum_taxable     NUMERIC(15,2) := 0;
    v_sum_disc        NUMERIC(15,2) := 0;
    v_sum_cgst        NUMERIC(15,2) := 0;
    v_sum_sgst        NUMERIC(15,2) := 0;
    v_sum_igst        NUMERIC(15,2) := 0;
    v_sum_gross       NUMERIC(15,2) := 0;
    v_grand           NUMERIC(15,2);
    v_rounded         NUMERIC(15,2);
    v_round_off       NUMERIC(6,2);

    v_shortfall       NUMERIC(14,3);
    v_on_hand         NUMERIC(14,3);
    v_adjustments     JSONB := '[]'::JSONB;
    v_line_count      INTEGER := 0;
    v_service_count   INTEGER := 0;
    v_incl_count      INTEGER := 0;
    v_status          TEXT;
    v_result          JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_invoice', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'An invoice needs at least one line' USING ERRCODE = '22023';
    END IF;

    IF p_invoice_type NOT IN ('sales','purchase') THEN
        RAISE EXCEPTION 'invoice_type must be sales or purchase, got %', p_invoice_type
            USING ERRCODE = '22023';
    END IF;

    IF p_customer_id IS NOT NULL THEN
        SELECT c.state_code, c.gst_number
          INTO v_cust_state, v_cust_gstin
          FROM customers c
         WHERE c.id = p_customer_id AND c.seller_id = p_seller_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Customer % not found for this seller', p_customer_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    IF p_supplier_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM suppliers
                        WHERE id = p_supplier_id AND seller_id = p_seller_id) THEN
            RAISE EXCEPTION 'Supplier % not found for this seller', p_supplier_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    v_segment := COALESCE(
        p_supply_segment,
        CASE WHEN NULLIF(TRIM(COALESCE(v_cust_gstin, '')), '') IS NOT NULL
             THEN 'b2b' ELSE 'b2c' END);

    IF v_segment NOT IN ('b2b','b2c','export','sez') THEN
        RAISE EXCEPTION 'supply_segment must be b2b, b2c, export or sez, got %', v_segment
            USING ERRCODE = '22023';
    END IF;

    -- A seller with no GSTIN is not registered and charges no GST at all. This single
    -- flag replaces the old per-line 42501: nothing to configure, and the caller learns
    -- from `tax_applicable` in the result that it must print BILL OF SUPPLY.
    v_seller_state   := erp_seller_state_code(p_seller_id);
    v_tax_applicable := v_seller_state IS NOT NULL;

    v_pos := COALESCE(
        p_place_of_supply,
        v_cust_state,
        CASE WHEN v_cust_gstin ~ '^[0-9]{2}' THEN LEFT(v_cust_gstin, 2) END,
        v_seller_state);

    v_interstate := COALESCE(
        p_is_interstate,
        CASE WHEN v_seller_state IS NULL OR v_pos IS NULL THEN FALSE
             ELSE v_pos <> v_seller_state END);

    v_apply_stock := COALESCE(p_apply_stock_movement, p_source_order_id IS NULL);

    IF v_apply_stock AND p_invoice_type = 'sales' THEN
        v_warehouse := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));
    END IF;

    v_doc_type := 'invoice' || COALESCE(':' || p_device_id, '');
    v_prefix   := 'INV' || COALESCE('-' || p_device_id, '');
    v_period   := to_char(v_invoice_date, 'YYYYMMDD');

    IF p_invoice_number IS NOT NULL THEN
        v_invoice_number := p_invoice_number;
        PERFORM erp_reserve_document_number(
            p_seller_id, v_doc_type, v_period,
            COALESCE(NULLIF(regexp_replace(p_invoice_number, '^.*[^0-9]', ''), '')::BIGINT, 0));
    ELSE
        v_invoice_number := erp_next_document_number(p_seller_id, v_doc_type, v_prefix, v_period);
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id, source_order_id,
        invoice_date, due_date, status, payment_terms, notes,
        supply_segment, place_of_supply, payment_method,
        device_id, created_offline_at, created_by,
        subtotal, taxable_amount, discount_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_invoice_number, p_invoice_type, p_customer_id, p_supplier_id, p_source_order_id,
        v_invoice_date, p_due_date, 'draft', p_payment_terms, p_notes,
        v_segment, v_pos, p_payment_method,
        p_device_id, p_created_offline_at, p_created_by,
        0, 0, 0, 0, 0, 0)
    RETURNING id INTO v_invoice_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;

        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;
        v_is_service := v_product_id IS NULL;

        IF v_is_service THEN
            v_label := NULLIF(TRIM(COALESCE(v_elem ->> 'description', '')), '');
            IF v_label IS NULL THEN
                RAISE EXCEPTION
                    'Line %: a line with no product_id must carry a description', v_sort
                    USING ERRCODE = '22023';
            END IF;

            v_hsn  := NULLIF(TRIM(COALESCE(v_elem ->> 'hsn_code', '')), '');
            v_unit := NULLIF(TRIM(COALESCE(v_elem ->> 'unit', '')), '');
            -- A service is quoted at whatever the caller says; there is no shelf price.
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN, FALSE);
            v_service_count := v_service_count + 1;
        ELSE
            SELECT * INTO v_product FROM products
             WHERE id = v_product_id AND seller_id = p_seller_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Line %: product % does not belong to this seller',
                    v_sort, v_product_id USING ERRCODE = 'P0002';
            END IF;

            v_label := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'description', '')), ''),
                                v_product.name);
            v_hsn   := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'hsn_code', '')), ''),
                                v_product.hsn_code);
            v_unit  := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'unit', '')), ''),
                                v_product.unit);
            -- Line override first (an operator may quote ex-tax for a B2B buyer), then
            -- the product's own flag.
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN,
                                    v_product.tax_inclusive, FALSE);
        END IF;

        v_qty      := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        v_price    := COALESCE(NULLIF(v_elem ->> 'unit_price', '')::NUMERIC,
                               CASE WHEN v_is_service THEN NULL ELSE v_product.price END, 0);
        v_disc_pct := COALESCE(NULLIF(v_elem ->> 'discount_percentage', '')::NUMERIC, 0);

        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line % (%): quantity must be greater than 0', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;
        IF v_price < 0 THEN
            RAISE EXCEPTION 'Line % (%): unit_price cannot be negative', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;

        -- Rate resolution.
        IF NOT v_tax_applicable THEN
            -- Unregistered seller: zero-rated regardless of what the catalogue says, and
            -- an inclusive price simply IS the taxable value.
            v_rate := 0;
            v_rate_source := 'manual';
            v_inclusive := FALSE;
        ELSIF NULLIF(v_elem ->> 'tax_rate', '') IS NOT NULL THEN
            v_rate := (v_elem ->> 'tax_rate')::NUMERIC;
            v_rate_source := COALESCE(NULLIF(v_elem ->> 'tax_rate_source', ''), 'manual');
        ELSIF NOT v_is_service AND v_product.tax_rate IS NOT NULL THEN
            v_rate := v_product.tax_rate;
            v_rate_source := 'product';
        ELSIF v_is_service THEN
            RAISE EXCEPTION
                'Line % (%): a service line must carry an explicit tax_rate; there is no '
                'product to read one from.', v_sort, v_label
                USING ERRCODE = '22023';
        ELSE
            -- Registered seller, product with no rate. Refused rather than assumed: a 0
            -- that should have been 18 is indistinguishable from a genuinely exempt line
            -- once the invoice is issued. Set the rate to 0 explicitly for exempt goods.
            RAISE EXCEPTION
                'Line % (%): no GST rate on this product. Set products.tax_rate — use 0 '
                'for an exempt or nil-rated item.', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;

        IF v_rate < 0 THEN
            RAISE EXCEPTION 'Line % (%): tax_rate cannot be negative', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;

        -- Money. `v_net` is the amount after discount; whether it already contains tax is
        -- what v_inclusive decides.
        v_gross    := ROUND(v_qty * v_price, 2);
        v_disc_amt := ROUND(v_gross * v_disc_pct / 100.0, 2);
        v_net      := v_gross - v_disc_amt;

        IF v_inclusive AND v_rate > 0 THEN
            -- Back-calculate. tax by subtraction, so taxable + tax equals the quoted
            -- price exactly and the customer is charged the shelf figure to the paisa.
            v_taxable := ROUND(v_net * 100.0 / (100.0 + v_rate), 2);
            v_tax     := v_net - v_taxable;
            v_incl_count := v_incl_count + 1;
        ELSE
            v_taxable := v_net;
            v_tax     := ROUND(v_taxable * v_rate / 100.0, 2);
        END IF;

        IF v_interstate THEN
            v_igst := v_tax; v_cgst := 0; v_sgst := 0;
        ELSE
            -- Halve, then give the odd paisa to CGST so cgst + sgst = tax exactly.
            v_sgst := ROUND(v_tax / 2.0, 2);
            v_cgst := v_tax - v_sgst;
            v_igst := 0;
        END IF;

        v_line_total := v_taxable + v_tax;

        INSERT INTO invoice_items (
            invoice_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount,
            cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount,
            total_amount, sort_order, tax_rate_source, price_includes_tax)
        VALUES (
            v_invoice_id, v_product_id, v_label, v_hsn, v_unit,
            v_qty, v_price, v_disc_pct, v_disc_amt,
            v_taxable, v_rate, v_tax,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_cgst,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_sgst,
            CASE WHEN v_interstate THEN v_rate ELSE 0 END, v_igst,
            v_line_total, v_sort, v_rate_source, v_inclusive);

        -- subtotal accumulates the TAXABLE value, not the inclusive gross. Mixing the two
        -- would make the header's subtotal + tax disagree with its own total on any
        -- inclusive line.
        v_sum_gross   := v_sum_gross   + v_taxable;
        v_sum_disc    := v_sum_disc    + v_disc_amt;
        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst    + v_cgst;
        v_sum_sgst    := v_sum_sgst    + v_sgst;
        v_sum_igst    := v_sum_igst    + v_igst;
        v_line_count  := v_line_count + 1;

        IF v_apply_stock AND p_invoice_type = 'sales' AND NOT v_is_service THEN
            SELECT quantity INTO v_on_hand FROM inventory_stock
             WHERE seller_id = p_seller_id AND product_id = v_product_id
               AND warehouse_id = v_warehouse
             FOR UPDATE;

            v_shortfall := v_qty - COALESCE(v_on_hand, 0);

            IF v_shortfall > 0 THEN
                IF NOT v_is_offline THEN
                    RAISE EXCEPTION 'Line % (%): only % in stock, invoice needs %',
                        v_sort, v_label, COALESCE(v_on_hand, 0), v_qty
                        USING ERRCODE = '23514';
                END IF;

                -- 'in', NOT 'adjustment': erp_apply_stock_movement treats every type
                -- except 'in' as outbound, so 'adjustment' would subtract the shortfall
                -- and then raise 23514. reference_type is what marks this a variance.
                PERFORM erp_apply_stock_movement(
                    p_seller_id, v_product_id, v_warehouse, 'in', v_shortfall,
                    v_product.price, 'offline_invoice_adjustment', v_invoice_id, NULL, NULL,
                    format('Auto-adjustment: invoice %s raised offline for %s %s, only %s on hand',
                           v_invoice_number, v_qty, COALESCE(v_unit,'units'),
                           COALESCE(v_on_hand, 0)),
                    p_created_by, 0);

                v_adjustments := v_adjustments || jsonb_build_object(
                    'product_id', v_product_id,
                    'product_name', v_label,
                    'shortfall', v_shortfall,
                    'on_hand_before', COALESCE(v_on_hand, 0));
            END IF;

            PERFORM erp_apply_stock_movement(
                p_seller_id, v_product_id, v_warehouse, 'out', v_qty,
                NULL, 'invoice', v_invoice_id, NULL, NULL,
                'Sold on invoice ' || v_invoice_number, p_created_by, 0);
        END IF;
    END LOOP;

    v_grand     := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst;
    v_rounded   := ROUND(v_grand, 0);
    v_round_off := v_rounded - v_grand;

    UPDATE invoices
       SET subtotal        = v_sum_gross,
           taxable_amount  = v_sum_taxable,
           discount_amount = v_sum_disc,
           cgst_amount     = v_sum_cgst,
           sgst_amount     = v_sum_sgst,
           igst_amount     = v_sum_igst,
           tax_amount      = v_sum_cgst + v_sum_sgst + v_sum_igst,
           round_off       = v_round_off,
           total_amount    = v_rounded,
           status          = CASE WHEN p_invoice_type = 'purchase' THEN 'draft' ELSE 'sent' END,
           updated_at      = NOW()
     WHERE id = v_invoice_id AND seller_id = p_seller_id;

    IF COALESCE(p_amount_paid, 0) > 0 THEN
        PERFORM erp_record_payment(
            p_seller_id, v_invoice_id, LEAST(p_amount_paid, v_rounded), p_payment_method,
            v_invoice_date, NULL, 'Collected with invoice ' || v_invoice_number,
            p_created_by,
            CASE WHEN p_request_id IS NULL THEN NULL ELSE p_request_id || ':payment' END);
    END IF;

    SELECT status INTO v_status FROM invoices WHERE id = v_invoice_id;

    v_result := jsonb_build_object(
        'invoice_id',        v_invoice_id,
        'invoice_number',    v_invoice_number,
        'invoice_type',      p_invoice_type,
        'supply_segment',    v_segment,
        'place_of_supply',   v_pos,
        'seller_state_code', v_seller_state,
        -- FALSE means the seller is unregistered: no GST was charged and the document is
        -- a bill of supply, not a tax invoice.
        'tax_applicable',    v_tax_applicable,
        'is_interstate',     v_interstate,
        'line_count',        v_line_count,
        'service_line_count', v_service_count,
        'tax_inclusive_line_count', v_incl_count,
        'taxable_amount',    v_sum_taxable,
        'cgst_amount',       v_sum_cgst,
        'sgst_amount',       v_sum_sgst,
        'igst_amount',       v_sum_igst,
        'round_off',         v_round_off,
        'total_amount',      v_rounded,
        'status',            v_status,
        'stock_applied',     v_apply_stock AND p_invoice_type = 'sales',
        'warehouse_id',      v_warehouse,
        'stock_adjustments', v_adjustments,
        'created_offline',   v_is_offline);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_invoice', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION erp_create_invoice IS
    'Single transactional entry point for invoice creation. Handles GST-inclusive pricing '
    '(tax back-calculated out of the price), service lines (null product_id, no stock '
    'movement), and unregistered sellers (zero-rated bill of supply). Idempotent by '
    'p_request_id.';


-- -----------------------------------------------------------------------------
-- 3. Grants, reapplied so this migration is self-sufficient.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'erp_create_invoice'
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

DO $$
BEGIN
    RAISE NOTICE 'Tax-inclusive pricing ready. products.tax_inclusive defaults FALSE, so '
                 'existing behaviour is unchanged until you flag a product.';
END;
$$;
