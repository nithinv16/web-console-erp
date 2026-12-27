-- Fast counter billing (F12): pack barcodes, registers (open / cash movements / day end).
--
--   product_barcodes    extra barcodes for a product with how many units one scan adds
--                       (a case of 12), active dates. A scan resolves to exactly one active
--                       product and unit; erp_resolve_barcode returns every match so the
--                       counter can ask when there is more than one.
--   pos_sessions        a register (device) day: opening cash, then day end with the
--                       counted cash, expected cash and the difference (a difference
--                       needs an explanation).
--   pos_cash_movements  cash in or out of the drawer that is not a sale: expense (also a
--                       paid expense in the books), refund, pay-in, payout.
-- Expected cash = opening + cash received on this register's bills during the session +
-- pay-ins - expenses - refunds - payouts. Held carts, repeat drafts and print jobs stay
-- on the device: none of them is a sale, a payment or a document.

BEGIN;

CREATE TABLE IF NOT EXISTS product_barcodes (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id   UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    barcode      TEXT NOT NULL CHECK (barcode ~ '^[0-9A-Za-z-]{3,40}$'),
    units        NUMERIC(14,3) NOT NULL DEFAULT 1 CHECK (units > 0 AND units <= 100000),
    label        TEXT CHECK (label IS NULL OR length(label) <= 40),
    active_from  DATE,
    active_to    DATE,
    is_active    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT product_barcodes_dates CHECK (active_from IS NULL OR active_to IS NULL OR active_from <= active_to)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_barcodes_active ON product_barcodes (seller_id, barcode) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_product_barcodes_product ON product_barcodes (product_id);

CREATE TABLE IF NOT EXISTS pos_sessions (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    device_id      TEXT NOT NULL CHECK (device_id ~ '^[A-Z0-9]{4}$'),
    status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    opening_cash   NUMERIC(14,2) NOT NULL CHECK (opening_cash >= 0),
    opened_by      UUID,
    opened_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at      TIMESTAMPTZ,
    closed_by      UUID,
    counted_cash   NUMERIC(14,2),
    expected_cash  NUMERIC(14,2),
    difference     NUMERIC(14,2),
    close_note     TEXT CHECK (close_note IS NULL OR length(close_note) <= 500),
    summary        JSONB
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pos_sessions_open ON pos_sessions (seller_id, device_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_pos_sessions_seller ON pos_sessions (seller_id, opened_at DESC);

CREATE TABLE IF NOT EXISTS pos_cash_movements (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id   UUID NOT NULL,
    session_id  UUID NOT NULL REFERENCES pos_sessions(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('expense', 'refund', 'pay_in', 'payout')),
    amount      NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    note        TEXT CHECK (note IS NULL OR length(note) <= 300),
    reference   TEXT CHECK (reference IS NULL OR length(reference) <= 80),
    expense_id  UUID REFERENCES expenses(id) ON DELETE SET NULL,
    created_by  UUID,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pos_cash_movements_session ON pos_cash_movements (session_id, created_at);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['product_barcodes', 'pos_sessions', 'pos_cash_movements'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_t || '_seller_read', v_t);
        EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (seller_id = auth.uid())',
                       v_t || '_seller_read', v_t);
        EXECUTE format('REVOKE ALL ON %I FROM anon', v_t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %I FROM authenticated', v_t);
        EXECUTE format('GRANT SELECT ON %I TO authenticated', v_t);
        EXECUTE format('GRANT ALL ON %I TO service_role', v_t);
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- Barcodes
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_product_barcode(p_seller_id UUID, p_id UUID, p_product_id UUID, p_barcode TEXT, p_units NUMERIC,
                                                    p_label TEXT DEFAULT NULL, p_active_from DATE DEFAULT NULL, p_active_to DATE DEFAULT NULL,
                                                    p_is_active BOOLEAN DEFAULT TRUE)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID := p_id; v_code TEXT := btrim(COALESCE(p_barcode, '')); v_other TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('products', p_product_id, p_seller_id, 'Product');
    IF v_code !~ '^[0-9A-Za-z-]{3,40}$' THEN
        RAISE EXCEPTION 'A barcode is 3 to 40 letters, digits or dashes' USING ERRCODE = '22023';
    END IF;
    IF p_units IS NULL OR p_units <= 0 THEN RAISE EXCEPTION 'Enter how many units one scan adds' USING ERRCODE = '22023'; END IF;
    IF COALESCE(p_is_active, TRUE) THEN
        SELECT name INTO v_other FROM products WHERE seller_id = p_seller_id AND barcode = v_code LIMIT 1;
        IF v_other IS NOT NULL THEN
            RAISE EXCEPTION 'BARCODE_TAKEN: % is already the barcode of %', v_code, v_other USING ERRCODE = '23505';
        END IF;
        SELECT p.name INTO v_other FROM product_barcodes b JOIN products p ON p.id = b.product_id
         WHERE b.seller_id = p_seller_id AND b.barcode = v_code AND b.is_active AND b.id IS DISTINCT FROM p_id LIMIT 1;
        IF v_other IS NOT NULL THEN
            RAISE EXCEPTION 'BARCODE_TAKEN: % is already a pack barcode of %', v_code, v_other USING ERRCODE = '23505';
        END IF;
    END IF;
    IF v_id IS NULL THEN
        INSERT INTO product_barcodes (seller_id, product_id, barcode, units, label, active_from, active_to, is_active)
        VALUES (p_seller_id, p_product_id, v_code, p_units, NULLIF(btrim(COALESCE(p_label, '')), ''), p_active_from, p_active_to, COALESCE(p_is_active, TRUE))
        RETURNING id INTO v_id;
    ELSE
        UPDATE product_barcodes SET product_id = p_product_id, barcode = v_code, units = p_units, label = NULLIF(btrim(COALESCE(p_label, '')), ''),
               active_from = p_active_from, active_to = p_active_to, is_active = COALESCE(p_is_active, TRUE), updated_at = NOW()
         WHERE id = v_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Barcode % not found', v_id USING ERRCODE = 'P0002'; END IF;
    END IF;
    RETURN jsonb_build_object('barcode_id', v_id);
END;
$$;

-- Every active product a code can mean today: the product's own barcode (1 unit) and pack
-- barcodes (their units). More than one row = ask the cashier.
CREATE OR REPLACE FUNCTION erp_resolve_barcode(p_seller_id UUID, p_code TEXT)
RETURNS TABLE (product_id UUID, product_name TEXT, units NUMERIC, label TEXT, source TEXT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    SELECT p.id, p.name::TEXT, 1::NUMERIC, NULL::TEXT, 'product'::TEXT
      FROM products p
     WHERE p.seller_id = p_seller_id AND p.barcode = btrim(p_code) AND COALESCE(p.is_active, TRUE)
    UNION ALL
    SELECT p.id, p.name::TEXT, b.units, b.label, 'pack'::TEXT
      FROM product_barcodes b JOIN products p ON p.id = b.product_id
     WHERE b.seller_id = p_seller_id AND b.barcode = btrim(p_code) AND b.is_active AND COALESCE(p.is_active, TRUE)
       AND (b.active_from IS NULL OR b.active_from <= CURRENT_DATE) AND (b.active_to IS NULL OR b.active_to >= CURRENT_DATE);
END;
$$;

-- -----------------------------------------------------------------------------
-- Registers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_open_pos_session(p_seller_id UUID, p_device_id TEXT, p_opening_cash NUMERIC)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s pos_sessions;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_device_id IS NULL OR p_device_id !~ '^[A-Z0-9]{4}$' THEN RAISE EXCEPTION 'Invalid register id' USING ERRCODE = '22023'; END IF;
    IF p_opening_cash IS NULL OR p_opening_cash < 0 THEN RAISE EXCEPTION 'Enter the cash in the drawer' USING ERRCODE = '22023'; END IF;
    SELECT * INTO s FROM pos_sessions WHERE seller_id = p_seller_id AND device_id = p_device_id AND status = 'open';
    IF FOUND THEN
        RETURN jsonb_build_object('session_id', s.id, 'already_open', TRUE, 'opened_at', s.opened_at, 'opening_cash', s.opening_cash);
    END IF;
    INSERT INTO pos_sessions (seller_id, device_id, opening_cash, opened_by)
    VALUES (p_seller_id, p_device_id, ROUND(p_opening_cash, 2), auth.uid())
    RETURNING * INTO s;
    RETURN jsonb_build_object('session_id', s.id, 'opened_at', s.opened_at, 'opening_cash', s.opening_cash);
END;
$$;

CREATE OR REPLACE FUNCTION erp_pos_cash_movement(p_seller_id UUID, p_session_id UUID, p_kind TEXT, p_amount NUMERIC,
                                                 p_note TEXT DEFAULT NULL, p_category TEXT DEFAULT NULL, p_reference TEXT DEFAULT NULL,
                                                 p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE v_existing JSONB; s pos_sessions; v_exp UUID; v_id UUID; v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'pos_cash_movement', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    SELECT * INTO s FROM pos_sessions WHERE id = p_session_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Register session % not found', p_session_id USING ERRCODE = 'P0002'; END IF;
    IF s.status <> 'open' THEN RAISE EXCEPTION 'This register is closed for the day' USING ERRCODE = '23514'; END IF;
    IF p_kind NOT IN ('expense', 'refund', 'pay_in', 'payout') THEN RAISE EXCEPTION 'Unknown cash movement' USING ERRCODE = '22023'; END IF;
    IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Enter the amount' USING ERRCODE = '22023'; END IF;
    IF p_kind IN ('expense', 'payout', 'refund') AND length(btrim(COALESCE(p_note, ''))) < 3 THEN
        RAISE EXCEPTION 'Say what the cash was for' USING ERRCODE = '22023';
    END IF;
    IF p_kind = 'expense' THEN
        -- Also an expense in the books, paid in cash.
        INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method,
                              reference_number, status, notes, created_by)
        VALUES (p_seller_id, erp_next_module_number(p_seller_id, 'expense'), CURRENT_DATE,
                COALESCE(NULLIF(btrim(COALESCE(p_category, '')), ''), 'Counter expense'), left(btrim(p_note), 300), ROUND(p_amount, 2), 0,
                'cash', left(NULLIF(btrim(COALESCE(p_reference, '')), ''), 100), 'paid', 'Paid from the counter (register ' || s.device_id || ')', auth.uid())
        RETURNING id INTO v_exp;
    END IF;
    INSERT INTO pos_cash_movements (seller_id, session_id, kind, amount, note, reference, expense_id, created_by)
    VALUES (p_seller_id, s.id, p_kind, ROUND(p_amount, 2), NULLIF(btrim(COALESCE(p_note, '')), ''), NULLIF(btrim(COALESCE(p_reference, '')), ''), v_exp, auth.uid())
    RETURNING id INTO v_id;
    v_result := jsonb_build_object('movement_id', v_id, 'expense_id', v_exp);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'pos_cash_movement', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- What the drawer should hold: sales on this register during the session by method,
-- cash movements, expected cash. Bills made offline count by when they were made.
CREATE OR REPLACE FUNCTION erp_pos_session_summary(p_seller_id UUID, p_session_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s pos_sessions; v_methods JSONB; v_cash NUMERIC; v_bills INT; v_total NUMERIC; v_credit NUMERIC; m RECORD; v_expected NUMERIC;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO s FROM pos_sessions WHERE id = p_session_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Register session % not found', p_session_id USING ERRCODE = 'P0002'; END IF;
    WITH bills AS (
        SELECT i.id, i.total_amount, i.paid_amount, i.created_at
          FROM invoices i
         WHERE i.seller_id = p_seller_id AND i.device_id = s.device_id AND i.invoice_type = 'sales'
           AND i.reverses_invoice_id IS NULL AND i.status NOT IN ('draft', 'cancelled')
           AND COALESCE(i.created_offline_at, i.created_at) >= s.opened_at
           AND COALESCE(i.created_offline_at, i.created_at) < COALESCE(s.closed_at, 'infinity'::TIMESTAMPTZ)),
    pays AS (
        SELECT lower(COALESCE(NULLIF(p.payment_method, ''), 'cash')) AS method, SUM(p.amount) AS amount
          FROM payments p JOIN bills b ON b.id = p.invoice_id
         WHERE COALESCE(p.status, 'completed') <> 'cancelled'
           -- Only the payment taken with the bill (same transaction, so the same created_at);
           -- a later collection against it is recorded elsewhere and is not in this drawer.
           AND p.created_at = b.created_at
         GROUP BY 1)
    SELECT COALESCE(jsonb_object_agg(method, amount) FILTER (WHERE method IS NOT NULL), '{}'::JSONB),
           COALESCE(SUM(amount) FILTER (WHERE method = 'cash'), 0)
      INTO v_methods, v_cash FROM pays;
    SELECT count(*), COALESCE(SUM(total_amount), 0), COALESCE(SUM(total_amount - paid_amount), 0)
      INTO v_bills, v_total, v_credit
      FROM invoices i
     WHERE i.seller_id = p_seller_id AND i.device_id = s.device_id AND i.invoice_type = 'sales'
       AND i.reverses_invoice_id IS NULL AND i.status NOT IN ('draft', 'cancelled')
       AND COALESCE(i.created_offline_at, i.created_at) >= s.opened_at
       AND COALESCE(i.created_offline_at, i.created_at) < COALESCE(s.closed_at, 'infinity'::TIMESTAMPTZ);
    SELECT COALESCE(SUM(amount) FILTER (WHERE kind = 'expense'), 0) AS expense, COALESCE(SUM(amount) FILTER (WHERE kind = 'refund'), 0) AS refund,
           COALESCE(SUM(amount) FILTER (WHERE kind = 'pay_in'), 0) AS pay_in, COALESCE(SUM(amount) FILTER (WHERE kind = 'payout'), 0) AS payout
      INTO m FROM pos_cash_movements WHERE session_id = s.id;
    v_expected := s.opening_cash + v_cash + m.pay_in - m.expense - m.refund - m.payout;
    RETURN jsonb_build_object(
        'session_id', s.id, 'device_id', s.device_id, 'status', s.status, 'opened_at', s.opened_at, 'closed_at', s.closed_at,
        'opening_cash', s.opening_cash, 'bills', v_bills, 'sales_total', v_total, 'on_credit', GREATEST(v_credit, 0),
        'by_method', v_methods, 'cash_sales', v_cash,
        'digital', (SELECT COALESCE(SUM(value::NUMERIC), 0) FROM jsonb_each_text(v_methods) WHERE key <> 'cash'),
        'expenses', m.expense, 'refunds', m.refund, 'pay_ins', m.pay_in, 'payouts', m.payout,
        'expected_cash', v_expected, 'counted_cash', s.counted_cash,
        'difference', CASE WHEN s.counted_cash IS NULL THEN NULL ELSE s.counted_cash - v_expected END,
        'changed_since_close', s.status = 'closed' AND s.expected_cash IS DISTINCT FROM v_expected);
END;
$$;

CREATE OR REPLACE FUNCTION erp_close_pos_session(p_seller_id UUID, p_session_id UUID, p_counted_cash NUMERIC, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s pos_sessions; v JSONB; v_diff NUMERIC;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO s FROM pos_sessions WHERE id = p_session_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Register session % not found', p_session_id USING ERRCODE = 'P0002'; END IF;
    IF s.status = 'closed' THEN RETURN jsonb_build_object('session_id', s.id, 'status', 'closed', 'unchanged', TRUE); END IF;
    IF p_counted_cash IS NULL OR p_counted_cash < 0 THEN RAISE EXCEPTION 'Enter the cash you counted' USING ERRCODE = '22023'; END IF;
    v := erp_pos_session_summary(p_seller_id, p_session_id);
    v_diff := ROUND(p_counted_cash, 2) - (v->>'expected_cash')::NUMERIC;
    IF v_diff <> 0 AND length(btrim(COALESCE(p_note, ''))) < 3 THEN
        RAISE EXCEPTION 'CASH_DIFFERENCE: the drawer is % by ₹%. Say why before closing.',
            CASE WHEN v_diff > 0 THEN 'over' ELSE 'short' END, abs(v_diff) USING ERRCODE = '23514';
    END IF;
    UPDATE pos_sessions SET status = 'closed', closed_at = NOW(), closed_by = auth.uid(), counted_cash = ROUND(p_counted_cash, 2),
           expected_cash = (v->>'expected_cash')::NUMERIC, difference = v_diff, close_note = NULLIF(btrim(COALESCE(p_note, '')), ''), summary = v
     WHERE id = s.id;
    RETURN v || jsonb_build_object('status', 'closed', 'counted_cash', ROUND(p_counted_cash, 2), 'difference', v_diff);
END;
$$;

DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_save_product_barcode(uuid, uuid, uuid, text, numeric, text, date, date, boolean)',
        'erp_resolve_barcode(uuid, text)',
        'erp_open_pos_session(uuid, text, numeric)',
        'erp_pos_cash_movement(uuid, uuid, text, numeric, text, text, text, text)',
        'erp_pos_session_summary(uuid, uuid)',
        'erp_close_pos_session(uuid, uuid, numeric, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
