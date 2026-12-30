-- General ledger, trial balance and period close (F15).
--
-- The ledger is DERIVED from the documents that already exist; nothing new is typed in to
-- make the books. Each source event posts one journal (unique per source and version):
--
--   source            debit                               credit
--   sales bill        Receivables (customer) total        Sales taxable, Output CGST/SGST/IGST/cess, Round off
--   credit note       Sales returns, Output taxes          Receivables (customer)
--   purchase bill     Goods received not billed, Input taxes, Round off   Payables (supplier)
--   payment received  Cash (cash) or Bank (any other)     Receivables (customer)
--   payment made      Payables (supplier)                 Cash / Bank; "supplier_credit": Supplier claims & credits
--   expense           Expenses (net), Input GST on expenses   Cash / Bank when paid, else Payables
--   stock in          Inventory                           GRNI (purchase order, supplier batch), COGS (sales return /
--                                                         cancelled sale), Supplier claims (replacement), Stock gains
--                                                         (count up, offline-bill shortfall), Opening balances (opening stock)
--   stock out         COGS (sale, order), GRNI (debit note to a supplier), Supplier claims, Stock write-offs (count down)
--                                                         Inventory
--   salary paid       Salaries (gross)                    Cash / Bank (net), Payroll deductions payable (PF, ESI, PT, TDS),
--                                                         Salaries payable (other deductions)
--   claim settled     Cash / Bank (money) or Payables (credit on account)   Supplier claims & credits
--   counter cash      refund: Receivables / Cash; pay-in: Cash / Owner's capital; payout: Owner's drawings / Cash
--   rep handover      short: Rep shortages / Cash; over: Cash / Cash over;
--                     then rep paid: Cash, salary deduction: Salaries payable, write-off: Cash shortages / Rep shortages
--
-- Stock is valued at the cost recorded on the movement (quantity x unit_cost); a movement
-- with no cost is not posted and shows as an exception. Bank matching (F13) recognises no
-- income: a matched receipt is already in the books. The one thing it posts is a cash entry
-- matched to the bank (cash deposited, or paid from a withdrawal): Bank / Cash. Transfers
-- between warehouses post nothing. An expense paid after its date posts its payment on the
-- day it was paid (expenses.paid_on).
--
-- erp_gl_sync brings the ledger up to date, 5,000 documents a call: a changed source in an
-- OPEN period is reversed and posted again (the reversal points at the original); a source
-- in a CLOSED period is never touched (a change to one is listed in the current month).
-- Each posting keeps a hash of the row it was made from, so unchanged documents are skipped. erp_gl_reconcile checks a period: trial balance, source coverage (every
-- source posted once, no posting without a source), receivables and payables against open
-- bills, inventory against stock value, bank statements (F13), rep cash. Exceptions block
-- the close until fixed or explained (some cannot be explained away).
--
-- Closing a month freezes it: documents dated in it cannot be added, changed or deleted
-- (settlement of an old bill from a later payment is still recorded). A mistake is fixed
-- with an approved correction journal linked to the original once, or by reopening the
-- latest closed month, which then has to be reconciled and closed again.
--
-- The account mapping above must be reviewed (by the owner or their accountant) before
-- the first close. A seller with a long history can start the books from a month: every
-- earlier month is closed in one step, as it stands (erp_gl_start_books).

BEGIN;
-- Every lock this migration needs on live tables, taken up front and all at once: each
-- try takes them with NOWAIT inside its own subtransaction, so a try that meets a bill or
-- payment in progress lets go of everything and waits 50 ms. The migration never waits
-- while holding a lock, so it cannot deadlock with live billing (which writes these tables
-- in different orders).
DO $$
DECLARE v_try INT := 0;
BEGIN
    LOOP
        BEGIN
            LOCK TABLE invoices, invoice_items, payments, customer_receipts, supplier_claim_settlements, payroll_records,
                       bank_match_items, pos_cash_movements, inventory_transactions IN SHARE ROW EXCLUSIVE MODE NOWAIT;
            LOCK TABLE expenses, bank_match_groups IN ACCESS EXCLUSIVE MODE NOWAIT;
            EXIT;
        EXCEPTION WHEN lock_not_available THEN
            v_try := v_try + 1;
            IF v_try >= 200 THEN RAISE EXCEPTION 'The billing tables stayed busy for 10 seconds; run the migration again'; END IF;
            PERFORM pg_sleep(0.05);
        END;
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gl_accounts (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    code        TEXT NOT NULL CHECK (code ~ '^[0-9A-Za-z.-]{1,12}$'),
    name        TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
    type        TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'income', 'expense')),
    role        TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT gl_accounts_code UNIQUE (seller_id, code)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gl_accounts_role ON gl_accounts (seller_id, role) WHERE role IS NOT NULL;

CREATE TABLE IF NOT EXISTS gl_settings (
    seller_id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    mapping_reviewed_at TIMESTAMPTZ,
    mapping_reviewed_by TEXT,
    mapping_review_note TEXT,
    -- The books start here: months before it were closed together when the books started.
    books_start         DATE
);

CREATE TABLE IF NOT EXISTS gl_journals (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id            UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    journal_date         DATE NOT NULL,
    period               DATE NOT NULL,
    source_type          TEXT NOT NULL CHECK (source_type IN ('invoice', 'payment', 'expense', 'expense_payment', 'stock', 'claim_settlement', 'pos_cash',
                                                              'handover', 'handover_event', 'bank_match', 'payroll', 'opening', 'reversal', 'manual', 'correction')),
    source_id            UUID NOT NULL,
    version              INT NOT NULL DEFAULT 1,
    status               TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'reversed')),
    reverses_journal_id  UUID REFERENCES gl_journals(id) ON DELETE SET NULL,
    corrects_journal_id  UUID REFERENCES gl_journals(id) ON DELETE SET NULL,
    reference            TEXT,
    memo                 TEXT,
    posted_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    posted_by            UUID,
    -- The source row as it was when this posting was last checked: sync skips a source
    -- whose row has not changed since. (A migration that changes the posting rules clears it.)
    source_hash          TEXT,
    CONSTRAINT gl_journals_source UNIQUE (seller_id, source_type, source_id, version),
    CONSTRAINT gl_journals_period CHECK (period = make_date(extract(year FROM journal_date)::INT, extract(month FROM journal_date)::INT, 1))
);
-- One live posting per source document.
CREATE UNIQUE INDEX IF NOT EXISTS uq_gl_journals_live ON gl_journals (seller_id, source_type, source_id)
    WHERE status = 'posted' AND source_type NOT IN ('reversal', 'manual', 'correction', 'opening');
CREATE INDEX IF NOT EXISTS idx_gl_journals_period ON gl_journals (seller_id, period, journal_date);

CREATE TABLE IF NOT EXISTS gl_lines (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id   UUID NOT NULL,
    journal_id  UUID NOT NULL REFERENCES gl_journals(id) ON DELETE CASCADE,
    -- Checked at commit: deleting a seller removes accounts and lines together (in whatever
    -- order the cascades run); nothing else deletes an account.
    account_id  UUID NOT NULL REFERENCES gl_accounts(id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
    debit       NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
    credit      NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
    party_type  TEXT CHECK (party_type IS NULL OR party_type IN ('customer', 'supplier', 'member')),
    party_id    UUID,
    memo        TEXT,
    CONSTRAINT gl_lines_one_side CHECK ((debit = 0) <> (credit = 0))
);
CREATE INDEX IF NOT EXISTS idx_gl_lines_journal ON gl_lines (journal_id);
CREATE INDEX IF NOT EXISTS idx_gl_lines_account ON gl_lines (seller_id, account_id);
CREATE INDEX IF NOT EXISTS idx_gl_lines_party ON gl_lines (seller_id, party_type, party_id) WHERE party_id IS NOT NULL;

-- Every journal balances (checked at commit, after all its lines are in).
CREATE OR REPLACE FUNCTION erp_gl_check_balanced()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
DECLARE v_j UUID := COALESCE(NEW.journal_id, OLD.journal_id); v_d NUMERIC; v_c NUMERIC; v_n INT;
BEGIN
    SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0), count(*) INTO v_d, v_c, v_n FROM gl_lines WHERE journal_id = v_j;
    IF v_n > 0 AND v_d <> v_c THEN
        RAISE EXCEPTION 'GL_UNBALANCED: journal % has debits % and credits %', v_j, v_d, v_c USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_gl_check_balanced ON gl_lines;
CREATE CONSTRAINT TRIGGER trg_gl_check_balanced AFTER INSERT OR UPDATE OR DELETE ON gl_lines
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION erp_gl_check_balanced();

CREATE TABLE IF NOT EXISTS gl_periods (
    seller_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    period         DATE NOT NULL CHECK (extract(day FROM period) = 1),
    status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    closed_at      TIMESTAMPTZ,
    closed_by      UUID,
    close_note     TEXT,
    snapshot       JSONB,
    times_reopened INT NOT NULL DEFAULT 0,
    PRIMARY KEY (seller_id, period)
);

CREATE TABLE IF NOT EXISTS gl_period_events (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id  UUID NOT NULL,
    period     DATE NOT NULL,
    action     TEXT NOT NULL CHECK (action IN ('closed', 'reopened')),
    note       TEXT,
    snapshot   JSONB,
    by_user    UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gl_exceptions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    period        DATE NOT NULL,
    kind          TEXT NOT NULL,
    ref_type      TEXT NOT NULL DEFAULT '',
    ref_id        UUID,
    ref_label     TEXT,
    amount        NUMERIC(14,2),
    message       TEXT NOT NULL,
    blocking      BOOLEAN NOT NULL DEFAULT TRUE,
    explainable   BOOLEAN NOT NULL DEFAULT TRUE,
    status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'explained', 'resolved')),
    explanation   TEXT,
    assigned_to   TEXT,
    explained_by  UUID,
    explained_at  TIMESTAMPTZ,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- The transaction that last found it: a reconcile resolves what it did not find itself.
    last_seen_xact BIGINT
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gl_exceptions ON gl_exceptions (seller_id, period, kind, ref_type, COALESCE(ref_id, '00000000-0000-0000-0000-000000000000'::UUID));

CREATE TABLE IF NOT EXISTS gl_corrections (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id            UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    original_journal_id  UUID NOT NULL REFERENCES gl_journals(id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
    status               TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'rejected')),
    reason               TEXT NOT NULL,
    lines                JSONB NOT NULL,
    journal_id           UUID REFERENCES gl_journals(id) ON DELETE SET NULL,
    proposed_by          UUID,
    proposed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_by           UUID,
    decided_at           TIMESTAMPTZ,
    decision_note        TEXT
);
-- A journal is corrected once: one proposed or approved correction at a time.
CREATE UNIQUE INDEX IF NOT EXISTS uq_gl_corrections_once ON gl_corrections (original_journal_id) WHERE status IN ('proposed', 'approved');

-- Sources checked that post nothing (drafts, transfers, stock without a cost...), with the
-- hash of the row when checked: sync looks at them again only when the row changes.
CREATE TABLE IF NOT EXISTS gl_source_checks (
    seller_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    source_type  TEXT NOT NULL,
    source_id    UUID NOT NULL,
    source_hash  TEXT NOT NULL,
    -- Checked and found a problem (listed as an exception): not looked at again until the
    -- row changes or a month is reopened.
    problem      BOOLEAN NOT NULL DEFAULT FALSE,
    checked_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (seller_id, source_type, source_id)
);

