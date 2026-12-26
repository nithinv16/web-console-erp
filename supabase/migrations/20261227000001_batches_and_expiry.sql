-- Batch (lot) inventory with expiry: receive into batches, sell earliest expiry first,
-- block expired / recalled / quarantined stock, return to the batch it was sold from,
-- recall and trace.
--
-- Per product, opt in (products.track_batches). Nothing changes for other products.
--
-- MODEL
--   inventory_lots           one row per product + batch number (lot_number '' = stock
--                            whose batch is not known yet: opening stock, stock added by
--                            the app or admin, offline adjustments). Expiry, MFG date, MRP,
--                            status (active | quarantined | recalled).
--   inventory_lot_balances   units of a lot in a warehouse (never below 0).
--   inventory_lot_movements  how each stock movement (inventory_transactions) split
--                            across lots, so a sale, a return and a recall can be traced.
--   For a tracked product the lot balances in a warehouse always add up to
--   inventory_stock.quantity there.
--
-- HOW MOVEMENTS ARE SPLIT (AFTER INSERT trigger on inventory_transactions; every stock
-- change already goes through erp_stock_movement_core, which records batch_number and
-- expiry_date on the movement):
--   in   with a batch number   -> that batch (created on first receipt; a different
--                                 expiry for an existing batch is refused)
--   in   transfer              -> the same batches the transfer took out of the source
--   in   credit note (return)  -> the batches the original bill took, not yet returned;
--                                 a line may name one of them (erp_create_credit_note
--                                 line batch_number); any other batch is refused
--                                 (LOT_NOT_ON_BILL)
--   in   anything else         -> the "batch not known" lot
--   out  with a batch number   -> that batch only
--   out  sales bill            -> earliest expiry first, only SALEABLE batches (active,
--                                 not expired, at least sell_by_days left); refused with
--                                 LOT_UNSALEABLE when saleable batches are short
--   out  app order delivery,   -> saleable first, then any (never refused: the goods
--        offline bill              already left)
--   out  anything else         -> earliest expiry first from any batch (write-offs,
--                                 counts, transfers)
-- Units in unsaleable batches are not offered for sale: erp_rollup_product_stock now
-- leaves them out of products.stock_available, so the app and the console do not
-- show them as available.
--
-- A daily pg_cron job (erp_run_lot_expiry_alerts, 00:05 IST) re-rolls availability as
-- batches pass their sell-by date and raises 90 / 60 / 30 / 7-day and expired alerts
-- once per batch per stage, as one notification per seller.
--
-- Depends on: 20261224000000 (erp_stock_movement_core), 20261223000000 (rollup),
-- 20261225000001 (erp_create_invoice), 20261204000000 (erp_receive_purchase_order),
-- 20261031000002 (erp_create_credit_note).

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
ALTER TABLE products ADD COLUMN IF NOT EXISTS track_batches BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS sell_by_days INT;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_sell_by_days_check') THEN
        ALTER TABLE products ADD CONSTRAINT products_sell_by_days_check CHECK (sell_by_days IS NULL OR sell_by_days BETWEEN 0 AND 3650);
    END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS inventory_lots (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id     UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    lot_number     TEXT NOT NULL DEFAULT '' CHECK (length(lot_number) <= 60),
    mfg_date       DATE,
    expiry_date    DATE,
    mrp            NUMERIC(14,2) CHECK (mrp IS NULL OR mrp >= 0),
    status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'quarantined', 'recalled')),
    status_reason  TEXT,
    supplier_id    UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    received_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT inventory_lots_unique UNIQUE (product_id, lot_number),
    CONSTRAINT inventory_lots_dates CHECK (mfg_date IS NULL OR expiry_date IS NULL OR mfg_date <= expiry_date)
);
CREATE INDEX IF NOT EXISTS idx_inventory_lots_seller_expiry ON inventory_lots (seller_id, expiry_date);

CREATE TABLE IF NOT EXISTS inventory_lot_balances (
    lot_id        UUID NOT NULL REFERENCES inventory_lots(id) ON DELETE CASCADE,
    warehouse_id  UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    seller_id     UUID NOT NULL,
    quantity      NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    PRIMARY KEY (lot_id, warehouse_id)
);

