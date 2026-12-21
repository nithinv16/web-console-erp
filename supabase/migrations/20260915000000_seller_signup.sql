-- =============================================================================
-- Seller sign-up (wholesalers and manufacturers)
-- =============================================================================
--
-- WHAT THIS ADDS
--   1. `seller_signup_phone_status(text)`  — pre-flight check so the UI can tell a
--      new seller from an existing one BEFORE burning an SMS.
--   2. `seller_signup_submit(...)`         — one transaction that writes the
--      `profiles` row and the `seller_details` row for the caller.
--
-- WHAT THIS DOES NOT TOUCH
--   Nothing that already exists. No existing function is replaced, no table is
--   altered, no trigger, policy, index or constraint is created, dropped or
--   modified, and no row is backfilled. Both function names are new to this
--   database, so `CREATE OR REPLACE` here is a plain create — the DukaaOn mobile
--   app's own RPCs (create_profile_unified, create_seller_profile,
--   fix_profile_creation, create_user_profile, ...) are left exactly as they are.
--   Sections 0, 1 and 4 only read catalogs and report; the only GRANT/REVOKE
--   statements target the two new functions.
--
-- WHY AN RPC INSTEAD OF TWO CLIENT WRITES
--   * Atomicity. `supabase.migrations/20260901000000_transactional_erp_commands.sql`
--     (lines 146-150) raises 42501 on EVERY ERP command when the caller has no
--     `seller_details` row. A sign-up that inserts the profile and then fails on
--     seller_details produces an account that can log in but cannot do anything,
--     and the console papers over it with a synthesised fake object
--     (contexts/AuthContext.tsx:526-541). One function, one transaction, no
--     half-registered sellers.
--   * `profiles` and `seller_details` belong to the shared DukaaOn marketplace
--     schema, not to this repo. Their existing RLS is wide open to any logged-in
--     user — "Authenticated users can insert/update profiles" is
--     `WITH CHECK (true)`, with no `id = auth.uid()` restriction at all — so a
--     direct client write would work but would also mean the sign-up path depends
--     on policies that should be tightened, and would give the browser a free hand
--     over rows it does not own. This function pins the write to `auth.uid()`
--     regardless of what the table policies happen to allow.
--
-- SCHEMA FACTS THIS RELIES ON (read from the live database, not from
-- types/database.ts, which has drifted — see sql/diagnostics/check_seller_signup_schema.sql)
--   profiles       : id uuid PK -> auth.users(id), phone_number text NOT NULL,
--                    role text NOT NULL DEFAULT 'retailer', status text DEFAULT 'active',
--                    business_details jsonb, location_address text, latitude/longitude numeric.
--                    There is NO email / business_name / owner_name / address column;
--                    shop and owner names live inside business_details.
--   seller_details : id uuid PK DEFAULT gen_random_uuid(), user_id uuid -> profiles(id),
--                    business_name text NOT NULL, owner_name text NOT NULL,
--                    seller_type text, status text, address jsonb, location_address text,
--                    gst_number, registration_number, years_in_business int,
--                    description text, tags text[], is_active bool, image_url text.
--
--   CONSTRAINTS CONFIRMED ON THE LIVE DATABASE
--     profiles_pkey                    PRIMARY KEY (id)
--     profiles_id_fkey                 FK id -> auth.users(id) ON DELETE CASCADE
--     profiles_phone_number_key        UNIQUE (phone_number)
--     seller_details_user_id_key       UNIQUE (user_id)
--     seller_details_user_id_fkey      FK user_id -> profiles(id) ON DELETE CASCADE
--     seller_details_seller_type_check CHECK (seller_type IN ('wholesaler','manufacturer'))
--     seller_details_status_check      CHECK (status IN ('pending','approved','rejected'))
--   `profiles.role` has NO check constraint.
--
--   TRIGGERS ON profiles (all benign for these writes, but they do fire)
--     on_profile_insert                       BEFORE INSERT  handle_new_user() — logs only
--     on_profile_update                       BEFORE UPDATE  handle_profile_update() — sets updated_at
--     trg_enforce_profile_financial_authority BEFORE I/U     rejects any write that
--       touches wallet_balance / referral columns. This function sets none of them.
--     trigger_create_user_settings            AFTER INSERT   seeds user settings
--     trigger_create_user_notification_settings AFTER INSERT seeds notification settings
--   There is NO trigger on auth.users, so nothing creates the profile row for us.
--
--   ROLE vs SELLER_TYPE. Every existing seller in this database stores
--   `profiles.role = 'seller'` and puts the wholesaler/manufacturer distinction in
--   `seller_details.seller_type`. `profiles.role` has only ever held 'retailer' or
--   'seller'. This migration follows that convention: role = 'seller' (which is
--   what the console's access gate accepts) and seller_type = the chosen kind.
--
--   APPROVAL. profiles.status = 'active' so the seller can sign in;
--   seller_details.status = 'pending' so staff still gate marketplace visibility.
--   This mirrors the live data (all seller_details rows are 'pending').
--
-- SAFETY
--   * SECURITY DEFINER with a pinned search_path.
--   * seller_signup_submit derives identity from auth.uid() only. It takes no user
--     id parameter, so one authenticated user can never register another.
--   * EXECUTE revoked from PUBLIC and anon on the write function.
--   * A transaction-scoped advisory lock keyed on the user id serialises concurrent
--     submissions for the same account, so a double-tap cannot create two
--     seller_details rows.
--
-- Idempotent: safe to run more than once.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Preflight — confirm the shared tables and the columns we write are present.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_missing TEXT[] := ARRAY[]::TEXT[];
    v_pair    TEXT[][] := ARRAY[
        ARRAY['profiles',       'phone_number'],
        ARRAY['profiles',       'role'],
        ARRAY['profiles',       'status'],
        ARRAY['profiles',       'business_details'],
        ARRAY['seller_details', 'user_id'],
        ARRAY['seller_details', 'business_name'],
        ARRAY['seller_details', 'owner_name'],
        ARRAY['seller_details', 'seller_type'],
        ARRAY['seller_details', 'status'],
        ARRAY['seller_details', 'address']
    ];
    i INT;
    v_table TEXT;
    v_column TEXT;
BEGIN
    IF to_regclass('public.profiles') IS NULL THEN
        RAISE EXCEPTION 'public.profiles does not exist; seller sign-up cannot be installed';
    END IF;
    IF to_regclass('public.seller_details') IS NULL THEN
        RAISE EXCEPTION 'public.seller_details does not exist; seller sign-up cannot be installed';
    END IF;

    -- Index the 2D array element-wise: a slice like v_pair[i:i][1:2] keeps two
    -- dimensions, so [1]/[2] would come back NULL.
    FOR i IN 1 .. array_length(v_pair, 1) LOOP
        v_table  := v_pair[i][1];
        v_column := v_pair[i][2];
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public'
               AND table_name = v_table
               AND column_name = v_column
        ) THEN
            v_missing := array_append(v_missing, v_table || '.' || v_column);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'seller sign-up expects these columns, which are absent: %',
            array_to_string(v_missing, ', ');
    END IF;

    RAISE NOTICE 'Preflight OK: profiles and seller_details have every column the sign-up writes.';
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. Uniqueness this sign-up depends on.
--
--    Both constraints already exist on the live database, so this section only
--    asserts them. It creates nothing: adding a constraint to a table the mobile
--    app also writes is not something a console migration should do silently.
--      * seller_details_user_id_key  UNIQUE (user_id)     -> one details row per seller
--      * profiles_phone_number_key   UNIQUE (phone_number) -> one profile per number
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_has_sd_unique BOOLEAN;
    v_has_ph_unique BOOLEAN;
    v_dupes BIGINT;