-- Documents deleted on purpose (logged by the closed-month guard as they go): a posting
-- left behind by one of these is reversed quietly; a posting whose record vanished any
-- other way (a broken link) is an exception.
-- (Not written while the seller's own account is being deleted.)
CREATE TABLE IF NOT EXISTS gl_source_deletions (
    seller_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    source_type  TEXT NOT NULL,
    source_id    UUID NOT NULL,
    deleted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (seller_id, source_type, source_id)
);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['gl_accounts', 'gl_settings', 'gl_journals', 'gl_lines', 'gl_periods', 'gl_period_events', 'gl_exceptions', 'gl_corrections',
                               'gl_source_checks', 'gl_source_deletions'] LOOP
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

-- A bank match posts on the date of its bank line; matched after that month was closed, on
-- the day it was matched (fixed when the match is made, so it never moves).
ALTER TABLE bank_match_groups ADD COLUMN IF NOT EXISTS gl_date DATE;

-- An expense paid after it was booked: the payment is its own posting on the day it was
-- paid (paid_on), so marking an old bill paid never rewrites a closed month.
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS paid_on DATE;
UPDATE expenses SET paid_on = expense_date WHERE status = 'paid' AND paid_on IS NULL;
CREATE OR REPLACE FUNCTION erp_expense_paid_on()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.status = 'paid' THEN
        IF TG_OP = 'INSERT' THEN
            NEW.paid_on := COALESCE(NEW.paid_on, NEW.expense_date);
        ELSIF OLD.status IS DISTINCT FROM 'paid' THEN
            NEW.paid_on := GREATEST(COALESCE(NEW.paid_on, (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE), NEW.expense_date);
        ELSE
            NEW.paid_on := COALESCE(NEW.paid_on, OLD.paid_on, NEW.expense_date);
        END IF;
    ELSE
        NEW.paid_on := NULL;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_expense_paid_on ON expenses;
CREATE TRIGGER trg_expense_paid_on BEFORE INSERT OR UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION erp_expense_paid_on();

-- A match's bank lines go in after the group row: the date is set once they are there.
CREATE OR REPLACE FUNCTION erp_bank_match_gl_date()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_line DATE; v_seller UUID;
BEGIN
    SELECT g.seller_id INTO v_seller FROM bank_match_groups g WHERE g.id = NEW.group_id AND g.gl_date IS NULL;
    IF NOT FOUND OR NEW.line_id IS NULL THEN RETURN NULL; END IF;
    SELECT max(bl.txn_date) INTO v_line FROM bank_match_items bi JOIN bank_statement_lines bl ON bl.id = bi.line_id WHERE bi.group_id = NEW.group_id;
    UPDATE bank_match_groups
       SET gl_date = CASE WHEN erp_gl_period_closed(v_seller, v_line) THEN (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE ELSE v_line END
     WHERE id = NEW.group_id;
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_bank_match_gl_date ON bank_match_items;
CREATE TRIGGER trg_bank_match_gl_date AFTER INSERT ON bank_match_items FOR EACH ROW EXECUTE FUNCTION erp_bank_match_gl_date();
UPDATE bank_match_groups g SET gl_date = (SELECT max(bl.txn_date) FROM bank_match_items bi JOIN bank_statement_lines bl ON bl.id = bi.line_id WHERE bi.group_id = g.id)
 WHERE g.gl_date IS NULL;

-- -----------------------------------------------------------------------------
-- Chart of accounts
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_gl_ensure_accounts(p_seller_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO gl_accounts (seller_id, code, name, type, role)
    SELECT p_seller_id, a.code, a.name, a.type, a.role
      FROM (VALUES
        ('1000', 'Cash in hand', 'asset', 'cash'),
        ('1010', 'Bank and UPI', 'asset', 'bank'),
        ('1100', 'Trade receivables', 'asset', 'receivables'),
        ('1200', 'Inventory', 'asset', 'inventory'),
        ('1301', 'Input CGST', 'asset', 'input_cgst'),
        ('1302', 'Input SGST', 'asset', 'input_sgst'),
        ('1303', 'Input IGST', 'asset', 'input_igst'),
        ('1304', 'Input cess', 'asset', 'input_cess'),
        ('1305', 'Input GST on expenses', 'asset', 'input_gst'),
        ('1450', 'Rep cash shortages receivable', 'asset', 'rep_shortage'),
        ('2000', 'Trade payables', 'liability', 'payables'),
        ('2101', 'Output CGST', 'liability', 'output_cgst'),
        ('2102', 'Output SGST', 'liability', 'output_sgst'),
        ('2103', 'Output IGST', 'liability', 'output_igst'),
        ('2104', 'Output cess', 'liability', 'output_cess'),
        ('2200', 'Goods received, not billed', 'liability', 'grni'),
        ('2300', 'Salaries payable', 'liability', 'salaries_payable'),
        ('2310', 'Payroll deductions payable', 'liability', 'payroll_deductions'),
        ('3000', 'Owner''s capital', 'equity', 'owner_capital'),
        ('3010', 'Owner''s drawings', 'equity', 'owner_drawings'),
        ('3100', 'Opening balances', 'equity', 'opening_balance'),
        ('4000', 'Sales', 'income', 'sales'),
        ('4010', 'Sales returns', 'income', 'sales_returns'),
        ('4200', 'Stock gains', 'income', 'stock_gain'),
        ('4300', 'Supplier claims and credits', 'income', 'claims_income'),
        ('4400', 'Cash over', 'income', 'cash_over'),
        ('4900', 'Round off', 'income', 'round_off'),
        ('5000', 'Cost of goods sold', 'expense', 'cogs'),
        ('6000', 'Expenses', 'expense', 'expenses'),
        ('6100', 'Salaries and wages', 'expense', 'salaries'),
        ('6200', 'Stock write-offs', 'expense', 'stock_writeoff'),
        ('6300', 'Cash shortages written off', 'expense', 'cash_shortage')) AS a(code, name, type, role)
     WHERE NOT EXISTS (SELECT 1 FROM gl_accounts g WHERE g.seller_id = p_seller_id AND (g.role = a.role OR g.code = a.code));
    INSERT INTO gl_settings (seller_id) VALUES (p_seller_id) ON CONFLICT DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION erp_gl_account(p_seller_id UUID, p_role TEXT)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT id FROM gl_accounts WHERE seller_id = p_seller_id AND role = p_role; $$;

-- Closed: the month is closed, or it is before the month the books start.
CREATE OR REPLACE FUNCTION erp_gl_period_closed(p_seller_id UUID, p_date DATE)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT p_date IS NOT NULL AND (
        EXISTS (SELECT 1 FROM gl_periods WHERE seller_id = p_seller_id
                   AND period = date_trunc('month', (p_date)::TIMESTAMP)::DATE AND status = 'closed')
        OR EXISTS (SELECT 1 FROM gl_settings WHERE seller_id = p_seller_id AND books_start IS NOT NULL AND p_date < books_start));
$$;

-- The first month from p_date's on that is not closed: where something found in a closed
-- month is listed, so it holds up the next close (the current month is never closed).
CREATE OR REPLACE FUNCTION erp_gl_next_open_month(p_seller_id UUID, p_date DATE)
RETURNS DATE LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m DATE := date_trunc('month', COALESCE(p_date, erp_today_ist())::TIMESTAMP)::DATE;
        v_now DATE := date_trunc('month', erp_today_ist()::TIMESTAMP)::DATE;
BEGIN
    WHILE m < v_now AND erp_gl_period_closed(p_seller_id, m) LOOP
        m := (m + INTERVAL '1 month')::DATE;
    END LOOP;
    RETURN m;
END;
$$;

-- Money method -> account role.
CREATE OR REPLACE FUNCTION erp_gl_money_role(p_method TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$ SELECT CASE WHEN lower(btrim(COALESCE(p_method, 'cash'))) IN ('cash', '') THEN 'cash' ELSE 'bank' END; $$;

-- -----------------------------------------------------------------------------
-- What a source should post
-- -----------------------------------------------------------------------------
-- A bank match: its date (fixed when matched; else the latest bank line), status, and the signed amount of the cash
-- entries in it (entries since reversed or cancelled count for nothing; no method = cash,
-- as in their own postings). NULL = no match.
CREATE OR REPLACE FUNCTION erp_gl_bank_match_cash(p_seller_id UUID, p_group_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT jsonb_build_object(
        'status', g.status,
        'date', COALESCE(g.gl_date, (SELECT max(bl.txn_date) FROM bank_match_items bi JOIN bank_statement_lines bl ON bl.id = bi.line_id WHERE bi.group_id = g.id)),
        'value', (SELECT COALESCE(SUM(x.amount), 0) FROM (
                     SELECT bi.amount, CASE bi.book_type
                         WHEN 'receipt' THEN (SELECT COALESCE(r.payment_method, 'cash') FROM customer_receipts r WHERE r.id = bi.book_id AND COALESCE(r.status, 'active') <> 'reversed')
                         WHEN 'payment' THEN (SELECT COALESCE(y.payment_method, 'cash') FROM payments y WHERE y.id = bi.book_id AND COALESCE(y.status, 'completed') <> 'cancelled')
                         WHEN 'expense' THEN (SELECT COALESCE(y.payment_method, 'cash') FROM expenses y WHERE y.id = bi.book_id AND y.status = 'paid')
                         WHEN 'claim_cash' THEN (SELECT COALESCE(y.method, 'cash') FROM supplier_claim_settlements y WHERE y.id = bi.book_id AND y.status = 'active') END AS method
                       FROM bank_match_items bi WHERE bi.group_id = g.id AND bi.book_id IS NOT NULL) x
                   WHERE x.method IS NOT NULL AND erp_gl_money_role(x.method) = 'cash'))
      FROM bank_match_groups g WHERE g.id = p_group_id AND g.seller_id = p_seller_id;
$$;

-- {date, reference, memo, lines: [{role, amount (+debit / -credit), party_type, party_id}],
--  problem: {kind, message, amount, explainable} | null}. No lines = nothing to post.
CREATE OR REPLACE FUNCTION erp_gl_expected(p_seller_id UUID, p_type TEXT, p_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    i invoices; p payments; e expenses; t inventory_transactions; cs supplier_claim_settlements; pm pos_cash_movements; h rep_handovers; he rep_handover_events;
    pr payroll_records;
    v_lines JSONB := '[]'::JSONB; v_date DATE; v_ref TEXT; v_memo TEXT; v_problem JSONB; v_round NUMERIC; v_val NUMERIC; v_in BOOLEAN; v_rt TEXT;
    v_cust UUID; v_supp UUID; v_cn BOOLEAN; v_counter TEXT; v_bm JSONB;
BEGIN
    IF p_type = 'invoice' THEN
        SELECT * INTO i FROM invoices WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := i.invoice_date; v_ref := i.invoice_number;
        v_cn := i.reverses_invoice_id IS NOT NULL;
        IF (i.invoice_type = 'sales' AND i.status IN ('draft', 'cancelled')) OR (i.invoice_type = 'purchase' AND i.status = 'cancelled') THEN
            RETURN jsonb_build_object('date', v_date, 'reference', v_ref, 'lines', '[]'::JSONB);
        END IF;
        v_round := COALESCE(i.total_amount, 0) - COALESCE(i.taxable_amount, 0) - COALESCE(i.cgst_amount, 0) - COALESCE(i.sgst_amount, 0)
                   - COALESCE(i.igst_amount, 0) - COALESCE(i.cess_amount, 0);
        IF abs(v_round) > 1 THEN
            v_problem := jsonb_build_object('kind', 'unbalanced_source', 'explainable', FALSE, 'amount', v_round,
                'message', format('%s: total %s does not equal taxable value plus GST (difference %s). Fix the bill.', v_ref, i.total_amount, v_round));
            RETURN jsonb_build_object('date', v_date, 'reference', v_ref, 'lines', '[]'::JSONB, 'problem', v_problem);
        END IF;
        IF i.invoice_type = 'sales' THEN
            v_memo := CASE WHEN v_cn THEN 'Credit note ' ELSE 'Sales bill ' END || v_ref;
            v_lines := jsonb_build_array(
                jsonb_build_object('role', 'receivables', 'amount', i.total_amount, 'party_type', 'customer', 'party_id', i.customer_id),
                jsonb_build_object('role', CASE WHEN v_cn THEN 'sales_returns' ELSE 'sales' END, 'amount', -COALESCE(i.taxable_amount, 0)),
                jsonb_build_object('role', 'output_cgst', 'amount', -COALESCE(i.cgst_amount, 0)),
                jsonb_build_object('role', 'output_sgst', 'amount', -COALESCE(i.sgst_amount, 0)),
                jsonb_build_object('role', 'output_igst', 'amount', -COALESCE(i.igst_amount, 0)),
                jsonb_build_object('role', 'output_cess', 'amount', -COALESCE(i.cess_amount, 0)),
                jsonb_build_object('role', 'round_off', 'amount', -v_round));
        ELSE
            v_memo := CASE WHEN v_cn THEN 'Purchase return ' ELSE 'Purchase bill ' END || v_ref;
            v_lines := jsonb_build_array(
                jsonb_build_object('role', 'payables', 'amount', -i.total_amount, 'party_type', 'supplier', 'party_id', i.supplier_id),
                jsonb_build_object('role', 'grni', 'amount', COALESCE(i.taxable_amount, 0)),
                jsonb_build_object('role', 'input_cgst', 'amount', COALESCE(i.cgst_amount, 0)),
                jsonb_build_object('role', 'input_sgst', 'amount', COALESCE(i.sgst_amount, 0)),
                jsonb_build_object('role', 'input_igst', 'amount', COALESCE(i.igst_amount, 0)),
                jsonb_build_object('role', 'input_cess', 'amount', COALESCE(i.cess_amount, 0)),
                jsonb_build_object('role', 'round_off', 'amount', v_round));
        END IF;

    ELSIF p_type = 'payment' THEN
        SELECT * INTO p FROM payments WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := p.payment_date; v_ref := p.payment_number;
        IF COALESCE(p.status, 'completed') = 'cancelled' OR COALESCE(p.amount, 0) = 0 THEN
            RETURN jsonb_build_object('date', v_date, 'reference', v_ref, 'lines', '[]'::JSONB);
        END IF;
        IF p.payment_type = 'made' THEN
            v_memo := 'Payment made ' || COALESCE(v_ref, '');
            v_lines := jsonb_build_array(
                jsonb_build_object('role', 'payables', 'amount', p.amount, 'party_type', 'supplier', 'party_id', p.supplier_id),
                jsonb_build_object('role', CASE WHEN lower(COALESCE(p.payment_method, '')) = 'supplier_credit' THEN 'claims_income'
                                                ELSE erp_gl_money_role(p.payment_method) END, 'amount', -p.amount));
        ELSE
            v_memo := 'Payment received ' || COALESCE(v_ref, '');
            v_lines := jsonb_build_array(
                jsonb_build_object('role', erp_gl_money_role(p.payment_method), 'amount', p.amount),
                jsonb_build_object('role', 'receivables', 'amount', -p.amount, 'party_type', 'customer', 'party_id', p.customer_id));
        END IF;

    ELSIF p_type = 'expense' THEN
        SELECT * INTO e FROM expenses WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := e.expense_date; v_ref := e.expense_number; v_memo := 'Expense ' || COALESCE(e.expense_number, '') || ' ' || COALESCE(e.category, '');
        -- Paid the same day: straight from cash / bank. Otherwise owed until paid (expense_payment).
        v_lines := jsonb_build_array(
            -- PF, ESI and TDS deducted from salaries, paid to the government: clears what payroll owes.
            jsonb_build_object('role', CASE WHEN lower(btrim(COALESCE(e.category, ''))) = 'pf, esi & tds paid' THEN 'payroll_deductions' ELSE 'expenses' END,
                               'amount', e.amount - COALESCE(e.tax_amount, 0)),
            jsonb_build_object('role', 'input_gst', 'amount', COALESCE(e.tax_amount, 0)),
            CASE WHEN e.status = 'paid' AND COALESCE(e.paid_on, e.expense_date) <= e.expense_date
                 THEN jsonb_build_object('role', erp_gl_money_role(e.payment_method), 'amount', -e.amount)
                 ELSE jsonb_build_object('role', 'payables', 'amount', -e.amount, 'party_type', 'supplier', 'party_id', e.supplier_id) END);

    ELSIF p_type = 'expense_payment' THEN
        SELECT * INTO e FROM expenses WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := COALESCE(e.paid_on, e.expense_date); v_ref := e.expense_number;
        IF e.status <> 'paid' OR COALESCE(e.paid_on, e.expense_date) <= e.expense_date THEN
            RETURN jsonb_build_object('date', v_date, 'reference', v_ref, 'lines', '[]'::JSONB);
        END IF;
        v_memo := 'Expense paid ' || COALESCE(e.expense_number, '');
        v_lines := jsonb_build_array(
            jsonb_build_object('role', 'payables', 'amount', e.amount, 'party_type', 'supplier', 'party_id', e.supplier_id),
            jsonb_build_object('role', erp_gl_money_role(e.payment_method), 'amount', -e.amount));

    ELSIF p_type = 'bank_match' THEN
        -- Cash entries matched to the bank: the money moved between Cash in hand and Bank.
        v_bm := erp_gl_bank_match_cash(p_seller_id, p_id);
        IF v_bm IS NULL THEN RETURN NULL; END IF;
        v_date := COALESCE((v_bm->>'date')::DATE, erp_today_ist()); v_val := (v_bm->>'value')::NUMERIC;
        -- Signed like the bank: in = cash deposited; out = a cash payment made from a withdrawal.
        v_memo := CASE WHEN v_val < 0 THEN 'Cash withdrawn from the bank' ELSE 'Cash deposited at the bank' END;
        IF v_bm->>'status' <> 'active' OR v_val = 0 THEN RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB); END IF;
        v_lines := jsonb_build_array(jsonb_build_object('role', 'bank', 'amount', v_val), jsonb_build_object('role', 'cash', 'amount', -v_val));

    ELSIF p_type = 'stock' THEN
        SELECT * INTO t FROM inventory_transactions WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := (t.created_at AT TIME ZONE 'Asia/Kolkata')::DATE;
        v_rt := lower(COALESCE(t.reference_type, ''));
        IF v_rt IN ('transfer', 'stock_transfer') THEN
            RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB);
        END IF;
        v_in := t.transaction_type = 'in';
        v_memo := CASE WHEN v_in THEN 'Stock in' ELSE 'Stock out' END || ' (' || COALESCE(NULLIF(v_rt, ''), 'no reference') || ')';
        -- No cost: not in the inventory value and not posted; reconcile lists it per product.
        IF t.unit_cost IS NULL THEN RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB, 'memo', v_memo); END IF;
        v_val := ROUND(t.quantity * t.unit_cost, 2);
        IF v_val = 0 THEN RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB); END IF;
        v_counter := CASE
            -- A bill, its credit note or its cancellation: a purchase bill's goods go against
            -- goods received not billed, a sale's against cost of goods sold.
            WHEN v_rt IN ('invoice', 'credit_note', 'reversal', 'invoice_cancellation') THEN
                CASE WHEN (SELECT x.invoice_type FROM invoices x WHERE x.id = t.reference_id) = 'purchase' THEN 'grni' ELSE 'cogs' END
            WHEN v_rt IN ('order', 'sales_order') THEN 'cogs'
            WHEN v_rt IN ('purchase_order', 'purchase') THEN 'grni'
            -- A batch received from a supplier waits for the supplier's bill; without a supplier it is opening stock.
            WHEN v_rt = 'batch_receipt' THEN
                CASE WHEN EXISTS (SELECT 1 FROM inventory_lots l WHERE l.product_id = t.product_id AND l.lot_number = t.batch_number
                                     AND l.supplier_id IS NOT NULL) THEN 'grni' ELSE 'opening_balance' END
            WHEN v_rt = 'supplier_claim' THEN 'claims_income'
            -- An offline bill sold more than was on hand: the stock was there, uncounted.
            WHEN v_rt IN ('stock_adjustment', 'adjustment', 'stock_take', 'offline_invoice_adjustment') THEN
                CASE WHEN v_in THEN 'stock_gain' ELSE 'stock_writeoff' END
            WHEN v_in THEN 'opening_balance'
            ELSE 'stock_writeoff' END;
        v_lines := jsonb_build_array(
            jsonb_build_object('role', 'inventory', 'amount', CASE WHEN v_in THEN v_val ELSE -v_val END),
            jsonb_build_object('role', v_counter, 'amount', CASE WHEN v_in THEN -v_val ELSE v_val END));

    ELSIF p_type = 'claim_settlement' THEN
        SELECT * INTO cs FROM supplier_claim_settlements WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := cs.settled_on; v_ref := cs.reference;
        SELECT supplier_id INTO v_supp FROM supplier_claims WHERE id = cs.claim_id;
        IF cs.status = 'reversed' OR cs.kind IN ('replacement', 'write_off') OR (cs.kind = 'credit' AND cs.payment_id IS NOT NULL) THEN
            -- Replacements post as stock; a credit applied to a bill posts as its payment.
            RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB);
        END IF;
        v_memo := 'Supplier claim settled (' || cs.kind || ')';
        v_lines := jsonb_build_array(
            CASE WHEN cs.kind = 'cash' THEN jsonb_build_object('role', erp_gl_money_role(cs.method), 'amount', cs.amount)
                 ELSE jsonb_build_object('role', 'payables', 'amount', cs.amount, 'party_type', 'supplier', 'party_id', v_supp) END,
            jsonb_build_object('role', 'claims_income', 'amount', -cs.amount));

    ELSIF p_type = 'pos_cash' THEN
        SELECT * INTO pm FROM pos_cash_movements WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := (pm.created_at AT TIME ZONE 'Asia/Kolkata')::DATE; v_ref := pm.reference;
        IF pm.kind = 'expense' THEN RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB); END IF;  -- posts as the expense
        v_memo := 'Counter cash ' || pm.kind;
        v_lines := CASE pm.kind
            WHEN 'refund' THEN jsonb_build_array(jsonb_build_object('role', 'receivables', 'amount', pm.amount, 'party_type', 'customer', 'party_id', NULL),
                                                 jsonb_build_object('role', 'cash', 'amount', -pm.amount))
            WHEN 'pay_in' THEN jsonb_build_array(jsonb_build_object('role', 'cash', 'amount', pm.amount),
                                                 jsonb_build_object('role', 'owner_capital', 'amount', -pm.amount))
            ELSE jsonb_build_array(jsonb_build_object('role', 'owner_drawings', 'amount', pm.amount),
                                   jsonb_build_object('role', 'cash', 'amount', -pm.amount)) END;

    ELSIF p_type = 'handover' THEN
        SELECT * INTO h FROM rep_handovers WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := (h.created_at AT TIME ZONE 'Asia/Kolkata')::DATE;
        IF h.difference = 0 THEN RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB); END IF;
        v_memo := CASE WHEN h.difference < 0 THEN 'Rep cash short' ELSE 'Rep cash over' END;
        v_lines := CASE WHEN h.difference < 0 THEN
            jsonb_build_array(jsonb_build_object('role', 'rep_shortage', 'amount', -h.difference, 'party_type', 'member', 'party_id', h.member_id),
                              jsonb_build_object('role', 'cash', 'amount', h.difference))
          ELSE jsonb_build_array(jsonb_build_object('role', 'cash', 'amount', h.difference),
                                 jsonb_build_object('role', 'cash_over', 'amount', -h.difference)) END;

    ELSIF p_type = 'handover_event' THEN
        SELECT * INTO he FROM rep_handover_events WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := (he.created_at AT TIME ZONE 'Asia/Kolkata')::DATE;
        IF he.action = 'recorded' OR he.amount = 0 THEN RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB); END IF;
        SELECT * INTO h FROM rep_handovers WHERE id = he.handover_id;
        v_memo := 'Rep shortage ' || replace(he.action, '_', ' ');
        v_lines := jsonb_build_array(
            jsonb_build_object('role', CASE he.action WHEN 'paid' THEN 'cash' WHEN 'salary_deduction' THEN 'salaries_payable' ELSE 'cash_shortage' END,
                               'amount', he.amount),
            jsonb_build_object('role', 'rep_shortage', 'amount', -he.amount, 'party_type', 'member', 'party_id', h.member_id));
    ELSIF p_type = 'payroll' THEN
        -- Posted when paid, on the day it was paid: gross pay is the expense; the employee
        -- gets net pay; statutory deductions (PF, ESI, professional tax, TDS) are owed to the
        -- government; other deductions (e.g. a rep's cash shortage) settle what the employee
        -- owes through Salaries payable.
        SELECT * INTO pr FROM payroll_records WHERE id = p_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_date := COALESCE(pr.paid_on, (pr.period_month + INTERVAL '1 month - 1 day')::DATE);
        IF pr.status <> 'paid' THEN RETURN jsonb_build_object('date', v_date, 'lines', '[]'::JSONB); END IF;
        v_ref := to_char(pr.period_month, 'Mon YYYY'); v_memo := 'Salary paid for ' || v_ref;
        v_lines := jsonb_build_array(
            jsonb_build_object('role', 'salaries', 'amount', pr.gross_pay),
            jsonb_build_object('role', erp_gl_money_role(pr.payment_method), 'amount', -pr.net_pay),
            jsonb_build_object('role', 'payroll_deductions', 'amount', -(pr.pf + pr.esi + pr.professional_tax + pr.tds)),
            jsonb_build_object('role', 'salaries_payable', 'amount', -pr.other_deductions));
    ELSE
        RAISE EXCEPTION 'Unknown source %', p_type USING ERRCODE = '22023';
    END IF;

    -- Drop zero lines.
    SELECT COALESCE(jsonb_agg(l), '[]'::JSONB) INTO v_lines FROM jsonb_array_elements(v_lines) l WHERE (l->>'amount')::NUMERIC <> 0;
    RETURN jsonb_build_object('date', v_date, 'reference', v_ref, 'memo', v_memo, 'lines', v_lines, 'problem', v_problem);
END;
$$;

-- Lines as a comparable value: sorted, merged by role and party.
CREATE OR REPLACE FUNCTION erp_gl_norm(p_lines JSONB)
RETURNS JSONB LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(jsonb_agg(jsonb_build_object('role', role, 'party_id', party_id, 'amount', amt) ORDER BY role, party_id), '[]'::JSONB)
      FROM (SELECT l->>'role' AS role, NULLIF(l->>'party_id', '') AS party_id, SUM((l->>'amount')::NUMERIC) AS amt
              FROM jsonb_array_elements(COALESCE(p_lines, '[]'::JSONB)) l GROUP BY 1, 2) x
     WHERE amt <> 0;
$$;

CREATE OR REPLACE FUNCTION erp_gl_posted_lines(p_journal_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT erp_gl_norm(COALESCE(jsonb_agg(jsonb_build_object('role', COALESCE(a.role, a.id::TEXT), 'party_id', l.party_id, 'amount', l.debit - l.credit)), '[]'::JSONB))
      FROM gl_lines l JOIN gl_accounts a ON a.id = l.account_id WHERE l.journal_id = p_journal_id;
$$;

-- Write one journal. p_lines: [{role or account_id, amount (+debit), party_type, party_id, memo}].
CREATE OR REPLACE FUNCTION erp_gl_write(p_seller_id UUID, p_date DATE, p_type TEXT, p_source UUID, p_version INT, p_lines JSONB,
                                        p_reference TEXT, p_memo TEXT, p_reverses UUID DEFAULT NULL, p_corrects UUID DEFAULT NULL,
                                        p_source_hash TEXT DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID; l JSONB; v_acc UUID; v_amt NUMERIC;
BEGIN
    INSERT INTO gl_journals (seller_id, journal_date, period, source_type, source_id, version, reverses_journal_id, corrects_journal_id,
                             reference, memo, posted_by, source_hash)
    VALUES (p_seller_id, p_date, date_trunc('month', (p_date)::TIMESTAMP)::DATE, p_type, p_source, p_version, p_reverses, p_corrects,
            left(p_reference, 120), left(p_memo, 300), auth.uid(), p_source_hash)
    RETURNING id INTO v_id;
    FOR l IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        v_amt := ROUND((l->>'amount')::NUMERIC, 2);
        IF v_amt = 0 THEN CONTINUE; END IF;
        v_acc := COALESCE(NULLIF(l->>'account_id', '')::UUID, erp_gl_account(p_seller_id, l->>'role'));
        IF v_acc IS NULL THEN RAISE EXCEPTION 'No account for %', COALESCE(l->>'role', l->>'account_id') USING ERRCODE = 'P0002'; END IF;
        INSERT INTO gl_lines (seller_id, journal_id, account_id, debit, credit, party_type, party_id, memo)
        VALUES (p_seller_id, v_id, v_acc, GREATEST(v_amt, 0), GREATEST(-v_amt, 0),
                CASE WHEN NULLIF(l->>'party_id', '') IS NULL THEN NULL ELSE l->>'party_type' END, NULLIF(l->>'party_id', '')::UUID,
                left(l->>'memo', 200));
    END LOOP;
    RETURN v_id;
END;
$$;

-- Bring one source's posting up to date. Returns {result, problem}.
--   unchanged / posted / reposted / reversed / closed (source in a closed month: untouched) / none
CREATE OR REPLACE FUNCTION erp_gl_post_source(p_seller_id UUID, p_type TEXT, p_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE e JSONB; cur gl_journals; v_new JSONB; v_old JSONB; v_ver INT; v_sum NUMERIC; v_problem JSONB;
        v_hash TEXT := erp_gl_source_hash(p_seller_id, p_type, p_id);
BEGIN
    e := erp_gl_expected(p_seller_id, p_type, p_id);
    SELECT * INTO cur FROM gl_journals WHERE seller_id = p_seller_id AND source_type = p_type AND source_id = p_id AND status = 'posted' FOR UPDATE;
    IF e IS NULL THEN
        -- The source is gone.
        IF cur.id IS NULL THEN RETURN jsonb_build_object('result', 'none'); END IF;
        IF erp_gl_period_closed(p_seller_id, cur.journal_date) THEN
            RETURN jsonb_build_object('result', 'closed', 'problem', jsonb_build_object('kind', 'source_missing', 'explainable', TRUE,
                'message', format('A posting (%s) points at a record that no longer exists, in a closed month', COALESCE(cur.reference, cur.memo))));
        END IF;
        PERFORM erp_gl_write(p_seller_id, cur.journal_date, 'reversal', cur.id, 1,
            (SELECT jsonb_agg(jsonb_build_object('account_id', account_id, 'amount', credit - debit, 'party_type', party_type, 'party_id', party_id)) FROM gl_lines WHERE journal_id = cur.id),
            cur.reference, 'Reversed: the record was removed', cur.id);
        UPDATE gl_journals SET status = 'reversed' WHERE id = cur.id;
        -- Deleted on purpose (an expense removed, a bank charge undone): the reversal is the record.
        IF EXISTS (SELECT 1 FROM gl_source_deletions d WHERE d.seller_id = p_seller_id AND d.source_type = p_type AND d.source_id = p_id) THEN
            RETURN jsonb_build_object('result', 'reversed');
        END IF;
        RETURN jsonb_build_object('result', 'reversed', 'problem', jsonb_build_object('kind', 'posting_repaired', 'explainable', TRUE,
            'message', format('%s was posted but its record no longer exists: the posting was reversed', COALESCE(cur.reference, cur.memo))));
    END IF;
    v_problem := e->'problem';
    IF jsonb_typeof(v_problem) <> 'object' THEN v_problem := NULL; END IF;
    v_new := erp_gl_norm(e->'lines');
    SELECT COALESCE(SUM((x->>'amount')::NUMERIC), 0) INTO v_sum FROM jsonb_array_elements(v_new) x;
    IF v_sum <> 0 THEN
        RETURN jsonb_build_object('result', 'none', 'problem', jsonb_build_object('kind', 'unbalanced_source', 'explainable', FALSE,
            'message', format('%s does not balance (off by %s)', COALESCE(e->>'reference', e->>'memo'), v_sum)));
    END IF;
    IF cur.id IS NOT NULL THEN
        v_old := erp_gl_posted_lines(cur.id);
        IF v_old = v_new AND cur.journal_date = (e->>'date')::DATE THEN
            -- A source with a problem is checked every time (the problem is listed again).
            IF v_problem IS NULL AND cur.source_hash IS DISTINCT FROM v_hash THEN
                UPDATE gl_journals SET source_hash = v_hash WHERE id = cur.id;
            END IF;
            RETURN jsonb_build_object('result', 'unchanged', 'problem', v_problem);
        END IF;
        IF erp_gl_period_closed(p_seller_id, cur.journal_date) OR erp_gl_period_closed(p_seller_id, (e->>'date')::DATE) THEN
            RETURN jsonb_build_object('result', 'closed', 'problem', jsonb_build_object('kind', 'changed_after_close', 'explainable', TRUE,
                'message', format('%s changed after its month was closed. Reopen the month, or post an approved correction and explain this.', COALESCE(cur.reference, cur.memo))));
        END IF;
        PERFORM erp_gl_write(p_seller_id, cur.journal_date, 'reversal', cur.id, 1,
            (SELECT jsonb_agg(jsonb_build_object('account_id', account_id, 'amount', credit - debit, 'party_type', party_type, 'party_id', party_id)) FROM gl_lines WHERE journal_id = cur.id),
            cur.reference, 'Reversed: ' || COALESCE(cur.memo, '') || ' changed', cur.id);
        UPDATE gl_journals SET status = 'reversed' WHERE id = cur.id;
    ELSIF jsonb_array_length(v_new) = 0 THEN
        RETURN jsonb_build_object('result', 'none', 'problem', v_problem);
    ELSIF erp_gl_period_closed(p_seller_id, (e->>'date')::DATE) THEN
        RETURN jsonb_build_object('result', 'closed', 'problem', jsonb_build_object('kind', 'changed_after_close', 'explainable', TRUE,
            'message', format('%s is dated in a closed month but was never posted. Reopen the month, or post an approved correction and explain this.', COALESCE(e->>'reference', e->>'memo'))));
    END IF;
    IF jsonb_array_length(v_new) = 0 THEN
        RETURN jsonb_build_object('result', 'reversed', 'problem', v_problem);
    END IF;
    SELECT COALESCE(MAX(version), 0) + 1 INTO v_ver FROM gl_journals WHERE seller_id = p_seller_id AND source_type = p_type AND source_id = p_id;
    -- A source with a problem keeps no hash, so it is checked (and listed) every time.
    PERFORM erp_gl_write(p_seller_id, (e->>'date')::DATE, p_type, p_id, v_ver, e->'lines', e->>'reference', e->>'memo', NULL, NULL,
                         CASE WHEN v_problem IS NULL THEN v_hash END);
    RETURN jsonb_build_object('result', CASE WHEN cur.id IS NULL THEN 'posted' ELSE 'reposted' END, 'problem', v_problem);
END;
$$;

-- Every source document of the seller (all dates), with a hash of what its posting reads:
-- the row, plus the claim's supplier, the handover's rep, a bank match's cash entries.
CREATE OR REPLACE FUNCTION erp_gl_sources(p_seller_id UUID)
RETURNS TABLE (source_type TEXT, source_id UUID, h TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT 'invoice', x.id, md5(to_jsonb(x)::TEXT) FROM invoices x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'payment', x.id, md5(to_jsonb(x)::TEXT) FROM payments x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'expense', x.id, md5(to_jsonb(x)::TEXT) FROM expenses x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'expense_payment', x.id, md5(to_jsonb(x)::TEXT) FROM expenses x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'bank_match', x.id, md5(COALESCE(erp_gl_bank_match_cash(p_seller_id, x.id)::TEXT, '')) FROM bank_match_groups x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'stock', x.id, md5(to_jsonb(x)::TEXT) FROM inventory_transactions x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'claim_settlement', x.id, md5(to_jsonb(x)::TEXT || COALESCE(c.supplier_id::TEXT, ''))
                FROM supplier_claim_settlements x LEFT JOIN supplier_claims c ON c.id = x.claim_id WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'pos_cash', x.id, md5(to_jsonb(x)::TEXT) FROM pos_cash_movements x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'handover', x.id, md5(to_jsonb(x)::TEXT) FROM rep_handovers x WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'handover_event', x.id, md5(to_jsonb(x)::TEXT || COALESCE(h.member_id::TEXT, ''))
                FROM rep_handover_events x LEFT JOIN rep_handovers h ON h.id = x.handover_id WHERE x.seller_id = p_seller_id
    UNION ALL SELECT 'payroll', x.id, md5(to_jsonb(x)::TEXT) FROM payroll_records x WHERE x.seller_id = p_seller_id;
$$;

CREATE OR REPLACE FUNCTION erp_gl_source_hash(p_seller_id UUID, p_type TEXT, p_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT CASE p_type
        WHEN 'invoice' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM invoices x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'payment' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM payments x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'expense' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM expenses x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'expense_payment' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM expenses x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'bank_match' THEN (SELECT md5(COALESCE(erp_gl_bank_match_cash(p_seller_id, x.id)::TEXT, '')) FROM bank_match_groups x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'stock' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM inventory_transactions x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'claim_settlement' THEN (SELECT md5(to_jsonb(x)::TEXT || COALESCE(c.supplier_id::TEXT, ''))
                                        FROM supplier_claim_settlements x LEFT JOIN supplier_claims c ON c.id = x.claim_id WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'pos_cash' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM pos_cash_movements x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'handover' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM rep_handovers x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'handover_event' THEN (SELECT md5(to_jsonb(x)::TEXT || COALESCE(h.member_id::TEXT, ''))
                                      FROM rep_handover_events x LEFT JOIN rep_handovers h ON h.id = x.handover_id WHERE x.id = p_id AND x.seller_id = p_seller_id)
        WHEN 'payroll' THEN (SELECT md5(to_jsonb(x)::TEXT) FROM payroll_records x WHERE x.id = p_id AND x.seller_id = p_seller_id)
        END;
$$;

CREATE OR REPLACE FUNCTION erp_gl_note_exception(p_seller_id UUID, p_period DATE, p_kind TEXT, p_ref_type TEXT, p_ref_id UUID, p_label TEXT,
                                                 p_amount NUMERIC, p_message TEXT, p_blocking BOOLEAN, p_explainable BOOLEAN)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO gl_exceptions (seller_id, period, kind, ref_type, ref_id, ref_label, amount, message, blocking, explainable, first_seen_at, last_seen_at,
                               last_seen_xact)
    VALUES (p_seller_id, p_period, p_kind, COALESCE(p_ref_type, ''), p_ref_id, left(p_label, 120), p_amount, left(p_message, 500), p_blocking, p_explainable,
            clock_timestamp(), clock_timestamp(), txid_current())
    ON CONFLICT (seller_id, period, kind, ref_type, COALESCE(ref_id, '00000000-0000-0000-0000-000000000000'::UUID)) DO UPDATE
       SET message = EXCLUDED.message, amount = EXCLUDED.amount, ref_label = EXCLUDED.ref_label, blocking = EXCLUDED.blocking,
           explainable = EXCLUDED.explainable, last_seen_at = clock_timestamp(), last_seen_xact = EXCLUDED.last_seen_xact,
           -- Seen again after it was resolved: open again (an explanation still stands).
           status = CASE WHEN gl_exceptions.status = 'resolved' THEN 'open' ELSE gl_exceptions.status END;
END;
$$;

-- Post what is due, at most 5,000 documents a call (the first sync of a long history takes
-- a few calls; {more: n} says how many are left). Returns counts. Problems become
-- exceptions in their month; a change to a closed month's document is listed in the next
-- month to close, so it holds that close up.
--
-- Plans are made per call: a plan cached while the ledger is still empty scans the whole
-- of gl_journals for each source, so the first sync of a big book would slow as it writes.
CREATE OR REPLACE FUNCTION erp_gl_sync(p_seller_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata' SET plan_cache_mode = force_custom_plan
AS $$
DECLARE s RECORD; r JSONB; v_counts JSONB := '{}'::JSONB; v_k TEXT; e JSONB; j RECORD; v_date DATE; v_todo JSONB; v_same INT; v_left INT;
        -- A session may ask for smaller batches (erp.gl_sync_batch), never larger.
        v_batch INT := LEAST(GREATEST(COALESCE(NULLIF(current_setting('erp.gl_sync_batch', TRUE), '')::INT, 5000), 1), 5000);
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_gl_ensure_accounts(p_seller_id);
    -- One sync at a time per seller.
    PERFORM 1 FROM gl_settings WHERE seller_id = p_seller_id FOR UPDATE;
    -- What to look at, worked out once before anything is written: a source needs nothing
    -- when it is posted, or was checked and posts nothing, and its row is as it was then.
    SELECT COALESCE(jsonb_agg(jsonb_build_object('source_type', q.source_type, 'source_id', q.source_id, 'h', q.h)) FILTER (WHERE NOT q.same), '[]'::JSONB),
           count(*) FILTER (WHERE q.same)
      INTO v_todo, v_same
      FROM (SELECT x.source_type, x.source_id, x.h,
                   -- Posted from this row, or checked as this row (nothing to post, or a problem already listed).
                   (COALESCE(g.source_hash = x.h, FALSE) OR COALESCE(c.source_hash = x.h, FALSE)) AS same
              FROM erp_gl_sources(p_seller_id) x
              LEFT JOIN gl_journals g ON g.seller_id = p_seller_id AND g.source_type = x.source_type AND g.source_id = x.source_id
                                     AND g.status = 'posted' AND g.source_type NOT IN ('reversal', 'manual', 'correction', 'opening')
              LEFT JOIN gl_source_checks c ON c.seller_id = p_seller_id AND c.source_type = x.source_type AND c.source_id = x.source_id) q;
    IF v_same > 0 THEN v_counts := jsonb_build_object('unchanged', v_same); END IF;
    v_left := GREATEST(jsonb_array_length(v_todo) - v_batch, 0);
    FOR s IN SELECT * FROM jsonb_to_recordset(v_todo) AS t(source_type TEXT, source_id UUID, h TEXT) LIMIT v_batch LOOP
        BEGIN
            r := erp_gl_post_source(p_seller_id, s.source_type, s.source_id);
        EXCEPTION WHEN OTHERS THEN
            -- One bad document must not stop the books: it is listed instead.
            r := jsonb_build_object('result', 'error', 'problem', jsonb_build_object('kind', 'posting_error', 'explainable', FALSE,
                     'message', 'Could not post: ' || SQLERRM));
        END;
        v_k := r->>'result';
        v_counts := v_counts || jsonb_build_object(v_k, COALESCE((v_counts->>v_k)::INT, 0) + 1);
        IF jsonb_typeof(r->'problem') = 'object' THEN
            BEGIN
                e := erp_gl_expected(p_seller_id, s.source_type, s.source_id);
            EXCEPTION WHEN OTHERS THEN e := NULL;
            END;
            v_date := COALESCE((e->>'date')::DATE, erp_today_ist());
            -- Something in a closed month is listed in the next month to close, so it holds
            -- that close up (it does not move on once that month closes: the row is not
            -- looked at again until it changes).
            IF v_k = 'closed' THEN v_date := erp_gl_next_open_month(p_seller_id, v_date); END IF;
            PERFORM erp_gl_note_exception(p_seller_id, date_trunc('month', (v_date)::TIMESTAMP)::DATE, r->'problem'->>'kind', s.source_type, s.source_id,
                COALESCE(e->>'reference', e->>'memo'), NULLIF(r->'problem'->>'amount', '')::NUMERIC, r->'problem'->>'message',
                TRUE, COALESCE((r->'problem'->>'explainable')::BOOLEAN, TRUE));
            IF s.h IS NOT NULL THEN
                INSERT INTO gl_source_checks (seller_id, source_type, source_id, source_hash, problem) VALUES (p_seller_id, s.source_type, s.source_id, s.h, TRUE)
                ON CONFLICT (seller_id, source_type, source_id) DO UPDATE SET source_hash = EXCLUDED.source_hash, problem = TRUE, checked_at = NOW();
            END IF;
        ELSIF EXISTS (SELECT 1 FROM gl_journals g WHERE g.seller_id = p_seller_id AND g.source_type = s.source_type
                         AND g.source_id = s.source_id AND g.status = 'posted') THEN
            DELETE FROM gl_source_checks WHERE seller_id = p_seller_id AND source_type = s.source_type AND source_id = s.source_id;
        ELSIF s.h IS NOT NULL THEN
            INSERT INTO gl_source_checks (seller_id, source_type, source_id, source_hash) VALUES (p_seller_id, s.source_type, s.source_id, s.h)
            ON CONFLICT (seller_id, source_type, source_id) DO UPDATE SET source_hash = EXCLUDED.source_hash, problem = FALSE, checked_at = NOW();
        END IF;
    END LOOP;
    IF v_left > 0 THEN v_counts := v_counts || jsonb_build_object('more', v_left); END IF;
    -- Postings whose source is gone (deleted, or the link broken).
    FOR j IN WITH src AS MATERIALIZED (SELECT x.source_type, x.source_id FROM erp_gl_sources(p_seller_id) x)
             SELECT g.* FROM gl_journals g
              WHERE g.seller_id = p_seller_id AND g.status = 'posted' AND g.source_type NOT IN ('reversal', 'manual', 'correction', 'opening')
                AND NOT EXISTS (SELECT 1 FROM src WHERE src.source_type = g.source_type AND src.source_id = g.source_id) LOOP
        r := erp_gl_post_source(p_seller_id, j.source_type, j.source_id);
        v_counts := v_counts || jsonb_build_object('orphans', COALESCE((v_counts->>'orphans')::INT, 0) + 1);
        DELETE FROM gl_source_checks WHERE seller_id = p_seller_id AND source_type = j.source_type AND source_id = j.source_id;
        IF jsonb_typeof(r->'problem') = 'object' THEN
            PERFORM erp_gl_note_exception(p_seller_id, CASE WHEN r->>'result' = 'closed' THEN erp_gl_next_open_month(p_seller_id, j.period) ELSE j.period END,
                r->'problem'->>'kind', 'journal', j.id, COALESCE(j.reference, j.memo), NULL,
                r->'problem'->>'message', TRUE, COALESCE((r->'problem'->>'explainable')::BOOLEAN, TRUE));
        END IF;
    END LOOP;
    RETURN v_counts;
END;
$$;

-- -----------------------------------------------------------------------------
-- Reconcile a period
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_gl_trial_balance(p_seller_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(jsonb_agg(jsonb_build_object('account_id', a.id, 'code', a.code, 'name', a.name, 'type', a.type, 'role', a.role,
               'opening', x.opening, 'debit', x.debit, 'credit', x.credit, 'closing', x.opening + x.debit - x.credit) ORDER BY a.code), '[]'::JSONB)
      FROM gl_accounts a
      CROSS JOIN LATERAL (
          SELECT COALESCE(SUM(l.debit - l.credit) FILTER (WHERE j.journal_date < p_from), 0) AS opening,
                 COALESCE(SUM(l.debit) FILTER (WHERE j.journal_date BETWEEN p_from AND p_to), 0) AS debit,
                 COALESCE(SUM(l.credit) FILTER (WHERE j.journal_date BETWEEN p_from AND p_to), 0) AS credit
            FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
           WHERE l.seller_id = p_seller_id AND l.account_id = a.id AND j.journal_date <= p_to) x
     WHERE a.seller_id = p_seller_id AND (x.opening <> 0 OR x.debit <> 0 OR x.credit <> 0 OR a.role IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION erp_gl_reconcile(p_seller_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE v_sync JSONB; v_tb JSONB; m DATE; v_months DATE[]; r RECORD; v_gl NUMERIC; v_sub NUMERIC; v_stock NUMERIC;
        v_d NUMERIC; v_c NUMERIC; v_settings gl_settings; v_n INT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN RAISE EXCEPTION 'Choose the period' USING ERRCODE = '22023'; END IF;
    v_sync := erp_gl_sync(p_seller_id);
    IF v_sync ? 'more' THEN
        -- Still bringing a long history into the books: the checks would be wrong until done.
        RETURN jsonb_build_object('from', p_from, 'to', p_to, 'syncing', TRUE, 'sync', v_sync);
    END IF;
    SELECT array_agg(d::DATE) INTO v_months FROM generate_series(date_trunc('month', p_from::TIMESTAMP), date_trunc('month', p_to::TIMESTAMP), INTERVAL '1 month') d;

    -- (1) Every source posted once (sync just ran: anything left is a problem sync recorded,
    --     or a source that has lines but no live posting). Only unposted sources are looked
    --     at, once for the whole period.
    FOR r IN SELECT q.source_type, q.source_id, q.e, date_trunc('month', ((q.e->>'date')::DATE)::TIMESTAMP)::DATE AS mon FROM (
                SELECT s.source_type, s.source_id, erp_gl_expected(p_seller_id, s.source_type, s.source_id) AS e
                  FROM erp_gl_sources(p_seller_id) s
                 WHERE NOT EXISTS (SELECT 1 FROM gl_journals g WHERE g.seller_id = p_seller_id AND g.source_type = s.source_type
                                     AND g.source_id = s.source_id AND g.status = 'posted')
                   AND NOT EXISTS (SELECT 1 FROM gl_source_checks c WHERE c.seller_id = p_seller_id AND c.source_type = s.source_type
                                     AND c.source_id = s.source_id AND c.source_hash = s.h AND NOT c.problem)) q
              WHERE (q.e->>'date')::DATE BETWEEN v_months[1] AND p_to
                AND jsonb_array_length(erp_gl_norm(q.e->'lines')) > 0 LOOP
        PERFORM erp_gl_note_exception(p_seller_id, r.mon, 'missing_posting', r.source_type, r.source_id, COALESCE(r.e->>'reference', r.e->>'memo'),
            NULL, format('%s has no posting in the ledger', COALESCE(r.e->>'reference', r.e->>'memo')), TRUE, FALSE);
    END LOOP;

    FOREACH m IN ARRAY v_months LOOP
        -- (2) Journals balance (enforced at commit; listed in case of old data).
        FOR r IN SELECT j.id, j.reference, j.memo, SUM(l.debit) d, SUM(l.credit) c FROM gl_journals j JOIN gl_lines l ON l.journal_id = j.id
                  WHERE j.seller_id = p_seller_id AND j.period = m GROUP BY j.id HAVING SUM(l.debit) <> SUM(l.credit) LOOP
            PERFORM erp_gl_note_exception(p_seller_id, m, 'unbalanced_journal', 'journal', r.id, COALESCE(r.reference, r.memo), r.d - r.c,
                'A journal does not balance', TRUE, FALSE);
        END LOOP;
        -- (3) Bill balances agree with their payments (the stored paid amount drifts otherwise).
        FOR r IN SELECT i.id, i.invoice_number, i.paid_amount, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id
                                                                      AND COALESCE(p.status, 'completed') <> 'cancelled'), 0) AS paid
                   FROM invoices i
                  WHERE i.seller_id = p_seller_id AND i.invoice_date BETWEEN m AND (m + INTERVAL '1 month - 1 day')::DATE
                    AND i.status NOT IN ('draft', 'cancelled') AND i.reverses_invoice_id IS NULL LOOP
            IF abs(COALESCE(r.paid_amount, 0) - r.paid) >= 0.01 THEN
                PERFORM erp_gl_note_exception(p_seller_id, m, 'balance_drift', 'invoice', r.id, r.invoice_number, COALESCE(r.paid_amount, 0) - r.paid,
                    format('%s shows %s paid but its payments add up to %s', r.invoice_number, COALESCE(r.paid_amount, 0), r.paid), TRUE, TRUE);
            END IF;
        END LOOP;
        -- (4) Delivered app orders with no bill: stock left, no sale in the books. One line a month.
        SELECT count(DISTINCT t.reference_id) INTO v_n FROM inventory_transactions t
         WHERE t.seller_id = p_seller_id AND t.reference_type = 'order' AND t.transaction_type <> 'in'
           AND (t.created_at AT TIME ZONE 'Asia/Kolkata')::DATE BETWEEN m AND (m + INTERVAL '1 month - 1 day')::DATE
           AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.seller_id = p_seller_id AND i.source_order_id = t.reference_id AND i.status <> 'cancelled');
        IF v_n > 0 THEN
            PERFORM erp_gl_note_exception(p_seller_id, m, 'order_not_billed', '', NULL, NULL, v_n,
                format('%s delivered DukaaOn app order(s) have no bill: their cost is booked, the sale is not. Bill them, or explain.', v_n), TRUE, TRUE);
        END IF;
        -- (4b) Stock that moved without a cost is not in the inventory value. One line per product a month.
        FOR r IN SELECT t.product_id, COALESCE(pd.name, 'A product') AS name, count(*) AS c, SUM(t.quantity) AS q
                   FROM inventory_transactions t LEFT JOIN products pd ON pd.id = t.product_id
                  WHERE t.seller_id = p_seller_id AND t.unit_cost IS NULL
                    AND lower(COALESCE(t.reference_type, '')) NOT IN ('transfer', 'stock_transfer')
                    AND (t.created_at AT TIME ZONE 'Asia/Kolkata')::DATE BETWEEN m AND (m + INTERVAL '1 month - 1 day')::DATE
                  GROUP BY 1, 2 LOOP
            PERFORM erp_gl_note_exception(p_seller_id, m, 'missing_cost', 'product', r.product_id, r.name, NULL,
                format('%s: %s stock movement(s) (%s units) have no cost recorded, so they are not in the inventory value. Enter a purchase cost for the product.',
                       r.name, r.c, trim(trailing '.' FROM trim(trailing '0' FROM r.q::TEXT))), TRUE, TRUE);
        END LOOP;
        -- (5) Bank (F13): statements in the month must be closed (reconciled) and balance.
        FOR r IN SELECT s.id, s.status, s.file_name, a.name AS account, s.period_from, s.period_to,
                        (erp_bank_statement_summary(p_seller_id, s.id)->>'difference')::NUMERIC AS diff
                   FROM bank_statements s JOIN bank_accounts a ON a.id = s.bank_account_id
                  WHERE s.seller_id = p_seller_id AND COALESCE(s.period_from, m) <= (m + INTERVAL '1 month - 1 day')::DATE
                    AND COALESCE(s.period_to, s.period_from, m) >= m LOOP
            IF r.diff <> 0 THEN
                PERFORM erp_gl_note_exception(p_seller_id, m, 'bank_difference', 'bank_statement', r.id, r.account, r.diff,
                    format('Bank statement for %s does not balance: difference %s', r.account, r.diff), TRUE, TRUE);
            ELSIF r.status <> 'closed' THEN
                PERFORM erp_gl_note_exception(p_seller_id, m, 'bank_unreconciled', 'bank_statement', r.id, r.account, NULL,
                    format('Bank statement for %s (%s to %s) is not reconciled yet', r.account, r.period_from, r.period_to), TRUE, TRUE);
            END IF;
        END LOOP;
        -- (6) Rep cash still out at the end of the month: shown, does not block.
        FOR r IN SELECT h.member_id, m2.display_name, SUM(h.shortage_open) s FROM rep_handovers h JOIN seller_members m2 ON m2.id = h.member_id
                  WHERE h.seller_id = p_seller_id AND h.status = 'short' AND (h.created_at AT TIME ZONE 'Asia/Kolkata')::DATE <= (m + INTERVAL '1 month - 1 day')::DATE
                  GROUP BY 1, 2 LOOP
            PERFORM erp_gl_note_exception(p_seller_id, m, 'rep_shortage_open', 'member', r.member_id, r.display_name, r.s,
                format('%s has %s short from a cash handover, not resolved', r.display_name, r.s), FALSE, TRUE);
        END LOOP;
        -- (7) The mapping must have been reviewed.
        SELECT * INTO v_settings FROM gl_settings WHERE seller_id = p_seller_id;
        IF v_settings.mapping_reviewed_at IS NULL THEN
            PERFORM erp_gl_note_exception(p_seller_id, m, 'mapping_not_reviewed', '', NULL, NULL, NULL,
                'The account mapping has not been reviewed by you or your accountant', TRUE, FALSE);
        END IF;
    END LOOP;

    -- (8) Control accounts at the end of the period against the documents.
    m := date_trunc('month', (p_to)::TIMESTAMP)::DATE;
    -- Journals typed by hand (manual, corrections) are not in the documents: left out.
    SELECT COALESCE(SUM(l.debit - l.credit), 0) INTO v_gl FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
     WHERE l.seller_id = p_seller_id AND l.account_id = erp_gl_account(p_seller_id, 'receivables') AND j.journal_date <= p_to
       AND NOT (j.source_type IN ('manual', 'correction') OR (j.source_type = 'reversal' AND EXISTS (
                SELECT 1 FROM gl_journals o WHERE o.id = j.reverses_journal_id AND o.source_type IN ('manual', 'correction'))));
    SELECT COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.seller_id = p_seller_id AND i.invoice_type = 'sales'
                       AND i.status NOT IN ('draft', 'cancelled') AND i.invoice_date <= p_to
                       AND abs(i.total_amount - COALESCE(i.taxable_amount, 0) - COALESCE(i.cgst_amount, 0) - COALESCE(i.sgst_amount, 0)
                               - COALESCE(i.igst_amount, 0) - COALESCE(i.cess_amount, 0)) <= 1), 0)
         - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.seller_id = p_seller_id AND p.payment_type = 'received'
                       AND COALESCE(p.status, 'completed') <> 'cancelled' AND p.payment_date <= p_to), 0)
         + COALESCE((SELECT SUM(c.amount) FROM pos_cash_movements c WHERE c.seller_id = p_seller_id AND c.kind = 'refund'
                       AND (c.created_at AT TIME ZONE 'Asia/Kolkata')::DATE <= p_to), 0)
      INTO v_sub;
    IF abs(v_gl - v_sub) >= 0.01 THEN
        PERFORM erp_gl_note_exception(p_seller_id, m, 'receivables_mismatch', '', NULL, NULL, v_gl - v_sub,
            format('Receivables in the ledger (%s) differ from bills less payments (%s)', v_gl, v_sub), TRUE, TRUE);
    END IF;
    -- Payables: purchase bills less payments made and supplier credits, plus expenses owed.
    SELECT COALESCE(SUM(l.credit - l.debit), 0) INTO v_gl FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
     WHERE l.seller_id = p_seller_id AND l.account_id = erp_gl_account(p_seller_id, 'payables') AND j.journal_date <= p_to
       AND NOT (j.source_type IN ('manual', 'correction') OR (j.source_type = 'reversal' AND EXISTS (
                SELECT 1 FROM gl_journals o WHERE o.id = j.reverses_journal_id AND o.source_type IN ('manual', 'correction'))));
    SELECT COALESCE((SELECT SUM(i.total_amount) FROM invoices i WHERE i.seller_id = p_seller_id AND i.invoice_type = 'purchase'
                       AND i.status <> 'cancelled' AND i.invoice_date <= p_to
                       AND abs(i.total_amount - COALESCE(i.taxable_amount, 0) - COALESCE(i.cgst_amount, 0) - COALESCE(i.sgst_amount, 0)
                               - COALESCE(i.igst_amount, 0) - COALESCE(i.cess_amount, 0)) <= 1), 0)
         - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.seller_id = p_seller_id AND p.payment_type = 'made'
                       AND COALESCE(p.status, 'completed') <> 'cancelled' AND p.payment_date <= p_to), 0)
         - COALESCE((SELECT SUM(cs.amount) FROM supplier_claim_settlements cs WHERE cs.seller_id = p_seller_id AND cs.kind = 'credit'
                       AND cs.payment_id IS NULL AND cs.status = 'active' AND cs.settled_on <= p_to), 0)
         + COALESCE((SELECT SUM(x.amount) FROM expenses x WHERE x.seller_id = p_seller_id AND x.expense_date <= p_to
                       AND NOT (x.status = 'paid' AND COALESCE(x.paid_on, x.expense_date) <= x.expense_date)), 0)
         - COALESCE((SELECT SUM(x.amount) FROM expenses x WHERE x.seller_id = p_seller_id AND x.status = 'paid'
                       AND x.paid_on > x.expense_date AND x.paid_on <= p_to), 0)
      INTO v_sub;
    IF abs(v_gl - v_sub) >= 0.01 THEN
        PERFORM erp_gl_note_exception(p_seller_id, m, 'payables_mismatch', '', NULL, NULL, v_gl - v_sub,
            format('Payables in the ledger (%s) differ from purchase bills, payments and unpaid expenses (%s)', v_gl, v_sub), TRUE, TRUE);
    END IF;
    -- Inventory: stock on hand is only known for today, so the whole ledger is compared with
    -- it whichever period is checked (a difference found while closing an old month holds
    -- up that close until it is explained).
    BEGIN
        SELECT COALESCE(SUM(l.debit - l.credit), 0) INTO v_gl FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
         WHERE l.seller_id = p_seller_id AND l.account_id = erp_gl_account(p_seller_id, 'inventory')
           AND NOT (j.source_type IN ('manual', 'correction') OR (j.source_type = 'reversal' AND EXISTS (
                    SELECT 1 FROM gl_journals o WHERE o.id = j.reverses_journal_id AND o.source_type IN ('manual', 'correction'))));
        SELECT ROUND(COALESCE(SUM(s.quantity * COALESCE(s.average_cost, 0)), 0), 2) INTO v_stock FROM inventory_stock s WHERE s.seller_id = p_seller_id;
        -- Each movement is valued to the paisa and the average cost is kept to 4 places:
        -- rounding of up to ₹1 or 0.1% is not a difference.
        IF abs(v_gl - v_stock) >= GREATEST(1, abs(v_stock) * 0.001) THEN
            PERFORM erp_gl_note_exception(p_seller_id, m, 'inventory_value', '', NULL, NULL, v_gl - v_stock,
                format('Inventory in the ledger (%s) differs from stock on hand at average cost (%s)', v_gl, v_stock), TRUE, TRUE);
        END IF;
    END;

    -- Anything not seen this time is no longer a problem. A repaired posting is something
    -- that happened (not a state that goes away): it stays until it is explained.
    -- A document whose problem is still standing (not looked at again until it changes)
    -- keeps its exception. The controls are checked for the last month only.
    UPDATE gl_exceptions x SET status = 'resolved'
     WHERE x.seller_id = p_seller_id AND x.period = ANY (v_months) AND x.last_seen_xact IS DISTINCT FROM txid_current() AND x.status IN ('open', 'explained')
       AND x.kind <> 'posting_repaired'
       AND NOT (x.kind IN ('receivables_mismatch', 'payables_mismatch', 'inventory_value') AND x.period <> m)
       AND NOT EXISTS (SELECT 1 FROM gl_source_checks c WHERE c.seller_id = p_seller_id AND c.problem
                          AND c.source_type = x.ref_type AND c.source_id = x.ref_id);

    v_tb := erp_gl_trial_balance(p_seller_id, p_from, p_to);
    SELECT COALESCE(SUM((x->>'debit')::NUMERIC), 0), COALESCE(SUM((x->>'credit')::NUMERIC), 0) INTO v_d, v_c FROM jsonb_array_elements(v_tb) x;
    RETURN jsonb_build_object(
        'from', p_from, 'to', p_to, 'sync', v_sync, 'trial_balance', v_tb, 'total_debit', v_d, 'total_credit', v_c,
        'exceptions', (SELECT COALESCE(jsonb_agg(to_jsonb(x) - 'seller_id' ORDER BY x.blocking DESC, x.period, x.kind), '[]'::JSONB)
                         FROM gl_exceptions x WHERE x.seller_id = p_seller_id AND x.period = ANY (v_months) AND x.status <> 'resolved'),
        'blocking_open', (SELECT count(*) FROM gl_exceptions x WHERE x.seller_id = p_seller_id AND x.period = ANY (v_months)
                            AND x.status = 'open' AND x.blocking),
        'periods', (SELECT COALESCE(jsonb_agg(jsonb_build_object('period', d, 'status', COALESCE(g.status, 'open'), 'closed_at', g.closed_at) ORDER BY d), '[]'::JSONB)
                      FROM unnest(v_months) d LEFT JOIN gl_periods g ON g.seller_id = p_seller_id AND g.period = d),
        'mapping_reviewed_at', (SELECT mapping_reviewed_at FROM gl_settings WHERE seller_id = p_seller_id),
        'books_start', (SELECT books_start FROM gl_settings WHERE seller_id = p_seller_id));
END;
$$;

-- Lines of one account (optionally one party) with the source of each, for drill-down.
CREATE OR REPLACE FUNCTION erp_gl_ledger(p_seller_id UUID, p_account_id UUID, p_from DATE, p_to DATE, p_party_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_open NUMERIC;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM 1 FROM gl_accounts WHERE id = p_account_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Account % not found', p_account_id USING ERRCODE = 'P0002'; END IF;
    SELECT COALESCE(SUM(l.debit - l.credit), 0) INTO v_open FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
     WHERE l.account_id = p_account_id AND j.journal_date < p_from AND (p_party_id IS NULL OR l.party_id = p_party_id);
    RETURN jsonb_build_object('opening', v_open,
        'lines', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                     'journal_id', j.id, 'date', j.journal_date, 'source_type', j.source_type, 'source_id', j.source_id, 'version', j.version,
                     'status', j.status, 'reference', j.reference, 'memo', j.memo, 'debit', l.debit, 'credit', l.credit,
                     'party_type', l.party_type, 'party_id', l.party_id,
                     'party_name', CASE l.party_type WHEN 'customer' THEN (SELECT business_name FROM customers WHERE id = l.party_id)
                                                     WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = l.party_id)
                                                     WHEN 'member' THEN (SELECT display_name FROM seller_members WHERE id = l.party_id) END,
                     'reverses_journal_id', j.reverses_journal_id, 'corrects_journal_id', j.corrects_journal_id)
                   ORDER BY j.journal_date, j.posted_at), '[]'::JSONB)
                    FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
                   WHERE l.account_id = p_account_id AND j.journal_date BETWEEN p_from AND p_to AND (p_party_id IS NULL OR l.party_id = p_party_id)),
        'parties', (SELECT COALESCE(jsonb_agg(jsonb_build_object('party_type', x.party_type, 'party_id', x.party_id, 'balance', x.bal,
                        'name', CASE x.party_type WHEN 'customer' THEN (SELECT business_name FROM customers WHERE id = x.party_id)
                                                  WHEN 'supplier' THEN (SELECT name FROM suppliers WHERE id = x.party_id)
                                                  WHEN 'member' THEN (SELECT display_name FROM seller_members WHERE id = x.party_id) END)
                        ORDER BY x.bal DESC), '[]'::JSONB)
                      FROM (SELECT l.party_type, l.party_id, SUM(l.debit - l.credit) bal FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
                             WHERE l.account_id = p_account_id AND j.journal_date <= p_to AND l.party_id IS NOT NULL
                             GROUP BY 1, 2 HAVING SUM(l.debit - l.credit) <> 0) x));
