-- Field reps, step 2 of F10: orders and collections from the rep app.
--
--   erp_rep_catalogue    products for one shop on the rep's route, priced the way the
--                        server will price them (that shop's price lists and quantity
--                        slabs), with stock on hand and the shop's offers (for reference).
--   erp_rep_place_order  a sales order for a shop on the rep's route today. The rep sends
--                        products and quantities only: rates come from the price lists
--                        (no rep discounts, no typed prices, no free-text lines). It is
--                        confirmed with the normal credit check; when credit blocks it,
--                        the rep can hold it for the office instead (a draft with the
--                        reason). Booked value is kept on the order.
--   erp_rep_collect      a receipt (the F08 erp_record_receipt: oldest bill first),
--                        credited to the rep who collected it, for at most what the shop
--                        owes. Cash, UPI or cheque.
--
-- Both run the existing owner commands. erp_assert_seller_owner accepts an active member
-- of the seller's team only while a rep wrapper has erp.rep_acting switched on for that
-- seller; the wrapper switches it off before returning, and a failure rolls it back.
-- sales_orders.rep_* and customer_receipts.collected_by_member_id / rep_stop_id are
-- written only by these commands.

BEGIN;

ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS rep_member_id UUID REFERENCES seller_members(id) ON DELETE SET NULL;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS rep_stop_id UUID REFERENCES rep_route_stops(id) ON DELETE SET NULL;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS rep_booked_total NUMERIC(14,2);
CREATE INDEX IF NOT EXISTS idx_sales_orders_rep ON sales_orders (rep_member_id, created_at DESC) WHERE rep_member_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sales_orders_rep_stop ON sales_orders (rep_stop_id) WHERE rep_stop_id IS NOT NULL;
ALTER TABLE customer_receipts ADD COLUMN IF NOT EXISTS collected_by_member_id UUID REFERENCES seller_members(id) ON DELETE SET NULL;
ALTER TABLE customer_receipts ADD COLUMN IF NOT EXISTS rep_stop_id UUID REFERENCES rep_route_stops(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_customer_receipts_rep ON customer_receipts (collected_by_member_id, created_at DESC) WHERE collected_by_member_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customer_receipts_rep_stop ON customer_receipts (rep_stop_id) WHERE rep_stop_id IS NOT NULL;

-- The owner login edits sales orders directly (RLS FOR ALL): it may not set or change who
-- booked an order or what was booked. Clearing a link because the member or stop was
-- deleted (ON DELETE SET NULL) is allowed.
CREATE OR REPLACE FUNCTION erp_guard_rep_order()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF current_setting('erp.field_actor', TRUE) = 'on' OR erp_is_service_caller() THEN RETURN NEW; END IF;
    IF TG_OP = 'INSERT' THEN
        IF NEW.rep_member_id IS NOT NULL OR NEW.rep_stop_id IS NOT NULL OR NEW.rep_booked_total IS NOT NULL THEN
            RAISE EXCEPTION 'Rep orders are booked from the rep app only' USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;
    IF (NEW.rep_member_id IS NOT NULL AND NEW.rep_member_id IS DISTINCT FROM OLD.rep_member_id)
       OR (NEW.rep_stop_id IS NOT NULL AND NEW.rep_stop_id IS DISTINCT FROM OLD.rep_stop_id)
       OR NEW.rep_booked_total IS DISTINCT FROM OLD.rep_booked_total THEN
        RAISE EXCEPTION 'Who booked an order, and what was booked, cannot be changed' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_rep_order ON sales_orders;
CREATE TRIGGER trg_guard_rep_order BEFORE INSERT OR UPDATE ON sales_orders FOR EACH ROW EXECUTE FUNCTION erp_guard_rep_order();

-- erp_assert_seller_owner: live definition + the rep app path.
CREATE OR REPLACE FUNCTION public.erp_assert_seller_owner(p_seller_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid UUID := auth.uid();
    v_is_seller BOOLEAN := FALSE;
BEGIN
    IF p_seller_id IS NULL THEN
        RAISE EXCEPTION 'seller_id is required' USING ERRCODE = '22004';
    END IF;

    IF erp_is_service_caller() THEN
        RETURN;
    END IF;

    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    -- [20270104] A rep app command (erp_rep_place_order / erp_rep_collect) acting for
    -- this seller: only while its core runs (the wrapper switches erp.rep_acting on and
    -- off around it), and only for an active member of this seller's team.
    IF p_seller_id <> v_uid AND current_setting('erp.rep_acting', TRUE) = p_seller_id::TEXT
       AND EXISTS (SELECT 1 FROM seller_members WHERE seller_id = p_seller_id AND user_id = v_uid AND status = 'active') THEN
        RETURN;
    END IF;
    IF p_seller_id <> v_uid THEN
        RAISE EXCEPTION 'Access denied for seller %', p_seller_id USING ERRCODE = '42501';
    END IF;

    IF to_regclass('public.seller_details') IS NOT NULL THEN
        EXECUTE 'SELECT EXISTS (SELECT 1 FROM seller_details WHERE user_id = $1)'
          INTO v_is_seller USING v_uid;
        IF NOT v_is_seller THEN
            RAISE EXCEPTION 'No seller_details record for the current user' USING ERRCODE = '42501';
        END IF;
    END IF;
END;
$function$;

-- A stop the rep may sell or collect at now: on their own route, today, still theirs.
CREATE OR REPLACE FUNCTION erp_rep_own_stop(p_seller_id UUID, p_member_id UUID, p_stop_id UUID)
RETURNS rep_route_stops LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE s rep_route_stops; r rep_routes;
BEGIN
    SELECT * INTO s FROM rep_route_stops WHERE id = p_stop_id AND seller_id = p_seller_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'This shop is not on your route' USING ERRCODE = '42501'; END IF;
    SELECT * INTO r FROM rep_routes WHERE id = s.route_id;
    IF r.member_id <> p_member_id THEN RAISE EXCEPTION 'This shop is not on your route' USING ERRCODE = '42501'; END IF;
    IF s.status = 'reassigned' THEN RAISE EXCEPTION 'REP_STOP_MOVED: this shop was given to another rep' USING ERRCODE = '42501'; END IF;
    IF s.status NOT IN ('pending', 'visited') THEN RAISE EXCEPTION 'REP_STOP_CLOSED: this stop is %', s.status USING ERRCODE = '42501'; END IF;
    IF r.status NOT IN ('planned', 'started') THEN RAISE EXCEPTION 'REP_STOP_CLOSED: your route is %', r.status USING ERRCODE = '42501'; END IF;
    IF s.route_date <> erp_today_ist() THEN RAISE EXCEPTION 'REP_STOP_CLOSED: this stop is for %', to_char(s.route_date, 'DD Mon YYYY') USING ERRCODE = '42501'; END IF;
    RETURN s;
END;
$$;

-- The rate the server charges this shop for this quantity: the same choice as
-- lib/services/price-lists/resolve.ts pickPrice (closest list first, then the highest
-- slab reached, then the lowest price), else the catalogue price.
CREATE OR REPLACE FUNCTION erp_rep_price(p_seller_id UUID, p_customer_id UUID, p_product_id UUID, p_quantity NUMERIC)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE(
        (SELECT c.price FROM erp_price_list_candidates(p_seller_id, p_customer_id, ARRAY[p_product_id], erp_today_ist()) c
          WHERE c.min_quantity <= COALESCE(NULLIF(p_quantity, 0), 1) + 0.000000001
          ORDER BY c.rank, c.min_quantity DESC, c.price, c.price_list_id::TEXT LIMIT 1),
        (SELECT price FROM products WHERE id = p_product_id AND seller_id = p_seller_id),
        0);
$$;

CREATE OR REPLACE FUNCTION erp_rep_catalogue(p_seller_id UUID, p_stop_id UUID, p_search TEXT DEFAULT NULL, p_limit INT DEFAULT 30)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE m seller_members; s rep_route_stops; v_term TEXT := NULLIF(btrim(COALESCE(p_search, '')), ''); v_products JSONB; v_offers JSONB;
BEGIN
    m := erp_assert_rep(p_seller_id);
    s := erp_rep_own_stop(p_seller_id, m.id, p_stop_id);
    SELECT COALESCE(jsonb_agg(x ORDER BY x->>'name'), '[]'::JSONB) INTO v_products FROM (
        SELECT jsonb_build_object(
                   'id', p.id, 'name', p.name, 'unit', p.unit, 'mrp', p.mrp, 'tax_rate', p.tax_rate, 'tax_inclusive', p.tax_inclusive,
                   'stock', p.stock_available, 'price', erp_rep_price(p_seller_id, s.customer_id, p.id, 1),
                   'slabs', (SELECT COALESCE(jsonb_agg(jsonb_build_object('min_quantity', c.min_quantity, 'price', c.price) ORDER BY c.min_quantity), '[]'::JSONB)
                               FROM erp_price_list_candidates(p_seller_id, s.customer_id, ARRAY[p.id], CURRENT_DATE) c
                              WHERE c.rank = (SELECT min(c2.rank) FROM erp_price_list_candidates(p_seller_id, s.customer_id, ARRAY[p.id], CURRENT_DATE) c2)
                                AND c.min_quantity > 1)) x
          FROM products p
         WHERE p.seller_id = p_seller_id AND COALESCE(p.is_active, TRUE) AND p.tax_rate IS NOT NULL AND NOT COALESCE(p.price_review_required, FALSE)
           AND (v_term IS NULL OR p.name ILIKE '%' || v_term || '%' OR p.barcode = v_term)
         ORDER BY p.name LIMIT LEAST(GREATEST(COALESCE(p_limit, 30), 1), 100)) q;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', sc.id, 'name', sc.name, 'kind', sc.kind, 'buy_quantity', sc.buy_quantity,
                                                 'free_quantity', sc.free_quantity, 'min_amount', sc.min_amount, 'discount_percent', sc.discount_percent,
                                                 'valid_to', sc.valid_to) ORDER BY sc.name), '[]'::JSONB)
      INTO v_offers
      FROM seller_schemes sc
     WHERE sc.seller_id = p_seller_id AND sc.status = 'active'
       AND (sc.valid_from IS NULL OR sc.valid_from <= CURRENT_DATE) AND (sc.valid_to IS NULL OR sc.valid_to >= CURRENT_DATE)
       AND erp_scheme_applies_to(sc.id, s.customer_id);
    RETURN jsonb_build_object('products', v_products, 'offers', v_offers,
                              'credit', (SELECT jsonb_build_object('amount_due', x->'invoiced_outstanding', 'available', x->'available',
                                                                   'blocked_reason', x->'blocked_reason') FROM erp_customer_exposure_core(s.customer_id) x));
