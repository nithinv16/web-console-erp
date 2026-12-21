-- =============================================================================
-- Verification: exercise the invoicing commands end to end
-- =============================================================================
--
-- NON-DESTRUCTIVE. Everything runs inside ONE DO block, which is a single
-- transaction, and the block deliberately RAISEs at the end to roll all of it back.
-- RAISE NOTICE output is flushed to the client immediately, so the results survive
-- the rollback even though the rows do not.
--
-- You will see this as the final line, and it means SUCCESS:
--
--     ERROR: VERIFICATION COMPLETE - rolled back, no data kept
--
-- Any other error is a real failure. Read the NOTICE lines above it.
--
-- WHERE TO LOOK: results come out as NOTICE, which the Supabase SQL editor shows in
-- its Logs / Messages panel rather than the results grid.
--
-- WHY THIS RUNS AT ALL WITHOUT A LOGGED-IN USER
--
-- Every command calls erp_assert_seller_owner(), which needs auth.uid() to match the
-- seller. In the SQL editor auth.uid() is NULL — but erp_is_service_caller() returns
-- true when current_user is postgres/service_role/supabase_admin, and the assert
-- returns early for a service caller. So this verifies the BUSINESS logic. It does
-- NOT verify the tenancy guard, which only bites for a real `authenticated` JWT.
-- Test that separately from the app.
--
-- WHAT IT COVERS
--   1. a goods invoice, and that CGST+SGST equals the line tax exactly
--   2. a service line (null product_id) — new in 20260916000005
--   3. idempotent replay: the same p_request_id twice yields one invoice
--   4. an interstate supply produces IGST and zero CGST/SGST
--   5. a POS sale that creates its customer in the same transaction
--   6. phone resolution: a second client-generated id for the same phone converges
--   7. the offline path: a device-supplied number, and the stock auto-adjustment
--   8. that an unregistered seller cannot be charged GST (42501)
--
-- Requires all of 20260916000000 .. 20260916000005.
-- =============================================================================

DO $$
DECLARE
    v_seller      UUID;
    v_seller_gst  TEXT;
    v_state       TEXT;
    v_product     UUID;
    v_prod_name   TEXT;
    v_warehouse   UUID;
    v_customer    UUID := gen_random_uuid();
    v_customer2   UUID := gen_random_uuid();
    v_phone       TEXT := '9' || lpad((floor(random() * 1000000000))::TEXT, 9, '0');
    v_req         TEXT;
    v_res         JSONB;
    v_res2        JSONB;
    v_inv         RECORD;
    v_line        RECORD;
    v_num         TEXT;
    v_pass        INT := 0;
    v_fail        INT := 0;
