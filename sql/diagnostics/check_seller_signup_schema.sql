-- =============================================================================
-- Diagnostic: everything the seller sign-up flow needs to know about
--             `public.profiles` and `public.seller_details`
-- =============================================================================
--
-- Read-only. Every statement reads only system catalogs (pg_catalog /
-- information_schema), so nothing here can fail because a table or column is
-- missing, and nothing is written.
--
-- WHY THIS EXISTS
--   Neither `profiles` nor `seller_details` is created by any SQL in this repo —
--   they belong to the shared DukaaOn marketplace schema that the mobile app owns.
--   `types/database.ts` was hand-written and has already drifted from reality
--   (see section 1). Before adding a second writer to those tables we need the
--   real column set, the real CHECK constraints, the real uniqueness guarantees,
--   the real RLS policies, and the source of the profile-creating RPCs the mobile
--   app already calls.
--
-- HOW TO RUN
--   Supabase Dashboard -> SQL Editor -> paste the whole file -> Run, then share
--   the output. Sections 3, 4, 6 and 8 are the ones that actually change the
--   design; the rest is orientation.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Column inventory for both tables, side by side.
--    This is the authoritative answer to "what are the column names?".
-- -----------------------------------------------------------------------------
SELECT
    c.table_name,
    c.ordinal_position,
    c.column_name,
    c.data_type,
    c.udt_name,
    c.character_maximum_length,
    c.is_nullable,
    c.column_default,
    c.is_generated,
    col_description(format('public.%I', c.table_name)::regclass, c.ordinal_position) AS column_comment
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name IN ('profiles', 'seller_details')
ORDER BY c.table_name, c.ordinal_position;


-- 1b. Same thing, condensed to one row per table. Handy for a quick eyeball
--     against types/database.ts.
SELECT
    c.table_name,
    COUNT(*) AS column_count,
    string_agg(c.column_name, ', ' ORDER BY c.ordinal_position) AS columns
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name IN ('profiles', 'seller_details')
GROUP BY c.table_name
ORDER BY c.table_name;


-- 1c. Columns this codebase reads or writes that may NOT exist on the live table.
--     Every row reported as 'MISSING' is a latent runtime error (PostgREST
--     returns 42703 / PGRST204) in the file listed.
SELECT
    x.table_name,
    x.column_name,
    CASE WHEN EXISTS (
        SELECT 1 FROM information_schema.columns c
         WHERE c.table_schema = 'public'
           AND c.table_name = x.table_name
           AND c.column_name = x.column_name
    ) THEN 'present' ELSE '** MISSING **' END AS status,
    x.used_by
FROM (
    VALUES
        -- referenced by app/profile/page.tsx handleSave()
        ('profiles',       'business_name',    'app/profile/page.tsx:171, contexts/AuthContext.tsx:515'),
        ('profiles',       'owner_name',       'app/profile/page.tsx:172'),
        ('profiles',       'email',            'app/profile/page.tsx:173, contexts/AuthContext.tsx:515'),
        ('profiles',       'address',          'app/profile/page.tsx:175'),
        -- referenced by the RBAC layer / middleware
        ('profiles',       'permissions',      'middleware.ts:109, lib/api/route-guard.ts:121'),
        ('profiles',       'company_id',       'lib/services/company.ts:81 (known absent)'),
        ('profiles',       'is_active',        'app/wholesaler/customers/page.tsx:212'),
        ('profiles',       'last_login',       'contexts/AuthContext.tsx:409'),
        ('profiles',       'last_activity',    'sql/01_rbac_and_foundation_migration.sql:56'),
        ('profiles',       'department_id',    'sql/01_rbac_and_foundation_migration.sql:51'),
        ('profiles',       'employee_id',      'sql/01_rbac_and_foundation_migration.sql:52'),
        ('profiles',       'fire_id',          'types/database.ts:201'),
        ('profiles',       'business_details', 'contexts/AuthContext.tsx:515 (JSONB catch-all)'),
        ('profiles',       'role',             'the console access gate'),
        ('profiles',       'phone_number',     'the OTP login lookup'),
        -- seller_details
        ('seller_details', 'user_id',          'the tenancy key: seller_id = seller_details.user_id'),
        ('seller_details', 'seller_type',      'wholesaler / manufacturer discriminator'),
        ('seller_details', 'profile_image_url','types/database.ts:285 (AuthContext:585 reads image_url instead)'),
        ('seller_details', 'image_url',        'contexts/AuthContext.tsx:585'),
        ('seller_details', 'location_address', 'app/profile/page.tsx:194'),
        ('seller_details', 'is_active',        'not in types/database.ts'),
        ('seller_details', 'years_in_business','not in types/database.ts'),
        ('seller_details', 'description',      'not in types/database.ts'),
        ('seller_details', 'tags',             'not in types/database.ts')
) AS x(table_name, column_name, used_by)
ORDER BY status DESC, x.table_name, x.column_name;


