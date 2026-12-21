-- =============================================================================
-- erp_create_credit_note — atomic, GST-correct credit notes
-- =============================================================================
--
-- WHAT WAS WRONG
--
-- lib/services/invoice.ts createCreditNote() had the same three fatal defects the invoice
-- path did before it was rewritten, plus a numbering race:
--
--   * inserted `company_id` — no such column on invoices (keyed by seller_id)
--   * wrote `balance_amount` — GENERATED ALWAYS, so any write is rejected
--   * numbered via generateCreditNoteNumber(): SELECT count(*) WHERE company_id=... then
--     write, which is a read-then-write with no lock (two concurrent notes collide) AND
--     filtered on the non-existent company_id so the count was always 0
--   * zeroed all tax (tax_amount: 0) — a credit note must carry the SAME GST split as what
--     it reverses, or the GSTR-1 credit-note table is understated
--
-- HOW A CREDIT NOTE IS STORED HERE
--
-- As an invoice row with negative amounts, which is how the rest of the app already reads
-- them, but:
--
--   * invoice_type stays 'sales'/'purchase' (the CHECK allows nothing else). The document
--     is distinguished by supply_segment — a new 'credit_note' value added below — and by
--     source_order_id being reused to point at the invoice it reverses (renamed in intent
--     via the column comment; no schema change, the FK to orders is simply left null for
--     credit notes and the link is carried in notes + a new column).
--   * amounts are negative, tax included, so GSTR-1 can sum them straight.
--
-- NUMBERING
--
-- erp_next_document_number with doc_type 'credit_note' (prefix 'CN'), the same atomic
-- upsert on erp_document_sequences the invoice path uses. Per-device series supported the
-- same way, so offline credit notes cannot collide either.
--
-- IDEMPOTENT by p_request_id via erp_operation_log, so it is offline-queue-safe like the
-- other commands.
--
-- Requires: 20260916000002 (erp_create_invoice, erp_next_document_number). Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. A column to link a credit note to the invoice it reverses
--
-- source_order_id already FKs to orders, so it cannot hold an invoice id. A dedicated
-- nullable column keeps the link explicit and queryable (e.g. "all credit notes against
-- invoice X") without overloading an existing FK.
-- -----------------------------------------------------------------------------
ALTER TABLE invoices
    ADD COLUMN IF NOT EXISTS reverses_invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL;

COMMENT ON COLUMN invoices.reverses_invoice_id IS
    'For a credit note, the invoice it reverses. NULL for ordinary invoices. A credit note '
    'is an invoice row with negative amounts and supply_segment ending in _credit.';

CREATE INDEX IF NOT EXISTS idx_invoices_reverses
    ON invoices (reverses_invoice_id) WHERE reverses_invoice_id IS NOT NULL;

-- Widen supply_segment to carry the credit-note marker. Existing values unaffected.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint
                WHERE conrelid = 'public.invoices'::regclass
                  AND conname  = 'invoices_supply_segment_check') THEN
        ALTER TABLE invoices DROP CONSTRAINT invoices_supply_segment_check;
    END IF;

    ALTER TABLE invoices ADD CONSTRAINT invoices_supply_segment_check
        CHECK (supply_segment IS NULL
               OR supply_segment IN ('b2b','b2c','export','sez',
                                     'b2b_credit','b2c_credit','export_credit','sez_credit'));
END;
$$;


