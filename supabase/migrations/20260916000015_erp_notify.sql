-- =============================================================================
-- erp_notify + read/count commands — the write path for the notifications feed
-- =============================================================================
--
-- The single entry point for creating a notification, plus the read-state commands
-- the UI needs. All are SECURITY DEFINER and enforce tenancy through
-- erp_assert_seller_owner, so a caller can only ever touch their own rows — and
-- SECURITY DEFINER also lets other server-side commands (erp_create_sales_order,
-- payment flows) emit a notification for the seller without RLS getting in the way.
--
-- erp_notify is idempotent by p_request_id via erp_operation_log, so an event that
-- fires a notification can be retried (or replayed from the offline queue) without
-- producing duplicates.
--
-- These deliberately REPLACE the phantom RPCs the old service referenced
-- (mark_notification_read / mark_all_notifications_read / get_unread_notification_count),
-- which never existed in the deployed database.
--
-- Requires 20260916000014 (notifications) and the shared helpers in 20260901000000.
-- Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Guard
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF to_regclass('public.notifications') IS NULL THEN
        v_missing := array_append(v_missing, 'notifications (20260916000014)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                    WHERE n.nspname='public' AND p.proname='erp_assert_seller_owner') THEN
        v_missing := array_append(v_missing, 'erp_assert_seller_owner (20260901000000)');
    END IF;
    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'Prerequisites not met: %', array_to_string(v_missing, ', ');
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. erp_notify — create a notification for a seller.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_notify(
    p_seller_id      UUID,
    p_title          TEXT,
    p_message        TEXT,
    p_type           TEXT    DEFAULT 'system',
    p_priority       TEXT    DEFAULT 'normal',
    p_category       TEXT    DEFAULT NULL,
    p_reference_type TEXT    DEFAULT NULL,
    p_reference_id   UUID    DEFAULT NULL,
    p_data           JSONB   DEFAULT '{}'::jsonb,
    p_user_id        UUID    DEFAULT NULL,
    p_request_id     TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing JSONB;
    v_id       UUID;
    v_priority TEXT := COALESCE(NULLIF(TRIM(p_priority), ''), 'normal');
    v_result   JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'notify', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF COALESCE(NULLIF(TRIM(p_title), ''), '') = '' THEN
        RAISE EXCEPTION 'A notification needs a title' USING ERRCODE = '22023';
    END IF;
    IF v_priority NOT IN ('low','normal','high','urgent') THEN
        RAISE EXCEPTION 'priority must be low/normal/high/urgent, got %', v_priority
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO notifications (
        seller_id, user_id, type, category, priority, title, message, data,
        reference_type, reference_id)
    VALUES (
        p_seller_id, p_user_id, COALESCE(NULLIF(TRIM(p_type), ''), 'system'),
        p_category, v_priority, p_title, COALESCE(p_message, ''),
        COALESCE(p_data, '{}'::jsonb), p_reference_type, p_reference_id)
    RETURNING id INTO v_id;

    v_result := jsonb_build_object('notification_id', v_id, 'seller_id', p_seller_id);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'notify', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION erp_notify IS
    'Create a seller-scoped notification. Idempotent by p_request_id. Used by the app '
    'and by other server-side commands to emit in-app notifications.';


-- -----------------------------------------------------------------------------
-- 2. erp_mark_notification_read — mark one as read (own rows only).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_mark_notification_read(p_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_seller UUID;
BEGIN
    SELECT seller_id INTO v_seller FROM notifications WHERE id = p_id;
    IF v_seller IS NULL THEN
        RETURN; -- already gone; nothing to do
    END IF;

    PERFORM erp_assert_seller_owner(v_seller);

    UPDATE notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
     WHERE id = p_id AND is_read = FALSE;
END;
$$;

COMMENT ON FUNCTION erp_mark_notification_read(UUID) IS
    'Mark a single notification read. Tenancy checked against the row owner.';


-- -----------------------------------------------------------------------------
-- 3. erp_mark_all_notifications_read — mark all of a seller''s as read.
--    Returns the number of rows flipped.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_mark_all_notifications_read(p_seller_id UUID)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_count INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    WITH upd AS (
        UPDATE notifications
           SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
         WHERE seller_id = p_seller_id AND is_read = FALSE
        RETURNING 1)
    SELECT count(*) INTO v_count FROM upd;

    RETURN v_count;
END;
$$;

COMMENT ON FUNCTION erp_mark_all_notifications_read(UUID) IS
    'Mark every unread notification for a seller as read; returns how many were flipped.';


-- -----------------------------------------------------------------------------
-- 4. erp_unread_notification_count — the badge count.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_unread_notification_count(p_seller_id UUID)
RETURNS INTEGER LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_count INTEGER;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    SELECT count(*) INTO v_count
      FROM notifications
     WHERE seller_id = p_seller_id AND is_read = FALSE;

    RETURN COALESCE(v_count, 0);
END;
$$;

COMMENT ON FUNCTION erp_unread_notification_count(UUID) IS
    'Number of unread notifications for a seller (the header bell badge).';


-- -----------------------------------------------------------------------------
-- 5. Grants — same policy as the other erp commands.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_notify','erp_mark_notification_read',
                             'erp_mark_all_notifications_read','erp_unread_notification_count')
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


-- -----------------------------------------------------------------------------
-- 6. Summary
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                WHERE n.nspname='public' AND p.proname='erp_notify') THEN
        RAISE NOTICE 'erp_notify + read/count commands installed.';
    ELSE
        RAISE WARNING 'erp_notify did not install';
    END IF;
END;
$$;