-- -----------------------------------------------------------------------------
-- 2. Keys and foreign keys.
--    Confirms profiles.id -> auth.users(id) (so the auth user must exist BEFORE
--    the profile row) and seller_details.user_id -> profiles(id).
-- -----------------------------------------------------------------------------
SELECT
    con.conrelid::regclass  AS on_table,
    con.conname             AS constraint_name,
    CASE con.contype WHEN 'p' THEN 'PRIMARY KEY'
                     WHEN 'f' THEN 'FOREIGN KEY'
                     WHEN 'u' THEN 'UNIQUE'
                     ELSE con.contype::text END AS kind,
    pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
WHERE con.conrelid IN (
        to_regclass('public.profiles'),
        to_regclass('public.seller_details')
      )
  AND con.contype IN ('p', 'f', 'u')
ORDER BY on_table, kind, constraint_name;


-- -----------------------------------------------------------------------------
-- 3. CHECK constraints  <-- decides what values the sign-up may write
--    Specifically: is `profiles.role` constrained to a fixed list? Is
--    `seller_details.seller_type` constrained to ('wholesaler','manufacturer')?
--    Is `seller_details.status` constrained to ('pending','approved','rejected')?
-- -----------------------------------------------------------------------------
SELECT
    con.conrelid::regclass AS on_table,
    con.conname            AS constraint_name,
    pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
WHERE con.conrelid IN (
        to_regclass('public.profiles'),
        to_regclass('public.seller_details')
      )
  AND con.contype = 'c'
ORDER BY on_table, constraint_name;


-- 3b. If any of those columns is an enum type rather than text + CHECK,
--     this lists the allowed labels.
SELECT
    c.table_name,
    c.column_name,
    t.typname AS enum_type,
    string_agg(e.enumlabel, ' | ' ORDER BY e.enumsortorder) AS allowed_values
FROM information_schema.columns c
JOIN pg_type t   ON t.typname = c.udt_name
JOIN pg_enum e   ON e.enumtypid = t.oid
WHERE c.table_schema = 'public'
  AND c.table_name IN ('profiles', 'seller_details')
GROUP BY c.table_name, c.column_name, t.typname
ORDER BY c.table_name, c.column_name;


-- 3c. De-facto allowed values: what is actually stored today.
--     (Cheap sanity check when there is no CHECK constraint to read.)
SELECT 'profiles.role' AS field, role AS value, COUNT(*) AS rows
FROM public.profiles GROUP BY role
UNION ALL
SELECT 'profiles.status', status, COUNT(*) FROM public.profiles GROUP BY status
UNION ALL
SELECT 'seller_details.seller_type', seller_type, COUNT(*) FROM public.seller_details GROUP BY seller_type
UNION ALL
SELECT 'seller_details.status', status, COUNT(*) FROM public.seller_details GROUP BY status
ORDER BY field, value NULLS FIRST;


