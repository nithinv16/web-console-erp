-- Orders hold stock from confirmation, and every sale records its cost
--
-- 1. ORDER CONFIRMATION RESERVES STOCK (same transaction)
--    The retailer app, the seller screens, the admin console and the console all change
--    orders.status directly. Until now only the console's "Reserve Stock" button touched
--    the ERP, so a confirmed order of 3 left all 50 units on sale; the POS could sell
--    them and the order then failed to reserve. A BEFORE trigger on orders now keeps the
--    ERP in step with the status, inside the same UPDATE:
--      -> confirmed / accepted / processing / picked_up / in_transit / out_for_delivery
--         reserve every line that is one of the seller's products. When the SELLER
--         confirms and the stock is not there, the confirmation is refused ("Not enough
--         stock for this order: ...", prefixed INSUFFICIENT_STOCK: in the style of the
--         retailer app's SELLER_OUT_OF_AREA code so a future app build can show it). Any other route into those statuses (the delivery
--         partner accepting a batch sets 'accepted', admin changes) never fails on stock:
--         it holds the stock if it can, else leaves the order unreserved.
--      -> shipped / delivered / completed: a reserved order's stock leaves the ledger
--         ('out', reference 'order', consuming the reservation). An order confirmed
--         before this migration (never reserved) takes what is available and never
--         blocks the delivery update.
--      -> cancelled / rejected: a reserved order releases its reservation.
--      Items edited on a reserved order move the reservation with them.
--    Custom lines (no product_id) and other sellers' products are ignored, as before.
--    The ERP commands (erp_reserve_order, erp_ship_order, erp_cancel_order_fulfillment)
--    keep working: an update that changes erp_fulfillment_status itself is left alone.
--    The trigger does not call erp_assert_seller_owner: a retailer cancelling their own
--    order or a delivery partner marking it delivered must still update the stock. RLS
--    already decides who may change an order.
--
-- 2. COST AT SALE
--    Profit used the CURRENT average cost, so a sale's profit changed whenever later
--    purchases moved the average. Outbound movements now record the average cost at the
--    moment of the movement in inventory_transactions.unit_cost (when the caller gives
--    none). Reports cost each sale from its own movements.
--
-- erp_apply_stock_movement keeps its signature and owner check; its body moves into
-- erp_stock_movement_core (no owner check, not callable by clients), which the order
-- trigger also uses. Bodies are the LIVE definitions (24 Dec 2026) plus the changes above.
--
-- Depends on: 20260901000000 / 20260916000001 (erp_apply_stock_movement, orders.erp_*),
-- 20261223000000 (products stock trigger; unaffected).

BEGIN;

-- 1. Movement core: the live body without the owner check, recording cost on outbound --
CREATE OR REPLACE FUNCTION public.erp_stock_movement_core(
    p_seller_id uuid, p_product_id uuid, p_warehouse_id uuid, p_transaction_type text,
    p_quantity numeric, p_unit_cost numeric DEFAULT NULL::numeric,
    p_reference_type text DEFAULT NULL::text, p_reference_id uuid DEFAULT NULL::uuid,
    p_batch_number text DEFAULT NULL::text, p_expiry_date date DEFAULT NULL::date,
    p_notes text DEFAULT NULL::text, p_created_by uuid DEFAULT NULL::uuid,
    p_consume_reservation numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_row RECORD;
    v_new_quantity NUMERIC(14,3);
    v_new_reserved NUMERIC(14,3);
    v_new_avg NUMERIC;
    v_txn_id UUID;
    v_is_inbound BOOLEAN;
    v_cost NUMERIC := p_unit_cost;
BEGIN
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
            -- Cost of goods leaving at this moment (0 = no cost known).
            v_cost := COALESCE(p_unit_cost, NULLIF(v_row.average_cost, 0));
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
        v_cost, p_reference_type, p_reference_id, p_batch_number, p_expiry_date, p_notes, p_created_by)
    RETURNING id INTO v_txn_id;
    RETURN jsonb_build_object('transaction_id', v_txn_id, 'quantity', v_new_quantity,
        'reserved_quantity', v_new_reserved);
