-- Customer statements, receivables ageing, promises / disputes and payment reminders.
--
-- STATEMENT (erp_customer_statement): opening balance before the period, then every
-- sales bill (debit), credit note (credit) and payment (credit; cancelled ones left out)
-- in date order with a running balance, and the closing balance. Each document once.
--
-- AGEING (erp_receivables_ageing): each customer's open sales-bill balances by days past
-- due (due date, else bill date + credit days, else bill date): current (not yet due),
-- 1-30, 31-60, 61-90, over 90. Each bill in exactly one bucket.
--
-- PROMISES AND DISPUTES (customer_collection_notes): a promise to pay by a date, a
-- dispute (stops reminders until resolved), or a plain note. A promise whose date has
-- passed while money is still due is shown as broken.
--
-- REMINDERS (payment_reminders = the outbox, one row per message):
--   * Manual: "Send reminder" queues one (at most one per customer per day).
--   * Scheduled: erp_schedule_payment_reminders(), run by pg_cron, queues one for each
--     customer with a bill exactly N days past due (N from the seller's after_due_days,
--     e.g. 1, 7, 15, 30) or due in before_due_days, when the seller switched reminders
--     on. One per customer per day (unique occurrence key).
--   * Sending is done by the payment-reminders edge function, which claims queued rows
--     (erp_claim_payment_reminders, SKIP LOCKED) and RE-CHECKS each one at that moment:
--     still owing at least the seller's minimum, not opted out, no open dispute, no
--     promise still in date, a valid phone. Anything else is suppressed with its reason.
--     It sends only between 09:00 and 20:00 IST. A send whose outcome is unknown
--     (timeout) is never retried blindly: it stays 'unknown' for the seller to check.
--   Nothing is sent until the WhatsApp template is approved and set in
--   whatsapp_template_config (PAYMENT_REMINDER.msg91_template_name).
--
-- Depends on: 20261226000000 (credit_days, receipts).

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
ALTER TABLE customers ADD COLUMN IF NOT EXISTS reminders_opt_out BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS customer_collection_notes (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    customer_id   UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    kind          TEXT NOT NULL CHECK (kind IN ('promise', 'dispute', 'note')),
    invoice_id    UUID REFERENCES invoices(id) ON DELETE SET NULL,
    amount        NUMERIC(15,2) CHECK (amount IS NULL OR amount > 0),
    promise_date  DATE,
    note          TEXT CHECK (note IS NULL OR length(note) <= 1000),
    status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'kept', 'broken', 'resolved')),
    created_by    UUID,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at     TIMESTAMPTZ,
    CONSTRAINT customer_collection_notes_promise CHECK (kind <> 'promise' OR promise_date IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_collection_notes_customer ON customer_collection_notes (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_collection_notes_open ON customer_collection_notes (seller_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS seller_reminder_settings (
    seller_id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    enabled           BOOLEAN NOT NULL DEFAULT FALSE,
    before_due_days   INT CHECK (before_due_days IS NULL OR before_due_days BETWEEN 1 AND 30),
    after_due_days    INT[] NOT NULL DEFAULT ARRAY[1, 7, 15, 30],
    min_amount        NUMERIC(15,2) NOT NULL DEFAULT 1 CHECK (min_amount > 0),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_reminders (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    customer_id        UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    trigger            TEXT NOT NULL CHECK (trigger IN ('manual', 'scheduled')),
    occurrence_key     TEXT NOT NULL,
    status             TEXT NOT NULL DEFAULT 'queued'
                       CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'unknown', 'suppressed', 'cancelled')),
    reason             TEXT,
    phone              TEXT,
    amount_due         NUMERIC(15,2),
    overdue_amount     NUMERIC(15,2),
    attempts           INT NOT NULL DEFAULT 0,
    provider_message_id TEXT,
    provider_response  TEXT,
    queued_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    claimed_at         TIMESTAMPTZ,
    sent_at            TIMESTAMPTZ,
    created_by         UUID,
    CONSTRAINT payment_reminders_once UNIQUE (seller_id, customer_id, occurrence_key)
);
CREATE INDEX IF NOT EXISTS idx_payment_reminders_queue ON payment_reminders (queued_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_payment_reminders_customer ON payment_reminders (customer_id, queued_at DESC);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['customer_collection_notes', 'seller_reminder_settings', 'payment_reminders'] LOOP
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
-- 2. Statement and ageing
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_customer_statement(p_seller_id UUID, p_customer_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    c RECORD;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN
        RAISE EXCEPTION 'Choose a period (from before to)' USING ERRCODE = '22023';
    END IF;
    SELECT business_name, phone_number, gst_number, address INTO c FROM customers WHERE id = p_customer_id;

    -- Every money event for the customer: bills and credit notes on their date,
    -- payments received (not cancelled) on their payment date.
    WITH ev AS (
        SELECT i.invoice_date AS d,
               CASE WHEN i.reverses_invoice_id IS NULL THEN 'bill' ELSE 'credit_note' END AS kind,
               i.invoice_number::TEXT AS ref, i.id AS doc_id,
               CASE WHEN i.reverses_invoice_id IS NULL THEN i.total_amount ELSE 0 END AS debit,
               CASE WHEN i.reverses_invoice_id IS NULL THEN 0 ELSE -i.total_amount END AS credit,
               i.invoice_date::TEXT || ':1:' || i.invoice_number AS sort
          FROM invoices i
         WHERE i.seller_id = p_seller_id AND i.customer_id = p_customer_id AND i.invoice_type = 'sales'
           AND i.status NOT IN ('draft', 'cancelled') AND i.invoice_date <= p_to
        UNION ALL
        -- One line per receipt (however many bills it paid), one per single payment.
        SELECT MIN(p.payment_date), 'payment',
               COALESCE(MAX(r.receipt_number), MAX(p.payment_number::TEXT)) || ' (' ||
                   string_agg(i.invoice_number::TEXT, ', ' ORDER BY i.invoice_number) || ')',
               COALESCE(p.receipt_id, MIN(p.id::TEXT)::UUID), 0, SUM(p.amount),
               MIN(p.payment_date)::TEXT || ':2:' || COALESCE(MAX(r.receipt_number), MAX(p.payment_number::TEXT), '')
          FROM payments p
          LEFT JOIN customer_receipts r ON r.id = p.receipt_id
          LEFT JOIN invoices i ON i.id = p.invoice_id
         WHERE p.seller_id = p_seller_id AND p.customer_id = p_customer_id AND p.payment_type = 'received'
           AND COALESCE(p.status, 'completed') <> 'cancelled' AND p.payment_date <= p_to
         GROUP BY COALESCE(p.receipt_id, p.id), p.receipt_id),
    opening AS (SELECT COALESCE(SUM(debit - credit), 0) AS o FROM ev WHERE d < p_from),
    period AS (
        SELECT ev.*, SUM(debit - credit) OVER (ORDER BY sort ROWS UNBOUNDED PRECEDING) AS run
          FROM ev WHERE d BETWEEN p_from AND p_to)
    SELECT jsonb_build_object(
        'customer', jsonb_build_object('id', p_customer_id, 'name', c.business_name, 'phone', c.phone_number,
                                       'gstin', c.gst_number, 'address', c.address),
        'from', p_from, 'to', p_to,
        'opening_balance', o.o,
        'total_billed', COALESCE((SELECT SUM(debit) FROM period), 0),
        'total_received', COALESCE((SELECT SUM(credit) FROM period WHERE kind = 'payment'), 0),
        'total_credited', COALESCE((SELECT SUM(credit) FROM period WHERE kind = 'credit_note'), 0),
        'closing_balance', o.o + COALESCE((SELECT SUM(debit - credit) FROM period), 0),
        'lines', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                     'date', d, 'kind', kind, 'reference', ref, 'document_id', doc_id,
                     'debit', debit, 'credit', credit, 'balance', o.o + run) ORDER BY sort) FROM period), '[]'::JSONB))
      INTO v_result FROM opening o;
    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION erp_receivables_ageing(p_seller_id UUID, p_as_of DATE DEFAULT NULL)