-- -----------------------------------------------------------------------------
-- 4. Indexes  <-- decides whether an UPSERT is even possible
--    app/profile/page.tsx already calls seller_details.upsert() without
--    onConflict, which silently degrades to a plain INSERT unless `user_id`
--    carries a UNIQUE index. Check for one.
-- -----------------------------------------------------------------------------
SELECT
    i.tablename,
    i.indexname,
    ix.indisunique AS is_unique,
    ix.indisprimary AS is_primary,
    i.indexdef
FROM pg_indexes i
JOIN pg_class ci   ON ci.relname = i.indexname
JOIN pg_index ix   ON ix.indexrelid = ci.oid
WHERE i.schemaname = 'public'
  AND i.tablename IN ('profiles', 'seller_details')
ORDER BY i.tablename, ix.indisprimary DESC, ix.indisunique DESC, i.indexname;


-- 4b. Would a UNIQUE index on seller_details.user_id succeed right now?
--     Any row returned is a seller with more than one details row and must be
--     reconciled first. NULL user_id rows are counted separately.
SELECT user_id, COUNT(*) AS detail_rows
FROM public.seller_details
WHERE user_id IS NOT NULL
GROUP BY user_id
HAVING COUNT(*) > 1
ORDER BY detail_rows DESC;

SELECT COUNT(*) AS seller_details_rows_with_null_user_id
FROM public.seller_details
WHERE user_id IS NULL;


-- 4c. Is phone_number unique on profiles? Determines whether the sign-up needs
--     its own "already registered" precheck or can rely on a constraint.
SELECT phone_number, COUNT(*) AS profile_rows
FROM public.profiles
GROUP BY phone_number
HAVING COUNT(*) > 1
ORDER BY profile_rows DESC;


-- -----------------------------------------------------------------------------
-- 5. Is RLS on, and is it forced?
-- -----------------------------------------------------------------------------
SELECT
    c.relname            AS table_name,
    c.relrowsecurity     AS rls_enabled,
    c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('profiles', 'seller_details')
ORDER BY c.relname;


-- -----------------------------------------------------------------------------
-- 6. RLS policies  <-- decides whether the client can INSERT at all
--    Look for an INSERT (or ALL) policy whose WITH CHECK allows
--    `id = auth.uid()` on profiles and `user_id = auth.uid()` on seller_details.
--    Also note any policy granted to `anon`: a permissive anon SELECT policy on
--    `profiles` means the customer table is world-readable with the public key.
-- -----------------------------------------------------------------------------
SELECT
    p.tablename,
    p.policyname,
    p.permissive,
    p.roles,
    p.cmd,
    p.qual        AS using_expression,
    p.with_check  AS with_check_expression
FROM pg_policies p
WHERE p.schemaname = 'public'
  AND p.tablename IN ('profiles', 'seller_details')
ORDER BY p.tablename, p.cmd, p.policyname;


-- 6b. Table-level grants. RLS only applies once the role has the privilege.
SELECT grantee, table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'seller_details')
  AND grantee IN ('anon', 'authenticated', 'service_role', 'PUBLIC')
GROUP BY grantee, table_name
ORDER BY table_name, grantee;


-- -----------------------------------------------------------------------------
-- 7. Triggers on both tables, and on auth.users.
--    A trigger on auth.users (the usual `handle_new_user`) would mean the
--    profile row is created for us at OTP-verify time and the sign-up must
--    UPDATE rather than INSERT. Section 8 shows what such a function does.
-- -----------------------------------------------------------------------------
SELECT
    tg.tgrelid::regclass AS on_table,
    tg.tgname            AS trigger_name,
    CASE WHEN tg.tgenabled = 'D' THEN 'DISABLED' ELSE 'enabled' END AS state,
    pg_get_triggerdef(tg.oid) AS definition
FROM pg_trigger tg
WHERE NOT tg.tgisinternal
  AND tg.tgrelid IN (
        to_regclass('public.profiles'),
        to_regclass('public.seller_details'),
        to_regclass('auth.users')
      )
