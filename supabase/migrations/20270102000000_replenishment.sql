-- Replenishment proposals and purchase conversion (F06).
--
--   replenishment_policies   per product and warehouse: demand based (sales history, or a
--                            typed daily usage) or a fixed minimum / target; lead days,
--                            review days, safety units, pack size, minimum order, and the
--                            source: a supplier or another warehouse.
--   replenishment_proposals  versioned suggestions with every input that produced them
--                            (demand, usable stock, reliable inbound, target, shortage),
--                            the reason, and the purchase order or transfer they became.
--                            One active proposal per seller, product and warehouse.
--
-- Target = daily demand x (lead days + review days) + safety units. Shortage = target -
-- usable stock - reliable inbound. A positive shortage is raised to the minimum order and
-- rounded up to whole packs. Usable stock = on hand - held for orders - units in batches
-- that cannot be sold (each subtracted once). Reliable inbound = open quantity on SENT or
-- part-received purchase orders due within lead + review days; a draft PO or a proposal is
-- never inbound. Open quantity = ordered - received - claimed short - cancelled.
-- With no sales history and no typed usage, demand is not invented: the configured
-- minimum / target is used, or the proposal asks for input.
--
-- Approval is separate from ordering and recomputes under a lock first. Ordering groups
-- approved purchase lines by supplier and warehouse into draft purchase orders (once:
-- repeating it returns the same orders) and makes transfers only from usable source stock.
-- Purchase orders and transfers stay the record of what was ordered and received.
--
-- Also: purchase_order_items.cancelled_quantity and erp_cancel_po_remainder (cancel what is
-- still due on a purchase order, e.g. after a part delivery). Receipts, PO status and
-- shortage claims respect it.

BEGIN;

-- -----------------------------------------------------------------------------
-- Purchase orders: cancelled remainder
-- -----------------------------------------------------------------------------
ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS cancelled_quantity NUMERIC(14,3) NOT NULL DEFAULT 0;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_order_items_cancelled_check') THEN
        ALTER TABLE purchase_order_items ADD CONSTRAINT purchase_order_items_cancelled_check
            CHECK (cancelled_quantity >= 0 AND COALESCE(received_quantity, 0) + cancelled_quantity <= quantity);
    END IF;
END;
$$;

