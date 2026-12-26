-- Supplier claims and recovery (F05): claim from a supplier what it owes the seller,
-- follow the supplier's decision, and record how it was settled.
--
-- WHAT CAN BE CLAIMED (a claim line points at its source; claims on one source never
-- add up to more than the source allows, checked with the source row locked):
--   scheme      the supplier's share of a trade scheme (seller_schemes.sponsor_value,
--               worked out by erp_scheme_usage net of returns), in rupees
--   lot         units of a batch the supplier delivered (damaged, expired, recalled),
--               up to the units received into that batch
--   adjustment  units written off in a stock adjustment, up to that movement
--   po_item     a purchase shortage: ordered less received. Claimed units are held, so
--               the purchase order can no longer receive them (unless the claim is
--               cancelled)
--   manual      anything else (rate difference, ...), no cap
--
-- AMOUNTS per line: requested = approved + disputed + rejected + not yet decided;
-- recovered + written off <= approved. The claim's status follows from them:
--   draft -> submitted -> disputed (any disputed) / submitted (anything undecided) /
--   rejected (nothing approved) / approved (approved not yet recovered) / settled.
--   cancelled = withdrawn (only with nothing recovered).
-- Approval alone recovers nothing: only a settlement does.
--
-- SETTLEMENTS (each needs a request id; a retry returns the first result):
--   credit       a credit/debit note from the supplier. Applied to an open purchase bill
--                it posts a supplier payment (method 'supplier_credit') through
--                erp_record_payment, so the bill's balance drops once; otherwise it is
--                held as credit on account.
--   cash         money received from the supplier.
--   replacement  goods sent in place of the claimed ones. Only the units accepted on
--                inspection enter stock (reference 'supplier_claim'); damaged stock
--                is not touched.
--   write_off    the seller gives up approved money it will not get.
-- Reversing a settlement cancels its bill payment or takes the replacement units back
-- out, and reopens the amount exactly once. Every step is kept in supplier_claim_events.

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS supplier_claims (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    claim_number          TEXT NOT NULL,
    supplier_id           UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    reason                TEXT NOT NULL CHECK (reason IN ('scheme', 'damaged', 'expired', 'shortage', 'rate_difference', 'other')),
    status                TEXT NOT NULL DEFAULT 'draft'
                          CHECK (status IN ('draft', 'submitted', 'disputed', 'approved', 'rejected', 'settled', 'cancelled')),
    claim_date            DATE NOT NULL DEFAULT CURRENT_DATE,
    deadline              DATE,
    preferred_settlement  TEXT CHECK (preferred_settlement IS NULL OR preferred_settlement IN ('credit', 'cash', 'replacement')),
    assigned_to           TEXT CHECK (assigned_to IS NULL OR length(assigned_to) <= 80),
    supplier_reference    TEXT CHECK (supplier_reference IS NULL OR length(supplier_reference) <= 80),
    notes                 TEXT CHECK (notes IS NULL OR length(notes) <= 2000),
    evidence              TEXT CHECK (evidence IS NULL OR length(evidence) <= 4000),
    requested_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    approved_amount       NUMERIC(14,2) NOT NULL DEFAULT 0,
    disputed_amount       NUMERIC(14,2) NOT NULL DEFAULT 0,
    rejected_amount       NUMERIC(14,2) NOT NULL DEFAULT 0,
    recovered_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    written_off_amount    NUMERIC(14,2) NOT NULL DEFAULT 0,
    submitted_at          TIMESTAMPTZ,
    closed_at             TIMESTAMPTZ,
    created_by            UUID,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT supplier_claims_number_unique UNIQUE (seller_id, claim_number)
);
CREATE INDEX IF NOT EXISTS idx_supplier_claims_seller ON supplier_claims (seller_id, status, claim_date DESC);
CREATE INDEX IF NOT EXISTS idx_supplier_claims_supplier ON supplier_claims (supplier_id);

