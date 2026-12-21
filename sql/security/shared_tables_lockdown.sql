-- =============================================================================
-- Shared marketplace tables: lockdown  (MANUAL — needs the retailer-app owners' sign-off)
-- =============================================================================
--
-- Deliberately NOT in supabase/migrations. These tables belong to the DukaaOn consumer
-- app as much as to this console, and some of their screens may read them before login
-- or update rows this console cannot see. Run section by section on STAGING first, test
-- the retailer app and the admin panel, then production.
--
-- Findings this addresses (audit 2026-10-31, E2E_QA_FINDINGS.md C1):
--   * profiles: "Authenticated users can insert/update profiles" is WITH CHECK (true)
--     (per 20260915000000's header). Any signed-in user can edit ANY profile row,
--     including other users' role / status / phone, and a retailer can convert itself
--     into a seller. (Privileged admin roles are already blocked by
--     20261031000000's trg_guard_profile_role.)
--   * profiles, seller_details, delivery_partners, admin_credentials, enquiry_messages,
--     manual_orders_view, customer_order_tracking, delivery_partner_batches and others are
--     readable with the PUBLIC anon key and no session: phone numbers, GPS, addresses,
--     GSTINs, and password / PIN hashes.
--
-- Before running: rotate the Super Admin password (its bcrypt hash was retrievable), and
-- move admin / delivery-partner credential checks to a server (Edge Function with the
-- service role) if the admin panel or delivery app currently reads the hash client-side.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- A. profiles: own row only for writes; reads limited to self + people you trade with
-- -----------------------------------------------------------------------------
-- Inspect first:
--   SELECT policyname, cmd, roles, qual, with_check FROM pg_policies WHERE tablename = 'profiles';

DO $$
DECLARE v_pol RECORD;
BEGIN
    FOR v_pol IN SELECT policyname FROM pg_policies
                  WHERE schemaname = 'public' AND tablename = 'profiles'
                    AND cmd IN ('INSERT', 'UPDATE', 'ALL')
                    AND (COALESCE(qual, 'true') = 'true' OR COALESCE(with_check, 'true') = 'true') LOOP
        EXECUTE format('DROP POLICY %I ON profiles', v_pol.policyname);
        RAISE NOTICE 'dropped profiles policy %', v_pol.policyname;
    END LOOP;
END;
$$;

CREATE POLICY profiles_insert_own ON profiles
    FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY profiles_update_own ON profiles
    FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Retailer -> seller conversion only through seller_signup_submit / the platform.
-- CONFIRM the retailer app has no "become a seller" flow that updates role directly.
CREATE OR REPLACE FUNCTION erp_guard_profile_role_conversion()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF erp_is_service_caller() OR NOT erp_is_api_role() THEN
        RETURN NEW;
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Account type changes are handled by DukaaOn support' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_profile_role_conversion ON profiles;
CREATE TRIGGER trg_guard_profile_role_conversion
    BEFORE UPDATE OF role ON profiles
    FOR EACH ROW EXECUTE FUNCTION erp_guard_profile_role_conversion();

-- Reads. The console needs a buyer's name/phone for orders placed with the seller
-- (lib/repositories/order-buyers.ts) — that is what the second policy grants. If the
-- retailer app shows seller profiles to shoppers, add a policy for that case too
-- (e.g. role = 'seller' rows to authenticated) BEFORE dropping the open read.
--   DROP POLICY "<open read policy name>" ON profiles;   -- after confirming
CREATE POLICY profiles_select_self ON profiles
    FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY profiles_select_trading_partners ON profiles
    FOR SELECT TO authenticated USING (
        EXISTS (SELECT 1 FROM orders o
                 WHERE o.seller_id = auth.uid()
                   AND (o.user_id = profiles.id OR o.retailer_id = profiles.id))
        OR EXISTS (SELECT 1 FROM orders o
                    WHERE (o.user_id = auth.uid() OR o.retailer_id = auth.uid())
                      AND o.seller_id = profiles.id));

-- -----------------------------------------------------------------------------
-- B. Credentials and personal data: no anonymous access
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['admin_credentials', 'admin_roles', 'delivery_partners',
                               'seller_details', 'manual_orders_view', 'customer_order_tracking',
                               'delivery_partner_batches', 'earnings_summary', 'cart_summary',
                               'seller_category_counts', 'product_extraction_corrections'] LOOP
        IF to_regclass('public.' || v_t) IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON %I FROM anon', v_t);
            RAISE NOTICE 'revoked anon on %', v_t;
        END IF;
    END LOOP;

    -- Never readable through PostgREST at all, by anyone but the service role.
    FOREACH v_t IN ARRAY ARRAY['admin_credentials'] LOOP
        IF to_regclass('public.' || v_t) IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON %I FROM authenticated', v_t);
        END IF;
    END LOOP;

    -- Hash columns: no client may read them even where the row stays readable.
    IF to_regclass('public.delivery_partners') IS NOT NULL THEN
        IF EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'delivery_partners' AND column_name = 'password_hash') THEN
            REVOKE SELECT (password_hash) ON delivery_partners FROM anon, authenticated;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'delivery_partners' AND column_name = 'pin_hash') THEN
            REVOKE SELECT (pin_hash) ON delivery_partners FROM anon, authenticated;
        END IF;
    END IF;
END;
$$;

-- enquiry_messages: the contact form may INSERT anonymously; nobody reads anonymously.
DO $$
BEGIN
    IF to_regclass('public.enquiry_messages') IS NOT NULL THEN
        REVOKE SELECT, UPDATE, DELETE ON enquiry_messages FROM anon;
    END IF;
END;
$$;

-- Review the output, then COMMIT (or ROLLBACK).
-- COMMIT;