-- Still due from the supplier on one PO line.
CREATE OR REPLACE FUNCTION erp_po_item_open(p_item_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT GREATEST(i.quantity - COALESCE(i.received_quantity, 0) - i.cancelled_quantity - erp_po_item_short_claimed(i.id), 0)
      FROM purchase_order_items i WHERE i.id = p_item_id;
$$;

-- erp_refresh_po_status: 20261228000000 + cancelled units count as settled.
CREATE OR REPLACE FUNCTION public.erp_refresh_po_status(p_po_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_status TEXT; v_any BOOLEAN;
BEGIN
    SELECT CASE WHEN bool_and(COALESCE(received_quantity, 0) + cancelled_quantity + erp_po_item_short_claimed(id) >= quantity) THEN 'received' ELSE 'partially_received' END,
           bool_or(COALESCE(received_quantity, 0) > 0)
      INTO v_status, v_any FROM purchase_order_items WHERE purchase_order_id = p_po_id;
    UPDATE purchase_orders SET status = v_status, updated_at = NOW(),
           received_at = CASE WHEN v_status = 'received' THEN COALESCE(received_at, NOW()) ELSE NULL END
     WHERE id = p_po_id AND status IN ('partially_received', 'received') AND v_any;
END;
$function$;

-- erp_receive_purchase_order: live definition (20261228000000) + cancelled units are not due.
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
        -- [20270102] nor are cancelled units
        v_open := v_item.quantity - COALESCE(v_item.received_quantity, 0) - v_item.cancelled_quantity - erp_po_item_short_claimed(v_item.id);
        IF v_qty > v_open THEN
            RAISE EXCEPTION '%: only % left to receive', v_item.description, GREATEST(v_open, 0) USING ERRCODE = '23514';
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
    -- [20261228] received, or claimed short; [20270102] or cancelled
    SELECT CASE WHEN bool_and(COALESCE(received_quantity, 0) + cancelled_quantity + erp_po_item_short_claimed(id) >= quantity) THEN 'received' ELSE 'partially_received' END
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

-- erp_claim_source_entitlement: live definition (20261228000000) + cancelled units cannot be
-- claimed as a shortage (they were never going to be delivered or paid for).
CREATE OR REPLACE FUNCTION public.erp_claim_source_entitlement(p_seller_id uuid, p_source_type text, p_source_id uuid)
 RETURNS TABLE(supplier_id uuid, product_id uuid, description text, units numeric, amount numeric, source_date date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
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
               GREATEST(i.quantity - COALESCE(i.received_quantity, 0) - i.cancelled_quantity, 0)::NUMERIC,
               ROUND(GREATEST(i.quantity - COALESCE(i.received_quantity, 0) - i.cancelled_quantity, 0)
                     * CASE WHEN i.quantity > 0 THEN i.total_amount / i.quantity ELSE 0 END, 2)::NUMERIC,
               po.order_date
          FROM purchase_order_items i JOIN purchase_orders po ON po.id = i.purchase_order_id
         WHERE i.id = p_source_id AND po.seller_id = p_seller_id AND po.status NOT IN ('draft', 'cancelled');
    END IF;
END;
$function$;

-- Cancel everything still due on a purchase order (after a part delivery, or a supplier who
-- cannot supply). Units held by a shortage claim stay with the claim.
CREATE OR REPLACE FUNCTION erp_cancel_po_remainder(p_seller_id UUID, p_po_id UUID, p_reason TEXT, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE v_existing JSONB; v_po purchase_orders; v_item RECORD; v_open NUMERIC; v_total NUMERIC := 0; v_any_received BOOLEAN; v_status TEXT; v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'cancel_po_remainder', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    SELECT * INTO v_po FROM purchase_orders WHERE id = p_po_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order % not found', p_po_id USING ERRCODE = 'P0002'; END IF;
    IF v_po.status NOT IN ('sent', 'partially_received') THEN
        RAISE EXCEPTION 'Only a sent or part-received purchase order has a remainder to cancel (this one is %)', v_po.status USING ERRCODE = '42501';
    END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 3 THEN
        RAISE EXCEPTION 'Say why the rest is cancelled' USING ERRCODE = '22023';
    END IF;
    FOR v_item IN SELECT * FROM purchase_order_items WHERE purchase_order_id = p_po_id ORDER BY sort_order FOR UPDATE LOOP
        v_open := GREATEST(v_item.quantity - COALESCE(v_item.received_quantity, 0) - v_item.cancelled_quantity - erp_po_item_short_claimed(v_item.id), 0);
        IF v_open > 0 THEN
            UPDATE purchase_order_items SET cancelled_quantity = cancelled_quantity + v_open WHERE id = v_item.id;
            v_total := v_total + v_open;
        END IF;
    END LOOP;
    IF v_total = 0 THEN RAISE EXCEPTION 'Nothing is left to cancel on this purchase order' USING ERRCODE = '23514'; END IF;
    SELECT bool_or(COALESCE(received_quantity, 0) > 0) INTO v_any_received FROM purchase_order_items WHERE purchase_order_id = p_po_id;
    v_status := CASE WHEN v_any_received THEN 'received' ELSE 'cancelled' END;
    UPDATE purchase_orders
       SET status = v_status, updated_at = NOW(),
           received_at = CASE WHEN v_status = 'received' THEN COALESCE(received_at, NOW()) ELSE received_at END,
           notes = left(concat_ws(E'\n', NULLIF(notes, ''), 'Rest cancelled ' || to_char(NOW(), 'DD Mon YYYY') || ': ' || btrim(p_reason)), 2000)
     WHERE id = p_po_id;
    v_result := jsonb_build_object('purchase_order_id', p_po_id, 'status', v_status, 'cancelled_quantity', v_total);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'cancel_po_remainder', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS replenishment_policies (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id            UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id           UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id         UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    method               TEXT NOT NULL DEFAULT 'demand' CHECK (method IN ('demand', 'min_max')),
    -- demand: typed daily usage wins over history; history looks back demand_days.
    daily_demand         NUMERIC(14,3) CHECK (daily_demand IS NULL OR daily_demand >= 0),
    demand_days          INT NOT NULL DEFAULT 30 CHECK (demand_days BETWEEN 7 AND 365),
    lead_days            INT NOT NULL DEFAULT 3 CHECK (lead_days BETWEEN 0 AND 365),
    review_days          INT NOT NULL DEFAULT 7 CHECK (review_days BETWEEN 0 AND 365),
    safety_units         NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (safety_units >= 0),
    -- min_max: reorder when usable + inbound is at or below min_level, up to target_level.
    -- demand with no history: target_level (or min_level) is the target.
    min_level            NUMERIC(14,3) CHECK (min_level IS NULL OR min_level >= 0),
    target_level         NUMERIC(14,3) CHECK (target_level IS NULL OR target_level >= 0),
    pack_size            NUMERIC(14,3) NOT NULL DEFAULT 1 CHECK (pack_size > 0),
    min_order_qty        NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (min_order_qty >= 0),
    source_type          TEXT NOT NULL DEFAULT 'supplier' CHECK (source_type IN ('supplier', 'warehouse')),
    supplier_id          UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    source_warehouse_id  UUID REFERENCES warehouses(id) ON DELETE SET NULL,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    notes                TEXT CHECK (notes IS NULL OR length(notes) <= 500),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT replenishment_policies_levels CHECK (min_level IS NULL OR target_level IS NULL OR min_level <= target_level),
    CONSTRAINT replenishment_policies_source CHECK (source_type = 'supplier' OR (source_warehouse_id IS NOT NULL AND source_warehouse_id <> warehouse_id)),
    CONSTRAINT replenishment_policies_min_max CHECK (method <> 'min_max' OR (min_level IS NOT NULL AND target_level IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_replenishment_policies ON replenishment_policies (seller_id, product_id, warehouse_id);

CREATE TABLE IF NOT EXISTS replenishment_proposals (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id            UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    policy_id            UUID REFERENCES replenishment_policies(id) ON DELETE SET NULL,
    product_id           UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id         UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    version              INT NOT NULL DEFAULT 1,
    previous_id          UUID REFERENCES replenishment_proposals(id) ON DELETE SET NULL,
    kind                 TEXT NOT NULL CHECK (kind IN ('purchase', 'transfer')),
    status               TEXT NOT NULL CHECK (status IN ('open', 'needs_input', 'approved', 'snoozed', 'ordered',
                                                         'dismissed', 'superseded', 'resolved')),
    -- inputs
    daily_demand         NUMERIC(14,3),
    demand_source        TEXT NOT NULL CHECK (demand_source IN ('history', 'manual', 'levels', 'none')),
    target               NUMERIC(14,3),
    usable               NUMERIC(14,3) NOT NULL DEFAULT 0,
    inbound              NUMERIC(14,3) NOT NULL DEFAULT 0,
    inbound_late         NUMERIC(14,3) NOT NULL DEFAULT 0,
    shortage             NUMERIC(14,3) NOT NULL DEFAULT 0,
    proposed_quantity    NUMERIC(14,3) NOT NULL DEFAULT 0,
    -- the buyer's edit, if any (used instead of proposed_quantity when ordering)
    final_quantity       NUMERIC(14,3) CHECK (final_quantity IS NULL OR final_quantity > 0),
    supplier_id          UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    source_warehouse_id  UUID REFERENCES warehouses(id) ON DELETE SET NULL,
    source_usable        NUMERIC(14,3),
    reason               TEXT NOT NULL,
    inputs               JSONB NOT NULL DEFAULT '{}'::JSONB,
    -- downstream
    order_type           TEXT CHECK (order_type IN ('purchase_order', 'transfer')),
    order_id             UUID,
    rfq_id               UUID,
    -- lifecycle
    snoozed_until        DATE,
    note                 TEXT CHECK (note IS NULL OR length(note) <= 500),
    closed_reason        TEXT,
    computed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_at          TIMESTAMPTZ,
    approved_by          UUID,
    ordered_at           TIMESTAMPTZ,
    closed_at            TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- One active proposal per product and warehouse.
CREATE UNIQUE INDEX IF NOT EXISTS uq_replenishment_proposals_active ON replenishment_proposals (seller_id, product_id, warehouse_id)
    WHERE status IN ('open', 'needs_input', 'approved', 'snoozed');
CREATE INDEX IF NOT EXISTS idx_replenishment_proposals_seller ON replenishment_proposals (seller_id, status, computed_at DESC);
CREATE INDEX IF NOT EXISTS idx_replenishment_proposals_order ON replenishment_proposals (order_id) WHERE order_id IS NOT NULL;

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['replenishment_policies', 'replenishment_proposals'] LOOP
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

-- -----------------------------------------------------------------------------
-- Inputs
-- -----------------------------------------------------------------------------
-- Units that can be sold or moved now at one warehouse: on hand - held for orders - units in
-- batches that cannot be sold there.
CREATE OR REPLACE FUNCTION erp_replen_usable(p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT GREATEST(
        COALESCE((SELECT s.quantity - COALESCE(s.reserved_quantity, 0) FROM inventory_stock s
                   WHERE s.seller_id = p_seller_id AND s.product_id = p_product_id AND s.warehouse_id = p_warehouse_id), 0)
      - COALESCE((SELECT SUM(b.quantity)
                    FROM products p
                    JOIN inventory_lots l ON l.product_id = p.id
                    JOIN inventory_lot_balances b ON b.lot_id = l.id AND b.warehouse_id = p_warehouse_id
                   WHERE p.id = p_product_id AND p.seller_id = p_seller_id AND p.track_batches
                     AND NOT erp_lot_is_saleable(l.status, l.expiry_date, p.sell_by_days)), 0),
        0);
$$;

-- Sales out of one warehouse over the last p_days (bills and delivered app orders, less
-- returns). known = FALSE when there is no sale in the window and the product has not been
-- stocked there for the whole window: a new item, whose zero is not a forecast.
CREATE OR REPLACE FUNCTION erp_replen_demand(p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_days INT)
RETURNS TABLE (sold NUMERIC, daily NUMERIC, known BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    WITH m AS (
        SELECT COALESCE(SUM(CASE WHEN t.transaction_type = 'out' AND t.reference_type IN ('invoice', 'order') THEN t.quantity
                                 WHEN t.transaction_type = 'in' AND t.reference_type = 'credit_note' THEN -t.quantity
                                 ELSE 0 END), 0) AS net,
               count(*) FILTER (WHERE t.transaction_type = 'out' AND t.reference_type IN ('invoice', 'order')) AS sales
          FROM inventory_transactions t
         WHERE t.seller_id = p_seller_id AND t.product_id = p_product_id AND t.warehouse_id = p_warehouse_id
           AND t.created_at >= NOW() - make_interval(days => p_days)),
    f AS (
        SELECT MIN(t.created_at) AS first_at FROM inventory_transactions t
         WHERE t.seller_id = p_seller_id AND t.product_id = p_product_id AND t.warehouse_id = p_warehouse_id)
    SELECT GREATEST(m.net, 0), ROUND(GREATEST(m.net, 0) / p_days, 3),
           (m.sales > 0 OR (f.first_at IS NOT NULL AND f.first_at < NOW() - make_interval(days => p_days)))
      FROM m, f;
$$;

-- Open purchase quantity for a product into a warehouse: on sent / part-received POs only.
-- in_time = due by p_by (no expected date counts as in time); late = due after it.
CREATE OR REPLACE FUNCTION erp_replen_inbound(p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_by DATE)
RETURNS TABLE (in_time NUMERIC, late NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(SUM(erp_po_item_open(i.id)) FILTER (WHERE po.expected_delivery_date IS NULL OR po.expected_delivery_date <= p_by), 0),
           COALESCE(SUM(erp_po_item_open(i.id)) FILTER (WHERE po.expected_delivery_date > p_by), 0)
      FROM purchase_order_items i JOIN purchase_orders po ON po.id = i.purchase_order_id
     WHERE po.seller_id = p_seller_id AND i.product_id = p_product_id
       AND po.warehouse_id = p_warehouse_id AND po.status IN ('sent', 'partially_received');
$$;

-- Everything a proposal needs, from one policy, as of now. No writes.
CREATE OR REPLACE FUNCTION erp_replen_compute(p_policy_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    pol replenishment_policies; d RECORD; ib RECORD;
    v_daily NUMERIC; v_source TEXT; v_target NUMERIC; v_usable NUMERIC; v_short NUMERIC := 0; v_qty NUMERIC := 0;
    v_src_usable NUMERIC; v_status TEXT := 'open'; v_reason TEXT; v_kind TEXT; v_wname TEXT;
BEGIN
    SELECT * INTO pol FROM replenishment_policies WHERE id = p_policy_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_kind := CASE WHEN pol.source_type = 'warehouse' THEN 'transfer' ELSE 'purchase' END;
    v_usable := erp_replen_usable(pol.seller_id, pol.product_id, pol.warehouse_id);
    SELECT * INTO ib FROM erp_replen_inbound(pol.seller_id, pol.product_id, pol.warehouse_id,
                                             CURRENT_DATE + pol.lead_days + pol.review_days);
    SELECT * INTO d FROM erp_replen_demand(pol.seller_id, pol.product_id, pol.warehouse_id, pol.demand_days);

    IF pol.method = 'min_max' THEN
        v_source := 'levels';
        v_daily := d.daily;
        IF v_usable + ib.in_time <= pol.min_level THEN
            v_target := pol.target_level;
            v_reason := format('At or below the minimum of %s: order up to %s', trim_scale(pol.min_level)::TEXT, trim_scale(pol.target_level)::TEXT);
        ELSE
            v_target := pol.min_level;
            v_reason := format('Above the minimum of %s', trim_scale(pol.min_level)::TEXT);
        END IF;
    ELSIF pol.daily_demand IS NOT NULL THEN
        v_source := 'manual';
        v_daily := pol.daily_demand;
        v_target := ROUND(v_daily * (pol.lead_days + pol.review_days) + pol.safety_units, 3);
        v_reason := format('%s a day (typed) x %s days + %s safety', trim_scale(v_daily)::TEXT, (pol.lead_days + pol.review_days)::TEXT, trim_scale(pol.safety_units)::TEXT);
    ELSIF d.known THEN
        v_source := 'history';
        v_daily := d.daily;
        v_target := ROUND(v_daily * (pol.lead_days + pol.review_days) + pol.safety_units, 3);
        v_reason := format('Sold %s in %s days = %s a day, x %s days + %s safety', trim_scale(d.sold)::TEXT, pol.demand_days::TEXT, trim_scale(v_daily)::TEXT,
                           (pol.lead_days + pol.review_days)::TEXT, trim_scale(pol.safety_units)::TEXT);
    ELSIF COALESCE(pol.target_level, pol.min_level) IS NOT NULL THEN
        -- No history yet: the configured level, never an invented forecast.
        v_source := 'levels';
        v_daily := NULL;
        v_target := COALESCE(pol.target_level, pol.min_level);
        v_reason := format('No sales history yet: using the configured level of %s', trim_scale(v_target)::TEXT);
    ELSE
        v_source := 'none';
        v_daily := NULL;
        v_target := NULL;
        v_status := 'needs_input';
        v_reason := 'No sales history yet. Enter the expected daily usage or a minimum level.';
    END IF;

    IF v_target IS NOT NULL THEN
        v_short := ROUND(v_target - v_usable - ib.in_time, 3);
        IF v_short > 0 AND (pol.method <> 'min_max' OR v_usable + ib.in_time <= pol.min_level) THEN
            v_qty := CEIL(GREATEST(v_short, pol.min_order_qty) / pol.pack_size) * pol.pack_size;
        ELSE
            v_short := GREATEST(v_short, 0);
            IF pol.method = 'min_max' THEN v_short := 0; END IF;
        END IF;
    END IF;

    IF v_kind = 'transfer' AND v_qty > 0 THEN
        -- Only usable stock at the source can move.
        v_src_usable := erp_replen_usable(pol.seller_id, pol.product_id, pol.source_warehouse_id);
        SELECT name INTO v_wname FROM warehouses WHERE id = pol.source_warehouse_id;
        IF v_src_usable <= 0 THEN
            v_status := 'needs_input';
            v_reason := v_reason || format('. %s has no usable stock to transfer: order from a supplier instead.', COALESCE(v_wname, 'The source warehouse'));
            v_qty := 0;
        ELSIF v_src_usable < v_qty THEN
            v_reason := v_reason || format('. %s has only %s usable: transfer %s, %s still short.', COALESCE(v_wname, 'The source warehouse'),
                                           trim_scale(v_src_usable)::TEXT, trim_scale(v_src_usable)::TEXT, trim_scale(v_qty - v_src_usable)::TEXT);
            v_qty := v_src_usable;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'policy_id', pol.id, 'seller_id', pol.seller_id, 'product_id', pol.product_id, 'warehouse_id', pol.warehouse_id,
        'kind', v_kind, 'status', v_status, 'daily_demand', v_daily, 'demand_source', v_source,
        'sold', d.sold, 'demand_days', pol.demand_days, 'lead_days', pol.lead_days, 'review_days', pol.review_days,
        'safety_units', pol.safety_units, 'pack_size', pol.pack_size, 'min_order_qty', pol.min_order_qty,
        'min_level', pol.min_level, 'target_level', pol.target_level,
        'target', v_target, 'usable', v_usable, 'inbound', ib.in_time, 'inbound_late', ib.late,
        'shortage', GREATEST(v_short, 0), 'proposed_quantity', v_qty,
        'supplier_id', pol.supplier_id, 'source_warehouse_id', pol.source_warehouse_id, 'source_usable', v_src_usable,
        'reason', v_reason);
END;
$$;

-- -----------------------------------------------------------------------------
-- Policies
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_replenishment_policy(p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_settings JSONB)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s JSONB := COALESCE(p_settings, '{}'::JSONB); v_id UUID; v_wh UUID; v_src TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('products', p_product_id, p_seller_id, 'Product');
    v_wh := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));
    PERFORM erp_require_same_seller('warehouses', v_wh, p_seller_id, 'Warehouse');
    v_src := COALESCE(NULLIF(s->>'source_type', ''), 'supplier');
    IF NULLIF(s->>'supplier_id', '') IS NOT NULL THEN
        PERFORM erp_require_same_seller('suppliers', (s->>'supplier_id')::UUID, p_seller_id, 'Supplier');
    END IF;
    IF NULLIF(s->>'source_warehouse_id', '') IS NOT NULL THEN
        PERFORM erp_require_same_seller('warehouses', (s->>'source_warehouse_id')::UUID, p_seller_id, 'Source warehouse');
    END IF;
    IF v_src = 'warehouse' AND (NULLIF(s->>'source_warehouse_id', '') IS NULL OR (s->>'source_warehouse_id')::UUID = v_wh) THEN
        RAISE EXCEPTION 'Choose another warehouse to transfer from' USING ERRCODE = '22023';
    END IF;
    IF COALESCE(s->>'method', 'demand') = 'min_max' AND (NULLIF(s->>'min_level', '') IS NULL OR NULLIF(s->>'target_level', '') IS NULL) THEN
        RAISE EXCEPTION 'A fixed plan needs a minimum and a target level' USING ERRCODE = '22023';
    END IF;
    IF NULLIF(s->>'min_level', '') IS NOT NULL AND NULLIF(s->>'target_level', '') IS NOT NULL
       AND (s->>'min_level')::NUMERIC > (s->>'target_level')::NUMERIC THEN
        RAISE EXCEPTION 'The target level cannot be below the minimum' USING ERRCODE = '22023';
    END IF;
    INSERT INTO replenishment_policies AS rp (seller_id, product_id, warehouse_id, method, daily_demand, demand_days, lead_days, review_days,
                                        safety_units, min_level, target_level, pack_size, min_order_qty, source_type, supplier_id,
                                        source_warehouse_id, is_active, notes)
    VALUES (p_seller_id, p_product_id, v_wh,
            COALESCE(NULLIF(s->>'method', ''), 'demand'),
            NULLIF(s->>'daily_demand', '')::NUMERIC,
            COALESCE(NULLIF(s->>'demand_days', '')::INT, 30),
            COALESCE(NULLIF(s->>'lead_days', '')::INT, 3),
            COALESCE(NULLIF(s->>'review_days', '')::INT, 7),
            COALESCE(NULLIF(s->>'safety_units', '')::NUMERIC, 0),
            NULLIF(s->>'min_level', '')::NUMERIC,
            NULLIF(s->>'target_level', '')::NUMERIC,
            COALESCE(NULLIF(s->>'pack_size', '')::NUMERIC, 1),
            COALESCE(NULLIF(s->>'min_order_qty', '')::NUMERIC, 0),
            v_src,
            NULLIF(s->>'supplier_id', '')::UUID,
            CASE WHEN v_src = 'warehouse' THEN NULLIF(s->>'source_warehouse_id', '')::UUID END,
            COALESCE((s->>'is_active')::BOOLEAN, TRUE),
            left(NULLIF(btrim(COALESCE(s->>'notes', '')), ''), 500))
    ON CONFLICT (seller_id, product_id, warehouse_id) DO UPDATE SET
        method = EXCLUDED.method, daily_demand = EXCLUDED.daily_demand, demand_days = EXCLUDED.demand_days,
        lead_days = EXCLUDED.lead_days, review_days = EXCLUDED.review_days, safety_units = EXCLUDED.safety_units,
        min_level = EXCLUDED.min_level, target_level = EXCLUDED.target_level, pack_size = EXCLUDED.pack_size,
        min_order_qty = EXCLUDED.min_order_qty, source_type = EXCLUDED.source_type, supplier_id = EXCLUDED.supplier_id,
        source_warehouse_id = EXCLUDED.source_warehouse_id, is_active = EXCLUDED.is_active, notes = EXCLUDED.notes,
        updated_at = NOW()
    RETURNING id INTO v_id;
    -- A changed policy makes the current suggestion stale: work it out again now.
    PERFORM erp_replen_refresh(v_id);
    RETURN jsonb_build_object('policy_id', v_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- Proposals
-- -----------------------------------------------------------------------------
-- Bring the active proposal of one policy up to date. Returns what happened:
--   created / updated (new version) / unchanged / resolved (no longer needed) /
--   waiting (snoozed, or a draft PO from an earlier proposal not sent yet) / inactive.
-- Locks the policy, so two refreshes (or a refresh and an approval) cannot interleave.
CREATE OR REPLACE FUNCTION erp_replen_refresh(p_policy_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE pol replenishment_policies; c JSONB; cur replenishment_proposals; v_id UUID; v_po TEXT; v_needed BOOLEAN; v_same BOOLEAN;
BEGIN
    SELECT * INTO pol FROM replenishment_policies WHERE id = p_policy_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('result', 'missing'); END IF;
    SELECT * INTO cur FROM replenishment_proposals
     WHERE seller_id = pol.seller_id AND product_id = pol.product_id AND warehouse_id = pol.warehouse_id
       AND status IN ('open', 'needs_input', 'approved', 'snoozed')
     FOR UPDATE;
    IF NOT pol.is_active THEN
        IF cur.id IS NOT NULL THEN
            UPDATE replenishment_proposals SET status = 'resolved', closed_reason = 'Replenishment turned off for this product',
                   closed_at = NOW(), updated_at = NOW() WHERE id = cur.id;
        END IF;
        RETURN jsonb_build_object('result', 'inactive');
    END IF;
    IF cur.id IS NOT NULL AND cur.status = 'snoozed' AND cur.snoozed_until >= CURRENT_DATE THEN
        RETURN jsonb_build_object('result', 'waiting', 'proposal_id', cur.id, 'why', 'Snoozed until ' || to_char(cur.snoozed_until, 'DD Mon YYYY'));
    END IF;
    -- An earlier proposal became a draft PO that is not sent yet: that order is the answer,
    -- and a second suggestion would order twice. (Once sent it counts as inbound.)
    SELECT po.po_number INTO v_po FROM replenishment_proposals p JOIN purchase_orders po ON po.id = p.order_id
     WHERE p.seller_id = pol.seller_id AND p.product_id = pol.product_id AND p.warehouse_id = pol.warehouse_id
       AND p.status = 'ordered' AND p.order_type = 'purchase_order' AND po.status = 'draft'
     LIMIT 1;
    IF v_po IS NOT NULL THEN
        IF cur.id IS NOT NULL THEN
            UPDATE replenishment_proposals SET status = 'resolved', closed_reason = 'Already on draft purchase order ' || v_po,
                   closed_at = NOW(), updated_at = NOW() WHERE id = cur.id;
        END IF;
        RETURN jsonb_build_object('result', 'waiting', 'why', 'On draft purchase order ' || v_po || ': send it to count it as inbound');
    END IF;

    c := erp_replen_compute(pol.id);
    v_needed := (c->>'status') = 'needs_input' OR (c->>'proposed_quantity')::NUMERIC > 0;

    IF cur.id IS NOT NULL THEN
        IF NOT v_needed THEN
            UPDATE replenishment_proposals
               SET status = 'resolved', closed_at = NOW(), updated_at = NOW(),
                   closed_reason = format('No longer needed: usable %s + inbound %s covers the target of %s',
                                          trim_scale((c->>'usable')::NUMERIC), trim_scale((c->>'inbound')::NUMERIC),
                                          COALESCE(trim_scale((c->>'target')::NUMERIC)::TEXT, '—'))
             WHERE id = cur.id;
            RETURN jsonb_build_object('result', 'resolved', 'proposal_id', cur.id, 'computed', c);
        END IF;
        -- A snooze that ran out: back to what the numbers say.
        IF cur.status = 'snoozed' THEN
            cur.status := CASE WHEN (c->>'status') = 'needs_input' AND cur.final_quantity IS NOT NULL THEN 'open' ELSE c->>'status' END;
            UPDATE replenishment_proposals SET status = cur.status, snoozed_until = NULL, updated_at = NOW() WHERE id = cur.id;
        END IF;
        v_same := cur.proposed_quantity = (c->>'proposed_quantity')::NUMERIC AND cur.kind = (c->>'kind')
              AND cur.usable = (c->>'usable')::NUMERIC AND cur.inbound = (c->>'inbound')::NUMERIC
              AND cur.target IS NOT DISTINCT FROM (c->>'target')::NUMERIC
              AND cur.supplier_id IS NOT DISTINCT FROM (c->>'supplier_id')::UUID
              AND cur.source_warehouse_id IS NOT DISTINCT FROM (c->>'source_warehouse_id')::UUID
              AND (cur.status = (c->>'status')
                   OR (cur.status = 'approved' AND (c->>'status') = 'open')
                   -- the buyer answered "needs input" with a quantity
                   OR ((c->>'status') = 'needs_input' AND cur.final_quantity IS NOT NULL AND cur.status IN ('open', 'approved')));
        IF v_same THEN
            UPDATE replenishment_proposals SET computed_at = NOW(), inputs = c, updated_at = NOW() WHERE id = cur.id;
            RETURN jsonb_build_object('result', 'unchanged', 'proposal_id', cur.id, 'computed', c);
        END IF;
        -- Something changed: keep the old version for the record.
        UPDATE replenishment_proposals
           SET status = 'superseded', closed_at = NOW(), updated_at = NOW(),
               closed_reason = format('Recalculated: now %s (was %s); usable %s, inbound %s',
                                      trim_scale((c->>'proposed_quantity')::NUMERIC), trim_scale(cur.proposed_quantity),
                                      trim_scale((c->>'usable')::NUMERIC), trim_scale((c->>'inbound')::NUMERIC))
         WHERE id = cur.id;
    ELSIF NOT v_needed THEN
        RETURN jsonb_build_object('result', 'none', 'computed', c);
    END IF;

    INSERT INTO replenishment_proposals (seller_id, policy_id, product_id, warehouse_id, version, previous_id, kind, status,
        daily_demand, demand_source, target, usable, inbound, inbound_late, shortage, proposed_quantity,
        final_quantity, supplier_id, source_warehouse_id, source_usable, reason, inputs, note)
    VALUES (pol.seller_id, pol.id, pol.product_id, pol.warehouse_id, COALESCE(cur.version, 0) + 1, cur.id, c->>'kind',
        CASE WHEN (c->>'status') = 'needs_input' AND cur.kind = (c->>'kind') AND cur.final_quantity IS NOT NULL THEN 'open' ELSE c->>'status' END,
        (c->>'daily_demand')::NUMERIC, c->>'demand_source', (c->>'target')::NUMERIC, (c->>'usable')::NUMERIC,
        (c->>'inbound')::NUMERIC, (c->>'inbound_late')::NUMERIC, (c->>'shortage')::NUMERIC, (c->>'proposed_quantity')::NUMERIC,
        -- A buyer's edit survives a recalculation only while the source and kind stay the same.
        CASE WHEN cur.kind = (c->>'kind') THEN cur.final_quantity END,
        (c->>'supplier_id')::UUID, (c->>'source_warehouse_id')::UUID, (c->>'source_usable')::NUMERIC, c->>'reason', c, cur.note)
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('result', CASE WHEN cur.id IS NULL THEN 'created' ELSE 'updated' END, 'proposal_id', v_id,
                              'previous_id', cur.id, 'computed', c);
END;
$$;

-- Work out every active policy (optionally one warehouse). Returns counts and the details.
CREATE OR REPLACE FUNCTION erp_run_replenishment(p_seller_id UUID, p_warehouse_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE pol RECORD; r JSONB; v_counts JSONB := '{}'::JSONB; v_details JSONB := '[]'::JSONB; v_key TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    FOR pol IN SELECT id, product_id FROM replenishment_policies
                WHERE seller_id = p_seller_id AND (p_warehouse_id IS NULL OR warehouse_id = p_warehouse_id)
                ORDER BY created_at LOOP
        r := erp_replen_refresh(pol.id);
        v_key := r->>'result';
        v_counts := v_counts || jsonb_build_object(v_key, COALESCE((v_counts->>v_key)::INT, 0) + 1);
        IF v_key IN ('resolved', 'waiting') THEN
            v_details := v_details || jsonb_build_array(jsonb_build_object('product_id', pol.product_id, 'result', v_key,
                                                                           'why', COALESCE(r->>'why', (SELECT closed_reason FROM replenishment_proposals WHERE id = (r->>'proposal_id')::UUID))));
        END IF;
    END LOOP;
    RETURN jsonb_build_object('counts', v_counts, 'details', v_details);
END;
$$;

-- The buyer changes the quantity (whole packs not enforced: the buyer decides), adds a note.
CREATE OR REPLACE FUNCTION erp_edit_replenishment(p_seller_id UUID, p_proposal_id UUID, p_quantity NUMERIC, p_note TEXT DEFAULT NULL,
                                                  p_supplier_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE p replenishment_proposals;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO p FROM replenishment_proposals WHERE id = p_proposal_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Proposal % not found', p_proposal_id USING ERRCODE = 'P0002'; END IF;
    IF p.status NOT IN ('open', 'needs_input', 'approved') THEN
        RAISE EXCEPTION 'REPLEN_CLOSED: this suggestion is % and cannot be changed', p.status USING ERRCODE = '42501';
    END IF;
    IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Enter a quantity above zero' USING ERRCODE = '22023'; END IF;
    IF p.kind = 'transfer' AND p_quantity > COALESCE(erp_replen_usable(p_seller_id, p.product_id, p.source_warehouse_id), 0) THEN
        RAISE EXCEPTION 'REPLEN_SOURCE_SHORT: the source warehouse has only % usable', trim_scale(erp_replen_usable(p_seller_id, p.product_id, p.source_warehouse_id))
            USING ERRCODE = '23514';
    END IF;
    IF p_supplier_id IS NOT NULL THEN
        IF p.kind <> 'purchase' THEN RAISE EXCEPTION 'A transfer has no supplier' USING ERRCODE = '22023'; END IF;
        PERFORM erp_require_same_seller('suppliers', p_supplier_id, p_seller_id, 'Supplier');
        -- The supplier chosen here becomes the plan's preferred supplier.
        UPDATE replenishment_policies SET supplier_id = p_supplier_id, updated_at = NOW() WHERE id = p.policy_id;
    END IF;
    -- An edit after approval needs approving again.
    UPDATE replenishment_proposals
       SET final_quantity = ROUND(p_quantity, 3), note = COALESCE(left(NULLIF(btrim(COALESCE(p_note, '')), ''), 500), note),
           supplier_id = CASE WHEN kind = 'purchase' THEN COALESCE(p_supplier_id, supplier_id) ELSE supplier_id END,
           status = CASE WHEN status = 'needs_input' THEN 'open' WHEN status = 'approved' THEN 'open' ELSE status END,
           approved_at = NULL, approved_by = NULL, updated_at = NOW()
     WHERE id = p.id;
    RETURN jsonb_build_object('proposal_id', p.id, 'final_quantity', ROUND(p_quantity, 3));
END;
$$;

CREATE OR REPLACE FUNCTION erp_snooze_replenishment(p_seller_id UUID, p_proposal_id UUID, p_until DATE, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE p replenishment_proposals;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO p FROM replenishment_proposals WHERE id = p_proposal_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Proposal % not found', p_proposal_id USING ERRCODE = 'P0002'; END IF;
    IF p.status NOT IN ('open', 'needs_input', 'approved', 'snoozed') THEN
        RAISE EXCEPTION 'REPLEN_CLOSED: this suggestion is % and cannot be snoozed', p.status USING ERRCODE = '42501';
    END IF;
    IF p_until IS NULL OR p_until <= CURRENT_DATE OR p_until > CURRENT_DATE + 90 THEN
        RAISE EXCEPTION 'Snooze until a date in the next 90 days' USING ERRCODE = '22023';
    END IF;
    UPDATE replenishment_proposals SET status = 'snoozed', snoozed_until = p_until, approved_at = NULL, approved_by = NULL,
           note = COALESCE(left(NULLIF(btrim(COALESCE(p_note, '')), ''), 500), note), updated_at = NOW()
     WHERE id = p.id;
    RETURN jsonb_build_object('proposal_id', p.id, 'snoozed_until', p_until);
END;
$$;

CREATE OR REPLACE FUNCTION erp_dismiss_replenishment(p_seller_id UUID, p_proposal_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE p replenishment_proposals;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO p FROM replenishment_proposals WHERE id = p_proposal_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Proposal % not found', p_proposal_id USING ERRCODE = 'P0002'; END IF;
    IF p.status NOT IN ('open', 'needs_input', 'approved', 'snoozed') THEN
        RAISE EXCEPTION 'REPLEN_CLOSED: this suggestion is already %', p.status USING ERRCODE = '42501';
    END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'Say why it is not needed' USING ERRCODE = '22023'; END IF;
    UPDATE replenishment_proposals SET status = 'dismissed', closed_reason = 'Dismissed: ' || left(btrim(p_reason), 300),
           closed_at = NOW(), updated_at = NOW() WHERE id = p.id;
    RETURN jsonb_build_object('proposal_id', p.id, 'status', 'dismissed');
END;
$$;

-- Approve suggestions. Each is worked out again under the policy lock first: if the numbers
-- moved, the new version is returned for review instead of being approved; if it is no
-- longer needed it is closed with the reason. Approving an approved or ordered one again
-- changes nothing.
CREATE OR REPLACE FUNCTION erp_approve_replenishment(p_seller_id UUID, p_proposal_ids UUID[])
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_pid UUID; p replenishment_proposals; r JSONB; v_out JSONB := '[]'::JSONB; v_now replenishment_proposals;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_proposal_ids IS NULL OR cardinality(p_proposal_ids) = 0 THEN RAISE EXCEPTION 'Choose what to approve' USING ERRCODE = '22023'; END IF;
    FOREACH v_pid IN ARRAY p_proposal_ids LOOP
        SELECT * INTO p FROM replenishment_proposals WHERE id = v_pid AND seller_id = p_seller_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Proposal % not found', v_pid USING ERRCODE = 'P0002'; END IF;
        IF p.status IN ('approved', 'ordered') THEN
            v_out := v_out || jsonb_build_array(jsonb_build_object('proposal_id', p.id, 'result', p.status, 'order_id', p.order_id));
            CONTINUE;
        END IF;
        IF p.status NOT IN ('open', 'needs_input', 'snoozed') THEN
            v_out := v_out || jsonb_build_array(jsonb_build_object('proposal_id', p.id, 'result', 'closed', 'why', COALESCE(p.closed_reason, p.status)));
            CONTINUE;
        END IF;
        IF p.policy_id IS NULL THEN RAISE EXCEPTION 'The plan for this product was removed' USING ERRCODE = 'P0002'; END IF;
        -- A snoozed one is being approved on purpose: wake it so the refresh looks at it.
        IF p.status = 'snoozed' THEN
            UPDATE replenishment_proposals SET status = 'open', snoozed_until = NULL WHERE id = p.id;
        END IF;
        r := erp_replen_refresh(p.policy_id);
        IF r->>'result' IN ('resolved', 'none', 'inactive', 'waiting') THEN
            v_out := v_out || jsonb_build_array(jsonb_build_object('proposal_id', p.id, 'result', 'not_needed',
                     'why', COALESCE(r->>'why', (SELECT closed_reason FROM replenishment_proposals WHERE id = p.id))));
            CONTINUE;
        END IF;
        IF r->>'result' = 'updated' THEN
            v_out := v_out || jsonb_build_array(jsonb_build_object('proposal_id', p.id, 'result', 'changed', 'new_proposal_id', r->>'proposal_id',
                     'why', (SELECT closed_reason FROM replenishment_proposals WHERE id = p.id)));
            CONTINUE;
        END IF;
        SELECT * INTO v_now FROM replenishment_proposals WHERE id = p.id FOR UPDATE;
        IF v_now.status = 'needs_input' AND v_now.final_quantity IS NULL THEN
            v_out := v_out || jsonb_build_array(jsonb_build_object('proposal_id', p.id, 'result', 'needs_input', 'why', v_now.reason));
            CONTINUE;
        END IF;
        UPDATE replenishment_proposals SET status = 'approved', approved_at = NOW(), approved_by = auth.uid(), updated_at = NOW()
         WHERE id = p.id;
        v_out := v_out || jsonb_build_array(jsonb_build_object('proposal_id', p.id, 'result', 'approved',
                 'quantity', COALESCE(v_now.final_quantity, v_now.proposed_quantity)));
    END LOOP;
    RETURN jsonb_build_object('results', v_out);
END;
$$;

-- Turn approved suggestions into orders: one DRAFT purchase order per supplier and warehouse,
-- or a stock transfer from usable source stock. Repeating it returns the same orders.
CREATE OR REPLACE FUNCTION erp_order_replenishment(p_seller_id UUID, p_proposal_ids UUID[], p_request_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB; v_pid UUID; p replenishment_proposals; g RECORD; v_lines JSONB; v_po JSONB; v_po_id UUID;
    v_orders JSONB := '[]'::JSONB; v_src NUMERIC; v_tr JSONB; v_qty NUMERIC; v_lead INT; v_result JSONB; v_name TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NULL THEN RAISE EXCEPTION 'p_request_id is required' USING ERRCODE = '22023'; END IF;
    v_existing := erp_lookup_operation(p_seller_id, 'order_replenishment', p_request_id);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    IF p_proposal_ids IS NULL OR cardinality(p_proposal_ids) = 0 THEN RAISE EXCEPTION 'Choose what to order' USING ERRCODE = '22023'; END IF;

    -- Lock in a fixed order, check every one before ordering anything.
    FOR p IN SELECT * FROM replenishment_proposals WHERE id = ANY (p_proposal_ids) AND seller_id = p_seller_id ORDER BY id FOR UPDATE LOOP
        IF p.status = 'ordered' THEN
            v_orders := v_orders || jsonb_build_array(jsonb_build_object('proposal_id', p.id, 'order_type', p.order_type, 'order_id', p.order_id, 'already', TRUE));
        ELSIF p.status <> 'approved' THEN
            SELECT name INTO v_name FROM products WHERE id = p.product_id;
            RAISE EXCEPTION 'REPLEN_NOT_APPROVED: approve % first (it is %)', COALESCE(v_name, 'the suggestion'), p.status USING ERRCODE = '42501';
        ELSIF p.kind = 'purchase' AND p.supplier_id IS NULL THEN
            SELECT name INTO v_name FROM products WHERE id = p.product_id;
            RAISE EXCEPTION 'REPLEN_NO_SUPPLIER: choose a supplier for %', COALESCE(v_name, 'the product') USING ERRCODE = '22023';
        END IF;
    END LOOP;
    IF (SELECT count(*) FROM replenishment_proposals WHERE id = ANY (p_proposal_ids) AND seller_id = p_seller_id) <> cardinality(p_proposal_ids) THEN
        RAISE EXCEPTION 'Proposal not found' USING ERRCODE = 'P0002';
    END IF;

    -- Purchases: grouped by supplier and warehouse.
    FOR g IN SELECT supplier_id, warehouse_id, array_agg(id ORDER BY id) ids
               FROM replenishment_proposals
              WHERE id = ANY (p_proposal_ids) AND status = 'approved' AND kind = 'purchase'
              GROUP BY supplier_id, warehouse_id LOOP
        SELECT jsonb_agg(jsonb_build_object(
                   'product_id', pr.product_id, 'description', pd.name, 'unit', pd.unit,
                   'quantity', COALESCE(pr.final_quantity, pr.proposed_quantity),
                   -- The last rate paid to this supplier, else to anyone, else the average cost.
                   'unit_price', COALESCE(
                        (SELECT i.unit_price FROM purchase_order_items i JOIN purchase_orders po ON po.id = i.purchase_order_id
                          WHERE po.seller_id = p_seller_id AND po.supplier_id = g.supplier_id AND i.product_id = pr.product_id AND po.status <> 'cancelled'
                          ORDER BY po.order_date DESC, po.created_at DESC LIMIT 1),
                        (SELECT i.unit_price FROM purchase_order_items i JOIN purchase_orders po ON po.id = i.purchase_order_id
                          WHERE po.seller_id = p_seller_id AND i.product_id = pr.product_id AND po.status <> 'cancelled'
                          ORDER BY po.order_date DESC, po.created_at DESC LIMIT 1),
                        (SELECT s.average_cost FROM inventory_stock s WHERE s.seller_id = p_seller_id AND s.product_id = pr.product_id AND s.warehouse_id = pr.warehouse_id),
                        0),
                   'tax_rate', pd.tax_rate) ORDER BY pd.name),
               MAX(pol.lead_days)
          INTO v_lines, v_lead
          FROM replenishment_proposals pr JOIN products pd ON pd.id = pr.product_id
          LEFT JOIN replenishment_policies pol ON pol.id = pr.policy_id
         WHERE pr.id = ANY (g.ids);
        v_po := erp_save_purchase_order(p_seller_id, v_lines, NULL, g.supplier_id, g.warehouse_id, CURRENT_DATE,
                                        CURRENT_DATE + COALESCE(v_lead, 0), 'Created from replenishment suggestions',
                                        NULL, auth.uid(), p_request_id || ':po:' || g.supplier_id::TEXT || ':' || g.warehouse_id::TEXT);
        v_po_id := (v_po->>'purchase_order_id')::UUID;
        UPDATE replenishment_proposals SET status = 'ordered', order_type = 'purchase_order', order_id = v_po_id,
               ordered_at = NOW(), updated_at = NOW()
         WHERE id = ANY (g.ids);
        v_orders := v_orders || jsonb_build_array(jsonb_build_object('order_type', 'purchase_order', 'order_id', v_po_id,
                                                                     'po_number', v_po->>'po_number', 'proposal_ids', to_jsonb(g.ids)));
    END LOOP;

    -- Transfers: only usable stock at the source, checked again under the stock lock.
    FOR p IN SELECT * FROM replenishment_proposals WHERE id = ANY (p_proposal_ids) AND status = 'approved' AND kind = 'transfer' ORDER BY id LOOP
        PERFORM 1 FROM inventory_stock WHERE seller_id = p_seller_id AND product_id = p.product_id AND warehouse_id = p.source_warehouse_id FOR UPDATE;
        v_qty := COALESCE(p.final_quantity, p.proposed_quantity);
        v_src := erp_replen_usable(p_seller_id, p.product_id, p.source_warehouse_id);
        IF v_src < v_qty THEN
            SELECT name INTO v_name FROM products WHERE id = p.product_id;
            RAISE EXCEPTION 'REPLEN_SOURCE_SHORT: % has only % usable at the source now (needs %). Run the suggestions again.',
                COALESCE(v_name, 'The product'), trim_scale(v_src), trim_scale(v_qty) USING ERRCODE = '23514';
        END IF;
        v_tr := erp_transfer_stock(p_seller_id, p.product_id, p.source_warehouse_id, p.warehouse_id, v_qty, auth.uid(), NULL, NULL,
                                   'Replenishment transfer');
        UPDATE replenishment_proposals SET status = 'ordered', order_type = 'transfer', order_id = (v_tr->>'reference_id')::UUID,
               ordered_at = NOW(), updated_at = NOW()
         WHERE id = p.id;
        v_orders := v_orders || jsonb_build_array(jsonb_build_object('order_type', 'transfer', 'order_id', v_tr->>'reference_id',
                                                                     'proposal_ids', jsonb_build_array(p.id), 'quantity', v_qty));
    END LOOP;

    v_result := jsonb_build_object('orders', v_orders);
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
    VALUES (p_seller_id, 'order_replenishment', p_request_id, v_result)
    ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$$;

-- Note that a quote was requested for these suggestions (the RFQ is made by the RFQ screen).
CREATE OR REPLACE FUNCTION erp_link_replenishment_rfq(p_seller_id UUID, p_proposal_ids UUID[], p_rfq_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_n INT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM 1 FROM rfqs WHERE id = p_rfq_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Request for quotation % not found', p_rfq_id USING ERRCODE = 'P0002'; END IF;
    UPDATE replenishment_proposals SET rfq_id = p_rfq_id, updated_at = NOW()
     WHERE id = ANY (p_proposal_ids) AND seller_id = p_seller_id AND status IN ('open', 'needs_input', 'approved', 'snoozed');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    RETURN jsonb_build_object('linked', v_n);
END;
$$;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    -- Internal helpers: service only.
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_po_item_open(uuid)',
        'erp_replen_usable(uuid, uuid, uuid)',
        'erp_replen_demand(uuid, uuid, uuid, integer)',
        'erp_replen_inbound(uuid, uuid, uuid, date)',
        'erp_replen_compute(uuid)',
        'erp_replen_refresh(uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_cancel_po_remainder(uuid, uuid, text, text)',
        'erp_save_replenishment_policy(uuid, uuid, uuid, jsonb)',
        'erp_run_replenishment(uuid, uuid)',
        'erp_edit_replenishment(uuid, uuid, numeric, text, uuid)',
        'erp_snooze_replenishment(uuid, uuid, date, text)',
        'erp_dismiss_replenishment(uuid, uuid, text)',
        'erp_approve_replenishment(uuid, uuid[])',
        'erp_order_replenishment(uuid, uuid[], text)',
        'erp_link_replenishment_rfq(uuid, uuid[], uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
