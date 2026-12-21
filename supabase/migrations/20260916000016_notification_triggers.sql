-- =============================================================================
-- Notification triggers — emit in-app notifications from real ERP events
-- =============================================================================
--
-- These AFTER-INSERT/UPDATE triggers write into the notifications table when the
-- events sellers actually care about happen. Implemented as triggers rather than by
-- editing erp_create_sales_order / erp_record_payment so the money-path command bodies
-- are left untouched, and so a notification fires no matter WHICH code path created the
-- row (command, direct insert, or import).
--
-- Each trigger function is SECURITY DEFINER so the INSERT into notifications is not
-- blocked by RLS, and each derives seller_id from the source row — never from the
-- caller — so a notification can only ever be attributed to the row's real owner.
--
-- EVENTS COVERED
--   1. sales_order created  -> "New sales order <SO#>"
--   2. payment received     -> "Payment received: ₹<amount>"
--   3. stock hit zero        -> "Out of stock: <product>" (only on the transition to 0,
--                              so it fires once, not on every subsequent movement)
--
-- Low-stock uses an OUT-OF-STOCK transition rather than a reorder threshold, because
-- there is no confirmed per-product reorder-level column in the deployed schema and a
-- guessed threshold would produce wrong alerts. Out of stock is unambiguous.
--
-- Notifications are best-effort: a failure to notify must NEVER roll back the sale,
-- payment or stock movement that triggered it, so every insert is wrapped so its
-- exception is swallowed.
--
-- Requires 20260916000014 (notifications). Idempotent.
-- =============================================================================

DO $$
BEGIN
    IF to_regclass('public.notifications') IS NULL THEN
        RAISE EXCEPTION 'notifications table missing (20260916000014)';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. New sales order
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_notify_sales_order_created()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    BEGIN
        INSERT INTO notifications (
            seller_id, type, category, priority, title, message, data,
            reference_type, reference_id)
        VALUES (
            NEW.seller_id, 'sales_order', 'sales', 'normal',
            'New sales order ' || COALESCE(NEW.so_number, ''),
            'A sales order for '
                || to_char(COALESCE(NEW.total_amount, 0), 'FM999999990.00')
                || ' was created.',
            jsonb_build_object(
                'sales_order_id', NEW.id,
                'so_number',      NEW.so_number,
                'total_amount',   NEW.total_amount,
                'status',         NEW.status),
            'sales_order', NEW.id);
    EXCEPTION WHEN OTHERS THEN
        -- Never fail the order because a notification could not be written.
        NULL;
    END;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_sales_order_created ON sales_orders;
CREATE TRIGGER trg_notify_sales_order_created
    AFTER INSERT ON sales_orders
    FOR EACH ROW EXECUTE FUNCTION erp_notify_sales_order_created();


-- -----------------------------------------------------------------------------
-- 2. Payment received
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_notify_payment_received()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.payment_type = 'received' THEN
        BEGIN
            INSERT INTO notifications (
                seller_id, type, category, priority, title, message, data,
                reference_type, reference_id)
            VALUES (
                NEW.seller_id, 'payment', 'accounting', 'normal',
                'Payment received: ' || to_char(NEW.amount, 'FM999999990.00'),
                'A payment of ' || to_char(NEW.amount, 'FM999999990.00')
                    || COALESCE(' via ' || NEW.payment_method, '') || ' was recorded.',
                jsonb_build_object(
                    'payment_id',     NEW.id,
                    'amount',         NEW.amount,
                    'payment_method', NEW.payment_method,
                    'invoice_id',     NEW.invoice_id),
                'payment', NEW.id);
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_payment_received ON payments;
CREATE TRIGGER trg_notify_payment_received
    AFTER INSERT ON payments
    FOR EACH ROW EXECUTE FUNCTION erp_notify_payment_received();


-- -----------------------------------------------------------------------------
-- 3. Stock hit zero — fire ONCE, on the transition from >0 to <=0.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_notify_out_of_stock()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_name TEXT;
BEGIN
    -- Only when availability crosses into non-positive from a positive value.
    IF COALESCE(OLD.available_quantity, 0) > 0
       AND COALESCE(NEW.available_quantity, 0) <= 0 THEN
        BEGIN
            SELECT name INTO v_name FROM products WHERE id = NEW.product_id;

            INSERT INTO notifications (
                seller_id, type, category, priority, title, message, data,
                reference_type, reference_id)
            VALUES (
                NEW.seller_id, 'low_stock', 'inventory', 'high',
                'Out of stock: ' || COALESCE(v_name, 'a product'),
                COALESCE(v_name, 'A product') || ' has run out of available stock.',
                jsonb_build_object(
                    'product_id',   NEW.product_id,
                    'warehouse_id', NEW.warehouse_id,
                    'quantity',     NEW.quantity,
                    'available',    NEW.available_quantity),
                'product', NEW.product_id);
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_out_of_stock ON inventory_stock;
CREATE TRIGGER trg_notify_out_of_stock
    AFTER UPDATE OF quantity, reserved_quantity ON inventory_stock
    FOR EACH ROW EXECUTE FUNCTION erp_notify_out_of_stock();


-- -----------------------------------------------------------------------------
-- 4. Summary
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    RAISE NOTICE 'Notification triggers installed: sales_order created, payment received, out of stock.';
END;
$$;
