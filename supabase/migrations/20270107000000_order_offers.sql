-- Offers (F03 trade schemes) on bills raised from sales orders.
--
-- erp_convert_sales_order_to_invoice copied the order's lines and nothing else, so an
-- order invoiced from Sales -> Orders (including every rep order, F10) never got the
-- customer's offers. It now takes p_offers, worked out on the invoice dialog by the same
-- code as the invoice screens and the POS (lib/services/schemes/evaluate.ts):
--
--   { "lines":   [{ "item_id": <sales_order_items.id>, "scheme_id": ..., "discount_percentage": 5 | null }],
--     "rewards": [{ "product_id": ..., "quantity": 1, "scheme_id": ..., "description": "Tea (free: Tea 10+1)" }] }
--
-- Tagged order lines go on the bill with scheme_role 'qualifying' (a discount offer sets
-- its percent on them); rewards are added as free lines (price 0, scheme_role 'reward')
-- that leave stock like any sale. As on every bill, trg_guard_invoice_item_scheme then
-- checks the offer is the seller's, running on the bill date, for this customer and under
-- its cap. A line that already carries a discount on the order takes no offer (as on the
-- invoice screens). Without p_offers the bill is raised exactly as before.
--
-- The 7-argument function is replaced by the 8-argument one (p_offers last, default NULL),
-- so existing calls by name or position keep working.

BEGIN;

DROP FUNCTION IF EXISTS public.erp_convert_sales_order_to_invoice(uuid, uuid, date, date, uuid, uuid, text);

