-- =============================================================================
-- Fractional stock quantities
--
-- Converts inventory quantities from INTEGER to NUMERIC(14,3) so units sold by
-- weight or volume can be stocked, reserved, moved and invoiced accurately.
-- =============================================================================
--
-- WHY
--
-- The live `products.unit` values are: box, kg, pack, piece, pieces. `kg` cannot
-- be represented by the current model:
--
--   * invoice_items.quantity is already NUMERIC, so a line CAN say 1.5 kg.
--   * inventory_stock.quantity is INTEGER, so stock CANNOT move by 1.5.
--
-- The invoice and the stock ledger therefore disagree by design, permanently, for
-- any fractional sale.
--
-- It is already losing data on the order path. erp_order_lines() parses the JSON
-- quantity as NUMERIC and then casts ::INTEGER, and Postgres ROUNDS on that cast
-- rather than truncating. So today:
--
--   * an order line for 1.5 kg reserves 2 kg
--   * an order line for 0.4 kg becomes 0, then fails the `line_qty > 0` filter and
--     is silently dropped from the order entirely
--   * if it was the only line, erp_reserve_order raises 'no resolvable line items
--     in orders.items' and the order cannot be reserved at all
--
-- That rounding is removed here as part of the same change, since it has the same
-- root cause.
--
-- DATA SAFETY
--
--   * NO ROW IS DELETED. This migration does not DELETE or TRUNCATE anything.
--   * available_quantity is dropped and recreated. That is safe because it is
--     GENERATED ALWAYS AS (quantity - reserved_quantity) STORED — it holds no
--     independent data and every value is recomputed from the base columns on
--     re-creation. Row counts are asserted before and after to prove it.
--   * quantity and reserved_quantity are ALTERed in place. INTEGER -> NUMERIC is a
--     widening conversion, so every existing value is preserved exactly.
--   * The `current_inventory` view is dropped and recreated with an identical
--     column list, because a view depending on a column blocks ALTER COLUMN TYPE.
--   * Section 1 aborts the migration if any view or materialized view other than
--     current_inventory depends on inventory_stock, rather than half-applying.
--
-- EXTERNAL COMPATIBILITY
--
--   The retailer-side platform reads `products.stock_available`, which is ALREADY
--   NUMERIC in the deployed schema and is unchanged by this migration. The rollup
--   trigger keeps writing the same column. inventory_stock is ERP-internal.
--
--   If anything outside this repo reads inventory_stock or current_inventory
--   directly, note that PostgREST serialises NUMERIC as an unquoted JSON number,
--   so a whole value returns as 5.000 and JSON.parse gives 5 in JavaScript. The
--   break cases are a strongly typed non-JS client decoding to Int, or code
--   calling parseInt() on the value — parseInt("1.5") silently returns 1.
--   VERIFY THIS BEFORE APPLYING TO PRODUCTION.
--
-- REMAINING INTEGER BOUNDARIES (deliberately unchanged)
--
--   * work_orders.quantity_to_produce / quantity_produced, and therefore
--     erp_complete_production(p_quantity_produced INTEGER). Production is planned
--     in whole units; the value widens losslessly when passed to
--     erp_apply_stock_movement, so a fractional yield simply cannot be recorded
--     yet. Revisit if manufacturing needs to output by weight.
--   * products.min_order_quantity and products.min_quantity are INTEGER, so a
--     minimum of 0.5 kg is not expressible. Cosmetic for now, but it means a
--     kg-unit product cannot have a sub-unit minimum.
--
-- Idempotent. Safe to re-run: every step checks current state first.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Guard and pre-flight row counts
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_rows BIGINT;
BEGIN
    IF to_regclass('public.inventory_stock') IS NULL THEN
        RAISE EXCEPTION 'inventory_stock does not exist; apply 20260831000000 first';
    END IF;

    SELECT COUNT(*) INTO v_rows FROM inventory_stock;

    -- Recorded so the post-flight assertion in section 8 can prove nothing was lost.
    CREATE TEMP TABLE IF NOT EXISTS _preflight_counts (label TEXT PRIMARY KEY, n BIGINT);
    DELETE FROM _preflight_counts;
    INSERT INTO _preflight_counts VALUES ('inventory_stock', v_rows);

    SELECT COUNT(*) INTO v_rows FROM inventory_transactions;
    INSERT INTO _preflight_counts VALUES ('inventory_transactions', v_rows);

    RAISE NOTICE 'Pre-flight: inventory_stock rows = %',
        (SELECT n FROM _preflight_counts WHERE label = 'inventory_stock');
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. Fail loudly on unknown dependants
--
-- TWO kinds of dependency block ALTER COLUMN TYPE on this table:
--
--   a) VIEWS. Only `current_inventory` is expected. Anything else (a materialized
--      view such as mv_inventory_valuation, or a view added outside these
--      migrations) would be silently broken by the column drop.
--
--   b) TRIGGERS naming a column in `UPDATE OF`. `trg_inventory_stock_rollup` is
--      declared AFTER ... UPDATE OF quantity, reserved_quantity, product_id, which
--      records a hard dependency on those specific columns. Postgres rejects the
--      ALTER with 0A000 "cannot alter type of a column used in a trigger
--      definition". It is dropped in section 2 and recreated in section 4b.
--
-- Both are enumerated here so an unknown dependant stops the migration up front
-- instead of failing partway through.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_unexpected TEXT;
    v_triggers TEXT;