CREATE TABLE IF NOT EXISTS inventory_lot_movements (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id       UUID NOT NULL,
    lot_id          UUID NOT NULL REFERENCES inventory_lots(id) ON DELETE CASCADE,
    warehouse_id    UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    transaction_id  UUID REFERENCES inventory_transactions(id) ON DELETE SET NULL,
    quantity        NUMERIC(14,3) NOT NULL CHECK (quantity <> 0),
    reference_type  TEXT,
    reference_id    UUID,
    unsaleable      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lot_movements_lot ON inventory_lot_movements (lot_id, created_at);
CREATE INDEX IF NOT EXISTS idx_lot_movements_ref ON inventory_lot_movements (reference_type, reference_id);

-- Expiry alerts already raised (one per batch per stage), so the daily job never repeats one.
CREATE TABLE IF NOT EXISTS inventory_lot_alerts (
    lot_id      UUID NOT NULL REFERENCES inventory_lots(id) ON DELETE CASCADE,
    stage       TEXT NOT NULL CHECK (stage IN ('90', '60', '30', '7', 'expired')),
    seller_id   UUID NOT NULL,
    alerted_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (lot_id, stage)
);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['inventory_lots', 'inventory_lot_balances', 'inventory_lot_movements', 'inventory_lot_alerts'] LOOP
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
-- 2. Saleable or not
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_lot_is_saleable(p_status TEXT, p_expiry DATE, p_sell_by_days INT)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$
    SELECT p_status = 'active'
       AND (p_expiry IS NULL
            OR p_expiry >= (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE + COALESCE(p_sell_by_days, 0));
$$;

-- Units of a tracked product that cannot be sold (expired, too close to expiry, on
-- hold, recalled), in all warehouses.
CREATE OR REPLACE FUNCTION erp_unsaleable_lot_quantity(p_product_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(SUM(b.quantity), 0)
      FROM products p
      JOIN inventory_lots l ON l.product_id = p.id
      JOIN inventory_lot_balances b ON b.lot_id = l.id
     WHERE p.id = p_product_id AND p.track_batches
       AND NOT erp_lot_is_saleable(l.status, l.expiry_date, p.sell_by_days);
$$;

-- products.stock_available leaves out unsaleable batch units (live body + that line).
CREATE OR REPLACE FUNCTION public.erp_rollup_product_stock(p_product_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_total NUMERIC(14,3);
    v_prev  TEXT := current_setting('erp.stock_rollup', TRUE);
BEGIN
    SELECT COALESCE(SUM(s.available_quantity), 0) INTO v_total
      FROM inventory_stock s
      JOIN products p ON p.id = s.product_id AND p.seller_id = s.seller_id
     WHERE s.product_id = p_product_id;
    -- [20261227] Expired, on-hold and recalled batch units are not for sale.
    v_total := GREATEST(v_total - erp_unsaleable_lot_quantity(p_product_id), 0);
    PERFORM set_config('erp.stock_rollup', 'on', TRUE);
    UPDATE products SET stock_available = v_total WHERE id = p_product_id;
    PERFORM set_config('erp.stock_rollup', COALESCE(NULLIF(v_prev, ''), 'off'), TRUE);
END;
$function$;

-- -----------------------------------------------------------------------------
-- 3. Splitting movements across lots
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_lot_for(p_seller_id UUID, p_product_id UUID, p_lot_number TEXT, p_expiry DATE)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_id UUID;
    v_expiry DATE;
    v_number TEXT := btrim(COALESCE(p_lot_number, ''));
BEGIN
    SELECT id, expiry_date INTO v_id, v_expiry FROM inventory_lots
     WHERE product_id = p_product_id AND lot_number = v_number FOR UPDATE;
    IF v_id IS NULL THEN
        INSERT INTO inventory_lots (seller_id, product_id, lot_number, expiry_date)
        VALUES (p_seller_id, p_product_id, v_number, CASE WHEN v_number = '' THEN NULL ELSE p_expiry END)
        RETURNING id INTO v_id;
    ELSIF v_number <> '' AND p_expiry IS NOT NULL THEN
        IF v_expiry IS NULL THEN
            UPDATE inventory_lots SET expiry_date = p_expiry WHERE id = v_id;
        ELSIF v_expiry <> p_expiry THEN
            RAISE EXCEPTION 'LOT_EXPIRY_MISMATCH: batch % already has expiry %, not %', v_number, v_expiry, p_expiry
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION erp_lot_add(p_seller_id UUID, p_lot UUID, p_warehouse UUID, p_qty NUMERIC,
                                       p_txn UUID, p_ref_type TEXT, p_ref_id UUID, p_unsaleable BOOLEAN DEFAULT FALSE)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_qty = 0 THEN RETURN; END IF;
    IF p_qty > 0 THEN
        INSERT INTO inventory_lot_balances (lot_id, warehouse_id, seller_id, quantity)
        VALUES (p_lot, p_warehouse, p_seller_id, p_qty)
        ON CONFLICT (lot_id, warehouse_id) DO UPDATE SET quantity = inventory_lot_balances.quantity + p_qty;
    ELSE
        UPDATE inventory_lot_balances SET quantity = quantity + p_qty
         WHERE lot_id = p_lot AND warehouse_id = p_warehouse AND quantity + p_qty >= 0;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'LOT_SHORT: not enough units in this batch here' USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    INSERT INTO inventory_lot_movements (seller_id, lot_id, warehouse_id, transaction_id, quantity, reference_type, reference_id, unsaleable)
    VALUES (p_seller_id, p_lot, p_warehouse, p_txn, p_qty, p_ref_type, p_ref_id, COALESCE(p_unsaleable, FALSE));
END;
$$;

-- Batches a bill took and how many units of each are already back on credit notes.
-- A bill made from an app order took its stock on the order's delivery.
CREATE OR REPLACE FUNCTION erp_invoice_lot_rows(p_invoice_id UUID)
RETURNS TABLE (product_id UUID, lot_id UUID, sold NUMERIC, returned NUMERIC, first_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    WITH inv AS (SELECT id, source_order_id FROM invoices WHERE id = p_invoice_id),
    sold AS (
        SELECT l.product_id, m.lot_id, -SUM(m.quantity) AS q, MIN(m.created_at) AS at
          FROM inventory_lot_movements m JOIN inventory_lots l ON l.id = m.lot_id, inv
         WHERE m.quantity < 0
           AND ((m.reference_type = 'invoice' AND m.reference_id = inv.id)
             OR (m.reference_type = 'order' AND m.reference_id = inv.source_order_id))
         GROUP BY l.product_id, m.lot_id),
    back AS (
        SELECT m.lot_id, SUM(m.quantity) AS q
          FROM inventory_lot_movements m
         WHERE m.reference_type = 'credit_note' AND m.quantity > 0
           AND m.reference_id IN (SELECT id FROM invoices WHERE reverses_invoice_id = p_invoice_id)
         GROUP BY m.lot_id)
    SELECT s.product_id, s.lot_id, s.q, COALESCE(b.q, 0), s.at FROM sold s LEFT JOIN back b ON b.lot_id = s.lot_id;
$$;

CREATE OR REPLACE FUNCTION erp_lot_track_movement()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    p RECORD;
    v_left NUMERIC := NEW.quantity;
    v_take NUMERIC;
    r RECORD;
    v_mode TEXT;          -- 'strict' | 'prefer' | 'any'
    v_saleable NUMERIC;
    v_orig UUID;
    v_lot UUID;
    v_name TEXT;
    v_ok BOOLEAN;
    v_named BOOLEAN;
BEGIN
    SELECT id, track_batches, sell_by_days, name INTO p FROM products WHERE id = NEW.product_id;
    IF NOT FOUND OR NOT p.track_batches THEN RETURN NULL; END IF;

    IF NEW.transaction_type = 'in' THEN
        IF NEW.reference_type = 'transfer' AND NULLIF(btrim(COALESCE(NEW.batch_number, '')), '') IS NULL THEN
            -- Same batches the transfer took out of the source warehouse.
            FOR r IN
                SELECT m.lot_id, -SUM(m.quantity) AS q
                  FROM inventory_lot_movements m
                 WHERE m.reference_type = 'transfer' AND m.reference_id = NEW.reference_id
                   AND m.quantity < 0 AND m.lot_id IN (SELECT id FROM inventory_lots WHERE product_id = NEW.product_id)
                 GROUP BY m.lot_id ORDER BY MIN(m.created_at)
            LOOP
                EXIT WHEN v_left <= 0;
                v_take := LEAST(v_left, r.q);
                PERFORM erp_lot_add(NEW.seller_id, r.lot_id, NEW.warehouse_id, v_take, NEW.id, NEW.reference_type, NEW.reference_id);
                v_left := v_left - v_take;
            END LOOP;
        ELSIF NEW.reference_type = 'credit_note' AND NULLIF(btrim(COALESCE(NEW.batch_number, '')), '') IS NULL THEN
            -- A return goes back to the batches the original bill took (not yet returned).
            SELECT reverses_invoice_id INTO v_orig FROM invoices WHERE id = NEW.reference_id;
            FOR r IN
                SELECT x.lot_id, x.sold - x.returned AS q
                  FROM erp_invoice_lot_rows(v_orig) x JOIN inventory_lots l ON l.id = x.lot_id
                 WHERE x.product_id = NEW.product_id AND x.sold - x.returned > 0
                 -- Latest sale first; within one bill, the batch with the later expiry (the
                 -- unit most likely still on the shop's shelf).
                 ORDER BY x.first_at DESC, l.expiry_date DESC NULLS LAST, l.id
            LOOP
                EXIT WHEN v_left <= 0;
                v_take := LEAST(v_left, r.q);
                PERFORM erp_lot_add(NEW.seller_id, r.lot_id, NEW.warehouse_id, v_take, NEW.id, NEW.reference_type, NEW.reference_id);
                v_left := v_left - v_take;
            END LOOP;
        ELSIF NEW.reference_type = 'credit_note' THEN
            -- A return that names its batch: only a batch this bill sold, and only the
            -- units of it not already returned.
            SELECT reverses_invoice_id INTO v_orig FROM invoices WHERE id = NEW.reference_id;
            SELECT x.lot_id, x.sold - x.returned INTO v_lot, v_take
              FROM erp_invoice_lot_rows(v_orig) x JOIN inventory_lots l ON l.id = x.lot_id
             WHERE x.product_id = NEW.product_id AND l.lot_number = btrim(NEW.batch_number);
            IF v_lot IS NULL THEN
                RAISE EXCEPTION 'LOT_NOT_ON_BILL: batch % of % was not sold on this bill', btrim(NEW.batch_number), p.name
                    USING ERRCODE = 'check_violation';
            ELSIF v_take < NEW.quantity THEN
                RAISE EXCEPTION 'LOT_NOT_ON_BILL: only % of batch % of % can still be returned on this bill', v_take,
                    btrim(NEW.batch_number), p.name USING ERRCODE = 'check_violation';
            END IF;
            PERFORM erp_lot_add(NEW.seller_id, v_lot, NEW.warehouse_id, NEW.quantity, NEW.id, NEW.reference_type, NEW.reference_id);
            v_left := 0;
        END IF;
        IF v_left > 0 THEN
            v_lot := erp_lot_for(NEW.seller_id, NEW.product_id, NEW.batch_number, NEW.expiry_date);
            PERFORM erp_lot_add(NEW.seller_id, v_lot, NEW.warehouse_id, v_left, NEW.id, NEW.reference_type, NEW.reference_id);
        END IF;
    ELSE
        v_named := NULLIF(btrim(COALESCE(NEW.batch_number, '')), '') IS NOT NULL;
        -- An offline bill already happened: if its named batch is unknown or short here,
        -- pick batches automatically instead of failing the sync.
        IF v_named AND NEW.reference_type = 'invoice'
           AND (SELECT created_offline_at FROM invoices WHERE id = NEW.reference_id) IS NOT NULL
           AND COALESCE((SELECT b.quantity FROM inventory_lot_balances b JOIN inventory_lots l ON l.id = b.lot_id
                          WHERE l.product_id = NEW.product_id AND l.lot_number = btrim(NEW.batch_number)
                            AND b.warehouse_id = NEW.warehouse_id), 0) < NEW.quantity THEN
            v_named := FALSE;
        END IF;
        IF v_named THEN
            -- A named batch only.
            SELECT l.id INTO v_lot FROM inventory_lots l
             WHERE l.product_id = NEW.product_id AND l.lot_number = btrim(NEW.batch_number);
            IF v_lot IS NULL OR COALESCE((SELECT quantity FROM inventory_lot_balances
                                           WHERE lot_id = v_lot AND warehouse_id = NEW.warehouse_id FOR UPDATE), 0) < NEW.quantity THEN
                RAISE EXCEPTION 'LOT_SHORT: batch % of % has only % here, % needed', btrim(NEW.batch_number), p.name,
                    COALESCE((SELECT quantity FROM inventory_lot_balances WHERE lot_id = v_lot AND warehouse_id = NEW.warehouse_id), 0),
                    NEW.quantity USING ERRCODE = 'check_violation';
            END IF;
            -- A sales bill made online cannot sell a named batch that is expired, too close
            -- to expiry, on hold or recalled. Write-offs, counts and offline bills can.
            SELECT erp_lot_is_saleable(status, expiry_date, p.sell_by_days) INTO v_ok FROM inventory_lots WHERE id = v_lot;
            IF NOT v_ok AND NEW.reference_type = 'invoice'
               AND (SELECT created_offline_at FROM invoices WHERE id = NEW.reference_id) IS NULL THEN
                RAISE EXCEPTION 'LOT_UNSALEABLE: batch % of % cannot be sold: it is expired, too close to expiry, on hold or recalled.',
                    btrim(NEW.batch_number), p.name USING ERRCODE = 'check_violation';
            END IF;
            PERFORM erp_lot_add(NEW.seller_id, v_lot, NEW.warehouse_id, -NEW.quantity, NEW.id, NEW.reference_type, NEW.reference_id, NOT v_ok);
            v_left := 0;
        ELSE
            v_mode := CASE
                WHEN NEW.reference_type = 'invoice'
                     AND (SELECT created_offline_at FROM invoices WHERE id = NEW.reference_id) IS NULL THEN 'strict'
                WHEN NEW.reference_type IN ('invoice', 'order') THEN 'prefer'
                ELSE 'any' END;
            IF v_mode = 'strict' THEN
                SELECT COALESCE(SUM(b.quantity), 0) INTO v_saleable
                  FROM inventory_lot_balances b JOIN inventory_lots l ON l.id = b.lot_id
                 WHERE l.product_id = NEW.product_id AND b.warehouse_id = NEW.warehouse_id
                   AND erp_lot_is_saleable(l.status, l.expiry_date, p.sell_by_days);
                IF v_saleable < NEW.quantity THEN
                    RAISE EXCEPTION 'LOT_UNSALEABLE: only % of % can be sold here; the rest is expired, too close to expiry, on hold or recalled. Remove or return that stock, or sell less.',
                        v_saleable, p.name USING ERRCODE = 'check_violation';
                END IF;
            END IF;
            -- Earliest expiry first (saleable first unless writing off), then oldest receipt.
            FOR r IN
                SELECT b.lot_id, b.quantity, erp_lot_is_saleable(l.status, l.expiry_date, p.sell_by_days) AS ok
                  FROM inventory_lot_balances b JOIN inventory_lots l ON l.id = b.lot_id
                 WHERE l.product_id = NEW.product_id AND b.warehouse_id = NEW.warehouse_id AND b.quantity > 0
                   AND (v_mode <> 'strict' OR erp_lot_is_saleable(l.status, l.expiry_date, p.sell_by_days))
                 ORDER BY CASE WHEN v_mode = 'prefer' AND NOT erp_lot_is_saleable(l.status, l.expiry_date, p.sell_by_days) THEN 1 ELSE 0 END,
                          l.expiry_date NULLS LAST, l.received_at, l.id
                 FOR UPDATE OF b
            LOOP
                EXIT WHEN v_left <= 0;
                v_take := LEAST(v_left, r.quantity);
                PERFORM erp_lot_add(NEW.seller_id, r.lot_id, NEW.warehouse_id, -v_take, NEW.id, NEW.reference_type, NEW.reference_id, NOT r.ok);
                v_left := v_left - v_take;
            END LOOP;
            IF v_left > 0.0005 THEN
                -- Lots out of step with the warehouse total (should not happen): take the rest
                -- from "batch not known" so the books still add up, and leave a trace.
                v_lot := erp_lot_for(NEW.seller_id, NEW.product_id, '', NULL);
                INSERT INTO inventory_lot_balances (lot_id, warehouse_id, seller_id, quantity)
                VALUES (v_lot, NEW.warehouse_id, NEW.seller_id, v_left)
                ON CONFLICT (lot_id, warehouse_id) DO UPDATE SET quantity = inventory_lot_balances.quantity + v_left;
                PERFORM erp_lot_add(NEW.seller_id, v_lot, NEW.warehouse_id, -v_left, NEW.id, NEW.reference_type, NEW.reference_id, TRUE);
            END IF;
        END IF;
    END IF;
    PERFORM erp_rollup_product_stock(NEW.product_id);
    RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_lot_track_movement ON inventory_transactions;
CREATE TRIGGER trg_lot_track_movement AFTER INSERT ON inventory_transactions
    FOR EACH ROW EXECUTE FUNCTION erp_lot_track_movement();

-- -----------------------------------------------------------------------------
-- 4. Commands
-- -----------------------------------------------------------------------------
-- Switch batch tracking on (existing stock goes to "batch not known", per warehouse)
-- or off (batches are kept; movements stop being split).
CREATE OR REPLACE FUNCTION erp_set_batch_tracking(p_seller_id UUID, p_product_id UUID, p_enabled BOOLEAN, p_sell_by_days INT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_was BOOLEAN;
    v_lot UUID;
    s RECORD;
    v_have NUMERIC;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('products', p_product_id, p_seller_id, 'Product');
    IF p_sell_by_days IS NOT NULL AND (p_sell_by_days < 0 OR p_sell_by_days > 3650) THEN
        RAISE EXCEPTION 'Days before expiry must be between 0 and 3650' USING ERRCODE = '22023';
    END IF;
    SELECT track_batches INTO v_was FROM products WHERE id = p_product_id FOR UPDATE;
    UPDATE products SET track_batches = COALESCE(p_enabled, FALSE), sell_by_days = p_sell_by_days WHERE id = p_product_id;
    IF COALESCE(p_enabled, FALSE) THEN
        -- Bring the lots in line with the warehouses: the difference is "batch not known".
        v_lot := erp_lot_for(p_seller_id, p_product_id, '', NULL);
        FOR s IN SELECT warehouse_id, quantity FROM inventory_stock WHERE product_id = p_product_id AND seller_id = p_seller_id LOOP
            SELECT COALESCE(SUM(b.quantity), 0) INTO v_have FROM inventory_lot_balances b JOIN inventory_lots l ON l.id = b.lot_id
             WHERE l.product_id = p_product_id AND b.warehouse_id = s.warehouse_id;
            IF s.quantity > v_have THEN
                PERFORM erp_lot_add(p_seller_id, v_lot, s.warehouse_id, s.quantity - v_have, NULL, 'opening', NULL);
            ELSIF s.quantity < v_have THEN
                -- Fewer units than the lots say (stock changed while tracking was off):
                -- take the difference out of "batch not known" first, then oldest expiry.
                DECLARE v_left NUMERIC := v_have - s.quantity; r RECORD; v_take NUMERIC;
                BEGIN
                    FOR r IN SELECT b.lot_id, b.quantity FROM inventory_lot_balances b JOIN inventory_lots l ON l.id = b.lot_id
                              WHERE l.product_id = p_product_id AND b.warehouse_id = s.warehouse_id AND b.quantity > 0
                              ORDER BY (l.lot_number <> ''), l.expiry_date NULLS LAST, l.received_at LOOP
                        EXIT WHEN v_left <= 0;
                        v_take := LEAST(v_left, r.quantity);
                        PERFORM erp_lot_add(p_seller_id, r.lot_id, s.warehouse_id, -v_take, NULL, 'opening', NULL);
                        v_left := v_left - v_take;
                    END LOOP;
                END;
            END IF;
        END LOOP;
    END IF;
    PERFORM erp_rollup_product_stock(p_product_id);
    RETURN jsonb_build_object('product_id', p_product_id, 'track_batches', COALESCE(p_enabled, FALSE), 'was', v_was);
END;
$$;

-- Receive stock into a batch (outside a purchase order: opening stock, a delivery
-- without a PO). Posts an ordinary stock movement, so cost and totals stay right.
CREATE OR REPLACE FUNCTION erp_receive_batch(
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_lot_number TEXT, p_quantity NUMERIC,
    p_expiry_date DATE DEFAULT NULL, p_mfg_date DATE DEFAULT NULL, p_unit_cost NUMERIC DEFAULT NULL,
    p_mrp NUMERIC DEFAULT NULL, p_supplier_id UUID DEFAULT NULL, p_notes TEXT DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_wh UUID;
    v_lot UUID;
    v_result JSONB;
    v_number TEXT := btrim(COALESCE(p_lot_number, ''));
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'receive_batch', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    PERFORM erp_require_same_seller('products', p_product_id, p_seller_id, 'Product');
    PERFORM erp_require_same_seller('warehouses', p_warehouse_id, p_seller_id, 'Warehouse');
    PERFORM erp_require_same_seller('suppliers', p_supplier_id, p_seller_id, 'Supplier');
    IF NOT (SELECT track_batches FROM products WHERE id = p_product_id) THEN
        RAISE EXCEPTION 'Switch on batch tracking for this product first' USING ERRCODE = '22023';
    END IF;
    IF v_number = '' THEN RAISE EXCEPTION 'Enter the batch number' USING ERRCODE = '22023'; END IF;
    IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Enter the quantity received' USING ERRCODE = '22023'; END IF;
    IF p_mfg_date IS NOT NULL AND p_expiry_date IS NOT NULL AND p_mfg_date > p_expiry_date THEN
        RAISE EXCEPTION 'The manufacturing date is after the expiry date' USING ERRCODE = '22023';
    END IF;
    v_wh := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));
    PERFORM erp_apply_stock_movement(p_seller_id, p_product_id, v_wh, 'in', p_quantity, p_unit_cost,
        'batch_receipt', NULL, v_number, p_expiry_date, COALESCE(NULLIF(btrim(COALESCE(p_notes, '')), ''), 'Batch ' || v_number || ' received'),
        auth.uid(), 0);
    SELECT id INTO v_lot FROM inventory_lots WHERE product_id = p_product_id AND lot_number = v_number;
    UPDATE inventory_lots SET mfg_date = COALESCE(p_mfg_date, mfg_date), mrp = COALESCE(p_mrp, mrp),
           supplier_id = COALESCE(p_supplier_id, supplier_id)
     WHERE id = v_lot;
    v_result := jsonb_build_object('lot_id', v_lot, 'lot_number', v_number, 'quantity', p_quantity, 'warehouse_id', v_wh);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'receive_batch', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Give units of "batch not known" their real batch (no stock moves).
CREATE OR REPLACE FUNCTION erp_assign_batch(
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_quantity NUMERIC, p_lot_number TEXT,
    p_expiry_date DATE DEFAULT NULL, p_mfg_date DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_unknown UUID;
    v_lot UUID;
    v_have NUMERIC;
    v_number TEXT := btrim(COALESCE(p_lot_number, ''));
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('products', p_product_id, p_seller_id, 'Product');
    PERFORM erp_require_same_seller('warehouses', p_warehouse_id, p_seller_id, 'Warehouse');
    IF v_number = '' THEN RAISE EXCEPTION 'Enter the batch number' USING ERRCODE = '22023'; END IF;
    IF p_mfg_date IS NOT NULL AND p_expiry_date IS NOT NULL AND p_mfg_date > p_expiry_date THEN
        RAISE EXCEPTION 'The manufacturing date is after the expiry date' USING ERRCODE = '22023';
    END IF;
    SELECT l.id, COALESCE(b.quantity, 0) INTO v_unknown, v_have
      FROM inventory_lots l LEFT JOIN inventory_lot_balances b ON b.lot_id = l.id AND b.warehouse_id = p_warehouse_id
     WHERE l.product_id = p_product_id AND l.lot_number = '' FOR UPDATE OF l;
    IF v_unknown IS NULL OR p_quantity IS NULL OR p_quantity <= 0 OR p_quantity > v_have THEN
        RAISE EXCEPTION 'Only % units here have no batch yet', COALESCE(v_have, 0) USING ERRCODE = '23514';
    END IF;
    v_lot := erp_lot_for(p_seller_id, p_product_id, v_number, p_expiry_date);
    UPDATE inventory_lots SET mfg_date = COALESCE(p_mfg_date, mfg_date) WHERE id = v_lot;
    PERFORM erp_lot_add(p_seller_id, v_unknown, p_warehouse_id, -p_quantity, NULL, 'batch_assign', NULL);
    PERFORM erp_lot_add(p_seller_id, v_lot, p_warehouse_id, p_quantity, NULL, 'batch_assign', NULL);
    PERFORM erp_rollup_product_stock(p_product_id);
    RETURN jsonb_build_object('lot_id', v_lot, 'quantity', p_quantity);
END;
$$;

-- Put a batch on hold, recall it, or release it. Rolls up availability.
CREATE OR REPLACE FUNCTION erp_set_lot_status(p_seller_id UUID, p_lot_id UUID, p_status TEXT, p_reason TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_product UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_status NOT IN ('active', 'quarantined', 'recalled') THEN
        RAISE EXCEPTION 'Status must be active, quarantined or recalled' USING ERRCODE = '22023';
    END IF;
    IF p_status <> 'active' AND length(btrim(COALESCE(p_reason, ''))) < 3 THEN
        RAISE EXCEPTION 'Give a reason' USING ERRCODE = '22023';
    END IF;
    SELECT product_id INTO v_product FROM inventory_lots WHERE id = p_lot_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Batch % not found', p_lot_id USING ERRCODE = 'P0002'; END IF;
    UPDATE inventory_lots SET status = p_status, status_reason = NULLIF(btrim(COALESCE(p_reason, '')), '') WHERE id = p_lot_id;
    PERFORM erp_rollup_product_stock(v_product);
    RETURN jsonb_build_object('lot_id', p_lot_id, 'status', p_status);
END;
$$;

-- Edit a batch's details (not its number or stock).
CREATE OR REPLACE FUNCTION erp_update_lot(p_seller_id UUID, p_lot_id UUID, p_expiry_date DATE, p_mfg_date DATE, p_mrp NUMERIC)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_product UUID;
    v_number TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT product_id, lot_number INTO v_product, v_number FROM inventory_lots WHERE id = p_lot_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Batch % not found', p_lot_id USING ERRCODE = 'P0002'; END IF;
    IF v_number = '' THEN RAISE EXCEPTION 'Give these units a batch first (Assign batch)' USING ERRCODE = '22023'; END IF;
    IF p_mfg_date IS NOT NULL AND p_expiry_date IS NOT NULL AND p_mfg_date > p_expiry_date THEN
        RAISE EXCEPTION 'The manufacturing date is after the expiry date' USING ERRCODE = '22023';
    END IF;
    -- A changed expiry date starts the 90/60/30/7-day alerts again.
    DELETE FROM inventory_lot_alerts
     WHERE lot_id = p_lot_id AND (SELECT expiry_date FROM inventory_lots WHERE id = p_lot_id) IS DISTINCT FROM p_expiry_date;
    UPDATE inventory_lots SET expiry_date = p_expiry_date, mfg_date = p_mfg_date, mrp = p_mrp WHERE id = p_lot_id;
    PERFORM erp_rollup_product_stock(v_product);
    RETURN jsonb_build_object('lot_id', p_lot_id);
END;
$$;

-- Take units of one batch out of stock (expired, damaged, returned to the supplier).
CREATE OR REPLACE FUNCTION erp_write_off_lot(p_seller_id UUID, p_lot_id UUID, p_warehouse_id UUID, p_quantity NUMERIC,
                                             p_reason TEXT, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing JSONB;
    l RECORD;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'write_off_lot', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'Give a reason' USING ERRCODE = '22023'; END IF;
    SELECT * INTO l FROM inventory_lots WHERE id = p_lot_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Batch % not found', p_lot_id USING ERRCODE = 'P0002'; END IF;
    IF l.lot_number = '' THEN RAISE EXCEPTION 'Give these units a batch first, or use a stock adjustment' USING ERRCODE = '22023'; END IF;
    PERFORM erp_apply_stock_movement(p_seller_id, l.product_id, p_warehouse_id, 'out', p_quantity, NULL,
        'stock_adjustment', NULL, l.lot_number, NULL, 'Batch ' || l.lot_number || ' written off: ' || btrim(p_reason), auth.uid(), 0);
    v_result := jsonb_build_object('lot_id', p_lot_id, 'quantity', p_quantity);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'write_off_lot', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Where a batch went: stock by warehouse and every bill / order / return that moved it.
CREATE OR REPLACE FUNCTION erp_lot_trace(p_seller_id UUID, p_lot_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    l RECORD;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO l FROM inventory_lots WHERE id = p_lot_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Batch % not found', p_lot_id USING ERRCODE = 'P0002'; END IF;
    RETURN jsonb_build_object(
        'lot', to_jsonb(l),
        'balances', COALESCE((SELECT jsonb_agg(jsonb_build_object('warehouse_id', b.warehouse_id, 'warehouse', w.name, 'quantity', b.quantity))
                               FROM inventory_lot_balances b JOIN warehouses w ON w.id = b.warehouse_id
                              WHERE b.lot_id = l.id AND b.quantity > 0), '[]'::JSONB),
        'movements', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                'at', m.created_at, 'quantity', m.quantity, 'type', m.reference_type, 'unsaleable', m.unsaleable,
                'warehouse', w.name,
                'document', COALESCE(i.invoice_number, to_jsonb(o)->>'order_number'),
                'document_id', m.reference_id,
                'customer', COALESCE(ic.business_name, i.buyer_name, op.business_details->>'shopName'),
                'customer_phone', COALESCE(ic.phone_number, op.phone_number)) ORDER BY m.created_at)
              FROM inventory_lot_movements m
              JOIN warehouses w ON w.id = m.warehouse_id
              LEFT JOIN invoices i ON m.reference_type IN ('invoice', 'credit_note') AND i.id = m.reference_id
              LEFT JOIN customers ic ON ic.id = i.customer_id
              LEFT JOIN orders o ON m.reference_type = 'order' AND o.id = m.reference_id
              LEFT JOIN profiles op ON op.id = COALESCE(o.user_id, o.retailer_id)
             WHERE m.lot_id = l.id), '[]'::JSONB));
END;
$$;

-- Batches to act on: expiring within p_days (or expired), on hold or recalled, with stock.
CREATE OR REPLACE FUNCTION erp_expiring_lots(p_seller_id UUID, p_days INT DEFAULT 90)
RETURNS TABLE (lot_id UUID, product_id UUID, product_name TEXT, lot_number TEXT, expiry_date DATE, days_left INT,
               status TEXT, quantity NUMERIC, value NUMERIC, saleable BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    SELECT l.id, p.id, p.name::TEXT, l.lot_number, l.expiry_date,
           CASE WHEN l.expiry_date IS NULL THEN NULL ELSE (l.expiry_date - CURRENT_DATE)::INT END,
           l.status, SUM(b.quantity),
           ROUND(SUM(b.quantity * COALESCE(s.average_cost, 0)), 2),
           erp_lot_is_saleable(l.status, l.expiry_date, p.sell_by_days)
      FROM inventory_lots l
      JOIN products p ON p.id = l.product_id
      JOIN inventory_lot_balances b ON b.lot_id = l.id AND b.quantity > 0
      LEFT JOIN inventory_stock s ON s.product_id = p.id AND s.warehouse_id = b.warehouse_id
     WHERE l.seller_id = p_seller_id AND p.track_batches
       AND (l.status <> 'active' OR l.lot_number = ''
            OR (l.expiry_date IS NOT NULL AND l.expiry_date <= CURRENT_DATE + GREATEST(COALESCE(p_days, 90), 0)))
     GROUP BY l.id, p.id, p.name, l.lot_number, l.expiry_date, l.status, p.sell_by_days;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Purchase receipts and bills can name the batch
-- -----------------------------------------------------------------------------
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
        v_open := v_item.quantity - COALESCE(v_item.received_quantity, 0);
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

    SELECT CASE WHEN bool_and(received_quantity >= quantity) THEN 'received' ELSE 'partially_received' END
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

CREATE OR REPLACE FUNCTION public.erp_create_invoice(p_seller_id uuid, p_lines jsonb, p_customer_id uuid DEFAULT NULL::uuid, p_supplier_id uuid DEFAULT NULL::uuid, p_invoice_type text DEFAULT 'sales'::text, p_supply_segment text DEFAULT NULL::text, p_is_interstate boolean DEFAULT NULL::boolean, p_place_of_supply text DEFAULT NULL::text, p_invoice_date date DEFAULT NULL::date, p_due_date date DEFAULT NULL::date, p_payment_terms text DEFAULT NULL::text, p_notes text DEFAULT NULL::text, p_warehouse_id uuid DEFAULT NULL::uuid, p_source_order_id uuid DEFAULT NULL::uuid, p_apply_stock_movement boolean DEFAULT NULL::boolean, p_amount_paid numeric DEFAULT 0, p_payment_method text DEFAULT NULL::text, p_invoice_number text DEFAULT NULL::text, p_device_id text DEFAULT NULL::text, p_created_offline_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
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
    v_tax_applicable  BOOLEAN;
    v_interstate      BOOLEAN;
    v_cust_state      TEXT;
    v_cust_gstin      TEXT;
    v_cust_name       TEXT;
    v_fy              TEXT;
    v_legacy_number   BOOLEAN := FALSE;
    v_cust_address    JSONB;
    v_available       NUMERIC(14,3);

    v_elem            JSONB;
    v_product         RECORD;
    v_product_id      UUID;
    v_is_service      BOOLEAN;
    v_inclusive       BOOLEAN;
    v_sort            INTEGER := 0;

    v_qty             NUMERIC(14,3);
    v_price           NUMERIC(12,2);
    v_disc_pct        NUMERIC(5,2);
    v_gross           NUMERIC(14,2);
    v_disc_amt        NUMERIC(14,2);
    v_net             NUMERIC(14,2);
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
    v_label           TEXT;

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
    v_service_count   INTEGER := 0;
    v_incl_count      INTEGER := 0;
    v_status          TEXT;
    v_result          JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_invoice', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'An invoice needs at least one line' USING ERRCODE = '22023';
    END IF;

    IF p_invoice_type NOT IN ('sales','purchase') THEN
        RAISE EXCEPTION 'invoice_type must be sales or purchase, got %', p_invoice_type
            USING ERRCODE = '22023';
    END IF;

    IF p_customer_id IS NOT NULL THEN
        SELECT c.state_code, c.gst_number, c.business_name, c.address
          INTO v_cust_state, v_cust_gstin, v_cust_name, v_cust_address
          FROM customers c
         WHERE c.id = p_customer_id AND c.seller_id = p_seller_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Customer % not found for this seller', p_customer_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    IF p_supplier_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM suppliers
                        WHERE id = p_supplier_id AND seller_id = p_seller_id) THEN
            RAISE EXCEPTION 'Supplier % not found for this seller', p_supplier_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    -- [20261031] Caller-supplied references must belong to this seller.
    IF p_warehouse_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM warehouses WHERE id = p_warehouse_id AND seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'Warehouse % not found for this seller', p_warehouse_id
            USING ERRCODE = 'P0002';
    END IF;
    IF p_source_order_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM orders WHERE id = p_source_order_id AND seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'Order % not found for this seller', p_source_order_id
            USING ERRCODE = 'P0002';
    END IF;

    -- [20261031] Place of supply is a two-digit GST state code.
    IF p_place_of_supply IS NOT NULL AND p_place_of_supply !~ '^[0-9]{2}$' THEN
        RAISE EXCEPTION 'place_of_supply must be a two-digit GST state code, got %', p_place_of_supply
            USING ERRCODE = '22023';
    END IF;

    -- [20261031] The offline path is a claim the caller makes; hold it to the shape the
    -- offline client really sends. Only an offline bill may (a) carry a device-allocated
    -- number and (b) auto-adjust stock it could not see.
    IF p_invoice_number IS NOT NULL OR p_created_offline_at IS NOT NULL THEN
        IF p_invoice_number IS NULL OR p_created_offline_at IS NULL OR p_device_id IS NULL THEN
            RAISE EXCEPTION 'An offline invoice must carry p_invoice_number, p_device_id and p_created_offline_at'
                USING ERRCODE = '22023';
        END IF;
        IF p_device_id !~ '^[A-Z0-9]{4}$' OR p_device_id IN ('INV', 'CN') THEN
            RAISE EXCEPTION 'Invalid device id %', p_device_id USING ERRCODE = '22023';
        END IF;
        -- [20261031b] GST series: <DEVICE>/<FY>/<NNNNN>, FY of the invoice date. The
        -- pre-upgrade INV-<DEVICE>-YYYYMMDD-NNNN shape is still accepted so bills that were
        -- printed offline before the upgrade can sync.
        IF p_invoice_number ~ ('^INV-' || p_device_id || '-[0-9]{8}-[0-9]{4,6}$') THEN
            v_legacy_number := TRUE;
        ELSIF p_invoice_number !~ ('^' || p_device_id || '/[0-9]{4}/[0-9]{5,6}$')
              OR split_part(p_invoice_number, '/', 2)
                 <> erp_financial_year_label(COALESCE(p_invoice_date, CURRENT_DATE)) THEN
            RAISE EXCEPTION 'Offline invoice number % must be %/<FY>/NNNNN for the invoice date''s financial year',
                p_invoice_number, p_device_id USING ERRCODE = '22023';
        END IF;
        IF p_created_offline_at > NOW() + INTERVAL '10 minutes'
           OR p_created_offline_at < NOW() - INTERVAL '90 days' THEN
            RAISE EXCEPTION 'created_offline_at % is not a plausible offline sale time', p_created_offline_at
                USING ERRCODE = '22023';
        END IF;
    END IF;

    v_segment := COALESCE(
        p_supply_segment,
        CASE WHEN NULLIF(TRIM(COALESCE(v_cust_gstin, '')), '') IS NOT NULL
             THEN 'b2b' ELSE 'b2c' END);

    IF v_segment NOT IN ('b2b','b2c','export','sez') THEN
        RAISE EXCEPTION 'supply_segment must be b2b, b2c, export or sez, got %', v_segment
            USING ERRCODE = '22023';
    END IF;

    -- A seller with no GSTIN is not registered and charges no GST at all. This single
    -- flag replaces the old per-line 42501: nothing to configure, and the caller learns
    -- from `tax_applicable` in the result that it must print BILL OF SUPPLY.
    v_seller_state   := erp_seller_state_code(p_seller_id);
    v_tax_applicable := v_seller_state IS NOT NULL;

    v_pos := COALESCE(
        p_place_of_supply,
        v_cust_state,
        CASE WHEN v_cust_gstin ~ '^[0-9]{2}' THEN LEFT(v_cust_gstin, 2) END,
        v_seller_state);

    v_interstate := CASE WHEN v_segment IN ('export', 'sez') THEN TRUE ELSE COALESCE(
        p_is_interstate,
        CASE WHEN v_seller_state IS NULL OR v_pos IS NULL THEN FALSE
             ELSE v_pos <> v_seller_state END) END;

    v_apply_stock := COALESCE(p_apply_stock_movement, p_source_order_id IS NULL);

    IF v_apply_stock AND p_invoice_type = 'sales' THEN
        v_warehouse := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));

        PERFORM 1 FROM inventory_stock s
         WHERE s.seller_id = p_seller_id AND s.warehouse_id = v_warehouse
           AND s.product_id IN (
               SELECT DISTINCT NULLIF(l ->> 'product_id', '')::UUID
                 FROM jsonb_array_elements(p_lines) AS l
                WHERE NULLIF(l ->> 'product_id', '') IS NOT NULL)
         ORDER BY s.product_id
           FOR UPDATE;
    END IF;

    -- [20261031b] Per-financial-year GST series (CGST Rule 46(b): <= 16 characters).
    v_doc_type := 'invoice' || COALESCE(':' || p_device_id, '');
    v_fy       := erp_financial_year_label(v_invoice_date);
    v_period   := CASE WHEN v_legacy_number THEN to_char(v_invoice_date, 'YYYYMMDD')
                       ELSE 'FY' || v_fy END;

    IF p_invoice_number IS NOT NULL THEN
        v_invoice_number := p_invoice_number;
        PERFORM erp_reserve_document_number(
            p_seller_id, v_doc_type, v_period,
            COALESCE(NULLIF(regexp_replace(p_invoice_number, '^.*[^0-9]', ''), '')::BIGINT, 0));
    ELSE
        v_invoice_number := erp_next_gst_number(p_seller_id, 'invoice', 'INV', v_fy, 6);
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id, source_order_id,
        invoice_date, due_date, status, payment_terms, notes,
        supply_segment, place_of_supply, payment_method,
        device_id, created_offline_at, created_by,
        buyer_name, buyer_gstin, billing_address,
        subtotal, taxable_amount, discount_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_invoice_number, p_invoice_type, p_customer_id, p_supplier_id, p_source_order_id,
        v_invoice_date, p_due_date, 'draft', p_payment_terms, p_notes,
        v_segment, v_pos, p_payment_method,
        p_device_id, p_created_offline_at, p_created_by,
        v_cust_name, NULLIF(UPPER(TRIM(COALESCE(v_cust_gstin, ''))), ''), v_cust_address,
        0, 0, 0, 0, 0, 0)
    RETURNING id INTO v_invoice_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;

        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;
        v_is_service := v_product_id IS NULL;

        IF v_is_service THEN
            v_label := NULLIF(TRIM(COALESCE(v_elem ->> 'description', '')), '');
            IF v_label IS NULL THEN
                RAISE EXCEPTION
                    'Line %: a line with no product_id must carry a description', v_sort
                    USING ERRCODE = '22023';
            END IF;

            v_hsn  := NULLIF(TRIM(COALESCE(v_elem ->> 'hsn_code', '')), '');
            v_unit := NULLIF(TRIM(COALESCE(v_elem ->> 'unit', '')), '');
            -- A service is quoted at whatever the caller says; there is no shelf price.
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN, FALSE);
            v_service_count := v_service_count + 1;
        ELSE
            SELECT * INTO v_product FROM products
             WHERE id = v_product_id AND seller_id = p_seller_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Line %: product % does not belong to this seller',
                    v_sort, v_product_id USING ERRCODE = 'P0002';
            END IF;

            v_label := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'description', '')), ''),
                                v_product.name);
            v_hsn   := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'hsn_code', '')), ''),
                                v_product.hsn_code);
            v_unit  := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'unit', '')), ''),
                                v_product.unit);
            -- Line override first (an operator may quote ex-tax for a B2B buyer), then
            -- the product's own flag.
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN,
                                    v_product.tax_inclusive, FALSE);
        END IF;

        v_qty      := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        v_price    := COALESCE(NULLIF(v_elem ->> 'unit_price', '')::NUMERIC,
                               CASE WHEN v_is_service THEN NULL ELSE v_product.price END, 0);
        v_disc_pct := COALESCE(NULLIF(v_elem ->> 'discount_percentage', '')::NUMERIC, 0);
        IF v_disc_pct < 0 OR v_disc_pct > 100 THEN
            RAISE EXCEPTION 'Line %: discount_percentage must be between 0 and 100, got %',
                v_sort, v_disc_pct USING ERRCODE = '22023';
        END IF;

        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line % (%): quantity must be greater than 0', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;
        IF v_price < 0 THEN
            RAISE EXCEPTION 'Line % (%): unit_price cannot be negative', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;

        -- Rate resolution.
        IF NOT v_tax_applicable THEN
            -- Unregistered seller: zero-rated regardless of what the catalogue says, and
            -- an inclusive price simply IS the taxable value.
            v_rate := 0;
            v_rate_source := 'manual';
            v_inclusive := FALSE;
        ELSIF NULLIF(v_elem ->> 'tax_rate', '') IS NOT NULL THEN
            v_rate := (v_elem ->> 'tax_rate')::NUMERIC;
            v_rate_source := COALESCE(NULLIF(v_elem ->> 'tax_rate_source', ''), 'manual');
        ELSIF NOT v_is_service AND v_product.tax_rate IS NOT NULL THEN
            v_rate := v_product.tax_rate;
            v_rate_source := 'product';
        ELSIF v_is_service THEN
            RAISE EXCEPTION
                'Line % (%): a service line must carry an explicit tax_rate; there is no '
                'product to read one from.', v_sort, v_label
                USING ERRCODE = '22023';
        ELSE
            -- Registered seller, product with no rate. Refused rather than assumed: a 0
            -- that should have been 18 is indistinguishable from a genuinely exempt line
            -- once the invoice is issued. Set the rate to 0 explicitly for exempt goods.
            RAISE EXCEPTION
                'Line % (%): no GST rate on this product. Set products.tax_rate — use 0 '
                'for an exempt or nil-rated item.', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;

        IF v_rate < 0 THEN
            RAISE EXCEPTION 'Line % (%): tax_rate cannot be negative', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;
        IF v_tax_applicable AND NOT erp_is_gst_rate(v_rate) THEN
            RAISE EXCEPTION 'Line % (%): % is not a GST rate (0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40)',
                v_sort, v_label, v_rate USING ERRCODE = '22023';
        END IF;

        -- Money. `v_net` is the amount after discount; whether it already contains tax is
        -- what v_inclusive decides.
        v_gross    := ROUND(v_qty * v_price, 2);
        v_disc_amt := ROUND(v_gross * v_disc_pct / 100.0, 2);
        v_net      := v_gross - v_disc_amt;

        IF v_inclusive AND v_rate > 0 THEN
            -- Back-calculate. tax by subtraction, so taxable + tax equals the quoted
            -- price exactly and the customer is charged the shelf figure to the paisa.
            v_taxable := ROUND(v_net * 100.0 / (100.0 + v_rate), 2);
            v_tax     := v_net - v_taxable;
            v_incl_count := v_incl_count + 1;
        ELSE
            v_taxable := v_net;
            v_tax     := ROUND(v_taxable * v_rate / 100.0, 2);
        END IF;

        IF v_interstate THEN
            v_igst := v_tax; v_cgst := 0; v_sgst := 0;
        ELSE
            -- Halve, then give the odd paisa to CGST so cgst + sgst = tax exactly.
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
            total_amount, sort_order, tax_rate_source, price_includes_tax,
            scheme_id, scheme_role)
        VALUES (
            v_invoice_id, v_product_id, v_label, v_hsn, v_unit,
            v_qty, v_price, v_disc_pct, v_disc_amt,
            v_taxable, v_rate, v_tax,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_cgst,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_sgst,
            CASE WHEN v_interstate THEN v_rate ELSE 0 END, v_igst,
            v_line_total, v_sort, v_rate_source, v_inclusive,
            -- [20261225] Trade schemes: the offer this line belongs to (guarded by
            -- trg_guard_invoice_item_scheme).
            NULLIF(v_elem ->> 'scheme_id', '')::UUID,
            CASE WHEN NULLIF(v_elem ->> 'scheme_id', '') IS NULL THEN NULL
                 ELSE COALESCE(NULLIF(v_elem ->> 'scheme_role', ''), 'qualifying') END);

        -- subtotal accumulates the TAXABLE value, not the inclusive gross. Mixing the two
        -- would make the header's subtotal + tax disagree with its own total on any
        -- inclusive line.
        v_sum_gross   := v_sum_gross   + v_taxable;
        v_sum_disc    := v_sum_disc    + v_disc_amt;
        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst    + v_cgst;
        v_sum_sgst    := v_sum_sgst    + v_sgst;
        v_sum_igst    := v_sum_igst    + v_igst;
        v_line_count  := v_line_count + 1;

        IF v_apply_stock AND p_invoice_type = 'sales' AND NOT v_is_service THEN
            SELECT quantity, quantity - COALESCE(reserved_quantity, 0)
              INTO v_on_hand, v_available
              FROM inventory_stock
             WHERE seller_id = p_seller_id AND product_id = v_product_id
               AND warehouse_id = v_warehouse
             FOR UPDATE;

            v_shortfall := v_qty - COALESCE(v_available, 0);

            IF v_shortfall > 0 THEN
                IF NOT v_is_offline THEN
                    -- Say how much is FREE to sell. On-hand alone read "only 50 in stock,
                    -- invoice needs 50" when 3 of the 50 were held for confirmed orders.
                    IF COALESCE(v_on_hand, 0) > COALESCE(v_available, 0) THEN
                        RAISE EXCEPTION 'Line % (%): only % free to sell (% in stock, % held for confirmed orders), invoice needs %',
                            v_sort, v_label, GREATEST(COALESCE(v_available, 0), 0), COALESCE(v_on_hand, 0),
                            COALESCE(v_on_hand, 0) - COALESCE(v_available, 0), v_qty
                            USING ERRCODE = '23514';
                    END IF;
                    RAISE EXCEPTION 'Line % (%): only % in stock, invoice needs %',
                        v_sort, v_label, COALESCE(v_on_hand, 0), v_qty
                        USING ERRCODE = '23514';
                END IF;

                -- 'in', NOT 'adjustment': erp_apply_stock_movement treats every type
                -- except 'in' as outbound, so 'adjustment' would subtract the shortfall
                -- and then raise 23514. reference_type is what marks this a variance.
                PERFORM erp_apply_stock_movement(
                    p_seller_id, v_product_id, v_warehouse, 'in', v_shortfall,
                    NULL, 'offline_invoice_adjustment', v_invoice_id, NULL, NULL,
                    format('Auto-adjustment: invoice %s raised offline for %s %s, only %s on hand',
                           v_invoice_number, v_qty, COALESCE(v_unit,'units'),
                           COALESCE(v_on_hand, 0)),
                    p_created_by, 0);

                v_adjustments := v_adjustments || jsonb_build_object(
                    'product_id', v_product_id,
                    'product_name', v_label,
                    'shortfall', v_shortfall,
                    'on_hand_before', COALESCE(v_on_hand, 0));
            END IF;

            PERFORM erp_apply_stock_movement(
                p_seller_id, v_product_id, v_warehouse, 'out', v_qty,
                NULL, 'invoice', v_invoice_id,
                -- [20261227] a batch the seller picked for this line (else earliest expiry first)
                NULLIF(btrim(COALESCE(v_elem ->> 'batch_number', '')), ''), NULL,
                'Sold on invoice ' || v_invoice_number, p_created_by, 0);
        END IF;
    END LOOP;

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
        -- FALSE means the seller is unregistered: no GST was charged and the document is
        -- a bill of supply, not a tax invoice.
        'tax_applicable',    v_tax_applicable,
        'is_interstate',     v_interstate,
        'line_count',        v_line_count,
        'service_line_count', v_service_count,
        'tax_inclusive_line_count', v_incl_count,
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
$function$;