RETURNS TABLE (customer_id UUID, customer_name TEXT, phone TEXT, bills INT, total NUMERIC,
               not_due NUMERIC, d1_30 NUMERIC, d31_60 NUMERIC, d61_90 NUMERIC, d90_plus NUMERIC,
               oldest_days INT, promise_date DATE, promise_broken BOOLEAN, disputed BOOLEAN,
               opted_out BOOLEAN, last_reminder_at TIMESTAMPTZ, last_reminder_status TEXT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_on DATE := COALESCE(p_as_of, CURRENT_DATE);
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    WITH open_bills AS (
        SELECT i.customer_id AS cid,
               i.total_amount - COALESCE(i.paid_amount, 0) - COALESCE(i.credited_amount, 0) AS bal,
               v_on - COALESCE(i.due_date, i.invoice_date + COALESCE(c.credit_days, 0)) AS late
          FROM invoices i JOIN customers c ON c.id = i.customer_id
         WHERE i.seller_id = p_seller_id AND i.invoice_type = 'sales' AND i.reverses_invoice_id IS NULL
           AND i.status NOT IN ('draft', 'cancelled')
           AND i.total_amount - COALESCE(i.paid_amount, 0) - COALESCE(i.credited_amount, 0) > 0.005)
    SELECT c.id, c.business_name, c.phone_number, COUNT(*)::INT, SUM(b.bal),
           COALESCE(SUM(b.bal) FILTER (WHERE b.late <= 0), 0),
           COALESCE(SUM(b.bal) FILTER (WHERE b.late BETWEEN 1 AND 30), 0),
           COALESCE(SUM(b.bal) FILTER (WHERE b.late BETWEEN 31 AND 60), 0),
           COALESCE(SUM(b.bal) FILTER (WHERE b.late BETWEEN 61 AND 90), 0),
           COALESCE(SUM(b.bal) FILTER (WHERE b.late > 90), 0),
           GREATEST(MAX(b.late), 0)::INT,
           (SELECT MAX(n.promise_date) FROM customer_collection_notes n
             WHERE n.customer_id = c.id AND n.kind = 'promise' AND n.status = 'open'),
           EXISTS (SELECT 1 FROM customer_collection_notes n
                    WHERE n.customer_id = c.id AND n.kind = 'promise' AND n.status = 'open' AND n.promise_date < v_on),
           EXISTS (SELECT 1 FROM customer_collection_notes n
                    WHERE n.customer_id = c.id AND n.kind = 'dispute' AND n.status = 'open'),
           c.reminders_opt_out,
           (SELECT MAX(COALESCE(r.sent_at, r.queued_at)) FROM payment_reminders r WHERE r.customer_id = c.id),
           (SELECT r.status FROM payment_reminders r WHERE r.customer_id = c.id ORDER BY r.queued_at DESC LIMIT 1)
      FROM open_bills b JOIN customers c ON c.id = b.cid
     GROUP BY c.id, c.business_name, c.phone_number, c.reminders_opt_out;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Promises, disputes, notes
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_collection_note(
    p_seller_id UUID, p_customer_id UUID, p_kind TEXT, p_note TEXT DEFAULT NULL,
    p_amount NUMERIC DEFAULT NULL, p_promise_date DATE DEFAULT NULL, p_invoice_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    PERFORM erp_require_same_seller('invoices', p_invoice_id, p_seller_id, 'Invoice');
    IF p_kind NOT IN ('promise', 'dispute', 'note') THEN
        RAISE EXCEPTION 'Kind must be promise, dispute or note' USING ERRCODE = '22023';
    END IF;
    IF p_kind = 'promise' AND (p_promise_date IS NULL OR p_promise_date < CURRENT_DATE) THEN
        RAISE EXCEPTION 'A promise needs a date from today on' USING ERRCODE = '22023';
    END IF;
    IF p_kind <> 'promise' AND length(btrim(COALESCE(p_note, ''))) < 2 THEN
        RAISE EXCEPTION 'Write what was said' USING ERRCODE = '22023';
    END IF;
    IF p_amount IS NOT NULL AND (p_amount <= 0 OR p_amount <> round(p_amount, 2)) THEN
        RAISE EXCEPTION 'The amount must be more than 0, in rupees and paise' USING ERRCODE = '22023';
    END IF;
    -- A new promise replaces an older open one.
    IF p_kind = 'promise' THEN
        UPDATE customer_collection_notes SET status = 'broken', closed_at = NOW()
         WHERE customer_id = p_customer_id AND kind = 'promise' AND status = 'open';
    END IF;
    INSERT INTO customer_collection_notes (seller_id, customer_id, kind, invoice_id, amount, promise_date, note, created_by)
    VALUES (p_seller_id, p_customer_id, p_kind, p_invoice_id, p_amount, p_promise_date,
            NULLIF(btrim(COALESCE(p_note, '')), ''), auth.uid())
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('note_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_close_collection_note(p_seller_id UUID, p_note_id UUID, p_status TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_kind TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT kind INTO v_kind FROM customer_collection_notes WHERE id = p_note_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Note % not found', p_note_id USING ERRCODE = 'P0002'; END IF;
    IF p_status NOT IN ('kept', 'broken', 'resolved') OR (v_kind <> 'promise' AND p_status <> 'resolved') THEN
        RAISE EXCEPTION 'A promise is kept or broken; a dispute or note is resolved' USING ERRCODE = '22023';
    END IF;
    UPDATE customer_collection_notes SET status = p_status, closed_at = NOW() WHERE id = p_note_id;
    RETURN jsonb_build_object('note_id', p_note_id, 'status', p_status);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Reminder settings, opt-out, queueing
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_reminder_settings(
    p_seller_id UUID, p_enabled BOOLEAN, p_after_due_days INT[], p_before_due_days INT DEFAULT NULL,
    p_min_amount NUMERIC DEFAULT 1)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_days INT[];
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT COALESCE(array_agg(DISTINCT d ORDER BY d), ARRAY[]::INT[]) INTO v_days
      FROM unnest(COALESCE(p_after_due_days, ARRAY[]::INT[])) d;
    IF EXISTS (SELECT 1 FROM unnest(v_days) d WHERE d < 0 OR d > 365) OR cardinality(v_days) > 10 THEN
        RAISE EXCEPTION 'Days after the due date: up to 10 values from 0 to 365' USING ERRCODE = '22023';
    END IF;
    IF p_before_due_days IS NOT NULL AND (p_before_due_days < 1 OR p_before_due_days > 30) THEN
        RAISE EXCEPTION 'Days before the due date: 1 to 30' USING ERRCODE = '22023';
    END IF;
    IF p_min_amount IS NULL OR p_min_amount <= 0 THEN
        RAISE EXCEPTION 'The minimum amount must be more than 0' USING ERRCODE = '22023';
    END IF;
    IF COALESCE(p_enabled, FALSE) AND cardinality(v_days) = 0 AND p_before_due_days IS NULL THEN
        RAISE EXCEPTION 'Choose when reminders go out' USING ERRCODE = '22023';
    END IF;
    INSERT INTO seller_reminder_settings (seller_id, enabled, before_due_days, after_due_days, min_amount, updated_at)
    VALUES (p_seller_id, COALESCE(p_enabled, FALSE), p_before_due_days, v_days, p_min_amount, NOW())
    ON CONFLICT (seller_id) DO UPDATE SET enabled = EXCLUDED.enabled, before_due_days = EXCLUDED.before_due_days,
        after_due_days = EXCLUDED.after_due_days, min_amount = EXCLUDED.min_amount, updated_at = NOW();
    RETURN (SELECT to_jsonb(s) FROM seller_reminder_settings s WHERE s.seller_id = p_seller_id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_set_reminder_opt_out(p_seller_id UUID, p_customer_id UUID, p_opt_out BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    UPDATE customers SET reminders_opt_out = COALESCE(p_opt_out, FALSE), updated_at = NOW() WHERE id = p_customer_id;
    IF COALESCE(p_opt_out, FALSE) THEN
        UPDATE payment_reminders SET status = 'cancelled', reason = 'customer opted out'
         WHERE customer_id = p_customer_id AND status = 'queued';
    END IF;
    RETURN jsonb_build_object('customer_id', p_customer_id, 'reminders_opt_out', COALESCE(p_opt_out, FALSE));
END;
$$;

-- Why a reminder must not go to this customer now (NULL = it may).
CREATE OR REPLACE FUNCTION erp_reminder_block_reason(p_customer_id UUID, p_min_amount NUMERIC DEFAULT 1)
RETURNS TEXT LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    c RECORD;
    v_due NUMERIC;
BEGIN
    SELECT id, seller_id, phone_number, reminders_opt_out INTO c FROM customers WHERE id = p_customer_id;
    IF NOT FOUND THEN RETURN 'customer not found'; END IF;
    IF c.reminders_opt_out THEN RETURN 'customer opted out'; END IF;
    IF erp_normalize_phone(c.phone_number) IS NULL OR length(erp_normalize_phone(c.phone_number)) <> 10 THEN
        RETURN 'no valid mobile number';
    END IF;
    SELECT COALESCE(SUM(total_amount - COALESCE(paid_amount, 0) - COALESCE(credited_amount, 0)), 0) INTO v_due
      FROM invoices WHERE seller_id = c.seller_id AND customer_id = c.id AND invoice_type = 'sales'
       AND reverses_invoice_id IS NULL AND status NOT IN ('draft', 'cancelled')
       AND total_amount - COALESCE(paid_amount, 0) - COALESCE(credited_amount, 0) > 0.005;
    IF v_due < GREATEST(COALESCE(p_min_amount, 1), 0.01) THEN RETURN 'nothing due'; END IF;
    IF EXISTS (SELECT 1 FROM customer_collection_notes WHERE customer_id = c.id AND kind = 'dispute' AND status = 'open') THEN
        RETURN 'open dispute';
    END IF;
    IF EXISTS (SELECT 1 FROM customer_collection_notes WHERE customer_id = c.id AND kind = 'promise' AND status = 'open'
                  AND promise_date >= CURRENT_DATE) THEN
        RETURN 'promised to pay';
    END IF;
    RETURN NULL;
END;
$$;

-- "Send reminder" from the console: queue one now (one per customer per day).
CREATE OR REPLACE FUNCTION erp_queue_payment_reminder(p_seller_id UUID, p_customer_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_block TEXT;
    v_row payment_reminders%ROWTYPE;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    v_block := erp_reminder_block_reason(p_customer_id, 0.01);
    IF v_block IS NOT NULL THEN
        RAISE EXCEPTION 'REMINDER_BLOCKED: no reminder: %', v_block USING ERRCODE = 'check_violation';
    END IF;
    INSERT INTO payment_reminders (seller_id, customer_id, trigger, occurrence_key, created_by)
    VALUES (p_seller_id, p_customer_id, 'manual', 'manual:' || CURRENT_DATE::TEXT, auth.uid())
    ON CONFLICT (seller_id, customer_id, occurrence_key) DO NOTHING;
    SELECT * INTO v_row FROM payment_reminders
     WHERE seller_id = p_seller_id AND customer_id = p_customer_id AND occurrence_key = 'manual:' || CURRENT_DATE::TEXT;
    RETURN jsonb_build_object('reminder_id', v_row.id, 'status', v_row.status,
                              'already_today', v_row.queued_at < NOW() - INTERVAL '1 second');
END;
$$;

-- Daily (pg_cron): queue scheduled reminders for every seller who switched them on.
CREATE OR REPLACE FUNCTION erp_schedule_payment_reminders(p_on DATE DEFAULT NULL)
RETURNS INT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_on DATE := COALESCE(p_on, CURRENT_DATE);
    v_n INT;
BEGIN
    WITH due AS (
        SELECT DISTINCT i.seller_id, i.customer_id
          FROM invoices i
          JOIN customers c ON c.id = i.customer_id
          JOIN seller_reminder_settings s ON s.seller_id = i.seller_id AND s.enabled
         WHERE i.invoice_type = 'sales' AND i.reverses_invoice_id IS NULL AND i.status NOT IN ('draft', 'cancelled')
           AND i.total_amount - COALESCE(i.paid_amount, 0) - COALESCE(i.credited_amount, 0) > 0.005
           AND ((v_on - COALESCE(i.due_date, i.invoice_date + COALESCE(c.credit_days, 0))) = ANY (s.after_due_days)
                OR (s.before_due_days IS NOT NULL
                    AND (COALESCE(i.due_date, i.invoice_date + COALESCE(c.credit_days, 0)) - v_on) = s.before_due_days))
           AND NOT c.reminders_opt_out)
    INSERT INTO payment_reminders (seller_id, customer_id, trigger, occurrence_key)
    SELECT seller_id, customer_id, 'scheduled', 'scheduled:' || v_on::TEXT FROM due
    ON CONFLICT (seller_id, customer_id, occurrence_key) DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    -- A queued reminder nobody could send within 3 days is out of date.
    UPDATE payment_reminders SET status = 'cancelled', reason = 'not sent within 3 days'
     WHERE status = 'queued' AND queued_at < NOW() - INTERVAL '3 days';
    RETURN v_n;
END;
$$;

-- Sender (edge function, service role): take up to p_limit queued reminders, re-check
-- each now, suppress the ones that must not go, and return the rest with the message
-- values. p_seller_id limits it to one seller (console "send now").
CREATE OR REPLACE FUNCTION erp_claim_payment_reminders(p_limit INT DEFAULT 50, p_seller_id UUID DEFAULT NULL)
RETURNS TABLE (reminder_id UUID, phone TEXT, customer_name TEXT, seller_name TEXT, seller_phone TEXT,
               amount_due NUMERIC, overdue_amount NUMERIC, oldest_days INT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    r RECORD;
    v_block TEXT;
    v_min NUMERIC;
    e JSONB;
BEGIN
    FOR r IN
        SELECT pr.* FROM payment_reminders pr
         WHERE pr.status = 'queued' AND (p_seller_id IS NULL OR pr.seller_id = p_seller_id)
         ORDER BY pr.queued_at
         LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200)
         FOR UPDATE SKIP LOCKED
    LOOP
        SELECT min_amount INTO v_min FROM seller_reminder_settings WHERE seller_id = r.seller_id;
        v_block := erp_reminder_block_reason(r.customer_id, CASE WHEN r.trigger = 'manual' THEN 0.01 ELSE COALESCE(v_min, 1) END);
        IF v_block IS NOT NULL THEN
            UPDATE payment_reminders SET status = 'suppressed', reason = v_block, claimed_at = NOW() WHERE id = r.id;
            CONTINUE;
        END IF;
        e := erp_customer_exposure_core(r.customer_id);
        UPDATE payment_reminders SET status = 'sending', claimed_at = NOW(), attempts = attempts + 1,
               amount_due = (e->>'invoiced_outstanding')::NUMERIC, overdue_amount = (e->>'overdue_amount')::NUMERIC,
               phone = (SELECT erp_normalize_phone(phone_number) FROM customers WHERE id = r.customer_id)
         WHERE id = r.id;
        RETURN QUERY
        SELECT r.id, erp_normalize_phone(c.phone_number), c.business_name,
               COALESCE(sd.business_name, 'Your supplier'), sp.phone_number,
               (e->>'invoiced_outstanding')::NUMERIC, (e->>'overdue_amount')::NUMERIC, (e->>'oldest_overdue_days')::INT
          FROM customers c
          LEFT JOIN seller_details sd ON sd.user_id = r.seller_id
          LEFT JOIN profiles sp ON sp.id = r.seller_id
         WHERE c.id = r.customer_id;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION erp_finish_payment_reminder(p_reminder_id UUID, p_status TEXT, p_message_id TEXT DEFAULT NULL, p_response TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_status NOT IN ('sent', 'failed', 'unknown', 'queued') THEN
        RAISE EXCEPTION 'Status must be sent, failed, unknown or queued' USING ERRCODE = '22023';
    END IF;
    UPDATE payment_reminders SET status = p_status, provider_message_id = p_message_id,
           provider_response = left(p_response, 1000),
           reason = CASE WHEN p_status IN ('failed', 'unknown') THEN left(p_response, 300) ELSE reason END,
           sent_at = CASE WHEN p_status = 'sent' THEN NOW() ELSE sent_at END
     WHERE id = p_reminder_id AND status = 'sending';
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. The WhatsApp template row (approved template name set later, by the owner)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.whatsapp_template_config') IS NOT NULL THEN
        UPDATE whatsapp_template_config
           SET variable_mapping = '{"1":"customerName","2":"sellerName","3":"amountDue","4":"overdueAmount","5":"sellerPhone"}'::JSONB,
               variable_count = 5,
               description = 'Seller console payment reminder (payment-reminders edge function). Needs msg91_template_name.',
               updated_at = NOW()
         WHERE template_key = 'PAYMENT_REMINDER';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_reminder_block_reason(uuid, numeric)',
        'erp_schedule_payment_reminders(date)',
        'erp_claim_payment_reminders(integer, uuid)',
        'erp_finish_payment_reminder(uuid, text, text, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_customer_statement(uuid, uuid, date, date)',
        'erp_receivables_ageing(uuid, date)',
        'erp_save_collection_note(uuid, uuid, text, text, numeric, date, uuid)',
        'erp_close_collection_note(uuid, uuid, text)',
        'erp_save_reminder_settings(uuid, boolean, integer[], integer, numeric)',
        'erp_set_reminder_opt_out(uuid, uuid, boolean)',
        'erp_queue_payment_reminder(uuid, uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
