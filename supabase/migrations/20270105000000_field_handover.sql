-- Field reps, step 3 of F10: cash handover and per-rep reports.
--
--   rep_handovers        the owner or a supervisor receives what a rep collected: the
--                        cash receipts not handed over yet (and the cheques, when they
--                        come in) are the lines; the counted cash is compared with them.
--                        A shortage stays open until it is resolved with a note: the rep
--                        pays the rest, it is deducted from salary, or written off. An
--                        excess needs a note too. Receipts are never changed.
--   rep_handover_lines   one row per receipt; a receipt is handed over once.
--   rep_handover_events  everything that happened to a handover, in order.
--
-- UPI goes to the bank, not the drawer: it is listed, never expected in cash.
--
--   erp_field_report     per rep for a date range: assigned stops, visits, visited shops,
--                        shops that ordered, conversion (distinct visited shops that the
--                        rep booked an order for / distinct visited shops), booked value,
--                        delivered (billed) value, returns, collected by method, handed
--                        over, cash still with the rep, open shortage. Visits logged with
--                        the owner login are one "Unassigned" row.

BEGIN;

CREATE TABLE IF NOT EXISTS rep_handovers (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id              UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id              UUID NOT NULL REFERENCES seller_members(id) ON DELETE RESTRICT,
    cash_expected          NUMERIC(14,2) NOT NULL DEFAULT 0,
    cash_counted           NUMERIC(14,2) NOT NULL CHECK (cash_counted >= 0),
    cheques_amount         NUMERIC(14,2) NOT NULL DEFAULT 0,
    cheques_count          INT NOT NULL DEFAULT 0,
    difference             NUMERIC(14,2) NOT NULL,
    shortage_open          NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (shortage_open >= 0),
    status                 TEXT NOT NULL CHECK (status IN ('settled', 'short')),
    note                   TEXT CHECK (note IS NULL OR length(note) <= 500),
    received_by            UUID,
    received_by_member_id  UUID REFERENCES seller_members(id) ON DELETE SET NULL,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    settled_at             TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_rep_handovers_member ON rep_handovers (member_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rep_handover_lines (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id    UUID NOT NULL,
    handover_id  UUID NOT NULL REFERENCES rep_handovers(id) ON DELETE CASCADE,
    receipt_id   UUID NOT NULL REFERENCES customer_receipts(id) ON DELETE RESTRICT,
    method       TEXT NOT NULL,
    amount       NUMERIC(14,2) NOT NULL,
    CONSTRAINT rep_handover_lines_receipt UNIQUE (receipt_id)
);
CREATE INDEX IF NOT EXISTS idx_rep_handover_lines_handover ON rep_handover_lines (handover_id);

CREATE TABLE IF NOT EXISTS rep_handover_events (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id    UUID NOT NULL,
    handover_id  UUID NOT NULL REFERENCES rep_handovers(id) ON DELETE CASCADE,
    action       TEXT NOT NULL CHECK (action IN ('recorded', 'paid', 'salary_deduction', 'write_off')),
    amount       NUMERIC(14,2) NOT NULL DEFAULT 0,
    note         TEXT,
    evidence     TEXT CHECK (evidence IS NULL OR length(evidence) <= 500),
    by_user      UUID,
    by_member_id UUID REFERENCES seller_members(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rep_handover_events_handover ON rep_handover_events (handover_id, created_at);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['rep_handovers', 'rep_handover_lines', 'rep_handover_events'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_t || '_seller_read', v_t);
        EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (seller_id = auth.uid())', v_t || '_seller_read', v_t);
        EXECUTE format('REVOKE ALL ON %I FROM anon', v_t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %I FROM authenticated', v_t);
        EXECUTE format('GRANT SELECT ON %I TO authenticated', v_t);
        EXECUTE format('GRANT ALL ON %I TO service_role', v_t);
    END LOOP;
END;
$$;

-- What a rep is holding: receipts they collected that are not handed over yet, by method,
-- and shortages still open.
CREATE OR REPLACE FUNCTION erp_rep_custody(p_seller_id UUID, p_member_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT jsonb_build_object(
        'cash', COALESCE(SUM(cr.amount) FILTER (WHERE lower(COALESCE(cr.payment_method, 'cash')) = 'cash'), 0),
        'cheque', COALESCE(SUM(cr.amount) FILTER (WHERE lower(cr.payment_method) = 'cheque'), 0),
        'cheque_count', count(*) FILTER (WHERE lower(cr.payment_method) = 'cheque'),
        -- UPI goes to the bank: today's, for reference only.
        'upi_today', (SELECT COALESCE(SUM(u.amount), 0) FROM customer_receipts u
                       WHERE u.seller_id = p_seller_id AND u.collected_by_member_id = p_member_id AND u.status = 'completed'
                         AND lower(u.payment_method) = 'upi' AND u.payment_date = erp_today_ist()),
        'receipts', COALESCE(jsonb_agg(jsonb_build_object('receipt_id', cr.id, 'receipt_number', cr.receipt_number, 'amount', cr.amount,
                                                          'method', lower(COALESCE(cr.payment_method, 'cash')), 'customer', c.business_name,
                                                          'date', cr.payment_date) ORDER BY cr.created_at) FILTER (WHERE cr.id IS NOT NULL), '[]'::JSONB),
        'shortage_open', (SELECT COALESCE(SUM(shortage_open), 0) FROM rep_handovers WHERE seller_id = p_seller_id AND member_id = p_member_id AND status = 'short'))
      FROM customer_receipts cr LEFT JOIN customers c ON c.id = cr.customer_id
     WHERE cr.seller_id = p_seller_id AND cr.collected_by_member_id = p_member_id AND cr.status = 'completed'
       AND lower(COALESCE(cr.payment_method, 'cash')) <> 'upi'
       AND NOT EXISTS (SELECT 1 FROM rep_handover_lines l WHERE l.receipt_id = cr.id);
$$;

-- The rep's own cash, for the rep app.
CREATE OR REPLACE FUNCTION erp_rep_cash(p_seller_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m seller_members;
BEGIN
    m := erp_assert_rep(p_seller_id);
    RETURN erp_rep_custody(p_seller_id, m.id) || jsonb_build_object(
        'handovers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', h.id, 'created_at', h.created_at, 'cash_expected', h.cash_expected,
                                                                   'cash_counted', h.cash_counted, 'difference', h.difference,
                                                                   'shortage_open', h.shortage_open, 'status', h.status) ORDER BY h.created_at DESC), '[]'::JSONB)
                        FROM (SELECT * FROM rep_handovers WHERE seller_id = p_seller_id AND member_id = m.id ORDER BY created_at DESC LIMIT 10) h));
END;
$$;

-- Owner or supervisor: every member's cash in hand and open shortages, recent handovers.
CREATE OR REPLACE FUNCTION erp_team_cash(p_seller_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    RETURN jsonb_build_object(
        'members', (SELECT COALESCE(jsonb_agg(jsonb_build_object('member_id', m.id, 'name', m.display_name, 'status', m.status)
                                              || erp_rep_custody(p_seller_id, m.id) ORDER BY m.display_name), '[]'::JSONB)
                      FROM seller_members m WHERE m.seller_id = p_seller_id
                       AND (m.status <> 'disabled' OR EXISTS (SELECT 1 FROM customer_receipts cr WHERE cr.collected_by_member_id = m.id))),
        'handovers', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                          'id', h.id, 'member_id', h.member_id, 'member_name', m.display_name, 'created_at', h.created_at,
                          'cash_expected', h.cash_expected, 'cash_counted', h.cash_counted, 'cheques_amount', h.cheques_amount,
                          'cheques_count', h.cheques_count, 'difference', h.difference, 'shortage_open', h.shortage_open, 'status', h.status,
                          'note', h.note, 'settled_at', h.settled_at,
                          'events', (SELECT COALESCE(jsonb_agg(jsonb_build_object('action', e.action, 'amount', e.amount, 'note', e.note,
                                                                                  'evidence', e.evidence, 'at', e.created_at) ORDER BY e.created_at), '[]'::JSONB)
                                       FROM rep_handover_events e WHERE e.handover_id = h.id)) ORDER BY h.status DESC, h.created_at DESC), '[]'::JSONB)
                        FROM rep_handovers h JOIN seller_members m ON m.id = h.member_id
                       WHERE h.seller_id = p_seller_id AND (h.status = 'short' OR h.created_at >= NOW() - INTERVAL '30 days')));