END;
$$;

CREATE OR REPLACE FUNCTION erp_rep_place_order_core(p_seller_id UUID, p_stop_id UUID, p_lines JSONB, p_notes TEXT, p_hold_for_review BOOLEAN,
                                                    p_review_note TEXT, p_request_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE m seller_members; s rep_route_stops; v_key TEXT; v_existing JSONB; v_lines JSONB := '[]'::JSONB; l RECORD; p products;
        v_status TEXT; v_so JSONB; v_id UUID; v_notes TEXT; v_result JSONB;
BEGIN
    m := erp_assert_rep(p_seller_id);
    IF p_request_id IS NULL OR length(p_request_id) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'p_request_id is required' USING ERRCODE = '22023'; END IF;
    v_key := m.id::TEXT || ':' || p_request_id;
    v_existing := erp_lookup_operation(p_seller_id, 'rep_order', v_key);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    s := erp_rep_own_stop(p_seller_id, m.id, p_stop_id);
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'Add at least one product' USING ERRCODE = '22023';
    END IF;
    IF COALESCE(p_hold_for_review, FALSE) AND length(btrim(COALESCE(p_review_note, ''))) < 3 THEN
        RAISE EXCEPTION 'Say why the order is held for the office' USING ERRCODE = '22023';
    END IF;
    -- Products and quantities only; the server prices every line.
    FOR l IN SELECT (x->>'product_id')::UUID AS product_id, SUM((x->>'quantity')::NUMERIC) AS quantity
               FROM jsonb_array_elements(p_lines) x GROUP BY 1 ORDER BY min(x->>'product_id') LOOP
        IF l.product_id IS NULL THEN RAISE EXCEPTION 'Every line needs a product' USING ERRCODE = '22023'; END IF;
        IF l.quantity IS NULL OR l.quantity <= 0 THEN RAISE EXCEPTION 'Every quantity must be above zero' USING ERRCODE = '22023'; END IF;
        SELECT * INTO p FROM products WHERE id = l.product_id AND seller_id = p_seller_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Product % is not in the catalogue', l.product_id USING ERRCODE = 'P0002'; END IF;
        IF NOT COALESCE(p.is_active, TRUE) OR p.tax_rate IS NULL OR COALESCE(p.price_review_required, FALSE) THEN
            RAISE EXCEPTION 'REP_PRODUCT_UNAVAILABLE: % cannot be ordered now', p.name USING ERRCODE = '23514';
        END IF;
        v_lines := v_lines || jsonb_build_array(jsonb_build_object(
            'product_id', p.id, 'quantity', l.quantity, 'unit_price', erp_rep_price(p_seller_id, s.customer_id, p.id, l.quantity),
            'discount_percentage', 0, 'tax_rate', p.tax_rate, 'tax_inclusive', p.tax_inclusive));
    END LOOP;
    v_status := CASE WHEN COALESCE(p_hold_for_review, FALSE) THEN 'draft' ELSE 'confirmed' END;
    v_notes := left(concat_ws(E'\n', 'Booked by ' || m.display_name || ' on the rep app',
                              CASE WHEN v_status = 'draft' THEN 'Held for the office: ' || btrim(p_review_note) END,
                              NULLIF(btrim(COALESCE(p_notes, '')), '')), 2000);
    v_so := erp_create_sales_order(p_seller_id, v_lines, s.customer_id, v_status, CURRENT_DATE, NULL, NULL, NULL, v_notes,
                                   NULL, NULL, NULL, auth.uid(), 'rep_order:' || v_key);
    v_id := (v_so->>'sales_order_id')::UUID;
    UPDATE sales_orders SET rep_member_id = m.id, rep_stop_id = s.id, rep_booked_total = total_amount WHERE id = v_id;
    -- The credit check is a deferred trigger: run it now, so a blocked order fails here
    -- with its reason (and the rep can hold it for the office instead).
    IF v_status = 'confirmed' THEN
        SET CONSTRAINTS trg_sales_order_credit_check IMMEDIATE;
        SET CONSTRAINTS trg_sales_order_credit_check DEFERRED;
    END IF;
    v_result := jsonb_build_object('sales_order_id', v_id, 'so_number', v_so->>'so_number', 'status', v_status,
                                   'total_amount', (v_so->>'total_amount')::NUMERIC, 'held', v_status = 'draft');
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
    VALUES (p_seller_id, 'rep_order', v_key, v_result) ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION erp_rep_collect_core(p_seller_id UUID, p_stop_id UUID, p_amount NUMERIC, p_method TEXT, p_reference TEXT,
                                                p_notes TEXT, p_request_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE m seller_members; s rep_route_stops; v_key TEXT; v_due NUMERIC; v_method TEXT := lower(btrim(COALESCE(p_method, ''))); r JSONB;
BEGIN
    m := erp_assert_rep(p_seller_id);
    IF p_request_id IS NULL OR length(p_request_id) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'p_request_id is required' USING ERRCODE = '22023'; END IF;
    v_key := 'rep_collect:' || m.id::TEXT || ':' || p_request_id;
    -- A resend returns the receipt already recorded (erp_record_receipt's own replay).
    r := erp_lookup_operation(p_seller_id, 'record_receipt', v_key);
    IF r IS NOT NULL THEN RETURN r || jsonb_build_object('idempotent_replay', TRUE); END IF;
    s := erp_rep_own_stop(p_seller_id, m.id, p_stop_id);
    IF v_method NOT IN ('cash', 'upi', 'cheque') THEN RAISE EXCEPTION 'Choose cash, UPI or cheque' USING ERRCODE = '22023'; END IF;
    IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Enter the amount collected' USING ERRCODE = '22023'; END IF;
    IF v_method = 'cheque' AND length(btrim(COALESCE(p_reference, ''))) < 3 THEN RAISE EXCEPTION 'Enter the cheque number' USING ERRCODE = '22023'; END IF;
    v_due := COALESCE((erp_customer_exposure_core(s.customer_id)->>'invoiced_outstanding')::NUMERIC, 0);
    IF ROUND(p_amount, 2) > ROUND(v_due, 2) THEN
        RAISE EXCEPTION 'REP_OVER_DUE: the shop owes ₹% on bills; collect at most that', to_char(v_due, 'FM999999990.00') USING ERRCODE = '23514';
    END IF;
    r := erp_record_receipt(p_seller_id, s.customer_id, ROUND(p_amount, 2), v_method, CURRENT_DATE, NULLIF(btrim(COALESCE(p_reference, '')), ''),
                            left(concat_ws(E'\n', 'Collected by ' || m.display_name || ' on the rep app', NULLIF(btrim(COALESCE(p_notes, '')), '')), 1000),
                            NULL, auth.uid(), v_key);
    UPDATE customer_receipts SET collected_by_member_id = m.id, rep_stop_id = s.id
     WHERE id = (r->>'receipt_id')::UUID AND collected_by_member_id IS NULL;
    RETURN r || jsonb_build_object('collected_by', m.display_name);
END;
$$;

-- Public entry points: switch the rep flags on around the core, off before returning.
CREATE OR REPLACE FUNCTION erp_rep_place_order(p_seller_id UUID, p_stop_id UUID, p_lines JSONB, p_notes TEXT DEFAULT NULL,
                                               p_hold_for_review BOOLEAN DEFAULT FALSE, p_review_note TEXT DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v JSONB;
BEGIN
    IF p_seller_id IS NULL THEN RAISE EXCEPTION 'seller_id is required' USING ERRCODE = '22004'; END IF;
    PERFORM set_config('erp.rep_acting', p_seller_id::TEXT, TRUE);
    PERFORM set_config('erp.field_actor', 'on', TRUE);
    v := erp_rep_place_order_core(p_seller_id, p_stop_id, p_lines, p_notes, p_hold_for_review, p_review_note, p_request_id);
    PERFORM set_config('erp.rep_acting', '', TRUE);
    PERFORM set_config('erp.field_actor', '', TRUE);
    RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION erp_rep_collect(p_seller_id UUID, p_stop_id UUID, p_amount NUMERIC, p_method TEXT, p_reference TEXT DEFAULT NULL,
                                           p_notes TEXT DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v JSONB;
BEGIN
    IF p_seller_id IS NULL THEN RAISE EXCEPTION 'seller_id is required' USING ERRCODE = '22004'; END IF;
    PERFORM set_config('erp.rep_acting', p_seller_id::TEXT, TRUE);
    PERFORM set_config('erp.field_actor', 'on', TRUE);
    v := erp_rep_collect_core(p_seller_id, p_stop_id, p_amount, p_method, p_reference, p_notes, p_request_id);
    PERFORM set_config('erp.rep_acting', '', TRUE);
    PERFORM set_config('erp.field_actor', '', TRUE);
    RETURN v;
END;
$$;

-- erp_rep_day / erp_team_day: live definitions (20270103000000) + orders and collections.
CREATE OR REPLACE FUNCTION public.erp_rep_day(p_seller_id uuid, p_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
                            FROM field_visits v WHERE v.stop_id = s.id AND v.member_id = m.id),
               -- [20270104] what this rep booked and collected at the stop
               'orders', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', so.id, 'so_number', so.so_number, 'total', so.total_amount,
                                                                       'status', so.status, 'held', so.status = 'draft') ORDER BY so.created_at), '[]'::JSONB)
                            FROM sales_orders so WHERE so.rep_stop_id = s.id AND so.rep_member_id = m.id),
               'collections', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', cr.id, 'receipt_number', cr.receipt_number, 'amount', cr.amount,
                                                                            'method', cr.payment_method) ORDER BY cr.created_at), '[]'::JSONB)
                                 FROM customer_receipts cr WHERE cr.rep_stop_id = s.id AND cr.collected_by_member_id = m.id AND cr.status = 'completed'))
             ORDER BY s.sequence), '[]'::JSONB)
      INTO v_stops
      FROM rep_route_stops s JOIN customers c ON c.id = s.customer_id
     WHERE s.route_id = r.id AND s.status IN ('pending', 'visited', 'skipped');
    RETURN jsonb_build_object(
        'member', jsonb_build_object('id', m.id, 'name', m.display_name, 'role', m.role),
        'date', v_date, 'location_mode', erp_location_mode(p_seller_id),
        'route', jsonb_build_object('id', r.id, 'name', r.name, 'status', r.status, 'collection_target', r.collection_target,
                                    'started_at', r.started_at, 'finished_at', r.finished_at, 'notes', r.notes),
        'stops', v_stops,
        -- [20270104] the rep's own totals for the day
        'totals', jsonb_build_object(
            'booked', (SELECT COALESCE(SUM(so.rep_booked_total), 0) FROM sales_orders so JOIN rep_route_stops x ON x.id = so.rep_stop_id
                        WHERE x.route_id = r.id AND so.rep_member_id = m.id AND so.status <> 'cancelled'),
            'collected', (SELECT COALESCE(jsonb_object_agg(method, amount), '{}'::JSONB) FROM (
                            SELECT lower(COALESCE(cr.payment_method, 'cash')) AS method, SUM(cr.amount) AS amount
                              FROM customer_receipts cr JOIN rep_route_stops x ON x.id = cr.rep_stop_id
                             WHERE x.route_id = r.id AND cr.collected_by_member_id = m.id AND cr.status = 'completed' GROUP BY 1) t)));