END;
$$;

-- -----------------------------------------------------------------------------
-- Review, explain, close, reopen
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_gl_review_mapping(p_seller_id UUID, p_reviewed_by TEXT, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF length(btrim(COALESCE(p_reviewed_by, ''))) < 2 THEN RAISE EXCEPTION 'Who reviewed it?' USING ERRCODE = '22023'; END IF;
    PERFORM erp_gl_ensure_accounts(p_seller_id);
    UPDATE gl_settings SET mapping_reviewed_at = NOW(), mapping_reviewed_by = left(btrim(p_reviewed_by), 80),
           mapping_review_note = NULLIF(left(btrim(COALESCE(p_note, '')), 500), '')
     WHERE seller_id = p_seller_id;
    UPDATE gl_exceptions SET status = 'resolved' WHERE seller_id = p_seller_id AND kind = 'mapping_not_reviewed' AND status = 'open';
    RETURN jsonb_build_object('reviewed', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION erp_gl_explain_exception(p_seller_id UUID, p_exception_id UUID, p_explanation TEXT, p_assigned_to TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE x gl_exceptions;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO x FROM gl_exceptions WHERE id = p_exception_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Exception % not found', p_exception_id USING ERRCODE = 'P0002'; END IF;
    IF erp_gl_period_closed(p_seller_id, x.period) THEN RAISE EXCEPTION 'GL_CLOSED: the month is closed' USING ERRCODE = '23514'; END IF;
    IF NOT x.explainable AND p_explanation IS NOT NULL THEN
        RAISE EXCEPTION 'GL_NOT_EXPLAINABLE: this has to be fixed, not explained' USING ERRCODE = '23514';
    END IF;
    IF p_explanation IS NOT NULL AND length(btrim(p_explanation)) < 5 THEN RAISE EXCEPTION 'Write the explanation' USING ERRCODE = '22023'; END IF;
    UPDATE gl_exceptions SET explanation = COALESCE(NULLIF(left(btrim(COALESCE(p_explanation, '')), 500), ''), explanation),
           assigned_to = COALESCE(NULLIF(left(btrim(COALESCE(p_assigned_to, '')), 80), ''), assigned_to),
           status = CASE WHEN p_explanation IS NOT NULL THEN 'explained' ELSE status END,
           explained_by = CASE WHEN p_explanation IS NOT NULL THEN auth.uid() ELSE explained_by END,
           explained_at = CASE WHEN p_explanation IS NOT NULL THEN NOW() ELSE explained_at END
     WHERE id = x.id;
    RETURN jsonb_build_object('exception_id', x.id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_gl_close_period(p_seller_id UUID, p_month DATE, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE m DATE := date_trunc('month', (p_month)::TIMESTAMP)::DATE; v_end DATE; v JSONB; v_snap JSONB; v_start DATE;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_month IS NULL THEN RAISE EXCEPTION 'Choose the month' USING ERRCODE = '22023'; END IF;
    v_end := (m + INTERVAL '1 month - 1 day')::DATE;
    IF v_end >= erp_today_ist() THEN RAISE EXCEPTION 'GL_NOT_ENDED: a month can be closed after it ends' USING ERRCODE = '23514'; END IF;
    -- No document is written for this seller, and no other close or reopen runs, while the
    -- month is checked and closed.
    PERFORM pg_advisory_xact_lock(hashtextextended('erp_gl_close:' || p_seller_id::TEXT, 0));
    IF erp_gl_period_closed(p_seller_id, m) THEN RETURN jsonb_build_object('period', m, 'status', 'closed', 'unchanged', TRUE); END IF;
    -- Months close in order (from the month the books start).
    SELECT books_start INTO v_start FROM gl_settings WHERE seller_id = p_seller_id;
    IF EXISTS (SELECT 1 FROM gl_journals j WHERE j.seller_id = p_seller_id AND j.period < m AND NOT erp_gl_period_closed(p_seller_id, j.period)) THEN
        RAISE EXCEPTION 'GL_EARLIER_OPEN: close the earlier months first (%)%',
            (SELECT to_char(min(j.period), 'Mon YYYY') FROM gl_journals j WHERE j.seller_id = p_seller_id AND j.period < m
               AND NOT erp_gl_period_closed(p_seller_id, j.period)),
            CASE WHEN v_start IS NULL AND NOT EXISTS (SELECT 1 FROM gl_period_events WHERE seller_id = p_seller_id)
                 THEN ', or start the books from a later month' ELSE '' END
            USING ERRCODE = '23514';
    END IF;
    v := erp_gl_reconcile(p_seller_id, m, v_end);
    IF (v->>'syncing')::BOOLEAN THEN
        RAISE EXCEPTION 'GL_SYNCING: the books are still being brought up to date (% documents left); try again', v->'sync'->>'more' USING ERRCODE = '23514';
    END IF;
    IF (v->>'blocking_open')::INT > 0 THEN
        RAISE EXCEPTION 'GL_NOT_RECONCILED: % exception(s) must be fixed or explained before closing', v->>'blocking_open' USING ERRCODE = '23514';
    END IF;
    IF (v->>'total_debit')::NUMERIC <> (v->>'total_credit')::NUMERIC THEN
        RAISE EXCEPTION 'GL_NOT_RECONCILED: the trial balance does not balance' USING ERRCODE = '23514';
    END IF;
    v_snap := jsonb_build_object('trial_balance', v->'trial_balance', 'total_debit', v->'total_debit', 'total_credit', v->'total_credit',
                                 'explained', (SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', kind, 'label', ref_label, 'amount', amount,
                                                                                            'explanation', explanation)), '[]'::JSONB)
                                                 FROM gl_exceptions WHERE seller_id = p_seller_id AND period = m AND status = 'explained'));
    INSERT INTO gl_periods (seller_id, period, status, closed_at, closed_by, close_note, snapshot)
    VALUES (p_seller_id, m, 'closed', NOW(), auth.uid(), NULLIF(left(btrim(COALESCE(p_note, '')), 500), ''), v_snap)
    ON CONFLICT (seller_id, period) DO UPDATE SET status = 'closed', closed_at = NOW(), closed_by = auth.uid(),
        close_note = EXCLUDED.close_note, snapshot = EXCLUDED.snapshot;
    INSERT INTO gl_period_events (seller_id, period, action, note, snapshot, by_user) VALUES (p_seller_id, m, 'closed', p_note, v_snap, auth.uid());
    RETURN jsonb_build_object('period', m, 'status', 'closed');
END;
$$;

-- Start the books from a month: every earlier month is closed in one step, as it stands
-- (its trial balance and anything still listed are kept in the record), so a seller with a
-- long history does not have to reconcile each old month. Stock on hand that the recorded
-- movements do not account for comes in as opening stock. Only before any month is closed;
-- the mapping must have been reviewed. Earlier documents are then frozen like any closed month.
CREATE OR REPLACE FUNCTION erp_gl_start_books(p_seller_id UUID, p_month DATE, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE m DATE := date_trunc('month', (p_month)::TIMESTAMP)::DATE; v_first DATE; d DATE; v_sync JSONB; v_snap JSONB; v_n INT := 0; v_note TEXT;
        v_gl NUMERIC; v_stock NUMERIC; v_open NUMERIC := 0;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_month IS NULL THEN RAISE EXCEPTION 'Choose the month the books start' USING ERRCODE = '22023'; END IF;
    IF m > date_trunc('month', erp_today_ist()::TIMESTAMP)::DATE THEN RAISE EXCEPTION 'The books cannot start in a future month' USING ERRCODE = '22023'; END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'Say why the books start from this month' USING ERRCODE = '22023'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('erp_gl_close:' || p_seller_id::TEXT, 0));
    IF EXISTS (SELECT 1 FROM gl_periods WHERE seller_id = p_seller_id AND status = 'closed') OR
       EXISTS (SELECT 1 FROM gl_period_events WHERE seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'GL_STARTED: months have already been closed; reopen or close them one at a time' USING ERRCODE = '23514';
    END IF;
    IF (SELECT mapping_reviewed_at FROM gl_settings WHERE seller_id = p_seller_id) IS NULL THEN
        RAISE EXCEPTION 'GL_MAPPING: review the account mapping first' USING ERRCODE = '23514';
    END IF;
    v_sync := erp_gl_sync(p_seller_id);
    IF v_sync ? 'more' THEN
        RAISE EXCEPTION 'GL_SYNCING: the books are still being brought up to date (% documents left); try again', v_sync->>'more' USING ERRCODE = '23514';
    END IF;
    v_note := 'Books started from ' || to_char(m, 'Mon YYYY') || ': ' || left(btrim(p_reason), 450);
    -- Opening stock: stock on hand that the recorded movements do not account for (stock
    -- entered before movements were kept), at today's average cost, the day before the
    -- books start. Without it the inventory account would never agree with the stock.
    SELECT COALESCE(SUM(l.debit - l.credit), 0) INTO v_gl FROM gl_lines l JOIN gl_journals j ON j.id = l.journal_id
     WHERE l.seller_id = p_seller_id AND l.account_id = erp_gl_account(p_seller_id, 'inventory') AND j.source_type NOT IN ('manual', 'correction')
       AND NOT (j.source_type = 'reversal' AND EXISTS (SELECT 1 FROM gl_journals o WHERE o.id = j.reverses_journal_id AND o.source_type IN ('manual', 'correction')));
    SELECT ROUND(COALESCE(SUM(s.quantity * COALESCE(s.average_cost, 0)), 0), 2) INTO v_stock FROM inventory_stock s WHERE s.seller_id = p_seller_id;
    v_open := v_stock - v_gl;
    IF abs(v_open) >= 1 THEN
        PERFORM erp_gl_write(p_seller_id, (m - 1), 'opening', p_seller_id, 1,
            jsonb_build_array(jsonb_build_object('role', 'inventory', 'amount', v_open), jsonb_build_object('role', 'opening_balance', 'amount', -v_open)),
            'Opening stock', 'Opening stock: stock on hand not accounted for by recorded movements, at average cost');
    ELSE
        v_open := 0;
    END IF;
    SELECT LEAST((SELECT min(period) FROM gl_journals WHERE seller_id = p_seller_id),
                 (SELECT min(period) FROM gl_exceptions WHERE seller_id = p_seller_id)) INTO v_first;
    IF v_first IS NOT NULL AND v_first < m THEN
        FOR d IN SELECT x::DATE FROM generate_series(v_first::TIMESTAMP, (m - INTERVAL '1 month')::TIMESTAMP, INTERVAL '1 month') x LOOP
            v_snap := jsonb_build_object('books_start', TRUE,
                'trial_balance', erp_gl_trial_balance(p_seller_id, d, (d + INTERVAL '1 month - 1 day')::DATE),
                'carried', (SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', kind, 'label', ref_label, 'amount', amount, 'message', message,
                                                                         'explanation', explanation)), '[]'::JSONB)
                              FROM gl_exceptions WHERE seller_id = p_seller_id AND period = d AND status <> 'resolved'));
            INSERT INTO gl_periods (seller_id, period, status, closed_at, closed_by, close_note, snapshot)
            VALUES (p_seller_id, d, 'closed', NOW(), auth.uid(), v_note, v_snap)
            ON CONFLICT (seller_id, period) DO UPDATE SET status = 'closed', closed_at = NOW(), closed_by = auth.uid(),
                close_note = EXCLUDED.close_note, snapshot = EXCLUDED.snapshot;
            INSERT INTO gl_period_events (seller_id, period, action, note, snapshot, by_user) VALUES (p_seller_id, d, 'closed', v_note, v_snap, auth.uid());
            v_n := v_n + 1;
        END LOOP;
    END IF;
    UPDATE gl_settings SET books_start = m WHERE seller_id = p_seller_id;
    RETURN jsonb_build_object('books_start', m, 'months_closed', v_n, 'opening_stock', v_open);