BEGIN
    -- 1b. Triggers with a column-level dependency on inventory_stock.
    --     refobjsubid > 0 means the dependency is on a specific column, which is
    --     exactly what blocks the type change.
    SELECT string_agg(DISTINCT t.tgname || ' -> ' || a.attname, ', ')
      INTO v_triggers
      FROM pg_depend d
      JOIN pg_trigger t   ON t.oid = d.objid
      JOIN pg_class c     ON c.oid = d.refobjid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = d.refobjsubid
     WHERE n.nspname = 'public'
       AND c.relname = 'inventory_stock'
       AND d.classid    = 'pg_trigger'::regclass
       AND d.refclassid = 'pg_class'::regclass
       AND d.refobjsubid > 0
       AND t.tgname <> 'trg_inventory_stock_rollup';

    IF v_triggers IS NOT NULL THEN
        RAISE EXCEPTION
            'Unexpected triggers depend on inventory_stock columns: %. '
            'Drop and recreate them around this migration, then re-run.',
            v_triggers;
    END IF;

    SELECT string_agg(DISTINCT dependent.relname || ' (' || dependent.relkind::TEXT || ')', ', ')
      INTO v_unexpected
      FROM pg_depend d
      JOIN pg_rewrite r      ON r.oid = d.objid
      JOIN pg_class dependent ON dependent.oid = r.ev_class
      JOIN pg_class source    ON source.oid = d.refobjid
      JOIN pg_namespace n     ON n.oid = source.relnamespace
     WHERE n.nspname = 'public'
       AND source.relname = 'inventory_stock'
       AND d.classid    = 'pg_rewrite'::regclass
       AND d.refclassid = 'pg_class'::regclass
       AND dependent.relname <> 'inventory_stock'
       AND dependent.relname <> 'current_inventory';

    IF v_unexpected IS NOT NULL THEN
        RAISE EXCEPTION
            'Unexpected objects depend on inventory_stock: %. Drop or adapt them, then re-run.',
            v_unexpected;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 2. Drop the blocking dependants
--
-- The rollup trigger goes first. Its `UPDATE OF quantity, reserved_quantity,
-- product_id` clause pins those columns, so leaving it in place makes the ALTER in
-- section 3 fail with 0A000. Only the TRIGGER is dropped — the function
-- erp_inventory_stock_rollup_trigger() it calls is untouched, since that references
-- NEW.product_id / OLD.product_id rather than the columns being retyped.
--
-- Rollup is therefore suspended for the duration of this migration. That is safe:
-- nothing else writes inventory_stock inside the transaction, and section 8e
-- asserts products.stock_available still agrees with the recomputed rollup at the
-- end. The trigger is restored in section 4b.
--
-- The compatibility view is then dropped and recreated verbatim in section 6.
-- Guarded because 20260831 only creates it when `current_inventory` is not already
-- a base table on that deployment.
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_inventory_stock_rollup ON inventory_stock;

