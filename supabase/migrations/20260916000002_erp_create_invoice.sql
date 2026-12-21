-- =============================================================================
-- erp_create_invoice — one transactional, idempotent, offline-replayable command
-- =============================================================================
--
-- WHY
--
-- The application has four invoice-creation paths and none of them works against
-- the deployed schema (see 20260916000000 header for the per-path breakdown).
-- More importantly, none of them is transactional: each writes the header, then
-- the lines, then sometimes stock, as separate statements. A failure between them
-- leaves an orphaned invoice or stock that moved without a bill.
--
-- This replaces all four. Header, lines, stock movement and payment happen in one
-- transaction, and the whole thing is replayable by request_id so a queued offline
-- invoice can be flushed more than once without duplicating.
--
-- THREE DESIGN DECISIONS, made here so the app does not have to repeat them:
--
-- 1. STOCK MOVEMENT is applied unless the invoice bills an existing order.
--    p_apply_stock_movement defaults to NULL meaning "decide automatically":
--    TRUE when p_source_order_id IS NULL (a counter sale or a direct invoice moves
--    stock now), FALSE when it is set (erp_ship_order already consumed the
--    reservation and posted the outbound movement; moving again would double-count).
--    Pass the parameter explicitly if you invoice a B2B order BEFORE shipping it,
--    because then the default is wrong.
--
-- 2. AUTO-ADJUSTMENT ON SHORTFALL applies only to replayed offline invoices.
--    A bill raised offline has already been printed and handed over; rejecting it
--    on sync is not an option. So when p_created_offline_at IS NOT NULL and the
--    outbound movement would drive stock negative, an 'adjustment' movement is
--    posted first to cover the shortfall, tagged with the invoice id, and the sale
--    proceeds. The variance becomes an auditable inventory_transactions row.
--    Online (p_created_offline_at IS NULL) the shortfall RAISES instead, because
--    the user is present and can fix it before committing.
--
-- 3. TAX RATE resolution never guesses. A line uses its explicit tax_rate if the
--    caller supplied one (that is how an offline client passes a rate resolved
--    from its local cache), otherwise products.tax_rate, otherwise it RAISES
--    naming the product. There is deliberately no 18% fallback like the one in
--    lib/services/tax-calculation-engine.ts:383-386 — a silently wrong GST rate on
--    an issued invoice is worse than a failed request.
--
-- PLACE OF SUPPLY IS DERIVED, NOT TRUSTED FROM THE CALLER
--
--   seller_details has no dedicated state column, but it does have gst_number, and
--   the first two characters of a GSTIN ARE the state code. So the seller's state is
--   read from there by erp_seller_state_code() and the interstate decision is made
--   inside this function. No caller can get it wrong, and the four paths cannot
--   drift apart again.
--
--   Place of supply resolves in this order:
--     1. p_place_of_supply, if the caller is explicit
--     2. customers.state_code
--     3. the first two characters of the customer's GSTIN
--     4. the seller's own state — an unregistered or unidentified buyer is treated
--        as a local supply, which is the correct default for a counter sale
--
--   interstate = (place_of_supply <> seller_state), and FALSE whenever either side
--   is unknown. p_is_interstate remains as an override for the cases the data
--   cannot express (SEZ, export, bill-to/ship-to differing), and defaults to NULL
--   meaning "derive it".
--
--   A seller with no gst_number has no resolvable state. Rather than defaulting
--   them to intrastate CGST+SGST — which would print GST on a document an
--   unregistered dealer is not entitled to issue — any line with a non-zero tax
--   rate is REFUSED with 42501 naming the product. Zero-rated lines still pass, so
--   exempt supplies work regardless of registration.
--
--   This is deliberately a block rather than a silent zero: a 0 that should have
--   been 18 is indistinguishable from a genuinely exempt line once the invoice has
--   been handed to a customer.
--
--   If genuinely unregistered or composition dealers are onboarded later, they need
--   a real bill-of-supply document type (invoices.document_type) rather than this
--   guard. At the time of writing no seller_details row has status='approved', and
--   all 5 rows carrying a GSTIN are 'pending', so that case does not exist yet.
--
-- OFFLINE NUMBERING
--
--   Online, p_invoice_number is NULL and the number is allocated atomically by
--   erp_next_document_number.
--
--   Offline, the device has no server access, so it allocates its own number and
--   passes it in. Collisions between devices are prevented by giving each device
--   its own series (doc_type 'invoice:<device_id>', prefix 'INV-<device_id>'), so
--   no schema change to erp_document_sequences is needed — its primary key is
--   already (seller_id, doc_type, period).
--
--   erp_reserve_document_number below then advances the server-side counter to at
--   least the value the device used, so a later online allocation on the same
--   device series cannot reissue a number that is already on a printed bill.
--
-- OUT OF SCOPE
--
--   A purchase invoice does NOT move stock here. Receiving goods is a separate
--   event from being billed for them, and posting an inbound movement on the
--   invoice would double-count against a goods receipt. Stock only moves for
--   invoice_type='sales'; inbound movement stays with the receiving flow.
--
--   cess_amount is written as 0. State cesses (Kerala Flood Cess and similar) are
--   implemented in lib/services/tax-calculation-engine.ts but not yet plumbed
--   through the line payload; pass them once the caller supplies them.
--
-- Requires: 20260916000000 (columns) and 20260916000001 (numeric quantities).
-- Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Guard
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema='public' AND table_name='invoices'
                      AND column_name='supply_segment') THEN
        v_missing := array_append(v_missing, 'invoices.supply_segment (20260916000000)');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema='public' AND table_name='invoice_items'
                      AND column_name='cgst_amount') THEN
        v_missing := array_append(v_missing, 'invoice_items.cgst_amount (20260916000000)');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema='public' AND table_name='inventory_stock'
                      AND column_name='quantity' AND data_type='numeric') THEN
        v_missing := array_append(v_missing, 'inventory_stock.quantity NUMERIC (20260916000001)');
    END IF;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'Prerequisites not met: %', array_to_string(v_missing, ', ');
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. erp_reserve_document_number
--
-- Advances a sequence to at least p_value, so a number already issued offline is
-- never handed out again online. GREATEST, not assignment: two devices syncing out
-- of order must not walk the counter backwards.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_reserve_document_number(
    p_seller_id UUID, p_doc_type TEXT, p_period TEXT, p_value BIGINT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    INSERT INTO erp_document_sequences (seller_id, doc_type, period, last_value)
    VALUES (p_seller_id, p_doc_type, p_period, GREATEST(p_value, 0))
    ON CONFLICT (seller_id, doc_type, period)
    DO UPDATE SET last_value = GREATEST(erp_document_sequences.last_value, EXCLUDED.last_value);
END;
$$;

COMMENT ON FUNCTION erp_reserve_document_number(UUID, TEXT, TEXT, BIGINT) IS
    'Advance a document sequence so an offline-allocated number cannot be reissued. '
    'Never decreases the counter.';


-- -----------------------------------------------------------------------------
-- 1b. erp_seller_state_code
--
-- The seller's two-digit GST state code, taken from the first two characters of
-- seller_details.gst_number. seller_details has no state column, but a GSTIN
-- encodes the state in its leading two digits, so this is the authoritative source
-- already present in the data.
--
-- Returns NULL when the seller has no GSTIN or it does not start with two digits,
-- in which case the caller must treat supply as intrastate — see the header.
--
-- Tenancy: seller_details.user_id IS the seller id (= auth.uid()), per the
-- 20260831 header. No ownership assert here because this is a read of the caller's
-- own profile and it is called from within an already-asserted command.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_seller_state_code(p_seller_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT CASE WHEN sd.gst_number ~ '^[0-9]{2}' THEN LEFT(sd.gst_number, 2) END
      FROM seller_details sd
     WHERE sd.user_id = p_seller_id
     LIMIT 1;
$$;

COMMENT ON FUNCTION erp_seller_state_code(UUID) IS
    'Two-digit GST state code from the leading digits of seller_details.gst_number. '
    'NULL when the seller has no GSTIN, which callers must treat as intrastate.';


-- -----------------------------------------------------------------------------
-- 2. erp_create_invoice
--
-- p_lines is a JSONB array. Per element:
--   product_id           UUID     required, must belong to p_seller_id
--   quantity             NUMERIC  required, > 0
--   unit_price           NUMERIC  required, >= 0
--   description          TEXT     optional, defaults to the product name
--   discount_percentage  NUMERIC  optional, default 0
--   tax_rate             NUMERIC  optional, else products.tax_rate, else raises
--   hsn_code             TEXT     optional, else products.hsn_code
--   unit                 TEXT     optional, else products.unit
--   tax_rate_source      TEXT     optional: product | hsn | hsn_cache | manual
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_create_invoice(
    p_seller_id          UUID,
    p_lines              JSONB,
    p_customer_id        UUID        DEFAULT NULL,
    p_supplier_id        UUID        DEFAULT NULL,
    p_invoice_type       TEXT        DEFAULT 'sales',
    p_supply_segment     TEXT        DEFAULT NULL,
    p_is_interstate      BOOLEAN     DEFAULT NULL,   -- NULL = derive; see header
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
    v_interstate      BOOLEAN;
    v_cust_state      TEXT;
    v_cust_gstin      TEXT;

    v_elem            JSONB;
    v_product         RECORD;
    v_sort            INTEGER := 0;

    v_qty             NUMERIC(14,3);
    v_price           NUMERIC(12,2);
    v_disc_pct        NUMERIC(5,2);
    v_gross           NUMERIC(14,2);
    v_disc_amt        NUMERIC(14,2);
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
    v_status          TEXT;
    v_result          JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    -- 2a. Idempotent replay. Must come before any write so a re-flushed offline
    --     queue returns the original invoice instead of creating a second one.
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_invoice', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    -- 2b. Validate the envelope.
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'An invoice needs at least one line' USING ERRCODE = '22023';
    END IF;

    IF p_invoice_type NOT IN ('sales','purchase') THEN
        RAISE EXCEPTION 'invoice_type must be sales or purchase, got %', p_invoice_type
            USING ERRCODE = '22023';
    END IF;

    -- 2c. Customer. Scalars rather than a RECORD: a RECORD left unassigned when
    --     p_customer_id IS NULL cannot be referenced later without erroring, and the
    --     only two fields needed downstream are the state and the GSTIN.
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

    -- Tenancy is enforced here as well as by RLS: this function is SECURITY DEFINER,
    -- so RLS does not apply to its own statements and an unchecked id would let a
    -- caller attach another seller's supplier to their invoice.
    IF p_supplier_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM suppliers
                        WHERE id = p_supplier_id AND seller_id = p_seller_id) THEN
            RAISE EXCEPTION 'Supplier % not found for this seller', p_supplier_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    -- 2c-i. Supply segment. b2b vs b2c follows the presence of a recipient GSTIN,
    --       which is exactly how GSTR-1 separates the two.
    v_segment := COALESCE(
        p_supply_segment,
        CASE WHEN NULLIF(TRIM(COALESCE(v_cust_gstin, '')), '') IS NOT NULL
             THEN 'b2b' ELSE 'b2c' END);

    IF v_segment NOT IN ('b2b','b2c','export','sez') THEN
        RAISE EXCEPTION 'supply_segment must be b2b, b2c, export or sez, got %', v_segment
            USING ERRCODE = '22023';
    END IF;

    -- 2c-ii. Place of supply and the interstate decision, derived here so no caller
    --        can produce a wrong GST split. Resolution order is documented in the
    --        file header. Falling back to the seller's own state means an
    --        unidentified walk-in buyer is billed as a local supply.
    v_seller_state := erp_seller_state_code(p_seller_id);

    v_pos := COALESCE(
        p_place_of_supply,
        v_cust_state,
        CASE WHEN v_cust_gstin ~ '^[0-9]{2}' THEN LEFT(v_cust_gstin, 2) END,
        v_seller_state);

    -- FALSE whenever either side is unknown: an unregistered seller has no state to
    -- compare against, and guessing interstate there would produce IGST on a bill
    -- that should carry none.
    v_interstate := COALESCE(
        p_is_interstate,
        CASE WHEN v_seller_state IS NULL OR v_pos IS NULL THEN FALSE
             ELSE v_pos <> v_seller_state END);

    -- 2d. Stock movement decision. See decision 1 in the header.
    v_apply_stock := COALESCE(p_apply_stock_movement, p_source_order_id IS NULL);

    IF v_apply_stock AND p_invoice_type = 'sales' THEN
        v_warehouse := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));
    END IF;

    -- 2e. Invoice number.
    --     Each device gets its own series so two offline machines cannot collide.
    v_doc_type := 'invoice' || COALESCE(':' || p_device_id, '');
    v_prefix   := 'INV' || COALESCE('-' || p_device_id, '');
    v_period   := to_char(v_invoice_date, 'YYYYMMDD');

    IF p_invoice_number IS NOT NULL THEN
        -- Allocated on the device while offline. Accept it, then push the server
        -- counter past it so it can never be handed out again.
        v_invoice_number := p_invoice_number;
        PERFORM erp_reserve_document_number(
            p_seller_id, v_doc_type, v_period,
            COALESCE(NULLIF(regexp_replace(p_invoice_number, '^.*[^0-9]', ''), '')::BIGINT, 0));
    ELSE
        v_invoice_number := erp_next_document_number(p_seller_id, v_doc_type, v_prefix, v_period);
    END IF;

    -- 2f. Header, with zero totals. Filled in after the lines are costed, because
    --     the line loop is what computes them.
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

    -- 2g. Lines.
    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;

        IF (v_elem ->> 'product_id') IS NULL THEN
            RAISE EXCEPTION 'Line % has no product_id', v_sort USING ERRCODE = '22023';
        END IF;

        SELECT * INTO v_product FROM products
         WHERE id = (v_elem ->> 'product_id')::UUID AND seller_id = p_seller_id;
        IF v_product IS NULL THEN
            RAISE EXCEPTION 'Line %: product % does not belong to this seller',
                v_sort, v_elem ->> 'product_id' USING ERRCODE = 'P0002';
        END IF;

        v_qty      := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        v_price    := COALESCE(NULLIF(v_elem ->> 'unit_price', '')::NUMERIC, v_product.price, 0);
        v_disc_pct := COALESCE(NULLIF(v_elem ->> 'discount_percentage', '')::NUMERIC, 0);

        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line % (%): quantity must be greater than 0',
                v_sort, v_product.name USING ERRCODE = '22023';
        END IF;
        IF v_price < 0 THEN
            RAISE EXCEPTION 'Line % (%): unit_price cannot be negative',
                v_sort, v_product.name USING ERRCODE = '22023';
        END IF;

        -- Tax rate: caller-supplied wins (this is how an offline client passes a
        -- rate resolved from its local cache), then the catalogue. No fallback.
        IF NULLIF(v_elem ->> 'tax_rate', '') IS NOT NULL THEN
            v_rate := (v_elem ->> 'tax_rate')::NUMERIC;
            v_rate_source := COALESCE(NULLIF(v_elem ->> 'tax_rate_source', ''), 'manual');
        ELSIF v_product.tax_rate IS NOT NULL THEN
            v_rate := v_product.tax_rate;
            v_rate_source := 'product';
        ELSE
            RAISE EXCEPTION
                'Line % (%): no tax rate. Set products.tax_rate or pass tax_rate on the line.',
                v_sort, v_product.name USING ERRCODE = '22023';
        END IF;

        IF v_rate < 0 THEN
            RAISE EXCEPTION 'Line % (%): tax_rate cannot be negative', v_sort, v_product.name
                USING ERRCODE = '22023';
        END IF;

        -- A seller with no GSTIN is not registered to collect GST, and an
        -- unregistered dealer issues a bill of supply rather than a tax invoice.
        -- Computing CGST/SGST for them would print tax on a document they are not
        -- entitled to raise, so this is refused outright.
        --
        -- Refused rather than silently zeroed: a zero that should have been 18% is
        -- indistinguishable from a genuinely exempt line once the invoice is issued,
        -- whereas this error names the seller record that needs fixing.
        --
        -- A zero-rated line is still allowed, so genuinely exempt goods work whether
        -- or not the seller is registered.
        IF v_rate > 0 AND v_seller_state IS NULL THEN
            RAISE EXCEPTION
                'Line % (%): seller has no GSTIN on seller_details, so GST cannot be '
                'charged (line tax rate is %). Add the GSTIN, or set the tax rate to 0 '
                'for an exempt supply.',
                v_sort, v_product.name, v_rate
                USING ERRCODE = '42501';
        END IF;

        v_hsn  := COALESCE(NULLIF(v_elem ->> 'hsn_code', ''), v_product.hsn_code);
        v_unit := COALESCE(NULLIF(v_elem ->> 'unit', ''), v_product.unit);

        -- Money. Rounded to paise at each step so the stored line values add up to
        -- the stored header totals exactly.
        v_gross    := ROUND(v_qty * v_price, 2);
        v_disc_amt := ROUND(v_gross * v_disc_pct / 100.0, 2);
        v_taxable  := v_gross - v_disc_amt;
        v_tax      := ROUND(v_taxable * v_rate / 100.0, 2);

        -- Intrastate splits into CGST+SGST, interstate is all IGST. The CHECK
        -- constraints on both tables reject any other combination.
        IF v_interstate THEN
            v_igst := v_tax;
            v_cgst := 0;
            v_sgst := 0;
        ELSE
            -- Halve, then give any odd paise to CGST so cgst+sgst = tax exactly.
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
            total_amount, sort_order, tax_rate_source)
        VALUES (
            v_invoice_id, v_product.id,
            COALESCE(NULLIF(v_elem ->> 'description', ''), v_product.name), v_hsn, v_unit,
            v_qty, v_price, v_disc_pct, v_disc_amt,
            v_taxable, v_rate, v_tax,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_cgst,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_sgst,
            CASE WHEN v_interstate THEN v_rate ELSE 0 END, v_igst,
            v_line_total, v_sort, v_rate_source);

        v_sum_gross   := v_sum_gross   + v_gross;
        v_sum_disc    := v_sum_disc    + v_disc_amt;
        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst    + v_cgst;
        v_sum_sgst    := v_sum_sgst    + v_sgst;
        v_sum_igst    := v_sum_igst    + v_igst;
        v_line_count  := v_line_count + 1;

        -- 2h. Stock. See decision 2 in the header: offline invoices self-heal a
        --     shortfall with an adjustment, online ones raise.
        IF v_apply_stock AND p_invoice_type = 'sales' THEN
            SELECT quantity INTO v_on_hand FROM inventory_stock
             WHERE seller_id = p_seller_id AND product_id = v_product.id
               AND warehouse_id = v_warehouse
             FOR UPDATE;

            v_shortfall := v_qty - COALESCE(v_on_hand, 0);

            IF v_shortfall > 0 THEN
                IF NOT v_is_offline THEN
                    RAISE EXCEPTION
                        'Line % (%): only % in stock, invoice needs %',
                        v_sort, v_product.name, COALESCE(v_on_hand, 0), v_qty
                        USING ERRCODE = '23514';
                END IF;

                -- Bill already issued on the device; cover the gap and record why.
                --
                -- Deliberately 'in', NOT 'adjustment'. erp_apply_stock_movement sets
                -- v_is_inbound := (p_transaction_type = 'in') and treats EVERY other
                -- type as outbound, so 'adjustment' would SUBTRACT the shortfall and
                -- then raise 23514 for driving stock below zero — the opposite of
                -- what is needed. The reference_type below is what marks this row as
                -- a variance rather than a genuine goods receipt.
                PERFORM erp_apply_stock_movement(
                    p_seller_id, v_product.id, v_warehouse, 'in', v_shortfall,
                    v_product.price, 'offline_invoice_adjustment', v_invoice_id, NULL, NULL,
                    format('Auto-adjustment: invoice %s raised offline for %s %s, only %s on hand',
                           v_invoice_number, v_qty, COALESCE(v_unit,'units'),
                           COALESCE(v_on_hand, 0)),
                    p_created_by, 0);

                v_adjustments := v_adjustments || jsonb_build_object(
                    'product_id', v_product.id,
                    'product_name', v_product.name,
                    'shortfall', v_shortfall,
                    'on_hand_before', COALESCE(v_on_hand, 0));
            END IF;

            PERFORM erp_apply_stock_movement(
                p_seller_id, v_product.id, v_warehouse, 'out', v_qty,
                NULL, 'invoice', v_invoice_id, NULL, NULL,
                'Sold on invoice ' || v_invoice_number, p_created_by, 0);
        END IF;
    END LOOP;

    -- 2i. Header totals. round_off is the difference to the nearest rupee, which is
    --     how Indian invoices present the payable amount.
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

    -- 2j. Payment, delegated to the existing command so numbering, the paid/partial
    --     status transition and the balance update stay in one implementation.
    --     Its request_id is derived from ours so a replay stays idempotent too.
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
        'is_interstate',     v_interstate,
        'line_count',        v_line_count,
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
    'Single transactional entry point for invoice creation. Replaces the four '
    'non-transactional paths in the application. Idempotent by p_request_id so a '
    'queued offline invoice can be replayed safely. Auto-adjusts a stock shortfall '
    'only for invoices raised offline; online shortfalls raise 23514.';


-- -----------------------------------------------------------------------------
-- 3. Grants — same policy as 20260901 section 6.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_create_invoice','erp_reserve_document_number',
                             'erp_seller_state_code')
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
-- 4. Summary
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                WHERE n.nspname='public' AND p.proname='erp_create_invoice') THEN
        RAISE NOTICE 'erp_create_invoice installed. Next: repoint the four application '
                     'paths at it and delete the dead ones.';
    ELSE
        RAISE WARNING 'erp_create_invoice did not install';
    END IF;
END;
$$;