END;
$$;

CREATE OR REPLACE FUNCTION erp_gl_reopen_period(p_seller_id UUID, p_month DATE, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m DATE := date_trunc('month', (p_month)::TIMESTAMP)::DATE; g gl_periods;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM pg_advisory_xact_lock(hashtextextended('erp_gl_close:' || p_seller_id::TEXT, 0));
    SELECT * INTO g FROM gl_periods WHERE seller_id = p_seller_id AND period = m FOR UPDATE;
    IF NOT FOUND OR g.status <> 'closed' THEN RAISE EXCEPTION 'This month is not closed' USING ERRCODE = '23514'; END IF;
    IF EXISTS (SELECT 1 FROM gl_periods WHERE seller_id = p_seller_id AND period > m AND status = 'closed') THEN
        RAISE EXCEPTION 'GL_LATER_CLOSED: reopen the latest closed month first' USING ERRCODE = '23514';
    END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'Say why the month is reopened' USING ERRCODE = '22023'; END IF;
    IF m < COALESCE((SELECT books_start FROM gl_settings WHERE seller_id = p_seller_id), m) THEN
        RAISE EXCEPTION 'GL_BEFORE_START: months before the books start stay closed' USING ERRCODE = '23514';
    END IF;
    UPDATE gl_periods SET status = 'open', times_reopened = times_reopened + 1 WHERE seller_id = p_seller_id AND period = m;
    -- Documents with a problem are looked at again (some may now post in the reopened month).
    DELETE FROM gl_source_checks WHERE seller_id = p_seller_id AND problem;
    INSERT INTO gl_period_events (seller_id, period, action, note, snapshot, by_user) VALUES (p_seller_id, m, 'reopened', left(btrim(p_reason), 500), g.snapshot, auth.uid());
    RETURN jsonb_build_object('period', m, 'status', 'open');
END;
$$;

-- -----------------------------------------------------------------------------
-- Manual journals and corrections
-- -----------------------------------------------------------------------------
-- p_lines: [{account_id, debit, credit, memo}] -> internal signed form, checked.
CREATE OR REPLACE FUNCTION erp_gl_check_lines(p_seller_id UUID, p_lines JSONB)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE l JSONB; v_out JSONB := '[]'::JSONB; v_d NUMERIC := 0; v_c NUMERIC := 0; v_dr NUMERIC; v_cr NUMERIC;
BEGIN
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) < 2 THEN
        RAISE EXCEPTION 'A journal needs at least two lines' USING ERRCODE = '22023';
    END IF;
    FOR l IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        PERFORM 1 FROM gl_accounts WHERE id = NULLIF(l->>'account_id', '')::UUID AND seller_id = p_seller_id AND is_active;
        IF NOT FOUND THEN RAISE EXCEPTION 'Choose an account on every line' USING ERRCODE = '22023'; END IF;
        v_dr := ROUND(COALESCE(NULLIF(l->>'debit', '')::NUMERIC, 0), 2);
        v_cr := ROUND(COALESCE(NULLIF(l->>'credit', '')::NUMERIC, 0), 2);
        IF v_dr < 0 OR v_cr < 0 OR (v_dr = 0) = (v_cr = 0) THEN RAISE EXCEPTION 'Each line is a debit or a credit above zero' USING ERRCODE = '22023'; END IF;
        v_d := v_d + v_dr; v_c := v_c + v_cr;
        v_out := v_out || jsonb_build_array(jsonb_build_object('account_id', l->>'account_id', 'amount', v_dr - v_cr, 'memo', l->>'memo'));
    END LOOP;
    IF v_d <> v_c THEN RAISE EXCEPTION 'GL_UNBALANCED: debits % and credits % differ', v_d, v_c USING ERRCODE = '23514'; END IF;
    RETURN v_out;