ORDER BY on_table, tg.tgname;


-- -----------------------------------------------------------------------------
-- 8. The profile-creating RPCs that ALREADY exist in this database.
--    PostgREST exposes create_seller_profile, create_profile_unified,
--    create_user_profile, create_user_profile_direct, create_retailer_profile,
--    create_profile_no_constraint, fix_profile_creation, process_referral_on_signup
--    and friends — i.e. the mobile app already has a sign-up path server-side.
--    Read these bodies before writing a competing one.
-- -----------------------------------------------------------------------------
SELECT
    p.proname AS function_name,
    pg_get_function_identity_arguments(p.oid) AS arguments,
    p.prosecdef AS security_definer,
    p.proconfig AS settings,
    pg_get_functiondef(p.oid) AS source
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
        'create_seller_profile',
        'create_profile_unified',
        'create_user_profile',
        'create_user_profile_direct',
        'create_retailer_profile',
        'create_profile_no_constraint',
        'fix_profile_creation',
        'diagnose_profile_creation',
        'get_my_profile',
        'process_referral_on_signup',
        'update_profile_business_details',
        'update_profile_image_url',
        'handle_new_user',
        'seller_signup_submit',
        'seller_signup_phone_status'
      )
ORDER BY p.proname, arguments;


-- 8b. Who may execute them? A profile-creating SECURITY DEFINER function that
--     `anon` can call is an open write endpoint.
SELECT
    p.proname AS function_name,
    pg_get_function_identity_arguments(p.oid) AS arguments,
    p.prosecdef AS security_definer,
    has_function_privilege('anon', p.oid, 'EXECUTE')          AS anon_can_execute,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (p.proname LIKE '%profile%' OR p.proname LIKE '%signup%' OR p.proname LIKE '%seller%')
  AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
ORDER BY anon_can_execute DESC, p.proname;


-- -----------------------------------------------------------------------------
-- 9. Consistency of the existing data, as a model of what a correct sign-up
--    must produce.
-- -----------------------------------------------------------------------------

-- 9a. Sellers (by role) that have NO seller_details row. Every ERP RPC raises
--     42501 for these users, so the sign-up must never leave one behind.
SELECT p.id, p.phone_number, p.role, p.status, p.created_at
FROM public.profiles p
LEFT JOIN public.seller_details sd ON sd.user_id = p.id
WHERE p.role IN ('seller', 'wholesaler', 'manufacturer')
  AND sd.user_id IS NULL
ORDER BY p.created_at DESC;

-- 9b. seller_details rows whose owner is not a seller-role profile (or is
--     orphaned entirely).
SELECT sd.id, sd.user_id, sd.business_name, sd.seller_type, sd.status, p.role AS profile_role
FROM public.seller_details sd
LEFT JOIN public.profiles p ON p.id = sd.user_id
WHERE p.id IS NULL OR p.role NOT IN ('seller', 'wholesaler', 'manufacturer')
ORDER BY sd.created_at DESC;

-- 9c. Does profiles.role agree with seller_details.seller_type?
SELECT p.role, sd.seller_type, COUNT(*) AS pairs
FROM public.profiles p
JOIN public.seller_details sd ON sd.user_id = p.id
GROUP BY p.role, sd.seller_type
ORDER BY pairs DESC;

-- 9d. Auth users with no profile at all — i.e. abandoned sign-ups. The login
--     page currently dead-ends these with "User profile not found".
SELECT COUNT(*) AS auth_users_without_profile
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL;

-- 9e. A fully-populated seller row, as a template for the fields worth
--     collecting at sign-up. (One row; no PII beyond what staff already see.)
SELECT to_jsonb(sd.*) AS example_seller_details
FROM public.seller_details sd
WHERE sd.seller_type IS NOT NULL
ORDER BY sd.updated_at DESC NULLS LAST
LIMIT 1;
