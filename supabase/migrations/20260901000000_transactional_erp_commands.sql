-- =============================================================================
-- Transactional ERP command layer (shared marketplace tables)
-- =============================================================================
--
-- The ERP is an extension of the seller console: it reserves, ships and bills the
-- SAME `orders` / `order_items` / `products` rows the console uses. Per-warehouse
-- stock lives in `inventory_stock` (created by 20260831000000_erp_schema_seller_
-- scoped.sql); `products.stock_available` is a derived rollup maintained by a
-- trigger there.
--
-- WHY THIS LAYER EXISTS
--
--   1. Lost updates / overselling: reservations were read-modify-write.
--   2. Partial commits: multi-step order/invoice/payment writes were separate HTTP
--      calls with only best-effort compensation.
--
-- Each function runs in one transaction, locks rows in a deterministic order,
-- validates state inside the UPDATE predicate, and enforces seller ownership.
--
-- TENANCY: seller_id = auth.uid() = seller_details.user_id = orders.seller_id.
--
-- SAFETY:
--   * SECURITY DEFINER, pinned search_path, EXECUTE revoked from PUBLIC/anon.
--   * Row variables declared RECORD (types resolve at run time, so install never
--     fails on a not-yet-created table).
--   * Multi-row locks ordered by product_id to avoid deadlocks.
--
-- ORDER LIFECYCLE ON THE SHARED `orders` TABLE
--   orders.status stays the marketplace set (pending/confirmed/shipped/...).
--   ERP fulfilment detail lives in orders.erp_fulfillment_status
--   (unfulfilled -> reserved -> picking -> packed -> shipped -> delivered), so ERP
--   progress never overwrites the status the console/customer sees.
--
-- ORDER LINE ITEMS LIVE IN orders.items (JSONB ARRAY)
--   This database stores line items as a JSON array on orders.items, NOT in an
--   order_items table (which exists but is empty/legacy). Each element carries
--   product_id, quantity and price. erp_order_lines() below normalises that array
--   into (product_id, quantity) rows, tolerating alternate key spellings, so the
--   fulfilment commands have a single place to read from.
--
-- Idempotent. Run AFTER the schema migration.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Preflight
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_expected TEXT[] := ARRAY[
        'seller_details','products','orders','order_items',
        'inventory_stock','inventory_transactions','invoices','payments','work_orders'
    ];
    v_table TEXT;
    v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
    FOREACH v_table IN ARRAY v_expected LOOP
        IF to_regclass('public.' || v_table) IS NULL THEN
            v_missing := array_append(v_missing, v_table);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE WARNING 'ERP commands installed, but these tables are missing: %. Run the schema migration first.',
            array_to_string(v_missing, ', ');
    ELSE
        RAISE NOTICE 'Preflight OK: ERP command prerequisites present.';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 0. Supporting objects
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS erp_operation_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL,
    operation TEXT NOT NULL,
    request_id TEXT NOT NULL,
    result JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT erp_operation_log_unique UNIQUE (seller_id, operation, request_id)
);
CREATE INDEX IF NOT EXISTS idx_erp_operation_log_created ON erp_operation_log (created_at DESC);
ALTER TABLE erp_operation_log ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS erp_document_sequences (
    seller_id UUID NOT NULL,
    doc_type TEXT NOT NULL,
    period TEXT NOT NULL,
    last_value BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (seller_id, doc_type, period)
);
ALTER TABLE erp_document_sequences ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_column_is_generated(p_table TEXT, p_column TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE((SELECT is_generated = 'ALWAYS' FROM information_schema.columns
                      WHERE table_schema='public' AND table_name=p_table AND column_name=p_column LIMIT 1), FALSE);
$$;

CREATE OR REPLACE FUNCTION erp_is_service_caller()
RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_role TEXT;
BEGIN
    BEGIN v_role := current_setting('request.jwt.claim.role', TRUE);
    EXCEPTION WHEN OTHERS THEN v_role := NULL; END;
    IF v_role IS NULL THEN
        BEGIN v_role := (current_setting('request.jwt.claims', TRUE)::jsonb) ->> 'role';
        EXCEPTION WHEN OTHERS THEN v_role := NULL; END;
    END IF;
    RETURN COALESCE(v_role, '') = 'service_role'
        OR current_user IN ('postgres', 'service_role', 'supabase_admin');
END;
$$;

-- Ownership guard. The tenant is the seller's auth user id, which is exactly what
-- orders.seller_id / products.seller_id already store, so the check is direct.
CREATE OR REPLACE FUNCTION erp_assert_seller_owner(p_seller_id UUID)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_is_seller BOOLEAN := FALSE;
BEGIN
    IF p_seller_id IS NULL THEN
        RAISE EXCEPTION 'seller_id is required' USING ERRCODE = '22004';
    END IF;

    IF erp_is_service_caller() THEN
        RETURN;
    END IF;

    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    IF p_seller_id <> v_uid THEN
        RAISE EXCEPTION 'Access denied for seller %', p_seller_id USING ERRCODE = '42501';
    END IF;

    IF to_regclass('public.seller_details') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM seller_details WHERE user_id = $1)'
          INTO v_is_seller USING v_uid;
        IF NOT v_is_seller THEN
            RAISE EXCEPTION 'No seller_details record for the current user' USING ERRCODE = '42501';
        END IF;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION erp_next_document_number(
    p_seller_id UUID, p_doc_type TEXT, p_prefix TEXT DEFAULT NULL, p_period TEXT DEFAULT NULL)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_period TEXT := COALESCE(p_period, to_char(NOW(), 'YYYYMMDD'));
    v_prefix TEXT := COALESCE(p_prefix, UPPER(p_doc_type));
    v_next BIGINT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    INSERT INTO erp_document_sequences (seller_id, doc_type, period, last_value)
    VALUES (p_seller_id, p_doc_type, v_period, 1)
    ON CONFLICT (seller_id, doc_type, period)
    DO UPDATE SET last_value = erp_document_sequences.last_value + 1
    RETURNING last_value INTO v_next;
    RETURN v_prefix || '-' || v_period || '-' || LPAD(v_next::TEXT, 4, '0');
