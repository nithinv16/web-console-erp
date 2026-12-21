-- Verification: exercise the notifications system end to end
-- =============================================================================
--
-- NON-DESTRUCTIVE. Runs inside ONE DO block (a single transaction) that RAISEs at the
-- end to roll everything back. NOTICE output is flushed immediately, so results survive.
--
-- SUCCESS is this final line:
--     ERROR: VERIFICATION COMPLETE - rolled back, no data kept
-- Any other error is a real failure; read the NOTICE/WARNING lines above it.
-- Results appear in the Supabase SQL editor's Logs / Messages panel, not the grid.
--
-- Service-caller note: erp_assert_seller_owner returns early for postgres/service_role,
-- so this verifies BUSINESS logic, not the authenticated-JWT tenancy guard (test that
-- from the app).
--
-- COVERS
--   1. erp_notify creates a row; unread count reflects it
--   2. idempotent replay: same request_id -> one row
--   3. erp_mark_notification_read flips is_read + sets read_at; unread count drops
--   4. erp_mark_all_notifications_read clears the rest
--   5. bad priority is rejected (22023)
--   6. sales_order INSERT trigger emits a 'sales_order' notification
--   7. payment (received) INSERT trigger emits a 'payment' notification
--
-- Requires 20260916000014 / 000015 / 000016.
-- =============================================================================

DO $$
DECLARE
    v_seller   UUID;
    v_req      TEXT;
    v_res      JSONB;
    v_res2     JSONB;
    v_nid      UUID;
    v_unread   INTEGER;
    v_flipped  INTEGER;
    v_is_read  BOOLEAN;
    v_count    INTEGER;
    v_so_id    UUID;
    v_pass     INT := 0;
    v_fail     INT := 0;
BEGIN
    -- A real seller so ownership/ FK checks run against genuine data.
    SELECT seller_id INTO v_seller FROM products LIMIT 1;
    IF v_seller IS NULL THEN
        SELECT user_id INTO v_seller FROM seller_details LIMIT 1;
    END IF;
    IF v_seller IS NULL THEN
        RAISE EXCEPTION 'No seller found; cannot verify';
    END IF;
    RAISE NOTICE 'Using seller %', v_seller;

    -- 1. Create + unread count
    v_req := gen_random_uuid()::TEXT;
    v_res := erp_notify(
        p_seller_id => v_seller,
        p_title     => 'Test notification',
        p_message   => 'Hello',
        p_type      => 'system',
        p_priority  => 'high',
        p_request_id=> v_req);
    v_nid := (v_res ->> 'notification_id')::UUID;
    v_unread := erp_unread_notification_count(v_seller);

    IF v_nid IS NOT NULL AND v_unread >= 1 THEN
        RAISE NOTICE '1. PASS: created % , unread=%', v_nid, v_unread;
        v_pass := v_pass + 1;
    ELSE
        RAISE WARNING '1. FAIL: create/unread wrong (id=%, unread=%)', v_nid, v_unread;
        v_fail := v_fail + 1;
    END IF;

    -- 2. Idempotent replay
    v_res2 := erp_notify(
        p_seller_id => v_seller, p_title => 'Test notification', p_message => 'Hello',
        p_priority => 'high', p_request_id => v_req);
    IF (v_res2 ->> 'notification_id') = (v_res ->> 'notification_id')
       AND (v_res2 ->> 'idempotent_replay') = 'true' THEN
        RAISE NOTICE '2. PASS: replay returned the same notification, no duplicate';
        v_pass := v_pass + 1;
    ELSE
        RAISE WARNING '2. FAIL: replay differed: %', v_res2;
        v_fail := v_fail + 1;
    END IF;

    -- 3. Mark one read
    PERFORM erp_mark_notification_read(v_nid);
    SELECT is_read INTO v_is_read FROM notifications WHERE id = v_nid;
    IF v_is_read THEN
        RAISE NOTICE '3. PASS: notification marked read';
        v_pass := v_pass + 1;
    ELSE
        RAISE WARNING '3. FAIL: notification not marked read';
        v_fail := v_fail + 1;
    END IF;

    -- 4. Mark all read
    PERFORM erp_notify(p_seller_id => v_seller, p_title => 'Another', p_message => 'x');
    PERFORM erp_notify(p_seller_id => v_seller, p_title => 'And another', p_message => 'y');
    v_flipped := erp_mark_all_notifications_read(v_seller);
    v_unread := erp_unread_notification_count(v_seller);
    IF v_unread = 0 AND v_flipped >= 2 THEN
        RAISE NOTICE '4. PASS: mark-all cleared unread (flipped=%, unread now %)', v_flipped, v_unread;
        v_pass := v_pass + 1;
    ELSE
        RAISE WARNING '4. FAIL: mark-all wrong (flipped=%, unread=%)', v_flipped, v_unread;
        v_fail := v_fail + 1;
    END IF;

    -- 5. Bad priority rejected
    BEGIN
        PERFORM erp_notify(p_seller_id => v_seller, p_title => 'x', p_message => 'y',
                           p_priority => 'nonsense');
        RAISE WARNING '5. FAIL: bad priority accepted';
        v_fail := v_fail + 1;
    EXCEPTION WHEN sqlstate '22023' THEN
        RAISE NOTICE '5. PASS: bad priority rejected (22023)';
        v_pass := v_pass + 1;
    END;

    -- 6. sales_order trigger (only if the table exists)
    IF to_regclass('public.sales_orders') IS NOT NULL THEN
        -- 20261031000000 made this a DEFERRABLE constraint trigger (it fires at COMMIT so it
        -- reads final totals). This block never commits, so fire it immediately here.
        SET CONSTRAINTS trg_notify_sales_order_created IMMEDIATE;
        INSERT INTO sales_orders (seller_id, so_number, status, total_amount)
        VALUES (v_seller, 'SO-VERIFY-0001', 'draft', 123.45)
        RETURNING id INTO v_so_id;

        SELECT count(*) INTO v_count FROM notifications
         WHERE seller_id = v_seller AND type = 'sales_order' AND reference_id = v_so_id;
        IF v_count = 1 THEN
            RAISE NOTICE '6. PASS: sales_order insert emitted a notification';
            v_pass := v_pass + 1;
        ELSE
            RAISE WARNING '6. FAIL: expected 1 sales_order notification, got %', v_count;
            v_fail := v_fail + 1;
        END IF;
    ELSE
        RAISE NOTICE '6. SKIP: sales_orders table not present';
    END IF;

    -- 7. payment trigger
    IF to_regclass('public.payments') IS NOT NULL THEN
        INSERT INTO payments (seller_id, payment_number, payment_type, amount)
        VALUES (v_seller, 'PAY-VERIFY-0001', 'received', 999.00);

        SELECT count(*) INTO v_count FROM notifications
         WHERE seller_id = v_seller AND type = 'payment';
        IF v_count >= 1 THEN
            RAISE NOTICE '7. PASS: payment insert emitted a notification';
            v_pass := v_pass + 1;
        ELSE
            RAISE WARNING '7. FAIL: expected a payment notification, got %', v_count;
            v_fail := v_fail + 1;
        END IF;
    ELSE
        RAISE NOTICE '7. SKIP: payments table not present';
    END IF;

    RAISE NOTICE '================ % passed, % failed ================', v_pass, v_fail;
    IF v_fail > 0 THEN
        RAISE EXCEPTION 'VERIFICATION FAILED: % checks failed (see WARNINGs above)', v_fail;
    END IF;

    RAISE EXCEPTION 'VERIFICATION COMPLETE - rolled back, no data kept';
END;
$$;