DO $$
DECLARE
    v_kind CHAR;
BEGIN
    SELECT c.relkind INTO v_kind
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'current_inventory';

    IF v_kind = 'v' THEN
        DROP VIEW current_inventory;
        RAISE NOTICE 'Dropped view current_inventory (recreated in section 6)';
    ELSIF v_kind IS NULL THEN
        RAISE NOTICE 'current_inventory absent; nothing to drop';
    ELSE
        RAISE NOTICE 'current_inventory is relkind=% (not a view); left untouched', v_kind;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 3. Widen the quantity columns
--
-- available_quantity must go first: a generated column depends on the expression
-- `quantity - reserved_quantity`, which blocks altering either base column.
-- NUMERIC(14,3) gives gram resolution on a kg unit and ml on a litre.
-- -----------------------------------------------------------------------------
ALTER TABLE inventory_stock DROP COLUMN IF EXISTS available_quantity;

ALTER TABLE inventory_stock
    ALTER COLUMN quantity          TYPE NUMERIC(14,3) USING quantity::NUMERIC(14,3),
    ALTER COLUMN reserved_quantity TYPE NUMERIC(14,3) USING reserved_quantity::NUMERIC(14,3);

-- Re-add the generated column. Values are recomputed for every row from the base
-- columns, so this restores exactly what was dropped.
ALTER TABLE inventory_stock
    ADD COLUMN available_quantity NUMERIC(14,3)
        GENERATED ALWAYS AS (quantity - reserved_quantity) STORED;

COMMENT ON COLUMN inventory_stock.quantity IS
    'On-hand quantity in products.unit. NUMERIC so units sold by weight or volume '
    '(kg, litre) are representable. Never write available_quantity directly.';
COMMENT ON COLUMN inventory_stock.available_quantity IS
    'GENERATED: quantity - reserved_quantity. Summed across warehouses by '
    'erp_rollup_product_stock into products.stock_available.';

-- The movement ledger must be able to record a fractional movement too, otherwise
-- erp_apply_stock_movement can update the balance but not journal it.
ALTER TABLE inventory_transactions
    ALTER COLUMN quantity TYPE NUMERIC(14,3) USING quantity::NUMERIC(14,3);

COMMENT ON COLUMN inventory_transactions.quantity IS
    'Always positive; direction is carried by transaction_type. NUMERIC to match '
    'inventory_stock.quantity.';

-- Align the invoice line with the stock precision. invoice_items is empty (0 rows),
-- so this cannot affect existing data. Previously NUMERIC(12,2), which could not
-- express the same quantities the stock ledger now supports.
ALTER TABLE invoice_items
    ALTER COLUMN quantity TYPE NUMERIC(14,3) USING quantity::NUMERIC(14,3);