BEGIN
    -- attname is `name`, not `text`: array_agg would yield name[] and there is no
    -- name[] = text[] operator, so cast each element.
    SELECT EXISTS (
        SELECT 1 FROM pg_index i
        WHERE i.indrelid = to_regclass('public.seller_details')
          AND i.indisunique
          AND (SELECT array_agg(a.attname::text ORDER BY a.attname)
                 FROM pg_attribute a
                WHERE a.attrelid = i.indrelid
                  AND a.attnum = ANY (i.indkey)) = ARRAY['user_id']
    ) INTO v_has_sd_unique;

    SELECT EXISTS (
        SELECT 1 FROM pg_index i
        WHERE i.indrelid = to_regclass('public.profiles')
          AND i.indisunique
          AND (SELECT array_agg(a.attname::text ORDER BY a.attname)
                 FROM pg_attribute a
                WHERE a.attrelid = i.indrelid
                  AND a.attnum = ANY (i.indkey)) = ARRAY['phone_number']
    ) INTO v_has_ph_unique;

    IF v_has_sd_unique THEN
        RAISE NOTICE 'OK: seller_details.user_id is unique.';
    ELSE
        SELECT COUNT(*) INTO v_dupes FROM (
            SELECT user_id FROM public.seller_details
            WHERE user_id IS NOT NULL GROUP BY user_id HAVING COUNT(*) > 1
        ) d;
        RAISE WARNING 'seller_details.user_id is NOT unique (% duplicated owner(s)). seller_signup_submit still serialises via an advisory lock, but app/profile/page.tsx:190 upserts without onConflict and .single() reads will break once duplicates appear.', v_dupes;
    END IF;

    IF v_has_ph_unique THEN
        RAISE NOTICE 'OK: profiles.phone_number is unique.';
    ELSE
        RAISE WARNING 'profiles.phone_number is NOT unique; seller_signup_phone_status may match more than one profile.';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 2. Pre-flight check: is this phone number already registered, and as what?
