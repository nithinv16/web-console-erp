-- =============================================================================
-- notifications — extend the EXISTING deployed table to a seller-scoped feed
-- =============================================================================
--
-- WHY THIS IS AN ALTER, NOT A CREATE
--
-- A `notifications` table already exists in the deployed database, hand-created for the
-- wholesaler pages with columns: id, user_id, title, message, type, data, `read`,
-- created_at. An earlier version of this migration used CREATE TABLE IF NOT EXISTS,
-- which silently did nothing against that existing table — so erp_notify then failed
-- with "column seller_id does not exist".
--
-- This migration instead ADDs the columns the ERP notification system needs, keyed on
-- seller_id (= auth.uid()) like every other ERP table, WITHOUT dropping the table or
-- its existing rows, and keeps the legacy `read` column in sync with the new `is_read`
-- so the wholesaler pages (which write `read`) and the ERP feed (which uses `is_read`)
-- both keep working.
--
-- DEPLOYED BASE COLUMNS (confirmed): id uuid, user_id uuid, title text, message text,
-- type text, data jsonb, read boolean, created_at timestamptz.
--
-- Idempotent. Safe to re-run.
-- =============================================================================

DO $$
BEGIN
    IF to_regclass('public.notifications') IS NULL THEN
        RAISE EXCEPTION 'Expected an existing notifications table; none found. '
            'Investigate before proceeding.';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. Add the columns the seller-scoped feed needs.
-- -----------------------------------------------------------------------------
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS seller_id      UUID;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS category       TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS priority       TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read        BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at        TIMESTAMPTZ;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS reference_type TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS reference_id   UUID;

-- data may have been nullable; give it a default so inserts that omit it succeed.
ALTER TABLE notifications ALTER COLUMN data SET DEFAULT '{}'::jsonb;

-- priority CHECK, added separately so it does not fail if the column already existed
-- with out-of-range values (none expected, but be defensive).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conrelid = 'public.notifications'::regclass
           AND conname  = 'notifications_priority_check') THEN
        ALTER TABLE notifications
            ADD CONSTRAINT notifications_priority_check
            CHECK (priority IN ('low','normal','high','urgent'));
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 2. Backfill existing rows.
--    seller_id from user_id (the legacy rows are addressed by user_id, and in the
--    seller model the seller IS the user). is_read from the legacy `read` flag.
-- -----------------------------------------------------------------------------
UPDATE notifications SET seller_id = user_id  WHERE seller_id IS NULL AND user_id IS NOT NULL;
UPDATE notifications SET is_read   = COALESCE(read, FALSE) WHERE is_read IS DISTINCT FROM COALESCE(read, FALSE);

-- Now that legacy rows carry a seller_id, default new rows to the caller and require it.
ALTER TABLE notifications ALTER COLUMN seller_id SET DEFAULT auth.uid();

-- Only enforce NOT NULL if there are no rows left without a seller_id (there should be
-- none after the backfill, but a legacy row with a NULL user_id would block it).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM notifications WHERE seller_id IS NULL) THEN
        ALTER TABLE notifications ALTER COLUMN seller_id SET NOT NULL;
    ELSE
        RAISE NOTICE 'Some notifications have a NULL seller_id (legacy rows with no user_id); '
                     'leaving seller_id nullable. They will not appear in any seller feed.';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 3. Keep `read` and `is_read` in sync in BOTH directions, so the legacy wholesaler
--    pages (write `read`) and the ERP feed (write `is_read`) agree.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION notifications_sync_read_flags()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    -- Whichever flag changed wins; on insert, reconcile the two.
    IF TG_OP = 'INSERT' THEN
        IF NEW.is_read IS DISTINCT FROM COALESCE(NEW.read, FALSE) THEN
            -- Prefer is_read when set true; otherwise take read.
            IF NEW.is_read THEN NEW.read := TRUE;
            ELSIF NEW.read THEN NEW.is_read := TRUE;
            END IF;
        END IF;
    ELSE
        IF NEW.is_read IS DISTINCT FROM OLD.is_read THEN
            NEW.read := NEW.is_read;
        ELSIF NEW.read IS DISTINCT FROM OLD.read THEN
            NEW.is_read := NEW.read;
        END IF;
    END IF;

    IF NEW.is_read AND NEW.read_at IS NULL THEN
        NEW.read_at := NOW();
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_sync_read ON notifications;
CREATE TRIGGER trg_notifications_sync_read
    BEFORE INSERT OR UPDATE OF is_read, read ON notifications
    FOR EACH ROW EXECUTE FUNCTION notifications_sync_read_flags();


-- -----------------------------------------------------------------------------
-- 4. Indexes for the badge and the feed.
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_notifications_seller_unread
    ON notifications (seller_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_seller_created
    ON notifications (seller_id, created_at DESC);


-- -----------------------------------------------------------------------------
-- 5. Row-level security — seller sees/writes only their own rows.
--    Replaces any prior policy so the tenancy key is seller_id.
-- -----------------------------------------------------------------------------
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_seller_all ON notifications;
CREATE POLICY notifications_seller_all ON notifications
    FOR ALL TO authenticated
    USING (seller_id = auth.uid())
    WITH CHECK (seller_id = auth.uid());


-- -----------------------------------------------------------------------------
-- 6. Realtime — ensure membership in the supabase_realtime publication.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
             WHERE pubname = 'supabase_realtime'
               AND schemaname = 'public'
               AND tablename = 'notifications'
        ) THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
        END IF;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 7. Summary
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema='public' AND table_name='notifications'
                  AND column_name='seller_id') THEN
        RAISE NOTICE 'notifications extended with seller_id/is_read/etc. '
                     'Re-run 20260916000015 (erp_notify) if it failed earlier, then verify.';
    ELSE
        RAISE WARNING 'notifications.seller_id was not added';
    END IF;
END;
$$;