END;
$function$;

REVOKE ALL ON FUNCTION public.erp_stock_movement_core(uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, date, text, uuid, numeric)
    FROM PUBLIC, anon, authenticated;

-- 2. The public command: owner check, then the core ------------------------------------
CREATE OR REPLACE FUNCTION public.erp_apply_stock_movement(
    p_seller_id uuid, p_product_id uuid, p_warehouse_id uuid, p_transaction_type text,
    p_quantity numeric, p_unit_cost numeric DEFAULT NULL::numeric,
    p_reference_type text DEFAULT NULL::text, p_reference_id uuid DEFAULT NULL::uuid,
    p_batch_number text DEFAULT NULL::text, p_expiry_date date DEFAULT NULL::date,
    p_notes text DEFAULT NULL::text, p_created_by uuid DEFAULT NULL::uuid,
    p_consume_reservation numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN erp_stock_movement_core(p_seller_id, p_product_id, p_warehouse_id, p_transaction_type,
        p_quantity, p_unit_cost, p_reference_type, p_reference_id, p_batch_number, p_expiry_date,
        p_notes, p_created_by, p_consume_reservation);
END;
$function$;

-- 3. Order lines from an items JSON, limited to the seller's own products ---------------
--    Same parsing as erp_order_lines (product_id / productId / product / id; quantity /
--    qty / count), but from the row being written, so BEFORE triggers see the new items.
CREATE OR REPLACE FUNCTION public.erp_order_lines_json(p_seller_id uuid, p_items jsonb)
 RETURNS TABLE(product_id uuid, quantity numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
        RETURN;
    END IF;
    RETURN QUERY
    SELECT parsed.pid::UUID, SUM(parsed.line_qty)::NUMERIC(14,3)
    FROM (
        SELECT COALESCE(elem ->> 'product_id', elem ->> 'productId', elem ->> 'product', elem ->> 'id') AS pid,
               NULLIF(GREATEST(
                   COALESCE(NULLIF(elem ->> 'quantity', '')::NUMERIC, 0),
                   COALESCE(NULLIF(elem ->> 'qty', '')::NUMERIC, 0),
                   COALESCE(NULLIF(elem ->> 'count', '')::NUMERIC, 0)), 0) AS line_qty
        FROM jsonb_array_elements(p_items) AS elem
    ) parsed
    WHERE parsed.pid ~ '^[0-9a-fA-F-]{36}$'
      AND parsed.line_qty IS NOT NULL AND parsed.line_qty > 0
      AND EXISTS (SELECT 1 FROM products p WHERE p.id = parsed.pid::UUID AND p.seller_id = p_seller_id)
    GROUP BY parsed.pid;
END;
$function$;

REVOKE ALL ON FUNCTION public.erp_order_lines_json(uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- 4. Reserve / release helpers used by the trigger ---------------------------------------
CREATE OR REPLACE FUNCTION public.erp_order_reserve_lines(p_seller_id uuid, p_warehouse_id uuid, p_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_line RECORD;
    v_row RECORD;
    v_name TEXT;
    v_count INTEGER := 0;
BEGIN
    FOR v_line IN SELECT * FROM erp_order_lines_json(p_seller_id, p_items) ORDER BY product_id LOOP
        SELECT * INTO v_row FROM inventory_stock
         WHERE seller_id = p_seller_id AND product_id = v_line.product_id AND warehouse_id = p_warehouse_id
         FOR UPDATE;
        IF v_row IS NULL OR v_row.quantity - COALESCE(v_row.reserved_quantity, 0) < v_line.quantity THEN
            SELECT name INTO v_name FROM products WHERE id = v_line.product_id;
            RAISE EXCEPTION 'INSUFFICIENT_STOCK: Not enough stock for this order: % has % available, % ordered',
                COALESCE(v_name, v_line.product_id::text),
                COALESCE(v_row.quantity - COALESCE(v_row.reserved_quantity, 0), 0), v_line.quantity
                USING ERRCODE = '23514';
        END IF;
        UPDATE inventory_stock
           SET reserved_quantity = COALESCE(reserved_quantity, 0) + v_line.quantity, last_updated = NOW()
         WHERE id = v_row.id;
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.erp_order_release_lines(p_seller_id uuid, p_warehouse_id uuid, p_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_line RECORD;
BEGIN
    FOR v_line IN SELECT * FROM erp_order_lines_json(p_seller_id, p_items) ORDER BY product_id LOOP
        UPDATE inventory_stock
           SET reserved_quantity = GREATEST(0, COALESCE(reserved_quantity, 0) - v_line.quantity), last_updated = NOW()
         WHERE seller_id = p_seller_id AND product_id = v_line.product_id AND warehouse_id = p_warehouse_id;
    END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.erp_order_reserve_lines(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.erp_order_release_lines(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;

-- 5. The order trigger ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_orders_sync_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    c_active CONSTANT TEXT[] := ARRAY['confirmed','accepted','processing','picked_up','in_transit','out_for_delivery'];
    c_done   CONSTANT TEXT[] := ARRAY['shipped','delivered','completed'];
    c_cancel CONSTANT TEXT[] := ARRAY['cancelled','rejected'];
    v_fs     TEXT := COALESCE(NEW.erp_fulfillment_status, 'unfulfilled');
    v_held   BOOLEAN;
    v_wh     UUID;
    v_line   RECORD;
    v_row    RECORD;
    v_take   NUMERIC;
    v_moved  INTEGER := 0;
    v_note   TEXT;
BEGIN
    IF NEW.seller_id IS NULL THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        -- An ERP command (erp_reserve_order / erp_ship_order / erp_cancel_order_fulfillment)
        -- changed the fulfilment in this very update: it already moved the stock.
        IF v_fs IS DISTINCT FROM COALESCE(OLD.erp_fulfillment_status, 'unfulfilled') THEN
            RETURN NEW;
        END IF;
        v_held := v_fs IN ('reserved','picking','packed') AND COALESCE(OLD.erp_reserved, FALSE);
        -- Items edited on a reserved order (seller, admin, or the retailer through
        -- retailer_edit_order): release the old lines, reserve the new ones. An edit that
        -- needs more stock than is free is refused, like a confirmation.
        IF v_held AND NEW.items IS DISTINCT FROM OLD.items THEN
            PERFORM erp_order_release_lines(NEW.seller_id, OLD.erp_warehouse_id, OLD.items);
            PERFORM erp_order_reserve_lines(NEW.seller_id, OLD.erp_warehouse_id, NEW.items);
        END IF;
        IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
            RETURN NEW;
        END IF;
    ELSE
        v_held := FALSE;
    END IF;

    v_wh := COALESCE(NEW.erp_warehouse_id,
                     (SELECT id FROM warehouses WHERE seller_id = NEW.seller_id AND is_default
                       ORDER BY created_at LIMIT 1));
    v_note := 'Order ' || COALESCE(NULLIF(to_jsonb(NEW) ->> 'order_number', ''), NEW.id::text);

    IF NEW.status = ANY (c_active) AND v_fs = 'unfulfilled' AND NOT v_held THEN
        IF NOT EXISTS (SELECT 1 FROM erp_order_lines_json(NEW.seller_id, NEW.items)) THEN
            RETURN NEW;  -- only custom lines: nothing in the ledger to hold
        END IF;
        IF NEW.status = 'confirmed' THEN
            -- The seller accepting the order: refuse it when the stock is not there.
            IF v_wh IS NULL THEN
                RAISE EXCEPTION 'INSUFFICIENT_STOCK: Not enough stock for this order: the seller has no stock recorded'
                    USING ERRCODE = '23514';
            END IF;
            PERFORM erp_order_reserve_lines(NEW.seller_id, v_wh, NEW.items);
        ELSE
            -- Any other route into an active status (a delivery partner accepting the
            -- batch, an admin moving the order on) must not fail on stock: hold what can
            -- be held, otherwise leave the order unreserved; delivery then takes what is free.
            BEGIN
                IF v_wh IS NULL THEN
                    RETURN NEW;
                END IF;
                PERFORM erp_order_reserve_lines(NEW.seller_id, v_wh, NEW.items);
            EXCEPTION WHEN check_violation THEN
                RAISE WARNING 'Order %: stock not reserved on status %: %', NEW.id, NEW.status, SQLERRM;
                RETURN NEW;
            END;
        END IF;
        NEW.erp_fulfillment_status := 'reserved';
        NEW.erp_reserved := TRUE;
        NEW.erp_warehouse_id := v_wh;

    ELSIF NEW.status = ANY (c_done) THEN
        IF v_held THEN
            FOR v_line IN SELECT * FROM erp_order_lines_json(NEW.seller_id, NEW.items) ORDER BY product_id LOOP
                PERFORM erp_stock_movement_core(NEW.seller_id, v_line.product_id, NEW.erp_warehouse_id, 'out',
                    v_line.quantity, NULL, 'order', NEW.id, NULL, NULL, v_note || ' ' || NEW.status,
                    auth.uid(), v_line.quantity);
            END LOOP;
            NEW.erp_reserved := FALSE;
            NEW.erp_fulfillment_status := CASE WHEN NEW.status = 'shipped' THEN 'shipped' ELSE 'delivered' END;
        ELSIF v_fs = 'unfulfilled' AND v_wh IS NOT NULL THEN
            -- Never reserved (confirmed before this trigger existed, or delivered straight
            -- from 'placed'). Take what is free; a delivery that already happened must not
            -- be blocked by the stock count.
            FOR v_line IN SELECT * FROM erp_order_lines_json(NEW.seller_id, NEW.items) ORDER BY product_id LOOP
                SELECT * INTO v_row FROM inventory_stock
                 WHERE seller_id = NEW.seller_id AND product_id = v_line.product_id AND warehouse_id = v_wh;
                v_take := LEAST(v_line.quantity,
                                GREATEST(COALESCE(v_row.quantity - COALESCE(v_row.reserved_quantity, 0), 0), 0));
                IF v_take > 0 THEN
                    PERFORM erp_stock_movement_core(NEW.seller_id, v_line.product_id, v_wh, 'out', v_take,
                        NULL, 'order', NEW.id, NULL, NULL, v_note || ' ' || NEW.status, auth.uid(), 0);
                    v_moved := v_moved + 1;
                END IF;
                IF v_take < v_line.quantity THEN
                    RAISE WARNING 'Order %: only % of % units of product % were in stock at delivery',
                        NEW.id, v_take, v_line.quantity, v_line.product_id;
                END IF;
            END LOOP;
            IF v_moved > 0 THEN
                NEW.erp_fulfillment_status := CASE WHEN NEW.status = 'shipped' THEN 'shipped' ELSE 'delivered' END;
                NEW.erp_warehouse_id := v_wh;
            END IF;
        END IF;

    ELSIF NEW.status = ANY (c_cancel) AND v_held THEN
        PERFORM erp_order_release_lines(NEW.seller_id, NEW.erp_warehouse_id, NEW.items);
        NEW.erp_fulfillment_status := 'cancelled';
        NEW.erp_reserved := FALSE;
    END IF;

    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.erp_orders_sync_stock() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_sync_stock ON public.orders;
CREATE TRIGGER trg_orders_sync_stock
    BEFORE INSERT OR UPDATE OF status, items ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.erp_orders_sync_stock();

COMMIT;