-- -----------------------------------------------------------------------------
-- 4. Rollup helper
--
-- SUM(available_quantity) is now NUMERIC. The previous version assigned it into an
-- INTEGER local, which would have rounded the total before writing it to
-- products.stock_available — itself already NUMERIC.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_rollup_product_stock(p_product_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_total NUMERIC(14,3);
BEGIN
    SELECT COALESCE(SUM(available_quantity), 0) INTO v_total
      FROM inventory_stock
     WHERE product_id = p_product_id;

    -- Only touch the rollup column; never anything else on products.
    UPDATE products SET stock_available = v_total WHERE id = p_product_id;
END;
$$;


-- -----------------------------------------------------------------------------
-- 4b. Restore the rollup trigger
--
-- Identical to 20260831 section 9, re-attached now that the columns are NUMERIC and
-- erp_rollup_product_stock returns a NUMERIC total. The `UPDATE OF` column list is
-- what created the dependency that forced the drop in section 2.
--
-- Re-created here rather than at the end of the file so that any write to
-- inventory_stock made by a later section is already covered by the rollup.
-- -----------------------------------------------------------------------------
CREATE TRIGGER trg_inventory_stock_rollup
    AFTER INSERT OR UPDATE OF quantity, reserved_quantity, product_id OR DELETE
    ON inventory_stock
    FOR EACH ROW
    EXECUTE FUNCTION erp_inventory_stock_rollup_trigger();

-- Dropping the trigger suspended the rollup, and the type change rewrote every row
-- without firing it. Recompute products.stock_available for every product that has
-- an inventory row so the console and the ERP agree again before section 8e checks.
DO $$
DECLARE
    v_product UUID;
    v_n INT := 0;
BEGIN
    FOR v_product IN SELECT DISTINCT product_id FROM inventory_stock LOOP
        PERFORM erp_rollup_product_stock(v_product);
        v_n := v_n + 1;
    END LOOP;
    RAISE NOTICE 'Recomputed stock_available for % products', v_n;
END;
$$;


-- -----------------------------------------------------------------------------
-- 5. Inventory functions
--
-- These must be DROPped, not CREATE OR REPLACEd: changing a parameter type
-- produces a new overload rather than replacing the original, which would leave
-- two candidates and make an integer-literal call ambiguous. erp_order_lines also
-- changes its RETURNS TABLE type, which CREATE OR REPLACE cannot do at all.
--
-- Dropped by name so the exact argument lists do not have to be restated here and
-- cannot drift. Callers (erp_reserve_order, erp_cancel_order_fulfillment,
-- erp_ship_order, erp_complete_production) are plpgsql and resolve these at run
-- time, so they need no changes — they read line quantities into a RECORD.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_reserve_inventory','erp_release_inventory',
                             'erp_apply_stock_movement','erp_transfer_stock',
                             'erp_order_lines')
    LOOP
        EXECUTE format('DROP FUNCTION IF EXISTS %s', v_fn);
        RAISE NOTICE 'Dropped % (recreated with NUMERIC quantities)', v_fn;
    END LOOP;
END;
$$;


