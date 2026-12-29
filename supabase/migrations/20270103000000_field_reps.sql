-- Field reps, step 1 of F10: staff sign-in, daily routes and rep visits.
--
--   seller_members        a person on the seller's team (rep or supervisor), invited by
--                         phone and linked to an employee. They sign in on their own phone
--                         with an SMS code; the first sign-in links their account
--                         (erp_claim_staff_invites). The owner login is never a rep.
--   field_settings        per seller: location required / ask (manual check-in with a
--                         reason allowed) / off.
--   rep_routes            one rep, one day: name, collection target, started / finished.
--   rep_route_stops       the shops in order with visit windows. A stop moved to another
--                         rep is kept as 'reassigned' and points at its new stop, so a phone
--                         that posts against the old one gets a conflict, not a visit.
--   rep_visit_conflicts   visits that could not be recorded as they were (reassigned or
--                         removed stop, no location when it is required, after the day was
--                         finished) wait for a supervisor; the current assignment stays.
--   field_visits          + member_id (NULL = Unassigned: visits logged with the owner
--                         login), stop_id, location_source, manual_location_reason. A rep's
--                         visit can only be written by the rep functions.
--
-- Reps read nothing directly: every rep read and write is a function that checks the
-- caller's active membership and that the stop is on the caller's own route. A rep sees
-- only the shops on their route, with each shop's amount due and available credit.
-- Owner and supervisors plan and review through erp_team_* functions.

BEGIN;

CREATE OR REPLACE FUNCTION erp_phone10(p_phone TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
    SELECT CASE WHEN length(d) >= 10 THEN right(d, 10) END
      FROM (SELECT regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g') AS d) x;
$$;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS field_settings (
    seller_id      UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    location_mode  TEXT NOT NULL DEFAULT 'ask' CHECK (location_mode IN ('required', 'ask', 'off')),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seller_members (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    employee_id   UUID REFERENCES employees(id) ON DELETE SET NULL,
    display_name  TEXT NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 80),
    phone         TEXT NOT NULL CHECK (phone ~ '^[0-9]{10}$'),
    user_id       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    role          TEXT NOT NULL DEFAULT 'rep' CHECK (role IN ('rep', 'supervisor')),
    status        TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'disabled')),
    invited_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    activated_at  TIMESTAMPTZ,
    disabled_at   TIMESTAMPTZ,
    created_by    UUID,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- A phone is on one team at a time: sign-in decides the team from it.
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_members_phone ON seller_members (phone) WHERE status IN ('invited', 'active');
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_members_employee ON seller_members (seller_id, employee_id)
    WHERE status <> 'disabled' AND employee_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_seller_members_user ON seller_members (user_id) WHERE user_id IS NOT NULL;

-- A member whose account is deleted (user_id set NULL) needs to sign in again.
CREATE OR REPLACE FUNCTION erp_member_keep_status()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.user_id IS NULL AND NEW.status = 'active' THEN NEW.status := 'invited'; END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_member_keep_status ON seller_members;
CREATE TRIGGER trg_member_keep_status BEFORE INSERT OR UPDATE ON seller_members
    FOR EACH ROW EXECUTE FUNCTION erp_member_keep_status();

CREATE TABLE IF NOT EXISTS rep_routes (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id          UUID NOT NULL REFERENCES seller_members(id) ON DELETE RESTRICT,
    route_date         DATE NOT NULL,
    name               TEXT CHECK (name IS NULL OR length(name) <= 80),
    collection_target  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (collection_target >= 0),
    status             TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'started', 'finished', 'cancelled')),
    notes              TEXT CHECK (notes IS NULL OR length(notes) <= 500),
    started_at         TIMESTAMPTZ,
    finished_at        TIMESTAMPTZ,
    finish_note        TEXT CHECK (finish_note IS NULL OR length(finish_note) <= 500),
    cancel_reason      TEXT,
    created_by         UUID,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rep_routes_day ON rep_routes (seller_id, member_id, route_date) WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS idx_rep_routes_date ON rep_routes (seller_id, route_date);

CREATE TABLE IF NOT EXISTS rep_route_stops (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    route_id          UUID NOT NULL REFERENCES rep_routes(id) ON DELETE CASCADE,
    route_date        DATE NOT NULL,
    customer_id       UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    sequence          INT NOT NULL,
    window_start      TIME,
    window_end        TIME,
    status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'visited', 'skipped', 'reassigned', 'removed')),
    visit_id          UUID REFERENCES field_visits(id) ON DELETE SET NULL,
    moved_to_stop_id  UUID REFERENCES rep_route_stops(id) ON DELETE SET NULL,
    skip_reason       TEXT CHECK (skip_reason IS NULL OR length(skip_reason) <= 300),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT rep_route_stops_window CHECK (window_start IS NULL OR window_end IS NULL OR window_start <= window_end)
);
-- A shop is on one rep's route per day.
CREATE UNIQUE INDEX IF NOT EXISTS uq_rep_route_stops_shop_day ON rep_route_stops (seller_id, customer_id, route_date)
    WHERE status IN ('pending', 'visited', 'skipped');
