-- =============================================================================
-- Field force: customer visits (GPS check-in / check-out) and visit photos for the
-- mobile app (mobile-app/), served by app/api/mobile/visits and app/api/mobile/photos.
--
-- TABLES
--   field_visits  one row per visit. `client_visit_id` is the id the phone generated
--                 offline; UNIQUE (seller_id, client_visit_id) makes the sync upsert
--                 idempotent across retries.
--   visit_photos  one row per uploaded photo; the file lives in Storage bucket
--                 'visit-photos' at `<seller_id>/<visit_id>/<uuid>.<ext>`.
--                 `client_photo_id` (optional) makes photo uploads idempotent too.
--
-- TENANCY
--   seller_id defaults to auth.uid(); RLS is owner-only (seller_id = auth.uid()) for
--   authenticated, nothing for anon. A SECURITY DEFINER trigger rejects references to
--   another seller's customer / sales order / visit (RLS alone cannot: a foreign key
--   check does not go through the caller's policies).
--
-- STORAGE
--   Only when the Supabase `storage` schema exists (it does not on plain Postgres or in
--   scripts/db-tests): create the private bucket and policies that let an authenticated
--   user insert / read objects only under their own `<auth.uid()>/` prefix.
--
-- Idempotent. Safe to re-run.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. field_visits
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS field_visits (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id        UUID NOT NULL DEFAULT auth.uid(),
    customer_id      UUID REFERENCES customers(id) ON DELETE SET NULL,
    client_visit_id  TEXT NOT NULL,
    check_in_at      TIMESTAMPTZ,
    check_out_at     TIMESTAMPTZ,
    check_in_lat     NUMERIC(9,6),
    check_in_lng     NUMERIC(9,6),
    check_out_lat    NUMERIC(9,6),
    check_out_lng    NUMERIC(9,6),
    accuracy_m       NUMERIC,
    purpose          TEXT,
    notes            TEXT,
    outcome          TEXT,
    order_id         UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT field_visits_seller_client_unique UNIQUE (seller_id, client_visit_id),
    CONSTRAINT field_visits_client_id_check
        CHECK (length(client_visit_id) BETWEEN 1 AND 128),
    CONSTRAINT field_visits_check_in_lat_check  CHECK (check_in_lat  BETWEEN -90  AND 90),
    CONSTRAINT field_visits_check_in_lng_check  CHECK (check_in_lng  BETWEEN -180 AND 180),
    CONSTRAINT field_visits_check_out_lat_check CHECK (check_out_lat BETWEEN -90  AND 90),
    CONSTRAINT field_visits_check_out_lng_check CHECK (check_out_lng BETWEEN -180 AND 180),
    CONSTRAINT field_visits_accuracy_check      CHECK (accuracy_m >= 0),
    CONSTRAINT field_visits_text_lengths_check
        CHECK (length(COALESCE(purpose, '')) <= 500
           AND length(COALESCE(notes, '')) <= 5000
           AND length(COALESCE(outcome, '')) <= 500)
);