CREATE OR REPLACE FUNCTION public.erp_convert_sales_order_to_invoice(p_seller_id uuid, p_sales_order_id uuid, p_invoice_date date DEFAULT NULL::date, p_due_date date DEFAULT NULL::date, p_warehouse_id uuid DEFAULT NULL::uuid, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text, p_offers jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing JSONB;
    v_so       RECORD;
    v_lines    JSONB;
    v_invoice  JSONB;
    v_result   JSONB;
    v_tags     JSONB := COALESCE(p_offers -> 'lines', '[]'::JSONB);
    v_rewards  JSONB := COALESCE(p_offers -> 'rewards', '[]'::JSONB);
    v_t        JSONB;
    v_item     RECORD;
    v_pct      NUMERIC;
    v_qty      NUMERIC;
    v_reward_lines JSONB := '[]'::JSONB;
    v_name     TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'convert_sales_order', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;
    SELECT * INTO v_so FROM sales_orders
     WHERE id = p_sales_order_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_so IS NULL THEN
        RAISE EXCEPTION 'Sales order % not found', p_sales_order_id USING ERRCODE = 'P0002';
    END IF;
    IF v_so.invoice_id IS NOT NULL THEN
        RAISE EXCEPTION 'Sales order % is already invoiced (%)', v_so.so_number,
            (SELECT invoice_number FROM invoices WHERE id = v_so.invoice_id)
            USING ERRCODE = '23505';
    END IF;
    IF v_so.status IN ('draft', 'cancelled') THEN
        RAISE EXCEPTION 'Sales order % is %; confirm it before invoicing', v_so.so_number, v_so.status
            USING ERRCODE = '23514';
    END IF;

    -- [20270107] The offers for this bill, checked against the order.
    IF p_offers IS NOT NULL AND (jsonb_typeof(p_offers) <> 'object' OR jsonb_typeof(v_tags) <> 'array' OR jsonb_typeof(v_rewards) <> 'array') THEN
        RAISE EXCEPTION 'Offers must be {lines: [...], rewards: [...]}' USING ERRCODE = '22023';
    END IF;
    FOR v_t IN SELECT * FROM jsonb_array_elements(v_tags) LOOP
        SELECT i.* INTO v_item FROM sales_order_items i
         WHERE i.id = NULLIF(v_t ->> 'item_id', '')::UUID AND i.sales_order_id = v_so.id;
        IF NOT FOUND THEN RAISE EXCEPTION 'An offer names a line that is not on %', v_so.so_number USING ERRCODE = '22023'; END IF;
        IF NULLIF(v_t ->> 'scheme_id', '') IS NULL THEN RAISE EXCEPTION 'An offer line has no offer' USING ERRCODE = '22023'; END IF;
        IF v_item.product_id IS NULL THEN RAISE EXCEPTION 'Offers apply to product lines only' USING ERRCODE = '22023'; END IF;
        v_pct := NULLIF(v_t ->> 'discount_percentage', '')::NUMERIC;
        IF v_pct IS NOT NULL AND (v_pct <= 0 OR v_pct >= 100) THEN
            RAISE EXCEPTION 'An offer discount must be between 0 and 100' USING ERRCODE = '22023';
        END IF;
        IF COALESCE(v_item.discount_percentage, 0) > 0 THEN
            RAISE EXCEPTION 'SCHEME_LINE_DISCOUNTED: % already has a discount on the order, so it takes no offer', v_item.description
                USING ERRCODE = '23514';
        END IF;
    END LOOP;
    IF (SELECT count(*) <> count(DISTINCT x ->> 'item_id') FROM jsonb_array_elements(v_tags) x) THEN
        RAISE EXCEPTION 'An order line can take one offer only' USING ERRCODE = '22023';
    END IF;
    FOR v_t IN SELECT * FROM jsonb_array_elements(v_rewards) LOOP
        v_qty := NULLIF(v_t ->> 'quantity', '')::NUMERIC;
        IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'A free line needs a quantity' USING ERRCODE = '22023'; END IF;
        IF NULLIF(v_t ->> 'scheme_id', '') IS NULL THEN RAISE EXCEPTION 'A free line has no offer' USING ERRCODE = '22023'; END IF;
        SELECT name INTO v_name FROM products WHERE id = NULLIF(v_t ->> 'product_id', '')::UUID AND seller_id = p_seller_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'A free line names a product that is not yours' USING ERRCODE = '22023'; END IF;
        v_reward_lines := v_reward_lines || jsonb_build_array(jsonb_build_object(
            'product_id', v_t ->> 'product_id', 'quantity', v_qty, 'unit_price', 0, 'discount_percentage', 0,
            'scheme_id', v_t ->> 'scheme_id', 'scheme_role', 'reward',
            'description', left(COALESCE(NULLIF(btrim(v_t ->> 'description'), ''), v_name || ' (free)'), 250)));
    END LOOP;

    SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'product_id',          i.product_id,
               'description',         i.description,
               'hsn_code',            i.hsn_code,
               'unit',                i.unit,
               'quantity',            i.quantity,
               'unit_price',          i.unit_price,
               'discount_percentage', COALESCE(NULLIF(t.tag ->> 'discount_percentage', '')::NUMERIC, i.discount_percentage),
               'tax_rate',            i.tax_rate,
               'tax_rate_source',     CASE WHEN i.tax_rate IS NOT NULL THEN 'manual' END,
               'tax_inclusive',       i.price_includes_tax,
               'scheme_id',           t.tag ->> 'scheme_id',
               'scheme_role',         CASE WHEN t.tag IS NOT NULL THEN 'qualifying' END))
           ORDER BY i.sort_order, i.created_at)
      INTO v_lines
      FROM sales_order_items i
      LEFT JOIN LATERAL (SELECT x AS tag FROM jsonb_array_elements(v_tags) x
                          WHERE (x ->> 'item_id')::UUID = i.id LIMIT 1) t ON TRUE
     WHERE i.sales_order_id = v_so.id;
    IF v_lines IS NULL OR jsonb_array_length(v_lines) = 0 THEN
        RAISE EXCEPTION 'Sales order % has no lines', v_so.so_number USING ERRCODE = '22023';
    END IF;
    v_lines := v_lines || v_reward_lines;
    v_invoice := erp_create_invoice(
        p_seller_id            => p_seller_id,
        p_lines                => v_lines,
        p_customer_id          => v_so.customer_id,
        p_invoice_type         => 'sales',
        p_invoice_date         => p_invoice_date,
        p_due_date             => p_due_date,
        p_payment_terms        => v_so.payment_terms,
        p_notes                => 'Against sales order ' || v_so.so_number
                                  || COALESCE(E'\n' || NULLIF(TRIM(v_so.notes), ''), ''),
        p_warehouse_id         => p_warehouse_id,
        -- A sales order reserves nothing and ships nothing, so the invoice moves the stock.
        p_apply_stock_movement => TRUE,
        p_created_by           => p_created_by,
        p_request_id           => CASE WHEN p_request_id IS NULL THEN NULL
                                       ELSE p_request_id || ':invoice' END);
    UPDATE invoices SET source_sales_order_id = v_so.id
     WHERE id = (v_invoice ->> 'invoice_id')::UUID AND seller_id = p_seller_id;
    UPDATE sales_orders
       SET invoice_id = (v_invoice ->> 'invoice_id')::UUID,
           invoiced_at = NOW(),
           updated_at = NOW()
     WHERE id = v_so.id;
    v_result := v_invoice || jsonb_build_object(
        'sales_order_id', v_so.id, 'so_number', v_so.so_number,
        'offers_applied', (SELECT count(DISTINCT x ->> 'scheme_id') FROM jsonb_array_elements(v_tags || v_rewards) x));
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'convert_sales_order', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.erp_convert_sales_order_to_invoice(uuid, uuid, date, date, uuid, uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.erp_convert_sales_order_to_invoice(uuid, uuid, date, date, uuid, uuid, text, jsonb) TO authenticated, service_role;

COMMIT;