END;
$$;

CREATE OR REPLACE FUNCTION erp_gl_post_manual(p_seller_id UUID, p_date DATE, p_memo TEXT, p_lines JSONB, p_request_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_existing JSONB; v_lines JSONB; v_id UUID; v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NULL THEN RAISE EXCEPTION 'p_request_id is required' USING ERRCODE = '22023'; END IF;
    v_existing := erp_lookup_operation(p_seller_id, 'gl_manual', p_request_id);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    PERFORM erp_gl_ensure_accounts(p_seller_id);
    IF p_date IS NULL THEN RAISE EXCEPTION 'Choose the date' USING ERRCODE = '22023'; END IF;
    IF erp_gl_period_closed(p_seller_id, p_date) THEN RAISE EXCEPTION 'GL_CLOSED: % is closed', to_char(p_date, 'Mon YYYY') USING ERRCODE = '23514'; END IF;
    IF length(btrim(COALESCE(p_memo, ''))) < 3 THEN RAISE EXCEPTION 'Describe the journal' USING ERRCODE = '22023'; END IF;
    v_lines := erp_gl_check_lines(p_seller_id, p_lines);
    v_id := gen_random_uuid();
    v_id := erp_gl_write(p_seller_id, p_date, 'manual', v_id, 1, v_lines, NULL, btrim(p_memo));
    v_result := jsonb_build_object('journal_id', v_id);
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result) VALUES (p_seller_id, 'gl_manual', p_request_id, v_result)
    ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$$;