CREATE INDEX IF NOT EXISTS idx_field_visits_seller_checkin
    ON field_visits (seller_id, check_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_field_visits_customer ON field_visits (customer_id);
CREATE INDEX IF NOT EXISTS idx_field_visits_order    ON field_visits (order_id);

DROP TRIGGER IF EXISTS trg_field_visits_touch ON field_visits;
CREATE TRIGGER trg_field_visits_touch
    BEFORE UPDATE ON field_visits
    FOR EACH ROW EXECUTE FUNCTION erp_touch_updated_at();

CREATE OR REPLACE FUNCTION erp_guard_field_visit_tenancy()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_require_same_seller('customers',    NEW.customer_id, NEW.seller_id, 'Customer');
    PERFORM erp_require_same_seller('sales_orders', NEW.order_id,    NEW.seller_id, 'Sales order');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_field_visit_tenancy ON field_visits;
CREATE TRIGGER trg_guard_field_visit_tenancy
    BEFORE INSERT OR UPDATE OF seller_id, customer_id, order_id ON field_visits
    FOR EACH ROW EXECUTE FUNCTION erp_guard_field_visit_tenancy();

ALTER TABLE field_visits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS field_visits_seller_all ON field_visits;
CREATE POLICY field_visits_seller_all ON field_visits
    FOR ALL TO authenticated
    USING (seller_id = auth.uid())
    WITH CHECK (seller_id = auth.uid());
REVOKE ALL ON field_visits FROM anon;

COMMENT ON TABLE field_visits IS
    'Field-force customer visits from the mobile app. client_visit_id = id generated on '
    'the device; UNIQUE (seller_id, client_visit_id) makes sync upserts idempotent.';

-- -----------------------------------------------------------------------------
-- 2. visit_photos
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visit_photos (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id        UUID NOT NULL DEFAULT auth.uid(),
    visit_id         UUID NOT NULL REFERENCES field_visits(id) ON DELETE CASCADE,
    client_photo_id  TEXT,
    storage_path     TEXT NOT NULL,
    content_type     TEXT,
    size_bytes       INTEGER,
    photo_type       TEXT,
    caption          TEXT,
    taken_at         TIMESTAMPTZ,
    lat              NUMERIC(9,6),
    lng              NUMERIC(9,6),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT visit_photos_content_type_check
        CHECK (content_type IS NULL OR content_type IN ('image/jpeg','image/png','image/webp')),
    CONSTRAINT visit_photos_size_check
        CHECK (size_bytes IS NULL OR size_bytes BETWEEN 1 AND 5242880),
    CONSTRAINT visit_photos_lat_check CHECK (lat BETWEEN -90  AND 90),
    CONSTRAINT visit_photos_lng_check CHECK (lng BETWEEN -180 AND 180),
    CONSTRAINT visit_photos_client_id_check
        CHECK (client_photo_id IS NULL OR length(client_photo_id) BETWEEN 1 AND 128),
    CONSTRAINT visit_photos_text_lengths_check
        CHECK (length(COALESCE(photo_type, '')) <= 50 AND length(COALESCE(caption, '')) <= 1000)
);

CREATE INDEX IF NOT EXISTS idx_visit_photos_visit ON visit_photos (visit_id);
CREATE INDEX IF NOT EXISTS idx_visit_photos_seller ON visit_photos (seller_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_visit_photos_seller_client
    ON visit_photos (seller_id, client_photo_id) WHERE client_photo_id IS NOT NULL;

-- The visit must be the seller's own, and the object must sit under the seller's prefix
-- (the same prefix the storage policies below enforce).
CREATE OR REPLACE FUNCTION erp_guard_visit_photo_tenancy()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_owner UUID;
BEGIN
    SELECT seller_id INTO v_owner FROM field_visits WHERE id = NEW.visit_id;
    IF v_owner IS NULL THEN
        RAISE EXCEPTION 'Visit % does not exist', NEW.visit_id USING ERRCODE = '23503';
    END IF;
    IF v_owner IS DISTINCT FROM NEW.seller_id THEN
        RAISE EXCEPTION 'Visit % belongs to another seller', NEW.visit_id USING ERRCODE = '42501';
    END IF;
    IF NEW.storage_path IS NULL
       OR split_part(NEW.storage_path, '/', 1) <> NEW.seller_id::TEXT
       OR NEW.storage_path LIKE '%..%' THEN
        RAISE EXCEPTION 'storage_path must be under the seller''s own folder'
            USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_visit_photo_tenancy ON visit_photos;
CREATE TRIGGER trg_guard_visit_photo_tenancy
    BEFORE INSERT OR UPDATE OF seller_id, visit_id, storage_path ON visit_photos
    FOR EACH ROW EXECUTE FUNCTION erp_guard_visit_photo_tenancy();

ALTER TABLE visit_photos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS visit_photos_seller_all ON visit_photos;
CREATE POLICY visit_photos_seller_all ON visit_photos
    FOR ALL TO authenticated
    USING (seller_id = auth.uid())
    WITH CHECK (seller_id = auth.uid());
REVOKE ALL ON visit_photos FROM anon;

COMMENT ON TABLE visit_photos IS
    'Photos taken on field visits. File in Storage bucket visit-photos at '
    '<seller_id>/<visit_id>/<uuid>.<ext>.';

-- Trigger functions are internal: no direct calls from API roles.
REVOKE ALL ON FUNCTION erp_guard_field_visit_tenancy() FROM PUBLIC;
REVOKE ALL ON FUNCTION erp_guard_visit_photo_tenancy() FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION erp_guard_field_visit_tenancy() FROM anon;
        REVOKE ALL ON FUNCTION erp_guard_visit_photo_tenancy() FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON FUNCTION erp_guard_field_visit_tenancy() FROM authenticated;
        REVOKE ALL ON FUNCTION erp_guard_visit_photo_tenancy() FROM authenticated;
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Storage bucket + object policies (Supabase only)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
        RAISE NOTICE 'storage schema not present; skipped visit-photos bucket and policies';
        RETURN;
    END IF;

    INSERT INTO storage.buckets (id, name, public)
    VALUES ('visit-photos', 'visit-photos', false)
    ON CONFLICT DO NOTHING;

    -- Defence in depth where this Storage version supports per-bucket limits
    -- (the API route enforces the same 5 MB / JPEG-PNG-WebP rule).
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'storage' AND table_name = 'buckets'
                  AND column_name = 'file_size_limit')
       AND EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'storage' AND table_name = 'buckets'
                      AND column_name = 'allowed_mime_types') THEN
        EXECUTE $q$
            UPDATE storage.buckets
               SET public = false,
                   file_size_limit = 5242880,
                   allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp']
             WHERE id = 'visit-photos'
        $q$;
    END IF;

    EXECUTE 'DROP POLICY IF EXISTS visit_photos_owner_insert ON storage.objects';
    EXECUTE $p$
        CREATE POLICY visit_photos_owner_insert ON storage.objects
            FOR INSERT TO authenticated
            WITH CHECK (bucket_id = 'visit-photos'
                        AND auth.uid() IS NOT NULL
                        AND split_part(name, '/', 1) = auth.uid()::TEXT)
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS visit_photos_owner_select ON storage.objects';
    EXECUTE $p$
        CREATE POLICY visit_photos_owner_select ON storage.objects
            FOR SELECT TO authenticated
            USING (bucket_id = 'visit-photos'
                   AND auth.uid() IS NOT NULL
                   AND split_part(name, '/', 1) = auth.uid()::TEXT)
    $p$;
END;
$$;

DO $$
BEGIN
    IF to_regclass('public.field_visits') IS NOT NULL
       AND to_regclass('public.visit_photos') IS NOT NULL THEN
        RAISE NOTICE 'field_visits and visit_photos installed.';
    ELSE
        RAISE WARNING 'field force tables did not install';
    END IF;
END;
$$;