CREATE INDEX IF NOT EXISTS idx_rep_route_stops_route ON rep_route_stops (route_id, sequence);

ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS member_id UUID REFERENCES seller_members(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS stop_id UUID REFERENCES rep_route_stops(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS location_source TEXT;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS manual_location_reason TEXT;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'field_visits_location_source_check') THEN
        ALTER TABLE field_visits ADD CONSTRAINT field_visits_location_source_check
            CHECK (location_source IS NULL OR location_source IN ('gps', 'manual', 'off', 'none'));
        ALTER TABLE field_visits ADD CONSTRAINT field_visits_manual_reason_check
            CHECK (manual_location_reason IS NULL OR length(manual_location_reason) <= 300);
    END IF;
END;
$$;
CREATE INDEX IF NOT EXISTS idx_field_visits_member ON field_visits (member_id, check_in_at DESC) WHERE member_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS rep_visit_conflicts (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id        UUID NOT NULL REFERENCES seller_members(id) ON DELETE CASCADE,
    client_visit_id  TEXT NOT NULL CHECK (length(client_visit_id) BETWEEN 1 AND 128),
    stop_id          UUID REFERENCES rep_route_stops(id) ON DELETE SET NULL,
    customer_id      UUID REFERENCES customers(id) ON DELETE SET NULL,
    reason           TEXT NOT NULL CHECK (reason IN ('reassigned', 'removed', 'not_your_stop', 'route_cancelled', 'after_finish', 'location_missing', 'wrong_day')),
    message          TEXT NOT NULL,
    payload          JSONB NOT NULL,
    status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'rejected')),
    visit_id         UUID REFERENCES field_visits(id) ON DELETE SET NULL,
    resolution_note  TEXT,
    resolved_by      UUID,
    resolved_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT rep_visit_conflicts_client UNIQUE (seller_id, client_visit_id)
);

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['field_settings', 'seller_members', 'rep_routes', 'rep_route_stops', 'rep_visit_conflicts'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_t || '_seller_read', v_t);
        EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (seller_id = auth.uid())', v_t || '_seller_read', v_t);
        EXECUTE format('REVOKE ALL ON %I FROM anon', v_t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %I FROM authenticated', v_t);
        EXECUTE format('GRANT SELECT ON %I TO authenticated', v_t);
        EXECUTE format('GRANT ALL ON %I TO service_role', v_t);
    END LOOP;
END;
$$;

-- A rep's visit is evidence of who was where: only the rep functions (which switch
-- erp.field_actor on only while their core runs) may write member, stop or location fields, or
-- change or delete a visit a rep recorded. The owner's own visits are unchanged.
CREATE OR REPLACE FUNCTION erp_guard_rep_visit()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF current_setting('erp.field_actor', TRUE) = 'on' OR erp_is_service_caller() THEN
        RETURN COALESCE(NEW, OLD);
    END IF;
    IF TG_OP = 'DELETE' THEN
        IF OLD.member_id IS NOT NULL THEN
            RAISE EXCEPTION 'A visit recorded by a rep cannot be deleted' USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.member_id IS NOT NULL THEN
        -- The database clearing a link when the shop, order, stop or member is deleted
        -- (ON DELETE SET NULL) is allowed; nothing else.
        IF (to_jsonb(NEW) - ARRAY['customer_id', 'order_id', 'stop_id', 'member_id', 'updated_at'])
             = (to_jsonb(OLD) - ARRAY['customer_id', 'order_id', 'stop_id', 'member_id', 'updated_at'])
           AND (NEW.customer_id IS NULL OR NEW.customer_id = OLD.customer_id)
           AND (NEW.order_id IS NULL OR NEW.order_id IS NOT DISTINCT FROM OLD.order_id)
           AND (NEW.stop_id IS NULL OR NEW.stop_id IS NOT DISTINCT FROM OLD.stop_id)
           AND (NEW.member_id IS NULL OR NEW.member_id = OLD.member_id) THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'A visit recorded by a rep can only be changed by the rep' USING ERRCODE = '42501';
    END IF;
    IF NEW.member_id IS NOT NULL OR NEW.stop_id IS NOT NULL OR NEW.location_source IS NOT NULL OR NEW.manual_location_reason IS NOT NULL THEN
        RAISE EXCEPTION 'Rep, stop and location details are recorded by the rep app only' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_rep_visit ON field_visits;
CREATE TRIGGER trg_guard_rep_visit BEFORE INSERT OR UPDATE OR DELETE ON field_visits
    FOR EACH ROW EXECUTE FUNCTION erp_guard_rep_visit();

-- -----------------------------------------------------------------------------
-- Who is acting
-- -----------------------------------------------------------------------------
-- The signed-in member of this seller's team (any role). Not the owner, not the service.
CREATE OR REPLACE FUNCTION erp_assert_rep(p_seller_id UUID)
RETURNS seller_members LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m seller_members;
BEGIN
    IF p_seller_id IS NULL THEN RAISE EXCEPTION 'seller_id is required' USING ERRCODE = '22004'; END IF;
    IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
    -- The owner login is never a rep.
    IF auth.uid() = p_seller_id THEN RAISE EXCEPTION 'You are not on this team, or your access was turned off' USING ERRCODE = '42501'; END IF;
    SELECT * INTO m FROM seller_members WHERE seller_id = p_seller_id AND user_id = auth.uid() AND status = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'You are not on this team, or your access was turned off' USING ERRCODE = '42501';
    END IF;
    RETURN m;
END;
$$;

-- The owner (returns NULL) or an active supervisor (returns the member id).
CREATE OR REPLACE FUNCTION erp_assert_supervisor(p_seller_id UUID)
RETURNS UUID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID;
BEGIN
    IF p_seller_id IS NULL THEN RAISE EXCEPTION 'seller_id is required' USING ERRCODE = '22004'; END IF;
    IF erp_is_service_caller() THEN RETURN NULL; END IF;
    IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
    IF auth.uid() = p_seller_id THEN
        PERFORM erp_assert_seller_owner(p_seller_id);
        RETURN NULL;
    END IF;
    SELECT id INTO v_id FROM seller_members
     WHERE seller_id = p_seller_id AND user_id = auth.uid() AND status = 'active' AND role = 'supervisor';
    IF v_id IS NULL THEN
        RAISE EXCEPTION 'Only the owner or a supervisor can do this' USING ERRCODE = '42501';
    END IF;
    RETURN v_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- Sign-in
-- -----------------------------------------------------------------------------
-- Before an SMS code is sent: is this phone invited to, or on, a team? (Same exposure as
-- seller_signup_phone_status; the sign-in page rate limits.)
CREATE OR REPLACE FUNCTION erp_staff_phone_status(p_phone TEXT)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT CASE WHEN EXISTS (SELECT 1 FROM seller_members WHERE phone = erp_phone10(p_phone) AND status IN ('invited', 'active'))
                THEN 'staff' ELSE 'none' END;
$$;

-- After the SMS code is verified: link the invites for the signed-in phone, list the teams.
CREATE OR REPLACE FUNCTION erp_claim_staff_invites()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_phone TEXT;
BEGIN
    IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000'; END IF;
    -- Only a phone confirmed by an SMS code counts (an unconfirmed sign-up proves nothing).
    SELECT erp_phone10(phone) INTO v_phone FROM auth.users WHERE id = auth.uid() AND phone_confirmed_at IS NOT NULL;
    IF v_phone IS NOT NULL THEN
        UPDATE seller_members
           SET user_id = auth.uid(), status = 'active', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW()
         WHERE phone = v_phone AND status = 'invited' AND (user_id IS NULL OR user_id = auth.uid()) AND seller_id <> auth.uid();
    END IF;
    RETURN erp_my_teams();
END;
$$;

CREATE OR REPLACE FUNCTION erp_my_teams()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'member_id', m.id, 'seller_id', m.seller_id, 'business_name', sd.business_name,
               'display_name', m.display_name, 'role', m.role) ORDER BY sd.business_name), '[]'::JSONB)
      FROM seller_members m LEFT JOIN seller_details sd ON sd.user_id = m.seller_id
     WHERE m.user_id = auth.uid() AND m.status = 'active';
$$;