--
--    Returns a coarse label only — never a user id, a name or a business — so it
--    leaks nothing that `anon` cannot already read through the existing
--    permissive SELECT policy on `profiles`.
--
--      'available'        no profile for this number; a fresh sign-up
--      'seller'           already a seller/wholesaler/manufacturer -> send to /login
--      'seller_incomplete' seller profile exists but seller_details is missing
--                          -> resume the sign-up at the business-details step
--      'retailer'         registered as a buyer in the DukaaOn app -> cannot use
--                          this console; the two roles are not interchangeable
--      'other'            some other role; route to support
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seller_signup_phone_status(p_phone_number TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_phone TEXT;
    v_role  TEXT;
    v_id    UUID;
    v_has_details BOOLEAN;
BEGIN
    -- Every phone_number in this database is exactly 10 digits with no country
    -- code, matching what app/login/page.tsx sends to signInWithOtp.
    v_phone := regexp_replace(COALESCE(p_phone_number, ''), '\D', '', 'g');
    IF length(v_phone) > 10 THEN
        v_phone := right(v_phone, 10);
    END IF;

    IF length(v_phone) <> 10 THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_INVALID_PHONE: expected a 10-digit phone number'
            USING ERRCODE = '22023';
    END IF;

    SELECT p.id, p.role INTO v_id, v_role
    FROM public.profiles p
    WHERE p.phone_number = v_phone
    ORDER BY p.created_at NULLS LAST
    LIMIT 1;

    IF v_id IS NULL THEN
        RETURN 'available';
    END IF;

    IF v_role IN ('seller', 'wholesaler', 'manufacturer') THEN
        SELECT EXISTS (SELECT 1 FROM public.seller_details sd WHERE sd.user_id = v_id)
          INTO v_has_details;
        RETURN CASE WHEN v_has_details THEN 'seller' ELSE 'seller_incomplete' END;
    END IF;

    IF v_role = 'retailer' THEN
        RETURN 'retailer';
    END IF;

    RETURN 'other';
END;
$$;

COMMENT ON FUNCTION public.seller_signup_phone_status(TEXT) IS
    'Coarse registration status for a 10-digit phone number, so the sign-up UI can branch before sending an OTP. Returns available | seller | seller_incomplete | retailer | other.';

-- Grants are guarded on role existence so this file also installs on a plain
-- Postgres (local dev) that has no Supabase `anon` / `authenticated` roles.
DO $$
BEGIN
    REVOKE ALL ON FUNCTION public.seller_signup_phone_status(TEXT) FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        GRANT EXECUTE ON FUNCTION public.seller_signup_phone_status(TEXT) TO anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION public.seller_signup_phone_status(TEXT) TO authenticated;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 3. The sign-up itself.
--
--    Call this AFTER supabase.auth.verifyOtp() has succeeded: profiles.id is a
--    foreign key to auth.users(id), so the auth user must exist first (verified:
--    inserting an unknown id fails with 23503 profiles_id_fkey).
--
--    Re-callable. A seller who abandons the form mid-way, or who wants to correct
--    a detail, can submit again; existing values are only overwritten by
--    non-empty incoming ones.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seller_signup_submit(
    p_seller_type         TEXT,
    p_business_name       TEXT,
    p_owner_name          TEXT,
    p_phone_number        TEXT    DEFAULT NULL,
    p_gst_number          TEXT    DEFAULT NULL,
    p_registration_number TEXT    DEFAULT NULL,
    p_years_in_business   INTEGER DEFAULT NULL,
    p_description         TEXT    DEFAULT NULL,
    p_address             JSONB   DEFAULT NULL,
    p_location_address    TEXT    DEFAULT NULL,
    p_latitude            NUMERIC DEFAULT NULL,
    p_longitude           NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid           UUID := auth.uid();
    v_seller_type   TEXT;
    v_business_name TEXT;
    v_owner_name    TEXT;
    v_phone         TEXT;
    v_auth_phone    TEXT;
    v_location      TEXT;
    v_existing_role TEXT;
    v_profile_new   BOOLEAN := FALSE;
    v_details_id    UUID;
    v_details_new   BOOLEAN := FALSE;
    v_role          TEXT;
    v_status        TEXT;
BEGIN
    -- --- identity -----------------------------------------------------------
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_NOT_AUTHENTICATED: verify your phone number before submitting business details'
            USING ERRCODE = '42501';
    END IF;

    -- --- validation ---------------------------------------------------------
    v_seller_type   := lower(btrim(COALESCE(p_seller_type, '')));
    v_business_name := btrim(COALESCE(p_business_name, ''));
    v_owner_name    := btrim(COALESCE(p_owner_name, ''));

    IF v_seller_type NOT IN ('wholesaler', 'manufacturer') THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_INVALID_TYPE: seller_type must be wholesaler or manufacturer, got %', COALESCE(p_seller_type, 'null')
            USING ERRCODE = '22023';
    END IF;

    IF v_business_name = '' OR v_owner_name = '' THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_MISSING_FIELD: business_name and owner_name are required'
            USING ERRCODE = '22023';
    END IF;

    IF p_years_in_business IS NOT NULL AND (p_years_in_business < 0 OR p_years_in_business > 200) THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_INVALID_FIELD: years_in_business must be between 0 and 200'
            USING ERRCODE = '22023';
    END IF;

    -- GST is optional, but if supplied it must look like a GSTIN. Normalising here
    -- rather than trusting the client keeps the stored value consistent for the
    -- GST filing/reconciliation features that read it later.
    IF p_gst_number IS NOT NULL AND btrim(p_gst_number) <> '' THEN
        IF upper(btrim(p_gst_number)) !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$' THEN
            RAISE EXCEPTION 'SELLER_SIGNUP_INVALID_GST: % is not a valid 15-character GSTIN', btrim(p_gst_number)
                USING ERRCODE = '22023';
        END IF;
    END IF;

    -- --- phone number -------------------------------------------------------
    -- Prefer the number the OTP was actually verified against; fall back to the
    -- value the form supplied. Stored as 10 digits to match every existing row.
    SELECT u.phone INTO v_auth_phone FROM auth.users u WHERE u.id = v_uid;

    v_phone := regexp_replace(COALESCE(NULLIF(btrim(COALESCE(v_auth_phone, '')), ''), COALESCE(p_phone_number, '')), '\D', '', 'g');
    IF length(v_phone) > 10 THEN
        v_phone := right(v_phone, 10);
    END IF;

    IF length(v_phone) <> 10 THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_INVALID_PHONE: could not resolve a 10-digit phone number for this account'
            USING ERRCODE = '22023';
    END IF;

    -- --- serialise concurrent submissions for this account ------------------
    -- Transaction-scoped, so it is released on COMMIT or ROLLBACK. Makes the
    -- check-then-insert on seller_details below race free on its own, without
    -- relying on seller_details_user_id_key being present.
    PERFORM pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

    -- --- is the number already spoken for by a different account? -----------
    -- profiles.phone_number is UNIQUE (profiles_phone_number_key). Without this
    -- check the INSERT below would surface as a bare 23505 that the UI cannot
    -- explain. Reachable when the same person verified a new auth user for a
    -- number that an older profile still holds.
    IF EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.phone_number = v_phone AND p.id <> v_uid
    ) THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_PHONE_TAKEN: % is already linked to another account. Sign in with it, or contact support.', v_phone
            USING ERRCODE = '42501';
    END IF;

    -- --- refuse to convert a buyer account ----------------------------------
    SELECT p.role INTO v_existing_role FROM public.profiles p WHERE p.id = v_uid;

    IF v_existing_role IS NOT NULL
       AND v_existing_role NOT IN ('seller', 'wholesaler', 'manufacturer') THEN
        RAISE EXCEPTION 'SELLER_SIGNUP_ROLE_CONFLICT: this phone number is already registered as % in the DukaaOn app. Use a different number or contact support to convert the account.', v_existing_role
            USING ERRCODE = '42501';
    END IF;

    -- --- profiles -----------------------------------------------------------
    -- role stays 'seller' (the value every existing seller uses and the console's
    -- access gate accepts); the wholesaler/manufacturer distinction is carried by
    -- seller_details.seller_type.
    -- business_details is merged, never replaced: the mobile app stores its own
    -- keys in there and must not lose them.
    INSERT INTO public.profiles AS p (
        id, phone_number, role, status, business_details,
        location_address, latitude, longitude, created_at, updated_at
    )
    VALUES (
        v_uid,
        v_phone,
        'seller',
        'active',
        jsonb_strip_nulls(jsonb_build_object(
            'shopName',  v_business_name,
            'ownerName', v_owner_name,
            'address',   NULLIF(btrim(COALESCE(p_location_address, '')), ''),
            'pincode',   NULLIF(btrim(COALESCE(p_address ->> 'pincode', '')), ''),
            'sellerType', v_seller_type,
            'signupSource', 'erp_console'
        )),
        NULLIF(btrim(COALESCE(p_location_address, '')), ''),
        p_latitude,
        p_longitude,
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE
    SET role             = CASE WHEN p.role IN ('seller', 'wholesaler', 'manufacturer')
                                THEN p.role ELSE 'seller' END,
        status           = COALESCE(p.status, 'active'),
        phone_number     = COALESCE(NULLIF(btrim(p.phone_number), ''), EXCLUDED.phone_number),
        business_details = COALESCE(p.business_details, '{}'::jsonb) || EXCLUDED.business_details,
        location_address = COALESCE(EXCLUDED.location_address, p.location_address),
        latitude         = COALESCE(EXCLUDED.latitude, p.latitude),
        longitude        = COALESCE(EXCLUDED.longitude, p.longitude),
        updated_at       = NOW()
    -- xmax = 0 on a row that was inserted; non-zero when ON CONFLICT updated it.
    RETURNING p.role, (p.xmax = 0) INTO v_role, v_profile_new;

    -- --- seller_details -----------------------------------------------------
    v_location := NULLIF(btrim(COALESCE(p_location_address, '')), '');

    SELECT sd.id INTO v_details_id
    FROM public.seller_details sd
    WHERE sd.user_id = v_uid
    LIMIT 1;

    IF v_details_id IS NULL THEN
        INSERT INTO public.seller_details (
            user_id, business_name, owner_name, seller_type, status,
            gst_number, registration_number, years_in_business, description,
            address, location_address, latitude, longitude, is_active,
            created_at, updated_at
        )
        VALUES (
            v_uid,
            v_business_name,
            v_owner_name,
            v_seller_type,
            'pending',                      -- staff approve marketplace visibility
            NULLIF(upper(btrim(COALESCE(p_gst_number, ''))), ''),
            NULLIF(btrim(COALESCE(p_registration_number, '')), ''),
            p_years_in_business,
            NULLIF(btrim(COALESCE(p_description, '')), ''),
            COALESCE(p_address, '{}'::jsonb),
            v_location,
            p_latitude,
            p_longitude,
            TRUE,
            NOW(),
            NOW()
        )
        RETURNING id INTO v_details_id;

        v_details_new := TRUE;
    ELSE
        -- Re-submission: fill gaps and apply edits, but never blank a stored value
        -- because the form omitted it.
        UPDATE public.seller_details sd
        SET business_name       = v_business_name,
            owner_name          = v_owner_name,
            seller_type         = v_seller_type,
            status              = COALESCE(sd.status, 'pending'),
            gst_number          = COALESCE(NULLIF(upper(btrim(COALESCE(p_gst_number, ''))), ''), sd.gst_number),
            registration_number = COALESCE(NULLIF(btrim(COALESCE(p_registration_number, '')), ''), sd.registration_number),
            years_in_business   = COALESCE(p_years_in_business, sd.years_in_business),
            description         = COALESCE(NULLIF(btrim(COALESCE(p_description, '')), ''), sd.description),
            address             = CASE WHEN p_address IS NULL OR p_address = '{}'::jsonb
                                       THEN sd.address ELSE p_address END,
            location_address    = COALESCE(v_location, sd.location_address),
            latitude            = COALESCE(p_latitude, sd.latitude),
            longitude           = COALESCE(p_longitude, sd.longitude),
            is_active           = COALESCE(sd.is_active, TRUE),
            updated_at          = NOW()
        WHERE sd.id = v_details_id;
    END IF;

    SELECT sd.status INTO v_status FROM public.seller_details sd WHERE sd.id = v_details_id;

    RETURN jsonb_build_object(
        'user_id',            v_uid,
        'phone_number',       v_phone,
        'role',               v_role,
        'seller_details_id',  v_details_id,
        'seller_type',        v_seller_type,
        'status',             v_status,
        'profile_created',    v_profile_new,
        'details_created',    v_details_new
    );
END;
$$;

COMMENT ON FUNCTION public.seller_signup_submit(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, JSONB, TEXT, NUMERIC, NUMERIC) IS
    'Registers the calling authenticated user as a seller: writes public.profiles (role=seller) and public.seller_details (seller_type=wholesaler|manufacturer, status=pending) in one transaction. Identity comes from auth.uid(); there is no user id parameter. Idempotent — re-submitting updates instead of duplicating.';

-- Only `authenticated` may register a seller. `anon` must never reach a function
-- that writes profiles, even though the function checks auth.uid() itself.
DO $$
BEGIN
    REVOKE ALL ON FUNCTION public.seller_signup_submit(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, JSONB, TEXT, NUMERIC, NUMERIC) FROM PUBLIC;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION public.seller_signup_submit(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, JSONB, TEXT, NUMERIC, NUMERIC) FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION public.seller_signup_submit(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, JSONB, TEXT, NUMERIC, NUMERIC) TO authenticated;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 4. Post-install verification
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_fn TEXT;
    v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
    FOREACH v_fn IN ARRAY ARRAY['seller_signup_phone_status', 'seller_signup_submit'] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.proname = v_fn
        ) THEN
            v_missing := array_append(v_missing, v_fn);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'Install incomplete, missing: %', array_to_string(v_missing, ', ');
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
       AND has_function_privilege('anon',
             'public.seller_signup_submit(text,text,text,text,text,text,integer,text,jsonb,text,numeric,numeric)',
             'EXECUTE') THEN
        RAISE EXCEPTION 'anon can execute seller_signup_submit; the REVOKE did not take effect';
    END IF;

    RAISE NOTICE 'Seller sign-up installed: seller_signup_phone_status (anon+authenticated), seller_signup_submit (authenticated only).';
END;
$$;