-- -----------------------------------------------------------------------------
-- 5b. Returns name their batch; batches on a bill
-- -----------------------------------------------------------------------------
-- Live body (20261031000002 + later) with one change: a line may carry batch_number,
-- the batch the returned units belong to (checked in erp_lot_track_movement).
CREATE OR REPLACE FUNCTION public.erp_create_credit_note(p_seller_id uuid, p_invoice_id uuid, p_lines jsonb, p_reason text DEFAULT NULL::text, p_credit_date date DEFAULT NULL::date, p_restock boolean DEFAULT true, p_warehouse_id uuid DEFAULT NULL::uuid, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing   JSONB;
    v_invoice    RECORD;
    v_item       RECORD;
    v_elem       JSONB;
    v_item_id    UUID;
    v_product_id UUID;
    v_matches    INT;
    v_cn_id      UUID;
    v_cn_number  TEXT;
    v_date       DATE := COALESCE(p_credit_date, CURRENT_DATE);
    v_warehouse  UUID;
    v_segment    TEXT;
    v_interstate BOOLEAN;
    v_sort       INT := 0;

    v_qty        NUMERIC(14,3);
    v_prev_qty   NUMERIC(14,3);
    v_remaining  NUMERIC(14,3);
    v_ratio      NUMERIC;
    v_full       BOOLEAN;
    v_prev       RECORD;

    v_taxable    NUMERIC(14,2);
    v_cgst       NUMERIC(14,2);
    v_sgst       NUMERIC(14,2);
    v_igst       NUMERIC(14,2);
    v_cess       NUMERIC(14,2);
    v_disc       NUMERIC(14,2);
    v_tax        NUMERIC(14,2);
    v_line       NUMERIC(14,2);

    v_sum_taxable NUMERIC(15,2) := 0;
    v_sum_cgst    NUMERIC(15,2) := 0;
    v_sum_sgst    NUMERIC(15,2) := 0;
    v_sum_igst    NUMERIC(15,2) := 0;
    v_sum_cess    NUMERIC(15,2) := 0;
    v_sum_disc    NUMERIC(15,2) := 0;
    v_total       NUMERIC(15,2);
    v_applied     NUMERIC(15,2);
    v_result      JSONB;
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

    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.reverses_invoice_id IS NOT NULL THEN
        RAISE EXCEPTION '% is itself a credit note', v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF v_invoice.status IN ('cancelled', 'draft') THEN
        RAISE EXCEPTION 'Cannot credit a % invoice', v_invoice.status USING ERRCODE = '23514';
    END IF;

    v_segment := COALESCE(v_invoice.supply_segment, 'b2c') || '_credit';
    v_interstate := COALESCE(v_invoice.igst_amount, 0) > 0;

    -- [20261031b] Per-financial-year GST series: CN/<FY>/NNNNNN.
    v_cn_number := erp_next_gst_number(p_seller_id, 'credit_note', 'CN',
                                       erp_financial_year_label(v_date), 6);

    IF p_restock THEN
        IF p_warehouse_id IS NOT NULL THEN
            IF NOT EXISTS (SELECT 1 FROM warehouses
                            WHERE id = p_warehouse_id AND seller_id = p_seller_id) THEN
                RAISE EXCEPTION 'Warehouse % not found for this seller', p_warehouse_id
                    USING ERRCODE = 'P0002';
            END IF;
            v_warehouse := p_warehouse_id;
        ELSE
            v_warehouse := erp_ensure_default_warehouse(p_seller_id);
        END IF;
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id,
        reverses_invoice_id, invoice_date, due_date, status,
        supply_segment, place_of_supply, buyer_name, buyer_gstin, billing_address, created_by,
        notes, subtotal, taxable_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_cn_number, v_invoice.invoice_type, v_invoice.customer_id,
        v_invoice.supplier_id, p_invoice_id, v_date, v_date, 'sent',
        v_segment, v_invoice.place_of_supply, v_invoice.buyer_name, v_invoice.buyer_gstin,
        v_invoice.billing_address, p_created_by,
        'Credit note for ' || v_invoice.invoice_number || COALESCE('. Reason: ' || p_reason, ''),
        0, 0, 0, 0, 0)
    RETURNING id INTO v_cn_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;
        v_item_id    := NULLIF(v_elem ->> 'invoice_item_id', '')::UUID;
        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;

        IF v_item_id IS NULL AND v_product_id IS NOT NULL THEN
            SELECT COUNT(*), MIN(id::TEXT)::UUID INTO v_matches, v_item_id
              FROM invoice_items WHERE invoice_id = p_invoice_id AND product_id = v_product_id;
            IF v_matches = 0 THEN
                RAISE EXCEPTION 'Line %: product % is not on invoice %', v_sort, v_product_id,
                    v_invoice.invoice_number USING ERRCODE = 'P0002';
            ELSIF v_matches > 1 THEN
                RAISE EXCEPTION 'Line %: product % appears on % lines of %; pass invoice_item_id',
                    v_sort, v_product_id, v_matches, v_invoice.invoice_number USING ERRCODE = '22023';
            END IF;
        END IF;

        IF v_item_id IS NULL THEN
            RAISE EXCEPTION 'Line %: invoice_item_id is required', v_sort USING ERRCODE = '22023';
        END IF;

        SELECT * INTO v_item FROM invoice_items
         WHERE id = v_item_id AND invoice_id = p_invoice_id;
        IF v_item IS NULL THEN
            RAISE EXCEPTION 'Line %: % is not a line of invoice %', v_sort, v_item_id,
                v_invoice.invoice_number USING ERRCODE = 'P0002';
        END IF;

        v_qty := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line %: quantity must be greater than 0', v_sort USING ERRCODE = '22023';
        END IF;

        -- What has already been credited against this line (earlier notes, and earlier
        -- lines of this note), excluding cancelled notes.
        SELECT COALESCE(SUM(-ci.quantity), 0)        AS qty,
               COALESCE(SUM(-ci.taxable_amount), 0)  AS taxable,
               COALESCE(SUM(-ci.cgst_amount), 0)     AS cgst,
               COALESCE(SUM(-ci.sgst_amount), 0)     AS sgst,
               COALESCE(SUM(-ci.igst_amount), 0)     AS igst,
               COALESCE(SUM(-COALESCE(ci.cess_amount, 0)), 0) AS cess,
               COALESCE(SUM(-COALESCE(ci.discount_amount, 0)), 0) AS disc
          INTO v_prev
          FROM invoice_items ci
          JOIN invoices cn ON cn.id = ci.invoice_id
         WHERE ci.reverses_item_id = v_item.id AND cn.status <> 'cancelled';

        v_prev_qty  := v_prev.qty;
        v_remaining := v_item.quantity - v_prev_qty;
        IF v_qty > v_remaining THEN
            RAISE EXCEPTION 'Line % (%): only % of % remain creditable, requested %',
                v_sort, v_item.description, v_remaining, v_item.quantity, v_qty
                USING ERRCODE = '23514';
        END IF;

        -- The last unit takes the remainder exactly, so prorating never leaves paise behind.
        v_full  := v_qty = v_remaining;
        v_ratio := v_qty / v_item.quantity;

        IF v_full THEN
            v_taxable := COALESCE(v_item.taxable_amount, 0) - v_prev.taxable;
            v_cgst    := COALESCE(v_item.cgst_amount, 0)    - v_prev.cgst;
            v_sgst    := COALESCE(v_item.sgst_amount, 0)    - v_prev.sgst;
            v_igst    := COALESCE(v_item.igst_amount, 0)    - v_prev.igst;
            v_cess    := COALESCE(v_item.cess_amount, 0)    - v_prev.cess;
            v_disc    := COALESCE(v_item.discount_amount, 0) - v_prev.disc;
        ELSE
            -- Prorate what the customer was CHARGED for the line, then take tax as the
            -- difference: prorating taxable and tax separately drifts by a paisa on
            -- tax-inclusive lines (e.g. half of 169.49 + 30.51 would credit 100.01).
            v_line    := ROUND(COALESCE(v_item.total_amount, 0) * v_ratio, 2);
            v_taxable := ROUND(COALESCE(v_item.taxable_amount, 0) * v_ratio, 2);
            v_cess    := ROUND(COALESCE(v_item.cess_amount, 0)    * v_ratio, 2);
            v_disc    := ROUND(COALESCE(v_item.discount_amount, 0) * v_ratio, 2);
            v_tax     := v_line - v_taxable - v_cess;
            IF COALESCE(v_item.igst_amount, 0) <> 0 THEN
                v_igst := v_tax; v_cgst := 0; v_sgst := 0;
            ELSE
                v_igst := 0;
                v_sgst := ROUND(v_tax / 2.0, 2);
                v_cgst := v_tax - v_sgst;
            END IF;
        END IF;
        v_tax := v_cgst + v_sgst + v_igst;

        INSERT INTO invoice_items (
            invoice_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount,
            cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_amount,
            total_amount, sort_order, tax_rate_source, price_includes_tax, reverses_item_id)
        VALUES (
            v_cn_id, v_item.product_id, v_item.description, v_item.hsn_code, v_item.unit,
            -v_qty, v_item.unit_price, v_item.discount_percentage, -v_disc,
            -v_taxable, v_item.tax_rate, -v_tax,
            v_item.cgst_rate, -v_cgst, v_item.sgst_rate, -v_sgst, v_item.igst_rate, -v_igst, -v_cess,
            -(v_taxable + v_tax + v_cess), v_sort, v_item.tax_rate_source, v_item.price_includes_tax,
            v_item.id);

        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst + v_cgst;
        v_sum_sgst    := v_sum_sgst + v_sgst;
        v_sum_igst    := v_sum_igst + v_igst;
        v_sum_cess    := v_sum_cess + v_cess;
        v_sum_disc    := v_sum_disc + v_disc;

        -- Goods came back (sales) or went back (purchase). Valued at current average cost.
        IF p_restock AND v_item.product_id IS NOT NULL THEN
            PERFORM erp_apply_stock_movement(
                p_seller_id, v_item.product_id, v_warehouse,
                CASE WHEN v_invoice.invoice_type = 'purchase' THEN 'out' ELSE 'in' END,
                v_qty, NULL, 'credit_note', v_cn_id,
                -- [20261227] the batch the unit came back from, when named
                NULLIF(btrim(COALESCE(v_elem->>'batch_number', '')), ''), NULL,
                'Return on credit note ' || v_cn_number, p_created_by, 0);
        END IF;
    END LOOP;

    v_total := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst + v_sum_cess;

    UPDATE invoices
       SET subtotal        = -v_sum_taxable,
           taxable_amount  = -v_sum_taxable,
           discount_amount = -v_sum_disc,
           cgst_amount     = -v_sum_cgst,
           sgst_amount     = -v_sum_sgst,
           igst_amount     = -v_sum_igst,
           cess_amount     = -v_sum_cess,
           tax_amount      = -(v_sum_cgst + v_sum_sgst + v_sum_igst),
           round_off       = 0,
           total_amount    = -v_total,
           updated_at      = NOW()
     WHERE id = v_cn_id;

    -- The original was rounded to the rupee; a full credit of every line can exceed its
    -- total by that round-off, so the amount applied is capped at what is left.
    v_applied := LEAST(v_total,
                       COALESCE(v_invoice.total_amount, 0) - COALESCE(v_invoice.credited_amount, 0));

    UPDATE invoices
       SET credited_amount = COALESCE(credited_amount, 0) + v_applied,
           status = erp_settlement_status(status, total_amount, paid_amount,
                                          COALESCE(credited_amount, 0) + v_applied),
           updated_at = NOW()
     WHERE id = p_invoice_id;

    v_result := jsonb_build_object(
        'credit_note_id',     v_cn_id,
        'credit_note_number', v_cn_number,
        'reverses_invoice',   p_invoice_id,
        'supply_segment',     v_segment,
        'is_interstate',      v_interstate,
        'taxable_amount',     -v_sum_taxable,
        'tax_amount',         -(v_sum_cgst + v_sum_sgst + v_sum_igst),
        'total_amount',       -v_total,
        'applied_to_invoice', v_applied,
        -- Already paid beyond what is now owed: the customer is due a refund.
        'refund_due',         GREATEST(0, COALESCE(v_invoice.paid_amount, 0)
                                          - (COALESCE(v_invoice.total_amount, 0)
                                             - COALESCE(v_invoice.credited_amount, 0) - v_applied)),
        'restocked',          p_restock);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_credit_note', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$function$;