END;
$$;

CREATE OR REPLACE FUNCTION erp_lookup_operation(p_seller_id UUID, p_operation TEXT, p_request_id TEXT)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT result FROM erp_operation_log
     WHERE seller_id=p_seller_id AND operation=p_operation AND request_id=p_request_id;
$$;

-- Normalise orders.items (JSONB array) into (product_id, quantity) rows,
-- aggregated per product. Tolerates key spellings product_id/productId/product/id
-- and quantity/qty/count. A row is skipped if it has no resolvable product id or a
-- non-positive quantity.
CREATE OR REPLACE FUNCTION erp_order_lines(p_order_id UUID)
RETURNS TABLE (product_id UUID, quantity INTEGER)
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
           SUM(parsed.line_qty)::INTEGER AS quantity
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
            ), 0)::INTEGER AS line_qty
        FROM jsonb_array_elements(v_items) AS elem
    ) parsed
    WHERE parsed.pid IS NOT NULL
      AND parsed.pid ~ '^[0-9a-fA-F-]{36}$'   -- guard against non-UUID product refs
      AND parsed.line_qty IS NOT NULL
      AND parsed.line_qty > 0
    GROUP BY parsed.pid;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Inventory primitives (operate on inventory_stock, keyed to products.id)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_reserve_inventory(
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_quantity INTEGER)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_row RECORD;
    v_available INTEGER;
    v_new_reserved INTEGER;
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
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_quantity INTEGER)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_row RECORD;
    v_new_reserved INTEGER;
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

