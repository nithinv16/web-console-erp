-- Customer credit limits and one receipt across several invoices.
--
-- CREDIT (per customer, all optional; nothing changes for a customer without them)
--   credit_limit        most the customer may owe. NULL or 0 = no limit: 0 is the live
--                       column default and what the retailer app writes for a new
--                       customer, so it cannot mean "cash only". Use credit_hold for that.
--   credit_days         days to pay; a new sales bill without a due date gets
--                       invoice date + credit_days
--   credit_hold         TRUE = no new credit at all until lifted
--   overdue_block_days  refuse new credit while any bill is more than this many days
--                       past due (NULL = off, 0 = any overdue bill)
--   Exposure = what the customer owes on issued sales bills (total - paid - credited,
--   never below 0) + confirmed sales orders not yet invoiced. A sales order becomes the
--   invoice's balance when it is invoiced, so converting never adds exposure.
--   The check runs at the END of the transaction (deferred constraint triggers), after
--   any payment taken with the bill, so a bill paid in full never needs credit. It
--   applies to a new sales bill that leaves a balance (not a credit note, not an
--   offline POS bill: that sale already happened) and to a sales order entering a
--   confirmed state. The customer row is locked while it counts, so two bills cannot
--   both use the last of the limit. Errors start with CREDIT_LIMIT / CREDIT_HOLD /
--   CREDIT_OVERDUE.
--   An exception (erp_approve_customer_credit) lifts the limit by an amount until a
--   time, with a reason; it never lifts a hold or an overdue block. Every change of
--   terms and every exception is written to customer_credit_events.
--   App orders are not counted: the retailer app is unchanged.
--
-- RECEIPTS
--   A customer_receipts row is one amount collected (cash, UPI, cheque, ...); it is
--   split across that customer's open sales bills as ordinary payments rows
--   (payments.receipt_id), oldest due first or as the seller chooses. Each part goes
--   through erp_record_payment, so overpaying a bill is refused there as before, and
--   reports that add up payments count the money once. More than the customer owes is
--   refused (no advances). erp_reverse_receipt cancels every part with a reason and
--   recomputes the bills; the receipt and its payments stay as history.
--
-- Depends on: 20261031000001 (erp_record_payment, erp_settlement_status),
-- 20260916000012 (sales_orders).

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Customer credit terms and history
-- -----------------------------------------------------------------------------
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(15,2);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS payment_terms TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_days INT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_hold BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS overdue_block_days INT;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customers_credit_terms_check') THEN
        ALTER TABLE customers ADD CONSTRAINT customers_credit_terms_check CHECK (
            (credit_limit IS NULL OR credit_limit >= 0)
            AND (credit_days IS NULL OR credit_days BETWEEN 0 AND 365)
            AND (overdue_block_days IS NULL OR overdue_block_days BETWEEN 0 AND 365));
    END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS customer_credit_approvals (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    customer_id   UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    extra_amount  NUMERIC(15,2) NOT NULL CHECK (extra_amount > 0),
    reason        TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
    expires_at    TIMESTAMPTZ NOT NULL,
    created_by    UUID,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_credit_approvals_customer ON customer_credit_approvals (customer_id, expires_at);

CREATE TABLE IF NOT EXISTS customer_credit_events (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    customer_id  UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    kind         TEXT NOT NULL CHECK (kind IN ('terms', 'approval')),
    details      JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_by   UUID,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customer_credit_events_customer ON customer_credit_events (customer_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. Receipts
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customer_receipts (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    receipt_number    TEXT NOT NULL,
    customer_id       UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    amount            NUMERIC(15,2) NOT NULL CHECK (amount > 0),
    payment_method    TEXT,
    payment_date      DATE NOT NULL,
    reference_number  TEXT,
    notes             TEXT,
    status            TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'reversed')),
    reversed_at       TIMESTAMPTZ,
    reversal_reason   TEXT,
    created_by        UUID,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT customer_receipts_number_unique UNIQUE (seller_id, receipt_number)
);
CREATE INDEX IF NOT EXISTS idx_customer_receipts_seller ON customer_receipts (seller_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_customer_receipts_customer ON customer_receipts (customer_id);

ALTER TABLE payments ADD COLUMN IF NOT EXISTS receipt_id UUID REFERENCES customer_receipts(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_payments_receipt ON payments (receipt_id) WHERE receipt_id IS NOT NULL;

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['customer_credit_approvals', 'customer_credit_events', 'customer_receipts'] LOOP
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
-- 3. Exposure
-- -----------------------------------------------------------------------------
-- What a customer owes and has committed, without an owner check (internal).
CREATE OR REPLACE FUNCTION erp_customer_exposure_core(p_customer_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    c RECORD;
    v_invoiced NUMERIC := 0;
    v_committed NUMERIC := 0;
    v_overdue NUMERIC := 0;
    v_oldest INT := 0;
    v_extra NUMERIC := 0;
    v_exposure NUMERIC;
BEGIN
    SELECT id, seller_id, NULLIF(credit_limit, 0) AS credit_limit, credit_days, credit_hold, overdue_block_days
      INTO c FROM customers WHERE id = p_customer_id;
    IF NOT FOUND THEN RETURN NULL; END IF;

    SELECT COALESCE(SUM(GREATEST(i.total_amount - COALESCE(i.paid_amount, 0) - COALESCE(i.credited_amount, 0), 0)), 0),
           COALESCE(SUM(GREATEST(i.total_amount - COALESCE(i.paid_amount, 0) - COALESCE(i.credited_amount, 0), 0))
                    FILTER (WHERE COALESCE(i.due_date, i.invoice_date + COALESCE(c.credit_days, 0)) < CURRENT_DATE), 0),
           COALESCE(MAX(CURRENT_DATE - COALESCE(i.due_date, i.invoice_date + COALESCE(c.credit_days, 0)))
                    FILTER (WHERE COALESCE(i.due_date, i.invoice_date + COALESCE(c.credit_days, 0)) < CURRENT_DATE
                              AND i.total_amount - COALESCE(i.paid_amount, 0) - COALESCE(i.credited_amount, 0) > 0.005), 0)
      INTO v_invoiced, v_overdue, v_oldest
      FROM invoices i
     WHERE i.seller_id = c.seller_id AND i.customer_id = c.id
       AND i.invoice_type = 'sales' AND i.reverses_invoice_id IS NULL
       AND i.status NOT IN ('draft', 'cancelled');

    SELECT COALESCE(SUM(so.total_amount), 0) INTO v_committed
      FROM sales_orders so
     WHERE so.seller_id = c.seller_id AND so.customer_id = c.id
       AND so.status IN ('confirmed', 'processing', 'shipped', 'delivered')
       AND so.invoice_id IS NULL;

    SELECT COALESCE(SUM(a.extra_amount), 0) INTO v_extra
      FROM customer_credit_approvals a
     WHERE a.customer_id = c.id AND a.expires_at > NOW();

    v_exposure := v_invoiced + v_committed;
    RETURN jsonb_build_object(
        'customer_id', c.id,
        'credit_limit', c.credit_limit,
        'credit_days', c.credit_days,
        'credit_hold', c.credit_hold,
        'overdue_block_days', c.overdue_block_days,
        'invoiced_outstanding', v_invoiced,
        'committed_orders', v_committed,
        'exposure', v_exposure,
        'approved_extra', v_extra,
        'available', CASE WHEN c.credit_limit IS NULL THEN NULL ELSE c.credit_limit + v_extra - v_exposure END,
        'overdue_amount', v_overdue,
        'oldest_overdue_days', v_oldest,
        'blocked_reason', CASE
            WHEN c.credit_hold THEN 'hold'
            WHEN c.overdue_block_days IS NOT NULL AND v_overdue > 0.005 AND v_oldest > c.overdue_block_days THEN 'overdue'
            WHEN c.credit_limit IS NOT NULL AND v_exposure > c.credit_limit + v_extra + 0.005 THEN 'limit'
            ELSE NULL END);
END;
$$;

CREATE OR REPLACE FUNCTION erp_customer_exposure(p_seller_id UUID, p_customer_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    RETURN erp_customer_exposure_core(p_customer_id);
END;
$$;

-- Refuse new credit beyond the customer's terms. Locks the customer row so two bills
-- are counted one after the other.
CREATE OR REPLACE FUNCTION erp_assert_customer_credit(p_customer_id UUID, p_document TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_name TEXT;
    e JSONB;
BEGIN
    SELECT business_name INTO v_name FROM customers WHERE id = p_customer_id FOR UPDATE;
    IF NOT FOUND THEN RETURN; END IF;
    e := erp_customer_exposure_core(p_customer_id);
    IF (e->>'credit_hold')::BOOLEAN THEN
        RAISE EXCEPTION 'CREDIT_HOLD: % is on credit hold. Take payment in full for this %, or lift the hold on the customer.',
            v_name, p_document USING ERRCODE = 'check_violation';
    END IF;
    IF e->>'blocked_reason' = 'overdue' THEN
        RAISE EXCEPTION 'CREDIT_OVERDUE: % has Rs % overdue, the oldest % days past due (allowed %). Collect the overdue amount or take payment in full.',
            v_name, to_char((e->>'overdue_amount')::NUMERIC, 'FM999999990.00'), e->>'oldest_overdue_days',
            e->>'overdue_block_days' USING ERRCODE = 'check_violation';
    END IF;
    IF e->>'blocked_reason' = 'limit' THEN
        RAISE EXCEPTION 'CREDIT_LIMIT: % would owe Rs % against a credit limit of Rs % (Rs % over). Collect a payment, take more payment now, or allow an exception.',
            v_name, to_char((e->>'exposure')::NUMERIC, 'FM999999990.00'),
            to_char((e->>'credit_limit')::NUMERIC, 'FM999999990.00')
              || CASE WHEN (e->>'approved_extra')::NUMERIC > 0
                      THEN ' + Rs ' || to_char((e->>'approved_extra')::NUMERIC, 'FM999999990.00') || ' allowed' ELSE '' END,
            to_char((e->>'exposure')::NUMERIC - (e->>'credit_limit')::NUMERIC - (e->>'approved_extra')::NUMERIC, 'FM999999990.00')
            USING ERRCODE = 'check_violation';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Where credit is checked
-- -----------------------------------------------------------------------------
-- A new sales bill without a due date takes the customer's credit days.
CREATE OR REPLACE FUNCTION erp_invoice_default_due_date()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_days INT;
BEGIN
    IF NEW.due_date IS NULL AND NEW.invoice_type = 'sales' AND NEW.reverses_invoice_id IS NULL
       AND NEW.customer_id IS NOT NULL THEN
        SELECT credit_days INTO v_days FROM customers WHERE id = NEW.customer_id;
        IF v_days IS NOT NULL THEN NEW.due_date := NEW.invoice_date + v_days; END IF;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_invoice_default_due_date ON invoices;
CREATE TRIGGER trg_invoice_default_due_date BEFORE INSERT ON invoices
    FOR EACH ROW EXECUTE FUNCTION erp_invoice_default_due_date();

-- At the end of the transaction that created a sales bill (after any payment taken with it).
CREATE OR REPLACE FUNCTION erp_invoice_credit_check()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v RECORD;
BEGIN
    SELECT invoice_type, reverses_invoice_id, status, customer_id, created_offline_at, source_sales_order_id,
           total_amount - COALESCE(paid_amount, 0) - COALESCE(credited_amount, 0) AS balance, invoice_number
      INTO v FROM invoices WHERE id = NEW.id;
    IF NOT FOUND OR v.invoice_type <> 'sales' OR v.reverses_invoice_id IS NOT NULL
       OR v.status IN ('draft', 'cancelled') OR v.customer_id IS NULL
       OR v.created_offline_at IS NOT NULL        -- the counter sale already happened
       OR v.source_sales_order_id IS NOT NULL     -- the order's credit was checked when confirmed
       OR v.balance <= 0.005 THEN
        RETURN NULL;
    END IF;
    PERFORM erp_assert_customer_credit(v.customer_id, 'bill');
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_invoice_credit_check ON invoices;
CREATE CONSTRAINT TRIGGER trg_invoice_credit_check AFTER INSERT ON invoices
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION erp_invoice_credit_check();

-- A sales order entering a confirmed state commits credit.
CREATE OR REPLACE FUNCTION erp_sales_order_credit_check()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v RECORD;
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.status IN ('confirmed', 'processing', 'shipped', 'delivered') THEN
        RETURN NULL; -- already committed
    END IF;
    SELECT status, customer_id, invoice_id, created_offline_at INTO v FROM sales_orders WHERE id = NEW.id;
    IF NOT FOUND OR v.customer_id IS NULL OR v.invoice_id IS NOT NULL OR v.created_offline_at IS NOT NULL
       OR v.status NOT IN ('confirmed', 'processing', 'shipped', 'delivered') THEN
        RETURN NULL;
    END IF;
    PERFORM erp_assert_customer_credit(v.customer_id, 'order');
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_sales_order_credit_check ON sales_orders;
CREATE CONSTRAINT TRIGGER trg_sales_order_credit_check AFTER INSERT OR UPDATE OF status ON sales_orders
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION erp_sales_order_credit_check();

-- -----------------------------------------------------------------------------
-- 5. Commands
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_set_customer_credit(
    p_seller_id UUID, p_customer_id UUID, p_credit_limit NUMERIC, p_credit_days INT,
    p_credit_hold BOOLEAN, p_overdue_block_days INT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_before JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    IF p_credit_limit IS NOT NULL AND (p_credit_limit < 0 OR p_credit_limit <> round(p_credit_limit, 2)) THEN
        RAISE EXCEPTION 'The credit limit must be zero or more, in rupees and paise' USING ERRCODE = '22023';
    END IF;
    IF p_credit_days IS NOT NULL AND (p_credit_days < 0 OR p_credit_days > 365) THEN
        RAISE EXCEPTION 'Credit days must be between 0 and 365' USING ERRCODE = '22023';
    END IF;
    IF p_overdue_block_days IS NOT NULL AND (p_overdue_block_days < 0 OR p_overdue_block_days > 365) THEN
        RAISE EXCEPTION 'Overdue days must be between 0 and 365' USING ERRCODE = '22023';
    END IF;
    SELECT jsonb_build_object('credit_limit', credit_limit, 'credit_days', credit_days, 'credit_hold', credit_hold,
                              'overdue_block_days', overdue_block_days)
      INTO v_before FROM customers WHERE id = p_customer_id FOR UPDATE;
    UPDATE customers SET credit_limit = p_credit_limit, credit_days = p_credit_days,
           credit_hold = COALESCE(p_credit_hold, FALSE), overdue_block_days = p_overdue_block_days,
           payment_terms = CASE WHEN p_credit_days IS NULL THEN payment_terms
                                WHEN p_credit_days = 0 THEN 'Due on receipt'
                                ELSE 'Net ' || p_credit_days END,
           updated_at = NOW()
     WHERE id = p_customer_id;
    INSERT INTO customer_credit_events (seller_id, customer_id, kind, details, created_by)
    VALUES (p_seller_id, p_customer_id, 'terms', jsonb_build_object('before', v_before, 'after', jsonb_build_object(
        'credit_limit', p_credit_limit, 'credit_days', p_credit_days, 'credit_hold', COALESCE(p_credit_hold, FALSE),
        'overdue_block_days', p_overdue_block_days)), auth.uid());
    RETURN erp_customer_exposure_core(p_customer_id);
END;
$$;

-- Let this customer owe up to p_extra_amount more than the limit until p_expires_at
-- (default: end of today). Does not lift a hold or an overdue block.
CREATE OR REPLACE FUNCTION erp_approve_customer_credit(
    p_seller_id UUID, p_customer_id UUID, p_extra_amount NUMERIC, p_reason TEXT, p_expires_at TIMESTAMPTZ DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_expires TIMESTAMPTZ := COALESCE(p_expires_at, (CURRENT_DATE + 1)::TIMESTAMP AT TIME ZONE 'Asia/Kolkata');
    v_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    IF p_extra_amount IS NULL OR p_extra_amount <= 0 OR p_extra_amount <> round(p_extra_amount, 2) THEN
        RAISE EXCEPTION 'Enter how much more credit to allow' USING ERRCODE = '22023';
    END IF;
    IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN
        RAISE EXCEPTION 'Give a reason for the exception' USING ERRCODE = '22023';
    END IF;
    IF v_expires <= NOW() OR v_expires > NOW() + INTERVAL '31 days' THEN
        RAISE EXCEPTION 'An exception lasts from now up to 31 days' USING ERRCODE = '22023';
    END IF;
    INSERT INTO customer_credit_approvals (seller_id, customer_id, extra_amount, reason, expires_at, created_by)
    VALUES (p_seller_id, p_customer_id, p_extra_amount, btrim(p_reason), v_expires, auth.uid())
    RETURNING id INTO v_id;
    INSERT INTO customer_credit_events (seller_id, customer_id, kind, details, created_by)
    VALUES (p_seller_id, p_customer_id, 'approval', jsonb_build_object(
        'approval_id', v_id, 'extra_amount', p_extra_amount, 'reason', btrim(p_reason), 'expires_at', v_expires), auth.uid());
    RETURN jsonb_build_object('approval_id', v_id, 'expires_at', v_expires) || erp_customer_exposure_core(p_customer_id);
END;
$$;

-- One collection split across the customer's open sales bills.
-- p_allocations: [{"invoice_id": uuid, "amount": n}, ...] or NULL = oldest due first.
CREATE OR REPLACE FUNCTION erp_record_receipt(
    p_seller_id       UUID,
    p_customer_id     UUID,
    p_amount          NUMERIC,
    p_payment_method  TEXT    DEFAULT NULL,
    p_payment_date    DATE    DEFAULT NULL,
    p_reference       TEXT    DEFAULT NULL,
    p_notes           TEXT    DEFAULT NULL,
    p_allocations     JSONB   DEFAULT NULL,
    p_created_by      UUID    DEFAULT NULL,
    p_request_id      TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_receipt_id UUID;
    v_number TEXT;
    v_date DATE := COALESCE(p_payment_date, CURRENT_DATE);
    v_inv RECORD;
    v_open NUMERIC := 0;
    v_left NUMERIC;
    v_take NUMERIC;
    v_alloc JSONB;
    v_iid UUID;
    v_amt NUMERIC;
    v_sum NUMERIC := 0;
    v_seen UUID[] := ARRAY[]::UUID[];
    v_n INT := 0;
    v_pay JSONB;
    v_parts JSONB := '[]'::JSONB;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'record_receipt', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    IF p_customer_id IS NULL THEN RAISE EXCEPTION 'Choose the customer who paid' USING ERRCODE = '22023'; END IF;
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount, 2) THEN
        RAISE EXCEPTION 'Enter the amount received' USING ERRCODE = '22023';
    END IF;

    -- Lock the customer's open bills in a fixed order (payments lock them again, same order).
    FOR v_inv IN
        SELECT id, total_amount - COALESCE(paid_amount, 0) - COALESCE(credited_amount, 0) AS balance
          FROM invoices
         WHERE seller_id = p_seller_id AND customer_id = p_customer_id AND invoice_type = 'sales'
           AND reverses_invoice_id IS NULL AND status NOT IN ('draft', 'cancelled')
         ORDER BY id FOR UPDATE
    LOOP
        v_open := v_open + GREATEST(v_inv.balance, 0);
    END LOOP;
    IF p_amount > v_open + 0.005 THEN
        RAISE EXCEPTION 'RECEIPT_EXCEEDS_DUE: the customer owes Rs % on open bills; Rs % is more than that',
            to_char(v_open, 'FM999999990.00'), to_char(p_amount, 'FM999999990.00') USING ERRCODE = '23514';
    END IF;

    v_number := erp_next_document_number(p_seller_id, 'receipt', 'RCT');
    INSERT INTO customer_receipts (seller_id, receipt_number, customer_id, amount, payment_method, payment_date,
                                   reference_number, notes, created_by)
    VALUES (p_seller_id, v_number, p_customer_id, p_amount, NULLIF(btrim(COALESCE(p_payment_method, '')), ''), v_date,
            NULLIF(btrim(COALESCE(p_reference, '')), ''), NULLIF(btrim(COALESCE(p_notes, '')), ''), p_created_by)
    RETURNING id INTO v_receipt_id;

    IF p_allocations IS NULL OR jsonb_typeof(p_allocations) <> 'array' OR jsonb_array_length(p_allocations) = 0 THEN
        -- Oldest due first.
        v_left := p_amount;
        FOR v_inv IN
            SELECT id, total_amount - COALESCE(paid_amount, 0) - COALESCE(credited_amount, 0) AS balance
              FROM invoices
             WHERE seller_id = p_seller_id AND customer_id = p_customer_id AND invoice_type = 'sales'
               AND reverses_invoice_id IS NULL AND status NOT IN ('draft', 'cancelled')
               AND total_amount - COALESCE(paid_amount, 0) - COALESCE(credited_amount, 0) > 0
             ORDER BY COALESCE(due_date, invoice_date), invoice_date, invoice_number, id
        LOOP
            EXIT WHEN v_left <= 0;
            v_take := LEAST(v_left, v_inv.balance);
            v_parts := v_parts || jsonb_build_object('invoice_id', v_inv.id, 'amount', v_take);
            v_left := v_left - v_take;
        END LOOP;
    ELSE
        FOR v_alloc IN SELECT * FROM jsonb_array_elements(p_allocations) LOOP
            v_n := v_n + 1;
            BEGIN
                v_iid := (v_alloc->>'invoice_id')::UUID;
                v_amt := (v_alloc->>'amount')::NUMERIC;
            EXCEPTION WHEN OTHERS THEN
                RAISE EXCEPTION 'Part %: bill or amount is not valid', v_n USING ERRCODE = '22023';
            END;
            CONTINUE WHEN v_amt IS NULL OR v_amt = 0;
            IF v_amt < 0 OR v_amt <> round(v_amt, 2) THEN
                RAISE EXCEPTION 'Part %: the amount must be more than 0, in rupees and paise', v_n USING ERRCODE = '22023';
            END IF;
            IF v_iid = ANY (v_seen) THEN RAISE EXCEPTION 'Part %: the same bill twice', v_n USING ERRCODE = '23505'; END IF;
            v_seen := v_seen || v_iid;
            IF NOT EXISTS (SELECT 1 FROM invoices WHERE id = v_iid AND seller_id = p_seller_id AND customer_id = p_customer_id
                              AND invoice_type = 'sales' AND reverses_invoice_id IS NULL) THEN
                RAISE EXCEPTION 'Part %: that bill is not one of this customer''s sales bills', v_n USING ERRCODE = 'P0002';
            END IF;
            v_sum := v_sum + v_amt;
            v_parts := v_parts || jsonb_build_object('invoice_id', v_iid, 'amount', v_amt);
        END LOOP;
        IF abs(v_sum - p_amount) > 0.005 THEN
            RAISE EXCEPTION 'RECEIPT_UNALLOCATED: the parts add up to Rs %, the amount received is Rs %',
                to_char(v_sum, 'FM999999990.00'), to_char(p_amount, 'FM999999990.00') USING ERRCODE = '23514';
        END IF;
    END IF;

    -- Each part is an ordinary payment (refuses more than the bill's balance).
    v_n := 0;
    FOR v_alloc IN SELECT * FROM jsonb_array_elements(v_parts) LOOP
        v_n := v_n + 1;
        v_pay := erp_record_payment(
            p_seller_id, (v_alloc->>'invoice_id')::UUID, (v_alloc->>'amount')::NUMERIC,
            NULLIF(btrim(COALESCE(p_payment_method, '')), ''), v_date, NULLIF(btrim(COALESCE(p_reference, '')), ''),
            'Part of receipt ' || v_number, p_created_by,
            CASE WHEN p_request_id IS NULL THEN NULL ELSE p_request_id || ':' || v_n END);
        UPDATE payments SET receipt_id = v_receipt_id WHERE id = (v_pay->>'payment_id')::UUID;
    END LOOP;

    SELECT jsonb_build_object(
        'receipt_id', r.id, 'receipt_number', r.receipt_number, 'amount', r.amount, 'customer_id', r.customer_id,
        'payment_date', r.payment_date,
        'allocations', COALESCE((SELECT jsonb_agg(jsonb_build_object(
            'invoice_id', p.invoice_id, 'invoice_number', i.invoice_number, 'amount', p.amount,
            'balance_after', i.total_amount - COALESCE(i.paid_amount, 0) - COALESCE(i.credited_amount, 0))
            ORDER BY COALESCE(i.due_date, i.invoice_date), i.invoice_number)
            FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.receipt_id = r.id), '[]'::JSONB))
      INTO v_result FROM customer_receipts r WHERE r.id = v_receipt_id;
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'record_receipt', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Undo a receipt: every part is cancelled and the bills' balances come back.
CREATE OR REPLACE FUNCTION erp_reverse_receipt(p_seller_id UUID, p_receipt_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_r customer_receipts%ROWTYPE;
    v_inv RECORD;
    v_paid NUMERIC;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN
        RAISE EXCEPTION 'Give a reason for reversing the receipt' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_r FROM customer_receipts WHERE id = p_receipt_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Receipt % not found', p_receipt_id USING ERRCODE = 'P0002'; END IF;
    IF v_r.status = 'reversed' THEN
        RETURN jsonb_build_object('receipt_id', v_r.id, 'status', 'reversed', 'unchanged', TRUE);
    END IF;
    FOR v_inv IN
        SELECT DISTINCT i.id, i.status, i.total_amount, i.credited_amount
          FROM payments p JOIN invoices i ON i.id = p.invoice_id
         WHERE p.receipt_id = v_r.id ORDER BY i.id
    LOOP
        PERFORM 1 FROM invoices WHERE id = v_inv.id FOR UPDATE;
        UPDATE payments SET status = 'cancelled',
               notes = COALESCE(notes || ' · ', '') || 'Reversed: ' || btrim(p_reason)
         WHERE receipt_id = v_r.id AND invoice_id = v_inv.id;
        SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM payments
         WHERE invoice_id = v_inv.id AND COALESCE(status, 'completed') <> 'cancelled';
        UPDATE invoices SET paid_amount = v_paid,
               status = erp_settlement_status(status, total_amount, v_paid, credited_amount), updated_at = NOW()
         WHERE id = v_inv.id;
    END LOOP;
    UPDATE customer_receipts SET status = 'reversed', reversed_at = NOW(), reversal_reason = btrim(p_reason)
     WHERE id = v_r.id;
    RETURN jsonb_build_object('receipt_id', v_r.id, 'status', 'reversed');
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_customer_exposure_core(uuid)',
        'erp_assert_customer_credit(uuid, text)',
        'erp_invoice_default_due_date()',
        'erp_invoice_credit_check()',
        'erp_sales_order_credit_check()'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_customer_exposure(uuid, uuid)',
        'erp_set_customer_credit(uuid, uuid, numeric, integer, boolean, integer)',
        'erp_approve_customer_credit(uuid, uuid, numeric, text, timestamptz)',
        'erp_record_receipt(uuid, uuid, numeric, text, date, text, text, jsonb, uuid, text)',
        'erp_reverse_receipt(uuid, uuid, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