CREATE TABLE IF NOT EXISTS supplier_claim_lines (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id            UUID NOT NULL REFERENCES supplier_claims(id) ON DELETE CASCADE,
    seller_id           UUID NOT NULL,
    source_type         TEXT NOT NULL CHECK (source_type IN ('scheme', 'lot', 'adjustment', 'po_item', 'manual')),
    source_id           UUID,
    product_id          UUID REFERENCES products(id) ON DELETE SET NULL,
    description         TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 300),
    quantity            NUMERIC(14,3) CHECK (quantity IS NULL OR quantity > 0),
    requested_amount    NUMERIC(14,2) NOT NULL CHECK (requested_amount > 0),
    approved_amount     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (approved_amount >= 0),
    disputed_amount     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (disputed_amount >= 0),
    rejected_amount     NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (rejected_amount >= 0),
    recovered_amount    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (recovered_amount >= 0),
    written_off_amount  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (written_off_amount >= 0),
    replaced_quantity   NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (replaced_quantity >= 0),
    sort_order          INT NOT NULL DEFAULT 0,
    CONSTRAINT supplier_claim_lines_decided CHECK (approved_amount + disputed_amount + rejected_amount <= requested_amount),
    CONSTRAINT supplier_claim_lines_settled CHECK (recovered_amount + written_off_amount <= approved_amount),
    CONSTRAINT supplier_claim_lines_replaced CHECK (quantity IS NULL OR replaced_quantity <= quantity),
    CONSTRAINT supplier_claim_lines_source CHECK (source_type = 'manual' OR source_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_supplier_claim_lines_claim ON supplier_claim_lines (claim_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_supplier_claim_lines_source ON supplier_claim_lines (source_type, source_id);

CREATE TABLE IF NOT EXISTS supplier_claim_settlements (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id            UUID NOT NULL,
    claim_id             UUID NOT NULL REFERENCES supplier_claims(id) ON DELETE CASCADE,
    kind                 TEXT NOT NULL CHECK (kind IN ('credit', 'cash', 'replacement', 'write_off')),
    amount               NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    quantity             NUMERIC(14,3),            -- replacement: units accepted into stock
    received_quantity    NUMERIC(14,3),            -- replacement: units that arrived
    settled_on           DATE NOT NULL DEFAULT CURRENT_DATE,
    method               TEXT CHECK (method IS NULL OR length(method) <= 30),
    reference            TEXT CHECK (reference IS NULL OR length(reference) <= 80),
    note                 TEXT CHECK (note IS NULL OR length(note) <= 1000),
    purchase_invoice_id  UUID REFERENCES invoices(id) ON DELETE SET NULL,
    payment_id           UUID REFERENCES payments(id) ON DELETE SET NULL,
    warehouse_id         UUID REFERENCES warehouses(id) ON DELETE SET NULL,
    product_id           UUID REFERENCES products(id) ON DELETE SET NULL,
    lot_number           TEXT,
    status               TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reversed')),
    reversed_at          TIMESTAMPTZ,
    reversal_reason      TEXT,
    created_by           UUID,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_supplier_claim_settlements_claim ON supplier_claim_settlements (claim_id, created_at);

CREATE TABLE IF NOT EXISTS supplier_claim_allocations (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id      UUID NOT NULL,
    settlement_id  UUID NOT NULL REFERENCES supplier_claim_settlements(id) ON DELETE CASCADE,
    line_id        UUID NOT NULL REFERENCES supplier_claim_lines(id) ON DELETE CASCADE,
    amount         NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
    quantity       NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0)
);
CREATE INDEX IF NOT EXISTS idx_supplier_claim_allocations_line ON supplier_claim_allocations (line_id);
CREATE INDEX IF NOT EXISTS idx_supplier_claim_allocations_settlement ON supplier_claim_allocations (settlement_id);

CREATE TABLE IF NOT EXISTS supplier_claim_events (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id   UUID NOT NULL,
    claim_id    UUID NOT NULL REFERENCES supplier_claims(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('created', 'edited', 'submitted', 'decision', 'settlement', 'reversal',
                                              'reopened', 'note', 'evidence', 'cancelled')),
    amount      NUMERIC(14,2),
    note        TEXT,
    details     JSONB,
    actor       UUID,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_supplier_claim_events_claim ON supplier_claim_events (claim_id, created_at);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['supplier_claims', 'supplier_claim_lines', 'supplier_claim_settlements',
                               'supplier_claim_allocations', 'supplier_claim_events'] LOOP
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
-- 2. What a source allows, and what is already claimed on it
-- -----------------------------------------------------------------------------
-- Units / rupees already claimed on a source by claims that are not cancelled.
CREATE OR REPLACE FUNCTION erp_claim_source_claimed(p_source_type TEXT, p_source_id UUID, p_exclude_claim UUID DEFAULT NULL)
RETURNS TABLE (units NUMERIC, amount NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(SUM(l.quantity), 0), COALESCE(SUM(l.requested_amount), 0)
      FROM supplier_claim_lines l JOIN supplier_claims c ON c.id = l.claim_id
     WHERE l.source_type = p_source_type AND l.source_id = p_source_id
       AND c.status <> 'cancelled'
       AND (p_exclude_claim IS NULL OR c.id <> p_exclude_claim);
$$;

-- Shortage units held by claims on a purchase order line.
CREATE OR REPLACE FUNCTION erp_po_item_short_claimed(p_item_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT units FROM erp_claim_source_claimed('po_item', p_item_id);
$$;

-- The most a source allows: supplier (NULL = any), product, a description, units (NULL =
-- capped by rupees instead) and rupees (for units: a suggested value).
CREATE OR REPLACE FUNCTION erp_claim_source_entitlement(p_seller_id UUID, p_source_type TEXT, p_source_id UUID)
RETURNS TABLE (supplier_id UUID, product_id UUID, description TEXT, units NUMERIC, amount NUMERIC, source_date DATE)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    IF p_source_type = 'scheme' THEN
        RETURN QUERY
        SELECT s.sponsor_supplier_id, NULL::UUID, ('Supplier share of scheme ' || s.name)::TEXT, NULL::NUMERIC,
               COALESCE((SELECT u.supplier_share FROM erp_scheme_usage(p_seller_id) u WHERE u.scheme_id = s.id), 0)::NUMERIC,
               s.valid_from
          FROM seller_schemes s WHERE s.id = p_source_id AND s.seller_id = p_seller_id;
    ELSIF p_source_type = 'lot' THEN
        RETURN QUERY
        WITH recv AS (
            SELECT SUM(m.quantity) AS q, SUM(m.quantity * COALESCE(t.unit_cost, 0)) AS v
              FROM inventory_lot_movements m LEFT JOIN inventory_transactions t ON t.id = m.transaction_id
             WHERE m.lot_id = p_source_id AND m.quantity > 0
               AND COALESCE(m.reference_type, '') NOT IN ('transfer', 'credit_note', 'supplier_claim'))
        SELECT l.supplier_id, l.product_id, (p.name || ' batch ' || l.lot_number)::TEXT,
               COALESCE(recv.q, 0)::NUMERIC, ROUND(COALESCE(recv.v, 0), 2)::NUMERIC, l.received_at::DATE
          FROM inventory_lots l JOIN products p ON p.id = l.product_id, recv
         WHERE l.id = p_source_id AND l.seller_id = p_seller_id AND l.lot_number <> '';
    ELSIF p_source_type = 'adjustment' THEN
        RETURN QUERY
        SELECT NULL::UUID, t.product_id, ('Written off: ' || p.name || ' on ' || to_char(t.created_at, 'DD Mon YYYY'))::TEXT,
               t.quantity::NUMERIC, ROUND(t.quantity * COALESCE(t.unit_cost, 0), 2)::NUMERIC, t.created_at::DATE
          FROM inventory_transactions t JOIN products p ON p.id = t.product_id
         WHERE t.id = p_source_id AND t.seller_id = p_seller_id
           AND t.reference_type = 'stock_adjustment' AND t.transaction_type = 'out';
    ELSIF p_source_type = 'po_item' THEN
        RETURN QUERY
        SELECT po.supplier_id, i.product_id, ('Short on ' || po.po_number || ': ' || i.description)::TEXT,
               GREATEST(i.quantity - COALESCE(i.received_quantity, 0), 0)::NUMERIC,
               ROUND(GREATEST(i.quantity - COALESCE(i.received_quantity, 0), 0)
                     * CASE WHEN i.quantity > 0 THEN i.total_amount / i.quantity ELSE 0 END, 2)::NUMERIC,
               po.order_date
          FROM purchase_order_items i JOIN purchase_orders po ON po.id = i.purchase_order_id
         WHERE i.id = p_source_id AND po.seller_id = p_seller_id AND po.status NOT IN ('draft', 'cancelled');
    END IF;
END;
$$;

-- Lock the row behind a source while its cap is checked.
CREATE OR REPLACE FUNCTION erp_claim_lock_source(p_source_type TEXT, p_source_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_source_type = 'scheme' THEN PERFORM 1 FROM seller_schemes WHERE id = p_source_id FOR UPDATE;
    ELSIF p_source_type = 'lot' THEN PERFORM 1 FROM inventory_lots WHERE id = p_source_id FOR UPDATE;
    ELSIF p_source_type = 'adjustment' THEN PERFORM 1 FROM inventory_transactions WHERE id = p_source_id FOR UPDATE;
    ELSIF p_source_type = 'po_item' THEN PERFORM 1 FROM purchase_order_items WHERE id = p_source_id FOR UPDATE;
    END IF;
END;
$$;

-- Check every line of a claim against its source (supplier, product, cap).
CREATE OR REPLACE FUNCTION erp_claim_check_lines(p_seller_id UUID, p_claim_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    c RECORD;
    l RECORD;
    e RECORD;
    v_units NUMERIC;
    v_amount NUMERIC;
BEGIN
    SELECT * INTO c FROM supplier_claims WHERE id = p_claim_id;
    FOR l IN SELECT * FROM supplier_claim_lines WHERE claim_id = p_claim_id AND source_type <> 'manual'
             ORDER BY source_type, source_id LOOP
        PERFORM erp_claim_lock_source(l.source_type, l.source_id);
        SELECT * INTO e FROM erp_claim_source_entitlement(p_seller_id, l.source_type, l.source_id);
        IF NOT FOUND THEN
            RAISE EXCEPTION 'CLAIM_SOURCE: % is not something this seller can claim', l.description USING ERRCODE = 'P0002';
        END IF;
        IF e.supplier_id IS NOT NULL AND e.supplier_id <> c.supplier_id THEN
            RAISE EXCEPTION 'CLAIM_SOURCE: % belongs to another supplier', e.description USING ERRCODE = '23514';
        END IF;
        SELECT units, amount INTO v_units, v_amount FROM erp_claim_source_claimed(l.source_type, l.source_id, p_claim_id);
        IF e.units IS NULL THEN
            IF v_amount + l.requested_amount > e.amount + 0.005 THEN
                RAISE EXCEPTION 'CLAIM_EXCEEDS: % allows ₹%; ₹% is already claimed, so at most ₹% more', e.description,
                    e.amount, v_amount, GREATEST(e.amount - v_amount, 0) USING ERRCODE = '23514';
            END IF;
        ELSE
            IF l.quantity IS NULL THEN
                RAISE EXCEPTION 'Enter the units claimed for %', e.description USING ERRCODE = '22023';
            END IF;
            IF v_units + l.quantity > e.units + 0.0005 THEN
                RAISE EXCEPTION 'CLAIM_EXCEEDS: % allows % units; % already claimed, so at most % more', e.description,
                    e.units, v_units, GREATEST(e.units - v_units, 0) USING ERRCODE = '23514';
            END IF;
        END IF;
    END LOOP;
END;
$$;

-- Line totals from active settlements, claim totals and status.
CREATE OR REPLACE FUNCTION erp_claim_recompute(p_claim_id UUID)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    t RECORD;
    v_status TEXT;
    v_old TEXT;
BEGIN
    UPDATE supplier_claim_lines l SET
        recovered_amount = COALESCE(x.rec, 0), written_off_amount = COALESCE(x.wo, 0), replaced_quantity = COALESCE(x.qty, 0)
      FROM (SELECT ln.id,
                   SUM(a.amount) FILTER (WHERE s.kind <> 'write_off') AS rec,
                   SUM(a.amount) FILTER (WHERE s.kind = 'write_off') AS wo,
                   SUM(a.quantity) FILTER (WHERE s.kind = 'replacement') AS qty
              FROM supplier_claim_lines ln
              LEFT JOIN supplier_claim_allocations a ON a.line_id = ln.id
              LEFT JOIN supplier_claim_settlements s ON s.id = a.settlement_id AND s.status = 'active'
             WHERE ln.claim_id = p_claim_id
               AND (s.id IS NOT NULL OR a.id IS NULL)
             GROUP BY ln.id) x
     WHERE l.id = x.id;
    -- Lines whose only allocations were reversed get no row above: zero them.
    UPDATE supplier_claim_lines l SET recovered_amount = 0, written_off_amount = 0, replaced_quantity = 0
     WHERE l.claim_id = p_claim_id
       AND NOT EXISTS (SELECT 1 FROM supplier_claim_allocations a JOIN supplier_claim_settlements s ON s.id = a.settlement_id
                        WHERE a.line_id = l.id AND s.status = 'active');

    SELECT COALESCE(SUM(requested_amount), 0) req, COALESCE(SUM(approved_amount), 0) app,
           COALESCE(SUM(disputed_amount), 0) dis, COALESCE(SUM(rejected_amount), 0) rej,
           COALESCE(SUM(recovered_amount), 0) rec, COALESCE(SUM(written_off_amount), 0) wo
      INTO t FROM supplier_claim_lines WHERE claim_id = p_claim_id;
    SELECT status INTO v_old FROM supplier_claims WHERE id = p_claim_id;
    v_status := CASE
        WHEN v_old IN ('draft', 'cancelled') THEN v_old
        WHEN t.dis > 0 THEN 'disputed'
        WHEN t.app + t.rej < t.req THEN 'submitted'
        WHEN t.app = 0 THEN 'rejected'
        WHEN t.rec + t.wo < t.app THEN 'approved'
        ELSE 'settled' END;
    UPDATE supplier_claims SET
        requested_amount = t.req, approved_amount = t.app, disputed_amount = t.dis, rejected_amount = t.rej,
        recovered_amount = t.rec, written_off_amount = t.wo, status = v_status,
        closed_at = CASE WHEN v_status IN ('settled', 'rejected', 'cancelled') THEN COALESCE(closed_at, NOW()) ELSE NULL END,
        updated_at = NOW()
     WHERE id = p_claim_id;
    RETURN v_status;
END;
$$;

-- A purchase order whose open lines are all received or claimed short is complete.
CREATE OR REPLACE FUNCTION erp_refresh_po_status(p_po_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_status TEXT; v_any BOOLEAN;
BEGIN
    SELECT CASE WHEN bool_and(COALESCE(received_quantity, 0) + erp_po_item_short_claimed(id) >= quantity) THEN 'received' ELSE 'partially_received' END,
           bool_or(COALESCE(received_quantity, 0) > 0)
      INTO v_status, v_any FROM purchase_order_items WHERE purchase_order_id = p_po_id;
    UPDATE purchase_orders SET status = v_status, updated_at = NOW(),
           received_at = CASE WHEN v_status = 'received' THEN COALESCE(received_at, NOW()) ELSE NULL END
     WHERE id = p_po_id AND status IN ('partially_received', 'received') AND v_any;
END;
$$;

CREATE OR REPLACE FUNCTION erp_claim_refresh_pos(p_claim_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE r RECORD;
BEGIN
    FOR r IN SELECT DISTINCT i.purchase_order_id FROM supplier_claim_lines l JOIN purchase_order_items i ON i.id = l.source_id
              WHERE l.claim_id = p_claim_id AND l.source_type = 'po_item' LOOP
        PERFORM erp_refresh_po_status(r.purchase_order_id);
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION erp_claim_event(p_seller_id UUID, p_claim_id UUID, p_kind TEXT, p_amount NUMERIC, p_note TEXT, p_details JSONB)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    INSERT INTO supplier_claim_events (seller_id, claim_id, kind, amount, note, details, actor)
    VALUES (p_seller_id, p_claim_id, p_kind, p_amount, NULLIF(btrim(COALESCE(p_note, '')), ''), p_details, auth.uid());
$$;

-- -----------------------------------------------------------------------------
-- 3. Commands
-- -----------------------------------------------------------------------------
-- Create or edit a draft claim. p_fields: supplier_id, reason, claim_date, deadline,
-- preferred_settlement, assigned_to, notes, evidence. p_lines: [{source_type, source_id,
-- product_id, description, quantity, amount}] (replaces the draft's lines).
CREATE OR REPLACE FUNCTION erp_save_supplier_claim(p_seller_id UUID, p_claim_id UUID, p_fields JSONB, p_lines JSONB,
                                                   p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_id UUID := p_claim_id;
    v_number TEXT;
    v_supplier UUID := NULLIF(p_fields->>'supplier_id', '')::UUID;
    v_reason TEXT := NULLIF(btrim(COALESCE(p_fields->>'reason', '')), '');
    v_date DATE := COALESCE(NULLIF(p_fields->>'claim_date', '')::DATE, CURRENT_DATE);
    v_deadline DATE := NULLIF(p_fields->>'deadline', '')::DATE;
    v_pref TEXT := NULLIF(btrim(COALESCE(p_fields->>'preferred_settlement', '')), '');
    v_line JSONB;
    v_sort INT := 0;
    v_type TEXT;
    v_src UUID;
    v_prod UUID;
    v_qty NUMERIC;
    v_amt NUMERIC;
    v_desc TEXT;
    e RECORD;
    v_status TEXT;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'save_supplier_claim', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    IF v_supplier IS NULL THEN RAISE EXCEPTION 'Choose the supplier' USING ERRCODE = '22023'; END IF;
    PERFORM erp_require_same_seller('suppliers', v_supplier, p_seller_id, 'Supplier');
    IF v_reason IS NULL OR v_reason NOT IN ('scheme', 'damaged', 'expired', 'shortage', 'rate_difference', 'other') THEN
        RAISE EXCEPTION 'Choose what the claim is for' USING ERRCODE = '22023';
    END IF;
    IF v_pref IS NOT NULL AND v_pref NOT IN ('credit', 'cash', 'replacement') THEN
        RAISE EXCEPTION 'Preferred settlement must be credit, cash or replacement' USING ERRCODE = '22023';
    END IF;
    IF v_deadline IS NOT NULL AND v_deadline < v_date THEN
        RAISE EXCEPTION 'The deadline is before the claim date' USING ERRCODE = '22023';
    END IF;
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'Add at least one line to claim' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_lines) > 200 THEN RAISE EXCEPTION 'A claim can have at most 200 lines' USING ERRCODE = '22023'; END IF;

    IF v_id IS NULL THEN
        v_number := erp_next_document_number(p_seller_id, 'supplier_claim', 'CLM', erp_financial_year_label(v_date));
        INSERT INTO supplier_claims (seller_id, claim_number, supplier_id, reason, claim_date, deadline, preferred_settlement,
                                     assigned_to, notes, evidence, created_by)
        VALUES (p_seller_id, v_number, v_supplier, v_reason, v_date, v_deadline, v_pref,
                NULLIF(btrim(COALESCE(p_fields->>'assigned_to', '')), ''), NULLIF(btrim(COALESCE(p_fields->>'notes', '')), ''),
                NULLIF(btrim(COALESCE(p_fields->>'evidence', '')), ''), auth.uid())
        RETURNING id INTO v_id;
        PERFORM erp_claim_event(p_seller_id, v_id, 'created', NULL, NULL, NULL);
    ELSE
        SELECT status, claim_number INTO v_status, v_number FROM supplier_claims WHERE id = v_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Claim % not found', v_id USING ERRCODE = 'P0002'; END IF;
        IF v_status <> 'draft' THEN
            RAISE EXCEPTION 'Only a draft claim can be edited; this one is %', v_status USING ERRCODE = '23514';
        END IF;
        UPDATE supplier_claims SET supplier_id = v_supplier, reason = v_reason, claim_date = v_date, deadline = v_deadline,
               preferred_settlement = v_pref, assigned_to = NULLIF(btrim(COALESCE(p_fields->>'assigned_to', '')), ''),
               notes = NULLIF(btrim(COALESCE(p_fields->>'notes', '')), ''),
               evidence = NULLIF(btrim(COALESCE(p_fields->>'evidence', '')), ''), updated_at = NOW()
         WHERE id = v_id;
        DELETE FROM supplier_claim_lines WHERE claim_id = v_id;
        PERFORM erp_claim_event(p_seller_id, v_id, 'edited', NULL, NULL, NULL);
    END IF;

    FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        v_sort := v_sort + 1;
        v_type := COALESCE(NULLIF(v_line->>'source_type', ''), 'manual');
        IF v_type NOT IN ('scheme', 'lot', 'adjustment', 'po_item', 'manual') THEN
            RAISE EXCEPTION 'Line %: unknown source %', v_sort, v_type USING ERRCODE = '22023';
        END IF;
        v_src := CASE WHEN v_type = 'manual' THEN NULL ELSE NULLIF(v_line->>'source_id', '')::UUID END;
        v_prod := NULLIF(v_line->>'product_id', '')::UUID;
        v_qty := NULLIF(v_line->>'quantity', '')::NUMERIC;
        v_amt := ROUND(NULLIF(v_line->>'amount', '')::NUMERIC, 2);
        v_desc := NULLIF(btrim(COALESCE(v_line->>'description', '')), '');
        IF v_type <> 'manual' THEN
            IF v_src IS NULL THEN RAISE EXCEPTION 'Line %: the source is missing', v_sort USING ERRCODE = '22023'; END IF;
            SELECT * INTO e FROM erp_claim_source_entitlement(p_seller_id, v_type, v_src);
            IF NOT FOUND THEN
                RAISE EXCEPTION 'CLAIM_SOURCE: line % points at something this seller cannot claim', v_sort USING ERRCODE = 'P0002';
            END IF;
            v_prod := e.product_id;
            v_desc := COALESCE(v_desc, e.description);
            IF e.units IS NULL THEN v_qty := NULL; END IF;
        ELSIF v_prod IS NOT NULL THEN
            PERFORM erp_require_same_seller('products', v_prod, p_seller_id, 'Product');
        END IF;
        IF v_desc IS NULL THEN RAISE EXCEPTION 'Line %: describe what is claimed', v_sort USING ERRCODE = '22023'; END IF;
        IF v_qty IS NOT NULL AND v_qty <= 0 THEN RAISE EXCEPTION 'Line %: units must be more than 0', v_sort USING ERRCODE = '22023'; END IF;
        IF v_amt IS NULL OR v_amt <= 0 THEN RAISE EXCEPTION 'Line %: enter the amount claimed', v_sort USING ERRCODE = '22023'; END IF;
        INSERT INTO supplier_claim_lines (claim_id, seller_id, source_type, source_id, product_id, description, quantity,
                                          requested_amount, sort_order)
        VALUES (v_id, p_seller_id, v_type, v_src, v_prod, left(v_desc, 300), v_qty, v_amt, v_sort);
    END LOOP;

    PERFORM erp_claim_check_lines(p_seller_id, v_id);
    PERFORM erp_claim_recompute(v_id);
    PERFORM erp_claim_refresh_pos(v_id);
    v_result := jsonb_build_object('claim_id', v_id, 'claim_number', v_number,
                                   'requested_amount', (SELECT requested_amount FROM supplier_claims WHERE id = v_id));
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'save_supplier_claim', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Send the claim to the supplier (re-checks every cap).
CREATE OR REPLACE FUNCTION erp_submit_supplier_claim(p_seller_id UUID, p_claim_id UUID, p_supplier_reference TEXT DEFAULT NULL,
                                                     p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE v_status TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT status INTO v_status FROM supplier_claims WHERE id = p_claim_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Claim % not found', p_claim_id USING ERRCODE = 'P0002'; END IF;
    IF v_status <> 'draft' THEN
        RETURN jsonb_build_object('claim_id', p_claim_id, 'status', v_status, 'unchanged', TRUE);
    END IF;
    PERFORM erp_claim_check_lines(p_seller_id, p_claim_id);
    UPDATE supplier_claims SET status = 'submitted', submitted_at = NOW(),
           supplier_reference = COALESCE(NULLIF(btrim(COALESCE(p_supplier_reference, '')), ''), supplier_reference), updated_at = NOW()
     WHERE id = p_claim_id;
    PERFORM erp_claim_event(p_seller_id, p_claim_id, 'submitted', (SELECT requested_amount FROM supplier_claims WHERE id = p_claim_id),
                            p_note, jsonb_build_object('supplier_reference', NULLIF(btrim(COALESCE(p_supplier_reference, '')), '')));
    RETURN jsonb_build_object('claim_id', p_claim_id, 'status', erp_claim_recompute(p_claim_id));
END;
$$;

-- The supplier's answer, per line: [{line_id, approved, disputed, rejected}] (new totals).
CREATE OR REPLACE FUNCTION erp_record_claim_decision(p_seller_id UUID, p_claim_id UUID, p_lines JSONB,
                                                     p_supplier_reference TEXT DEFAULT NULL, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_status TEXT;
    v_line JSONB;
    l RECORD;
    v_app NUMERIC; v_dis NUMERIC; v_rej NUMERIC;
    v_changes JSONB := '[]'::JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT status INTO v_status FROM supplier_claims WHERE id = p_claim_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Claim % not found', p_claim_id USING ERRCODE = 'P0002'; END IF;
    IF v_status IN ('draft', 'cancelled') THEN
        RAISE EXCEPTION 'Submit the claim before recording the supplier''s decision' USING ERRCODE = '23514';
    END IF;
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'Enter the decision for at least one line' USING ERRCODE = '22023';
    END IF;
    FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        SELECT * INTO l FROM supplier_claim_lines WHERE id = NULLIF(v_line->>'line_id', '')::UUID AND claim_id = p_claim_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'A decision line is not on this claim' USING ERRCODE = 'P0002'; END IF;
        v_app := ROUND(COALESCE(NULLIF(v_line->>'approved', '')::NUMERIC, l.approved_amount), 2);
        v_dis := ROUND(COALESCE(NULLIF(v_line->>'disputed', '')::NUMERIC, l.disputed_amount), 2);
        v_rej := ROUND(COALESCE(NULLIF(v_line->>'rejected', '')::NUMERIC, l.rejected_amount), 2);
        IF v_app < 0 OR v_dis < 0 OR v_rej < 0 THEN RAISE EXCEPTION 'Amounts cannot be negative' USING ERRCODE = '22023'; END IF;
        IF v_app + v_dis + v_rej > l.requested_amount + 0.005 THEN
            RAISE EXCEPTION 'CLAIM_DECISION: % - approved, disputed and rejected (₹%) add up to more than the ₹% claimed',
                l.description, v_app + v_dis + v_rej, l.requested_amount USING ERRCODE = '23514';
        END IF;
        IF v_app < l.recovered_amount + l.written_off_amount - 0.005 THEN
            RAISE EXCEPTION 'CLAIM_DECISION: % - ₹% is already settled, so at least that much stays approved. Reverse the settlement first.',
                l.description, l.recovered_amount + l.written_off_amount USING ERRCODE = '23514';
        END IF;
        UPDATE supplier_claim_lines SET approved_amount = v_app, disputed_amount = v_dis, rejected_amount = v_rej WHERE id = l.id;
        v_changes := v_changes || jsonb_build_object('line_id', l.id, 'description', l.description,
            'before', jsonb_build_object('approved', l.approved_amount, 'disputed', l.disputed_amount, 'rejected', l.rejected_amount),
            'after', jsonb_build_object('approved', v_app, 'disputed', v_dis, 'rejected', v_rej));
    END LOOP;
    IF NULLIF(btrim(COALESCE(p_supplier_reference, '')), '') IS NOT NULL THEN
        UPDATE supplier_claims SET supplier_reference = btrim(p_supplier_reference) WHERE id = p_claim_id;
    END IF;
    PERFORM erp_claim_event(p_seller_id, p_claim_id, 'decision',
        (SELECT SUM(approved_amount) FROM supplier_claim_lines WHERE claim_id = p_claim_id), p_note,
        jsonb_build_object('lines', v_changes, 'supplier_reference', NULLIF(btrim(COALESCE(p_supplier_reference, '')), '')));
    RETURN jsonb_build_object('claim_id', p_claim_id, 'status', erp_claim_recompute(p_claim_id));
END;
$$;

-- Record a recovery. p_details: line_id (optional for money; required for a replacement),
-- settled_on, method, reference, note, purchase_invoice_id (credit applied to a bill),
-- received_quantity / accepted_quantity / warehouse_id / batch_number / expiry_date
-- (replacement). p_amount: rupees (money kinds); for a replacement it is worked out from
-- the accepted units at the claimed rate.
CREATE OR REPLACE FUNCTION erp_record_claim_settlement(p_seller_id UUID, p_claim_id UUID, p_kind TEXT, p_amount NUMERIC,
                                                       p_details JSONB, p_request_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    c RECORD;
    l RECORD;
    v_line_id UUID := NULLIF(p_details->>'line_id', '')::UUID;
    v_open NUMERIC;
    v_amount NUMERIC;
    v_left NUMERIC;
    v_take NUMERIC;
    v_sid UUID;
    v_payment JSONB;
    v_payment_id UUID;
    v_inv RECORD;
    v_inv_id UUID := NULLIF(p_details->>'purchase_invoice_id', '')::UUID;
    v_date DATE := COALESCE(NULLIF(p_details->>'settled_on', '')::DATE, CURRENT_DATE);
    v_recv NUMERIC := NULLIF(p_details->>'received_quantity', '')::NUMERIC;
    v_acc NUMERIC := NULLIF(p_details->>'accepted_quantity', '')::NUMERIC;
    v_wh UUID := NULLIF(p_details->>'warehouse_id', '')::UUID;
    v_batch TEXT := NULLIF(btrim(COALESCE(p_details->>'batch_number', '')), '');
    v_tracked BOOLEAN;
    v_rate NUMERIC;
    v_product UUID;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NULL THEN RAISE EXCEPTION 'p_request_id is required for a settlement' USING ERRCODE = '22023'; END IF;
    v_existing := erp_lookup_operation(p_seller_id, 'claim_settlement', p_request_id);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    IF p_kind NOT IN ('credit', 'cash', 'replacement', 'write_off') THEN
        RAISE EXCEPTION 'Settlement must be credit, cash, replacement or write_off' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO c FROM supplier_claims WHERE id = p_claim_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Claim % not found', p_claim_id USING ERRCODE = 'P0002'; END IF;
    IF c.status IN ('draft', 'cancelled') THEN
        RAISE EXCEPTION 'Submit the claim before recording a settlement' USING ERRCODE = '23514';
    END IF;
    IF v_line_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM supplier_claim_lines WHERE id = v_line_id AND claim_id = p_claim_id) THEN
        RAISE EXCEPTION 'That line is not on this claim' USING ERRCODE = 'P0002';
    END IF;
    SELECT COALESCE(SUM(approved_amount - recovered_amount - written_off_amount), 0) INTO v_open
      FROM supplier_claim_lines WHERE claim_id = p_claim_id AND (v_line_id IS NULL OR id = v_line_id);

    IF p_kind = 'replacement' THEN
        IF v_line_id IS NULL THEN RAISE EXCEPTION 'Choose the line the replacement is for' USING ERRCODE = '22023'; END IF;
        SELECT * INTO l FROM supplier_claim_lines WHERE id = v_line_id;
        v_product := l.product_id;
        IF l.product_id IS NULL OR l.quantity IS NULL THEN
            RAISE EXCEPTION 'Replacement goods need a line with a product and units' USING ERRCODE = '22023';
        END IF;
        v_recv := COALESCE(v_recv, v_acc);
        IF v_acc IS NULL OR v_acc < 0 OR v_recv IS NULL OR v_recv < v_acc OR v_recv <= 0 THEN
            RAISE EXCEPTION 'Enter the units received and how many passed inspection' USING ERRCODE = '22023';
        END IF;
        IF v_acc = 0 THEN
            RAISE EXCEPTION 'No unit passed inspection, so nothing is recovered. Return the goods to the supplier and keep the claim open.'
                USING ERRCODE = '22023';
        END IF;
        IF v_acc > l.quantity - l.replaced_quantity + 0.0005 THEN
            RAISE EXCEPTION 'CLAIM_EXCEEDS: only % units of % are still to be replaced', l.quantity - l.replaced_quantity, l.description
                USING ERRCODE = '23514';
        END IF;
        v_rate := l.requested_amount / l.quantity;
        v_amount := LEAST(ROUND(v_acc * v_rate, 2), v_open);
        IF v_amount <= 0 THEN
            RAISE EXCEPTION 'Record the supplier''s approval before the replacement (nothing approved is left to recover)' USING ERRCODE = '23514';
        END IF;
        SELECT track_batches INTO v_tracked FROM products WHERE id = l.product_id;
        IF v_tracked AND v_batch IS NULL THEN
            RAISE EXCEPTION 'This product tracks batches: enter the batch number of the replacement goods' USING ERRCODE = '22023';
        END IF;
        IF v_wh IS NOT NULL THEN PERFORM erp_require_same_seller('warehouses', v_wh, p_seller_id, 'Warehouse'); END IF;
        v_wh := COALESCE(v_wh, erp_ensure_default_warehouse(p_seller_id));
    ELSE
        v_amount := ROUND(p_amount, 2);
        IF v_amount IS NULL OR v_amount <= 0 THEN RAISE EXCEPTION 'Enter the amount' USING ERRCODE = '22023'; END IF;
        IF v_amount > v_open + 0.005 THEN
            RAISE EXCEPTION 'CLAIM_EXCEEDS: only ₹% approved is still to be recovered%', v_open,
                CASE WHEN c.disputed_amount > 0 OR c.approved_amount + c.rejected_amount < c.requested_amount
                     THEN ' (record the supplier''s decision on the rest first)' ELSE '' END USING ERRCODE = '23514';
        END IF;
    END IF;

    IF p_kind = 'credit' AND v_inv_id IS NOT NULL THEN
        SELECT * INTO v_inv FROM invoices WHERE id = v_inv_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND OR v_inv.invoice_type <> 'purchase' OR v_inv.reverses_invoice_id IS NOT NULL THEN
            RAISE EXCEPTION 'Choose an open purchase bill of this supplier' USING ERRCODE = 'P0002';
        END IF;
        IF v_inv.supplier_id IS DISTINCT FROM c.supplier_id THEN
            RAISE EXCEPTION 'That purchase bill is from another supplier' USING ERRCODE = '23514';
        END IF;
        v_payment := erp_record_payment(p_seller_id, v_inv_id, v_amount, 'supplier_credit', v_date,
            left(c.claim_number || COALESCE(' / ' || NULLIF(btrim(COALESCE(p_details->>'reference', '')), ''), ''), 100),
            'Supplier credit on claim ' || c.claim_number, auth.uid(), 'claim:' || p_request_id);
        v_payment_id := (v_payment->>'payment_id')::UUID;
    END IF;

    INSERT INTO supplier_claim_settlements (seller_id, claim_id, kind, amount, quantity, received_quantity, settled_on, method,
                                            reference, note, purchase_invoice_id, payment_id, warehouse_id, product_id, lot_number, created_by)
    VALUES (p_seller_id, p_claim_id, p_kind, v_amount,
            CASE WHEN p_kind = 'replacement' THEN v_acc END, CASE WHEN p_kind = 'replacement' THEN v_recv END, v_date,
            NULLIF(btrim(COALESCE(p_details->>'method', '')), ''), NULLIF(btrim(COALESCE(p_details->>'reference', '')), ''),
            NULLIF(btrim(COALESCE(p_details->>'note', '')), ''), v_inv_id, v_payment_id,
            CASE WHEN p_kind = 'replacement' THEN v_wh END, v_product,
            CASE WHEN p_kind = 'replacement' THEN v_batch END, auth.uid())
    RETURNING id INTO v_sid;

    IF p_kind = 'replacement' THEN
        INSERT INTO supplier_claim_allocations (seller_id, settlement_id, line_id, amount, quantity)
        VALUES (p_seller_id, v_sid, v_line_id, v_amount, v_acc);
        -- Only the accepted units enter stock (at the current average cost).
        PERFORM erp_apply_stock_movement(p_seller_id, v_product, v_wh, 'in', v_acc, NULL, 'supplier_claim', p_claim_id,
            v_batch, NULLIF(p_details->>'expiry_date', '')::DATE,
            'Replacement on claim ' || c.claim_number || CASE WHEN v_recv > v_acc THEN ' (' || trim_scale(v_recv - v_acc) || ' rejected on inspection)' ELSE '' END,
            auth.uid(), 0);
    ELSE
        -- Oldest line first (or the one line given).
        v_left := v_amount;
        FOR l IN SELECT * FROM supplier_claim_lines WHERE claim_id = p_claim_id AND (v_line_id IS NULL OR id = v_line_id)
                   AND approved_amount - recovered_amount - written_off_amount > 0 ORDER BY sort_order, id LOOP
            EXIT WHEN v_left <= 0;
            v_take := LEAST(v_left, l.approved_amount - l.recovered_amount - l.written_off_amount);
            INSERT INTO supplier_claim_allocations (seller_id, settlement_id, line_id, amount)
            VALUES (p_seller_id, v_sid, l.id, v_take);
            v_left := v_left - v_take;
        END LOOP;
    END IF;

    PERFORM erp_claim_event(p_seller_id, p_claim_id, 'settlement', v_amount, p_details->>'note',
        jsonb_build_object('settlement_id', v_sid, 'kind', p_kind, 'reference', p_details->>'reference',
                           'purchase_invoice_id', v_inv_id, 'accepted_quantity', v_acc, 'received_quantity', v_recv));
    v_result := jsonb_build_object('settlement_id', v_sid, 'claim_id', p_claim_id, 'kind', p_kind, 'amount', v_amount,
                                   'payment_id', v_payment_id, 'status', erp_claim_recompute(p_claim_id));
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
    VALUES (p_seller_id, 'claim_settlement', p_request_id, v_result)
    ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$$;

-- Undo a settlement: cancels its bill payment, or takes the replacement units back out.
CREATE OR REPLACE FUNCTION erp_reverse_claim_settlement(p_seller_id UUID, p_settlement_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    s RECORD;
    v_paid NUMERIC;
    v_number TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_reason IS NULL OR length(btrim(p_reason)) < 3 THEN
        RAISE EXCEPTION 'Give a reason for reversing' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO s FROM supplier_claim_settlements WHERE id = p_settlement_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Settlement % not found', p_settlement_id USING ERRCODE = 'P0002'; END IF;
    SELECT claim_number INTO v_number FROM supplier_claims WHERE id = s.claim_id FOR UPDATE;
    SELECT * INTO s FROM supplier_claim_settlements WHERE id = p_settlement_id FOR UPDATE;
    IF s.status = 'reversed' THEN
        RETURN jsonb_build_object('settlement_id', s.id, 'status', 'reversed', 'unchanged', TRUE);
    END IF;
    IF s.payment_id IS NOT NULL THEN
        PERFORM 1 FROM invoices WHERE id = s.purchase_invoice_id FOR UPDATE;
        UPDATE payments SET status = 'cancelled', notes = COALESCE(notes || ' · ', '') || 'Reversed: ' || btrim(p_reason)
         WHERE id = s.payment_id AND COALESCE(status, 'completed') <> 'cancelled';
        SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM payments
         WHERE invoice_id = s.purchase_invoice_id AND COALESCE(status, 'completed') <> 'cancelled';
        UPDATE invoices SET paid_amount = v_paid,
               status = erp_settlement_status(status, total_amount, v_paid, credited_amount), updated_at = NOW()
         WHERE id = s.purchase_invoice_id;
    END IF;
    IF s.kind = 'replacement' AND COALESCE(s.quantity, 0) > 0 AND s.product_id IS NOT NULL THEN
        PERFORM erp_apply_stock_movement(p_seller_id, s.product_id, COALESCE(s.warehouse_id, erp_ensure_default_warehouse(p_seller_id)),
            'out', s.quantity, NULL, 'supplier_claim', s.claim_id, s.lot_number, NULL,
            'Replacement on claim ' || v_number || ' reversed: ' || btrim(p_reason), auth.uid(), 0);
    END IF;
    UPDATE supplier_claim_settlements SET status = 'reversed', reversed_at = NOW(), reversal_reason = btrim(p_reason)
     WHERE id = s.id;
    PERFORM erp_claim_event(p_seller_id, s.claim_id, 'reversal', s.amount, p_reason,
        jsonb_build_object('settlement_id', s.id, 'kind', s.kind, 'payment_id', s.payment_id));
    RETURN jsonb_build_object('settlement_id', s.id, 'status', 'reversed', 'claim_status', erp_claim_recompute(s.claim_id));
END;
$$;

-- Reopen a claim the supplier rejected (all or part), with new evidence: the rejected
-- amount becomes undecided again. Earlier decisions stay in the history.
CREATE OR REPLACE FUNCTION erp_reopen_supplier_claim(p_seller_id UUID, p_claim_id UUID, p_evidence TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE c RECORD; v_lines JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_evidence IS NULL OR length(btrim(p_evidence)) < 3 THEN
        RAISE EXCEPTION 'Add the new evidence or reason for reopening' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO c FROM supplier_claims WHERE id = p_claim_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Claim % not found', p_claim_id USING ERRCODE = 'P0002'; END IF;
    IF c.status = 'cancelled' THEN RAISE EXCEPTION 'A withdrawn claim cannot be reopened' USING ERRCODE = '23514'; END IF;
    IF c.rejected_amount <= 0 THEN
        RAISE EXCEPTION 'Nothing on this claim was rejected' USING ERRCODE = '23514';
    END IF;
    SELECT jsonb_agg(jsonb_build_object('line_id', id, 'rejected', rejected_amount)) INTO v_lines
      FROM supplier_claim_lines WHERE claim_id = p_claim_id AND rejected_amount > 0;
    UPDATE supplier_claim_lines SET rejected_amount = 0 WHERE claim_id = p_claim_id;
    UPDATE supplier_claims SET evidence = left(COALESCE(evidence || E'\n', '') || btrim(p_evidence), 4000), status = 'submitted'
     WHERE id = p_claim_id;
    PERFORM erp_claim_event(p_seller_id, p_claim_id, 'reopened', c.rejected_amount, p_evidence, jsonb_build_object('was_rejected', v_lines));
    RETURN jsonb_build_object('claim_id', p_claim_id, 'status', erp_claim_recompute(p_claim_id));
END;
$$;

-- Withdraw a claim (draft or sent) that has nothing settled. Frees its source.
CREATE OR REPLACE FUNCTION erp_cancel_supplier_claim(p_seller_id UUID, p_claim_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE c RECORD;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO c FROM supplier_claims WHERE id = p_claim_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Claim % not found', p_claim_id USING ERRCODE = 'P0002'; END IF;
    IF c.status = 'cancelled' THEN RETURN jsonb_build_object('claim_id', p_claim_id, 'status', 'cancelled', 'unchanged', TRUE); END IF;
    IF EXISTS (SELECT 1 FROM supplier_claim_settlements WHERE claim_id = p_claim_id AND status = 'active') THEN
        RAISE EXCEPTION 'This claim has settlements. Reverse them before withdrawing it.' USING ERRCODE = '23514';
    END IF;
    IF c.status <> 'draft' AND (p_reason IS NULL OR length(btrim(p_reason)) < 3) THEN
        RAISE EXCEPTION 'Give a reason for withdrawing the claim' USING ERRCODE = '22023';
    END IF;
    UPDATE supplier_claims SET status = 'cancelled', closed_at = NOW(), updated_at = NOW() WHERE id = p_claim_id;
    PERFORM erp_claim_event(p_seller_id, p_claim_id, 'cancelled', NULL, p_reason, NULL);
    PERFORM erp_claim_refresh_pos(p_claim_id);
    RETURN jsonb_build_object('claim_id', p_claim_id, 'status', 'cancelled');
END;
$$;

-- A note or a piece of evidence (document number, photo link, ...).
CREATE OR REPLACE FUNCTION erp_add_supplier_claim_note(p_seller_id UUID, p_claim_id UUID, p_kind TEXT, p_text TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_kind NOT IN ('note', 'evidence') THEN RAISE EXCEPTION 'Kind must be note or evidence' USING ERRCODE = '22023'; END IF;
    IF p_text IS NULL OR length(btrim(p_text)) = 0 OR length(p_text) > 1000 THEN
        RAISE EXCEPTION 'Write up to 1000 characters' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM supplier_claims WHERE id = p_claim_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Claim % not found', p_claim_id USING ERRCODE = 'P0002'; END IF;
    IF p_kind = 'evidence' THEN
        UPDATE supplier_claims SET evidence = left(COALESCE(evidence || E'\n', '') || btrim(p_text), 4000), updated_at = NOW()
         WHERE id = p_claim_id;
    END IF;
    PERFORM erp_claim_event(p_seller_id, p_claim_id, p_kind, NULL, p_text, NULL);
    RETURN jsonb_build_object('claim_id', p_claim_id);
END;
$$;

-- What the seller could still claim: scheme shares, held / expired / recalled batches and
-- write-offs of goods bought from the supplier, purchase shortages.
CREATE OR REPLACE FUNCTION erp_supplier_claim_entitlements(p_seller_id UUID, p_supplier_id UUID DEFAULT NULL)
RETURNS TABLE (source_type TEXT, source_id UUID, supplier_id UUID, supplier_name TEXT, product_id UUID, description TEXT,
               source_date DATE, eligible_units NUMERIC, eligible_amount NUMERIC, claimed_units NUMERIC, claimed_amount NUMERIC,
               remaining_units NUMERIC, remaining_amount NUMERIC, suggested_reason TEXT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    WITH src AS (
        -- Scheme shares.
        SELECT 'scheme'::TEXT AS st, s.id AS sid, 'scheme'::TEXT AS why
          FROM seller_schemes s
         WHERE s.seller_id = p_seller_id AND s.sponsor_supplier_id IS NOT NULL AND COALESCE(s.sponsor_value, 0) > 0
        UNION ALL
        -- Batches from a supplier that are held, recalled or expired, or had units written off.
        SELECT 'lot', l.id, CASE WHEN l.expiry_date < CURRENT_DATE THEN 'expired' ELSE 'damaged' END
          FROM inventory_lots l
         WHERE l.seller_id = p_seller_id AND l.supplier_id IS NOT NULL AND l.lot_number <> ''
           AND (l.status <> 'active' OR l.expiry_date < CURRENT_DATE
                OR EXISTS (SELECT 1 FROM inventory_lot_movements m WHERE m.lot_id = l.id AND m.quantity < 0
                             AND m.reference_type = 'stock_adjustment'))
        UNION ALL
        -- Write-offs in the last 120 days of untracked products bought on a purchase order.
        SELECT 'adjustment', t.id, 'damaged'
          FROM inventory_transactions t JOIN products p ON p.id = t.product_id
         WHERE t.seller_id = p_seller_id AND t.reference_type = 'stock_adjustment' AND t.transaction_type = 'out'
           AND NOT p.track_batches AND t.created_at >= NOW() - INTERVAL '120 days'
           AND EXISTS (SELECT 1 FROM purchase_order_items i JOIN purchase_orders po ON po.id = i.purchase_order_id
                        WHERE i.product_id = t.product_id AND po.seller_id = p_seller_id AND po.status <> 'cancelled')
        UNION ALL
        -- Purchase shortages.
        SELECT 'po_item', i.id, 'shortage'
          FROM purchase_order_items i JOIN purchase_orders po ON po.id = i.purchase_order_id
         WHERE po.seller_id = p_seller_id AND po.status = 'partially_received'
           AND i.quantity > COALESCE(i.received_quantity, 0))
    SELECT src.st, src.sid, e.supplier_id, sup.name::TEXT, e.product_id, e.description, e.source_date,
           e.units, e.amount, cl.units, cl.amount,
           CASE WHEN e.units IS NULL THEN NULL ELSE GREATEST(e.units - cl.units, 0) END,
           CASE WHEN e.units IS NULL THEN GREATEST(e.amount - cl.amount, 0)
                WHEN e.units > 0 THEN ROUND(GREATEST(e.units - cl.units, 0) * e.amount / e.units, 2) ELSE 0 END,
           src.why
      FROM src
      CROSS JOIN LATERAL erp_claim_source_entitlement(p_seller_id, src.st, src.sid) e
      CROSS JOIN LATERAL erp_claim_source_claimed(src.st, src.sid) cl
      LEFT JOIN suppliers sup ON sup.id = e.supplier_id
     WHERE (p_supplier_id IS NULL OR e.supplier_id = p_supplier_id OR e.supplier_id IS NULL)
       AND CASE WHEN e.units IS NULL THEN e.amount - cl.amount > 0.005 ELSE e.units - cl.units > 0.0005 END;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Purchase receipt: units claimed short cannot be received again
-- -----------------------------------------------------------------------------
-- Live body (20261227000001) with two changes marked [20261228].
CREATE OR REPLACE FUNCTION public.erp_receive_purchase_order(p_seller_id uuid, p_po_id uuid, p_lines jsonb, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing JSONB;
    v_po RECORD;
    v_line JSONB;
    v_item RECORD;
    v_qty NUMERIC;
    v_received NUMERIC := 0;
    v_open NUMERIC;
    v_status TEXT;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NULL THEN
        RAISE EXCEPTION 'p_request_id is required for a goods receipt' USING ERRCODE = '22023';
    END IF;
    v_existing := erp_lookup_operation(p_seller_id, 'receive_purchase_order', p_request_id);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;

    SELECT * INTO v_po FROM purchase_orders WHERE id = p_po_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order % not found', p_po_id USING ERRCODE = 'P0002'; END IF;
    IF v_po.status IN ('cancelled', 'received') THEN
        RAISE EXCEPTION 'This purchase order is % and cannot receive goods', v_po.status USING ERRCODE = '42501';
    END IF;
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'Enter at least one received quantity' USING ERRCODE = '22023';
    END IF;

    FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        v_qty := (v_line->>'quantity')::NUMERIC;
        IF v_qty IS NULL OR v_qty = 0 THEN CONTINUE; END IF;
        IF v_qty < 0 THEN RAISE EXCEPTION 'Received quantity cannot be negative' USING ERRCODE = '22023'; END IF;
        SELECT * INTO v_item FROM purchase_order_items
         WHERE id = (v_line->>'item_id')::UUID AND purchase_order_id = p_po_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Line % is not on this purchase order', v_line->>'item_id' USING ERRCODE = 'P0002'; END IF;
        -- [20261228] units claimed short from the supplier are no longer expected
        v_open := v_item.quantity - COALESCE(v_item.received_quantity, 0) - erp_po_item_short_claimed(v_item.id);
        IF v_qty > v_open THEN
            RAISE EXCEPTION '%: only % left to receive', v_item.description, v_open USING ERRCODE = '23514';
        END IF;
        IF v_item.product_id IS NOT NULL THEN
            PERFORM erp_apply_stock_movement(
                p_seller_id, v_item.product_id,
                COALESCE(v_po.warehouse_id, erp_ensure_default_warehouse(p_seller_id)), 'in', v_qty,
                CASE WHEN v_item.quantity > 0 THEN ROUND((v_item.total_amount - v_item.tax_amount) / v_item.quantity, 4) END,
                'purchase_order', p_po_id,
                -- [20261227] the supplier's batch and expiry, when given
                NULLIF(btrim(COALESCE(v_line->>'batch_number', '')), ''), NULLIF(v_line->>'expiry_date', '')::DATE,
                'Received on ' || v_po.po_number, p_created_by, 0);
            -- [20261227] MFG date / MRP of the batch, when given
            IF NULLIF(btrim(COALESCE(v_line->>'batch_number', '')), '') IS NOT NULL THEN
                UPDATE inventory_lots
                   SET mfg_date = COALESCE(NULLIF(v_line->>'mfg_date', '')::DATE, mfg_date),
                       mrp = COALESCE(NULLIF(v_line->>'mrp', '')::NUMERIC, mrp),
                       supplier_id = COALESCE(supplier_id, v_po.supplier_id)
                 WHERE product_id = v_item.product_id AND lot_number = btrim(v_line->>'batch_number');
            END IF;
        END IF;
        UPDATE purchase_order_items SET received_quantity = COALESCE(received_quantity, 0) + v_qty WHERE id = v_item.id;
        v_received := v_received + v_qty;
    END LOOP;
    IF v_received = 0 THEN
        RAISE EXCEPTION 'Enter at least one received quantity' USING ERRCODE = '22023';
    END IF;

    -- [20261228] received, or claimed short
    SELECT CASE WHEN bool_and(COALESCE(received_quantity, 0) + erp_po_item_short_claimed(id) >= quantity) THEN 'received' ELSE 'partially_received' END
      INTO v_status FROM purchase_order_items WHERE purchase_order_id = p_po_id;
    UPDATE purchase_orders SET status = v_status,
           received_at = CASE WHEN v_status = 'received' THEN NOW() ELSE received_at END,
           updated_at = NOW()
     WHERE id = p_po_id;

    v_result := jsonb_build_object('purchase_order_id', p_po_id, 'status', v_status, 'received_quantity', v_received);
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
    VALUES (p_seller_id, 'receive_purchase_order', p_request_id, v_result)
    ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 5. Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_claim_source_claimed(text, uuid, uuid)',
        'erp_po_item_short_claimed(uuid)',
        'erp_claim_source_entitlement(uuid, text, uuid)',
        'erp_claim_lock_source(text, uuid)',
        'erp_claim_check_lines(uuid, uuid)',
        'erp_claim_recompute(uuid)',
        'erp_refresh_po_status(uuid)',
        'erp_claim_refresh_pos(uuid)',
        'erp_claim_event(uuid, uuid, text, numeric, text, jsonb)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_save_supplier_claim(uuid, uuid, jsonb, jsonb, text)',
        'erp_submit_supplier_claim(uuid, uuid, text, text)',
        'erp_record_claim_decision(uuid, uuid, jsonb, text, text)',
        'erp_record_claim_settlement(uuid, uuid, text, numeric, jsonb, text)',
        'erp_reverse_claim_settlement(uuid, uuid, text)',
        'erp_reopen_supplier_claim(uuid, uuid, text)',
        'erp_cancel_supplier_claim(uuid, uuid, text)',
        'erp_add_supplier_claim_note(uuid, uuid, text, text)',
        'erp_supplier_claim_entitlements(uuid, uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
