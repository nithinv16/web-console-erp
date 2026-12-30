-- Stock cost kept so the ledger's inventory account (F15) agrees with stock on hand.
--
-- (a) Cost to 4 places (inventory_stock.average_cost, inventory_transactions.unit_cost).
-- (b) erp_stock_movement_core: stock coming in with no cost comes in at the average cost
--     on hand (what it adds to the stock value); with nothing on hand at a cost it stays
--     without one.
-- (c) erp_cancel_invoice: goods coming back on a cancelled bill come back at the cost they
--     left at.
--
-- Its own migration (and transaction) so the table rewrite of (a) does not hold its locks
-- while the ledger migration puts triggers on the billing tables.

BEGIN;
-- Both stock tables locked at once (NOWAIT, retried every 50 ms in a subtransaction that
-- lets go on failure), so this never waits while holding a lock that billing needs.
DO $$
DECLARE v_try INT := 0;
BEGIN
    LOOP
        BEGIN
            LOCK TABLE inventory_stock, inventory_transactions IN ACCESS EXCLUSIVE MODE NOWAIT;
            EXIT;
        EXCEPTION WHEN lock_not_available THEN
            v_try := v_try + 1;
            IF v_try >= 200 THEN RAISE EXCEPTION 'The stock tables stayed busy for 10 seconds; run the migration again'; END IF;
            PERFORM pg_sleep(0.05);
        END;
    END LOOP;
END;
$$;

-- (a) Cost kept to 4 places: at 2 places the weighted average drifts away from the
--     movements that make it (3 at ₹10 + 3 at ₹10.01 = ₹10.005, stored as ₹10.01).
--     current_inventory depends on average_cost, so it is dropped and made again as it was.
DO $$
DECLARE v_other TEXT;
BEGIN
    SELECT string_agg(DISTINCT v.relname, ', ') INTO v_other
      FROM pg_depend d JOIN pg_rewrite r ON r.oid = d.objid JOIN pg_class v ON v.oid = r.ev_class
      JOIN pg_class t ON t.oid = d.refobjid
     WHERE t.relname IN ('inventory_stock', 'inventory_transactions') AND t.relnamespace = 'public'::regnamespace
       AND v.relname NOT IN ('inventory_stock', 'inventory_transactions', 'current_inventory');
    IF v_other IS NOT NULL THEN RAISE EXCEPTION 'Unexpected views on the stock tables: %', v_other; END IF;
END;
$$;
DROP VIEW IF EXISTS public.current_inventory;
ALTER TABLE inventory_stock ALTER COLUMN average_cost TYPE NUMERIC(14,4);
ALTER TABLE inventory_transactions ALTER COLUMN unit_cost TYPE NUMERIC(14,4);
CREATE VIEW public.current_inventory WITH (security_invoker = true) AS
 SELECT inventory_stock.id,
    inventory_stock.seller_id,
    inventory_stock.seller_id AS company_id,
    inventory_stock.product_id,
    inventory_stock.warehouse_id,
    inventory_stock.quantity,
    inventory_stock.reserved_quantity,
    inventory_stock.available_quantity,
    inventory_stock.average_cost,
    inventory_stock.last_updated
   FROM inventory_stock;
GRANT ALL ON public.current_inventory TO anon, authenticated, service_role;

-- (b) Stock coming in with no cost (a count up, a return) comes in at the average cost
--     already on hand, which is what it adds to the stock value. With nothing on hand at a
--     cost it stays without one (shown as an exception, never guessed). Otherwise as live.
CREATE OR REPLACE FUNCTION public.erp_stock_movement_core(p_seller_id uuid, p_product_id uuid, p_warehouse_id uuid, p_transaction_type text, p_quantity numeric, p_unit_cost numeric DEFAULT NULL::numeric, p_reference_type text DEFAULT NULL::text, p_reference_id uuid DEFAULT NULL::uuid, p_batch_number text DEFAULT NULL::text, p_expiry_date date DEFAULT NULL::date, p_notes text DEFAULT NULL::text, p_created_by uuid DEFAULT NULL::uuid, p_consume_reservation numeric DEFAULT 0)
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
                -- In at the average on hand (0 = no cost known).
                v_cost := NULLIF(v_row.average_cost, 0);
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

