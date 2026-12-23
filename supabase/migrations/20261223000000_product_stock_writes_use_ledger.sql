-- Direct writes to products.stock_available go through the stock ledger
--
-- products.stock_available is a rollup of inventory_stock (erp_rollup_product_stock
-- rewrites it after every ledger movement). Three products write the column directly:
--   * the admin console (bulk "update stock", product edit, bulk import, service role),
--   * the retailer app's seller screens (add / edit / inventory / quick add), and
--   * older console screens (dashboard quick add).
-- Those writes never reached inventory_stock, so the ERP kept selling the ledger
-- quantity and the next movement put the old figure back. Example: admin sets a product
-- to 0, the ledger still holds 50, the ERP accepts a sale and stock_available becomes 49.
--
-- This trigger turns such a write into ledger movements, so every app sees one number:
--   UPDATE of stock_available  -> the new value is the AVAILABLE quantity the writer
--                                 wants; the difference from the ledger's available
--                                 total is posted as a 'stock_adjustment' movement.
--   INSERT with stock_available > 0 -> posted as opening stock.
-- An increase goes to the seller's default warehouse. A decrease is taken from the
-- default warehouse first, then the others, never below reserved stock. A decrease the
-- ledger cannot satisfy (units are reserved for orders) is rejected, so the writer gets
-- an error instead of a figure that silently comes back.
--
-- The rollup itself writes stock_available too; it marks its own write with the
-- transaction-local setting erp.stock_rollup = 'on', which the trigger ignores.
--
-- Movements go through erp_apply_stock_movement, which checks the caller owns the seller
-- (a seller's own session, or the service role). RLS already limits client UPDATEs of
-- products to the owning seller.
--
-- Depends on: 20260901000000 (erp_apply_stock_movement, erp_ensure_default_warehouse),
-- 20261031000000 (current erp_rollup_product_stock).

BEGIN;

-- 1. The rollup marks its own write --------------------------------------------------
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
    PERFORM set_config('erp.stock_rollup', 'on', TRUE);
    UPDATE products SET stock_available = v_total WHERE id = p_product_id;
    PERFORM set_config('erp.stock_rollup', COALESCE(NULLIF(v_prev, ''), 'off'), TRUE);
END;
$function$;

-- 2. Direct writes become ledger movements -------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_products_stock_write_to_ledger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_ledger    NUMERIC(14,3);
    v_target    NUMERIC(14,3);
    v_delta     NUMERIC(14,3);
    v_remaining NUMERIC(14,3);
    v_take      NUMERIC(14,3);
    v_wh        UUID;
    v_row       RECORD;
    v_note      TEXT;
BEGIN
    IF current_setting('erp.stock_rollup', TRUE) = 'on' THEN
        RETURN NULL;
    END IF;
    IF NEW.seller_id IS NULL OR NEW.stock_available IS NULL THEN
        RETURN NULL;
    END IF;

    v_target := NEW.stock_available;
    IF v_target < 0 THEN
        RAISE EXCEPTION 'Stock cannot be negative (product %)', NEW.id USING ERRCODE = '23514';
    END IF;

    SELECT COALESCE(SUM(available_quantity), 0) INTO v_ledger
      FROM inventory_stock
     WHERE product_id = NEW.id AND seller_id = NEW.seller_id;
    v_delta := v_target - v_ledger;
    IF v_delta = 0 THEN
        RETURN NULL;
    END IF;

    v_note := CASE WHEN TG_OP = 'INSERT' THEN 'Opening stock (product created)'
                   ELSE 'Stock set directly on the product' END;

    IF v_delta > 0 THEN
        v_wh := erp_ensure_default_warehouse(NEW.seller_id);
        PERFORM erp_apply_stock_movement(
            p_seller_id      => NEW.seller_id,
            p_product_id     => NEW.id,
            p_warehouse_id   => v_wh,
            p_transaction_type => 'in',
            p_quantity       => v_delta,
            p_reference_type => 'stock_adjustment',
            p_notes          => v_note,
            p_created_by     => auth.uid());
    ELSE
        v_remaining := -v_delta;
        FOR v_row IN
            SELECT s.warehouse_id, s.available_quantity
              FROM inventory_stock s
              LEFT JOIN warehouses w ON w.id = s.warehouse_id
             WHERE s.product_id = NEW.id AND s.seller_id = NEW.seller_id
               AND s.available_quantity > 0
             ORDER BY COALESCE(w.is_default, FALSE) DESC, s.available_quantity DESC, s.warehouse_id
        LOOP
            EXIT WHEN v_remaining <= 0;
            v_take := LEAST(v_remaining, v_row.available_quantity);
            PERFORM erp_apply_stock_movement(
                p_seller_id      => NEW.seller_id,
                p_product_id     => NEW.id,
                p_warehouse_id   => v_row.warehouse_id,
                p_transaction_type => 'out',
                p_quantity       => v_take,
                p_reference_type => 'stock_adjustment',
                p_notes          => v_note,
                p_created_by     => auth.uid());
            v_remaining := v_remaining - v_take;
        END LOOP;
        IF v_remaining > 0 THEN
            -- Only reserved units are left; lowering further would break open orders.
            RAISE EXCEPTION 'Cannot set stock to %: % more units are reserved for orders',
                v_target, v_remaining USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.erp_products_stock_write_to_ledger() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_products_stock_write_to_ledger_upd ON public.products;
CREATE TRIGGER trg_products_stock_write_to_ledger_upd
    AFTER UPDATE OF stock_available ON public.products
    FOR EACH ROW
    WHEN (NEW.stock_available IS DISTINCT FROM OLD.stock_available)
    EXECUTE FUNCTION public.erp_products_stock_write_to_ledger();

DROP TRIGGER IF EXISTS trg_products_stock_write_to_ledger_ins ON public.products;
CREATE TRIGGER trg_products_stock_write_to_ledger_ins
    AFTER INSERT ON public.products
    FOR EACH ROW
    WHEN (NEW.stock_available > 0)
    EXECUTE FUNCTION public.erp_products_stock_write_to_ledger();

COMMIT;