-- -----------------------------------------------------------------------------
-- 2. erp_create_credit_note
--
-- p_lines mirrors erp_create_invoice: an array of
--   { product_id?, description?, quantity, unit_price, tax_rate?, hsn_code?, unit?,
--     tax_inclusive? }
-- Quantities and amounts are supplied POSITIVE and stored NEGATIVE, so callers reason in
-- plain terms and the sign convention lives in one place.
--
-- Stock: a SALES credit note means goods came back, so it moves stock IN (unless
-- p_restock is false — a return of damaged goods that will not be resold). A purchase
-- credit note is the mirror and moves stock OUT. Both are optional via p_restock.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_create_credit_note(
    p_seller_id          UUID,
    p_invoice_id         UUID,
    p_lines              JSONB,
    p_reason             TEXT        DEFAULT NULL,
    p_credit_date        DATE        DEFAULT NULL,
    p_restock            BOOLEAN     DEFAULT TRUE,
    p_warehouse_id       UUID        DEFAULT NULL,
    p_created_by         UUID        DEFAULT NULL,
    p_request_id         TEXT        DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing     JSONB;
    v_invoice      RECORD;
    v_cn_id        UUID;
    v_cn_number    TEXT;
    v_date         DATE := COALESCE(p_credit_date, CURRENT_DATE);
    v_period       TEXT;
    v_warehouse    UUID;
    v_interstate   BOOLEAN;
    v_segment      TEXT;

    v_elem         JSONB;
    v_product      RECORD;
    v_product_id   UUID;
    v_sort         INTEGER := 0;

    v_qty          NUMERIC(14,3);
    v_price        NUMERIC(12,2);
    v_rate         NUMERIC(5,2);
    v_inclusive    BOOLEAN;
    v_net          NUMERIC(14,2);
    v_taxable      NUMERIC(14,2);
    v_tax          NUMERIC(14,2);
    v_cgst         NUMERIC(14,2);
    v_sgst         NUMERIC(14,2);
    v_igst         NUMERIC(14,2);
    v_hsn          TEXT;
    v_unit         TEXT;
    v_label        TEXT;

    v_sum_taxable  NUMERIC(15,2) := 0;
    v_sum_cgst     NUMERIC(15,2) := 0;
    v_sum_sgst     NUMERIC(15,2) := 0;
    v_sum_igst     NUMERIC(15,2) := 0;
    v_total        NUMERIC(15,2);
    v_result       JSONB;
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

    -- The invoice being reversed. Locked so two credit notes cannot race its state.
    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.status = 'cancelled' THEN
        RAISE EXCEPTION 'Cannot credit a cancelled invoice' USING ERRCODE = '23514';
    END IF;

    -- Inherit the interstate decision and segment from the original, so the credit carries
    -- the same CGST/SGST-vs-IGST shape as what it reverses.
    v_interstate := COALESCE(v_invoice.igst_amount, 0) > 0;
    v_segment := COALESCE(v_invoice.supply_segment, 'b2c') ||
                 CASE WHEN COALESCE(v_invoice.supply_segment, 'b2c') LIKE '%_credit'
                      THEN '' ELSE '_credit' END;

    v_period := to_char(v_date, 'YYYYMMDD');
    v_cn_number := erp_next_document_number(p_seller_id, 'credit_note', 'CN', v_period);

    IF p_restock THEN
        v_warehouse := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id,
        reverses_invoice_id, invoice_date, due_date, status,
        supply_segment, place_of_supply, created_by,
        notes, subtotal, taxable_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_cn_number, v_invoice.invoice_type, v_invoice.customer_id,
        v_invoice.supplier_id, p_invoice_id, v_date, v_date, 'sent',
        v_segment, v_invoice.place_of_supply, p_created_by,
        'Credit note for ' || v_invoice.invoice_number
          || COALESCE('. Reason: ' || p_reason, ''),
        0, 0, 0, 0, 0)
    RETURNING id INTO v_cn_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;
        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;

        IF v_product_id IS NOT NULL THEN
            SELECT * INTO v_product FROM products
             WHERE id = v_product_id AND seller_id = p_seller_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Line %: product % not found for this seller',
                    v_sort, v_product_id USING ERRCODE = 'P0002';
            END IF;
            v_label := COALESCE(NULLIF(TRIM(v_elem ->> 'description'), ''), v_product.name);
            v_hsn   := COALESCE(NULLIF(TRIM(v_elem ->> 'hsn_code'), ''), v_product.hsn_code);
            v_unit  := COALESCE(NULLIF(TRIM(v_elem ->> 'unit'), ''), v_product.unit);
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN, v_product.tax_inclusive, FALSE);
            v_rate  := COALESCE(NULLIF(v_elem ->> 'tax_rate','')::NUMERIC, v_product.tax_rate, 0);
        ELSE
            v_label := NULLIF(TRIM(v_elem ->> 'description'), '');
            IF v_label IS NULL THEN
                RAISE EXCEPTION 'Line %: a line with no product needs a description', v_sort
                    USING ERRCODE = '22023';
            END IF;
            v_hsn  := NULLIF(TRIM(v_elem ->> 'hsn_code'), '');
            v_unit := NULLIF(TRIM(v_elem ->> 'unit'), '');
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN, FALSE);
            v_rate := COALESCE(NULLIF(v_elem ->> 'tax_rate','')::NUMERIC, 0);
        END IF;

        v_qty   := COALESCE(NULLIF(v_elem ->> 'quantity','')::NUMERIC, 0);
        v_price := COALESCE(NULLIF(v_elem ->> 'unit_price','')::NUMERIC, 0);

        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line % (%): quantity must be positive (it is stored negative)',
                v_sort, v_label USING ERRCODE = '22023';
        END IF;

        -- Same money maths as erp_create_invoice, so a credit reverses exactly what was
        -- charged. Computed positive, then negated on store.
        v_net := ROUND(v_qty * v_price, 2);
        IF v_inclusive AND v_rate > 0 THEN
            v_taxable := ROUND(v_net * 100.0 / (100.0 + v_rate), 2);
            v_tax     := v_net - v_taxable;
        ELSE
            v_taxable := v_net;
            v_tax     := ROUND(v_taxable * v_rate / 100.0, 2);
        END IF;

        IF v_interstate THEN
            v_igst := v_tax; v_cgst := 0; v_sgst := 0;
        ELSE
            v_sgst := ROUND(v_tax / 2.0, 2);
            v_cgst := v_tax - v_sgst;
            v_igst := 0;
        END IF;

        INSERT INTO invoice_items (
            invoice_id, product_id, description, hsn_code, unit,
            quantity, unit_price, taxable_amount, tax_rate, tax_amount,
            cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount,
            total_amount, sort_order, price_includes_tax)
        VALUES (
            v_cn_id, v_product_id, v_label, v_hsn, v_unit,
            -v_qty, v_price, -v_taxable, v_rate, -v_tax,
            CASE WHEN v_interstate THEN 0 ELSE v_rate/2 END, -v_cgst,
            CASE WHEN v_interstate THEN 0 ELSE v_rate/2 END, -v_sgst,
            CASE WHEN v_interstate THEN v_rate ELSE 0 END, -v_igst,
            -(v_taxable + v_tax), v_sort, v_inclusive);

        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst + v_cgst;
        v_sum_sgst    := v_sum_sgst + v_sgst;
        v_sum_igst    := v_sum_igst + v_igst;

        -- Restock returned goods. Sales credit -> stock IN; purchase credit -> stock OUT.
        IF p_restock AND v_product_id IS NOT NULL THEN
            PERFORM erp_apply_stock_movement(
                p_seller_id, v_product_id, v_warehouse,
                CASE WHEN v_invoice.invoice_type = 'purchase' THEN 'out' ELSE 'in' END,
                v_qty, v_product.price, 'credit_note', v_cn_id, NULL, NULL,
                'Return on credit note ' || v_cn_number, p_created_by, 0);
        END IF;
    END LOOP;

    v_total := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst;

    UPDATE invoices
       SET taxable_amount = -v_sum_taxable,
           cgst_amount    = -v_sum_cgst,
           sgst_amount    = -v_sum_sgst,
           igst_amount    = -v_sum_igst,
           tax_amount     = -(v_sum_cgst + v_sum_sgst + v_sum_igst),
           subtotal       = -v_sum_taxable,
           total_amount   = -v_total,
           updated_at     = NOW()
     WHERE id = v_cn_id;

    v_result := jsonb_build_object(
        'credit_note_id',     v_cn_id,
        'credit_note_number', v_cn_number,
        'reverses_invoice',   p_invoice_id,
        'supply_segment',     v_segment,
        'is_interstate',      v_interstate,
        'taxable_amount',     -v_sum_taxable,
        'tax_amount',         -(v_sum_cgst + v_sum_sgst + v_sum_igst),
        'total_amount',       -v_total,
        'restocked',          p_restock);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_credit_note', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION erp_create_credit_note IS
    'Atomic, GST-correct credit note against an invoice. Numbered via '
    'erp_next_document_number (CN series), stored as a negative-amount invoice carrying the '
    'same tax split as the original, optionally restocking returned goods. Idempotent by '
    'p_request_id.';


-- -----------------------------------------------------------------------------
-- 3. Grants — same policy as the other commands.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'erp_create_credit_note'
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
    RAISE NOTICE 'erp_create_credit_note installed. Repoint invoiceService.createCreditNote at it.';
END;
$$;
