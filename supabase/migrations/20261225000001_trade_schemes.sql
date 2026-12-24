-- Trade schemes: free goods ("buy 10 get 1") and discount offers, with an optional cap
-- and supplier funding.
--
-- KINDS
--   free_goods  Buy `buy_quantity` paid units, get `free_quantity` free. With no
--               reward product, each listed product earns its own free units ("buy 10
--               Tea get 1 Tea"). With a reward product, the listed products' quantities
--               are added up and the reward product is given ("buy 10 of any soap, get
--               1 Shampoo sachet").
--   discount    `discount_percent` off the listed products (or every product line when
--               none is listed) once the bill reaches `min_amount` of them and/or
--               `buy_quantity` units of them.
-- Free units never count towards qualifying. One offer per bill line (no stacking).
--
-- HOW AN OFFER IS RECORDED
-- On the seller's sales bill (both invoice screens and the POS) every line the offer
-- touches carries invoice_items.scheme_id and scheme_role: 'qualifying' for the paid
-- lines, 'reward' for the free line (price 0; it still leaves stock and is costed at the
-- average cost like any sale). Usage, free goods cost and the supplier's share are
-- derived from those lines and from the credit notes that reverse them, so a return
-- reduces them automatically. erp_create_invoice is the live body with only the two
-- columns added.
--
-- A BEFORE INSERT guard on invoice_items checks that the offer belongs to the seller,
-- is active on the bill date, is for this customer, that a free line costs 0, and that
-- the cap (max bills) is not exceeded. The scheme row is locked while it counts, so two
-- bills cannot both take the last allowed use. Bills made offline (POS replay) are not
-- refused: the sale already happened; they are recorded as they were made.
--
-- Supplier funding: `sponsor_value` is rupees per free unit (free_goods) or a percent of
-- the discount given (discount), owed by `sponsor_supplier_id`. Claims (F05) build on it.
--
-- The DukaaOn retailer app is unchanged.
--
-- Depends on: 20261225000000 (price list member rules), 20261224000001 (erp_create_invoice).

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seller_schemes (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id            UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    name                 TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    description          TEXT,
    kind                 TEXT NOT NULL CHECK (kind IN ('free_goods', 'discount')),
    status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'archived')),
    audience             TEXT NOT NULL DEFAULT 'everyone' CHECK (audience IN ('everyone', 'customers')),
    valid_from           DATE,
    valid_to             DATE,
    buy_quantity         NUMERIC(14,3) CHECK (buy_quantity IS NULL OR buy_quantity > 0),
    free_quantity        NUMERIC(14,3) CHECK (free_quantity IS NULL OR free_quantity > 0),
    reward_product_id    UUID REFERENCES products(id) ON DELETE RESTRICT,
    min_amount           NUMERIC(14,2) CHECK (min_amount IS NULL OR min_amount > 0),
    discount_percent     NUMERIC(5,2) CHECK (discount_percent IS NULL OR (discount_percent > 0 AND discount_percent < 100)),
    max_redemptions      INT CHECK (max_redemptions IS NULL OR max_redemptions > 0),
    sponsor_supplier_id  UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    sponsor_value        NUMERIC(14,2) CHECK (sponsor_value IS NULL OR sponsor_value >= 0),
    published_at         TIMESTAMPTZ,
    created_by           UUID,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT seller_schemes_dates CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from),
    CONSTRAINT seller_schemes_free_goods CHECK (kind <> 'free_goods' OR (buy_quantity IS NOT NULL AND free_quantity IS NOT NULL)),
    CONSTRAINT seller_schemes_discount CHECK (kind <> 'discount' OR discount_percent IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_schemes_name
    ON seller_schemes (seller_id, lower(btrim(name))) WHERE status <> 'archived';
CREATE INDEX IF NOT EXISTS idx_seller_schemes_active ON seller_schemes (seller_id) WHERE status = 'active';

-- Qualifying products (none on a discount offer = every product line).
CREATE TABLE IF NOT EXISTS seller_scheme_products (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scheme_id   UUID NOT NULL REFERENCES seller_schemes(id) ON DELETE CASCADE,
    seller_id   UUID NOT NULL,
    product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    CONSTRAINT seller_scheme_products_unique UNIQUE (scheme_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_seller_scheme_products_product ON seller_scheme_products (seller_id, product_id);

-- Named customers or groups (customers.tags), as for price lists.
CREATE TABLE IF NOT EXISTS seller_scheme_members (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scheme_id     UUID NOT NULL REFERENCES seller_schemes(id) ON DELETE CASCADE,
    seller_id     UUID NOT NULL,
    customer_id   UUID REFERENCES customers(id) ON DELETE CASCADE,
    customer_tag  TEXT,
    CONSTRAINT seller_scheme_members_one_kind CHECK ((customer_id IS NULL) <> (customer_tag IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_scheme_members_customer
    ON seller_scheme_members (scheme_id, customer_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_scheme_members_tag
    ON seller_scheme_members (scheme_id, lower(btrim(customer_tag))) WHERE customer_tag IS NOT NULL;

DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['seller_schemes', 'seller_scheme_products', 'seller_scheme_members'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_t || '_seller_read', v_t);
        EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (seller_id = auth.uid())',
                       v_t || '_seller_read', v_t);
        EXECUTE format('REVOKE ALL ON %I FROM anon', v_t);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %I FROM authenticated', v_t);
        EXECUTE format('GRANT SELECT ON %I TO authenticated', v_t);
        EXECUTE format('GRANT ALL ON %I TO service_role', v_t);
    END LOOP;
END;
$$;

-- Bill lines an offer touched.
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS scheme_id UUID REFERENCES seller_schemes(id) ON DELETE RESTRICT;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS scheme_role TEXT;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_items_scheme_role_check') THEN
        ALTER TABLE invoice_items ADD CONSTRAINT invoice_items_scheme_role_check
            CHECK ((scheme_id IS NULL AND scheme_role IS NULL)
                   OR (scheme_id IS NOT NULL AND scheme_role IN ('qualifying', 'reward')));
    END IF;
END;
$$;
CREATE INDEX IF NOT EXISTS idx_invoice_items_scheme ON invoice_items (scheme_id) WHERE scheme_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. Who an offer is for
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_scheme_applies_to(p_scheme_id UUID, p_customer_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT CASE
        WHEN s.audience = 'everyone' THEN TRUE
        WHEN p_customer_id IS NULL THEN FALSE
        ELSE EXISTS (
            SELECT 1 FROM seller_scheme_members m
             WHERE m.scheme_id = s.id
               AND (m.customer_id = p_customer_id
                    OR (m.customer_tag IS NOT NULL AND lower(btrim(m.customer_tag)) IN (
                        SELECT lower(btrim(t)) FROM customers c, unnest(COALESCE(c.tags, ARRAY[]::TEXT[])) t
                         WHERE c.id = p_customer_id AND c.seller_id = s.seller_id))))
    END
    FROM seller_schemes s WHERE s.id = p_scheme_id;
$$;

-- Bills that used an offer (not cancelled, not credit notes), excluding one bill.
CREATE OR REPLACE FUNCTION erp_scheme_bill_count(p_scheme_id UUID, p_except_invoice UUID DEFAULT NULL)
RETURNS INT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COUNT(DISTINCT ii.invoice_id)::INT
      FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
     WHERE ii.scheme_id = p_scheme_id
       AND i.status <> 'cancelled' AND i.reverses_invoice_id IS NULL
       AND (p_except_invoice IS NULL OR ii.invoice_id <> p_except_invoice);
$$;

-- Selling screens: the offers this customer (NULL = walk-in) can get today, with their
-- products and how many bills have used each.
CREATE OR REPLACE FUNCTION erp_customer_schemes(p_seller_id UUID, p_customer_id UUID DEFAULT NULL, p_on DATE DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_on DATE := COALESCE(p_on, CURRENT_DATE);
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    RETURN COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
                   'id', s.id, 'name', s.name, 'kind', s.kind,
                   'buy_quantity', s.buy_quantity, 'free_quantity', s.free_quantity,
                   'reward_product_id', s.reward_product_id, 'min_amount', s.min_amount,
                   'discount_percent', s.discount_percent, 'max_redemptions', s.max_redemptions,
                   'used', erp_scheme_bill_count(s.id),
                   'valid_to', s.valid_to,
                   'product_ids', COALESCE((SELECT jsonb_agg(sp.product_id ORDER BY sp.product_id)
                                              FROM seller_scheme_products sp WHERE sp.scheme_id = s.id), '[]'::JSONB))
                 ORDER BY s.name, s.id)
          FROM seller_schemes s
         WHERE s.seller_id = p_seller_id AND s.status = 'active'
           AND (s.valid_from IS NULL OR s.valid_from <= v_on)
           AND (s.valid_to IS NULL OR s.valid_to >= v_on)
           AND erp_scheme_applies_to(s.id, p_customer_id)), '[]'::JSONB);
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Commands
-- -----------------------------------------------------------------------------
-- p_fields: {"name", "description", "kind", "audience", "valid_from", "valid_to",
--            "buy_quantity", "free_quantity", "reward_product_id", "min_amount",
--            "discount_percent", "max_redemptions", "sponsor_supplier_id", "sponsor_value"}
-- p_product_ids: [uuid, ...]   p_members: [{"customer_id"} | {"tag"}, ...]
CREATE OR REPLACE FUNCTION erp_save_scheme(
    p_seller_id    UUID,
    p_fields       JSONB,
    p_product_ids  JSONB   DEFAULT '[]'::JSONB,
    p_members      JSONB   DEFAULT '[]'::JSONB,
    p_scheme_id    UUID    DEFAULT NULL,
    p_request_id   TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_id UUID := p_scheme_id;
    v_status TEXT;
    v_name TEXT := btrim(COALESCE(p_fields->>'name', ''));
    v_kind TEXT := p_fields->>'kind';
    v_audience TEXT := COALESCE(NULLIF(p_fields->>'audience', ''), 'everyone');
    v_from DATE;
    v_to DATE;
    v_buy NUMERIC;
    v_free NUMERIC;
    v_reward UUID;
    v_min NUMERIC;
    v_pct NUMERIC;
    v_cap INT;
    v_sponsor UUID;
    v_sponsor_value NUMERIC;
    v_pid UUID;
    v_owner UUID;
    v_member JSONB;
    v_cid UUID;
    v_tag TEXT;
    v_seen TEXT[] := ARRAY[]::TEXT[];
    v_key TEXT;
    v_n INT := 0;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'save_scheme', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    BEGIN
        v_from := NULLIF(p_fields->>'valid_from', '')::DATE;
        v_to := NULLIF(p_fields->>'valid_to', '')::DATE;
        v_buy := NULLIF(p_fields->>'buy_quantity', '')::NUMERIC;
        v_free := NULLIF(p_fields->>'free_quantity', '')::NUMERIC;
        v_reward := NULLIF(p_fields->>'reward_product_id', '')::UUID;
        v_min := NULLIF(p_fields->>'min_amount', '')::NUMERIC;
        v_pct := NULLIF(p_fields->>'discount_percent', '')::NUMERIC;
        v_cap := NULLIF(p_fields->>'max_redemptions', '')::INT;
        v_sponsor := NULLIF(p_fields->>'sponsor_supplier_id', '')::UUID;
        v_sponsor_value := NULLIF(p_fields->>'sponsor_value', '')::NUMERIC;
    EXCEPTION WHEN OTHERS THEN
        RAISE EXCEPTION 'A number, date or choice in the offer is not valid' USING ERRCODE = '22023';
    END;

    IF v_name = '' THEN RAISE EXCEPTION 'Give the offer a name' USING ERRCODE = '22023'; END IF;
    IF length(v_name) > 120 THEN RAISE EXCEPTION 'The name is too long (120 characters at most)' USING ERRCODE = '22023'; END IF;
    IF v_kind IS NULL OR v_kind NOT IN ('free_goods', 'discount') THEN
        RAISE EXCEPTION 'Choose the kind of offer: free goods or discount' USING ERRCODE = '22023';
    END IF;
    IF v_audience NOT IN ('everyone', 'customers') THEN
        RAISE EXCEPTION 'Audience must be everyone or customers' USING ERRCODE = '22023';
    END IF;
    IF v_from IS NOT NULL AND v_to IS NOT NULL AND v_to < v_from THEN
        RAISE EXCEPTION 'The end date is before the start date' USING ERRCODE = '22023';
    END IF;
    IF p_product_ids IS NULL THEN p_product_ids := '[]'::JSONB; END IF;
    IF p_members IS NULL THEN p_members := '[]'::JSONB; END IF;
    IF jsonb_typeof(p_product_ids) <> 'array' OR jsonb_typeof(p_members) <> 'array' THEN
        RAISE EXCEPTION 'Products and members must be lists' USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'free_goods' THEN
        IF v_buy IS NULL OR v_buy <= 0 OR v_free IS NULL OR v_free <= 0 THEN
            RAISE EXCEPTION 'Enter how many to buy and how many are free' USING ERRCODE = '22023';
        END IF;
        IF jsonb_array_length(p_product_ids) = 0 THEN
            RAISE EXCEPTION 'Choose the products the customer buys' USING ERRCODE = '22023';
        END IF;
        v_min := NULL; v_pct := NULL;
    ELSE
        IF v_pct IS NULL OR v_pct <= 0 OR v_pct >= 100 THEN
            RAISE EXCEPTION 'The discount must be more than 0%% and less than 100%%' USING ERRCODE = '22023';
        END IF;
        IF v_pct <> round(v_pct, 2) THEN
            RAISE EXCEPTION 'Use at most two decimals for the discount' USING ERRCODE = '22023';
        END IF;
        IF v_min IS NOT NULL AND v_min <= 0 THEN
            RAISE EXCEPTION 'The minimum bill value must be more than 0' USING ERRCODE = '22023';
        END IF;
        IF v_buy IS NOT NULL AND v_buy <= 0 THEN
            RAISE EXCEPTION 'The minimum quantity must be more than 0' USING ERRCODE = '22023';
        END IF;
        v_free := NULL; v_reward := NULL;
    END IF;
    IF v_cap IS NOT NULL AND v_cap <= 0 THEN
        RAISE EXCEPTION 'The limit must be at least 1 bill' USING ERRCODE = '22023';
    END IF;
    IF v_sponsor_value IS NOT NULL AND v_sponsor_value < 0 THEN
        RAISE EXCEPTION 'The supplier share cannot be negative' USING ERRCODE = '22023';
    END IF;
    IF v_kind = 'discount' AND v_sponsor_value > 100 THEN
        RAISE EXCEPTION 'The supplier share of a discount is a percent (0 to 100)' USING ERRCODE = '22023';
    END IF;
    IF v_sponsor_value IS NOT NULL AND v_sponsor_value > 0 AND v_sponsor IS NULL THEN
        RAISE EXCEPTION 'Choose the supplier who pays the share' USING ERRCODE = '22023';
    END IF;
    PERFORM erp_require_same_seller('suppliers', v_sponsor, p_seller_id, 'Supplier');
    IF v_reward IS NOT NULL THEN
        SELECT seller_id INTO v_owner FROM products WHERE id = v_reward;
        IF NOT FOUND OR v_owner IS DISTINCT FROM p_seller_id THEN
            RAISE EXCEPTION 'The free product is not one of your products' USING ERRCODE = '23503';
        END IF;
    END IF;

    FOR v_pid IN SELECT (e #>> '{}')::UUID FROM jsonb_array_elements(p_product_ids) e LOOP
        v_n := v_n + 1;
        SELECT seller_id INTO v_owner FROM products WHERE id = v_pid;
        IF NOT FOUND OR v_owner IS DISTINCT FROM p_seller_id THEN
            RAISE EXCEPTION 'Product %: not one of your products', v_n USING ERRCODE = '23503';
        END IF;
        IF v_pid::TEXT = ANY (v_seen) THEN
            RAISE EXCEPTION 'Product %: listed twice', v_n USING ERRCODE = '23505';
        END IF;
        v_seen := v_seen || v_pid::TEXT;
    END LOOP;

    IF v_audience = 'everyone' AND jsonb_array_length(p_members) > 0 THEN
        RAISE EXCEPTION 'An offer for everyone has no customers or groups; choose "Selected customers"' USING ERRCODE = '22023';
    END IF;
    v_n := 0;
    v_seen := ARRAY[]::TEXT[];
    FOR v_member IN SELECT * FROM jsonb_array_elements(p_members) LOOP
        v_n := v_n + 1;
        v_cid := NULLIF(v_member->>'customer_id', '')::UUID;
        v_tag := NULLIF(btrim(COALESCE(v_member->>'tag', '')), '');
        IF (v_cid IS NULL) = (v_tag IS NULL) THEN
            RAISE EXCEPTION 'Member %: give either a customer or a group', v_n USING ERRCODE = '22023';
        END IF;
        IF v_cid IS NOT NULL THEN
            PERFORM erp_require_same_seller('customers', v_cid, p_seller_id, 'Customer');
            v_key := 'c:' || v_cid::TEXT;
        ELSE
            IF length(v_tag) > 60 THEN RAISE EXCEPTION 'Member %: the group name is too long', v_n USING ERRCODE = '22023'; END IF;
            v_key := 't:' || lower(v_tag);
        END IF;
        IF v_key = ANY (v_seen) THEN RAISE EXCEPTION 'Member %: listed twice', v_n USING ERRCODE = '23505'; END IF;
        v_seen := v_seen || v_key;
    END LOOP;

    IF v_id IS NULL THEN
        INSERT INTO seller_schemes (seller_id, name, description, kind, audience, valid_from, valid_to,
            buy_quantity, free_quantity, reward_product_id, min_amount, discount_percent, max_redemptions,
            sponsor_supplier_id, sponsor_value, created_by)
        VALUES (p_seller_id, v_name, NULLIF(btrim(COALESCE(p_fields->>'description', '')), ''), v_kind, v_audience,
            v_from, v_to, v_buy, v_free, v_reward, v_min, v_pct, v_cap, v_sponsor, v_sponsor_value, auth.uid())
        RETURNING id, status INTO v_id, v_status;
    ELSE
        SELECT status INTO v_status FROM seller_schemes WHERE id = v_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Offer % not found', v_id USING ERRCODE = 'P0002'; END IF;
        IF v_status = 'active' THEN
            RAISE EXCEPTION 'Pause the offer before changing it' USING ERRCODE = '42501';
        END IF;
        IF v_status = 'archived' THEN
            RAISE EXCEPTION 'This offer is archived. Restore it or make a copy to change it' USING ERRCODE = '42501';
        END IF;
        UPDATE seller_schemes SET name = v_name,
               description = NULLIF(btrim(COALESCE(p_fields->>'description', '')), ''),
               kind = v_kind, audience = v_audience, valid_from = v_from, valid_to = v_to,
               buy_quantity = v_buy, free_quantity = v_free, reward_product_id = v_reward,
               min_amount = v_min, discount_percent = v_pct, max_redemptions = v_cap,
               sponsor_supplier_id = v_sponsor, sponsor_value = v_sponsor_value, updated_at = NOW()
         WHERE id = v_id;
        DELETE FROM seller_scheme_products WHERE scheme_id = v_id;
        DELETE FROM seller_scheme_members WHERE scheme_id = v_id;
    END IF;
    INSERT INTO seller_scheme_products (scheme_id, seller_id, product_id)
    SELECT v_id, p_seller_id, (e #>> '{}')::UUID FROM jsonb_array_elements(p_product_ids) e;
    INSERT INTO seller_scheme_members (scheme_id, seller_id, customer_id, customer_tag)
    SELECT v_id, p_seller_id, NULLIF(e->>'customer_id', '')::UUID, NULLIF(btrim(COALESCE(e->>'tag', '')), '')
      FROM jsonb_array_elements(p_members) e;

    v_result := jsonb_build_object('scheme_id', v_id, 'status', v_status);
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'save_scheme', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
EXCEPTION WHEN unique_violation THEN
    IF SQLERRM LIKE '%uq_seller_schemes_name%' THEN
        RAISE EXCEPTION 'You already have an offer called "%"', v_name USING ERRCODE = '23505';
    END IF;
    RAISE;
END;
$$;

-- active (publish / resume), paused, archived, or draft (restore an archived offer).
CREATE OR REPLACE FUNCTION erp_set_scheme_status(p_seller_id UUID, p_scheme_id UUID, p_status TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v seller_schemes%ROWTYPE;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_status NOT IN ('draft', 'active', 'paused', 'archived') THEN
        RAISE EXCEPTION 'Status must be draft, active, paused or archived' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v FROM seller_schemes WHERE id = p_scheme_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Offer % not found', p_scheme_id USING ERRCODE = 'P0002'; END IF;
    IF v.status = p_status THEN
        RETURN jsonb_build_object('scheme_id', v.id, 'status', v.status, 'unchanged', TRUE);
    END IF;
    IF p_status = 'active' THEN
        IF v.status = 'archived' THEN
            RAISE EXCEPTION 'Restore the archived offer before publishing it' USING ERRCODE = '42501';
        END IF;
        IF v.kind = 'free_goods' AND NOT EXISTS (SELECT 1 FROM seller_scheme_products WHERE scheme_id = v.id) THEN
            RAISE EXCEPTION 'Choose the products the customer buys before publishing' USING ERRCODE = '22023';
        END IF;
        IF v.audience = 'customers' AND NOT EXISTS (SELECT 1 FROM seller_scheme_members WHERE scheme_id = v.id) THEN
            RAISE EXCEPTION 'Choose at least one customer or group before publishing' USING ERRCODE = '22023';
        END IF;
        UPDATE seller_schemes SET status = 'active', published_at = COALESCE(published_at, NOW()), updated_at = NOW()
         WHERE id = v.id;
    ELSIF p_status = 'paused' THEN
        IF v.status <> 'active' THEN
            RAISE EXCEPTION 'Only a running offer can be paused' USING ERRCODE = '42501';
        END IF;
        UPDATE seller_schemes SET status = 'paused', updated_at = NOW() WHERE id = v.id;
    ELSIF p_status = 'archived' THEN
        UPDATE seller_schemes SET status = 'archived', updated_at = NOW() WHERE id = v.id;
    ELSE
        IF v.status <> 'archived' THEN
            RAISE EXCEPTION 'Only an archived offer can be restored' USING ERRCODE = '42501';
        END IF;
        IF EXISTS (SELECT 1 FROM seller_schemes o WHERE o.seller_id = p_seller_id AND o.id <> v.id
                      AND o.status <> 'archived' AND lower(btrim(o.name)) = lower(btrim(v.name))) THEN
            RAISE EXCEPTION 'Another offer is already called "%". Rename one first', v.name USING ERRCODE = '23505';
        END IF;
        UPDATE seller_schemes SET status = 'draft', updated_at = NOW() WHERE id = v.id;
    END IF;
    RETURN jsonb_build_object('scheme_id', v.id, 'status', p_status);
END;
$$;

-- Delete an offer that no bill used. A used offer is archived instead (its bills keep it).
CREATE OR REPLACE FUNCTION erp_delete_scheme(p_seller_id UUID, p_scheme_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_status TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT status INTO v_status FROM seller_schemes WHERE id = p_scheme_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Offer % not found', p_scheme_id USING ERRCODE = 'P0002'; END IF;
    IF v_status = 'active' THEN
        RAISE EXCEPTION 'Pause or archive the offer before deleting it' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM invoice_items WHERE scheme_id = p_scheme_id) THEN
        RAISE EXCEPTION 'Bills have used this offer. Archive it instead' USING ERRCODE = '42501';
    END IF;
    DELETE FROM seller_schemes WHERE id = p_scheme_id;
    RETURN jsonb_build_object('scheme_id', p_scheme_id, 'deleted', TRUE);
END;
$$;

-- Usage per offer: bills, paid units and value, free units, discount given, the
-- supplier's share and the cost of the free goods, all net of credit notes.
CREATE OR REPLACE FUNCTION erp_scheme_usage(p_seller_id UUID)
RETURNS TABLE (scheme_id UUID, bills INT, paid_units NUMERIC, paid_value NUMERIC, free_units NUMERIC,
               free_goods_cost NUMERIC, discount_given NUMERIC, supplier_share NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN QUERY
    WITH lines AS (
        -- Each offer line with what credit notes took back from it.
        SELECT ii.scheme_id, ii.scheme_role, ii.invoice_id, ii.product_id,
               ii.quantity + COALESCE(cn.qty, 0)            AS qty,
               ii.total_amount + COALESCE(cn.total, 0)       AS total,
               COALESCE(ii.discount_amount, 0) + COALESCE(cn.disc, 0) AS disc,
               ii.quantity AS sold_qty
          FROM invoice_items ii
          JOIN invoices i ON i.id = ii.invoice_id
          LEFT JOIN LATERAL (
              SELECT SUM(ci.quantity) qty, SUM(ci.total_amount) total, SUM(COALESCE(ci.discount_amount, 0)) disc
                FROM invoice_items ci JOIN invoices c ON c.id = ci.invoice_id
               WHERE ci.reverses_item_id = ii.id AND c.status <> 'cancelled') cn ON TRUE
         WHERE i.seller_id = p_seller_id AND ii.scheme_id IS NOT NULL
           AND i.status <> 'cancelled' AND i.reverses_invoice_id IS NULL),
    costs AS (
        SELECT t.reference_id, t.product_id, AVG(t.unit_cost) AS unit_cost
          FROM inventory_transactions t
         WHERE t.seller_id = p_seller_id AND t.reference_type = 'invoice' AND t.unit_cost IS NOT NULL
           AND t.reference_id IN (SELECT DISTINCT invoice_id FROM lines)
         GROUP BY t.reference_id, t.product_id)
    SELECT s.id,
           COUNT(DISTINCT l.invoice_id)::INT,
           COALESCE(SUM(l.qty) FILTER (WHERE l.scheme_role = 'qualifying'), 0),
           COALESCE(SUM(l.total) FILTER (WHERE l.scheme_role = 'qualifying'), 0),
           COALESCE(SUM(l.qty) FILTER (WHERE l.scheme_role = 'reward'), 0),
           ROUND(COALESCE(SUM(l.qty * c.unit_cost) FILTER (WHERE l.scheme_role = 'reward'), 0), 2),
           COALESCE(SUM(l.disc) FILTER (WHERE l.scheme_role = 'qualifying' AND s.kind = 'discount'), 0),
           ROUND(CASE WHEN s.kind = 'free_goods'
                      THEN COALESCE(SUM(l.qty) FILTER (WHERE l.scheme_role = 'reward'), 0) * COALESCE(s.sponsor_value, 0)
                      ELSE COALESCE(SUM(l.disc) FILTER (WHERE l.scheme_role = 'qualifying'), 0) * COALESCE(s.sponsor_value, 0) / 100.0
                 END, 2)
      FROM seller_schemes s
      LEFT JOIN lines l ON l.scheme_id = s.id
      LEFT JOIN costs c ON c.reference_id = l.invoice_id AND c.product_id = l.product_id
     WHERE s.seller_id = p_seller_id
     GROUP BY s.id, s.kind, s.sponsor_value;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Bill lines that carry an offer
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_guard_invoice_item_scheme()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_inv RECORD;
    v_s seller_schemes%ROWTYPE;
    v_used INT;
BEGIN
    IF NEW.scheme_id IS NULL THEN RETURN NEW; END IF;
    SELECT seller_id, invoice_type, reverses_invoice_id, customer_id, invoice_date, created_offline_at
      INTO v_inv FROM invoices WHERE id = NEW.invoice_id;
    -- Locked: counting bills for the cap and taking a use happen one bill at a time.
    SELECT * INTO v_s FROM seller_schemes WHERE id = NEW.scheme_id FOR UPDATE;
    IF NOT FOUND OR v_s.seller_id IS DISTINCT FROM v_inv.seller_id THEN
        RAISE EXCEPTION 'Offer % does not belong to this seller', NEW.scheme_id USING ERRCODE = '42501';
    END IF;
    IF v_inv.invoice_type <> 'sales' OR v_inv.reverses_invoice_id IS NOT NULL THEN
        RAISE EXCEPTION 'Offers apply to sales bills only' USING ERRCODE = '22023';
    END IF;
    IF NEW.scheme_role = 'reward' THEN
        IF v_s.kind <> 'free_goods' THEN
            RAISE EXCEPTION 'The offer "%" gives a discount, not free goods', v_s.name USING ERRCODE = '22023';
        END IF;
        IF COALESCE(NEW.unit_price, 0) <> 0 THEN
            RAISE EXCEPTION 'A free line of "%" must have price 0', v_s.name USING ERRCODE = '22023';
        END IF;
        IF NEW.product_id IS NULL THEN
            RAISE EXCEPTION 'A free line of "%" must be a product', v_s.name USING ERRCODE = '22023';
        END IF;
    END IF;
    -- An offline sale already happened at the counter: record it as it was made.
    IF v_inv.created_offline_at IS NOT NULL THEN RETURN NEW; END IF;
    IF v_s.status <> 'active'
       OR (v_s.valid_from IS NOT NULL AND v_inv.invoice_date < v_s.valid_from)
       OR (v_s.valid_to IS NOT NULL AND v_inv.invoice_date > v_s.valid_to) THEN
        RAISE EXCEPTION 'SCHEME_NOT_ACTIVE: the offer "%" is not running on this bill''s date', v_s.name
            USING ERRCODE = 'check_violation';
    END IF;
    IF NOT erp_scheme_applies_to(v_s.id, v_inv.customer_id) THEN
        RAISE EXCEPTION 'SCHEME_NOT_FOR_CUSTOMER: the offer "%" is not for this customer', v_s.name
            USING ERRCODE = 'check_violation';
    END IF;
    IF v_s.max_redemptions IS NOT NULL THEN
        v_used := erp_scheme_bill_count(v_s.id, NEW.invoice_id);
        IF v_used >= v_s.max_redemptions THEN
            RAISE EXCEPTION 'SCHEME_CAP_REACHED: the offer "%" has been used on % bill(s), its limit', v_s.name, v_used
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_invoice_item_scheme ON invoice_items;
CREATE TRIGGER trg_guard_invoice_item_scheme BEFORE INSERT ON invoice_items
    FOR EACH ROW EXECUTE FUNCTION erp_guard_invoice_item_scheme();

-- -----------------------------------------------------------------------------
-- 5. erp_create_invoice: carry scheme_id / scheme_role from each line.
--    The body is the live one (identical to 20261224000001) with two columns added
--    to the invoice_items INSERT.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_create_invoice(p_seller_id uuid, p_lines jsonb, p_customer_id uuid DEFAULT NULL::uuid, p_supplier_id uuid DEFAULT NULL::uuid, p_invoice_type text DEFAULT 'sales'::text, p_supply_segment text DEFAULT NULL::text, p_is_interstate boolean DEFAULT NULL::boolean, p_place_of_supply text DEFAULT NULL::text, p_invoice_date date DEFAULT NULL::date, p_due_date date DEFAULT NULL::date, p_payment_terms text DEFAULT NULL::text, p_notes text DEFAULT NULL::text, p_warehouse_id uuid DEFAULT NULL::uuid, p_source_order_id uuid DEFAULT NULL::uuid, p_apply_stock_movement boolean DEFAULT NULL::boolean, p_amount_paid numeric DEFAULT 0, p_payment_method text DEFAULT NULL::text, p_invoice_number text DEFAULT NULL::text, p_device_id text DEFAULT NULL::text, p_created_offline_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_created_by uuid DEFAULT NULL::uuid, p_request_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Asia/Kolkata'
AS $function$
DECLARE
    v_existing        JSONB;
    v_invoice_id      UUID;
    v_invoice_number  TEXT;
    v_doc_type        TEXT;
    v_prefix          TEXT;
    v_period          TEXT;
    v_invoice_date    DATE := COALESCE(p_invoice_date, CURRENT_DATE);
    v_warehouse       UUID;
    v_apply_stock     BOOLEAN;
    v_is_offline      BOOLEAN := p_created_offline_at IS NOT NULL;
    v_segment         TEXT;
    v_pos             TEXT;
    v_seller_state    TEXT;
    v_tax_applicable  BOOLEAN;
    v_interstate      BOOLEAN;
    v_cust_state      TEXT;
    v_cust_gstin      TEXT;
    v_cust_name       TEXT;
    v_fy              TEXT;
    v_legacy_number   BOOLEAN := FALSE;
    v_cust_address    JSONB;
    v_available       NUMERIC(14,3);

    v_elem            JSONB;
    v_product         RECORD;
    v_product_id      UUID;
    v_is_service      BOOLEAN;
    v_inclusive       BOOLEAN;
    v_sort            INTEGER := 0;

    v_qty             NUMERIC(14,3);
    v_price           NUMERIC(12,2);
    v_disc_pct        NUMERIC(5,2);
    v_gross           NUMERIC(14,2);
    v_disc_amt        NUMERIC(14,2);
    v_net             NUMERIC(14,2);
    v_taxable         NUMERIC(14,2);
    v_rate            NUMERIC(5,2);
    v_rate_source     TEXT;
    v_tax             NUMERIC(14,2);
    v_cgst            NUMERIC(14,2);
    v_sgst            NUMERIC(14,2);
    v_igst            NUMERIC(14,2);
    v_line_total      NUMERIC(14,2);
    v_hsn             TEXT;
    v_unit            TEXT;
    v_label           TEXT;

    v_sum_taxable     NUMERIC(15,2) := 0;
    v_sum_disc        NUMERIC(15,2) := 0;
    v_sum_cgst        NUMERIC(15,2) := 0;
    v_sum_sgst        NUMERIC(15,2) := 0;
    v_sum_igst        NUMERIC(15,2) := 0;
    v_sum_gross       NUMERIC(15,2) := 0;
    v_grand           NUMERIC(15,2);
    v_rounded         NUMERIC(15,2);
    v_round_off       NUMERIC(6,2);

    v_shortfall       NUMERIC(14,3);
    v_on_hand         NUMERIC(14,3);
    v_adjustments     JSONB := '[]'::JSONB;
    v_line_count      INTEGER := 0;
    v_service_count   INTEGER := 0;
    v_incl_count      INTEGER := 0;
    v_status          TEXT;
    v_result          JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_invoice', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'An invoice needs at least one line' USING ERRCODE = '22023';
    END IF;

    IF p_invoice_type NOT IN ('sales','purchase') THEN
        RAISE EXCEPTION 'invoice_type must be sales or purchase, got %', p_invoice_type
            USING ERRCODE = '22023';
    END IF;

    IF p_customer_id IS NOT NULL THEN
        SELECT c.state_code, c.gst_number, c.business_name, c.address
          INTO v_cust_state, v_cust_gstin, v_cust_name, v_cust_address
          FROM customers c
         WHERE c.id = p_customer_id AND c.seller_id = p_seller_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Customer % not found for this seller', p_customer_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    IF p_supplier_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM suppliers
                        WHERE id = p_supplier_id AND seller_id = p_seller_id) THEN
            RAISE EXCEPTION 'Supplier % not found for this seller', p_supplier_id
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    -- [20261031] Caller-supplied references must belong to this seller.
    IF p_warehouse_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM warehouses WHERE id = p_warehouse_id AND seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'Warehouse % not found for this seller', p_warehouse_id
            USING ERRCODE = 'P0002';
    END IF;
    IF p_source_order_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM orders WHERE id = p_source_order_id AND seller_id = p_seller_id) THEN
        RAISE EXCEPTION 'Order % not found for this seller', p_source_order_id
            USING ERRCODE = 'P0002';
    END IF;

    -- [20261031] Place of supply is a two-digit GST state code.
    IF p_place_of_supply IS NOT NULL AND p_place_of_supply !~ '^[0-9]{2}$' THEN
        RAISE EXCEPTION 'place_of_supply must be a two-digit GST state code, got %', p_place_of_supply
            USING ERRCODE = '22023';
    END IF;

    -- [20261031] The offline path is a claim the caller makes; hold it to the shape the
    -- offline client really sends. Only an offline bill may (a) carry a device-allocated
    -- number and (b) auto-adjust stock it could not see.
    IF p_invoice_number IS NOT NULL OR p_created_offline_at IS NOT NULL THEN
        IF p_invoice_number IS NULL OR p_created_offline_at IS NULL OR p_device_id IS NULL THEN
            RAISE EXCEPTION 'An offline invoice must carry p_invoice_number, p_device_id and p_created_offline_at'
                USING ERRCODE = '22023';
        END IF;
        IF p_device_id !~ '^[A-Z0-9]{4}$' OR p_device_id IN ('INV', 'CN') THEN
            RAISE EXCEPTION 'Invalid device id %', p_device_id USING ERRCODE = '22023';
        END IF;
        -- [20261031b] GST series: <DEVICE>/<FY>/<NNNNN>, FY of the invoice date. The
        -- pre-upgrade INV-<DEVICE>-YYYYMMDD-NNNN shape is still accepted so bills that were
        -- printed offline before the upgrade can sync.
        IF p_invoice_number ~ ('^INV-' || p_device_id || '-[0-9]{8}-[0-9]{4,6}$') THEN
            v_legacy_number := TRUE;
        ELSIF p_invoice_number !~ ('^' || p_device_id || '/[0-9]{4}/[0-9]{5,6}$')
              OR split_part(p_invoice_number, '/', 2)
                 <> erp_financial_year_label(COALESCE(p_invoice_date, CURRENT_DATE)) THEN
            RAISE EXCEPTION 'Offline invoice number % must be %/<FY>/NNNNN for the invoice date''s financial year',
                p_invoice_number, p_device_id USING ERRCODE = '22023';
        END IF;
        IF p_created_offline_at > NOW() + INTERVAL '10 minutes'
           OR p_created_offline_at < NOW() - INTERVAL '90 days' THEN
            RAISE EXCEPTION 'created_offline_at % is not a plausible offline sale time', p_created_offline_at
                USING ERRCODE = '22023';
        END IF;
    END IF;

    v_segment := COALESCE(
        p_supply_segment,
        CASE WHEN NULLIF(TRIM(COALESCE(v_cust_gstin, '')), '') IS NOT NULL
             THEN 'b2b' ELSE 'b2c' END);

    IF v_segment NOT IN ('b2b','b2c','export','sez') THEN
        RAISE EXCEPTION 'supply_segment must be b2b, b2c, export or sez, got %', v_segment
            USING ERRCODE = '22023';
    END IF;

    -- A seller with no GSTIN is not registered and charges no GST at all. This single
    -- flag replaces the old per-line 42501: nothing to configure, and the caller learns
    -- from `tax_applicable` in the result that it must print BILL OF SUPPLY.
    v_seller_state   := erp_seller_state_code(p_seller_id);
    v_tax_applicable := v_seller_state IS NOT NULL;

    v_pos := COALESCE(
        p_place_of_supply,
        v_cust_state,
        CASE WHEN v_cust_gstin ~ '^[0-9]{2}' THEN LEFT(v_cust_gstin, 2) END,
        v_seller_state);

    v_interstate := CASE WHEN v_segment IN ('export', 'sez') THEN TRUE ELSE COALESCE(
        p_is_interstate,
        CASE WHEN v_seller_state IS NULL OR v_pos IS NULL THEN FALSE
             ELSE v_pos <> v_seller_state END) END;

    v_apply_stock := COALESCE(p_apply_stock_movement, p_source_order_id IS NULL);

    IF v_apply_stock AND p_invoice_type = 'sales' THEN
        v_warehouse := COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id));

        PERFORM 1 FROM inventory_stock s
         WHERE s.seller_id = p_seller_id AND s.warehouse_id = v_warehouse
           AND s.product_id IN (
               SELECT DISTINCT NULLIF(l ->> 'product_id', '')::UUID
                 FROM jsonb_array_elements(p_lines) AS l
                WHERE NULLIF(l ->> 'product_id', '') IS NOT NULL)
         ORDER BY s.product_id
           FOR UPDATE;
    END IF;

    -- [20261031b] Per-financial-year GST series (CGST Rule 46(b): <= 16 characters).
    v_doc_type := 'invoice' || COALESCE(':' || p_device_id, '');
    v_fy       := erp_financial_year_label(v_invoice_date);
    v_period   := CASE WHEN v_legacy_number THEN to_char(v_invoice_date, 'YYYYMMDD')
                       ELSE 'FY' || v_fy END;

    IF p_invoice_number IS NOT NULL THEN
        v_invoice_number := p_invoice_number;
        PERFORM erp_reserve_document_number(
            p_seller_id, v_doc_type, v_period,
            COALESCE(NULLIF(regexp_replace(p_invoice_number, '^.*[^0-9]', ''), '')::BIGINT, 0));
    ELSE
        v_invoice_number := erp_next_gst_number(p_seller_id, 'invoice', 'INV', v_fy, 6);
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id, source_order_id,
        invoice_date, due_date, status, payment_terms, notes,
        supply_segment, place_of_supply, payment_method,
        device_id, created_offline_at, created_by,
        buyer_name, buyer_gstin, billing_address,
        subtotal, taxable_amount, discount_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_invoice_number, p_invoice_type, p_customer_id, p_supplier_id, p_source_order_id,
        v_invoice_date, p_due_date, 'draft', p_payment_terms, p_notes,
        v_segment, v_pos, p_payment_method,
        p_device_id, p_created_offline_at, p_created_by,
        v_cust_name, NULLIF(UPPER(TRIM(COALESCE(v_cust_gstin, ''))), ''), v_cust_address,
        0, 0, 0, 0, 0, 0)
    RETURNING id INTO v_invoice_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;

        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;
        v_is_service := v_product_id IS NULL;

        IF v_is_service THEN
            v_label := NULLIF(TRIM(COALESCE(v_elem ->> 'description', '')), '');
            IF v_label IS NULL THEN
                RAISE EXCEPTION
                    'Line %: a line with no product_id must carry a description', v_sort
                    USING ERRCODE = '22023';
            END IF;

            v_hsn  := NULLIF(TRIM(COALESCE(v_elem ->> 'hsn_code', '')), '');
            v_unit := NULLIF(TRIM(COALESCE(v_elem ->> 'unit', '')), '');
            -- A service is quoted at whatever the caller says; there is no shelf price.
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN, FALSE);
            v_service_count := v_service_count + 1;
        ELSE
            SELECT * INTO v_product FROM products
             WHERE id = v_product_id AND seller_id = p_seller_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Line %: product % does not belong to this seller',
                    v_sort, v_product_id USING ERRCODE = 'P0002';
            END IF;

            v_label := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'description', '')), ''),
                                v_product.name);
            v_hsn   := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'hsn_code', '')), ''),
                                v_product.hsn_code);
            v_unit  := COALESCE(NULLIF(TRIM(COALESCE(v_elem ->> 'unit', '')), ''),
                                v_product.unit);
            -- Line override first (an operator may quote ex-tax for a B2B buyer), then
            -- the product's own flag.
            v_inclusive := COALESCE((v_elem ->> 'tax_inclusive')::BOOLEAN,
                                    v_product.tax_inclusive, FALSE);
        END IF;

        v_qty      := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        v_price    := COALESCE(NULLIF(v_elem ->> 'unit_price', '')::NUMERIC,
                               CASE WHEN v_is_service THEN NULL ELSE v_product.price END, 0);
        v_disc_pct := COALESCE(NULLIF(v_elem ->> 'discount_percentage', '')::NUMERIC, 0);
        IF v_disc_pct < 0 OR v_disc_pct > 100 THEN
            RAISE EXCEPTION 'Line %: discount_percentage must be between 0 and 100, got %',
                v_sort, v_disc_pct USING ERRCODE = '22023';
        END IF;

        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line % (%): quantity must be greater than 0', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;
        IF v_price < 0 THEN
            RAISE EXCEPTION 'Line % (%): unit_price cannot be negative', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;

        -- Rate resolution.
        IF NOT v_tax_applicable THEN
            -- Unregistered seller: zero-rated regardless of what the catalogue says, and
            -- an inclusive price simply IS the taxable value.
            v_rate := 0;
            v_rate_source := 'manual';
            v_inclusive := FALSE;
        ELSIF NULLIF(v_elem ->> 'tax_rate', '') IS NOT NULL THEN
            v_rate := (v_elem ->> 'tax_rate')::NUMERIC;
            v_rate_source := COALESCE(NULLIF(v_elem ->> 'tax_rate_source', ''), 'manual');
        ELSIF NOT v_is_service AND v_product.tax_rate IS NOT NULL THEN
            v_rate := v_product.tax_rate;
            v_rate_source := 'product';
        ELSIF v_is_service THEN
            RAISE EXCEPTION
                'Line % (%): a service line must carry an explicit tax_rate; there is no '
                'product to read one from.', v_sort, v_label
                USING ERRCODE = '22023';
        ELSE
            -- Registered seller, product with no rate. Refused rather than assumed: a 0
            -- that should have been 18 is indistinguishable from a genuinely exempt line
            -- once the invoice is issued. Set the rate to 0 explicitly for exempt goods.
            RAISE EXCEPTION
                'Line % (%): no GST rate on this product. Set products.tax_rate — use 0 '
                'for an exempt or nil-rated item.', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;

        IF v_rate < 0 THEN
            RAISE EXCEPTION 'Line % (%): tax_rate cannot be negative', v_sort, v_label
                USING ERRCODE = '22023';
        END IF;
        IF v_tax_applicable AND NOT erp_is_gst_rate(v_rate) THEN
            RAISE EXCEPTION 'Line % (%): % is not a GST rate (0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40)',
                v_sort, v_label, v_rate USING ERRCODE = '22023';
        END IF;

        -- Money. `v_net` is the amount after discount; whether it already contains tax is
        -- what v_inclusive decides.
        v_gross    := ROUND(v_qty * v_price, 2);
        v_disc_amt := ROUND(v_gross * v_disc_pct / 100.0, 2);
        v_net      := v_gross - v_disc_amt;

        IF v_inclusive AND v_rate > 0 THEN
            -- Back-calculate. tax by subtraction, so taxable + tax equals the quoted
            -- price exactly and the customer is charged the shelf figure to the paisa.
            v_taxable := ROUND(v_net * 100.0 / (100.0 + v_rate), 2);
            v_tax     := v_net - v_taxable;
            v_incl_count := v_incl_count + 1;
        ELSE
            v_taxable := v_net;
            v_tax     := ROUND(v_taxable * v_rate / 100.0, 2);
        END IF;

        IF v_interstate THEN
            v_igst := v_tax; v_cgst := 0; v_sgst := 0;
        ELSE
            -- Halve, then give the odd paisa to CGST so cgst + sgst = tax exactly.
            v_sgst := ROUND(v_tax / 2.0, 2);
            v_cgst := v_tax - v_sgst;
            v_igst := 0;
        END IF;

        v_line_total := v_taxable + v_tax;

        INSERT INTO invoice_items (
            invoice_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount,
            cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount,
            total_amount, sort_order, tax_rate_source, price_includes_tax,
            scheme_id, scheme_role)
        VALUES (
            v_invoice_id, v_product_id, v_label, v_hsn, v_unit,
            v_qty, v_price, v_disc_pct, v_disc_amt,
            v_taxable, v_rate, v_tax,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_cgst,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_sgst,
            CASE WHEN v_interstate THEN v_rate ELSE 0 END, v_igst,
            v_line_total, v_sort, v_rate_source, v_inclusive,
            -- [20261225] Trade schemes: the offer this line belongs to (guarded by
            -- trg_guard_invoice_item_scheme).
            NULLIF(v_elem ->> 'scheme_id', '')::UUID,
            CASE WHEN NULLIF(v_elem ->> 'scheme_id', '') IS NULL THEN NULL
                 ELSE COALESCE(NULLIF(v_elem ->> 'scheme_role', ''), 'qualifying') END);

        -- subtotal accumulates the TAXABLE value, not the inclusive gross. Mixing the two
        -- would make the header's subtotal + tax disagree with its own total on any
        -- inclusive line.
        v_sum_gross   := v_sum_gross   + v_taxable;
        v_sum_disc    := v_sum_disc    + v_disc_amt;
        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst    + v_cgst;
        v_sum_sgst    := v_sum_sgst    + v_sgst;
        v_sum_igst    := v_sum_igst    + v_igst;
        v_line_count  := v_line_count + 1;

        IF v_apply_stock AND p_invoice_type = 'sales' AND NOT v_is_service THEN
            SELECT quantity, quantity - COALESCE(reserved_quantity, 0)
              INTO v_on_hand, v_available
              FROM inventory_stock
             WHERE seller_id = p_seller_id AND product_id = v_product_id
               AND warehouse_id = v_warehouse
             FOR UPDATE;

            v_shortfall := v_qty - COALESCE(v_available, 0);

            IF v_shortfall > 0 THEN
                IF NOT v_is_offline THEN
                    -- Say how much is FREE to sell. On-hand alone read "only 50 in stock,
                    -- invoice needs 50" when 3 of the 50 were held for confirmed orders.
                    IF COALESCE(v_on_hand, 0) > COALESCE(v_available, 0) THEN
                        RAISE EXCEPTION 'Line % (%): only % free to sell (% in stock, % held for confirmed orders), invoice needs %',
                            v_sort, v_label, GREATEST(COALESCE(v_available, 0), 0), COALESCE(v_on_hand, 0),
                            COALESCE(v_on_hand, 0) - COALESCE(v_available, 0), v_qty
                            USING ERRCODE = '23514';
                    END IF;
                    RAISE EXCEPTION 'Line % (%): only % in stock, invoice needs %',
                        v_sort, v_label, COALESCE(v_on_hand, 0), v_qty
                        USING ERRCODE = '23514';
                END IF;

                -- 'in', NOT 'adjustment': erp_apply_stock_movement treats every type
                -- except 'in' as outbound, so 'adjustment' would subtract the shortfall
                -- and then raise 23514. reference_type is what marks this a variance.
                PERFORM erp_apply_stock_movement(
                    p_seller_id, v_product_id, v_warehouse, 'in', v_shortfall,
                    NULL, 'offline_invoice_adjustment', v_invoice_id, NULL, NULL,
                    format('Auto-adjustment: invoice %s raised offline for %s %s, only %s on hand',
                           v_invoice_number, v_qty, COALESCE(v_unit,'units'),
                           COALESCE(v_on_hand, 0)),
                    p_created_by, 0);

                v_adjustments := v_adjustments || jsonb_build_object(
                    'product_id', v_product_id,
                    'product_name', v_label,
                    'shortfall', v_shortfall,
                    'on_hand_before', COALESCE(v_on_hand, 0));
            END IF;

            PERFORM erp_apply_stock_movement(
                p_seller_id, v_product_id, v_warehouse, 'out', v_qty,
                NULL, 'invoice', v_invoice_id, NULL, NULL,
                'Sold on invoice ' || v_invoice_number, p_created_by, 0);
        END IF;
    END LOOP;

    v_grand     := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst;
    v_rounded   := ROUND(v_grand, 0);
    v_round_off := v_rounded - v_grand;

    UPDATE invoices
       SET subtotal        = v_sum_gross,
           taxable_amount  = v_sum_taxable,
           discount_amount = v_sum_disc,
           cgst_amount     = v_sum_cgst,
           sgst_amount     = v_sum_sgst,
           igst_amount     = v_sum_igst,
           tax_amount      = v_sum_cgst + v_sum_sgst + v_sum_igst,
           round_off       = v_round_off,
           total_amount    = v_rounded,
           status          = CASE WHEN p_invoice_type = 'purchase' THEN 'draft' ELSE 'sent' END,
           updated_at      = NOW()
     WHERE id = v_invoice_id AND seller_id = p_seller_id;

    IF COALESCE(p_amount_paid, 0) > 0 THEN
        PERFORM erp_record_payment(
            p_seller_id, v_invoice_id, LEAST(p_amount_paid, v_rounded), p_payment_method,
            v_invoice_date, NULL, 'Collected with invoice ' || v_invoice_number,
            p_created_by,
            CASE WHEN p_request_id IS NULL THEN NULL ELSE p_request_id || ':payment' END);
    END IF;

    SELECT status INTO v_status FROM invoices WHERE id = v_invoice_id;

    v_result := jsonb_build_object(
        'invoice_id',        v_invoice_id,
        'invoice_number',    v_invoice_number,
        'invoice_type',      p_invoice_type,
        'supply_segment',    v_segment,
        'place_of_supply',   v_pos,
        'seller_state_code', v_seller_state,
        -- FALSE means the seller is unregistered: no GST was charged and the document is
        -- a bill of supply, not a tax invoice.
        'tax_applicable',    v_tax_applicable,
        'is_interstate',     v_interstate,
        'line_count',        v_line_count,
        'service_line_count', v_service_count,
        'tax_inclusive_line_count', v_incl_count,
        'taxable_amount',    v_sum_taxable,
        'cgst_amount',       v_sum_cgst,
        'sgst_amount',       v_sum_sgst,
        'igst_amount',       v_sum_igst,
        'round_off',         v_round_off,
        'total_amount',      v_rounded,
        'status',            v_status,
        'stock_applied',     v_apply_stock AND p_invoice_type = 'sales',
        'warehouse_id',      v_warehouse,
        'stock_adjustments', v_adjustments,
        'created_offline',   v_is_offline);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_invoice', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$function$;


-- -----------------------------------------------------------------------------
-- 6. Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_scheme_applies_to(uuid, uuid)',
        'erp_scheme_bill_count(uuid, uuid)',
        'erp_guard_invoice_item_scheme()'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_customer_schemes(uuid, uuid, date)',
        'erp_save_scheme(uuid, jsonb, jsonb, jsonb, uuid, text)',
        'erp_set_scheme_status(uuid, uuid, text)',
        'erp_delete_scheme(uuid, uuid)',
        'erp_scheme_usage(uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