-- -----------------------------------------------------------------------------
-- Team (owner only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_member(p_seller_id UUID, p_id UUID, p_employee_id UUID, p_display_name TEXT, p_phone TEXT, p_role TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_phone TEXT := erp_phone10(p_phone); v_name TEXT := btrim(COALESCE(p_display_name, '')); m seller_members; v_other TEXT; v_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_employee_id IS NOT NULL THEN
        SELECT full_name, COALESCE(v_phone, erp_phone10(phone)) INTO v_other, v_phone FROM employees WHERE id = p_employee_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Employee % not found', p_employee_id USING ERRCODE = 'P0002'; END IF;
        IF v_name = '' THEN v_name := v_other; END IF;
    END IF;
    IF v_name = '' THEN RAISE EXCEPTION 'Enter the name' USING ERRCODE = '22023'; END IF;
    IF v_phone IS NULL OR v_phone !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'Enter a valid 10-digit mobile number' USING ERRCODE = '22023'; END IF;
    IF COALESCE(p_role, 'rep') NOT IN ('rep', 'supervisor') THEN RAISE EXCEPTION 'Unknown role' USING ERRCODE = '22023'; END IF;
    -- A seller account signs in to the console as itself, never as someone's rep.
    IF EXISTS (SELECT 1 FROM profiles p JOIN seller_details sd ON sd.user_id = p.id
                WHERE p.phone_number = v_phone AND p.role IN ('seller', 'wholesaler', 'manufacturer')) THEN
        RAISE EXCEPTION 'MEMBER_PHONE_SELLER: % is a seller account on DukaaOn and cannot be added as staff', v_phone USING ERRCODE = '23514';
    END IF;
    SELECT CASE WHEN x.seller_id = p_seller_id THEN 'your team' ELSE 'another seller''s team' END INTO v_other
      FROM seller_members x WHERE x.phone = v_phone AND x.status IN ('invited', 'active') AND x.id IS DISTINCT FROM p_id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'MEMBER_PHONE_TAKEN: % is already on %', v_phone, v_other USING ERRCODE = '23505';
    END IF;
    IF p_id IS NULL THEN
        INSERT INTO seller_members (seller_id, employee_id, display_name, phone, role, created_by)
        VALUES (p_seller_id, p_employee_id, left(v_name, 80), v_phone, COALESCE(p_role, 'rep'), auth.uid())
        RETURNING id INTO v_id;
    ELSE
        SELECT * INTO m FROM seller_members WHERE id = p_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Team member % not found', p_id USING ERRCODE = 'P0002'; END IF;
        IF m.phone = v_phone THEN
            UPDATE seller_members SET employee_id = p_employee_id, display_name = left(v_name, 80), role = COALESCE(p_role, role), updated_at = NOW()
             WHERE id = p_id;
            v_id := p_id;
        ELSE
            -- A new phone is a new sign-in: the old member (and the visits recorded under it)
            -- is turned off and kept; the new phone gets its own member record.
            UPDATE seller_members SET status = 'disabled', disabled_at = NOW(), updated_at = NOW() WHERE id = p_id;
            INSERT INTO seller_members (seller_id, employee_id, display_name, phone, role, created_by)
            VALUES (p_seller_id, p_employee_id, left(v_name, 80), v_phone, COALESCE(p_role, m.role), auth.uid())
            RETURNING id INTO v_id;
            -- Routes not visited yet move to the new record.
            UPDATE rep_routes SET member_id = v_id, updated_at = NOW()
             WHERE member_id = p_id AND status = 'planned' AND route_date >= erp_today_ist()
               AND NOT EXISTS (SELECT 1 FROM rep_routes o WHERE o.member_id = v_id AND o.route_date = rep_routes.route_date AND o.status <> 'cancelled');
        END IF;
    END IF;
    RETURN (SELECT jsonb_build_object('member_id', id, 'status', status) FROM seller_members WHERE id = v_id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_set_member_access(p_seller_id UUID, p_id UUID, p_enabled BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m seller_members;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO m FROM seller_members WHERE id = p_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Team member % not found', p_id USING ERRCODE = 'P0002'; END IF;
    IF p_enabled THEN
        IF m.status <> 'disabled' THEN RETURN jsonb_build_object('member_id', m.id, 'status', m.status); END IF;
        IF EXISTS (SELECT 1 FROM seller_members WHERE phone = m.phone AND status IN ('invited', 'active') AND id <> m.id) THEN
            RAISE EXCEPTION 'MEMBER_PHONE_TAKEN: % is now on another team', m.phone USING ERRCODE = '23505';
        END IF;
        UPDATE seller_members SET status = CASE WHEN user_id IS NOT NULL THEN 'active' ELSE 'invited' END, disabled_at = NULL, updated_at = NOW()
         WHERE id = m.id;
    ELSE
        UPDATE seller_members SET status = 'disabled', disabled_at = NOW(), updated_at = NOW() WHERE id = m.id;
    END IF;
    RETURN (SELECT jsonb_build_object('member_id', id, 'status', status) FROM seller_members WHERE id = m.id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_set_field_settings(p_seller_id UUID, p_location_mode TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_location_mode NOT IN ('required', 'ask', 'off') THEN RAISE EXCEPTION 'Unknown location setting' USING ERRCODE = '22023'; END IF;
    INSERT INTO field_settings (seller_id, location_mode) VALUES (p_seller_id, p_location_mode)
    ON CONFLICT (seller_id) DO UPDATE SET location_mode = EXCLUDED.location_mode, updated_at = NOW();
    RETURN jsonb_build_object('location_mode', p_location_mode);
END;
$$;

CREATE OR REPLACE FUNCTION erp_location_mode(p_seller_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT COALESCE((SELECT location_mode FROM field_settings WHERE seller_id = p_seller_id), 'ask'); $$;

-- -----------------------------------------------------------------------------
-- Routes (owner or supervisor)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_today_ist() RETURNS DATE LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$ SELECT (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE; $$;

-- Create or edit one rep's day. p_stops: [{customer_id, window_start?, window_end?}] in
-- visiting order. Visited or skipped stops stay; pending ones not in the list are removed.
CREATE OR REPLACE FUNCTION erp_save_rep_route(p_seller_id UUID, p_route_id UUID, p_member_id UUID, p_route_date DATE, p_name TEXT,
                                              p_collection_target NUMERIC, p_stops JSONB, p_notes TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE r rep_routes; m seller_members; v_stop JSONB; v_cust UUID; v_seq INT := 0; v_ids UUID[] := '{}'; v_taken TEXT; v_name TEXT;
        v_ws TIME; v_we TIME; v_existing rep_route_stops;
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    IF p_route_date IS NULL OR p_route_date < erp_today_ist() THEN RAISE EXCEPTION 'A route is for today or a later day' USING ERRCODE = '22023'; END IF;
    SELECT * INTO m FROM seller_members WHERE id = p_member_id AND seller_id = p_seller_id;
    IF NOT FOUND OR m.status = 'disabled' THEN RAISE EXCEPTION 'Choose an active team member' USING ERRCODE = '22023'; END IF;
    IF p_stops IS NULL OR jsonb_typeof(p_stops) <> 'array' THEN RAISE EXCEPTION 'Add the shops to visit' USING ERRCODE = '22023'; END IF;
    IF COALESCE(p_collection_target, 0) < 0 THEN RAISE EXCEPTION 'The collection target cannot be negative' USING ERRCODE = '22023'; END IF;

    IF p_route_id IS NULL THEN
        SELECT * INTO r FROM rep_routes WHERE seller_id = p_seller_id AND member_id = p_member_id AND route_date = p_route_date AND status <> 'cancelled';
        IF FOUND THEN RAISE EXCEPTION 'ROUTE_EXISTS: % already has a route on that day. Edit it instead.', m.display_name USING ERRCODE = '23505'; END IF;
        INSERT INTO rep_routes (seller_id, member_id, route_date, name, collection_target, notes, created_by)
        VALUES (p_seller_id, p_member_id, p_route_date, NULLIF(left(btrim(COALESCE(p_name, '')), 80), ''), ROUND(COALESCE(p_collection_target, 0), 2),
                NULLIF(left(btrim(COALESCE(p_notes, '')), 500), ''), auth.uid())
        RETURNING * INTO r;
    ELSE
        SELECT * INTO r FROM rep_routes WHERE id = p_route_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Route % not found', p_route_id USING ERRCODE = 'P0002'; END IF;
        IF r.status IN ('finished', 'cancelled') THEN RAISE EXCEPTION 'This route is % and cannot be changed', r.status USING ERRCODE = '42501'; END IF;
        IF r.route_date < erp_today_ist() THEN RAISE EXCEPTION 'A past route cannot be changed' USING ERRCODE = '42501'; END IF;
        IF r.member_id <> p_member_id OR r.route_date <> p_route_date THEN
            RAISE EXCEPTION 'To give shops to another rep or day, reassign the stops' USING ERRCODE = '22023';
        END IF;
        UPDATE rep_routes SET name = NULLIF(left(btrim(COALESCE(p_name, '')), 80), ''), collection_target = ROUND(COALESCE(p_collection_target, 0), 2),
               notes = NULLIF(left(btrim(COALESCE(p_notes, '')), 500), ''), updated_at = NOW()
         WHERE id = r.id;
    END IF;

    FOR v_stop IN SELECT * FROM jsonb_array_elements(p_stops) LOOP
        v_cust := NULLIF(v_stop->>'customer_id', '')::UUID;
        IF v_cust IS NULL THEN RAISE EXCEPTION 'Every stop needs a shop' USING ERRCODE = '22023'; END IF;
        PERFORM erp_require_same_seller('customers', v_cust, p_seller_id, 'Customer');
        IF v_cust = ANY (v_ids) THEN CONTINUE; END IF;
        v_ids := v_ids || v_cust;
        v_seq := v_seq + 1;
        v_ws := NULLIF(v_stop->>'window_start', '')::TIME;
        v_we := NULLIF(v_stop->>'window_end', '')::TIME;
        IF v_ws IS NOT NULL AND v_we IS NOT NULL AND v_ws > v_we THEN RAISE EXCEPTION 'A visit window ends before it starts' USING ERRCODE = '22023'; END IF;
        SELECT * INTO v_existing FROM rep_route_stops WHERE route_id = r.id AND customer_id = v_cust AND status IN ('pending', 'visited', 'skipped');
        IF FOUND THEN
            UPDATE rep_route_stops SET sequence = v_seq,
                   window_start = CASE WHEN status = 'pending' THEN v_ws ELSE window_start END,
                   window_end = CASE WHEN status = 'pending' THEN v_we ELSE window_end END, updated_at = NOW()
             WHERE id = v_existing.id;
        ELSE
            SELECT mm.display_name, c.business_name INTO v_taken, v_name
              FROM rep_route_stops s JOIN rep_routes rr ON rr.id = s.route_id JOIN seller_members mm ON mm.id = rr.member_id
              JOIN customers c ON c.id = s.customer_id
             WHERE s.seller_id = p_seller_id AND s.customer_id = v_cust AND s.route_date = p_route_date AND s.status IN ('pending', 'visited', 'skipped');
            IF v_taken IS NOT NULL THEN
                RAISE EXCEPTION 'STOP_TAKEN: % is already on %''s route that day. Reassign it instead.', v_name, v_taken USING ERRCODE = '23505';
            END IF;
            INSERT INTO rep_route_stops (seller_id, route_id, route_date, customer_id, sequence, window_start, window_end)
            VALUES (p_seller_id, r.id, r.route_date, v_cust, v_seq, v_ws, v_we);
        END IF;
    END LOOP;
    -- Pending stops dropped from the list are removed; visited and skipped ones stay, last.
    UPDATE rep_route_stops SET status = 'removed', updated_at = NOW()
     WHERE route_id = r.id AND status = 'pending' AND NOT (customer_id = ANY (v_ids));
    UPDATE rep_route_stops s SET sequence = x.n + v_seq
      FROM (SELECT id, row_number() OVER (ORDER BY sequence) n FROM rep_route_stops
             WHERE route_id = r.id AND status IN ('visited', 'skipped') AND NOT (customer_id = ANY (v_ids))) x
     WHERE s.id = x.id;
    RETURN jsonb_build_object('route_id', r.id, 'stops', (SELECT count(*) FROM rep_route_stops WHERE route_id = r.id AND status IN ('pending', 'visited', 'skipped')));
END;
$$;

-- Give a pending stop to another rep (same day). The old stop is kept as 'reassigned'.
CREATE OR REPLACE FUNCTION erp_reassign_rep_stop(p_seller_id UUID, p_stop_id UUID, p_to_member_id UUID, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s rep_route_stops; r rep_routes; m seller_members; t rep_routes; v_new UUID;
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    SELECT * INTO s FROM rep_route_stops WHERE id = p_stop_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Stop % not found', p_stop_id USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO r FROM rep_routes WHERE id = s.route_id FOR UPDATE;
    IF s.status <> 'pending' THEN RAISE EXCEPTION 'Only a stop not yet visited can be reassigned (this one is %)', s.status USING ERRCODE = '42501'; END IF;
    IF s.route_date < erp_today_ist() THEN RAISE EXCEPTION 'A past stop cannot be reassigned' USING ERRCODE = '42501'; END IF;
    SELECT * INTO m FROM seller_members WHERE id = p_to_member_id AND seller_id = p_seller_id;
    IF NOT FOUND OR m.status = 'disabled' THEN RAISE EXCEPTION 'Choose an active team member' USING ERRCODE = '22023'; END IF;
    IF m.id = r.member_id THEN RAISE EXCEPTION 'The stop is already with %', m.display_name USING ERRCODE = '22023'; END IF;
    SELECT * INTO t FROM rep_routes WHERE seller_id = p_seller_id AND member_id = m.id AND route_date = s.route_date AND status <> 'cancelled' FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO rep_routes (seller_id, member_id, route_date, created_by, notes)
        VALUES (p_seller_id, m.id, s.route_date, auth.uid(), 'Created by a reassignment')
        RETURNING * INTO t;
    ELSIF t.status IN ('finished') THEN
        RAISE EXCEPTION '% has already finished the day', m.display_name USING ERRCODE = '42501';
    END IF;
    UPDATE rep_route_stops SET status = 'reassigned', skip_reason = NULLIF(left(btrim(COALESCE(p_note, '')), 300), ''), updated_at = NOW() WHERE id = s.id;
    INSERT INTO rep_route_stops (seller_id, route_id, route_date, customer_id, sequence, window_start, window_end)
    VALUES (p_seller_id, t.id, s.route_date, s.customer_id, COALESCE((SELECT MAX(sequence) FROM rep_route_stops WHERE route_id = t.id), 0) + 1,
            s.window_start, s.window_end)
    RETURNING id INTO v_new;
    UPDATE rep_route_stops SET moved_to_stop_id = v_new WHERE id = s.id;
    RETURN jsonb_build_object('stop_id', v_new, 'route_id', t.id, 'from_stop_id', s.id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_cancel_rep_route(p_seller_id UUID, p_route_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE r rep_routes;
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    SELECT * INTO r FROM rep_routes WHERE id = p_route_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Route % not found', p_route_id USING ERRCODE = 'P0002'; END IF;
    IF r.status IN ('finished', 'cancelled') THEN RAISE EXCEPTION 'This route is already %', r.status USING ERRCODE = '42501'; END IF;
    IF EXISTS (SELECT 1 FROM rep_route_stops WHERE route_id = r.id AND status = 'visited') THEN
        RAISE EXCEPTION 'Shops on this route were already visited: remove the remaining stops instead' USING ERRCODE = '42501';
    END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'Say why the route is cancelled' USING ERRCODE = '22023'; END IF;
    UPDATE rep_route_stops SET status = 'removed', updated_at = NOW() WHERE route_id = r.id AND status IN ('pending', 'skipped');
    UPDATE rep_routes SET status = 'cancelled', cancel_reason = left(btrim(p_reason), 300), updated_at = NOW() WHERE id = r.id;
    RETURN jsonb_build_object('route_id', r.id, 'status', 'cancelled');
END;
$$;

-- -----------------------------------------------------------------------------
-- Rep app
-- -----------------------------------------------------------------------------
-- The caller's route for a day: only their own stops, with each shop's amount due and
-- available credit.
CREATE OR REPLACE FUNCTION erp_rep_day(p_seller_id UUID, p_date DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m seller_members; r rep_routes; v_date DATE := COALESCE(p_date, erp_today_ist()); v_stops JSONB;
BEGIN
    m := erp_assert_rep(p_seller_id);
    SELECT * INTO r FROM rep_routes WHERE seller_id = p_seller_id AND member_id = m.id AND route_date = v_date AND status <> 'cancelled';
    IF NOT FOUND THEN
        RETURN jsonb_build_object('member', jsonb_build_object('id', m.id, 'name', m.display_name, 'role', m.role),
                                  'date', v_date, 'route', NULL, 'stops', '[]'::JSONB, 'location_mode', erp_location_mode(p_seller_id));
    END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'stop_id', s.id, 'sequence', s.sequence, 'status', s.status, 'window_start', s.window_start, 'window_end', s.window_end,
               'skip_reason', s.skip_reason,
               'customer', jsonb_build_object('id', c.id, 'name', c.business_name, 'owner', c.owner_name, 'phone', c.phone_number,
                                              'address', COALESCE(NULLIF(c.location_address, ''), c.address->>'street'), 'latitude', c.latitude, 'longitude', c.longitude),
               'credit', (SELECT jsonb_build_object('amount_due', x->'invoiced_outstanding', 'overdue', x->'overdue_amount',
                                                    'available', x->'available', 'credit_limit', x->'credit_limit', 'blocked_reason', x->'blocked_reason')
                            FROM erp_customer_exposure_core(c.id) x),
               'visits', (SELECT COALESCE(jsonb_agg(jsonb_build_object('visit_id', v.id, 'client_visit_id', v.client_visit_id, 'check_in_at', v.check_in_at,
                                                                       'check_out_at', v.check_out_at, 'outcome', v.outcome) ORDER BY v.check_in_at), '[]'::JSONB)
                            FROM field_visits v WHERE v.stop_id = s.id AND v.member_id = m.id))
             ORDER BY s.sequence), '[]'::JSONB)
      INTO v_stops
      FROM rep_route_stops s JOIN customers c ON c.id = s.customer_id
     WHERE s.route_id = r.id AND s.status IN ('pending', 'visited', 'skipped');
    RETURN jsonb_build_object(
        'member', jsonb_build_object('id', m.id, 'name', m.display_name, 'role', m.role),
        'date', v_date, 'location_mode', erp_location_mode(p_seller_id),
        'route', jsonb_build_object('id', r.id, 'name', r.name, 'status', r.status, 'collection_target', r.collection_target,
                                    'started_at', r.started_at, 'finished_at', r.finished_at, 'notes', r.notes),
        'stops', v_stops);
END;
$$;

CREATE OR REPLACE FUNCTION erp_rep_start_day(p_seller_id UUID, p_route_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m seller_members; r rep_routes;
BEGIN
    m := erp_assert_rep(p_seller_id);
    SELECT * INTO r FROM rep_routes WHERE id = p_route_id AND seller_id = p_seller_id AND member_id = m.id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Route % not found', p_route_id USING ERRCODE = 'P0002'; END IF;
    IF r.status = 'planned' THEN
        UPDATE rep_routes SET status = 'started', started_at = NOW(), updated_at = NOW() WHERE id = r.id;
    ELSIF r.status <> 'started' THEN
        RAISE EXCEPTION 'This route is %', r.status USING ERRCODE = '42501';
    END IF;
    RETURN jsonb_build_object('route_id', r.id, 'status', 'started');
END;
$$;

CREATE OR REPLACE FUNCTION erp_rep_finish_day(p_seller_id UUID, p_route_id UUID, p_note TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m seller_members; r rep_routes;
BEGIN
    m := erp_assert_rep(p_seller_id);
    SELECT * INTO r FROM rep_routes WHERE id = p_route_id AND seller_id = p_seller_id AND member_id = m.id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Route % not found', p_route_id USING ERRCODE = 'P0002'; END IF;
    IF r.status = 'finished' THEN RETURN jsonb_build_object('route_id', r.id, 'status', 'finished', 'unchanged', TRUE); END IF;
    IF r.status = 'cancelled' THEN RAISE EXCEPTION 'This route was cancelled' USING ERRCODE = '42501'; END IF;
    UPDATE rep_routes SET status = 'finished', started_at = COALESCE(started_at, NOW()), finished_at = NOW(),
           finish_note = NULLIF(left(btrim(COALESCE(p_note, '')), 500), ''), updated_at = NOW()
     WHERE id = r.id;
    RETURN jsonb_build_object('route_id', r.id, 'status', 'finished',
                              'not_visited', (SELECT count(*) FROM rep_route_stops WHERE route_id = r.id AND status = 'pending'));
END;
$$;

CREATE OR REPLACE FUNCTION erp_rep_skip_stop(p_seller_id UUID, p_stop_id UUID, p_reason TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE m seller_members; s rep_route_stops;
BEGIN
    m := erp_assert_rep(p_seller_id);
    SELECT s2.* INTO s FROM rep_route_stops s2 JOIN rep_routes r ON r.id = s2.route_id
     WHERE s2.id = p_stop_id AND s2.seller_id = p_seller_id AND r.member_id = m.id AND r.status IN ('planned', 'started') FOR UPDATE OF s2;
    IF NOT FOUND THEN RAISE EXCEPTION 'This stop is not on your route' USING ERRCODE = '42501'; END IF;
    IF s.status <> 'pending' THEN RAISE EXCEPTION 'This stop is %', s.status USING ERRCODE = '42501'; END IF;
    IF length(btrim(COALESCE(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'Say why the shop is skipped' USING ERRCODE = '22023'; END IF;
    UPDATE rep_route_stops SET status = 'skipped', skip_reason = left(btrim(p_reason), 300), updated_at = NOW() WHERE id = s.id;
    RETURN jsonb_build_object('stop_id', s.id, 'status', 'skipped');
END;
$$;

-- Record a visit from the rep's phone. Safe to send again: the phone's own visit id makes
-- the second send a replay. A visit that cannot stand as sent (reassigned or removed stop,
-- cancelled route, after the day was finished, no location when it is required) becomes a
-- conflict for a supervisor; the current assignment is never changed by it.
CREATE OR REPLACE FUNCTION erp_rep_record_visit_core(p_seller_id UUID, p_visit JSONB)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    m seller_members; v_client TEXT := btrim(COALESCE(p_visit->>'client_visit_id', '')); v_existing field_visits; v_conf rep_visit_conflicts;
    s rep_route_stops; r rep_routes; v_reason TEXT; v_msg TEXT; v_mode TEXT; v_in TIMESTAMPTZ; v_out TIMESTAMPTZ;
    v_lat NUMERIC; v_lng NUMERIC; v_acc NUMERIC; v_src TEXT; v_manual TEXT; v_id UUID; v_new_owner TEXT;
BEGIN
    m := erp_assert_rep(p_seller_id);
    IF length(v_client) NOT BETWEEN 1 AND 128 THEN RAISE EXCEPTION 'A visit needs its id from the phone' USING ERRCODE = '22023'; END IF;

    v_in := NULLIF(p_visit->>'check_in_at', '')::TIMESTAMPTZ;
    v_out := NULLIF(p_visit->>'check_out_at', '')::TIMESTAMPTZ;
    IF v_in IS NULL THEN RAISE EXCEPTION 'A visit needs its check-in time' USING ERRCODE = '22023'; END IF;
    IF v_in > NOW() + INTERVAL '10 minutes' THEN RAISE EXCEPTION 'The check-in time is in the future' USING ERRCODE = '22023'; END IF;
    IF v_out IS NOT NULL AND v_out < v_in THEN RAISE EXCEPTION 'Check-out is before check-in' USING ERRCODE = '22023'; END IF;

    -- Sent before: return what was recorded (and take a later check-out / outcome).
    SELECT * INTO v_existing FROM field_visits WHERE seller_id = p_seller_id AND client_visit_id = v_client FOR UPDATE;
    IF FOUND THEN
        IF v_existing.member_id IS DISTINCT FROM m.id THEN
            RAISE EXCEPTION 'This visit id belongs to someone else' USING ERRCODE = '42501';
        END IF;
        -- A resend only fills what was missing; it never rewrites what was recorded.
        IF v_existing.created_at > NOW() - INTERVAL '2 days' THEN
            UPDATE field_visits SET check_out_at = COALESCE(check_out_at, v_out),
                   outcome = COALESCE(outcome, NULLIF(left(btrim(COALESCE(p_visit->>'outcome', '')), 500), '')),
                   notes = COALESCE(notes, NULLIF(left(btrim(COALESCE(p_visit->>'notes', '')), 5000), ''))
             WHERE id = v_existing.id;
        END IF;
        RETURN jsonb_build_object('visit_id', v_existing.id, 'replay', TRUE);
    END IF;
    SELECT * INTO v_conf FROM rep_visit_conflicts WHERE seller_id = p_seller_id AND client_visit_id = v_client;
    IF FOUND THEN
        IF v_conf.member_id <> m.id THEN RAISE EXCEPTION 'This visit id belongs to someone else' USING ERRCODE = '42501'; END IF;
        RETURN jsonb_build_object('conflict', TRUE, 'conflict_id', v_conf.id, 'reason', v_conf.reason, 'message', v_conf.message,
                                  'status', v_conf.status, 'visit_id', v_conf.visit_id, 'replay', TRUE);
    END IF;

    SELECT * INTO s FROM rep_route_stops WHERE id = NULLIF(p_visit->>'stop_id', '')::UUID AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Stop not found' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO r FROM rep_routes WHERE id = s.route_id;

    v_mode := erp_location_mode(p_seller_id);
    v_lat := NULLIF(p_visit->>'latitude', '')::NUMERIC;
    v_lng := NULLIF(p_visit->>'longitude', '')::NUMERIC;
    v_acc := NULLIF(p_visit->>'accuracy_m', '')::NUMERIC;
    v_manual := NULLIF(left(btrim(COALESCE(p_visit->>'manual_location_reason', '')), 300), '');
    IF (v_lat IS NULL) <> (v_lng IS NULL) THEN RAISE EXCEPTION 'Send both latitude and longitude' USING ERRCODE = '22023'; END IF;

    IF r.member_id <> m.id THEN
        SELECT display_name INTO v_new_owner FROM seller_members WHERE id = r.member_id;
        v_reason := 'not_your_stop';
        v_msg := format('This shop is on %s''s route, not yours', COALESCE(v_new_owner, 'another rep'));
    ELSIF s.status = 'reassigned' THEN
        SELECT mm.display_name INTO v_new_owner FROM rep_route_stops n JOIN rep_routes nr ON nr.id = n.route_id
          JOIN seller_members mm ON mm.id = nr.member_id WHERE n.id = s.moved_to_stop_id;
        v_reason := 'reassigned';
        v_msg := format('This shop was given to %s before the visit reached the office', COALESCE(v_new_owner, 'another rep'));
    ELSIF s.status = 'removed' THEN
        v_reason := 'removed'; v_msg := 'This shop was taken off your route before the visit reached the office';
    ELSIF r.status = 'cancelled' THEN
        v_reason := 'route_cancelled'; v_msg := 'Your route for this day was cancelled';
    ELSIF (v_in AT TIME ZONE 'Asia/Kolkata')::DATE <> s.route_date THEN
        v_reason := 'wrong_day'; v_msg := format('The visit time is not on the route day (%s)', to_char(s.route_date, 'DD Mon YYYY'));
    ELSIF r.status = 'finished' AND v_in > r.finished_at THEN
        v_reason := 'after_finish'; v_msg := 'The visit is after you finished the day';
    ELSIF v_mode = 'required' AND v_lat IS NULL THEN
        v_reason := 'location_missing'; v_msg := 'Location is required for visits and this one has none';
    END IF;
    IF v_reason IS NOT NULL THEN
        INSERT INTO rep_visit_conflicts (seller_id, member_id, client_visit_id, stop_id, customer_id, reason, message, payload)
        VALUES (p_seller_id, m.id, v_client, s.id, s.customer_id, v_reason, v_msg, p_visit)
        RETURNING * INTO v_conf;
        RETURN jsonb_build_object('conflict', TRUE, 'conflict_id', v_conf.id, 'reason', v_reason, 'message', v_msg, 'status', 'open');
    END IF;

    IF v_mode = 'off' THEN
        v_lat := NULL; v_lng := NULL; v_acc := NULL; v_src := 'off'; v_manual := NULL;
    ELSIF v_lat IS NOT NULL THEN
        v_src := 'gps'; v_manual := NULL;
    ELSE
        IF v_manual IS NULL OR length(v_manual) < 3 THEN
            RAISE EXCEPTION 'No location: say where you are (e.g. "GPS off, at the shop")' USING ERRCODE = '22023';
        END IF;
        v_src := 'manual';
    END IF;

    INSERT INTO field_visits (seller_id, customer_id, client_visit_id, member_id, stop_id, check_in_at, check_out_at,
                              check_in_lat, check_in_lng, accuracy_m, location_source, manual_location_reason, purpose, notes, outcome)
    VALUES (p_seller_id, s.customer_id, v_client, m.id, s.id, v_in, v_out, v_lat, v_lng, v_acc, v_src, v_manual,
            NULLIF(left(btrim(COALESCE(p_visit->>'purpose', '')), 500), ''), NULLIF(left(btrim(COALESCE(p_visit->>'notes', '')), 5000), ''),
            NULLIF(left(btrim(COALESCE(p_visit->>'outcome', '')), 500), ''))
    RETURNING id INTO v_id;
    UPDATE rep_route_stops SET status = 'visited', visit_id = COALESCE(visit_id, v_id), updated_at = NOW() WHERE id = s.id;
    IF r.status = 'planned' THEN
        UPDATE rep_routes SET status = 'started', started_at = COALESCE(started_at, v_in), updated_at = NOW() WHERE id = r.id;
    END IF;
    RETURN jsonb_build_object('visit_id', v_id, 'location_source', v_src);
END;
$$;

-- -----------------------------------------------------------------------------
-- Team view (owner or supervisor)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_team_members(p_seller_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name, 'phone', m.phone, 'role', m.role, 'status', m.status,
                                                         'employee_id', m.employee_id, 'activated_at', m.activated_at) ORDER BY m.display_name), '[]'::JSONB)
              FROM seller_members m WHERE m.seller_id = p_seller_id);
END;
$$;

CREATE OR REPLACE FUNCTION erp_team_customers(p_seller_id UUID, p_search TEXT DEFAULT NULL, p_limit INT DEFAULT 50)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_term TEXT := NULLIF(btrim(COALESCE(p_search, '')), '');
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    RETURN (SELECT COALESCE(jsonb_agg(x ORDER BY x->>'name'), '[]'::JSONB) FROM (
        SELECT jsonb_build_object('id', c.id, 'name', c.business_name, 'phone', c.phone_number, 'address', c.location_address) x
          FROM customers c
         WHERE c.seller_id = p_seller_id AND COALESCE(c.status, 'active') <> 'inactive'
           AND (v_term IS NULL OR c.business_name ILIKE '%' || v_term || '%' OR c.phone_number LIKE '%' || v_term || '%'
                OR c.location_address ILIKE '%' || v_term || '%')
         ORDER BY c.business_name LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200)) q);
END;
$$;

CREATE OR REPLACE FUNCTION erp_team_day(p_seller_id UUID, p_date DATE)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_supervisor(p_seller_id);
    RETURN jsonb_build_object(
        'date', p_date,
        'location_mode', erp_location_mode(p_seller_id),
        'routes', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'id', r.id, 'member_id', r.member_id, 'member_name', m.display_name, 'name', r.name, 'status', r.status,
                'collection_target', r.collection_target, 'started_at', r.started_at, 'finished_at', r.finished_at, 'notes', r.notes,
                'stops', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'stop_id', s.id, 'sequence', s.sequence, 'status', s.status, 'customer_id', s.customer_id, 'customer_name', c.business_name,
                        'window_start', s.window_start, 'window_end', s.window_end, 'skip_reason', s.skip_reason,
                        'moved_to', (SELECT mm.display_name FROM rep_route_stops n JOIN rep_routes nr ON nr.id = n.route_id
                                       JOIN seller_members mm ON mm.id = nr.member_id WHERE n.id = s.moved_to_stop_id),
                        'visit', (SELECT jsonb_build_object('check_in_at', v.check_in_at, 'check_out_at', v.check_out_at, 'outcome', v.outcome,
                                                            'location_source', v.location_source, 'manual_location_reason', v.manual_location_reason)
                                    FROM field_visits v WHERE v.id = s.visit_id)) ORDER BY s.sequence), '[]'::JSONB)
                          FROM rep_route_stops s JOIN customers c ON c.id = s.customer_id
                         WHERE s.route_id = r.id AND s.status <> 'removed')) ORDER BY m.display_name), '[]'::JSONB)
              FROM rep_routes r JOIN seller_members m ON m.id = r.member_id
             WHERE r.seller_id = p_seller_id AND r.route_date = p_date AND r.status <> 'cancelled'),
        'conflicts', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'id', k.id, 'member_name', m.display_name, 'customer_name', c.business_name, 'reason', k.reason, 'message', k.message,
                'check_in_at', k.payload->>'check_in_at', 'outcome', k.payload->>'outcome', 'created_at', k.created_at) ORDER BY k.created_at), '[]'::JSONB)
              FROM rep_visit_conflicts k JOIN seller_members m ON m.id = k.member_id LEFT JOIN customers c ON c.id = k.customer_id
             WHERE k.seller_id = p_seller_id AND k.status = 'open'));