END;
$$;

-- Receive a rep's collections. The lines are the cash receipts not handed over yet, plus
-- the cheques when p_cheques_received. A supervisor's own collections are received by the
-- owner. A difference is kept: short stays open until resolved; over needs a note.
CREATE OR REPLACE FUNCTION erp_record_handover(p_seller_id UUID, p_member_id UUID, p_cash_counted NUMERIC, p_cheques_received BOOLEAN,
                                               p_note TEXT DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_me UUID; m seller_members; v_existing JSONB; v_cash NUMERIC; v_chq NUMERIC; v_chq_n INT; v_lines INT; v_diff NUMERIC;
        v_id UUID; v_status TEXT; v_note TEXT := NULLIF(left(btrim(COALESCE(p_note, '')), 500), ''); v_result JSONB; v_ids UUID[];
BEGIN
    v_me := erp_assert_supervisor(p_seller_id);
    IF p_request_id IS NULL THEN RAISE EXCEPTION 'p_request_id is required' USING ERRCODE = '22023'; END IF;
    v_existing := erp_lookup_operation(p_seller_id, 'rep_handover', p_request_id);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    -- One handover at a time per rep.
    SELECT * INTO m FROM seller_members WHERE id = p_member_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Team member % not found', p_member_id USING ERRCODE = 'P0002'; END IF;
    IF v_me IS NOT NULL AND v_me = m.id THEN RAISE EXCEPTION 'Your own collections are received by the owner' USING ERRCODE = '42501'; END IF;
    IF p_cash_counted IS NULL OR p_cash_counted < 0 THEN RAISE EXCEPTION 'Enter the cash counted' USING ERRCODE = '22023'; END IF;

    -- The receipts are locked, so one cannot be reversed while it is handed over.
    SELECT COALESCE(array_agg(q.id), '{}'), count(*), COALESCE(SUM(q.amount) FILTER (WHERE q.method = 'cash'), 0),
           COALESCE(SUM(q.amount) FILTER (WHERE q.method = 'cheque'), 0), count(*) FILTER (WHERE q.method = 'cheque')
      INTO v_ids, v_lines, v_cash, v_chq, v_chq_n
      FROM (SELECT cr.id, lower(COALESCE(cr.payment_method, 'cash')) AS method, cr.amount
              FROM customer_receipts cr
             WHERE cr.seller_id = p_seller_id AND cr.collected_by_member_id = m.id AND cr.status = 'completed'
               AND (lower(COALESCE(cr.payment_method, 'cash')) = 'cash' OR (COALESCE(p_cheques_received, FALSE) AND lower(cr.payment_method) = 'cheque'))
               AND NOT EXISTS (SELECT 1 FROM rep_handover_lines l WHERE l.receipt_id = cr.id)
             FOR UPDATE OF cr) q;
    IF v_lines = 0 AND p_cash_counted = 0 THEN RAISE EXCEPTION '% has nothing to hand over', m.display_name USING ERRCODE = '23514'; END IF;
    v_diff := ROUND(p_cash_counted, 2) - v_cash;
    IF v_diff > 0 AND (v_note IS NULL OR length(v_note) < 3) THEN
        RAISE EXCEPTION 'HANDOVER_OVER: ₹% more than the receipts. Say why before saving.', to_char(v_diff, 'FM999999990.00') USING ERRCODE = '23514';
    END IF;
    v_status := CASE WHEN v_diff < 0 THEN 'short' ELSE 'settled' END;
    INSERT INTO rep_handovers (seller_id, member_id, cash_expected, cash_counted, cheques_amount, cheques_count, difference, shortage_open,
                               status, note, received_by, received_by_member_id, settled_at)
    VALUES (p_seller_id, m.id, v_cash, ROUND(p_cash_counted, 2), v_chq, v_chq_n, v_diff, GREATEST(-v_diff, 0), v_status, v_note,
            auth.uid(), v_me, CASE WHEN v_status = 'settled' THEN NOW() END)
    RETURNING id INTO v_id;
    INSERT INTO rep_handover_lines (seller_id, handover_id, receipt_id, method, amount)
    SELECT p_seller_id, v_id, cr.id, lower(COALESCE(cr.payment_method, 'cash')), cr.amount FROM customer_receipts cr WHERE cr.id = ANY (v_ids);
    INSERT INTO rep_handover_events (seller_id, handover_id, action, amount, note, by_user, by_member_id)
    VALUES (p_seller_id, v_id, 'recorded', ROUND(p_cash_counted, 2), v_note, auth.uid(), v_me);
    v_result := jsonb_build_object('handover_id', v_id, 'status', v_status, 'cash_expected', v_cash, 'cash_counted', ROUND(p_cash_counted, 2),
                                   'difference', v_diff, 'shortage_open', GREATEST(-v_diff, 0), 'cheques_amount', v_chq, 'receipts', v_lines);
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
    VALUES (p_seller_id, 'rep_handover', p_request_id, v_result) ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$$;

-- Resolve an open shortage: 'paid' (the rep hands over more; may be part of it),
-- 'salary_deduction' or 'write_off' (the rest). A note is always required.
CREATE OR REPLACE FUNCTION erp_resolve_handover_shortage(p_seller_id UUID, p_handover_id UUID, p_action TEXT, p_amount NUMERIC,
                                                         p_note TEXT, p_evidence TEXT DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_me UUID; h rep_handovers; v_existing JSONB; v_amt NUMERIC; v_left NUMERIC; v_result JSONB;
BEGIN
    v_me := erp_assert_supervisor(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'rep_handover_resolve', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    SELECT * INTO h FROM rep_handovers WHERE id = p_handover_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Handover % not found', p_handover_id USING ERRCODE = 'P0002'; END IF;
    IF v_me IS NOT NULL AND v_me = h.member_id THEN RAISE EXCEPTION 'Your own shortage is resolved by the owner' USING ERRCODE = '42501'; END IF;
    IF h.status <> 'short' THEN RAISE EXCEPTION 'This handover has no open shortage' USING ERRCODE = '23514'; END IF;
    IF p_action NOT IN ('paid', 'salary_deduction', 'write_off') THEN RAISE EXCEPTION 'Unknown resolution' USING ERRCODE = '22023'; END IF;
    IF length(btrim(COALESCE(p_note, ''))) < 3 THEN RAISE EXCEPTION 'Write down how the shortage was resolved' USING ERRCODE = '22023'; END IF;
    IF p_action = 'paid' THEN
        IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Enter the amount handed over' USING ERRCODE = '22023'; END IF;
        IF ROUND(p_amount, 2) > h.shortage_open THEN
            RAISE EXCEPTION 'Only ₹% is short', to_char(h.shortage_open, 'FM999999990.00') USING ERRCODE = '23514';
        END IF;
        v_amt := ROUND(p_amount, 2);
    ELSE
        v_amt := h.shortage_open;
    END IF;
    v_left := h.shortage_open - v_amt;
    UPDATE rep_handovers SET shortage_open = v_left,
           status = CASE WHEN v_left = 0 THEN 'settled' ELSE 'short' END,
           settled_at = CASE WHEN v_left = 0 THEN NOW() END
     WHERE id = h.id;
    INSERT INTO rep_handover_events (seller_id, handover_id, action, amount, note, evidence, by_user, by_member_id)
    VALUES (p_seller_id, h.id, p_action, v_amt, left(btrim(p_note), 500), NULLIF(left(btrim(COALESCE(p_evidence, '')), 500), ''), auth.uid(), v_me);
    v_result := jsonb_build_object('handover_id', h.id, 'shortage_open', v_left, 'status', CASE WHEN v_left = 0 THEN 'settled' ELSE 'short' END);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'rep_handover_resolve', p_request_id, v_result) ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Per-rep report for [p_from, p_to] (IST dates).
CREATE OR REPLACE FUNCTION erp_field_report(p_seller_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE v_rows JSONB; v_unassigned JSONB;
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN RAISE EXCEPTION 'Choose a date range' USING ERRCODE = '22023'; END IF;
    IF p_to - p_from > 366 THEN RAISE EXCEPTION 'Choose up to a year' USING ERRCODE = '22023'; END IF;
    WITH mem AS (
        SELECT m.id, m.display_name, m.status FROM seller_members m WHERE m.seller_id = p_seller_id),
    visits AS (
        SELECT v.member_id, v.customer_id, v.check_in_at::DATE AS d FROM field_visits v
         WHERE v.seller_id = p_seller_id AND v.member_id IS NOT NULL AND v.check_in_at::DATE BETWEEN p_from AND p_to),
    orders AS (
        SELECT so.rep_member_id AS member_id, so.customer_id, so.rep_booked_total, so.status, so.invoice_id
          FROM sales_orders so
         WHERE so.seller_id = p_seller_id AND so.rep_member_id IS NOT NULL AND so.status <> 'cancelled'
           AND so.created_at::DATE BETWEEN p_from AND p_to),
    stops AS (
        SELECT r.member_id, count(*) AS n FROM rep_route_stops s JOIN rep_routes r ON r.id = s.route_id
         WHERE s.seller_id = p_seller_id AND s.route_date BETWEEN p_from AND p_to AND s.status IN ('pending', 'visited', 'skipped')
         GROUP BY 1),
    receipts AS (
        SELECT cr.collected_by_member_id AS member_id, lower(COALESCE(cr.payment_method, 'cash')) AS method, cr.amount
          FROM customer_receipts cr
         WHERE cr.seller_id = p_seller_id AND cr.collected_by_member_id IS NOT NULL AND cr.status = 'completed'
           AND cr.payment_date BETWEEN p_from AND p_to),
    handed AS (
        SELECT h.member_id, SUM(h.cash_counted) AS cash, SUM(h.cheques_amount) AS cheques FROM rep_handovers h
         WHERE h.seller_id = p_seller_id AND h.created_at::DATE BETWEEN p_from AND p_to GROUP BY 1)
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'member_id', mem.id, 'name', mem.display_name, 'status', mem.status,
               'assigned_stops', COALESCE((SELECT n FROM stops WHERE stops.member_id = mem.id), 0),
               'visits', (SELECT count(*) FROM visits WHERE visits.member_id = mem.id),
               'visited_shops', (SELECT count(DISTINCT customer_id) FROM visits WHERE visits.member_id = mem.id),
               'ordering_shops', (SELECT count(DISTINCT v.customer_id) FROM visits v
                                   WHERE v.member_id = mem.id AND EXISTS (SELECT 1 FROM orders o WHERE o.member_id = mem.id AND o.customer_id = v.customer_id)),
               'orders', (SELECT count(*) FROM orders WHERE orders.member_id = mem.id),
               'held_orders', (SELECT count(*) FROM orders WHERE orders.member_id = mem.id AND orders.status = 'draft'),
               'booked', (SELECT COALESCE(SUM(rep_booked_total), 0) FROM orders WHERE orders.member_id = mem.id),
               'delivered', (SELECT COALESCE(SUM(i.total_amount), 0) FROM orders o JOIN invoices i ON i.id = o.invoice_id
                              WHERE o.member_id = mem.id AND i.status <> 'cancelled'),
               'returns', (SELECT COALESCE(SUM(COALESCE(i.credited_amount, 0)), 0) FROM orders o JOIN invoices i ON i.id = o.invoice_id
                            WHERE o.member_id = mem.id AND i.status <> 'cancelled'),
               'collected', (SELECT COALESCE(jsonb_object_agg(method, amt), '{}'::JSONB) FROM (SELECT method, SUM(amount) amt FROM receipts
                               WHERE receipts.member_id = mem.id GROUP BY 1) t),
               'collected_total', (SELECT COALESCE(SUM(amount), 0) FROM receipts WHERE receipts.member_id = mem.id),
               'handed_cash', COALESCE((SELECT cash FROM handed WHERE handed.member_id = mem.id), 0),
               'handed_cheques', COALESCE((SELECT cheques FROM handed WHERE handed.member_id = mem.id), 0),
               'cash_in_hand', (erp_rep_custody(p_seller_id, mem.id)->>'cash')::NUMERIC,
               'shortage_open', (erp_rep_custody(p_seller_id, mem.id)->>'shortage_open')::NUMERIC)
             ORDER BY mem.display_name), '[]'::JSONB)
      INTO v_rows FROM mem;
    -- Conversion: distinct visited shops that ordered / distinct visited shops.
    SELECT COALESCE(jsonb_agg(x || jsonb_build_object('conversion',
               CASE WHEN (x->>'visited_shops')::INT = 0 THEN NULL
                    ELSE ROUND(100.0 * (x->>'ordering_shops')::INT / (x->>'visited_shops')::INT, 1) END)), '[]'::JSONB)
      INTO v_rows FROM jsonb_array_elements(v_rows) x;
    SELECT jsonb_build_object('visits', count(*), 'visited_shops', count(DISTINCT v.customer_id))
      INTO v_unassigned FROM field_visits v
     WHERE v.seller_id = p_seller_id AND v.member_id IS NULL AND v.check_in_at::DATE BETWEEN p_from AND p_to;
    RETURN jsonb_build_object('from', p_from, 'to', p_to, 'members', v_rows, 'unassigned', v_unassigned);
END;
$$;

DO $$
DECLARE v_fn TEXT;
BEGIN
    REVOKE ALL ON FUNCTION erp_rep_custody(uuid, uuid) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION erp_rep_custody(uuid, uuid) TO service_role;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_rep_cash(uuid)', 'erp_team_cash(uuid)',
        'erp_record_handover(uuid, uuid, numeric, boolean, text, text)',
        'erp_resolve_handover_shortage(uuid, uuid, text, numeric, text, text, text)',
        'erp_field_report(uuid, date, date)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
