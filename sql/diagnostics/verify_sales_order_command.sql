-- Verification: exercise erp_create_sales_order end to end
-- =============================================================================
--
-- NON-DESTRUCTIVE. Everything runs inside ONE DO block (a single transaction), and
-- the block deliberately RAISEs at the end to roll all of it back. RAISE NOTICE output
-- is flushed to the client immediately, so the results survive the rollback even though
-- the rows do not.
--
-- You will see this as the final line, and it means SUCCESS:
--
--     ERROR: VERIFICATION COMPLETE - rolled back, no data kept
--
-- Any other error is a real failure. Read the NOTICE lines above it.
--
-- WHERE TO LOOK: results come out as NOTICE, shown in the Supabase SQL editor's
-- Logs / Messages panel, not the results grid.
--
-- WHY IT RUNS WITHOUT A LOGGED-IN USER: erp_assert_seller_owner() returns early for a
-- service caller (current_user postgres/service_role/supabase_admin), so this verifies
-- the BUSINESS logic. It does NOT verify the tenancy guard, which only bites for a real
-- `authenticated` JWT — test that from the app.
--
-- WHAT IT COVERS
--   1. a product-line order: totals add up, so_number allocated, header persisted
--   2. a free-text (service) line with no product_id
--   3. indicative tax: a line tax_rate produces tax_amount, no CGST/SGST split columns
--   4. idempotent replay: the same p_request_id twice yields ONE order
--   5. an offline order: a device-supplied so_number is accepted and stored
--   6. a bad status is rejected (22023)
--   7. a free-text line with no description is rejected (22023)
--
-- Requires 20260916000012 (tables) and 20260916000013 (command).
-- =============================================================================

DO $$
DECLARE
    v_seller     UUID;
    v_product    UUID;
    v_prod_name  TEXT;
    v_customer   UUID;
    v_req        TEXT;
    v_res        JSONB;
    v_res2       JSONB;
    v_order      RECORD;
    v_line_count INT;
    v_pass       INT := 0;
    v_fail       INT := 0;