END;
$$;

-- Accept a conflicting visit as a visit to the shop by the rep who made it (the stop and
-- the current assignment are not changed), or reject it. A note is required.
CREATE OR REPLACE FUNCTION erp_resolve_visit_conflict_core(p_seller_id UUID, p_conflict_id UUID, p_decision TEXT, p_note TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE k rep_visit_conflicts; v_id UUID; p JSONB; v_lat NUMERIC; v_lng NUMERIC; v_me UUID;
BEGIN
    v_me := erp_assert_supervisor(p_seller_id);
    SELECT * INTO k FROM rep_visit_conflicts WHERE id = p_conflict_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Conflict % not found', p_conflict_id USING ERRCODE = 'P0002'; END IF;
    IF v_me IS NOT NULL AND k.member_id = v_me THEN
        RAISE EXCEPTION 'Your own visits are reviewed by the owner' USING ERRCODE = '42501';
    END IF;
    IF k.status <> 'open' THEN RETURN jsonb_build_object('conflict_id', k.id, 'status', k.status, 'visit_id', k.visit_id, 'unchanged', TRUE); END IF;
    IF p_decision NOT IN ('accept', 'reject') THEN RAISE EXCEPTION 'Accept or reject' USING ERRCODE = '22023'; END IF;
    IF length(btrim(COALESCE(p_note, ''))) < 3 THEN RAISE EXCEPTION 'Say why' USING ERRCODE = '22023'; END IF;
    IF p_decision = 'accept' THEN
            p := k.payload;
        v_lat := NULLIF(p->>'latitude', '')::NUMERIC; v_lng := NULLIF(p->>'longitude', '')::NUMERIC;
        INSERT INTO field_visits (seller_id, customer_id, client_visit_id, member_id, stop_id, check_in_at, check_out_at,
                                  check_in_lat, check_in_lng, accuracy_m, location_source, manual_location_reason, purpose, notes, outcome)
        VALUES (p_seller_id, k.customer_id, k.client_visit_id, k.member_id, NULL,
                (p->>'check_in_at')::TIMESTAMPTZ, NULLIF(p->>'check_out_at', '')::TIMESTAMPTZ,
                CASE WHEN erp_location_mode(p_seller_id) = 'off' THEN NULL ELSE v_lat END,
                CASE WHEN erp_location_mode(p_seller_id) = 'off' THEN NULL ELSE v_lng END,
                NULLIF(p->>'accuracy_m', '')::NUMERIC,
                CASE WHEN erp_location_mode(p_seller_id) = 'off' THEN 'off' WHEN v_lat IS NOT NULL THEN 'gps'
                     WHEN NULLIF(btrim(COALESCE(p->>'manual_location_reason', '')), '') IS NOT NULL THEN 'manual' ELSE 'none' END,
                NULLIF(left(btrim(COALESCE(p->>'manual_location_reason', '')), 300), ''),
                NULLIF(left(btrim(COALESCE(p->>'purpose', '')), 500), ''),
                left(concat_ws(E'\n', NULLIF(btrim(COALESCE(p->>'notes', '')), ''), 'Accepted by supervisor: ' || btrim(p_note)), 5000),
                NULLIF(left(btrim(COALESCE(p->>'outcome', '')), 500), ''))
        RETURNING id INTO v_id;
    END IF;
    UPDATE rep_visit_conflicts SET status = CASE WHEN p_decision = 'accept' THEN 'accepted' ELSE 'rejected' END, visit_id = v_id,
           resolution_note = left(btrim(p_note), 300), resolved_by = auth.uid(), resolved_at = NOW()
     WHERE id = k.id;
    RETURN jsonb_build_object('conflict_id', k.id, 'status', CASE WHEN p_decision = 'accept' THEN 'accepted' ELSE 'rejected' END, 'visit_id', v_id);
END;
$$;

-- The public entry points. erp_guard_rep_visit lets writes through only while
-- erp.field_actor is 'on': it is switched on around the core call and off again before
-- returning. If the core call fails, the statement (or the caller's savepoint) is rolled
-- back and the setting with it, so the permission never outlives the call.
CREATE OR REPLACE FUNCTION erp_rep_record_visit(p_seller_id UUID, p_visit JSONB)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v JSONB;
BEGIN
    PERFORM set_config('erp.field_actor', 'on', TRUE);
    v := erp_rep_record_visit_core(p_seller_id, p_visit);
    PERFORM set_config('erp.field_actor', '', TRUE);
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION erp_resolve_visit_conflict(p_seller_id UUID, p_conflict_id UUID, p_decision TEXT, p_note TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v JSONB;
BEGIN
    PERFORM set_config('erp.field_actor', 'on', TRUE);
    v := erp_resolve_visit_conflict_core(p_seller_id, p_conflict_id, p_decision, p_note);
    PERFORM set_config('erp.field_actor', '', TRUE);
    RETURN v;
END;
$$;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_assert_rep(uuid)', 'erp_assert_supervisor(uuid)', 'erp_location_mode(uuid)',
        'erp_rep_record_visit_core(uuid, jsonb)', 'erp_resolve_visit_conflict_core(uuid, uuid, text, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_claim_staff_invites()', 'erp_my_teams()',
        'erp_save_member(uuid, uuid, uuid, text, text, text)', 'erp_set_member_access(uuid, uuid, boolean)',
        'erp_set_field_settings(uuid, text)',
        'erp_save_rep_route(uuid, uuid, uuid, date, text, numeric, jsonb, text)', 'erp_reassign_rep_stop(uuid, uuid, uuid, text)',
        'erp_cancel_rep_route(uuid, uuid, text)',
        'erp_rep_day(uuid, date)', 'erp_rep_start_day(uuid, uuid)', 'erp_rep_finish_day(uuid, uuid, text)',
        'erp_rep_skip_stop(uuid, uuid, text)', 'erp_rep_record_visit(uuid, jsonb)',
        'erp_team_members(uuid)', 'erp_team_customers(uuid, text, integer)', 'erp_team_day(uuid, date)',
        'erp_resolve_visit_conflict(uuid, uuid, text, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
    -- Asked before an SMS code is sent, so signed-out callers need it.
    REVOKE ALL ON FUNCTION erp_staff_phone_status(text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION erp_staff_phone_status(text) TO anon, authenticated, service_role;
END;
$$;

COMMIT;