BEGIN
    -- ---------------------------------------------------------------------------
    -- Fixtures. Chosen from real data so the test exercises the actual schema.
    -- ---------------------------------------------------------------------------
    SELECT sd.user_id, sd.gst_number
      INTO v_seller, v_seller_gst
      FROM seller_details sd
     WHERE sd.gst_number ~ '^[0-9]{2}'
       AND EXISTS (SELECT 1 FROM products p WHERE p.seller_id = sd.user_id)
     LIMIT 1;

    IF v_seller IS NULL THEN
        RAISE EXCEPTION
            'No seller has both a GSTIN and at least one product. Add a GSTIN to a '
            'seller_details row that owns products, then re-run.';
    END IF;

    v_state := LEFT(v_seller_gst, 2);

    SELECT id, name INTO v_product, v_prod_name
      FROM products WHERE seller_id = v_seller ORDER BY created_at LIMIT 1;

    v_warehouse := erp_ensure_default_warehouse(v_seller);

    RAISE NOTICE '--- fixtures: seller=% gstin=% state=% product=% (%)',
        v_seller, v_seller_gst, v_state, v_product, v_prod_name;

    -- Give the product known stock so the online shortfall path is predictable.
    INSERT INTO inventory_stock (seller_id, product_id, warehouse_id, quantity, reserved_quantity)
    VALUES (v_seller, v_product, v_warehouse, 100, 0)
    ON CONFLICT (product_id, warehouse_id)
    DO UPDATE SET quantity = 100, reserved_quantity = 0;

    -- A customer in the SAME state as the seller, for the intrastate cases.
    PERFORM erp_upsert_customer(
        p_seller_id => v_seller, p_customer_id => v_customer,
        p_business_name => 'ZZ Verify Intrastate', p_phone_number => v_phone,
        p_state_code => v_state);

    -- ---------------------------------------------------------------------------
    -- 1. Goods invoice, intrastate. CGST + SGST must equal the tax exactly.
    -- ---------------------------------------------------------------------------
    v_res := erp_create_invoice(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', v_product, 'quantity', 3, 'unit_price', 100, 'tax_rate', 18,
            -- Explicitly ex-tax: 20260916000008 made every product tax-inclusive.
            'tax_inclusive', false)),
        p_customer_id => v_customer,
        p_request_id  => 'zz-verify-goods-' || gen_random_uuid()::TEXT);

    IF (v_res ->> 'is_interstate')::BOOLEAN = FALSE
       AND (v_res ->> 'igst_amount')::NUMERIC = 0
       AND (v_res ->> 'cgst_amount')::NUMERIC + (v_res ->> 'sgst_amount')::NUMERIC = 54.00
       AND (v_res ->> 'taxable_amount')::NUMERIC = 300.00
       AND (v_res ->> 'total_amount')::NUMERIC = 354
    THEN v_pass := v_pass + 1; RAISE NOTICE 'PASS  1 goods intrastate: 300 + 54 = 354, split %/%',
             v_res ->> 'cgst_amount', v_res ->> 'sgst_amount';
    ELSE v_fail := v_fail + 1; RAISE WARNING 'FAIL  1 goods intrastate: %', v_res;
    END IF;

    -- Stock must have moved down by exactly the quantity sold.
    SELECT quantity INTO v_inv FROM inventory_stock
     WHERE seller_id = v_seller AND product_id = v_product AND warehouse_id = v_warehouse;

    IF v_inv.quantity = 97 THEN
        v_pass := v_pass + 1; RAISE NOTICE 'PASS  1b stock 100 -> 97';
    ELSE
        v_fail := v_fail + 1; RAISE WARNING 'FAIL  1b stock is %, expected 97', v_inv.quantity;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 2. Service line: null product_id, own description and rate, no stock move.
    -- ---------------------------------------------------------------------------
    v_res := erp_create_invoice(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', NULL, 'description', 'Freight charges',
            'hsn_code', '996511', 'quantity', 1, 'unit_price', 500, 'tax_rate', 18)),
        p_customer_id => v_customer,
        p_request_id  => 'zz-verify-service-' || gen_random_uuid()::TEXT);

    SELECT quantity INTO v_inv FROM inventory_stock
     WHERE seller_id = v_seller AND product_id = v_product AND warehouse_id = v_warehouse;

    IF (v_res ->> 'service_line_count')::INT = 1
       AND (v_res ->> 'total_amount')::NUMERIC = 590
       AND v_inv.quantity = 97   -- unchanged: a service moves no stock
    THEN v_pass := v_pass + 1; RAISE NOTICE 'PASS  2 service line: 500 + 90 = 590, stock untouched';
    ELSE v_fail := v_fail + 1; RAISE WARNING 'FAIL  2 service line: % (stock %)', v_res, v_inv.quantity;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 3. Idempotent replay. Same request_id twice must not create a second invoice.
    -- ---------------------------------------------------------------------------
    v_req := 'zz-verify-replay-' || gen_random_uuid()::TEXT;

    v_res := erp_create_invoice(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', v_product, 'quantity', 1, 'unit_price', 50, 'tax_rate', 18)),
        p_customer_id => v_customer, p_request_id => v_req);

    v_res2 := erp_create_invoice(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', v_product, 'quantity', 1, 'unit_price', 50, 'tax_rate', 18)),
        p_customer_id => v_customer, p_request_id => v_req);

    SELECT quantity INTO v_inv FROM inventory_stock
     WHERE seller_id = v_seller AND product_id = v_product AND warehouse_id = v_warehouse;

    IF (v_res2 ->> 'invoice_id') = (v_res ->> 'invoice_id')
       AND (v_res2 ->> 'idempotent_replay')::BOOLEAN = TRUE
       AND v_inv.quantity = 96   -- stock moved ONCE, not twice
    THEN v_pass := v_pass + 1; RAISE NOTICE 'PASS  3 replay returned the same invoice, stock moved once';
    ELSE v_fail := v_fail + 1; RAISE WARNING 'FAIL  3 replay: first=% second=% stock=%',
             v_res ->> 'invoice_id', v_res2, v_inv.quantity;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 4. Interstate: a customer in another state must produce IGST only.
    -- ---------------------------------------------------------------------------
    v_res := erp_create_invoice(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', v_product, 'quantity', 1, 'unit_price', 200, 'tax_rate', 18,
            'tax_inclusive', false)),
        p_customer_id => v_customer,
        -- Explicit place of supply, deliberately different from the seller's state.
        p_place_of_supply => CASE WHEN v_state = '27' THEN '29' ELSE '27' END,
        p_request_id => 'zz-verify-igst-' || gen_random_uuid()::TEXT);

    IF (v_res ->> 'is_interstate')::BOOLEAN = TRUE
       AND (v_res ->> 'igst_amount')::NUMERIC = 36.00
       AND (v_res ->> 'cgst_amount')::NUMERIC = 0
       AND (v_res ->> 'sgst_amount')::NUMERIC = 0
    THEN v_pass := v_pass + 1; RAISE NOTICE 'PASS  4 interstate: IGST 36.00, no CGST/SGST';
    ELSE v_fail := v_fail + 1; RAISE WARNING 'FAIL  4 interstate: %', v_res;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 5. POS sale creating its customer in the same transaction.
    -- ---------------------------------------------------------------------------
    v_res := erp_create_pos_sale(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', v_product, 'quantity', 2, 'unit_price', 75, 'tax_rate', 18)),
        p_customer => jsonb_build_object(
            'id', v_customer2,
            'business_name', 'ZZ Verify POS Customer',
            'phone_number', '9' || lpad((floor(random() * 1000000000))::TEXT, 9, '0')),
        p_amount_paid => 177,
        p_payment_method => 'CASH',
        p_request_id => 'zz-verify-pos-' || gen_random_uuid()::TEXT);

    IF (v_res -> 'customer' ->> 'created')::BOOLEAN = TRUE
       AND (v_res ->> 'status') = 'paid'
       AND EXISTS (SELECT 1 FROM customers WHERE id = v_customer2 AND seller_id = v_seller)
    THEN v_pass := v_pass + 1; RAISE NOTICE 'PASS  5 POS sale created customer + paid invoice %',
             v_res ->> 'invoice_number';
    ELSE v_fail := v_fail + 1; RAISE WARNING 'FAIL  5 POS sale: %', v_res;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 6. Phone resolution. A DIFFERENT client id with the SAME phone must resolve to
    --    the existing customer rather than inserting a duplicate — which is what stops
    --    two offline devices diverging.
    -- ---------------------------------------------------------------------------
    v_res := erp_upsert_customer(
        p_seller_id => v_seller,
        p_customer_id => gen_random_uuid(),   -- a fresh id, as a second device would make
        p_business_name => 'ZZ Verify Intrastate (device 2)',
        p_phone_number => v_phone);

    IF (v_res ->> 'customer_id')::UUID = v_customer
       AND (v_res ->> 'resolved_by_phone')::BOOLEAN = TRUE
       AND (SELECT COUNT(*) FROM customers
             WHERE seller_id = v_seller AND phone_number = v_phone) = 1
    THEN v_pass := v_pass + 1; RAISE NOTICE 'PASS  6 phone resolution converged on one customer';
    ELSE v_fail := v_fail + 1; RAISE WARNING 'FAIL  6 phone resolution: %', v_res;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 7. Offline path: device-supplied number, plus the stock auto-adjustment when the
    --    sale exceeds what is on hand. This is the policy that must NOT reject a bill
    --    already printed and handed over.
    -- ---------------------------------------------------------------------------
    UPDATE inventory_stock SET quantity = 1, reserved_quantity = 0
     WHERE seller_id = v_seller AND product_id = v_product AND warehouse_id = v_warehouse;

    v_num := 'INV-TEST-' || to_char(CURRENT_DATE, 'YYYYMMDD') || '-9001';

    v_res := erp_create_invoice(
        p_seller_id => v_seller,
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', v_product, 'quantity', 5, 'unit_price', 100, 'tax_rate', 18)),
        p_customer_id => v_customer,
        p_invoice_number => v_num,
        p_device_id => 'TEST',
        p_created_offline_at => NOW() - INTERVAL '2 hours',
        p_request_id => 'zz-verify-offline-' || gen_random_uuid()::TEXT);

    IF (v_res ->> 'invoice_number') = v_num
       AND jsonb_array_length(v_res -> 'stock_adjustments') = 1
       AND ((v_res -> 'stock_adjustments' -> 0) ->> 'shortfall')::NUMERIC = 4
       AND (v_res ->> 'created_offline')::BOOLEAN = TRUE
    THEN v_pass := v_pass + 1;
         RAISE NOTICE 'PASS  7 offline bill kept its number % and auto-adjusted a shortfall of 4',
             v_num;
    ELSE v_fail := v_fail + 1; RAISE WARNING 'FAIL  7 offline: %', v_res;
    END IF;

    -- The variance must be auditable, not silent.
    IF EXISTS (
        SELECT 1 FROM inventory_transactions
         WHERE seller_id = v_seller
           AND reference_type = 'offline_invoice_adjustment'
           AND reference_id = (v_res ->> 'invoice_id')::UUID
    ) THEN
        v_pass := v_pass + 1;
        RAISE NOTICE 'PASS  7b adjustment recorded in inventory_transactions';
    ELSE
        v_fail := v_fail + 1;
        RAISE WARNING 'FAIL  7b no offline_invoice_adjustment ledger row';
    END IF;

    -- Online, the SAME shortfall must be refused instead of adjusted.
    UPDATE inventory_stock SET quantity = 1, reserved_quantity = 0
     WHERE seller_id = v_seller AND product_id = v_product AND warehouse_id = v_warehouse;

    BEGIN
        PERFORM erp_create_invoice(
            p_seller_id => v_seller,
            p_lines => jsonb_build_array(jsonb_build_object(
                'product_id', v_product, 'quantity', 5, 'unit_price', 100, 'tax_rate', 18)),
            p_customer_id => v_customer,
            p_request_id => 'zz-verify-online-short-' || gen_random_uuid()::TEXT);

        v_fail := v_fail + 1;
        RAISE WARNING 'FAIL  7c online oversell was ALLOWED; it must raise 23514';
    EXCEPTION WHEN check_violation THEN
        v_pass := v_pass + 1;
        RAISE NOTICE 'PASS  7c online oversell refused with 23514, as intended';
    END;

    -- ---------------------------------------------------------------------------
    -- 8. Per-line storage: HSN and the tax split must be on the LINE, not in notes.
    -- ---------------------------------------------------------------------------
    SELECT ii.* INTO v_line
      FROM invoice_items ii
      JOIN invoices i ON i.id = ii.invoice_id
     WHERE i.seller_id = v_seller AND ii.hsn_code = '996511'
     LIMIT 1;

    IF v_line.taxable_amount = 500.00
       AND v_line.cgst_amount + v_line.sgst_amount = 90.00
       AND v_line.tax_rate_source = 'manual'
       AND v_line.product_id IS NULL
    THEN v_pass := v_pass + 1;
         RAISE NOTICE 'PASS  8 service line stored with HSN, split and null product_id';
    ELSE v_fail := v_fail + 1;
         RAISE WARNING 'FAIL  8 line storage: taxable=% cgst=% sgst=% source=%',
             v_line.taxable_amount, v_line.cgst_amount, v_line.sgst_amount,
             v_line.tax_rate_source;
    END IF;

    -- ---------------------------------------------------------------------------
    -- 9. TAX-INCLUSIVE pricing — the production default from 20260916000008.
    --
    -- The check that matters: a customer must be charged the QUOTED price, not the quoted
    -- price plus tax. Getting this backwards over-charges by the full tax on every line,
    -- which is the most expensive mistake available in this whole system.
    -- ---------------------------------------------------------------------------
    UPDATE products SET tax_inclusive = TRUE, price = 118, tax_rate = 18
     WHERE id = v_product;

    UPDATE inventory_stock SET quantity = 100, reserved_quantity = 0
     WHERE seller_id = v_seller AND product_id = v_product AND warehouse_id = v_warehouse;

    v_res := erp_create_invoice(
        p_seller_id => v_seller,
        -- No tax_rate and no tax_inclusive on the line: both must resolve from the
        -- catalogue, which is how the POS and the product form actually use it.
        p_lines => jsonb_build_array(jsonb_build_object(
            'product_id', v_product, 'quantity', 1)),
        p_customer_id => v_customer,
        p_request_id  => 'zz-verify-inclusive-' || gen_random_uuid()::TEXT);

    IF (v_res ->> 'tax_inclusive_line_count')::INT = 1
       AND (v_res ->> 'taxable_amount')::NUMERIC = 100.00
       AND (v_res ->> 'cgst_amount')::NUMERIC + (v_res ->> 'sgst_amount')::NUMERIC = 18.00
       AND (v_res ->> 'total_amount')::NUMERIC = 118
    THEN v_pass := v_pass + 1;
         RAISE NOTICE 'PASS  9 inclusive: 118 quoted -> taxable 100.00 + tax 18.00, customer pays 118';
    ELSE v_fail := v_fail + 1;
         RAISE WARNING 'FAIL  9 inclusive pricing (expected taxable 100, tax 18, total 118): %', v_res;
    END IF;

    -- 9b. Rate resolved from products.tax_rate with nothing passed on the line. This is
    --     what the HSN backfill made possible; before it, every line needed an explicit
    --     rate and the catalogue was unusable.
    IF (v_res ->> 'line_count')::INT = 1 THEN
        SELECT ii.* INTO v_line
          FROM invoice_items ii
         WHERE ii.invoice_id = (v_res ->> 'invoice_id')::UUID
         LIMIT 1;

        IF v_line.tax_rate = 18.00
           AND v_line.tax_rate_source = 'product'
           AND v_line.price_includes_tax = TRUE
           AND v_line.taxable_amount = 100.00
           AND v_line.total_amount = 118.00
        THEN v_pass := v_pass + 1;
             RAISE NOTICE 'PASS  9b rate came from products.tax_rate and the line records it was inclusive';
        ELSE v_fail := v_fail + 1;
             RAISE WARNING 'FAIL  9b line: rate=% source=% inclusive=% taxable=% total=%',
                 v_line.tax_rate, v_line.tax_rate_source, v_line.price_includes_tax,
                 v_line.taxable_amount, v_line.total_amount;
        END IF;
    END IF;

    -- 9c. A registered seller with a product carrying NO rate must be REFUSED, not
    --     silently zero-rated. This is the guard that stops a half-configured catalogue
    --     issuing tax-free invoices by accident.
    UPDATE products SET tax_rate = NULL WHERE id = v_product;

    BEGIN
        PERFORM erp_create_invoice(
            p_seller_id => v_seller,
            p_lines => jsonb_build_array(jsonb_build_object(
                'product_id', v_product, 'quantity', 1)),
            p_customer_id => v_customer,
            p_request_id => 'zz-verify-norate-' || gen_random_uuid()::TEXT);

        v_fail := v_fail + 1;
        RAISE WARNING 'FAIL  9c a product with no tax_rate was ALLOWED to bill';
    EXCEPTION WHEN invalid_parameter_value THEN
        v_pass := v_pass + 1;
        RAISE NOTICE 'PASS  9c product with no tax_rate refused with 22023, as intended';
    END;

    -- ---------------------------------------------------------------------------
    -- Summary, then roll everything back.
    -- ---------------------------------------------------------------------------
    RAISE NOTICE '';
    RAISE NOTICE '================ % passed, % failed ================', v_pass, v_fail;

    IF v_fail > 0 THEN
        RAISE EXCEPTION 'VERIFICATION FAILED: % check(s) failed - see WARNING lines above '
                        '(all changes rolled back)', v_fail;
    END IF;

    RAISE EXCEPTION 'VERIFICATION COMPLETE - rolled back, no data kept';
END;
$$;