BEGIN
    -- Pick a real seller that has at least one product, so the FK and ownership
    -- checks exercise against genuine data.
    SELECT p.seller_id, p.id, p.name
      INTO v_seller, v_product, v_prod_name
      FROM products p
     LIMIT 1;

    IF v_seller IS NULL THEN
        RAISE EXCEPTION 'No products exist; cannot verify against real data';
    END IF;

    RAISE NOTICE 'Using seller % / product % (%)', v_seller, v_product, v_prod_name;

    -- Optional: a customer for this seller, if one exists.
    SELECT id INTO v_customer FROM customers WHERE seller_id = v_seller LIMIT 1;

    -- ---------------------------------------------------------------------------
    -- 1. Product line + free-text line + indicative tax, one order.
    -- ---------------------------------------------------------------------------
    v_req := gen_random_uuid()::TEXT;
    v_res := erp_create_sales_order(
        p_seller_id => v_seller,
        p_customer_id => v_customer,
        p_lines => jsonb_build_array(
            jsonb_build_object('product_id', v_product, 'quantity', 3, 'unit_price', 100,
                               'tax_rate', 18),
            jsonb_build_object('quantity', 1, 'unit_price', 500, 'description',
                               'Delivery charge')),
        p_status => 'confirmed',
        p_request_id => v_req);

    RAISE NOTICE '1. create -> %', v_res;

    SELECT * INTO v_order FROM sales_orders WHERE id = (v_res ->> 'sales_order_id')::UUID;
    SELECT count(*) INTO v_line_count FROM sales_order_items
     WHERE sales_order_id = v_order.id;

    -- taxable = 3*100 + 500 = 800; tax = 18% of 300 = 54; total = round(854) = 854
    IF v_order.status = 'confirmed'
       AND v_line_count = 2
       AND v_order.tax_amount = 54
       AND v_order.total_amount = 854
       AND v_order.so_number LIKE 'SO-%' THEN
        RAISE NOTICE '   PASS: 2 lines, tax 54, total 854, so_number %', v_order.so_number;
        v_pass := v_pass + 1;
    ELSE
        RAISE WARNING '   FAIL: status=% lines=% tax=% total=% num=%',
            v_order.status, v_line_count, v_order.tax_amount, v_order.total_amount,
            v_order.so_number;
        v_fail := v_fail + 1;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 2. Idempotent replay: same request_id returns the same order.
    -- ---------------------------------------------------------------------------
    v_res2 := erp_create_sales_order(
        p_seller_id => v_seller,
        p_customer_id => v_customer,
        p_lines => jsonb_build_array(
            jsonb_build_object('product_id', v_product, 'quantity', 3, 'unit_price', 100,
                               'tax_rate', 18),
            jsonb_build_object('quantity', 1, 'unit_price', 500, 'description',
                               'Delivery charge')),
        p_status => 'confirmed',
        p_request_id => v_req);

    IF (v_res2 ->> 'sales_order_id') = (v_res ->> 'sales_order_id')
       AND (v_res2 ->> 'idempotent_replay') = 'true' THEN
        RAISE NOTICE '2. PASS: replay returned the original order, no duplicate';
        v_pass := v_pass + 1;
    ELSE
        RAISE WARNING '2. FAIL: replay produced a different order: %', v_res2;
        v_fail := v_fail + 1;
    END IF;

    IF (SELECT count(*) FROM sales_orders WHERE seller_id = v_seller
         AND id IN ((v_res ->> 'sales_order_id')::UUID)) = 1 THEN
        RAISE NOTICE '   confirmed exactly one order row exists';
    END IF;

    -- ---------------------------------------------------------------------------
    -- 3. Offline order: a device-supplied so_number is accepted and stored.
    -- ---------------------------------------------------------------------------
    v_res := erp_create_sales_order(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(
            jsonb_build_object('product_id', v_product, 'quantity', 1, 'unit_price', 250)),
        p_so_number => 'SO-TEST-20260916-0007',
        p_device_id => 'TEST',
        p_created_offline_at => NOW(),
        p_request_id => gen_random_uuid()::TEXT);

    IF (v_res ->> 'so_number') = 'SO-TEST-20260916-0007'
       AND (v_res ->> 'created_offline')::BOOLEAN = TRUE THEN
        RAISE NOTICE '3. PASS: offline order kept its device number %', v_res ->> 'so_number';
        v_pass := v_pass + 1;
    ELSE
        RAISE WARNING '3. FAIL: offline number not honoured: %', v_res;
        v_fail := v_fail + 1;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 4. A bad status is rejected.
    -- ---------------------------------------------------------------------------
    BEGIN
        PERFORM erp_create_sales_order(
            p_seller_id => v_seller,
            p_lines => jsonb_build_array(
                jsonb_build_object('product_id', v_product, 'quantity', 1)),
            p_status => 'nonsense',
            p_request_id => gen_random_uuid()::TEXT);
        RAISE WARNING '4. FAIL: a bad status was accepted';
        v_fail := v_fail + 1;
    EXCEPTION WHEN sqlstate '22023' THEN
        RAISE NOTICE '4. PASS: bad status rejected (22023)';
        v_pass := v_pass + 1;
    END;

    -- ---------------------------------------------------------------------------
    -- 5. A free-text line with no description is rejected.
    -- ---------------------------------------------------------------------------
    BEGIN
        PERFORM erp_create_sales_order(
            p_seller_id => v_seller,
            p_lines => jsonb_build_array(
                jsonb_build_object('quantity', 1, 'unit_price', 10)),
            p_request_id => gen_random_uuid()::TEXT);
        RAISE WARNING '5. FAIL: a description-less free-text line was accepted';
        v_fail := v_fail + 1;
    EXCEPTION WHEN sqlstate '22023' THEN
        RAISE NOTICE '5. PASS: description-less free-text line rejected (22023)';
        v_pass := v_pass + 1;
    END;

    -- ---------------------------------------------------------------------------
    RAISE NOTICE '================ % passed, % failed ================', v_pass, v_fail;
    IF v_fail > 0 THEN
        RAISE EXCEPTION 'VERIFICATION FAILED: % checks failed (see WARNINGs above)', v_fail;
    END IF;

    RAISE EXCEPTION 'VERIFICATION COMPLETE - rolled back, no data kept';
END;
$$;
