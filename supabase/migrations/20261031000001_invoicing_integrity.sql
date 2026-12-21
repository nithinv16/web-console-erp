-- =============================================================================
-- Invoicing integrity (audit 2026-10-31)
-- =============================================================================
--
-- GENERATED in part: the erp_create_invoice, erp_upsert_customer, erp_create_pos_sale and
-- erp_create_sales_order bodies below are the current definitions copied verbatim from
-- 20260916000004 / 000006 / 000013 with targeted changes marked [20261031].
--
-- 1. Credit notes could never be created: they are stored as negative invoices, which
--    violated invoices_paid_within_total (0 <= -X) and invoices_tax_amounts_non_negative.
--    The constraints now carve out credit notes (which must be non-positive instead).
-- 2. Credit notes were unbounded: lines were not tied to the original invoice, so any
--    product, quantity, price or tax rate could be credited, repeatedly, restocking
--    goods that were never sold. erp_create_credit_note is rewritten: every line names
--    an original invoice line, the quantity is capped at invoiced minus already credited,
--    and the money (net of discount, inclusive pricing, tax split) is the original
--    line's, prorated. The original invoice carries credited_amount, and balance_amount
--    is total - paid - credited.
-- 3. There was no way to cancel an issued invoice without losing its stock movement.
--    New erp_cancel_invoice reverses the stock and frees the number's invoice.
-- 4. erp_record_payment caps at total - paid - credited and refuses credit notes.
-- 5. erp_create_invoice:
--      - discount_percentage must be 0..100 (150 produced negative taxable value and tax);
--      - tax_rate must be a GST rate when the seller is registered;
--      - export and SEZ supplies are always IGST;
--      - place_of_supply must be a two-digit state code;
--      - caller-supplied warehouse / source order must belong to the seller;
--      - the offline path (device-allocated number, automatic stock adjustment) requires
--        the full offline envelope with a plausible time and a number in this device's
--        series, so an online caller cannot fake it to create stock or collide numbers;
--      - the offline shortfall is measured against available (not on-hand) stock and the
--        phantom adjustment is valued at average cost, not the selling price;
--      - stock rows are locked in product order up front (no lock-order deadlocks);
--      - buyer name / GSTIN / address are snapshotted on the invoice.
-- 6. Customer identity: phone numbers are normalised (+91 98765 43210, 098765 43210 and
--    9876543210 are one customer), a phone match no longer overwrites another business's
--    name and GSTIN, and replays return the first result.
-- 7. erp_create_pos_sale checks for a replay BEFORE upserting the customer.
-- 8. Sales orders: discount_percentage must be 0..100.
-- 9. Business dates (CURRENT_DATE, document periods) are evaluated in Asia/Kolkata inside
--    the commands, so a bill raised at 00:30 IST is dated today, not yesterday.
--
-- Requires 20261031000000. Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Columns
-- -----------------------------------------------------------------------------
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS credited_amount NUMERIC(15,2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS buyer_name  TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS buyer_gstin VARCHAR(15);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS reverses_item_id UUID
    REFERENCES invoice_items(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_invoice_items_reverses
    ON invoice_items (reverses_item_id) WHERE reverses_item_id IS NOT NULL;

COMMENT ON COLUMN invoices.credited_amount IS
    'Sum of non-cancelled credit notes against this invoice (positive). Maintained by '
    'erp_create_credit_note / erp_cancel_invoice.';
COMMENT ON COLUMN invoice_items.reverses_item_id IS
    'On a credit-note line, the original invoice line it reverses.';

-- balance_amount := total - paid - credited. Regenerated only when nothing depends on it
-- (a generated column cannot be altered in place).
DO $$
DECLARE
    v_expr TEXT;
    v_deps INT;
BEGIN
    SELECT pg_get_expr(d.adbin, d.adrelid) INTO v_expr
      FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE d.adrelid = 'public.invoices'::regclass AND a.attname = 'balance_amount';

    IF v_expr IS NOT NULL AND v_expr ILIKE '%credited_amount%' THEN
        RETURN; -- already done
    END IF;

    SELECT COUNT(*) INTO v_deps
      FROM pg_depend dep
      JOIN pg_attribute a ON a.attrelid = dep.refobjid AND a.attnum = dep.refobjsubid
     WHERE dep.refobjid = 'public.invoices'::regclass
       AND a.attname = 'balance_amount'
       AND dep.classid = 'pg_rewrite'::regclass;

    IF v_deps > 0 THEN
        RAISE WARNING 'invoices.balance_amount is used by % view(s); left as total - paid. '
                      'Outstanding = balance_amount - credited_amount until those views are rebuilt.', v_deps;
        RETURN;
    END IF;

    ALTER TABLE invoices DROP COLUMN IF EXISTS balance_amount;
    ALTER TABLE invoices ADD COLUMN balance_amount NUMERIC(15,2)
        GENERATED ALWAYS AS (total_amount - paid_amount - credited_amount) STORED;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. Constraints: credit notes are non-positive, invoices non-negative
-- -----------------------------------------------------------------------------
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_paid_within_total;
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_tax_amounts_non_negative;
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_credit_note_shape;
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_credited_within_total;

ALTER TABLE invoices ADD CONSTRAINT invoices_paid_within_total CHECK (
    reverses_invoice_id IS NOT NULL OR paid_amount <= total_amount);

ALTER TABLE invoices ADD CONSTRAINT invoices_credited_within_total CHECK (
    reverses_invoice_id IS NOT NULL
    OR (credited_amount >= 0 AND credited_amount <= total_amount));

ALTER TABLE invoices ADD CONSTRAINT invoices_tax_amounts_non_negative CHECK (
    reverses_invoice_id IS NOT NULL
    OR (COALESCE(cgst_amount,0) >= 0 AND COALESCE(sgst_amount,0) >= 0
        AND COALESCE(igst_amount,0) >= 0 AND COALESCE(cess_amount,0) >= 0));

ALTER TABLE invoices ADD CONSTRAINT invoices_credit_note_shape CHECK (
    reverses_invoice_id IS NULL
    OR (paid_amount = 0 AND credited_amount = 0 AND total_amount <= 0
        AND COALESCE(cgst_amount,0) <= 0 AND COALESCE(sgst_amount,0) <= 0
        AND COALESCE(igst_amount,0) <= 0 AND COALESCE(cess_amount,0) <= 0));


-- -----------------------------------------------------------------------------
-- 2. Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_is_gst_rate(p_rate NUMERIC)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
    SELECT p_rate IN (0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40);
$$;

COMMENT ON FUNCTION erp_is_gst_rate(NUMERIC) IS
    'GST rates (combined CGST+SGST or IGST). 40 is the GST 2.0 demerit rate (Sept 2025); '
    '12 and 28 remain for legacy and specified goods. Cess is separate.';

-- Indian numbers to their 10 national digits; anything else to its digits.
CREATE OR REPLACE FUNCTION erp_normalize_phone(p_phone TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
    SELECT CASE
        WHEN d = '' THEN NULL
        WHEN length(d) = 12 AND left(d, 2) = '91' THEN right(d, 10)
        WHEN length(d) = 11 AND left(d, 1) = '0'  THEN right(d, 10)
        ELSE d
    END
    FROM (SELECT regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g') AS d) s;
$$;

CREATE INDEX IF NOT EXISTS idx_customers_seller_phone_norm
    ON customers (seller_id, erp_normalize_phone(phone_number));

-- Status of an ordinary invoice from its money.
CREATE OR REPLACE FUNCTION erp_settlement_status(
    p_current TEXT, p_total NUMERIC, p_paid NUMERIC, p_credited NUMERIC)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
    SELECT CASE
        WHEN p_current IN ('cancelled', 'draft') THEN p_current
        WHEN COALESCE(p_paid,0) + COALESCE(p_credited,0) >= COALESCE(p_total,0)
             AND COALESCE(p_total,0) > 0 THEN 'paid'
        WHEN COALESCE(p_paid,0) + COALESCE(p_credited,0) > 0 THEN 'partial'
        WHEN p_current IN ('paid', 'partial') THEN 'sent'
        ELSE p_current
    END;
$$;


-- -----------------------------------------------------------------------------
-- 3. erp_record_payment — credit-aware
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_record_payment(
    p_seller_id UUID, p_invoice_id UUID, p_amount NUMERIC, p_payment_method TEXT DEFAULT NULL,
    p_payment_date DATE DEFAULT NULL, p_reference_number TEXT DEFAULT NULL, p_notes TEXT DEFAULT NULL,
    p_created_by UUID DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_invoice        RECORD;
    v_existing       JSONB;
    v_payment_id     UUID;
    v_payment_number TEXT;
    v_total_paid     NUMERIC;
    v_outstanding    NUMERIC;
    v_new_status     TEXT;
    v_result         JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than 0' USING ERRCODE = '22023';
    END IF;

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'record_payment', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.reverses_invoice_id IS NOT NULL THEN
        RAISE EXCEPTION 'A credit note cannot take a payment; record a refund instead'
            USING ERRCODE = '23514';
    END IF;
    IF v_invoice.status = 'cancelled' THEN
        RAISE EXCEPTION 'Cannot record a payment against a cancelled invoice' USING ERRCODE = '23514';
    END IF;

    v_outstanding := COALESCE(v_invoice.total_amount,0) - COALESCE(v_invoice.paid_amount,0)
                     - COALESCE(v_invoice.credited_amount,0);
    IF p_amount > v_outstanding THEN
        RAISE EXCEPTION 'Payment exceeds the outstanding balance (outstanding %, attempted %)',
            v_outstanding, p_amount USING ERRCODE = '23514';
    END IF;

    v_payment_number := erp_next_document_number(p_seller_id, 'payment', 'PAY');

    INSERT INTO payments (
        seller_id, payment_number, payment_type, customer_id, supplier_id,
        invoice_id, amount, payment_method, payment_date, reference_number, notes, status, created_by)
    VALUES (
        p_seller_id, v_payment_number,
        CASE WHEN v_invoice.invoice_type = 'purchase' THEN 'made' ELSE 'received' END,
        v_invoice.customer_id, v_invoice.supplier_id, p_invoice_id, p_amount, p_payment_method,
        COALESCE(p_payment_date, CURRENT_DATE), p_reference_number, p_notes, 'completed', p_created_by)
    RETURNING id INTO v_payment_id;

    SELECT COALESCE(SUM(amount),0) INTO v_total_paid FROM payments
     WHERE invoice_id = p_invoice_id AND seller_id = p_seller_id
       AND COALESCE(status,'completed') <> 'cancelled';

    v_new_status := erp_settlement_status(v_invoice.status, v_invoice.total_amount,
                                          v_total_paid, v_invoice.credited_amount);

    UPDATE invoices SET paid_amount = v_total_paid, status = v_new_status, updated_at = NOW()
     WHERE id = p_invoice_id AND seller_id = p_seller_id;

    v_result := jsonb_build_object(
        'payment_id', v_payment_id, 'payment_number', v_payment_number,
        'invoice_id', p_invoice_id, 'paid_amount', v_total_paid,
        'credited_amount', COALESCE(v_invoice.credited_amount, 0),
        'balance_amount', COALESCE(v_invoice.total_amount,0) - v_total_paid
                          - COALESCE(v_invoice.credited_amount,0),
        'status', v_new_status);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'record_payment', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;


-- -----------------------------------------------------------------------------
-- 4. erp_create_credit_note — bounded by the original invoice
-- -----------------------------------------------------------------------------
-- p_lines: [{ "invoice_item_id": uuid, "quantity": number }, ...]
--          product_id may stand in for invoice_item_id when that product is on exactly
--          one line of the original. Any unit_price / tax_rate in the payload is ignored:
--          a credit note reverses what was CHARGED.
CREATE OR REPLACE FUNCTION erp_create_credit_note(
    p_seller_id    UUID,
    p_invoice_id   UUID,
    p_lines        JSONB,
    p_reason       TEXT    DEFAULT NULL,
    p_credit_date  DATE    DEFAULT NULL,
    p_restock      BOOLEAN DEFAULT TRUE,
    p_warehouse_id UUID    DEFAULT NULL,
    p_created_by   UUID    DEFAULT NULL,
    p_request_id   TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing   JSONB;
    v_invoice    RECORD;
    v_item       RECORD;
    v_elem       JSONB;
    v_item_id    UUID;
    v_product_id UUID;
    v_matches    INT;
    v_cn_id      UUID;
    v_cn_number  TEXT;
    v_date       DATE := COALESCE(p_credit_date, CURRENT_DATE);
    v_warehouse  UUID;
    v_segment    TEXT;
    v_interstate BOOLEAN;
    v_sort       INT := 0;

    v_qty        NUMERIC(14,3);
    v_prev_qty   NUMERIC(14,3);
    v_remaining  NUMERIC(14,3);
    v_ratio      NUMERIC;
    v_full       BOOLEAN;
    v_prev       RECORD;

    v_taxable    NUMERIC(14,2);
    v_cgst       NUMERIC(14,2);
    v_sgst       NUMERIC(14,2);
    v_igst       NUMERIC(14,2);
    v_cess       NUMERIC(14,2);
    v_disc       NUMERIC(14,2);
    v_tax        NUMERIC(14,2);
    v_line       NUMERIC(14,2);

    v_sum_taxable NUMERIC(15,2) := 0;
    v_sum_cgst    NUMERIC(15,2) := 0;
    v_sum_sgst    NUMERIC(15,2) := 0;
    v_sum_igst    NUMERIC(15,2) := 0;
    v_sum_cess    NUMERIC(15,2) := 0;
    v_sum_disc    NUMERIC(15,2) := 0;
    v_total       NUMERIC(15,2);
    v_applied     NUMERIC(15,2);
    v_result      JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_credit_note', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'A credit note needs at least one line' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.reverses_invoice_id IS NOT NULL THEN
        RAISE EXCEPTION '% is itself a credit note', v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF v_invoice.status IN ('cancelled', 'draft') THEN
        RAISE EXCEPTION 'Cannot credit a % invoice', v_invoice.status USING ERRCODE = '23514';
    END IF;

    v_segment := COALESCE(v_invoice.supply_segment, 'b2c') || '_credit';
    v_interstate := COALESCE(v_invoice.igst_amount, 0) > 0;

    v_cn_number := erp_next_document_number(p_seller_id, 'credit_note', 'CN',
                                            to_char(v_date, 'YYYYMMDD'));

    IF p_restock THEN
        IF p_warehouse_id IS NOT NULL THEN
            IF NOT EXISTS (SELECT 1 FROM warehouses
                            WHERE id = p_warehouse_id AND seller_id = p_seller_id) THEN
                RAISE EXCEPTION 'Warehouse % not found for this seller', p_warehouse_id
                    USING ERRCODE = 'P0002';
            END IF;
            v_warehouse := p_warehouse_id;
        ELSE
            v_warehouse := erp_ensure_default_warehouse(p_seller_id);
        END IF;
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id,
        reverses_invoice_id, invoice_date, due_date, status,
        supply_segment, place_of_supply, buyer_name, buyer_gstin, billing_address, created_by,
        notes, subtotal, taxable_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_cn_number, v_invoice.invoice_type, v_invoice.customer_id,
        v_invoice.supplier_id, p_invoice_id, v_date, v_date, 'sent',
        v_segment, v_invoice.place_of_supply, v_invoice.buyer_name, v_invoice.buyer_gstin,
        v_invoice.billing_address, p_created_by,
        'Credit note for ' || v_invoice.invoice_number || COALESCE('. Reason: ' || p_reason, ''),
        0, 0, 0, 0, 0)
    RETURNING id INTO v_cn_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;
        v_item_id    := NULLIF(v_elem ->> 'invoice_item_id', '')::UUID;
        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;

        IF v_item_id IS NULL AND v_product_id IS NOT NULL THEN
            SELECT COUNT(*), MIN(id::TEXT)::UUID INTO v_matches, v_item_id
              FROM invoice_items WHERE invoice_id = p_invoice_id AND product_id = v_product_id;
            IF v_matches = 0 THEN
                RAISE EXCEPTION 'Line %: product % is not on invoice %', v_sort, v_product_id,
                    v_invoice.invoice_number USING ERRCODE = 'P0002';
            ELSIF v_matches > 1 THEN
                RAISE EXCEPTION 'Line %: product % appears on % lines of %; pass invoice_item_id',
                    v_sort, v_product_id, v_matches, v_invoice.invoice_number USING ERRCODE = '22023';
            END IF;
        END IF;

        IF v_item_id IS NULL THEN
            RAISE EXCEPTION 'Line %: invoice_item_id is required', v_sort USING ERRCODE = '22023';
        END IF;

        SELECT * INTO v_item FROM invoice_items
         WHERE id = v_item_id AND invoice_id = p_invoice_id;
        IF v_item IS NULL THEN
            RAISE EXCEPTION 'Line %: % is not a line of invoice %', v_sort, v_item_id,
                v_invoice.invoice_number USING ERRCODE = 'P0002';
        END IF;

        v_qty := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line %: quantity must be greater than 0', v_sort USING ERRCODE = '22023';
        END IF;

        -- What has already been credited against this line (earlier notes, and earlier
        -- lines of this note), excluding cancelled notes.
        SELECT COALESCE(SUM(-ci.quantity), 0)        AS qty,
               COALESCE(SUM(-ci.taxable_amount), 0)  AS taxable,
               COALESCE(SUM(-ci.cgst_amount), 0)     AS cgst,
               COALESCE(SUM(-ci.sgst_amount), 0)     AS sgst,
               COALESCE(SUM(-ci.igst_amount), 0)     AS igst,
               COALESCE(SUM(-COALESCE(ci.cess_amount, 0)), 0) AS cess,
               COALESCE(SUM(-COALESCE(ci.discount_amount, 0)), 0) AS disc
          INTO v_prev
          FROM invoice_items ci
          JOIN invoices cn ON cn.id = ci.invoice_id
         WHERE ci.reverses_item_id = v_item.id AND cn.status <> 'cancelled';

        v_prev_qty  := v_prev.qty;
        v_remaining := v_item.quantity - v_prev_qty;
        IF v_qty > v_remaining THEN
            RAISE EXCEPTION 'Line % (%): only % of % remain creditable, requested %',
                v_sort, v_item.description, v_remaining, v_item.quantity, v_qty
                USING ERRCODE = '23514';
        END IF;

        -- The last unit takes the remainder exactly, so prorating never leaves paise behind.
        v_full  := v_qty = v_remaining;
        v_ratio := v_qty / v_item.quantity;

        IF v_full THEN
            v_taxable := COALESCE(v_item.taxable_amount, 0) - v_prev.taxable;
            v_cgst    := COALESCE(v_item.cgst_amount, 0)    - v_prev.cgst;
            v_sgst    := COALESCE(v_item.sgst_amount, 0)    - v_prev.sgst;
            v_igst    := COALESCE(v_item.igst_amount, 0)    - v_prev.igst;
            v_cess    := COALESCE(v_item.cess_amount, 0)    - v_prev.cess;
            v_disc    := COALESCE(v_item.discount_amount, 0) - v_prev.disc;
        ELSE
            -- Prorate what the customer was CHARGED for the line, then take tax as the
            -- difference: prorating taxable and tax separately drifts by a paisa on
            -- tax-inclusive lines (e.g. half of 169.49 + 30.51 would credit 100.01).
            v_line    := ROUND(COALESCE(v_item.total_amount, 0) * v_ratio, 2);
            v_taxable := ROUND(COALESCE(v_item.taxable_amount, 0) * v_ratio, 2);
            v_cess    := ROUND(COALESCE(v_item.cess_amount, 0)    * v_ratio, 2);
            v_disc    := ROUND(COALESCE(v_item.discount_amount, 0) * v_ratio, 2);
            v_tax     := v_line - v_taxable - v_cess;
            IF COALESCE(v_item.igst_amount, 0) <> 0 THEN
                v_igst := v_tax; v_cgst := 0; v_sgst := 0;
            ELSE
                v_igst := 0;
                v_sgst := ROUND(v_tax / 2.0, 2);
                v_cgst := v_tax - v_sgst;
            END IF;
        END IF;
        v_tax := v_cgst + v_sgst + v_igst;

        INSERT INTO invoice_items (
            invoice_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount,
            cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_amount,
            total_amount, sort_order, tax_rate_source, price_includes_tax, reverses_item_id)
        VALUES (
            v_cn_id, v_item.product_id, v_item.description, v_item.hsn_code, v_item.unit,
            -v_qty, v_item.unit_price, v_item.discount_percentage, -v_disc,
            -v_taxable, v_item.tax_rate, -v_tax,
            v_item.cgst_rate, -v_cgst, v_item.sgst_rate, -v_sgst, v_item.igst_rate, -v_igst, -v_cess,
            -(v_taxable + v_tax + v_cess), v_sort, v_item.tax_rate_source, v_item.price_includes_tax,
            v_item.id);

        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst + v_cgst;
        v_sum_sgst    := v_sum_sgst + v_sgst;
        v_sum_igst    := v_sum_igst + v_igst;
        v_sum_cess    := v_sum_cess + v_cess;
        v_sum_disc    := v_sum_disc + v_disc;

        -- Goods came back (sales) or went back (purchase). Valued at current average cost.
        IF p_restock AND v_item.product_id IS NOT NULL THEN
            PERFORM erp_apply_stock_movement(
                p_seller_id, v_item.product_id, v_warehouse,
                CASE WHEN v_invoice.invoice_type = 'purchase' THEN 'out' ELSE 'in' END,
                v_qty, NULL, 'credit_note', v_cn_id, NULL, NULL,
                'Return on credit note ' || v_cn_number, p_created_by, 0);
        END IF;
    END LOOP;

    v_total := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst + v_sum_cess;

    UPDATE invoices
       SET subtotal        = -v_sum_taxable,
           taxable_amount  = -v_sum_taxable,
           discount_amount = -v_sum_disc,
           cgst_amount     = -v_sum_cgst,
           sgst_amount     = -v_sum_sgst,
           igst_amount     = -v_sum_igst,
           cess_amount     = -v_sum_cess,
           tax_amount      = -(v_sum_cgst + v_sum_sgst + v_sum_igst),
           round_off       = 0,
           total_amount    = -v_total,
           updated_at      = NOW()
     WHERE id = v_cn_id;

    -- The original was rounded to the rupee; a full credit of every line can exceed its
    -- total by that round-off, so the amount applied is capped at what is left.
    v_applied := LEAST(v_total,
                       COALESCE(v_invoice.total_amount, 0) - COALESCE(v_invoice.credited_amount, 0));

    UPDATE invoices
       SET credited_amount = COALESCE(credited_amount, 0) + v_applied,
           status = erp_settlement_status(status, total_amount, paid_amount,
                                          COALESCE(credited_amount, 0) + v_applied),
           updated_at = NOW()
     WHERE id = p_invoice_id;

    v_result := jsonb_build_object(
        'credit_note_id',     v_cn_id,
        'credit_note_number', v_cn_number,
        'reverses_invoice',   p_invoice_id,
        'supply_segment',     v_segment,
        'is_interstate',      v_interstate,
        'taxable_amount',     -v_sum_taxable,
        'tax_amount',         -(v_sum_cgst + v_sum_sgst + v_sum_igst),
        'total_amount',       -v_total,
        'applied_to_invoice', v_applied,
        -- Already paid beyond what is now owed: the customer is due a refund.
        'refund_due',         GREATEST(0, COALESCE(v_invoice.paid_amount, 0)
                                          - (COALESCE(v_invoice.total_amount, 0)
                                             - COALESCE(v_invoice.credited_amount, 0) - v_applied)),
        'restocked',          p_restock);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_credit_note', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;


-- -----------------------------------------------------------------------------
-- 5. erp_cancel_invoice
-- -----------------------------------------------------------------------------
-- Cancels an invoice (or a credit note) that has no payments and no live credit notes,
-- reversing every stock movement it caused. A GST invoice number is never reused; the
-- cancelled row stays for the audit trail.
CREATE OR REPLACE FUNCTION erp_cancel_invoice(
    p_seller_id  UUID,
    p_invoice_id UUID,
    p_reason     TEXT DEFAULT NULL,
    p_created_by UUID DEFAULT NULL,
    p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing  JSONB;
    v_invoice   RECORD;
    v_original  RECORD;
    v_txn       RECORD;
    v_reversed  INT := 0;
    v_result    JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'cancel_invoice', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.status = 'cancelled' THEN
        RAISE EXCEPTION '% is already cancelled', v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF COALESCE(v_invoice.paid_amount, 0) > 0 OR EXISTS (
        SELECT 1 FROM payments WHERE invoice_id = p_invoice_id
           AND COALESCE(status, 'completed') <> 'cancelled') THEN
        RAISE EXCEPTION '% has payments recorded; raise a credit note instead of cancelling',
            v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM invoices WHERE reverses_invoice_id = p_invoice_id
                  AND status <> 'cancelled') THEN
        RAISE EXCEPTION '% has credit notes; cancel those first', v_invoice.invoice_number
            USING ERRCODE = '23514';
    END IF;

    -- Reverse stock: inbound reversals first so an outbound reversal can use them.
    FOR v_txn IN
        SELECT * FROM inventory_transactions
         WHERE seller_id = p_seller_id AND reference_id = p_invoice_id
           AND reference_type IN ('invoice', 'offline_invoice_adjustment', 'credit_note')
         ORDER BY CASE WHEN transaction_type = 'in' THEN 1 ELSE 0 END, product_id
    LOOP
        PERFORM erp_apply_stock_movement(
            p_seller_id, v_txn.product_id, v_txn.warehouse_id,
            CASE WHEN v_txn.transaction_type = 'in' THEN 'out' ELSE 'in' END,
            v_txn.quantity, NULL, 'invoice_cancellation', p_invoice_id, v_txn.batch_number,
            v_txn.expiry_date, 'Reversal on cancelling ' || v_invoice.invoice_number,
            p_created_by, 0);
        v_reversed := v_reversed + 1;
    END LOOP;

    UPDATE invoices
       SET status = 'cancelled',
           cancelled_at = NOW(),
           cancellation_reason = NULLIF(TRIM(COALESCE(p_reason, '')), ''),
           updated_at = NOW()
     WHERE id = p_invoice_id;

    -- Cancelling a credit note gives the credit back to its invoice.
    IF v_invoice.reverses_invoice_id IS NOT NULL THEN
        SELECT * INTO v_original FROM invoices WHERE id = v_invoice.reverses_invoice_id FOR UPDATE;
        UPDATE invoices
           SET credited_amount = GREATEST(0, COALESCE(credited_amount, 0)
                                             - LEAST(-v_invoice.total_amount, COALESCE(credited_amount, 0))),
               updated_at = NOW()
         WHERE id = v_original.id;
        UPDATE invoices
           SET status = erp_settlement_status(status, total_amount, paid_amount, credited_amount)
         WHERE id = v_original.id;
    END IF;

    v_result := jsonb_build_object(
        'invoice_id', p_invoice_id,
        'invoice_number', v_invoice.invoice_number,
        'status', 'cancelled',
        'stock_movements_reversed', v_reversed);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'cancel_invoice', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

-- erp_create_invoice: 20260916000006 + [20261031] patches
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
    v_cust_name       TEXT;
    v_cust_address    JSONB;
    v_available       NUMERIC(14,3);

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
        SELECT c.state_code, c.gst_number, c.business_name, c.address
          INTO v_cust_state, v_cust_gstin, v_cust_name, v_cust_address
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

    -- [20261031] Caller-supplied references must belong to this seller.
    IF p_warehouse_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM warehouses WHERE id = p_warehouse_id AND seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'Warehouse % not found for this seller', p_warehouse_id
            USING ERRCODE = 'P0002';
    END IF;
    IF p_source_order_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM orders WHERE id = p_source_order_id AND seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'Order % not found for this seller', p_source_order_id
            USING ERRCODE = 'P0002';
    END IF;

    -- [20261031] Place of supply is a two-digit GST state code.
    IF p_place_of_supply IS NOT NULL AND p_place_of_supply !~ '^[0-9]{2}$' THEN
        RAISE EXCEPTION 'place_of_supply must be a two-digit GST state code, got %', p_place_of_supply
            USING ERRCODE = '22023';
    END IF;

    -- [20261031] The offline path is a claim the caller makes; hold it to the shape the
    -- offline client really sends. Only an offline bill may (a) carry a device-allocated
    -- number and (b) auto-adjust stock it could not see.
    IF p_invoice_number IS NOT NULL OR p_created_offline_at IS NOT NULL THEN
        IF p_invoice_number IS NULL OR p_created_offline_at IS NULL OR p_device_id IS NULL THEN
            RAISE EXCEPTION 'An offline invoice must carry p_invoice_number, p_device_id and p_created_offline_at'
                USING ERRCODE = '22023';
        END IF;
        IF p_device_id !~ '^[A-Z0-9]{1,32}$' THEN
            RAISE EXCEPTION 'Invalid device id %', p_device_id USING ERRCODE = '22023';
        END IF;
        IF p_invoice_number !~ ('^INV-' || p_device_id || '-[0-9]{8}-[0-9]{4,6}$') THEN
            RAISE EXCEPTION 'Offline invoice number % does not match INV-%-YYYYMMDD-NNNN',
                p_invoice_number, p_device_id USING ERRCODE = '22023';
        END IF;
        IF p_created_offline_at > NOW() + INTERVAL '10 minutes'
           OR p_created_offline_at < NOW() - INTERVAL '90 days' THEN
            RAISE EXCEPTION 'created_offline_at % is not a plausible offline sale time', p_created_offline_at
                USING ERRCODE = '22023';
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

    v_interstate := CASE WHEN v_segment IN ('export', 'sez') THEN TRUE ELSE COALESCE(
        p_is_interstate,
        CASE WHEN v_seller_state IS NULL OR v_pos IS NULL THEN FALSE
             ELSE v_pos <> v_seller_state END) END;

    v_apply_stock := COALESCE(p_apply_stock_movement, p_source_order_id IS NULL);

    IF v_apply_stock AND p_invoice_type = 'sales' THEN
        v_warehouse := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));

        PERFORM 1 FROM inventory_stock s
         WHERE s.seller_id = p_seller_id AND s.warehouse_id = v_warehouse
           AND s.product_id IN (
               SELECT DISTINCT NULLIF(l ->> 'product_id', '')::UUID
                 FROM jsonb_array_elements(p_lines) AS l
                WHERE NULLIF(l ->> 'product_id', '') IS NOT NULL)
         ORDER BY s.product_id
           FOR UPDATE;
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
        buyer_name, buyer_gstin, billing_address,
        subtotal, taxable_amount, discount_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_invoice_number, p_invoice_type, p_customer_id, p_supplier_id, p_source_order_id,
        v_invoice_date, p_due_date, 'draft', p_payment_terms, p_notes,
        v_segment, v_pos, p_payment_method,
        p_device_id, p_created_offline_at, p_created_by,
        v_cust_name, NULLIF(UPPER(TRIM(COALESCE(v_cust_gstin, ''))), ''), v_cust_address,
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
        IF v_disc_pct < 0 OR v_disc_pct > 100 THEN
            RAISE EXCEPTION 'Line %: discount_percentage must be between 0 and 100, got %',
                v_sort, v_disc_pct USING ERRCODE = '22023';
        END IF;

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
        IF v_tax_applicable AND NOT erp_is_gst_rate(v_rate) THEN
            RAISE EXCEPTION 'Line % (%): % is not a GST rate (0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40)',
                v_sort, v_label, v_rate USING ERRCODE = '22023';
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
            SELECT quantity, quantity - COALESCE(reserved_quantity, 0)
              INTO v_on_hand, v_available
              FROM inventory_stock
             WHERE seller_id = p_seller_id AND product_id = v_product_id
               AND warehouse_id = v_warehouse
             FOR UPDATE;

            v_shortfall := v_qty - COALESCE(v_available, 0);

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
                    NULL, 'offline_invoice_adjustment', v_invoice_id, NULL, NULL,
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

-- erp_upsert_customer: 20260916000004 + [20261031] patches
CREATE OR REPLACE FUNCTION erp_upsert_customer(
    p_seller_id     UUID,
    p_customer_id   UUID,
    p_business_name TEXT,
    p_phone_number  TEXT DEFAULT NULL,
    p_owner_name    TEXT DEFAULT NULL,
    p_email         TEXT DEFAULT NULL,
    p_gst_number    TEXT DEFAULT NULL,
    p_state_code    TEXT DEFAULT NULL,
    p_address       JSONB DEFAULT NULL,
    p_customer_type TEXT DEFAULT NULL,
    p_request_id    TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_target_id UUID;
    v_owner     UUID;
    v_phone     TEXT := erp_normalize_phone(p_phone_number);
    v_existing  JSONB;
    v_name      TEXT := NULLIF(TRIM(COALESCE(p_business_name, '')), '');
    v_gstin     TEXT := NULLIF(TRIM(COALESCE(p_gst_number, '')), '');
    v_state     TEXT;
    v_created   BOOLEAN := FALSE;
    v_result    JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    -- [20261031] A replayed request returns its first result instead of re-applying an
    -- old payload over newer edits.
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'upsert_customer', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF p_customer_id IS NULL THEN
        RAISE EXCEPTION 'customer id is required (generate it on the client)'
            USING ERRCODE = '22004';
    END IF;

    IF v_name IS NULL THEN
        RAISE EXCEPTION 'business_name is required' USING ERRCODE = '22004';
    END IF;

    -- customers.phone_number is NOT NULL, so omitting it would store ''. Required
    -- instead: the phone is now the identity key, and a row without one can never be
    -- found or de-duplicated. Bill a customer who will not give details as an
    -- anonymous walk-in (no customer at all) rather than saving a blank record.
    IF v_phone IS NULL THEN
        RAISE EXCEPTION 'phone_number is required to save a customer; bill an anonymous '
                        'walk-in with no customer instead'
            USING ERRCODE = '22004';
    END IF;

    -- A GSTIN encodes its state in the leading two digits. Derived rather than typed
    -- twice, which also avoids tripping customers_gst_state_consistent.
    v_state := COALESCE(
        NULLIF(TRIM(COALESCE(p_state_code, '')), ''),
        CASE WHEN v_gstin ~ '^[0-9]{2}' THEN LEFT(v_gstin, 2) END);

    -- 1. Same phone under this seller? That IS this customer, whatever id the device
    --    generated. This is what stops two offline devices producing duplicates.
    SELECT id INTO v_target_id
      FROM customers
     WHERE seller_id = p_seller_id AND erp_normalize_phone(phone_number) = v_phone
     LIMIT 1;

    -- 2. Otherwise insert under the caller's id.
    IF v_target_id IS NULL THEN
        BEGIN
            INSERT INTO customers (
                id, seller_id, business_name, phone_number, owner_name, email,
                gst_number, state_code, address, customer_type, status)
            VALUES (
                p_customer_id, p_seller_id, v_name, v_phone,
                NULLIF(TRIM(COALESCE(p_owner_name, '')), ''),
                NULLIF(TRIM(COALESCE(p_email, '')), ''),
                v_gstin, v_state, COALESCE(p_address, '{}'::JSONB),
                COALESCE(NULLIF(TRIM(COALESCE(p_customer_type, '')), ''), 'manual'),
                'active');

            v_target_id := p_customer_id;
            v_created := TRUE;
        EXCEPTION WHEN unique_violation THEN
            -- Either a concurrent session just inserted this phone, or the id itself
            -- already exists. Re-resolve by phone; if that finds nothing the collision
            -- was on the primary key, so target that row and treat this as an edit.
            SELECT id INTO v_target_id
              FROM customers
             WHERE seller_id = p_seller_id AND erp_normalize_phone(phone_number) = v_phone
             LIMIT 1;

            IF v_target_id IS NULL THEN
                v_target_id := p_customer_id;
            END IF;
        END;
    END IF;

    -- Ownership is checked explicitly: this function is SECURITY DEFINER, so RLS does
    -- not apply to its own statements and a guessed id would otherwise let a caller
    -- overwrite another seller's customer.
    SELECT seller_id INTO v_owner FROM customers WHERE id = v_target_id;

    IF v_owner IS NULL THEN
        RAISE EXCEPTION 'Customer % could not be created', p_customer_id USING ERRCODE = 'P0002';
    END IF;

    IF v_owner <> p_seller_id THEN
        RAISE EXCEPTION 'Customer % belongs to another seller', v_target_id
            USING ERRCODE = '42501';
    END IF;

    IF NOT v_created THEN
        -- Only fields the caller actually supplied, so a hurried counter edit cannot
        -- blank details captured elsewhere.
        -- [20261031] Matched by PHONE to a different record than the caller meant: fill
        -- gaps only. Two businesses sharing a phone must not overwrite each other's name
        -- and GSTIN. An edit of the caller's own record (same id) applies in full.
        UPDATE customers
           SET business_name = CASE WHEN v_target_id = p_customer_id
                                    THEN COALESCE(v_name, business_name)
                                    ELSE COALESCE(NULLIF(TRIM(business_name), ''), v_name) END,
               phone_number  = CASE WHEN v_target_id = p_customer_id
                                    THEN COALESCE(v_phone, phone_number)
                                    ELSE phone_number END,
               owner_name    = COALESCE(NULLIF(TRIM(COALESCE(p_owner_name,'')),''), owner_name),
               email         = COALESCE(NULLIF(TRIM(COALESCE(p_email,'')),''),      email),
               gst_number    = CASE WHEN v_target_id = p_customer_id
                                    THEN COALESCE(v_gstin, gst_number)
                                    ELSE COALESCE(gst_number, v_gstin) END,
               state_code    = CASE WHEN v_target_id = p_customer_id
                                    THEN COALESCE(v_state, state_code)
                                    ELSE COALESCE(state_code, v_state) END,
               address       = COALESCE(p_address, address),
               updated_at    = NOW()
         WHERE id = v_target_id AND seller_id = p_seller_id;
    END IF;

    SELECT jsonb_build_object(
               'customer_id',       c.id,
               'requested_id',      p_customer_id,
               'resolved_by_phone', c.id <> p_customer_id,
               'business_name',     c.business_name,
               'phone_number',      c.phone_number,
               'gst_number',        c.gst_number,
               'state_code',        c.state_code,
               'created',           v_created)
      INTO v_result
      FROM customers c WHERE c.id = v_target_id;

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'upsert_customer', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

-- erp_create_pos_sale: 20260916000004 + replay-first
CREATE OR REPLACE FUNCTION erp_create_pos_sale(
    p_seller_id          UUID,
    p_lines              JSONB,
    p_customer           JSONB       DEFAULT NULL,
    p_amount_paid        NUMERIC     DEFAULT 0,
    p_payment_method     TEXT        DEFAULT NULL,
    p_warehouse_id       UUID        DEFAULT NULL,
    p_invoice_date       DATE        DEFAULT NULL,
    p_notes              TEXT        DEFAULT NULL,
    p_invoice_number     TEXT        DEFAULT NULL,
    p_device_id          TEXT        DEFAULT NULL,
    p_created_offline_at TIMESTAMPTZ DEFAULT NULL,
    p_created_by         UUID        DEFAULT NULL,
    p_request_id         TEXT        DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_customer_id UUID;
    v_customer    JSONB := NULL;
    v_invoice     JSONB;
    v_existing    JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_invoice', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE,
                                                    'customer', NULL::JSONB);
        END IF;
    END IF;

    IF p_customer IS NOT NULL AND jsonb_typeof(p_customer) = 'object' THEN
        v_customer_id := NULLIF(p_customer ->> 'id', '')::UUID;

        IF v_customer_id IS NULL THEN
            RAISE EXCEPTION 'p_customer must carry an id generated on the client'
                USING ERRCODE = '22004';
        END IF;

        -- Only upsert when details were supplied. Billing an existing customer passes
        -- the id alone and must not overwrite their record.
        IF NULLIF(TRIM(COALESCE(p_customer ->> 'business_name', '')), '') IS NOT NULL THEN
            v_customer := erp_upsert_customer(
                p_seller_id     => p_seller_id,
                p_customer_id   => v_customer_id,
                p_business_name => p_customer ->> 'business_name',
                p_phone_number  => p_customer ->> 'phone_number',
                p_owner_name    => p_customer ->> 'owner_name',
                p_email         => p_customer ->> 'email',
                p_gst_number    => p_customer ->> 'gst_number',
                p_state_code    => p_customer ->> 'state_code',
                p_address       => CASE WHEN jsonb_typeof(p_customer -> 'address') = 'object'
                                        THEN p_customer -> 'address' END,
                -- 'manual' is the column default and therefore known to satisfy any
                -- CHECK on customer_type. Widen that CHECK before using a 'pos' value.
                p_customer_type => COALESCE(p_customer ->> 'customer_type', 'manual'),
                p_request_id    => CASE WHEN p_request_id IS NULL THEN NULL
                                        ELSE p_request_id || ':customer' END);

            -- Use the canonical id. It differs from v_customer_id whenever an existing
            -- customer was matched by phone.
            v_customer_id := (v_customer ->> 'customer_id')::UUID;
        END IF;
    END IF;

    -- Named arguments: erp_create_invoice takes 21 parameters and a positional call
    -- would shift silently if its signature ever changed.
    v_invoice := erp_create_invoice(
        p_seller_id          => p_seller_id,
        p_lines              => p_lines,
        p_customer_id        => v_customer_id,
        p_invoice_type       => 'sales',
        -- NULL so erp_create_invoice derives b2b/b2c from the customer's GSTIN and the
        -- interstate split from the seller's GSTIN state. One place, one rule.
        p_supply_segment     => NULL,
        p_is_interstate      => NULL,
        p_place_of_supply    => NULL,
        p_invoice_date       => p_invoice_date,
        p_notes              => p_notes,
        p_warehouse_id       => p_warehouse_id,
        p_source_order_id    => NULL,
        -- A counter sale has no prior order, so stock moves now.
        p_apply_stock_movement => TRUE,
        p_amount_paid        => p_amount_paid,
        p_payment_method     => p_payment_method,
        p_invoice_number     => p_invoice_number,
        p_device_id          => p_device_id,
        p_created_offline_at => p_created_offline_at,
        p_created_by         => p_created_by,
        p_request_id         => p_request_id);

    RETURN v_invoice || jsonb_build_object('customer', v_customer);
END;
$$;

-- erp_create_sales_order: 20260916000013 + discount bounds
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


-- -----------------------------------------------------------------------------
-- 6. Business dates in IST for every command
-- -----------------------------------------------------------------------------
-- Function-level SET: CURRENT_DATE / NOW()-based periods inside the command evaluate in
-- Asia/Kolkata, without changing the shared database's timezone for the retailer app.
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_create_invoice', 'erp_create_pos_sale', 'erp_create_credit_note',
                             'erp_cancel_invoice', 'erp_record_payment', 'erp_create_sales_order',
                             'erp_next_document_number', 'erp_complete_production',
                             'erp_apply_stock_movement')
    LOOP
        EXECUTE format('ALTER FUNCTION %s SET timezone = %L', v_fn, 'Asia/Kolkata');
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 7. Grants
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_fn RECORD;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT AS sig, p.proname
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_create_invoice', 'erp_create_pos_sale', 'erp_upsert_customer',
                             'erp_create_sales_order', 'erp_create_credit_note', 'erp_cancel_invoice',
                             'erp_record_payment', 'erp_settlement_status', 'erp_normalize_phone',
                             'erp_is_gst_rate')
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn.sig);
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn.sig);
        -- The IMMUTABLE helpers stay executable: erp_normalize_phone backs an index
        -- expression that the customers RLS-filtered queries may use.
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn.sig);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn.sig);
    END LOOP;
END;
$$;

COMMENT ON FUNCTION erp_create_credit_note IS
    'Credit note against an issued invoice. Each line names an original invoice line; '
    'quantity is capped at invoiced minus already credited; amounts are the original '
    'line''s, prorated. Stored as a non-positive invoices row. Idempotent by p_request_id.';
COMMENT ON FUNCTION erp_cancel_invoice IS
    'Cancel an invoice or credit note with no payments and no live credit notes; reverses '
    'its stock movements. Idempotent by p_request_id.';

DO $$
BEGIN
    RAISE NOTICE 'Invoicing integrity applied: credit notes bounded and storable, cancellation '
                 'available, commands validate discounts / GST rates / offline claims, IST dates.';
END;
$$;
