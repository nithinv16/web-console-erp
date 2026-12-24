-- Private price lists (customer-specific rates and quantity slabs).
--
-- A seller publishes a price list for everyone, for named customers or for customer
-- groups (customers.tags). Each line gives a product a price from a minimum quantity,
-- so one list can carry a normal rate and case / bulk slabs. Prices are on the same
-- basis as the product's own price (products.tax_inclusive), like the catalogue.
--
-- WHICH PRICE APPLIES (one rule, used by the ERP screens and the order trigger;
-- lib/services/price-lists/resolve.ts mirrors it):
--   1. Only active lists whose dates cover the business day (Asia/Kolkata).
--   2. Audience rank: the customer's own list (1) beats a list for one of the
--      customer's groups (2), which beats a list for everyone (3), which beats the
--      catalogue price (products.price).
--   3. Within the best rank that has a line the quantity reaches, the largest
--      reached minimum quantity wins; if two lists tie, the lower price wins.
-- A slab the quantity does not reach is ignored, so the next rank (or the
-- catalogue price) applies below it.
--
-- SCOPE: the rates apply on the seller's own documents (invoices, POS, sales orders,
-- quotations) through erp_customer_prices(). The retailer app is unchanged: it still
-- shows and orders at the catalogue price. Retailers never read these tables (RLS is
-- owner-only).
--
-- APP ORDERS: a BEFORE INSERT trigger on orders refuses an app order placed by the buyer
-- whose line price is below every price the seller has published for that buyer at that
-- quantity (the catalogue price and any price-list rate), so a tampered cart cannot buy
-- below the seller's prices. The catalogue price the app sends is always accepted.
-- Variant lines are checked against the variant's price; products whose price is a
-- placeholder (price_review_required) and custom lines are not checked. A buyer is
-- matched to the seller's customer by retailer_profile_id, or by the OTP-verified phone
-- when the shop was added by hand.
--
-- Issued quotations, orders and invoices keep the price they were made with:
-- nothing here rewrites existing documents.
--
-- Depends on: 20260901000000 (erp_assert_seller_owner, erp_operation_log),
-- 20261031000000 (erp_lookup_operation, erp_require_same_seller),
-- 20261031000001 (erp_normalize_phone).

BEGIN;