-- Propose a correction of a posted journal in a closed month. One live correction per journal.
CREATE OR REPLACE FUNCTION erp_gl_propose_correction(p_seller_id UUID, p_journal_id UUID, p_reason TEXT, p_lines JSONB)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE j gl_journals; v_lines JSONB; v_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO j FROM gl_journals WHERE id = p_journal_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Journal % not found', p_journal_id USING ERRCODE = 'P0002'; END IF;
    IF j.source_type IN ('reversal', 'correction') THEN RAISE EXCEPTION 'Correct the original entry, not a reversal or correction' USING ERRCODE = '22023'; END IF;
    IF NOT erp_gl_period_closed(p_seller_id, j.journal_date) THEN
        RAISE EXCEPTION 'GL_OPEN_PERIOD: % is open: fix the document itself', to_char(j.journal_date, 'Mon YYYY') USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM gl_corrections WHERE original_journal_id = j.id AND status IN ('proposed', 'approved')) THEN
        RAISE EXCEPTION 'GL_CORRECTION_EXISTS: this entry already has a correction' USING ERRCODE = '23505';
    END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'Say what is being corrected' USING ERRCODE = '22023'; END IF;
    v_lines := erp_gl_check_lines(p_seller_id, p_lines);
    INSERT INTO gl_corrections (seller_id, original_journal_id, reason, lines, proposed_by)
    VALUES (p_seller_id, j.id, left(btrim(p_reason), 500), p_lines, auth.uid())
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('correction_id', v_id, 'status', 'proposed');
END;
$$;

