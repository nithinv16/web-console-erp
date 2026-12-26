-- Bank reconciliation (F13): import a bank statement, match each bank line to what the
-- books already hold, and close the statement only when it adds up.
--
-- BOOK ENTRIES (what a bank line can be matched to; matching never creates income):
--   receipt          customer_receipts (one deposit for several bills), not reversed   +
--   payment          payments not part of a receipt and not cancelled: received +, made -
--                    (supplier credits, method 'supplier_credit', move no money: left out)
--   expense          paid expenses                                                       -
--   claim_cash       money a supplier paid on a claim (supplier_claim_settlements cash)  +
-- A bank fee is the only thing a match can add: an explicit fee entered on the match
-- becomes one paid expense "Bank charges", linked to the match and removed if the match
-- is undone.
--
-- MATCHING: a match takes parts of one or more bank lines and parts of one or more book
-- entries (split / group). Signed bank amounts must equal signed book amounts less the
-- fee, to the paisa; no line or entry is ever used beyond its amount (checked with rows
-- locked). Suggestions (same amount and sign; reference found in the bank text, or
-- dates within 7 days) are only suggestions: the seller approves each one.
--
-- IMPORT: one file per account once (file hash); a row with a bank reference that is
-- already in an earlier statement of the account (same date, amount, reference) is
-- skipped; a row without a reference that looks like an earlier one is imported but
-- flagged for review.
--
-- CLOSE: every line matched, excluded as a duplicate, or approved as outstanding (with
-- reason and next review date), and opening + movements = closing. A closed statement is
-- locked; reopening it is recorded.

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bank_accounts (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name           TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
    bank_name      TEXT CHECK (bank_name IS NULL OR length(bank_name) <= 80),
    account_last4  TEXT CHECK (account_last4 IS NULL OR account_last4 ~ '^[0-9A-Za-z]{2,6}$'),
    ifsc           TEXT CHECK (ifsc IS NULL OR ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_accounts_name ON bank_accounts (seller_id, lower(btrim(name)));

CREATE TABLE IF NOT EXISTS bank_statements (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    bank_account_id  UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    file_name        TEXT CHECK (file_name IS NULL OR length(file_name) <= 200),
    file_hash        TEXT CHECK (file_hash IS NULL OR length(file_hash) <= 128),
    period_from      DATE,
    period_to        DATE,
    opening_balance  NUMERIC(16,2) NOT NULL,
    closing_balance  NUMERIC(16,2) NOT NULL,
    status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    rows_imported    INT NOT NULL DEFAULT 0,
    rows_skipped     INT NOT NULL DEFAULT 0,
    closed_at        TIMESTAMPTZ,
    closed_by        UUID,
    close_note       TEXT,
    created_by       UUID,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_statements_file ON bank_statements (bank_account_id, file_hash) WHERE file_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bank_statements_account ON bank_statements (bank_account_id, period_from DESC);

CREATE TABLE IF NOT EXISTS bank_statement_lines (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id           UUID NOT NULL,
    statement_id        UUID NOT NULL REFERENCES bank_statements(id) ON DELETE CASCADE,
    bank_account_id     UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    line_no             INT NOT NULL,
    txn_date            DATE NOT NULL,
    description         TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 500),
    reference           TEXT CHECK (reference IS NULL OR length(reference) <= 120),
    amount              NUMERIC(16,2) NOT NULL CHECK (amount <> 0),    -- money in +, out -
    balance             NUMERIC(16,2),
    fingerprint         TEXT NOT NULL,
    possible_duplicate  BOOLEAN NOT NULL DEFAULT FALSE,
    duplicate_of        UUID REFERENCES bank_statement_lines(id) ON DELETE SET NULL,
    review              TEXT NOT NULL DEFAULT 'none' CHECK (review IN ('none', 'outstanding', 'excluded')),
    review_reason       TEXT CHECK (review_reason IS NULL OR length(review_reason) <= 500),
    next_review_date    DATE,
    added_manually      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bank_lines_statement ON bank_statement_lines (statement_id, line_no);
CREATE INDEX IF NOT EXISTS idx_bank_lines_account_ref ON bank_statement_lines (bank_account_id, reference);
CREATE INDEX IF NOT EXISTS idx_bank_lines_account_fp ON bank_statement_lines (bank_account_id, fingerprint);

CREATE TABLE IF NOT EXISTS bank_match_groups (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id       UUID NOT NULL,
    statement_id    UUID NOT NULL REFERENCES bank_statements(id) ON DELETE CASCADE,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unmatched')),
    fee_amount      NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
    fee_expense_id  UUID,
    note            TEXT CHECK (note IS NULL OR length(note) <= 500),
    created_by      UUID,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    unmatched_at    TIMESTAMPTZ,
    unmatched_by    UUID,
    unmatch_reason  TEXT
);
CREATE INDEX IF NOT EXISTS idx_bank_match_groups_statement ON bank_match_groups (statement_id, status);

CREATE TABLE IF NOT EXISTS bank_match_items (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id  UUID NOT NULL,
    group_id   UUID NOT NULL REFERENCES bank_match_groups(id) ON DELETE CASCADE,
    line_id    UUID REFERENCES bank_statement_lines(id) ON DELETE CASCADE,
    book_type  TEXT CHECK (book_type IS NULL OR book_type IN ('receipt', 'payment', 'expense', 'claim_cash')),
    book_id    UUID,
    amount     NUMERIC(16,2) NOT NULL CHECK (amount <> 0),   -- signed like the bank / book
    CONSTRAINT bank_match_items_side CHECK ((line_id IS NOT NULL) <> (book_id IS NOT NULL)),
    CONSTRAINT bank_match_items_book CHECK (book_id IS NULL OR book_type IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_bank_match_items_line ON bank_match_items (line_id);
CREATE INDEX IF NOT EXISTS idx_bank_match_items_book ON bank_match_items (book_type, book_id);
CREATE INDEX IF NOT EXISTS idx_bank_match_items_group ON bank_match_items (group_id);

CREATE TABLE IF NOT EXISTS bank_recon_events (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id     UUID NOT NULL,
    statement_id  UUID REFERENCES bank_statements(id) ON DELETE CASCADE,
    kind          TEXT NOT NULL,
    note          TEXT,
    details       JSONB,
    actor         UUID,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bank_recon_events_statement ON bank_recon_events (statement_id, created_at);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['bank_accounts', 'bank_statements', 'bank_statement_lines', 'bank_match_groups',
                               'bank_match_items', 'bank_recon_events'] LOOP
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
-- 2. Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_bank_norm(p TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$ SELECT NULLIF(regexp_replace(upper(COALESCE(p, '')), '[^A-Z0-9]', '', 'g'), ''); $$;

CREATE OR REPLACE FUNCTION erp_bank_event(p_seller_id UUID, p_statement_id UUID, p_kind TEXT, p_note TEXT, p_details JSONB)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    INSERT INTO bank_recon_events (seller_id, statement_id, kind, note, details, actor)
    VALUES (p_seller_id, p_statement_id, p_kind, NULLIF(btrim(COALESCE(p_note, '')), ''), p_details, auth.uid());
$$;

-- Every book entry that can meet the bank, signed (money in +), with what is already matched.
CREATE OR REPLACE FUNCTION erp_bank_book_rows(p_seller_id UUID)
RETURNS TABLE (book_type TEXT, book_id UUID, entry_date DATE, amount NUMERIC, number TEXT, reference TEXT,
               party TEXT, method TEXT, matched NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    WITH e AS (
        SELECT 'receipt'::TEXT bt, r.id, r.payment_date d, r.amount::NUMERIC a, r.receipt_number::TEXT num,
               r.reference_number::TEXT ref, c.business_name::TEXT party, r.payment_method::TEXT m
          FROM customer_receipts r LEFT JOIN customers c ON c.id = r.customer_id
         WHERE r.seller_id = p_seller_id AND COALESCE(r.status, 'active') <> 'reversed'
        UNION ALL
        SELECT 'payment', p.id, p.payment_date,
               CASE WHEN p.payment_type = 'made' THEN -p.amount ELSE p.amount END,
               p.payment_number::TEXT, p.reference_number::TEXT,
               COALESCE(c.business_name, s.name)::TEXT, p.payment_method::TEXT
          FROM payments p LEFT JOIN customers c ON c.id = p.customer_id LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.seller_id = p_seller_id AND p.receipt_id IS NULL AND COALESCE(p.status, 'completed') <> 'cancelled'
           AND COALESCE(p.payment_method, '') <> 'supplier_credit'
        UNION ALL
        SELECT 'expense', x.id, x.expense_date, -x.amount, x.expense_number, x.reference_number,
               COALESCE(x.vendor_name, x.category), x.payment_method
          FROM expenses x WHERE x.seller_id = p_seller_id AND x.status = 'paid'
        UNION ALL
        SELECT 'claim_cash', st.id, st.settled_on, st.amount, cl.claim_number, st.reference, sup.name::TEXT, st.method
          FROM supplier_claim_settlements st JOIN supplier_claims cl ON cl.id = st.claim_id
          LEFT JOIN suppliers sup ON sup.id = cl.supplier_id
         WHERE st.seller_id = p_seller_id AND st.kind = 'cash' AND st.status = 'active')
    SELECT e.bt, e.id, e.d, e.a, e.num, e.ref, e.party, e.m,
           COALESCE((SELECT SUM(i.amount) FROM bank_match_items i JOIN bank_match_groups g ON g.id = i.group_id
                      WHERE i.book_type = e.bt AND i.book_id = e.id AND g.status = 'active'), 0)
      FROM e;
$$;

-- One bank line with what is matched.
CREATE OR REPLACE FUNCTION erp_bank_line_matched(p_line_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(SUM(i.amount), 0) FROM bank_match_items i JOIN bank_match_groups g ON g.id = i.group_id
     WHERE i.line_id = p_line_id AND g.status = 'active';
$$;

CREATE OR REPLACE FUNCTION erp_bank_statement_open(p_seller_id UUID, p_statement_id UUID)
RETURNS bank_statements LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s bank_statements;
BEGIN
    SELECT * INTO s FROM bank_statements WHERE id = p_statement_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Statement % not found', p_statement_id USING ERRCODE = 'P0002'; END IF;
    IF s.status = 'closed' THEN
        RAISE EXCEPTION 'BANK_CLOSED: this statement is closed. Reopen it (the reopening is recorded) to change it.' USING ERRCODE = '23514';
    END IF;
    RETURN s;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Accounts and import
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_bank_account(p_seller_id UUID, p_id UUID, p_name TEXT, p_bank_name TEXT,
                                                 p_account_last4 TEXT, p_ifsc TEXT, p_is_active BOOLEAN DEFAULT TRUE)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID := p_id;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_name IS NULL OR length(btrim(p_name)) = 0 THEN RAISE EXCEPTION 'Name the bank account' USING ERRCODE = '22023'; END IF;
    IF EXISTS (SELECT 1 FROM bank_accounts WHERE seller_id = p_seller_id AND lower(btrim(name)) = lower(btrim(p_name))
                AND id IS DISTINCT FROM p_id) THEN
        RAISE EXCEPTION 'You already have a bank account called %', btrim(p_name) USING ERRCODE = '23505';
    END IF;
    IF v_id IS NULL THEN
        INSERT INTO bank_accounts (seller_id, name, bank_name, account_last4, ifsc, is_active)
        VALUES (p_seller_id, btrim(p_name), NULLIF(btrim(COALESCE(p_bank_name, '')), ''), NULLIF(btrim(COALESCE(p_account_last4, '')), ''),
                NULLIF(upper(btrim(COALESCE(p_ifsc, ''))), ''), COALESCE(p_is_active, TRUE))
        RETURNING id INTO v_id;
    ELSE
        UPDATE bank_accounts SET name = btrim(p_name), bank_name = NULLIF(btrim(COALESCE(p_bank_name, '')), ''),
               account_last4 = NULLIF(btrim(COALESCE(p_account_last4, '')), ''), ifsc = NULLIF(upper(btrim(COALESCE(p_ifsc, ''))), ''),
               is_active = COALESCE(p_is_active, TRUE), updated_at = NOW()
         WHERE id = v_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Bank account % not found', v_id USING ERRCODE = 'P0002'; END IF;
    END IF;
    RETURN jsonb_build_object('bank_account_id', v_id);
END;
$$;

-- Import a statement. p_meta: file_name, file_hash, opening_balance, closing_balance.
-- p_rows: [{line_no, date, description, reference, amount (in +, out -), balance}], in
-- statement order. Opening / closing default from the first / last balance.
CREATE OR REPLACE FUNCTION erp_import_bank_statement(p_seller_id UUID, p_bank_account_id UUID, p_meta JSONB, p_rows JSONB,
                                                     p_request_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_hash TEXT := NULLIF(btrim(COALESCE(p_meta->>'file_hash', '')), '');
    v_prev RECORD;
    v_sid UUID;
    v_row JSONB;
    v_n INT := 0;
    v_date DATE;
    v_amount NUMERIC;
    v_ref TEXT;
    v_desc TEXT;
    v_bal NUMERIC;
    v_fp TEXT;
    v_dup UUID;
    v_imported INT := 0;
    v_skipped INT := 0;
    v_flagged INT := 0;
    v_first JSONB;
    v_last JSONB;
    v_open NUMERIC := NULLIF(p_meta->>'opening_balance', '')::NUMERIC;
    v_close NUMERIC := NULLIF(p_meta->>'closing_balance', '')::NUMERIC;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NULL THEN RAISE EXCEPTION 'p_request_id is required' USING ERRCODE = '22023'; END IF;
    v_existing := erp_lookup_operation(p_seller_id, 'import_bank_statement', p_request_id);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    PERFORM 1 FROM bank_accounts WHERE id = p_bank_account_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Bank account % not found', p_bank_account_id USING ERRCODE = 'P0002'; END IF;
    IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
        RAISE EXCEPTION 'The statement has no rows to import' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_rows) > 10000 THEN RAISE EXCEPTION 'Import at most 10,000 rows at a time' USING ERRCODE = '22023'; END IF;
    IF v_hash IS NOT NULL THEN
        SELECT id, created_at INTO v_prev FROM bank_statements WHERE bank_account_id = p_bank_account_id AND file_hash = v_hash;
        IF FOUND THEN
            RAISE EXCEPTION 'BANK_ALREADY_IMPORTED: this file was already imported on %', to_char(v_prev.created_at, 'DD Mon YYYY')
                USING ERRCODE = '23505';
        END IF;
    END IF;
    v_first := p_rows->0;
    v_last := p_rows->(jsonb_array_length(p_rows) - 1);
    IF v_open IS NULL AND NULLIF(v_first->>'balance', '') IS NOT NULL THEN
        v_open := (v_first->>'balance')::NUMERIC - (v_first->>'amount')::NUMERIC;
    END IF;
    IF v_close IS NULL AND NULLIF(v_last->>'balance', '') IS NOT NULL THEN
        v_close := (v_last->>'balance')::NUMERIC;
    END IF;
    IF v_open IS NULL OR v_close IS NULL THEN
        RAISE EXCEPTION 'Enter the opening and closing balance shown on the statement' USING ERRCODE = '22023';
    END IF;

    INSERT INTO bank_statements (seller_id, bank_account_id, file_name, file_hash, opening_balance, closing_balance, created_by)
    VALUES (p_seller_id, p_bank_account_id, left(NULLIF(btrim(COALESCE(p_meta->>'file_name', '')), ''), 200), v_hash,
            ROUND(v_open, 2), ROUND(v_close, 2), auth.uid())
    RETURNING id INTO v_sid;

    FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
        v_n := v_n + 1;
        BEGIN
            v_date := (v_row->>'date')::DATE;
            v_amount := ROUND((v_row->>'amount')::NUMERIC, 2);
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Row %: the date or amount cannot be read', COALESCE(v_row->>'line_no', v_n::TEXT) USING ERRCODE = '22023';
        END;
        IF v_date IS NULL OR v_amount IS NULL THEN
            RAISE EXCEPTION 'Row %: a date and an amount are needed', COALESCE(v_row->>'line_no', v_n::TEXT) USING ERRCODE = '22023';
        END IF;
        IF v_amount = 0 THEN CONTINUE; END IF;
        v_ref := left(NULLIF(btrim(COALESCE(v_row->>'reference', '')), ''), 120);
        v_desc := left(btrim(COALESCE(v_row->>'description', '')), 500);
        v_bal := ROUND(NULLIF(v_row->>'balance', '')::NUMERIC, 2);
        v_fp := v_date::TEXT || '|' || v_amount::TEXT || '|' || COALESCE(erp_bank_norm(v_desc), '');
        IF v_ref IS NOT NULL THEN
            -- The bank's own reference: an exact repeat from an earlier statement is skipped.
            IF EXISTS (SELECT 1 FROM bank_statement_lines l WHERE l.bank_account_id = p_bank_account_id AND l.statement_id <> v_sid
                         AND erp_bank_norm(l.reference) = erp_bank_norm(v_ref) AND l.amount = v_amount AND l.txn_date = v_date) THEN
                v_skipped := v_skipped + 1;
                CONTINUE;
            END IF;
            v_dup := NULL;
        ELSE
            SELECT l.id INTO v_dup FROM bank_statement_lines l
             WHERE l.bank_account_id = p_bank_account_id AND l.statement_id <> v_sid AND l.fingerprint = v_fp
             ORDER BY l.created_at LIMIT 1;
        END IF;
        INSERT INTO bank_statement_lines (seller_id, statement_id, bank_account_id, line_no, txn_date, description, reference,
                                          amount, balance, fingerprint, possible_duplicate, duplicate_of)
        VALUES (p_seller_id, v_sid, p_bank_account_id, COALESCE(NULLIF(v_row->>'line_no', '')::INT, v_n), v_date, v_desc, v_ref,
                v_amount, v_bal, v_fp, v_dup IS NOT NULL, v_dup);
        v_imported := v_imported + 1;
        IF v_dup IS NOT NULL THEN v_flagged := v_flagged + 1; END IF;
    END LOOP;

    UPDATE bank_statements SET rows_imported = v_imported, rows_skipped = v_skipped,
           period_from = (SELECT MIN(txn_date) FROM bank_statement_lines WHERE statement_id = v_sid),
           period_to = (SELECT MAX(txn_date) FROM bank_statement_lines WHERE statement_id = v_sid)
     WHERE id = v_sid;
    PERFORM erp_bank_event(p_seller_id, v_sid, 'imported', NULL,
        jsonb_build_object('rows', v_imported, 'skipped', v_skipped, 'flagged', v_flagged, 'file_name', p_meta->>'file_name'));
    v_result := jsonb_build_object('statement_id', v_sid, 'imported', v_imported, 'skipped_duplicates', v_skipped,
                                   'possible_duplicates', v_flagged);
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
    VALUES (p_seller_id, 'import_bank_statement', p_request_id, v_result)
    ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$$;

-- Remove a statement imported by mistake (nothing matched on it).
CREATE OR REPLACE FUNCTION erp_delete_bank_statement(p_seller_id UUID, p_statement_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s bank_statements;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    s := erp_bank_statement_open(p_seller_id, p_statement_id);
    IF EXISTS (SELECT 1 FROM bank_match_groups WHERE statement_id = s.id AND status = 'active') THEN
        RAISE EXCEPTION 'Undo the matches on this statement before removing it' USING ERRCODE = '23514';
    END IF;
    DELETE FROM bank_statements WHERE id = s.id;
    PERFORM erp_bank_event(p_seller_id, NULL, 'statement_removed', NULL,
        jsonb_build_object('statement_id', s.id, 'file_name', s.file_name, 'period_from', s.period_from, 'period_to', s.period_to));
    RETURN jsonb_build_object('statement_id', s.id, 'removed', TRUE);
END;
$$;

-- Correct the statement's balances (with a reason).
CREATE OR REPLACE FUNCTION erp_update_bank_statement(p_seller_id UUID, p_statement_id UUID, p_opening NUMERIC, p_closing NUMERIC, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s bank_statements;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    s := erp_bank_statement_open(p_seller_id, p_statement_id);
    IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN RAISE EXCEPTION 'Give a reason for the correction' USING ERRCODE = '22023'; END IF;
    UPDATE bank_statements SET opening_balance = ROUND(COALESCE(p_opening, opening_balance), 2),
           closing_balance = ROUND(COALESCE(p_closing, closing_balance), 2)
     WHERE id = s.id;
    PERFORM erp_bank_event(p_seller_id, s.id, 'balances_corrected', p_reason,
        jsonb_build_object('opening', jsonb_build_object('was', s.opening_balance, 'now', COALESCE(p_opening, s.opening_balance)),
                           'closing', jsonb_build_object('was', s.closing_balance, 'now', COALESCE(p_closing, s.closing_balance))));
    RETURN jsonb_build_object('statement_id', s.id);
END;
$$;

-- Add a row the file missed (with a reason).
CREATE OR REPLACE FUNCTION erp_add_bank_line(p_seller_id UUID, p_statement_id UUID, p_date DATE, p_description TEXT,
                                             p_reference TEXT, p_amount NUMERIC, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s bank_statements; v_id UUID; v_amt NUMERIC := ROUND(p_amount, 2);
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    s := erp_bank_statement_open(p_seller_id, p_statement_id);
    IF p_date IS NULL OR v_amt IS NULL OR v_amt = 0 THEN RAISE EXCEPTION 'Enter the date and a non-zero amount' USING ERRCODE = '22023'; END IF;
    IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN RAISE EXCEPTION 'Say why the row is added by hand' USING ERRCODE = '22023'; END IF;
    INSERT INTO bank_statement_lines (seller_id, statement_id, bank_account_id, line_no, txn_date, description, reference, amount,
                                      fingerprint, added_manually)
    VALUES (p_seller_id, s.id, s.bank_account_id, COALESCE((SELECT MAX(line_no) FROM bank_statement_lines WHERE statement_id = s.id), 0) + 1,
            p_date, left(btrim(COALESCE(p_description, '')), 500), left(NULLIF(btrim(COALESCE(p_reference, '')), ''), 120), v_amt,
            p_date::TEXT || '|' || v_amt::TEXT || '|' || COALESCE(erp_bank_norm(p_description), ''), TRUE)
    RETURNING id INTO v_id;
    PERFORM erp_bank_event(p_seller_id, s.id, 'line_added', p_reason, jsonb_build_object('line_id', v_id, 'amount', v_amt, 'date', p_date));
    RETURN jsonb_build_object('line_id', v_id);
END;
$$;

-- Review a line: 'outstanding' (approved to stay unmatched, with reason and next review),
-- 'excluded' (a duplicate row: not counted), or 'none' (back to normal; also clears the
-- duplicate flag after review).
CREATE OR REPLACE FUNCTION erp_review_bank_line(p_seller_id UUID, p_line_id UUID, p_review TEXT, p_reason TEXT, p_next_review DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE l bank_statement_lines; s bank_statements;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO l FROM bank_statement_lines WHERE id = p_line_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Bank line % not found', p_line_id USING ERRCODE = 'P0002'; END IF;
    s := erp_bank_statement_open(p_seller_id, l.statement_id);
    SELECT * INTO l FROM bank_statement_lines WHERE id = p_line_id FOR UPDATE;
    IF p_review NOT IN ('none', 'outstanding', 'excluded') THEN RAISE EXCEPTION 'Unknown review' USING ERRCODE = '22023'; END IF;
    IF p_review <> 'none' AND erp_bank_line_matched(l.id) <> 0 THEN
        RAISE EXCEPTION 'This line is matched. Undo the match first.' USING ERRCODE = '23514';
    END IF;
    IF p_review = 'outstanding' THEN
        IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN RAISE EXCEPTION 'Say why it stays unmatched' USING ERRCODE = '22023'; END IF;
        IF p_next_review IS NULL OR p_next_review < CURRENT_DATE THEN
            RAISE EXCEPTION 'Choose a date from today to look at it again' USING ERRCODE = '22023';
        END IF;
    END IF;
    IF p_review = 'excluded' AND NOT l.possible_duplicate AND NOT l.added_manually THEN
        RAISE EXCEPTION 'Only a row flagged as a possible duplicate (or added by hand) can be excluded' USING ERRCODE = '23514';
    END IF;
    UPDATE bank_statement_lines SET review = p_review,
           review_reason = CASE WHEN p_review = 'none' THEN NULL ELSE NULLIF(btrim(COALESCE(p_reason, '')), '') END,
           next_review_date = CASE WHEN p_review = 'outstanding' THEN p_next_review END,
           possible_duplicate = CASE WHEN p_review = 'none' THEN FALSE ELSE possible_duplicate END
     WHERE id = l.id;
    PERFORM erp_bank_event(p_seller_id, l.statement_id, 'line_review', p_reason,
        jsonb_build_object('line_id', l.id, 'review', p_review, 'was', l.review, 'next_review', p_next_review));
    RETURN jsonb_build_object('line_id', l.id, 'review', p_review);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Matching
-- -----------------------------------------------------------------------------
-- p_lines: [{line_id, amount?}] (amount: the part of the line, signed like the line;
-- default all that is left). p_entries: [{type, id, amount?}] (signed like the entry;
-- default all that is left). p_fee: bank charges deducted (>= 0). Bank = books - fee.
CREATE OR REPLACE FUNCTION erp_match_bank_lines(p_seller_id UUID, p_lines JSONB, p_entries JSONB, p_fee NUMERIC DEFAULT 0,
                                                p_note TEXT DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_item JSONB;
    l RECORD;
    b RECORD;
    v_stmt UUID;
    v_account UUID;
    v_left NUMERIC;
    v_amt NUMERIC;
    v_bank NUMERIC := 0;
    v_books NUMERIC := 0;
    v_fee NUMERIC := ROUND(COALESCE(p_fee, 0), 2);
    v_gid UUID;
    v_exp UUID;
    v_last_date DATE;
    v_ref TEXT;
    v_items JSONB := '[]'::JSONB;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'match_bank_lines', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'Choose at least one bank line' USING ERRCODE = '22023';
    END IF;
    IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN p_entries := '[]'::JSONB; END IF;
    IF jsonb_array_length(p_entries) = 0 THEN
        RAISE EXCEPTION 'Choose the receipts, payments or expenses this bank line is. Matching cannot create new income.'
            USING ERRCODE = '22023';
    END IF;
    IF v_fee < 0 THEN RAISE EXCEPTION 'The bank charge cannot be negative' USING ERRCODE = '22023'; END IF;

    -- Bank lines (locked, one account, open statements).
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        SELECT * INTO l FROM bank_statement_lines WHERE id = NULLIF(v_item->>'line_id', '')::UUID AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'A bank line was not found' USING ERRCODE = 'P0002'; END IF;
        PERFORM erp_bank_statement_open(p_seller_id, l.statement_id);
        IF v_account IS NOT NULL AND v_account <> l.bank_account_id THEN
            RAISE EXCEPTION 'Match lines of one bank account at a time' USING ERRCODE = '22023';
        END IF;
        v_account := l.bank_account_id;
        v_stmt := COALESCE(v_stmt, l.statement_id);
        IF l.review <> 'none' THEN RAISE EXCEPTION 'Line % is marked %; clear that first', l.line_no, l.review USING ERRCODE = '23514'; END IF;
        v_left := l.amount - erp_bank_line_matched(l.id);
        v_amt := ROUND(COALESCE(NULLIF(v_item->>'amount', '')::NUMERIC, v_left), 2);
        IF v_amt = 0 OR sign(v_amt) <> sign(l.amount) OR abs(v_amt) > abs(v_left) + 0.001 THEN
            RAISE EXCEPTION 'BANK_OVER: line % has ₹% left to match', l.line_no, abs(v_left) USING ERRCODE = '23514';
        END IF;
        v_bank := v_bank + v_amt;
        v_last_date := GREATEST(COALESCE(v_last_date, l.txn_date), l.txn_date);
        v_ref := COALESCE(v_ref, l.reference);
        v_items := v_items || jsonb_build_object('line_id', l.id, 'amount', v_amt);
    END LOOP;

    -- Book entries (locked through their source rows).
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_entries) LOOP
        IF v_item->>'type' NOT IN ('receipt', 'payment', 'expense', 'claim_cash') THEN
            RAISE EXCEPTION 'Unknown book entry type %', v_item->>'type' USING ERRCODE = '22023';
        END IF;
        CASE v_item->>'type'
            WHEN 'receipt' THEN PERFORM 1 FROM customer_receipts WHERE id = (v_item->>'id')::UUID FOR UPDATE;
            WHEN 'payment' THEN PERFORM 1 FROM payments WHERE id = (v_item->>'id')::UUID FOR UPDATE;
            WHEN 'expense' THEN PERFORM 1 FROM expenses WHERE id = (v_item->>'id')::UUID FOR UPDATE;
            ELSE PERFORM 1 FROM supplier_claim_settlements WHERE id = (v_item->>'id')::UUID FOR UPDATE;
        END CASE;
        SELECT * INTO b FROM erp_bank_book_rows(p_seller_id) x WHERE x.book_type = v_item->>'type' AND x.book_id = (v_item->>'id')::UUID;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'A book entry was not found (or was cancelled)' USING ERRCODE = 'P0002';
        END IF;
        v_left := b.amount - b.matched;
        v_amt := ROUND(COALESCE(NULLIF(v_item->>'amount', '')::NUMERIC, v_left), 2);
        IF v_amt = 0 OR sign(v_amt) <> sign(b.amount) OR abs(v_amt) > abs(v_left) + 0.001 THEN
            RAISE EXCEPTION 'BANK_OVER: % has ₹% left to match', b.number, abs(v_left) USING ERRCODE = '23514';
        END IF;
        v_books := v_books + v_amt;
        v_items := v_items || jsonb_build_object('type', b.book_type, 'id', b.book_id, 'amount', v_amt);
    END LOOP;

    IF v_bank <> v_books - v_fee THEN
        RAISE EXCEPTION 'BANK_DIFFERENCE: the bank shows ₹% and the books ₹% (%). Enter the bank charge if the bank deducted one, or change the amounts.',
            v_bank, v_books, CASE WHEN v_fee > 0 THEN 'less ₹' || v_fee || ' bank charge' ELSE 'no bank charge entered' END USING ERRCODE = '23514';
    END IF;

    INSERT INTO bank_match_groups (seller_id, statement_id, fee_amount, note, created_by)
    VALUES (p_seller_id, v_stmt, v_fee, NULLIF(btrim(COALESCE(p_note, '')), ''), auth.uid())
    RETURNING id INTO v_gid;
    INSERT INTO bank_match_items (seller_id, group_id, line_id, book_type, book_id, amount)
    SELECT p_seller_id, v_gid, NULLIF(x->>'line_id', '')::UUID, x->>'type', NULLIF(x->>'id', '')::UUID, (x->>'amount')::NUMERIC
      FROM jsonb_array_elements(v_items) x;

    IF v_fee > 0 THEN
        -- The one thing a match adds: the bank's charge, as a paid expense.
        INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, vendor_name, amount, tax_amount,
                              payment_method, reference_number, status, notes, created_by)
        VALUES (p_seller_id, erp_next_module_number(p_seller_id, 'expense'), v_last_date, 'Bank charges',
                'Bank charges deducted from a bank receipt', (SELECT COALESCE(bank_name, name) FROM bank_accounts WHERE id = v_account),
                v_fee, 0, 'bank_transfer', left(v_ref, 100), 'paid', 'Recorded by bank reconciliation', auth.uid())
        RETURNING id INTO v_exp;
        UPDATE bank_match_groups SET fee_expense_id = v_exp WHERE id = v_gid;
        INSERT INTO bank_match_items (seller_id, group_id, book_type, book_id, amount) VALUES (p_seller_id, v_gid, 'expense', v_exp, -v_fee);
    END IF;

    PERFORM erp_bank_event(p_seller_id, v_stmt, 'matched', p_note, jsonb_build_object('group_id', v_gid, 'items', v_items, 'fee', v_fee));
    v_result := jsonb_build_object('group_id', v_gid, 'bank_amount', v_bank, 'book_amount', v_books, 'fee', v_fee, 'fee_expense_id', v_exp);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'match_bank_lines', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Undo a match (statement must be open). A bank charge it recorded is removed.
CREATE OR REPLACE FUNCTION erp_unmatch_bank_group(p_seller_id UUID, p_group_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE g bank_match_groups; v_fee RECORD;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN RAISE EXCEPTION 'Give a reason for undoing the match' USING ERRCODE = '22023'; END IF;
    SELECT * INTO g FROM bank_match_groups WHERE id = p_group_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Match % not found', p_group_id USING ERRCODE = 'P0002'; END IF;
    PERFORM erp_bank_statement_open(p_seller_id, g.statement_id);
    SELECT * INTO g FROM bank_match_groups WHERE id = p_group_id FOR UPDATE;
    IF g.status = 'unmatched' THEN RETURN jsonb_build_object('group_id', g.id, 'status', 'unmatched', 'unchanged', TRUE); END IF;
    UPDATE bank_match_groups SET status = 'unmatched', unmatched_at = NOW(), unmatched_by = auth.uid(), unmatch_reason = btrim(p_reason)
     WHERE id = g.id;
    IF g.fee_expense_id IS NOT NULL THEN
        SELECT expense_number, amount INTO v_fee FROM expenses WHERE id = g.fee_expense_id;
        DELETE FROM expenses WHERE id = g.fee_expense_id AND seller_id = p_seller_id;
    END IF;
    PERFORM erp_bank_event(p_seller_id, g.statement_id, 'unmatched', p_reason,
        jsonb_build_object('group_id', g.id, 'fee_removed', CASE WHEN v_fee IS NULL THEN NULL ELSE to_jsonb(v_fee) END));
    RETURN jsonb_build_object('group_id', g.id, 'status', 'unmatched');
END;
$$;

-- Unmatched book entries (money that should be in, or have left, the bank).
CREATE OR REPLACE FUNCTION erp_bank_open_book_entries(p_seller_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL)
RETURNS TABLE (book_type TEXT, book_id UUID, entry_date DATE, amount NUMERIC, remaining NUMERIC, number TEXT, reference TEXT,
               party TEXT, method TEXT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    SELECT x.book_type, x.book_id, x.entry_date, x.amount, x.amount - x.matched, x.number, x.reference, x.party, x.method
      FROM erp_bank_book_rows(p_seller_id) x
     WHERE x.amount - x.matched <> 0
       AND (p_from IS NULL OR x.entry_date >= p_from) AND (p_to IS NULL OR x.entry_date <= p_to)
     ORDER BY x.entry_date, x.number;
END;
$$;

-- Suggestions for a statement's unmatched lines. kind 'reference' = same amount and sign,
-- and the entry's number or reference appears in the bank text; 'amount_date' = same
-- amount and sign within 7 days. sure = the only reference candidate for the line, and the
-- line is the only one it fits. Nothing is matched here.
CREATE OR REPLACE FUNCTION erp_bank_suggestions(p_seller_id UUID, p_statement_id UUID)
RETURNS TABLE (line_id UUID, book_type TEXT, book_id UUID, kind TEXT, days_apart INT, sure BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    WITH lines AS (
        SELECT l.id, l.txn_date, l.amount - erp_bank_line_matched(l.id) AS left_amt,
               COALESCE(erp_bank_norm(l.reference), '') || '|' || COALESCE(erp_bank_norm(l.description), '') AS txt
          FROM bank_statement_lines l
         WHERE l.statement_id = p_statement_id AND l.seller_id = p_seller_id AND l.review = 'none'),
    books AS (
        SELECT x.book_type, x.book_id, x.entry_date, x.amount - x.matched AS left_amt,
               erp_bank_norm(x.reference) AS nref, erp_bank_norm(x.number) AS nnum
          FROM erp_bank_book_rows(p_seller_id) x WHERE x.amount - x.matched <> 0),
    cand AS (
        SELECT l.id AS lid, b.book_type AS bt, b.book_id AS bid,
               CASE WHEN (length(b.nref) >= 4 AND position(b.nref IN l.txt) > 0)
                      OR (length(b.nnum) >= 4 AND position(b.nnum IN l.txt) > 0) THEN 'reference' ELSE 'amount_date' END AS k,
               abs(l.txn_date - b.entry_date) AS gap
          FROM lines l JOIN books b ON b.left_amt = l.left_amt
         WHERE l.left_amt <> 0)
    SELECT c.lid, c.bt, c.bid, c.k, c.gap::INT,
           (c.k = 'reference'
            AND (SELECT count(*) FROM cand c2 WHERE c2.lid = c.lid AND c2.k = 'reference') = 1
            AND (SELECT count(*) FROM cand c3 WHERE c3.bt = c.bt AND c3.bid = c.bid AND c3.k = 'reference') = 1)
      FROM cand c
     WHERE c.k = 'reference' OR c.gap <= 7
     ORDER BY c.lid, (c.k = 'reference') DESC, c.gap;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Close and reopen
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_bank_statement_summary(p_seller_id UUID, p_statement_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s bank_statements; v JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO s FROM bank_statements WHERE id = p_statement_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Statement % not found', p_statement_id USING ERRCODE = 'P0002'; END IF;
    SELECT jsonb_build_object(
        'opening', s.opening_balance,
        'money_in', COALESCE(SUM(l.amount) FILTER (WHERE l.amount > 0 AND l.review <> 'excluded'), 0),
        'money_out', COALESCE(-SUM(l.amount) FILTER (WHERE l.amount < 0 AND l.review <> 'excluded'), 0),
        'expected_closing', s.opening_balance + COALESCE(SUM(l.amount) FILTER (WHERE l.review <> 'excluded'), 0),
        'closing', s.closing_balance,
        'difference', s.closing_balance - (s.opening_balance + COALESCE(SUM(l.amount) FILTER (WHERE l.review <> 'excluded'), 0)),
        'lines', COUNT(*),
        'matched', COUNT(*) FILTER (WHERE l.review = 'none' AND erp_bank_line_matched(l.id) = l.amount),
        'part_matched', COUNT(*) FILTER (WHERE l.review = 'none' AND erp_bank_line_matched(l.id) <> 0 AND erp_bank_line_matched(l.id) <> l.amount),
        'unmatched', COUNT(*) FILTER (WHERE l.review = 'none' AND erp_bank_line_matched(l.id) = 0),
        'unmatched_amount', COALESCE(SUM(abs(l.amount - erp_bank_line_matched(l.id))) FILTER (WHERE l.review = 'none'), 0),
        'outstanding', COUNT(*) FILTER (WHERE l.review = 'outstanding'),
        'excluded', COUNT(*) FILTER (WHERE l.review = 'excluded'),
        'possible_duplicates', COUNT(*) FILTER (WHERE l.possible_duplicate AND l.review = 'none'),
        'fees', (SELECT COALESCE(SUM(fee_amount), 0) FROM bank_match_groups WHERE statement_id = s.id AND status = 'active'),
        'status', s.status)
      INTO v FROM bank_statement_lines l WHERE l.statement_id = s.id;
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION erp_close_bank_statement(p_seller_id UUID, p_statement_id UUID, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s bank_statements; v JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    s := erp_bank_statement_open(p_seller_id, p_statement_id);
    v := erp_bank_statement_summary(p_seller_id, p_statement_id);
    IF (v->>'difference')::NUMERIC <> 0 THEN
        RAISE EXCEPTION 'BANK_UNBALANCED: opening ₹% plus movements gives ₹%, but the statement closes at ₹% (difference ₹%). Find the missing or wrong row, or correct the balances.',
            v->>'opening', v->>'expected_closing', v->>'closing', v->>'difference' USING ERRCODE = '23514';
    END IF;
    IF (v->>'possible_duplicates')::INT > 0 THEN
        RAISE EXCEPTION 'BANK_UNREVIEWED: % row(s) may be duplicates of an earlier statement. Keep or exclude each.', v->>'possible_duplicates'
            USING ERRCODE = '23514';
    END IF;
    IF (v->>'unmatched')::INT + (v->>'part_matched')::INT > 0 THEN
        RAISE EXCEPTION 'BANK_UNMATCHED: % line(s) are not fully matched. Match them or approve them as outstanding.',
            (v->>'unmatched')::INT + (v->>'part_matched')::INT USING ERRCODE = '23514';
    END IF;
    UPDATE bank_statements SET status = 'closed', closed_at = NOW(), closed_by = auth.uid(), close_note = NULLIF(btrim(COALESCE(p_note, '')), '')
     WHERE id = s.id;
    PERFORM erp_bank_event(p_seller_id, s.id, 'closed', p_note, v);
    RETURN jsonb_build_object('statement_id', s.id, 'status', 'closed');
END;
$$;

CREATE OR REPLACE FUNCTION erp_reopen_bank_statement(p_seller_id UUID, p_statement_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s bank_statements;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN RAISE EXCEPTION 'Give a reason for reopening' USING ERRCODE = '22023'; END IF;
    SELECT * INTO s FROM bank_statements WHERE id = p_statement_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Statement % not found', p_statement_id USING ERRCODE = 'P0002'; END IF;
    IF s.status = 'open' THEN RETURN jsonb_build_object('statement_id', s.id, 'status', 'open', 'unchanged', TRUE); END IF;
    UPDATE bank_statements SET status = 'open', closed_at = NULL, closed_by = NULL WHERE id = s.id;
    PERFORM erp_bank_event(p_seller_id, s.id, 'reopened', p_reason, jsonb_build_object('closed_at', s.closed_at, 'closed_by', s.closed_by));
    RETURN jsonb_build_object('statement_id', s.id, 'status', 'open');
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_bank_event(uuid, uuid, text, text, jsonb)',
        'erp_bank_book_rows(uuid)',
        'erp_bank_line_matched(uuid)',
        'erp_bank_statement_open(uuid, uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_bank_norm(text)',
        'erp_save_bank_account(uuid, uuid, text, text, text, text, boolean)',
        'erp_import_bank_statement(uuid, uuid, jsonb, jsonb, text)',
        'erp_delete_bank_statement(uuid, uuid)',
        'erp_update_bank_statement(uuid, uuid, numeric, numeric, text)',
        'erp_add_bank_line(uuid, uuid, date, text, text, numeric, text)',
        'erp_review_bank_line(uuid, uuid, text, text, date)',
        'erp_match_bank_lines(uuid, jsonb, jsonb, numeric, text, text)',
        'erp_unmatch_bank_group(uuid, uuid, text)',
        'erp_bank_open_book_entries(uuid, date, date)',
        'erp_bank_suggestions(uuid, uuid)',
        'erp_bank_statement_summary(uuid, uuid)',
        'erp_close_bank_statement(uuid, uuid, text)',
        'erp_reopen_bank_statement(uuid, uuid, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