-- Batches a bill took, with the units still returnable (for the return screen and the bill).
CREATE OR REPLACE FUNCTION erp_invoice_lots(p_seller_id UUID, p_invoice_id UUID)
RETURNS TABLE (product_id UUID, lot_id UUID, lot_number TEXT, expiry_date DATE, mrp NUMERIC, status TEXT,
               sold NUMERIC, returned NUMERIC, returnable NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF NOT EXISTS (SELECT 1 FROM invoices WHERE id = p_invoice_id AND seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    RETURN QUERY
    SELECT x.product_id, x.lot_id, l.lot_number, l.expiry_date, l.mrp, l.status,
           x.sold, x.returned, GREATEST(x.sold - x.returned, 0)
      FROM erp_invoice_lot_rows(p_invoice_id) x JOIN inventory_lots l ON l.id = x.lot_id
     ORDER BY x.product_id, l.expiry_date NULLS LAST, l.lot_number;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5c. Daily job: availability and 90 / 60 / 30 / 7-day expiry alerts
-- -----------------------------------------------------------------------------
-- Run just after midnight IST. (1) Re-rolls products.stock_available for tracked
-- products, since a batch becomes unsaleable by the calendar, not by a stock movement.
-- (2) Raises each batch's alert once per stage (the nearest stage it has reached; a batch
-- received with 5 days left gets the 7-day alert only), one notification per seller per
-- run. Recalled batches and "batch not known" are left out. Safe to run more than once.
CREATE OR REPLACE FUNCTION erp_run_lot_expiry_alerts(p_today DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_today DATE := COALESCE(p_today, (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE);
    v_new JSONB;
    v_products INT := 0;
    v_notes INT := 0;
    r RECORD;
    s RECORD;
BEGIN
    FOR r IN SELECT DISTINCT p.id FROM products p
               JOIN inventory_lots l ON l.product_id = p.id
               JOIN inventory_lot_balances b ON b.lot_id = l.id AND b.quantity > 0
              WHERE p.track_batches AND l.expiry_date IS NOT NULL LOOP
        PERFORM erp_rollup_product_stock(r.id);
        v_products := v_products + 1;
    END LOOP;

    WITH due AS (
        SELECT l.id AS lot_id, l.seller_id, p.name AS product, l.lot_number, l.expiry_date,
               (l.expiry_date - v_today) AS days_left, SUM(b.quantity) AS qty,
               CASE WHEN l.expiry_date < v_today THEN 'expired'
                    WHEN l.expiry_date - v_today <= 7 THEN '7'
                    WHEN l.expiry_date - v_today <= 30 THEN '30'
                    WHEN l.expiry_date - v_today <= 60 THEN '60'
                    ELSE '90' END AS stage
          FROM inventory_lots l
          JOIN products p ON p.id = l.product_id
          JOIN inventory_lot_balances b ON b.lot_id = l.id AND b.quantity > 0
         WHERE p.track_batches AND l.status <> 'recalled' AND l.lot_number <> ''
           AND l.expiry_date IS NOT NULL AND l.expiry_date <= v_today + 90
         GROUP BY l.id, l.seller_id, p.name, l.lot_number, l.expiry_date),
    ins AS (
        INSERT INTO inventory_lot_alerts (lot_id, stage, seller_id)
        SELECT lot_id, stage, seller_id FROM due
        ON CONFLICT (lot_id, stage) DO NOTHING
        RETURNING lot_id, stage)
    SELECT COALESCE(jsonb_agg(to_jsonb(d) ORDER BY d.seller_id, d.expiry_date, d.product), '[]'::JSONB) INTO v_new
      FROM due d JOIN ins i ON i.lot_id = d.lot_id AND i.stage = d.stage;

    FOR s IN
        SELECT e->>'seller_id' AS seller_id, COUNT(*) AS n,
               bool_or(e->>'stage' IN ('expired', '7')) AS urgent,
               bool_or(e->>'stage' = 'expired') AS any_expired,
               jsonb_agg(e) AS lots,
               string_agg(
                   (e->>'product') || ' batch ' || (e->>'lot_number') || ': '
                   || CASE WHEN e->>'stage' = 'expired' THEN 'expired ' || to_char((e->>'expiry_date')::DATE, 'DD Mon')
                           ELSE (e->>'days_left') || ' days left' END
                   || ' (' || trim_scale((e->>'qty')::NUMERIC)::TEXT
                   || CASE WHEN (e->>'qty')::NUMERIC = 1 THEN ' unit)' ELSE ' units)' END, '; ') AS text
          FROM jsonb_array_elements(v_new) e
         GROUP BY e->>'seller_id'
    LOOP
        INSERT INTO notifications (seller_id, type, category, priority, title, message, data, reference_type)
        VALUES (s.seller_id::UUID, 'batch_expiry', 'inventory', CASE WHEN s.urgent THEN 'high' ELSE 'normal' END,
                CASE WHEN s.any_expired THEN 'Expired batches in stock' ELSE 'Batches expiring soon' END,
                left(s.text, 900) || CASE WHEN length(s.text) > 900 THEN '…' ELSE '' END
                    || '. See Inventory → Batches.',
                jsonb_build_object('lots', s.lots, 'link', '/erp/inventory/batches'), 'inventory_lot');
        v_notes := v_notes + 1;
    END LOOP;

    RETURN jsonb_build_object('date', v_today, 'products_rolled_up', v_products,
                              'new_alerts', jsonb_array_length(v_new), 'notifications', v_notes);
END;
$$;

-- Every day at 00:05 IST (18:35 UTC). Skipped where pg_cron is not installed (tests).
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'erp-lot-expiry-daily') THEN
            PERFORM cron.unschedule('erp-lot-expiry-daily');
        END IF;
        PERFORM cron.schedule('erp-lot-expiry-daily', '35 18 * * *', 'SELECT public.erp_run_lot_expiry_alerts()');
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
        'erp_unsaleable_lot_quantity(uuid)',
        'erp_lot_for(uuid, uuid, text, date)',
        'erp_lot_add(uuid, uuid, uuid, numeric, uuid, text, uuid, boolean)',
        'erp_lot_track_movement()',
        'erp_invoice_lot_rows(uuid)',
        'erp_run_lot_expiry_alerts(date)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_lot_is_saleable(text, date, integer)',
        'erp_set_batch_tracking(uuid, uuid, boolean, integer)',
        'erp_receive_batch(uuid, uuid, uuid, text, numeric, date, date, numeric, numeric, uuid, text, text)',
        'erp_assign_batch(uuid, uuid, uuid, numeric, text, date, date)',
        'erp_set_lot_status(uuid, uuid, text, text)',
        'erp_update_lot(uuid, uuid, date, date, numeric)',
        'erp_write_off_lot(uuid, uuid, uuid, numeric, text, text)',
        'erp_lot_trace(uuid, uuid)',
        'erp_expiring_lots(uuid, integer)',
        'erp_invoice_lots(uuid, uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