-- Approve: posts the correction in the current open month, linked to the original.
CREATE OR REPLACE FUNCTION erp_gl_decide_correction(p_seller_id UUID, p_correction_id UUID, p_approve BOOLEAN, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE c gl_corrections; j gl_journals; v_id UUID; v_date DATE := erp_today_ist();
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO c FROM gl_corrections WHERE id = p_correction_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Correction % not found', p_correction_id USING ERRCODE = 'P0002'; END IF;
    IF c.status <> 'proposed' THEN RETURN jsonb_build_object('correction_id', c.id, 'status', c.status, 'journal_id', c.journal_id, 'unchanged', TRUE); END IF;
    SELECT * INTO j FROM gl_journals WHERE id = c.original_journal_id;
    IF p_approve THEN
        IF erp_gl_period_closed(p_seller_id, v_date) THEN RAISE EXCEPTION 'GL_CLOSED: today''s month is closed' USING ERRCODE = '23514'; END IF;
        v_id := erp_gl_write(p_seller_id, v_date, 'correction', c.id, 1, erp_gl_check_lines(p_seller_id, c.lines), j.reference,
                             'Correction of ' || COALESCE(j.reference, j.memo, 'a journal') || ': ' || c.reason, NULL, j.id);
    END IF;
    UPDATE gl_corrections SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END, journal_id = v_id,
           decided_by = auth.uid(), decided_at = NOW(), decision_note = NULLIF(left(btrim(COALESCE(p_note, '')), 500), '')
     WHERE id = c.id;
    RETURN jsonb_build_object('correction_id', c.id, 'status', CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END, 'journal_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_gl_save_account(p_seller_id UUID, p_id UUID, p_code TEXT, p_name TEXT, p_type TEXT, p_active BOOLEAN DEFAULT TRUE)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE a gl_accounts; v_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_gl_ensure_accounts(p_seller_id);
    IF p_id IS NULL THEN
        IF p_type NOT IN ('asset', 'liability', 'equity', 'income', 'expense') THEN RAISE EXCEPTION 'Choose the account type' USING ERRCODE = '22023'; END IF;
        INSERT INTO gl_accounts (seller_id, code, name, type) VALUES (p_seller_id, btrim(p_code), btrim(p_name), p_type) RETURNING id INTO v_id;
    ELSE
        SELECT * INTO a FROM gl_accounts WHERE id = p_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Account % not found', p_id USING ERRCODE = 'P0002'; END IF;
        IF a.role IS NOT NULL AND NOT COALESCE(p_active, TRUE) THEN RAISE EXCEPTION 'A mapped account cannot be turned off' USING ERRCODE = '23514'; END IF;
        -- Renaming or recoding is fine; the type of a mapped account is fixed.
        UPDATE gl_accounts SET code = btrim(p_code), name = btrim(p_name), type = CASE WHEN role IS NULL THEN COALESCE(p_type, type) ELSE type END,
               is_active = COALESCE(p_active, TRUE)
         WHERE id = p_id;
        v_id := p_id;
    END IF;
    RETURN jsonb_build_object('account_id', v_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- Closed months are frozen
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_gl_guard_closed()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_seller UUID; v_old DATE; v_new DATE; v_deny TEXT[]; v_label TEXT; o JSONB; nw JSONB; k TEXT; v_changed BOOLEAN := FALSE;
        v_sales_draft BOOLEAN := FALSE;
BEGIN
    o := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
    nw := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
    -- Database maintenance (a direct session with no API token: the owner's console, or
    -- Supabase Auth deleting a user) is not stopped by a closed month.
    IF NULLIF(current_setting('request.jwt.claims', TRUE), '') IS NULL AND NULLIF(current_setting('request.jwt.claim.role', TRUE), '') IS NULL
       AND session_user IN ('postgres', 'supabase_admin', 'supabase_auth_admin') THEN
        RETURN COALESCE(NEW, OLD);
    END IF;
    -- invoice_items has no seller_id or date: read them from the bill.
    IF TG_TABLE_NAME = 'invoice_items' THEN
        SELECT seller_id, invoice_date, (invoice_type = 'sales' AND status = 'draft') INTO v_seller, v_old, v_sales_draft
          FROM invoices WHERE id = (COALESCE(nw, o)->>'invoice_id')::UUID;
        v_new := v_old; v_label := 'Bill lines';
        v_deny := NULL;   -- any change to a line of a closed bill
    ELSE
        v_seller := (COALESCE(nw, o)->>'seller_id')::UUID;
        IF TG_TABLE_NAME = 'invoices' THEN
            v_old := (o->>'invoice_date')::DATE; v_new := (nw->>'invoice_date')::DATE; v_label := 'Bills';
            v_deny := ARRAY['invoice_date', 'invoice_type', 'invoice_number', 'customer_id', 'supplier_id', 'subtotal', 'discount_amount',
                            'taxable_amount', 'tax_amount', 'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount', 'round_off',
                            'total_amount', 'reverses_invoice_id', 'source_order_id', 'seller_id'];
            -- A sales draft posts nothing: it can be added, edited or deleted, and issued once
            -- it is dated in an open month.
            IF COALESCE(nw->>'invoice_type', o->>'invoice_type') = 'sales' THEN
                IF (TG_OP = 'INSERT' AND nw->>'status' = 'draft') OR (TG_OP = 'DELETE' AND o->>'status' = 'draft')
                   OR (TG_OP = 'UPDATE' AND o->>'status' = 'draft' AND o->>'invoice_type' = 'sales'
                       AND (nw->>'status' = 'draft' OR (v_seller IS NOT NULL AND NOT erp_gl_period_closed(v_seller, v_new)))) THEN
                    v_sales_draft := TRUE;
                END IF;
            END IF;
        ELSIF TG_TABLE_NAME = 'payments' THEN
            v_old := (o->>'payment_date')::DATE; v_new := (nw->>'payment_date')::DATE; v_label := 'Payments';
            v_deny := ARRAY['payment_date', 'amount', 'payment_method', 'payment_type', 'status', 'invoice_id', 'customer_id', 'supplier_id', 'seller_id'];
        ELSIF TG_TABLE_NAME = 'customer_receipts' THEN
            v_old := (o->>'payment_date')::DATE; v_new := (nw->>'payment_date')::DATE; v_label := 'Receipts';
            v_deny := ARRAY['payment_date', 'amount', 'payment_method', 'status', 'customer_id', 'seller_id'];
        ELSIF TG_TABLE_NAME = 'expenses' THEN
            v_old := (o->>'expense_date')::DATE; v_new := (nw->>'expense_date')::DATE; v_label := 'Expenses';
            -- Paying an old unpaid expense is a new payment dated when it is paid (paid_on).
            v_deny := ARRAY['expense_date', 'amount', 'tax_amount', 'supplier_id', 'seller_id'];
        ELSIF TG_TABLE_NAME = 'supplier_claim_settlements' THEN
            v_old := (o->>'settled_on')::DATE; v_new := (nw->>'settled_on')::DATE; v_label := 'Claim settlements';
            v_deny := NULL;
        ELSIF TG_TABLE_NAME = 'payroll_records' THEN
            -- Payroll posts when paid, on the day paid: a draft or approved record is free.
            v_old := CASE WHEN o->>'status' = 'paid' THEN (o->>'paid_on')::DATE END;
            v_new := CASE WHEN nw->>'status' = 'paid' THEN (nw->>'paid_on')::DATE END;
            v_label := 'Salary payments';
            v_deny := ARRAY['basic', 'allowances', 'overtime', 'bonus', 'pf', 'esi', 'professional_tax', 'tds', 'other_deductions',
                            'status', 'paid_on', 'payment_method', 'employee_id', 'period_month', 'seller_id'];
        END IF;
    END IF;
    IF v_seller IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
    -- A close of this seller's month waits for writes in progress, and they wait for it
    -- (drafts too: a sales bill is saved as a draft, then issued, in one transaction).
    PERFORM pg_advisory_xact_lock_shared(hashtextextended('erp_gl_close:' || v_seller::TEXT, 0));
    IF v_sales_draft THEN RETURN COALESCE(NEW, OLD); END IF;
    IF NOT EXISTS (SELECT 1 FROM gl_periods WHERE seller_id = v_seller AND status = 'closed')
       AND NOT EXISTS (SELECT 1 FROM gl_settings WHERE seller_id = v_seller AND books_start IS NOT NULL) THEN
        RETURN COALESCE(NEW, OLD);
    END IF;
    IF NOT (erp_gl_period_closed(v_seller, v_old) OR erp_gl_period_closed(v_seller, v_new)) THEN
        RETURN COALESCE(NEW, OLD);
    END IF;
    IF TG_OP = 'UPDATE' AND v_deny IS NOT NULL THEN
        FOREACH k IN ARRAY v_deny LOOP
            IF (o->k) IS DISTINCT FROM (nw->k) THEN v_changed := TRUE; END IF;
        END LOOP;
        IF TG_TABLE_NAME = 'invoices' THEN
            -- Settling (sent / partial / paid) is fine; cancelling or reviving is not, and a
            -- sales bill cannot go to or from draft (a sales draft posts nothing). A purchase
            -- draft posts like an issued bill, so it can be issued or settled.
            IF (o->>'status') IS DISTINCT FROM (nw->>'status')
               AND ((o->>'status') = 'cancelled' OR (nw->>'status') = 'cancelled'
                    OR ((nw->>'invoice_type') = 'sales' AND ((o->>'status') = 'draft' OR (nw->>'status') = 'draft'))) THEN
                v_changed := TRUE;
            END IF;
        ELSIF TG_TABLE_NAME = 'expenses' THEN
            -- Marking it unpaid again, or changing how it was paid, only while that payment is in an open month.
            IF ((o->>'status') IS DISTINCT FROM (nw->>'status') OR (o->>'payment_method') IS DISTINCT FROM (nw->>'payment_method'))
               AND (o->>'status') = 'paid' AND erp_gl_period_closed(v_seller, COALESCE((o->>'paid_on')::DATE, v_old)) THEN
                v_changed := TRUE;
            END IF;
            -- The day it was paid cannot move into or out of a closed month.
            IF (o->>'paid_on') IS DISTINCT FROM (nw->>'paid_on')
               AND (erp_gl_period_closed(v_seller, (o->>'paid_on')::DATE) OR erp_gl_period_closed(v_seller, (nw->>'paid_on')::DATE)) THEN
                v_changed := TRUE;
            END IF;
        END IF;
        IF NOT v_changed THEN RETURN NEW; END IF;
    END IF;
    RAISE EXCEPTION 'GL_CLOSED: % dated in % cannot be added, changed or deleted because the month is closed. Post an approved correction or reopen the month.',
        v_label, to_char(CASE WHEN erp_gl_period_closed(v_seller, v_old) THEN v_old ELSE v_new END, 'Mon YYYY') USING ERRCODE = '23514';
END;
$$;
DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['invoices', 'invoice_items', 'payments', 'customer_receipts', 'expenses', 'supplier_claim_settlements', 'payroll_records'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_gl_guard_closed ON %I', v_t);
        EXECUTE format('CREATE TRIGGER trg_gl_guard_closed BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION erp_gl_guard_closed()', v_t);
    END LOOP;
END;
$$;

-- A document deleted on purpose: its posting is reversed without an exception. Not logged
-- while the seller's account itself is being deleted (everything goes with it).
CREATE OR REPLACE FUNCTION erp_gl_log_deletion()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.seller_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users WHERE id = OLD.seller_id) THEN
        INSERT INTO gl_source_deletions (seller_id, source_type, source_id)
        SELECT OLD.seller_id, x, OLD.id FROM unnest(TG_ARGV) x
        ON CONFLICT DO NOTHING;
        DELETE FROM gl_source_checks WHERE seller_id = OLD.seller_id AND source_type = ANY (TG_ARGV) AND source_id = OLD.id;
    END IF;
    RETURN NULL;
END;
$$;
DO $$
DECLARE v_t TEXT; v_types TEXT;
BEGIN
    FOR v_t, v_types IN SELECT * FROM (VALUES ('invoices', '''invoice'''), ('payments', '''payment'''), ('expenses', '''expense'', ''expense_payment'''),
                                              ('supplier_claim_settlements', '''claim_settlement'''), ('payroll_records', '''payroll'''),
                                              ('bank_match_groups', '''bank_match'''), ('pos_cash_movements', '''pos_cash'''),
                                              ('inventory_transactions', '''stock''')) AS x(t, types) LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_gl_log_deletion ON %I', v_t);
        EXECUTE format('CREATE TRIGGER trg_gl_log_deletion AFTER DELETE ON %I FOR EACH ROW EXECUTE FUNCTION erp_gl_log_deletion(%s)', v_t, v_types);
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_gl_ensure_accounts(uuid)', 'erp_gl_account(uuid, text)', 'erp_gl_period_closed(uuid, date)',
        'erp_gl_expected(uuid, text, uuid)', 'erp_gl_posted_lines(uuid)',
        'erp_gl_write(uuid, date, text, uuid, integer, jsonb, text, text, uuid, uuid, text)', 'erp_gl_post_source(uuid, text, uuid)',
        'erp_gl_sources(uuid)', 'erp_gl_source_hash(uuid, text, uuid)', 'erp_gl_bank_match_cash(uuid, uuid)', 'erp_gl_next_open_month(uuid, date)', 'erp_gl_note_exception(uuid, date, text, text, uuid, text, numeric, text, boolean, boolean)',
        'erp_gl_trial_balance(uuid, date, date)', 'erp_gl_check_lines(uuid, jsonb)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_gl_sync(uuid)', 'erp_gl_reconcile(uuid, date, date)', 'erp_gl_ledger(uuid, uuid, date, date, uuid)',
        'erp_gl_review_mapping(uuid, text, text)', 'erp_gl_explain_exception(uuid, uuid, text, text)',
        'erp_gl_close_period(uuid, date, text)', 'erp_gl_reopen_period(uuid, date, text)', 'erp_gl_start_books(uuid, date, text)',
        'erp_gl_post_manual(uuid, date, text, jsonb, text)', 'erp_gl_propose_correction(uuid, uuid, text, jsonb)',
        'erp_gl_decide_correction(uuid, uuid, boolean, text)', 'erp_gl_save_account(uuid, uuid, text, text, text, boolean)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