END;
$function$;

CREATE OR REPLACE FUNCTION public.erp_team_day(p_seller_id uuid, p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
                                    FROM field_visits v WHERE v.id = s.visit_id),
                        -- [20270104]
                        'booked', (SELECT COALESCE(SUM(so.rep_booked_total), 0) FROM sales_orders so WHERE so.rep_stop_id = s.id AND so.status <> 'cancelled'),
                        'held_orders', (SELECT count(*) FROM sales_orders so WHERE so.rep_stop_id = s.id AND so.status = 'draft'),
                        'collected', (SELECT COALESCE(SUM(cr.amount), 0) FROM customer_receipts cr WHERE cr.rep_stop_id = s.id AND cr.status = 'completed')) ORDER BY s.sequence), '[]'::JSONB)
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
$function$;

DO $$
DECLARE v_fn TEXT;
BEGIN
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_rep_own_stop(uuid, uuid, uuid)', 'erp_rep_price(uuid, uuid, uuid, numeric)',
        'erp_rep_place_order_core(uuid, uuid, jsonb, text, boolean, text, text)',
        'erp_rep_collect_core(uuid, uuid, numeric, text, text, text, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END LOOP;
    FOREACH v_fn IN ARRAY ARRAY[
        'erp_rep_catalogue(uuid, uuid, text, integer)',
        'erp_rep_place_order(uuid, uuid, jsonb, text, boolean, text, text)',
        'erp_rep_collect(uuid, uuid, numeric, text, text, text, text)'] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', v_fn);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn);
    END LOOP;
END;
$$;

COMMIT;