-- (c) Cancelling a bill: goods coming back come back at the cost they left at, so COGS and
--     inventory are reversed by the same amount. Goods going out again (a cancelled credit
--     note) leave at today's average. Otherwise as live.
CREATE OR REPLACE FUNCTION public.erp_cancel_invoice(p_seller_id uuid, p_invoice_id uuid, p_reason text DEFAULT NULL::text, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing  JSONB;
    v_invoice   RECORD;
    v_original  RECORD;
    v_txn       RECORD;
    v_reversed  INT := 0;
    v_result    JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'cancel_invoice', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;
    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.status = 'cancelled' THEN
        RAISE EXCEPTION '% is already cancelled', v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF COALESCE(v_invoice.paid_amount, 0) > 0 OR EXISTS (
        SELECT 1 FROM payments WHERE invoice_id = p_invoice_id
           AND COALESCE(status, 'completed') <> 'cancelled') THEN
        RAISE EXCEPTION '% has payments recorded; raise a credit note instead of cancelling',
            v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM invoices WHERE reverses_invoice_id = p_invoice_id
                  AND status <> 'cancelled') THEN
        RAISE EXCEPTION '% has credit notes; cancel those first', v_invoice.invoice_number
            USING ERRCODE = '23514';
    END IF;
    -- Reverse stock: inbound reversals first so an outbound reversal can use them.
    FOR v_txn IN
        SELECT * FROM inventory_transactions
         WHERE seller_id = p_seller_id AND reference_id = p_invoice_id
           AND reference_type IN ('invoice', 'offline_invoice_adjustment', 'credit_note')
         ORDER BY CASE WHEN transaction_type = 'in' THEN 1 ELSE 0 END, product_id
    LOOP
        PERFORM erp_apply_stock_movement(
            p_seller_id, v_txn.product_id, v_txn.warehouse_id,
            CASE WHEN v_txn.transaction_type = 'in' THEN 'out' ELSE 'in' END,
            v_txn.quantity, CASE WHEN v_txn.transaction_type = 'in' THEN NULL ELSE v_txn.unit_cost END,
            'invoice_cancellation', p_invoice_id, v_txn.batch_number,
            v_txn.expiry_date, 'Reversal on cancelling ' || v_invoice.invoice_number,
            p_created_by, 0);
        v_reversed := v_reversed + 1;
    END LOOP;
    UPDATE invoices
       SET status = 'cancelled',
           cancelled_at = NOW(),
           cancellation_reason = NULLIF(TRIM(COALESCE(p_reason, '')), ''),
           updated_at = NOW()
     WHERE id = p_invoice_id;
    -- Cancelling a credit note gives the credit back to its invoice.
    IF v_invoice.reverses_invoice_id IS NOT NULL THEN
        SELECT * INTO v_original FROM invoices WHERE id = v_invoice.reverses_invoice_id FOR UPDATE;
        UPDATE invoices
           SET credited_amount = GREATEST(0, COALESCE(credited_amount, 0)
                                             - LEAST(-v_invoice.total_amount, COALESCE(credited_amount, 0))),
               updated_at = NOW()
         WHERE id = v_original.id;
        UPDATE invoices
           SET status = erp_settlement_status(status, total_amount, paid_amount, credited_amount)
         WHERE id = v_original.id;
    END IF;
    v_result := jsonb_build_object(
        'invoice_id', p_invoice_id,
        'invoice_number', v_invoice.invoice_number,
        'status', 'cancelled',
        'stock_movements_reversed', v_reversed);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'cancel_invoice', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$function$;

COMMIT;