-- Ledger row + balance in one transaction. p_consume_reservation releases the
-- order's own reservation in the same locked update so shipping cannot fail
-- against stock already committed to the order.
CREATE OR REPLACE FUNCTION erp_apply_stock_movement(
    p_seller_id UUID, p_product_id UUID, p_warehouse_id UUID, p_transaction_type TEXT,
    p_quantity INTEGER, p_unit_cost NUMERIC DEFAULT NULL, p_reference_type TEXT DEFAULT NULL,
    p_reference_id UUID DEFAULT NULL, p_batch_number TEXT DEFAULT NULL, p_expiry_date DATE DEFAULT NULL,
    p_notes TEXT DEFAULT NULL, p_created_by UUID DEFAULT NULL, p_consume_reservation INTEGER DEFAULT 0)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_row RECORD;
    v_new_quantity INTEGER;
    v_new_reserved INTEGER;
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

CREATE OR REPLACE FUNCTION erp_transfer_stock(
    p_seller_id UUID, p_product_id UUID, p_from_warehouse_id UUID, p_to_warehouse_id UUID,
    p_quantity INTEGER, p_created_by UUID DEFAULT NULL, p_batch_number TEXT DEFAULT NULL,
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
-- 3. Order fulfilment on the shared `orders` table
--
-- Reserve stock for a marketplace order. Warehouse is chosen by the caller, or the
-- order's erp_warehouse_id, or the seller default. Aggregates per product and
-- locks in product_id order.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_reserve_order(
    p_seller_id UUID, p_order_id UUID, p_warehouse_id UUID DEFAULT NULL, p_user_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_order RECORD;
    v_item RECORD;
    v_warehouse UUID;
    v_reserved INTEGER := 0;
    v_updated INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    SELECT * INTO v_order FROM orders WHERE id = p_order_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_order IS NULL THEN
        RAISE EXCEPTION 'Order % not found', p_order_id USING ERRCODE = 'P0002';
    END IF;

    IF COALESCE(v_order.erp_fulfillment_status, 'unfulfilled') <> 'unfulfilled' THEN
        RAISE EXCEPTION 'Order % is already %', p_order_id, v_order.erp_fulfillment_status
            USING ERRCODE = '23514';
    END IF;

    v_warehouse := COALESCE(p_warehouse_id, v_order.erp_warehouse_id, erp_ensure_default_warehouse(p_seller_id));

    -- Line items come from orders.items (JSON), normalised and aggregated per
    -- product, locked in product_id order.
    FOR v_item IN
        SELECT product_id, quantity FROM erp_order_lines(p_order_id) ORDER BY product_id
    LOOP
        PERFORM erp_reserve_inventory(p_seller_id, v_item.product_id, v_warehouse, v_item.quantity);
        v_reserved := v_reserved + 1;
    END LOOP;

    IF v_reserved = 0 THEN
        RAISE EXCEPTION 'Order % has no resolvable line items in orders.items', p_order_id
            USING ERRCODE = '23514';
    END IF;

    UPDATE orders
       SET erp_fulfillment_status = 'reserved', erp_reserved = TRUE,
           erp_warehouse_id = v_warehouse, updated_at = NOW()
     WHERE id = p_order_id AND seller_id = p_seller_id
       AND COALESCE(erp_fulfillment_status, 'unfulfilled') = 'unfulfilled';

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN
        RAISE EXCEPTION 'Order % changed concurrently; please retry', p_order_id USING ERRCODE = '40001';
    END IF;

    RETURN jsonb_build_object('order_id', p_order_id, 'erp_fulfillment_status', 'reserved',
        'warehouse_id', v_warehouse, 'products_reserved', v_reserved);
END;
$$;

-- Cancel ERP fulfilment: release any reservation and mark cancelled. Does NOT
-- change orders.status; that is the console/customer-facing field.
CREATE OR REPLACE FUNCTION erp_cancel_order_fulfillment(
    p_seller_id UUID, p_order_id UUID, p_user_id UUID DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_order RECORD;
    v_item RECORD;
    v_updated INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    SELECT * INTO v_order FROM orders WHERE id = p_order_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_order IS NULL THEN
        RAISE EXCEPTION 'Order % not found', p_order_id USING ERRCODE = 'P0002';
    END IF;

    IF COALESCE(v_order.erp_fulfillment_status,'unfulfilled') = 'cancelled' THEN
        RETURN jsonb_build_object('order_id', p_order_id, 'erp_fulfillment_status', 'cancelled', 'already', TRUE);
    END IF;

    IF v_order.erp_fulfillment_status IN ('shipped','delivered') THEN
        RAISE EXCEPTION 'Cannot cancel a % order fulfilment', v_order.erp_fulfillment_status
            USING ERRCODE = '23514';
    END IF;

    -- Release the reservation only if the order is still holding one (i.e. not yet
    -- shipped). Full ordered quantity, since JSON lines have no partial-ship state.
    IF COALESCE(v_order.erp_reserved, FALSE) THEN
        FOR v_item IN
            SELECT product_id, quantity FROM erp_order_lines(p_order_id) ORDER BY product_id
        LOOP
            IF v_item.quantity > 0 THEN
                PERFORM erp_release_inventory(p_seller_id, v_item.product_id,
                    v_order.erp_warehouse_id, v_item.quantity);
            END IF;
        END LOOP;
    END IF;

    UPDATE orders
       SET erp_fulfillment_status = 'cancelled', erp_reserved = FALSE, updated_at = NOW()
     WHERE id = p_order_id AND seller_id = p_seller_id
       AND COALESCE(erp_fulfillment_status,'unfulfilled') = COALESCE(v_order.erp_fulfillment_status,'unfulfilled');

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN
        RAISE EXCEPTION 'Order % changed concurrently; please retry', p_order_id USING ERRCODE = '40001';
    END IF;

    RETURN jsonb_build_object('order_id', p_order_id, 'erp_fulfillment_status', 'cancelled');
END;
$$;

-- Ship: consume the reservation, write outbound ledger entries, advance ERP
-- fulfilment to 'shipped' and set orders.status = 'shipped' (a real marketplace
-- transition). Ships full ordered quantity net of any already shipped.
CREATE OR REPLACE FUNCTION erp_ship_order(
    p_seller_id UUID, p_order_id UUID, p_user_id UUID DEFAULT NULL,
    p_carrier TEXT DEFAULT NULL, p_tracking_number TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_order RECORD;
    v_item RECORD;
    v_warehouse UUID;
    v_shipped INTEGER := 0;
    v_updated INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    SELECT * INTO v_order FROM orders WHERE id = p_order_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_order IS NULL THEN
        RAISE EXCEPTION 'Order % not found', p_order_id USING ERRCODE = 'P0002';
    END IF;

    IF COALESCE(v_order.erp_fulfillment_status,'unfulfilled') NOT IN ('reserved','picking','packed') THEN
        RAISE EXCEPTION 'Order % must be reserved/picking/packed before shipping (current %)',
            p_order_id, v_order.erp_fulfillment_status USING ERRCODE = '23514';
    END IF;

    v_warehouse := COALESCE(v_order.erp_warehouse_id, erp_ensure_default_warehouse(p_seller_id));

    -- Full-order shipment: JSON line items carry no per-line shipped state, so the
    -- whole ordered quantity ships at once (consuming this order's reservation).
    FOR v_item IN
        SELECT product_id, quantity FROM erp_order_lines(p_order_id) ORDER BY product_id
    LOOP
        PERFORM erp_apply_stock_movement(
            p_seller_id, v_item.product_id, v_warehouse, 'out', v_item.quantity,
            NULL, 'order', p_order_id, NULL, NULL,
            CONCAT_WS(' ', 'Shipped via', p_carrier, 'tracking', p_tracking_number),
            p_user_id, v_item.quantity);
        v_shipped := v_shipped + 1;
    END LOOP;

    IF v_shipped = 0 THEN
        RAISE EXCEPTION 'Order % has nothing to ship', p_order_id USING ERRCODE = '23514';
    END IF;

    UPDATE orders
       SET erp_fulfillment_status = 'shipped', erp_reserved = FALSE,
           status = 'shipped', updated_at = NOW()
     WHERE id = p_order_id AND seller_id = p_seller_id
       AND COALESCE(erp_fulfillment_status,'unfulfilled') = v_order.erp_fulfillment_status;

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN
        RAISE EXCEPTION 'Order % changed concurrently; please retry', p_order_id USING ERRCODE = '40001';
    END IF;

    RETURN jsonb_build_object('order_id', p_order_id, 'status', 'shipped',
        'erp_fulfillment_status', 'shipped', 'products_shipped', v_shipped);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Payment against an invoice (idempotent)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_record_payment(
    p_seller_id UUID, p_invoice_id UUID, p_amount NUMERIC, p_payment_method TEXT DEFAULT NULL,
    p_payment_date DATE DEFAULT NULL, p_reference_number TEXT DEFAULT NULL, p_notes TEXT DEFAULT NULL,
    p_created_by UUID DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_invoice RECORD;
    v_existing JSONB;
    v_payment_id UUID;
    v_payment_number TEXT;
    v_total_paid NUMERIC;
    v_new_status TEXT;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than 0' USING ERRCODE = '22023';
    END IF;

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'record_payment', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    SELECT * INTO v_invoice FROM invoices WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.status = 'cancelled' THEN
        RAISE EXCEPTION 'Cannot record a payment against a cancelled invoice' USING ERRCODE = '23514';
    END IF;
    IF COALESCE(v_invoice.paid_amount,0) + p_amount > COALESCE(v_invoice.total_amount,0) THEN
        RAISE EXCEPTION 'Payment exceeds invoice balance (paid %, total %, attempted %)',
            COALESCE(v_invoice.paid_amount,0), COALESCE(v_invoice.total_amount,0), p_amount
            USING ERRCODE = '23514';
    END IF;

    v_payment_number := erp_next_document_number(p_seller_id, 'payment', 'PAY');

    INSERT INTO payments (
        seller_id, payment_number, payment_type, customer_id, supplier_id,
        invoice_id, amount, payment_method, payment_date, reference_number, notes, status, created_by)
    VALUES (
        p_seller_id, v_payment_number,
        CASE WHEN v_invoice.invoice_type = 'purchase' THEN 'made' ELSE 'received' END,
        v_invoice.customer_id, v_invoice.supplier_id, p_invoice_id, p_amount, p_payment_method,
        COALESCE(p_payment_date, CURRENT_DATE), p_reference_number, p_notes, 'completed', p_created_by)
    RETURNING id INTO v_payment_id;

    SELECT COALESCE(SUM(amount),0) INTO v_total_paid FROM payments
     WHERE invoice_id = p_invoice_id AND seller_id = p_seller_id
       AND COALESCE(status,'completed') <> 'cancelled';

    v_new_status := CASE
        WHEN v_total_paid >= COALESCE(v_invoice.total_amount,0) THEN 'paid'
        WHEN v_total_paid > 0 THEN 'partial'
        ELSE v_invoice.status END;

    IF erp_column_is_generated('invoices', 'balance_amount') THEN
        UPDATE invoices SET paid_amount = v_total_paid, status = v_new_status, updated_at = NOW()
         WHERE id = p_invoice_id AND seller_id = p_seller_id;
    ELSE
        UPDATE invoices SET paid_amount = v_total_paid,
               balance_amount = COALESCE(v_invoice.total_amount,0) - v_total_paid,
               status = v_new_status, updated_at = NOW()
         WHERE id = p_invoice_id AND seller_id = p_seller_id;
    END IF;

    v_result := jsonb_build_object('payment_id', v_payment_id, 'payment_number', v_payment_number,
        'invoice_id', p_invoice_id, 'paid_amount', v_total_paid,
        'balance_amount', COALESCE(v_invoice.total_amount,0) - v_total_paid, 'status', v_new_status);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'record_payment', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Production completion (gated on inventory, idempotent)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_complete_production(
    p_seller_id UUID, p_work_order_id UUID, p_quantity_produced INTEGER, p_warehouse_id UUID,
    p_unit_cost NUMERIC DEFAULT NULL, p_user_id UUID DEFAULT NULL, p_batch_number TEXT DEFAULT NULL,
    p_expiry_date DATE DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_wo RECORD;
    v_existing JSONB;
    v_movement JSONB;
    v_total_produced INTEGER;
    v_new_status TEXT;
    v_result JSONB;
    v_updated INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_quantity_produced IS NULL OR p_quantity_produced <= 0 THEN
        RAISE EXCEPTION 'Produced quantity must be greater than 0' USING ERRCODE = '22023';
    END IF;

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'complete_production', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    SELECT * INTO v_wo FROM work_orders WHERE id = p_work_order_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_wo IS NULL THEN
        RAISE EXCEPTION 'Work order % not found', p_work_order_id USING ERRCODE = 'P0002';
    END IF;
    IF v_wo.status IN ('completed','cancelled') THEN
        RAISE EXCEPTION 'Work order is already %', v_wo.status USING ERRCODE = '23514';
    END IF;

    v_total_produced := COALESCE(v_wo.quantity_produced,0) + p_quantity_produced;
    IF v_total_produced > v_wo.quantity_to_produce THEN
        RAISE EXCEPTION 'Produced quantity % exceeds the planned quantity %',
            v_total_produced, v_wo.quantity_to_produce USING ERRCODE = '23514';
    END IF;

    v_movement := erp_apply_stock_movement(
        p_seller_id, v_wo.product_id, p_warehouse_id, 'in', p_quantity_produced,
        p_unit_cost, 'production', p_work_order_id, p_batch_number, p_expiry_date,
        CONCAT('Finished goods from work order ', v_wo.work_order_number), p_user_id, 0);

    v_new_status := CASE WHEN v_total_produced >= v_wo.quantity_to_produce THEN 'completed' ELSE 'in_progress' END;

    UPDATE work_orders
       SET quantity_produced = v_total_produced, status = v_new_status,
           actual_end_date = CASE WHEN v_new_status='completed' THEN NOW() ELSE actual_end_date END,
           updated_at = NOW()
     WHERE id = p_work_order_id AND seller_id = p_seller_id AND status = v_wo.status;

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN
        RAISE EXCEPTION 'Work order % changed concurrently; please retry', p_work_order_id USING ERRCODE = '40001';
    END IF;

    v_result := jsonb_build_object('work_order_id', p_work_order_id, 'status', v_new_status,
        'quantity_produced', v_total_produced, 'inventory', v_movement);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'complete_production', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Grants
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname='public' AND p.proname IN (
            'erp_column_is_generated','erp_is_service_caller','erp_assert_seller_owner',
            'erp_next_document_number','erp_lookup_operation','erp_order_lines',
            'erp_reserve_inventory','erp_release_inventory','erp_apply_stock_movement',
            'erp_transfer_stock','erp_reserve_order','erp_cancel_order_fulfillment',
            'erp_ship_order','erp_record_payment','erp_complete_production')
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn); END IF;
    END LOOP;
END;
$$;

DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname='public' AND p.proname IN ('erp_column_is_generated','erp_is_service_caller')
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', v_fn); END IF;
    END LOOP;
END;
$$;

-- Remove superseded company-scoped / sales_orders-based functions from prior revisions.
DROP FUNCTION IF EXISTS erp_assert_company_member(UUID);
DROP FUNCTION IF EXISTS erp_confirm_sales_order(UUID, UUID, UUID);
DROP FUNCTION IF EXISTS erp_cancel_sales_order(UUID, UUID, UUID);
DROP FUNCTION IF EXISTS erp_ship_sales_order(UUID, UUID, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS erp_tenant_column(TEXT);