-- 5a. Order line normalisation — rounding bug removed.
--
-- The previous version ended `...)::INTEGER AS line_qty`, so 1.5 became 2 and 0.4
-- became 0 and was then discarded by the `line_qty > 0` filter. Quantities are now
-- carried as NUMERIC end to end.
CREATE OR REPLACE FUNCTION erp_order_lines(p_order_id UUID)
RETURNS TABLE (product_id UUID, quantity NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_items JSONB;
BEGIN
    SELECT to_jsonb(o.items) INTO v_items FROM orders o WHERE o.id = p_order_id;

    IF v_items IS NULL OR jsonb_typeof(v_items) <> 'array' THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT parsed.pid::UUID AS product_id,
           SUM(parsed.line_qty)::NUMERIC(14,3) AS quantity
    FROM (
        SELECT
            COALESCE(
                elem ->> 'product_id',
                elem ->> 'productId',
                elem ->> 'product',
                elem ->> 'id'
            ) AS pid,
            NULLIF(GREATEST(
                COALESCE(NULLIF(elem ->> 'quantity', '')::NUMERIC, 0),
                COALESCE(NULLIF(elem ->> 'qty', '')::NUMERIC, 0),
                COALESCE(NULLIF(elem ->> 'count', '')::NUMERIC, 0)
            ), 0) AS line_qty
        FROM jsonb_array_elements(v_items) AS elem
    ) parsed
    WHERE parsed.pid IS NOT NULL
      AND parsed.pid ~ '^[0-9a-fA-F-]{36}$'   -- guard against non-UUID product refs
      AND parsed.line_qty IS NOT NULL
      AND parsed.line_qty > 0
    GROUP BY parsed.pid;
END;
$$;


-- 5b. Reservation primitives.
CREATE OR REPLACE FUNCTION erp_reserve_inventory(
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_quantity NUMERIC)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_row RECORD;
    v_available NUMERIC(14,3);
    v_new_reserved NUMERIC(14,3);
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Reservation quantity must be greater than 0' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row FROM inventory_stock
     WHERE seller_id=p_seller_id AND product_id=p_product_id AND warehouse_id=p_warehouse_id
     FOR UPDATE;

    IF v_row IS NULL THEN
        RAISE EXCEPTION 'No inventory record for product % in warehouse %', p_product_id, p_warehouse_id
            USING ERRCODE = 'P0002';
    END IF;

    v_available := v_row.quantity - COALESCE(v_row.reserved_quantity, 0);
    IF v_available < p_quantity THEN
        RAISE EXCEPTION 'Insufficient inventory available for reservation (available %, requested %)',
            v_available, p_quantity USING ERRCODE = '23514';
    END IF;

    v_new_reserved := COALESCE(v_row.reserved_quantity, 0) + p_quantity;
    UPDATE inventory_stock SET reserved_quantity = v_new_reserved, last_updated = NOW()
     WHERE id = v_row.id;

    RETURN jsonb_build_object('product_id', p_product_id, 'warehouse_id', p_warehouse_id,
        'reserved_quantity', v_new_reserved, 'available_quantity', v_row.quantity - v_new_reserved);
END;
$$;

CREATE OR REPLACE FUNCTION erp_release_inventory(
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_quantity NUMERIC)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_row RECORD;
    v_new_reserved NUMERIC(14,3);
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Release quantity must be greater than 0' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row FROM inventory_stock
     WHERE seller_id=p_seller_id AND product_id=p_product_id AND warehouse_id=p_warehouse_id
     FOR UPDATE;

    IF v_row IS NULL THEN
        RAISE EXCEPTION 'No inventory record for product % in warehouse %', p_product_id, p_warehouse_id
            USING ERRCODE = 'P0002';
    END IF;

    v_new_reserved := GREATEST(0, COALESCE(v_row.reserved_quantity, 0) - p_quantity);
    UPDATE inventory_stock SET reserved_quantity = v_new_reserved, last_updated = NOW()
     WHERE id = v_row.id;

    RETURN jsonb_build_object('product_id', p_product_id, 'warehouse_id', p_warehouse_id,
        'reserved_quantity', v_new_reserved);
END;
$$;


-- 5c. Ledger row + balance in one transaction. Behaviour is unchanged; only the
--     quantity types widen. p_consume_reservation releases the order's own
--     reservation in the same locked update so shipping cannot fail against stock
--     already committed to the order.
CREATE OR REPLACE FUNCTION erp_apply_stock_movement(
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_transaction_type TEXT,
    p_quantity NUMERIC, p_unit_cost NUMERIC DEFAULT NULL, p_reference_type TEXT DEFAULT NULL,
    p_reference_id UUID DEFAULT NULL, p_batch_number TEXT DEFAULT NULL, p_expiry_date DATE DEFAULT NULL,
    p_notes TEXT DEFAULT NULL, p_created_by UUID DEFAULT NULL, p_consume_reservation NUMERIC DEFAULT 0)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_row RECORD;
    v_new_quantity NUMERIC(14,3);
    v_new_reserved NUMERIC(14,3);
    v_new_avg NUMERIC;
    v_txn_id UUID;
    v_is_inbound BOOLEAN;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Transaction quantity must be greater than 0' USING ERRCODE = '22023';
    END IF;
    IF p_transaction_type NOT IN ('in','out','transfer','adjustment') THEN
        RAISE EXCEPTION 'Unsupported transaction_type %', p_transaction_type USING ERRCODE = '22023';
    END IF;

    v_is_inbound := p_transaction_type = 'in';

    SELECT * INTO v_row FROM inventory_stock
     WHERE seller_id=p_seller_id AND product_id=p_product_id AND warehouse_id=p_warehouse_id
     FOR UPDATE;

    IF v_row IS NULL THEN
        IF NOT v_is_inbound THEN
            RAISE EXCEPTION 'Cannot perform outbound movement on non-existent inventory' USING ERRCODE = 'P0002';
        END IF;
        INSERT INTO inventory_stock (seller_id, product_id, warehouse_id, quantity, reserved_quantity, average_cost)
        VALUES (p_seller_id, p_product_id, p_warehouse_id, p_quantity, 0, COALESCE(p_unit_cost, 0))
        RETURNING * INTO v_row;
        v_new_quantity := p_quantity;
        v_new_reserved := 0;
    ELSE
        v_new_reserved := COALESCE(v_row.reserved_quantity, 0);
        IF p_consume_reservation > 0 THEN
            v_new_reserved := GREATEST(0, v_new_reserved - p_consume_reservation);
        END IF;

        IF v_is_inbound THEN
            v_new_quantity := v_row.quantity + p_quantity;
            IF p_unit_cost IS NOT NULL THEN
                v_new_avg := ((v_row.quantity * COALESCE(v_row.average_cost,0)) + (p_quantity * p_unit_cost))
                             / NULLIF(v_new_quantity, 0);
            ELSE
                v_new_avg := v_row.average_cost;
            END IF;
        ELSE
            v_new_quantity := v_row.quantity - p_quantity;
            v_new_avg := v_row.average_cost;
            IF v_new_quantity < 0 THEN
                RAISE EXCEPTION 'Movement would drive inventory below zero (on hand %, requested %)',
                    v_row.quantity, p_quantity USING ERRCODE = '23514';
            END IF;
            IF v_new_quantity < v_new_reserved THEN
                RAISE EXCEPTION 'Movement would leave less stock than is reserved (remaining %, reserved %)',
                    v_new_quantity, v_new_reserved USING ERRCODE = '23514';
            END IF;
        END IF;

        UPDATE inventory_stock
           SET quantity = v_new_quantity, reserved_quantity = v_new_reserved,
               average_cost = v_new_avg, last_updated = NOW()
         WHERE id = v_row.id;
    END IF;

    INSERT INTO inventory_transactions (
        seller_id, product_id, warehouse_id, transaction_type, quantity,
        unit_cost, reference_type, reference_id, batch_number, expiry_date, notes, created_by)
    VALUES (
        p_seller_id, p_product_id, p_warehouse_id, p_transaction_type, p_quantity,
        p_unit_cost, p_reference_type, p_reference_id, p_batch_number, p_expiry_date, p_notes, p_created_by)
    RETURNING id INTO v_txn_id;

    RETURN jsonb_build_object('transaction_id', v_txn_id, 'quantity', v_new_quantity,
        'reserved_quantity', v_new_reserved);
END;
$$;


-- 5d. Transfer: two movements sharing one generated reference_id.
CREATE OR REPLACE FUNCTION erp_transfer_stock(
    p_seller_id UUID, p_product_id UUID, p_from_warehouse_id UUID, p_to_warehouse_id UUID,
    p_quantity NUMERIC, p_created_by UUID DEFAULT NULL, p_batch_number TEXT DEFAULT NULL,
    p_expiry_date DATE DEFAULT NULL, p_notes TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_reference UUID := gen_random_uuid();
    v_unit_cost NUMERIC;
    v_out JSONB; v_in JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_from_warehouse_id = p_to_warehouse_id THEN
        RAISE EXCEPTION 'Source and destination warehouses must be different' USING ERRCODE = '22023';
    END IF;

    SELECT average_cost INTO v_unit_cost FROM inventory_stock
     WHERE seller_id=p_seller_id AND product_id=p_product_id AND warehouse_id=p_from_warehouse_id;

    v_out := erp_apply_stock_movement(p_seller_id, p_product_id, p_from_warehouse_id, 'out', p_quantity,
        v_unit_cost, 'transfer', v_reference, p_batch_number, p_expiry_date,
        COALESCE(p_notes, 'Stock transfer out'), p_created_by, 0);
    v_in := erp_apply_stock_movement(p_seller_id, p_product_id, p_to_warehouse_id, 'in', p_quantity,
        v_unit_cost, 'transfer', v_reference, p_batch_number, p_expiry_date,
        COALESCE(p_notes, 'Stock transfer in'), p_created_by, 0);

    RETURN jsonb_build_object('reference_id', v_reference, 'out', v_out, 'in', v_in);
END;
$$;


-- -----------------------------------------------------------------------------
-- 6. Recreate the compatibility view
--
-- Identical column list and order to 20260831 section 11b, including the
-- seller_id AS company_id alias that ~15 existing readers depend on.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.current_inventory') IS NULL THEN
        EXECUTE $v$
            CREATE VIEW current_inventory
            WITH (security_invoker = true) AS
            SELECT
                id,
                seller_id,
                seller_id AS company_id,   -- compatibility alias for existing queries
                product_id,
                warehouse_id,
                quantity,
                reserved_quantity,
                available_quantity,
                average_cost,
                last_updated
            FROM inventory_stock
        $v$;
        RAISE NOTICE 'Recreated view current_inventory';
    ELSE
        RAISE NOTICE 'current_inventory already present; not recreated';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 7. Reapply grants
--
-- Dropping a function drops its privileges, so the ACLs from 20260901 section 6
-- must be restored: not callable by PUBLIC or anon, callable by authenticated and
-- service_role. erp_rollup_product_stock stays internal (trigger use only).
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_order_lines','erp_reserve_inventory','erp_release_inventory',
                             'erp_apply_stock_movement','erp_transfer_stock')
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

-- Internal helper: not client-callable.
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'erp_rollup_product_stock'
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', v_fn); END IF;
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 8. Post-flight assertions
--
-- Proves no rows were lost, the types changed, the generated column is back, the
-- rollup trigger was successfully recreated, and stock_available still agrees with
-- the recomputed rollup.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_before BIGINT;
    v_after BIGINT;
    v_problems TEXT[] := ARRAY[]::TEXT[];
    v_drift BIGINT;
BEGIN
    -- 8a. Row counts unchanged.
    SELECT n INTO v_before FROM _preflight_counts WHERE label = 'inventory_stock';
    SELECT COUNT(*) INTO v_after FROM inventory_stock;
    IF v_before <> v_after THEN
        RAISE EXCEPTION 'ROW LOSS: inventory_stock had % rows, now has %', v_before, v_after;
    END IF;

    SELECT n INTO v_before FROM _preflight_counts WHERE label = 'inventory_transactions';
    SELECT COUNT(*) INTO v_after FROM inventory_transactions;
    IF v_before <> v_after THEN
        RAISE EXCEPTION 'ROW LOSS: inventory_transactions had % rows, now has %', v_before, v_after;
    END IF;

    -- 8b. Types are numeric.
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema='public'
           AND ((table_name='inventory_stock'
                 AND column_name IN ('quantity','reserved_quantity','available_quantity'))
             OR (table_name='inventory_transactions' AND column_name='quantity')
             OR (table_name='invoice_items' AND column_name='quantity'))
           AND data_type <> 'numeric'
    ) THEN
        v_problems := array_append(v_problems, 'a quantity column is still not numeric');
    END IF;

    -- 8c. available_quantity is generated again.
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
         WHERE table_schema='public' AND table_name='inventory_stock'
           AND column_name='available_quantity' AND is_generated='ALWAYS'
    ) THEN
        v_problems := array_append(v_problems, 'available_quantity is not GENERATED ALWAYS');
    END IF;

    -- 8d. The rollup trigger dropped in section 2 was recreated in section 4b.
    --     It cannot survive on its own: the type change requires dropping it.
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
         WHERE c.relname='inventory_stock' AND t.tgname='trg_inventory_stock_rollup'
           AND NOT t.tgisinternal
    ) THEN
        v_problems := array_append(v_problems, 'trg_inventory_stock_rollup is missing');
    END IF;

    -- 8e. products.stock_available still equals the recomputed rollup.
    --     Wrapped in a subquery: GROUP BY ... HAVING yields one row per drifting
    --     product, so COUNT(*) has to be taken over that set, not inside it.
    SELECT COUNT(*) INTO v_drift FROM (
        SELECT p.id
          FROM products p
          LEFT JOIN inventory_stock s ON s.product_id = p.id
         GROUP BY p.id, p.stock_available
        HAVING p.stock_available IS DISTINCT FROM COALESCE(SUM(s.available_quantity), 0)
    ) drifted;

    IF COALESCE(v_drift, 0) > 0 THEN
        v_problems := array_append(v_problems,
            v_drift || ' products whose stock_available disagrees with the rollup');
    END IF;

    IF array_length(v_problems, 1) > 0 THEN
        RAISE WARNING 'Fractional-quantity migration completed with issues: %',
            array_to_string(v_problems, '; ');
    ELSE
        RAISE NOTICE 'Fractional quantities ready. % inventory_stock rows preserved. '
                     'Next: erp_create_invoice.', v_after;
    END IF;

    DROP TABLE IF EXISTS _preflight_counts;
END;
$$;