ALTER TABLE customers ADD COLUMN IF NOT EXISTS tags TEXT[];
ALTER TABLE customers ADD COLUMN IF NOT EXISTS retailer_profile_id UUID;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seller_price_lists (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id     UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    description   TEXT,
    audience      TEXT NOT NULL DEFAULT 'customers' CHECK (audience IN ('everyone', 'customers')),
    status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
    valid_from    DATE,
    valid_to      DATE,
    published_at  TIMESTAMPTZ,
    published_by  UUID,
    archived_at   TIMESTAMPTZ,
    created_by    UUID,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT seller_price_lists_dates CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_price_lists_name
    ON seller_price_lists (seller_id, lower(btrim(name))) WHERE status <> 'archived';
CREATE INDEX IF NOT EXISTS idx_seller_price_lists_active
    ON seller_price_lists (seller_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS seller_price_list_items (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    price_list_id  UUID NOT NULL REFERENCES seller_price_lists(id) ON DELETE CASCADE,
    seller_id      UUID NOT NULL,
    product_id     UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    min_quantity   NUMERIC(14,3) NOT NULL DEFAULT 1 CHECK (min_quantity > 0),
    price          NUMERIC(14,2) NOT NULL CHECK (price >= 0),
    sort_order     INT NOT NULL DEFAULT 0,
    CONSTRAINT seller_price_list_items_unique UNIQUE (price_list_id, product_id, min_quantity)
);
CREATE INDEX IF NOT EXISTS idx_seller_price_list_items_product
    ON seller_price_list_items (seller_id, product_id);

-- One row per named customer or per group (a customers.tags value).
CREATE TABLE IF NOT EXISTS seller_price_list_members (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    price_list_id  UUID NOT NULL REFERENCES seller_price_lists(id) ON DELETE CASCADE,
    seller_id      UUID NOT NULL,
    customer_id    UUID REFERENCES customers(id) ON DELETE CASCADE,
    customer_tag   TEXT,
    CONSTRAINT seller_price_list_members_one_kind CHECK ((customer_id IS NULL) <> (customer_tag IS NULL)),
    CONSTRAINT seller_price_list_members_tag CHECK (customer_tag IS NULL OR length(btrim(customer_tag)) BETWEEN 1 AND 60)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_price_list_members_customer
    ON seller_price_list_members (price_list_id, customer_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seller_price_list_members_tag
    ON seller_price_list_members (price_list_id, lower(btrim(customer_tag))) WHERE customer_tag IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_seller_price_list_members_customer
    ON seller_price_list_members (customer_id) WHERE customer_id IS NOT NULL;

-- Owner-only reads; every write goes through the commands below.
DO $$
DECLARE v_t TEXT;
BEGIN
    FOREACH v_t IN ARRAY ARRAY['seller_price_lists', 'seller_price_list_items', 'seller_price_list_members'] LOOP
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

-- -----------------------------------------------------------------------------
-- 2. Price resolution
-- -----------------------------------------------------------------------------

-- The seller's customer row for an app buyer: linked by profile, else (a shop the
-- seller added by hand that has not ordered yet) by the buyer's verified phone.
CREATE OR REPLACE FUNCTION erp_buyer_customer_id(p_seller_id UUID, p_buyer_id UUID)
RETURNS UUID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_id UUID;
    v_phone TEXT;
BEGIN
    IF p_seller_id IS NULL OR p_buyer_id IS NULL THEN RETURN NULL; END IF;
    SELECT c.id INTO v_id FROM customers c
     WHERE c.seller_id = p_seller_id AND c.retailer_profile_id = p_buyer_id
       AND COALESCE(c.status, 'active') <> 'blocked'
     ORDER BY c.created_at LIMIT 1;
    IF v_id IS NOT NULL THEN RETURN v_id; END IF;
    SELECT erp_normalize_phone(p.phone_number) INTO v_phone FROM profiles p WHERE p.id = p_buyer_id;
    IF v_phone IS NULL OR length(v_phone) < 10 THEN RETURN NULL; END IF;
    SELECT c.id INTO v_id FROM customers c
     WHERE c.seller_id = p_seller_id AND c.retailer_profile_id IS NULL
       AND COALESCE(c.status, 'active') <> 'blocked'
       AND erp_normalize_phone(c.phone_number) = v_phone
     ORDER BY c.created_at LIMIT 1;
    RETURN v_id;
END;
$$;

-- Every price-list line that could apply to this customer (NULL = no customer, so
-- only lists for everyone) on this day, with its audience rank. Internal.
CREATE OR REPLACE FUNCTION erp_price_list_candidates(
    p_seller_id UUID, p_customer_id UUID, p_product_ids UUID[], p_on DATE)
RETURNS TABLE (product_id UUID, rank INT, price_list_id UUID, list_name TEXT,
               min_quantity NUMERIC, price NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_tags TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF p_customer_id IS NOT NULL THEN
        SELECT COALESCE(array_agg(DISTINCT lower(btrim(t))), ARRAY[]::TEXT[]) INTO v_tags
          FROM customers c, unnest(COALESCE(c.tags, ARRAY[]::TEXT[])) t
         WHERE c.id = p_customer_id AND c.seller_id = p_seller_id AND btrim(t) <> '';
    END IF;
    RETURN QUERY
    SELECT i.product_id, a.rank, l.id, l.name, i.min_quantity, i.price
      FROM seller_price_lists l
      JOIN LATERAL (
            SELECT CASE
                     WHEN l.audience = 'everyone' THEN 3
                     WHEN p_customer_id IS NULL THEN NULL
                     ELSE (SELECT min(CASE WHEN m.customer_id = p_customer_id THEN 1 ELSE 2 END)
                             FROM seller_price_list_members m
                            WHERE m.price_list_id = l.id
                              AND (m.customer_id = p_customer_id
                                   OR (m.customer_tag IS NOT NULL AND lower(btrim(m.customer_tag)) = ANY (v_tags))))
                   END AS rank) a ON a.rank IS NOT NULL
      JOIN seller_price_list_items i ON i.price_list_id = l.id
     WHERE l.seller_id = p_seller_id
       AND l.status = 'active'
       AND (l.valid_from IS NULL OR l.valid_from <= p_on)
       AND (l.valid_to IS NULL OR l.valid_to >= p_on)
       AND (p_product_ids IS NULL OR i.product_id = ANY (p_product_ids));
END;
$$;

-- The unit price for one product line. source: customer | group | everyone | catalogue.
CREATE OR REPLACE FUNCTION erp_effective_price(
    p_seller_id UUID, p_customer_id UUID, p_product_id UUID, p_quantity NUMERIC, p_on DATE DEFAULT NULL)
RETURNS TABLE (unit_price NUMERIC, price_list_id UUID, list_name TEXT, source TEXT, min_quantity NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_on DATE := COALESCE(p_on, (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE);
    v_qty NUMERIC := COALESCE(p_quantity, 1);
BEGIN
    RETURN QUERY
    SELECT c.price, c.price_list_id, c.list_name,
           CASE c.rank WHEN 1 THEN 'customer' WHEN 2 THEN 'group' ELSE 'everyone' END,
           c.min_quantity
      FROM erp_price_list_candidates(p_seller_id, p_customer_id, ARRAY[p_product_id], v_on) c
     WHERE c.min_quantity <= v_qty
     ORDER BY c.rank, c.min_quantity DESC, c.price, c.price_list_id
     LIMIT 1;
    IF NOT FOUND THEN
        RETURN QUERY
        SELECT p.price::NUMERIC, NULL::UUID, NULL::TEXT, 'catalogue'::TEXT, NULL::NUMERIC
          FROM products p WHERE p.id = p_product_id AND p.seller_id = p_seller_id;
    END IF;
END;
$$;

-- Seller screens: every line that could apply to this customer (or to a walk-in
-- buyer when p_customer_id is NULL). The client picks by quantity with the same rule.
CREATE OR REPLACE FUNCTION erp_customer_prices(
    p_seller_id UUID, p_customer_id UUID DEFAULT NULL, p_product_ids UUID[] DEFAULT NULL, p_on DATE DEFAULT NULL)
RETURNS TABLE (product_id UUID, rank INT, price_list_id UUID, list_name TEXT,
               min_quantity NUMERIC, price NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');
    RETURN QUERY SELECT * FROM erp_price_list_candidates(
        p_seller_id, p_customer_id, p_product_ids, COALESCE(p_on, CURRENT_DATE));
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Commands
-- -----------------------------------------------------------------------------

-- Create or replace a list with all its lines and members in one transaction.
-- p_items:   [{"product_id": uuid, "price": n, "min_quantity": n (default 1)}, ...]
-- p_members: [{"customer_id": uuid} | {"tag": "Ranni area"}, ...]  (empty for everyone)
-- Every row is validated before anything is written; an error names the row.
CREATE OR REPLACE FUNCTION erp_save_price_list(
    p_seller_id      UUID,
    p_name           TEXT,
    p_items          JSONB,
    p_members        JSONB   DEFAULT '[]'::JSONB,
    p_price_list_id  UUID    DEFAULT NULL,
    p_audience       TEXT    DEFAULT 'customers',
    p_description    TEXT    DEFAULT NULL,
    p_valid_from     DATE    DEFAULT NULL,
    p_valid_to       DATE    DEFAULT NULL,
    p_request_id     TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_id UUID := p_price_list_id;
    v_status TEXT;
    v_item JSONB;
    v_member JSONB;
    v_n INT := 0;
    v_pid UUID;
    v_qty NUMERIC;
    v_price NUMERIC;
    v_cid UUID;
    v_tag TEXT;
    v_owner UUID;
    v_seen TEXT[] := ARRAY[]::TEXT[];
    v_key TEXT;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'save_price_list', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    IF p_name IS NULL OR length(btrim(p_name)) = 0 THEN
        RAISE EXCEPTION 'Give the price list a name' USING ERRCODE = '22023';
    END IF;
    IF length(btrim(p_name)) > 120 THEN
        RAISE EXCEPTION 'The name is too long (120 characters at most)' USING ERRCODE = '22023';
    END IF;
    IF p_audience NOT IN ('everyone', 'customers') THEN
        RAISE EXCEPTION 'Audience must be everyone or customers' USING ERRCODE = '22023';
    END IF;
    IF p_valid_from IS NOT NULL AND p_valid_to IS NOT NULL AND p_valid_to < p_valid_from THEN
        RAISE EXCEPTION 'The end date is before the start date' USING ERRCODE = '22023';
    END IF;
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
        RAISE EXCEPTION 'Items must be a list' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_items) > 20000 THEN
        RAISE EXCEPTION 'A price list can have at most 20000 lines' USING ERRCODE = '22023';
    END IF;
    IF p_members IS NULL THEN p_members := '[]'::JSONB; END IF;
    IF jsonb_typeof(p_members) <> 'array' THEN
        RAISE EXCEPTION 'Members must be a list' USING ERRCODE = '22023';
    END IF;
    IF p_audience = 'everyone' AND jsonb_array_length(p_members) > 0 THEN
        RAISE EXCEPTION 'A list for everyone has no customers or groups; choose "Selected customers"' USING ERRCODE = '22023';
    END IF;

    -- Validate every line first.
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        v_n := v_n + 1;
        BEGIN
            v_pid := NULLIF(v_item->>'product_id', '')::UUID;
            v_price := (v_item->>'price')::NUMERIC;
            v_qty := COALESCE(NULLIF(v_item->>'min_quantity', '')::NUMERIC, 1);
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Line %: product, price or quantity is not valid', v_n USING ERRCODE = '22023';
        END;
        IF v_pid IS NULL THEN
            RAISE EXCEPTION 'Line %: choose a product', v_n USING ERRCODE = '22023';
        END IF;
        SELECT seller_id INTO v_owner FROM products WHERE id = v_pid;
        IF NOT FOUND OR v_owner IS DISTINCT FROM p_seller_id THEN
            RAISE EXCEPTION 'Line %: product % is not one of your products', v_n, v_pid USING ERRCODE = '23503';
        END IF;
        IF v_price IS NULL OR v_price < 0 OR v_price <> round(v_price, 2) THEN
            RAISE EXCEPTION 'Line %: the price must be zero or more, in rupees and paise', v_n USING ERRCODE = '22023';
        END IF;
        IF v_qty <= 0 OR v_qty <> round(v_qty, 3) OR v_qty > 1000000 THEN
            RAISE EXCEPTION 'Line %: the minimum quantity must be more than zero', v_n USING ERRCODE = '22023';
        END IF;
        v_key := v_pid::TEXT || '@' || v_qty::TEXT;
        IF v_key = ANY (v_seen) THEN
            RAISE EXCEPTION 'Line %: this product already has a price from quantity %', v_n, v_qty USING ERRCODE = '23505';
        END IF;
        v_seen := v_seen || v_key;
    END LOOP;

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
            IF length(v_tag) > 60 THEN
                RAISE EXCEPTION 'Member %: the group name is too long', v_n USING ERRCODE = '22023';
            END IF;
            v_key := 't:' || lower(v_tag);
        END IF;
        IF v_key = ANY (v_seen) THEN
            RAISE EXCEPTION 'Member %: listed twice', v_n USING ERRCODE = '23505';
        END IF;
        v_seen := v_seen || v_key;
    END LOOP;

    IF v_id IS NULL THEN
        INSERT INTO seller_price_lists (seller_id, name, description, audience, valid_from, valid_to, created_by)
        VALUES (p_seller_id, btrim(p_name), NULLIF(btrim(COALESCE(p_description, '')), ''), p_audience,
                p_valid_from, p_valid_to, auth.uid())
        RETURNING id, status INTO v_id, v_status;
    ELSE
        SELECT status INTO v_status FROM seller_price_lists
         WHERE id = v_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Price list % not found', v_id USING ERRCODE = 'P0002'; END IF;
        IF v_status = 'archived' THEN
            RAISE EXCEPTION 'This price list is archived. Restore it or make a copy to edit it' USING ERRCODE = '42501';
        END IF;
        UPDATE seller_price_lists SET name = btrim(p_name),
               description = NULLIF(btrim(COALESCE(p_description, '')), ''),
               audience = p_audience, valid_from = p_valid_from, valid_to = p_valid_to, updated_at = NOW()
         WHERE id = v_id;
        DELETE FROM seller_price_list_items WHERE price_list_id = v_id;
        DELETE FROM seller_price_list_members WHERE price_list_id = v_id;
    END IF;
    IF v_status = 'active' AND jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'An active price list needs at least one product' USING ERRCODE = '22023';
    END IF;
    IF v_status = 'active' AND p_audience = 'customers' AND jsonb_array_length(p_members) = 0 THEN
        RAISE EXCEPTION 'An active price list needs at least one customer or group' USING ERRCODE = '22023';
    END IF;

    INSERT INTO seller_price_list_items (price_list_id, seller_id, product_id, min_quantity, price, sort_order)
    SELECT v_id, p_seller_id, (e.value->>'product_id')::UUID,
           COALESCE(NULLIF(e.value->>'min_quantity', '')::NUMERIC, 1), (e.value->>'price')::NUMERIC,
           e.ordinality::INT
      FROM jsonb_array_elements(p_items) WITH ORDINALITY e;
    INSERT INTO seller_price_list_members (price_list_id, seller_id, customer_id, customer_tag)
    SELECT v_id, p_seller_id, NULLIF(e.value->>'customer_id', '')::UUID,
           NULLIF(btrim(COALESCE(e.value->>'tag', '')), '')
      FROM jsonb_array_elements(p_members) e;

    v_result := jsonb_build_object('price_list_id', v_id, 'status', v_status,
                                   'item_count', jsonb_array_length(p_items),
                                   'member_count', jsonb_array_length(p_members));
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'save_price_list', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
EXCEPTION WHEN unique_violation THEN
    IF SQLERRM LIKE '%uq_seller_price_lists_name%' THEN
        RAISE EXCEPTION 'You already have a price list called "%"', btrim(p_name) USING ERRCODE = '23505';
    END IF;
    RAISE;
END;
$$;

-- Publish (active), unpublish (draft), archive or restore (archived -> draft).
CREATE OR REPLACE FUNCTION erp_set_price_list_status(p_seller_id UUID, p_price_list_id UUID, p_status TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_list seller_price_lists%ROWTYPE;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_status NOT IN ('draft', 'active', 'archived') THEN
        RAISE EXCEPTION 'Status must be draft, active or archived' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_list FROM seller_price_lists
     WHERE id = p_price_list_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Price list % not found', p_price_list_id USING ERRCODE = 'P0002'; END IF;
    IF v_list.status = p_status THEN
        RETURN jsonb_build_object('price_list_id', v_list.id, 'status', v_list.status, 'unchanged', TRUE);
    END IF;
    IF p_status = 'active' THEN
        IF v_list.status = 'archived' THEN
            RAISE EXCEPTION 'Restore the archived list before publishing it' USING ERRCODE = '42501';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM seller_price_list_items WHERE price_list_id = v_list.id) THEN
            RAISE EXCEPTION 'Add at least one product before publishing' USING ERRCODE = '22023';
        END IF;
        IF v_list.audience = 'customers'
           AND NOT EXISTS (SELECT 1 FROM seller_price_list_members WHERE price_list_id = v_list.id) THEN
            RAISE EXCEPTION 'Choose at least one customer or group before publishing' USING ERRCODE = '22023';
        END IF;
        UPDATE seller_price_lists SET status = 'active', published_at = NOW(), published_by = auth.uid(),
               archived_at = NULL, updated_at = NOW()
         WHERE id = v_list.id;
    ELSIF p_status = 'archived' THEN
        UPDATE seller_price_lists SET status = 'archived', archived_at = NOW(), updated_at = NOW()
         WHERE id = v_list.id;
    ELSE
        -- draft: unpublish an active list, or restore an archived one (its name must be free).
        IF v_list.status = 'archived' AND EXISTS (
            SELECT 1 FROM seller_price_lists o WHERE o.seller_id = p_seller_id AND o.id <> v_list.id
               AND o.status <> 'archived' AND lower(btrim(o.name)) = lower(btrim(v_list.name))) THEN
            RAISE EXCEPTION 'Another price list is already called "%". Rename one first', v_list.name USING ERRCODE = '23505';
        END IF;
        UPDATE seller_price_lists SET status = 'draft', archived_at = NULL, updated_at = NOW()
         WHERE id = v_list.id;
    END IF;
    RETURN jsonb_build_object('price_list_id', v_list.id, 'status', p_status);
END;
$$;

-- Delete a list that is not in use (draft or archived). Nothing references a list:
-- documents keep their own prices.
CREATE OR REPLACE FUNCTION erp_delete_price_list(p_seller_id UUID, p_price_list_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_status TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT status INTO v_status FROM seller_price_lists
     WHERE id = p_price_list_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Price list % not found', p_price_list_id USING ERRCODE = 'P0002'; END IF;
    IF v_status = 'active' THEN
        RAISE EXCEPTION 'Unpublish or archive the list before deleting it' USING ERRCODE = '42501';
    END IF;
    DELETE FROM seller_price_lists WHERE id = p_price_list_id;
    RETURN jsonb_build_object('price_list_id', p_price_list_id, 'deleted', TRUE);
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. App orders cannot go below the seller's published prices
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_orders_enforce_prices()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_customer UUID;
    v_item JSONB;
    v_pid UUID;
    v_qty NUMERIC;
    v_client NUMERIC;
    v_product JSONB;
    v_due NUMERIC;
BEGIN
    -- Only orders a buyer places for themselves. Sellers, admins (service role) and
    -- the delivery system are not restricted here.
    IF v_uid IS NULL OR NEW.seller_id IS NULL OR v_uid = NEW.seller_id
       OR v_uid IS DISTINCT FROM COALESCE(NEW.user_id, NEW.retailer_id) THEN
        RETURN NEW;
    END IF;
    IF NEW.items IS NULL OR jsonb_typeof(NEW.items) <> 'array' THEN RETURN NEW; END IF;
    v_customer := erp_buyer_customer_id(NEW.seller_id, v_uid);
    FOR v_item IN SELECT * FROM jsonb_array_elements(NEW.items) LOOP
        CONTINUE WHEN jsonb_typeof(v_item) <> 'object';
        CONTINUE WHEN COALESCE(v_item->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
        v_pid := (v_item->>'product_id')::UUID;
        SELECT to_jsonb(p) INTO v_product FROM products p WHERE p.id = v_pid;
        CONTINUE WHEN v_product IS NULL OR (v_product->>'seller_id')::UUID IS DISTINCT FROM NEW.seller_id;
        CONTINUE WHEN COALESCE((v_product->>'price_review_required')::BOOLEAN, FALSE);
        BEGIN
            v_client := (v_item->>'price')::NUMERIC;
            v_qty := COALESCE((v_item->>'quantity')::NUMERIC, 1);
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'PRICE_INVALID: the price of % is not a number', COALESCE(v_product->>'name', 'an item')
                USING ERRCODE = 'check_violation';
        END;
        v_due := NULL;
        IF NULLIF(v_item->>'variant_id', '') IS NOT NULL THEN
            -- A variant line is due at the variant's own price (price lists are per product).
            CONTINUE WHEN to_regclass('public.product_variants') IS NULL
                       OR COALESCE(v_item->>'variant_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
            EXECUTE 'SELECT COALESCE(v.price, $2) FROM public.product_variants v WHERE v.id = $1 AND v.product_id = $3'
               INTO v_due USING (v_item->>'variant_id')::UUID, (v_product->>'price')::NUMERIC, v_pid;
        ELSE
            -- The lowest price the seller has published for this buyer and quantity: the
            -- app sends the catalogue price, a price-list rate may be lower or higher.
            SELECT LEAST(e.unit_price, (v_product->>'price')::NUMERIC) INTO v_due
              FROM erp_effective_price(NEW.seller_id, v_customer, v_pid, v_qty) e;
        END IF;
        IF v_due IS NOT NULL AND (v_client IS NULL OR v_client < v_due - 0.005) THEN
            RAISE EXCEPTION 'PRICE_CHANGED: the price of % is Rs %. Refresh your cart and try again.',
                COALESCE(v_product->>'name', 'an item'), to_char(v_due, 'FM999999990.00')
                USING ERRCODE = 'check_violation';
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_enforce_prices ON orders;
CREATE TRIGGER trg_orders_enforce_prices BEFORE INSERT ON orders
    FOR EACH ROW EXECUTE FUNCTION erp_orders_enforce_prices();

-- -----------------------------------------------------------------------------
-- 5. Privileges
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_buyer_customer_id(uuid, uuid)',
        'erp_price_list_candidates(uuid, uuid, uuid[], date)',
        'erp_effective_price(uuid, uuid, uuid, numeric, date)',
        'erp_orders_enforce_prices()'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_customer_prices(uuid, uuid, uuid[], date)',
        'erp_save_price_list(uuid, text, jsonb, jsonb, uuid, text, text, date, date, text)',
        'erp_set_price_list_status(uuid, uuid, text)',
        'erp_delete_price_list(uuid, uuid)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
