-- =============================================================================
-- Security hardening (audit 2026-10-31)
-- =============================================================================
--
-- Fixes, in order:
--   1. erp_is_service_caller() trusted `current_user`, which inside a SECURITY DEFINER
--      function is the function OWNER (postgres), so it returned TRUE for every caller
--      and erp_assert_seller_owner() never compared p_seller_id with auth.uid(). Any
--      authenticated account (including retailers of the consumer app) could run every
--      erp_* command against any seller. Now decided from the JWT role claim, or, when
--      there is no JWT at all, from session_user (which SECURITY DEFINER does not change).
--   2. Idempotency was not concurrency-safe (unlocked lookup, log row written last with
--      DO NOTHING): two concurrent calls with the same request id both executed.
--      erp_lookup_operation() now takes a transaction-scoped advisory lock on
--      (seller, operation, request id) before looking, so the second call waits for the
--      first to commit and then sees its result.
--   3. Document numbers: LPAD truncated counters >= 10000 (#10000 became "...-1000"),
--      the default period used UTC, and erp_reserve_document_number accepted any BIGINT
--      (a caller could push a seller's counter to the maximum and stop their invoicing).
--   4. Helpers with no tenancy check were callable by every signed-in user
--      (erp_ensure_default_warehouse, erp_lookup_operation, erp_order_lines,
--      erp_seller_state_code, erp_reserve_document_number).
--   5. Cross-tenant foreign keys: RLS on the ERP tables only checks seller_id, so a row
--      could point at ANOTHER seller's product / warehouse / customer / order. Through
--      the stock rollup that let seller A overwrite seller B's products.stock_available.
--      Guard triggers now require every referenced row to belong to the same seller, and
--      the rollup only counts the product owner's own stock.
--   6. Direct PostgREST writes bypassed the commands: a seller could edit or delete an
--      issued GST invoice, change paid_amount, or insert payments with no invoice update.
--      Guard triggers restrict what the `authenticated`/`anon` roles may write directly;
--      the SECURITY DEFINER commands are unaffected.
--   7. notifications.seller_id defaulted to auth.uid(), so a notification a seller wrote
--      FOR a buyer (user_id = buyer) landed in the seller's own feed, and writers without
--      a JWT failed NOT NULL. The sales-order notification always said 0.00.
--   8. profiles.role could be set to an administrator role by its owner (the shared
--      "Authenticated users can update profiles" policy is WITH CHECK (true) and there
--      was no role guard). Privileged role changes are now refused unless made by the
--      service role or a trusted server-side function.
--   9. companies had no owner and full anonymous DML. It now has owner_id and owner-only
--      RLS; anon has no access.
--  10. erp_audit_logs (used by lib/services/audit.ts) did not exist; the hand-run script
--      for it had an INSERT policy WITH CHECK (true) for PUBLIC.
--  11. get_order_stats / get_product_stats were SECURITY DEFINER with no ownership check
--      (anyone could read any seller's revenue) and summed cancelled orders.
--  12. Discount percentages are bounded to 0..100 on stored lines.
--
-- Not covered here (see sql/security/shared_tables_lockdown.sql, which needs the
-- retailer-app owners' sign-off): tightening the shared profiles policies to own-row,
-- blocking retailer -> seller self-conversion, and revoking anon reads of
-- admin_credentials / delivery_partners / seller_details.
--
-- Requires 20260831000000 .. 20260916000016. Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Service-caller detection
-- -----------------------------------------------------------------------------
-- SECURITY INVOKER on purpose: it reads request settings and session_user only.
-- session_user is the LOGIN role and is not changed by SECURITY DEFINER or SET ROLE:
-- 'authenticator' for every PostgREST request, 'postgres' / 'supabase_admin' for the SQL
-- editor, migrations and pg_cron.
CREATE OR REPLACE FUNCTION erp_is_service_caller()
RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public, pg_temp
AS $$
DECLARE
    v_role   TEXT;
    v_claims TEXT;
BEGIN
    v_role := NULLIF(current_setting('request.jwt.claim.role', TRUE), '');

    IF v_role IS NULL THEN
        v_claims := NULLIF(current_setting('request.jwt.claims', TRUE), '');
        IF v_claims IS NOT NULL THEN
            BEGIN
                v_role := NULLIF(v_claims::jsonb ->> 'role', '');
            EXCEPTION WHEN OTHERS THEN
                v_role := NULL;
            END;
        END IF;
    END IF;

    -- A request that carries a JWT is decided by that JWT alone.
    IF v_role IS NOT NULL THEN
        RETURN v_role = 'service_role';
    END IF;

    -- No JWT at all: a direct database session, never a PostgREST request.
    RETURN session_user IN ('postgres', 'supabase_admin');
END;
$$;

COMMENT ON FUNCTION erp_is_service_caller() IS
    'TRUE for the service_role JWT or a direct postgres/supabase_admin session. Never '
    'uses current_user, which SECURITY DEFINER functions report as their owner.';


-- -----------------------------------------------------------------------------
-- 2. Concurrency-safe idempotency lookup
-- -----------------------------------------------------------------------------
-- VOLATILE plpgsql (was STABLE sql): it takes a lock, and the SELECT after the lock
-- must see rows committed while it waited (a new snapshot per statement).
CREATE OR REPLACE FUNCTION erp_lookup_operation(p_seller_id UUID, p_operation TEXT, p_request_id TEXT)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_result JSONB;
BEGIN
    IF p_request_id IS NULL THEN
        RETURN NULL;
    END IF;

    -- Held until the calling command's transaction ends, so a concurrent call with the
    -- same key blocks here until the first one has committed (and written its log row)
    -- or rolled back (and left nothing to replay).
    PERFORM pg_advisory_xact_lock(
        hashtextextended(p_seller_id::TEXT || '|' || p_operation || '|' || p_request_id, 0));

    SELECT result INTO v_result FROM erp_operation_log
     WHERE seller_id = p_seller_id AND operation = p_operation AND request_id = p_request_id;

    RETURN v_result;
END;
$$;


-- -----------------------------------------------------------------------------
-- 3. Document numbering
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_next_document_number(
    p_seller_id UUID, p_doc_type TEXT, p_prefix TEXT DEFAULT NULL, p_period TEXT DEFAULT NULL)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_period TEXT := COALESCE(p_period, to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD'));
    v_prefix TEXT := COALESCE(p_prefix, UPPER(p_doc_type));
    v_next   BIGINT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_doc_type IS NULL OR length(p_doc_type) > 64 THEN
        RAISE EXCEPTION 'doc_type is required (max 64 characters)' USING ERRCODE = '22023';
    END IF;
    IF length(v_prefix) > 40 OR length(v_period) > 16 THEN
        RAISE EXCEPTION 'prefix or period too long' USING ERRCODE = '22023';
    END IF;

    INSERT INTO erp_document_sequences (seller_id, doc_type, period, last_value)
    VALUES (p_seller_id, p_doc_type, v_period, 1)
    ON CONFLICT (seller_id, doc_type, period)
    DO UPDATE SET last_value = erp_document_sequences.last_value + 1
    RETURNING last_value INTO v_next;

    -- Pad to at least 4 digits but never truncate: LPAD('10000', 4) is '1000'.
    RETURN v_prefix || '-' || v_period || '-'
        || LPAD(v_next::TEXT, GREATEST(4, length(v_next::TEXT)), '0');
END;
$$;

CREATE OR REPLACE FUNCTION erp_reserve_document_number(
    p_seller_id UUID, p_doc_type TEXT, p_period TEXT, p_value BIGINT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    -- A device numbers at most a few thousand bills a day. Anything beyond this is a
    -- malformed or hostile number, and accepting it would push the series to a value
    -- that every later allocation collides with or overflows.
    IF p_value IS NULL OR p_value < 0 OR p_value > 999999 THEN
        RAISE EXCEPTION 'Document counter % is out of range (0..999999)', p_value
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO erp_document_sequences (seller_id, doc_type, period, last_value)
    VALUES (p_seller_id, p_doc_type, p_period, p_value)
    ON CONFLICT (seller_id, doc_type, period)
    DO UPDATE SET last_value = GREATEST(erp_document_sequences.last_value, EXCLUDED.last_value);
END;
$$;


-- -----------------------------------------------------------------------------
-- 4. Default warehouse: ownership-checked
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_ensure_default_warehouse(p_seller_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    SELECT id INTO v_id FROM warehouses WHERE seller_id = p_seller_id AND is_default LIMIT 1;
    IF v_id IS NOT NULL THEN RETURN v_id; END IF;

    INSERT INTO warehouses (seller_id, code, name, is_default)
    VALUES (p_seller_id, 'MAIN', 'Main Warehouse', TRUE)
    ON CONFLICT (seller_id, code) DO UPDATE SET is_default = TRUE
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;


-- -----------------------------------------------------------------------------
-- 5. Tenancy guards on foreign keys
-- -----------------------------------------------------------------------------
-- Raise unless the referenced row exists and belongs to p_seller_id. SECURITY DEFINER so
-- the lookup is not itself filtered by the caller's RLS.
CREATE OR REPLACE FUNCTION erp_require_same_seller(
    p_table TEXT, p_id UUID, p_seller_id UUID, p_label TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_owner UUID;
    v_found BOOLEAN;
BEGIN
    IF p_id IS NULL THEN RETURN; END IF;

    IF p_table NOT IN ('products','warehouses','customers','suppliers','orders','invoices',
                       'sales_orders','purchase_orders') THEN
        RAISE EXCEPTION 'erp_require_same_seller: unsupported table %', p_table;
    END IF;

    EXECUTE format('SELECT TRUE, seller_id FROM %I WHERE id = $1', p_table)
       INTO v_found, v_owner USING p_id;

    IF v_found IS NULL THEN
        RAISE EXCEPTION '% % does not exist', p_label, p_id USING ERRCODE = '23503';
    END IF;
    IF v_owner IS DISTINCT FROM p_seller_id THEN
        RAISE EXCEPTION '% % belongs to another seller', p_label, p_id USING ERRCODE = '42501';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION erp_guard_inventory_tenancy()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_require_same_seller('products',   NEW.product_id,   NEW.seller_id, 'Product');
    PERFORM erp_require_same_seller('warehouses', NEW.warehouse_id, NEW.seller_id, 'Warehouse');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_inventory_stock_tenancy ON inventory_stock;
CREATE TRIGGER trg_guard_inventory_stock_tenancy
    BEFORE INSERT OR UPDATE OF seller_id, product_id, warehouse_id ON inventory_stock
    FOR EACH ROW EXECUTE FUNCTION erp_guard_inventory_tenancy();

DROP TRIGGER IF EXISTS trg_guard_inventory_txn_tenancy ON inventory_transactions;
CREATE TRIGGER trg_guard_inventory_txn_tenancy
    BEFORE INSERT OR UPDATE OF seller_id, product_id, warehouse_id ON inventory_transactions
    FOR EACH ROW EXECUTE FUNCTION erp_guard_inventory_tenancy();

CREATE OR REPLACE FUNCTION erp_guard_invoice_tenancy()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_require_same_seller('customers', NEW.customer_id,     NEW.seller_id, 'Customer');
    PERFORM erp_require_same_seller('suppliers', NEW.supplier_id,     NEW.seller_id, 'Supplier');
    PERFORM erp_require_same_seller('orders',    NEW.source_order_id, NEW.seller_id, 'Order');
    PERFORM erp_require_same_seller('invoices',  NEW.reverses_invoice_id, NEW.seller_id, 'Invoice');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invoice_tenancy ON invoices;
CREATE TRIGGER trg_guard_invoice_tenancy
    BEFORE INSERT OR UPDATE OF seller_id, customer_id, supplier_id, source_order_id,
                               reverses_invoice_id ON invoices
    FOR EACH ROW EXECUTE FUNCTION erp_guard_invoice_tenancy();

CREATE OR REPLACE FUNCTION erp_guard_invoice_item_tenancy()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_seller UUID;
BEGIN
    IF NEW.product_id IS NULL THEN RETURN NEW; END IF;
    SELECT seller_id INTO v_seller FROM invoices WHERE id = NEW.invoice_id;
    PERFORM erp_require_same_seller('products', NEW.product_id, v_seller, 'Product');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invoice_item_tenancy ON invoice_items;
CREATE TRIGGER trg_guard_invoice_item_tenancy
    BEFORE INSERT OR UPDATE OF invoice_id, product_id ON invoice_items
    FOR EACH ROW EXECUTE FUNCTION erp_guard_invoice_item_tenancy();

CREATE OR REPLACE FUNCTION erp_guard_payment_tenancy()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    PERFORM erp_require_same_seller('invoices',  NEW.invoice_id,  NEW.seller_id, 'Invoice');
    PERFORM erp_require_same_seller('customers', NEW.customer_id, NEW.seller_id, 'Customer');
    PERFORM erp_require_same_seller('suppliers', NEW.supplier_id, NEW.seller_id, 'Supplier');
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_payment_tenancy ON payments;
CREATE TRIGGER trg_guard_payment_tenancy
    BEFORE INSERT OR UPDATE OF seller_id, invoice_id, customer_id, supplier_id ON payments
    FOR EACH ROW EXECUTE FUNCTION erp_guard_payment_tenancy();

DO $$
BEGIN
    IF to_regclass('public.sales_orders') IS NOT NULL THEN
        EXECUTE $f$
            CREATE OR REPLACE FUNCTION erp_guard_sales_order_tenancy()
            RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
            AS $b$
            BEGIN
                PERFORM erp_require_same_seller('customers', NEW.customer_id, NEW.seller_id, 'Customer');
                RETURN NEW;
            END;
            $b$;
        $f$;
        EXECUTE 'DROP TRIGGER IF EXISTS trg_guard_sales_order_tenancy ON sales_orders';
        EXECUTE 'CREATE TRIGGER trg_guard_sales_order_tenancy
                    BEFORE INSERT OR UPDATE OF seller_id, customer_id ON sales_orders
                    FOR EACH ROW EXECUTE FUNCTION erp_guard_sales_order_tenancy()';

        EXECUTE $f$
            CREATE OR REPLACE FUNCTION erp_guard_sales_order_item_tenancy()
            RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
            AS $b$
            DECLARE v_seller UUID;
            BEGIN
                IF NEW.product_id IS NULL THEN RETURN NEW; END IF;
                SELECT seller_id INTO v_seller FROM sales_orders WHERE id = NEW.sales_order_id;
                PERFORM erp_require_same_seller('products', NEW.product_id, v_seller, 'Product');
                RETURN NEW;
            END;
            $b$;
        $f$;
        EXECUTE 'DROP TRIGGER IF EXISTS trg_guard_sales_order_item_tenancy ON sales_order_items';
        EXECUTE 'CREATE TRIGGER trg_guard_sales_order_item_tenancy
                    BEFORE INSERT OR UPDATE OF sales_order_id, product_id ON sales_order_items
                    FOR EACH ROW EXECUTE FUNCTION erp_guard_sales_order_item_tenancy()';
    END IF;
END;
$$;

-- Rollup: only the product owner's own stock counts toward products.stock_available.
CREATE OR REPLACE FUNCTION erp_rollup_product_stock(p_product_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_total NUMERIC(14,3);
BEGIN
    SELECT COALESCE(SUM(s.available_quantity), 0) INTO v_total
      FROM inventory_stock s
      JOIN products p ON p.id = s.product_id AND p.seller_id = s.seller_id
     WHERE s.product_id = p_product_id;

    UPDATE products SET stock_available = v_total WHERE id = p_product_id;
END;
$$;

-- Report (do not silently delete) rows that already point across tenants.
DO $$
DECLARE v_bad BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_bad
      FROM inventory_stock s
      LEFT JOIN products p   ON p.id = s.product_id
      LEFT JOIN warehouses w ON w.id = s.warehouse_id
     WHERE p.seller_id IS DISTINCT FROM s.seller_id OR w.seller_id IS DISTINCT FROM s.seller_id;
    IF v_bad > 0 THEN
        RAISE WARNING '% inventory_stock rows reference another seller''s product or warehouse. '
                      'They no longer count toward stock_available; review them with '
                      'sql/diagnostics/check_cross_tenant_rows.sql.', v_bad;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 6. Direct-write guards (PostgREST roles only; commands are SECURITY DEFINER and run
--    as the function owner, so current_user is not 'authenticated' inside them)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_is_api_role()
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = public, pg_temp
AS $$ SELECT current_user IN ('authenticated', 'anon') $$;

CREATE OR REPLACE FUNCTION erp_guard_invoice_direct_write()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
DECLARE
    -- Columns a client may still change on an issued (non-draft) invoice.
    v_editable CONSTANT TEXT[] := ARRAY['notes','due_date','payment_terms','billing_address',
                                        'shipping_address','updated_at','status',
                                        'terms_conditions','payment_status'];
    v_old JSONB;
    v_new JSONB;
    k TEXT;
BEGIN
    IF NOT erp_is_api_role() THEN
        RETURN COALESCE(NEW, OLD);
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status IS DISTINCT FROM 'draft' OR COALESCE(NEW.paid_amount, 0) <> 0 THEN
            RAISE EXCEPTION 'Issue invoices through erp_create_invoice; only drafts may be inserted directly'
                USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.status IS DISTINCT FROM 'draft' THEN
            RAISE EXCEPTION 'Only draft invoices can be deleted; cancel an issued invoice with erp_cancel_invoice'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    -- UPDATE
    IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount THEN
        RAISE EXCEPTION 'paid_amount is maintained by erp_record_payment' USING ERRCODE = '42501';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status
       AND NEW.status IN ('paid', 'partial', 'cancelled') THEN
        RAISE EXCEPTION 'Status % is set by the payment / cancellation commands', NEW.status
            USING ERRCODE = '42501';
    END IF;

    IF OLD.status <> 'draft' THEN
        v_old := to_jsonb(OLD);
        v_new := to_jsonb(NEW);
        FOREACH k IN ARRAY v_editable LOOP
            v_old := v_old - k;
            v_new := v_new - k;
        END LOOP;
        -- Generated columns are not yet computed in a BEFORE trigger (NEW has NULL), and
        -- balance_amount only changes when a money column does, which is compared here.
        v_old := v_old - 'balance_amount';
        v_new := v_new - 'balance_amount';
        IF v_old IS DISTINCT FROM v_new THEN
            RAISE EXCEPTION 'An issued invoice cannot be modified (only notes, due date, payment terms and addresses). Raise a credit note instead.'
                USING ERRCODE = '42501';
        END IF;
        IF NEW.status IS DISTINCT FROM OLD.status
           AND NOT (OLD.status IN ('sent','overdue') AND NEW.status IN ('sent','overdue')) THEN
            RAISE EXCEPTION 'Cannot change invoice status from % to % directly', OLD.status, NEW.status
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invoice_direct_write ON invoices;
CREATE TRIGGER trg_guard_invoice_direct_write
    BEFORE INSERT OR UPDATE OR DELETE ON invoices
    FOR EACH ROW EXECUTE FUNCTION erp_guard_invoice_direct_write();

-- Reads the parent invoice's status regardless of the caller's RLS. The item guard
-- itself stays SECURITY INVOKER so it sees the role that issued the statement.
CREATE OR REPLACE FUNCTION erp_invoice_status_of(p_invoice_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    -- Only the caller's own invoices; anything else reads as NULL (and is refused).
    SELECT status FROM invoices
     WHERE id = p_invoice_id AND (seller_id = auth.uid() OR erp_is_service_caller())
$$;

CREATE OR REPLACE FUNCTION erp_guard_invoice_item_direct_write()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
AS $$
BEGIN
    IF NOT erp_is_api_role() THEN
        RETURN COALESCE(NEW, OLD);
    END IF;
    IF erp_invoice_status_of(COALESCE(NEW.invoice_id, OLD.invoice_id)) IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Lines of an issued invoice cannot be changed' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
       AND erp_invoice_status_of(OLD.invoice_id) IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Lines of an issued invoice cannot be moved' USING ERRCODE = '42501';
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_invoice_item_direct_write ON invoice_items;
CREATE TRIGGER trg_guard_invoice_item_direct_write
    BEFORE INSERT OR UPDATE OR DELETE ON invoice_items
    FOR EACH ROW EXECUTE FUNCTION erp_guard_invoice_item_direct_write();

CREATE OR REPLACE FUNCTION erp_guard_payment_direct_write()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF erp_is_api_role() THEN
        RAISE EXCEPTION 'Payments are recorded through erp_record_payment' USING ERRCODE = '42501';
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_payment_direct_write ON payments;
CREATE TRIGGER trg_guard_payment_direct_write
    BEFORE INSERT OR UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION erp_guard_payment_direct_write();

-- Stored discount percentages must be a real percentage. NOT VALID: enforced for every
-- new or changed row without failing on any legacy value already stored.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_items_discount_pct_range'
                      AND conrelid = 'public.invoice_items'::regclass) THEN
        ALTER TABLE invoice_items ADD CONSTRAINT invoice_items_discount_pct_range
            CHECK (discount_percentage IS NULL OR (discount_percentage >= 0 AND discount_percentage <= 100))
            NOT VALID;
    END IF;
    IF to_regclass('public.sales_order_items') IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sales_order_items_discount_pct_range'
                          AND conrelid = 'public.sales_order_items'::regclass) THEN
        ALTER TABLE sales_order_items ADD CONSTRAINT sales_order_items_discount_pct_range
            CHECK (discount_percentage >= 0 AND discount_percentage <= 100) NOT VALID;
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 7. Notifications addressing
-- -----------------------------------------------------------------------------
-- The DEFAULT auth.uid() is applied before any trigger and made a seller's notification
-- for a buyer (user_id = buyer) land in the seller's own feed. The recipient is user_id
-- when given; the caller only when nothing else is.
ALTER TABLE notifications ALTER COLUMN seller_id DROP DEFAULT;

CREATE OR REPLACE FUNCTION erp_notifications_fill_recipient()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    NEW.seller_id := COALESCE(NEW.seller_id, NEW.user_id, auth.uid());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_fill_recipient ON notifications;
CREATE TRIGGER trg_notifications_fill_recipient
    BEFORE INSERT ON notifications
    FOR EACH ROW EXECUTE FUNCTION erp_notifications_fill_recipient();

-- Sales-order notification: fire at COMMIT and read the row as it ended up.
-- erp_create_sales_order inserts the header with zero totals and updates them after the
-- lines, so the AFTER INSERT trigger always announced "a sales order for 0.00".
DO $$
BEGIN
    IF to_regclass('public.sales_orders') IS NULL THEN RETURN; END IF;

    EXECUTE $f$
        CREATE OR REPLACE FUNCTION erp_notify_sales_order_created()
        RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
        AS $b$
        DECLARE v_so RECORD;
        BEGIN
            SELECT * INTO v_so FROM sales_orders WHERE id = NEW.id;
            IF v_so IS NULL THEN RETURN NULL; END IF;
            BEGIN
                INSERT INTO notifications (
                    seller_id, type, category, priority, title, message, data,
                    reference_type, reference_id)
                VALUES (
                    v_so.seller_id, 'sales_order', 'sales', 'normal',
                    'New sales order ' || COALESCE(v_so.so_number, ''),
                    'A sales order for '
                        || to_char(COALESCE(v_so.total_amount, 0), 'FM999999990.00')
                        || ' was created.',
                    jsonb_build_object(
                        'sales_order_id', v_so.id,
                        'so_number',      v_so.so_number,
                        'total_amount',   v_so.total_amount,
                        'status',         v_so.status),
                    'sales_order', v_so.id);
            EXCEPTION WHEN OTHERS THEN
                RAISE WARNING 'Sales order notification skipped: %', SQLERRM;
            END;
            RETURN NULL;
        END;
        $b$;
    $f$;

    EXECUTE 'DROP TRIGGER IF EXISTS trg_notify_sales_order_created ON sales_orders';
    EXECUTE 'CREATE CONSTRAINT TRIGGER trg_notify_sales_order_created
                AFTER INSERT ON sales_orders
                DEFERRABLE INITIALLY DEFERRED
                FOR EACH ROW EXECUTE FUNCTION erp_notify_sales_order_created()';
END;
$$;


-- -----------------------------------------------------------------------------
-- 8. profiles.role: no self-service changes to or from privileged roles
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_is_privileged_role(p_role TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
    SELECT p_role IS NOT NULL
       AND (lower(p_role) IN ('admin', 'super_admin', 'superadmin', 'owner', 'staff', 'support')
            OR lower(p_role) LIKE '%admin%');
$$;

CREATE OR REPLACE FUNCTION erp_guard_profile_role()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    -- Service role, migrations, and SECURITY DEFINER functions (e.g. seller_signup_submit)
    -- are trusted; only statements issued directly by API users are checked.
    IF erp_is_service_caller() OR NOT erp_is_api_role() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF erp_is_privileged_role(NEW.role) THEN
            RAISE EXCEPTION 'Role % cannot be self-assigned', NEW.role USING ERRCODE = '42501';
        END IF;
    ELSIF NEW.role IS DISTINCT FROM OLD.role
          AND (erp_is_privileged_role(NEW.role) OR erp_is_privileged_role(OLD.role)) THEN
        RAISE EXCEPTION 'Administrator roles can only be changed by the platform'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_role ON profiles;
CREATE TRIGGER trg_guard_profile_role
    BEFORE INSERT OR UPDATE OF role ON profiles
    FOR EACH ROW EXECUTE FUNCTION erp_guard_profile_role();


-- -----------------------------------------------------------------------------
-- 9. companies: owned, owner-only, no anonymous access
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_policy RECORD;
    v_unowned BIGINT;
BEGIN
    IF to_regclass('public.companies') IS NULL THEN
        RAISE NOTICE 'companies does not exist; skipped';
        RETURN;
    END IF;

    ALTER TABLE companies ADD COLUMN IF NOT EXISTS owner_id UUID
        REFERENCES auth.users(id) ON DELETE SET NULL;
    ALTER TABLE companies ALTER COLUMN owner_id SET DEFAULT auth.uid();
    CREATE INDEX IF NOT EXISTS idx_companies_owner ON companies (owner_id);

    -- Backfill only where the match is unambiguous: one seller with this GSTIN.
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'companies'
                  AND column_name = 'gst_number') THEN
        UPDATE companies c
           SET owner_id = sd.user_id
          FROM seller_details sd
         WHERE c.owner_id IS NULL
           AND NULLIF(TRIM(c.gst_number), '') IS NOT NULL
           AND upper(TRIM(sd.gst_number)) = upper(TRIM(c.gst_number))
           AND (SELECT COUNT(*) FROM seller_details s2
                 WHERE upper(TRIM(s2.gst_number)) = upper(TRIM(c.gst_number))) = 1;
    END IF;

    SELECT COUNT(*) INTO v_unowned FROM companies WHERE owner_id IS NULL;
    IF v_unowned > 0 THEN
        RAISE WARNING '% companies rows have no owner and are now visible to nobody. '
                      'Assign them: UPDATE companies SET owner_id = ''<seller uuid>'' WHERE id = ''<id>'';',
                      v_unowned;
    END IF;

    ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

    -- Replace whatever policies exist (the live table allowed anonymous INSERT, UPDATE
    -- and DELETE).
    FOR v_policy IN SELECT policyname FROM pg_policies
                     WHERE schemaname = 'public' AND tablename = 'companies' LOOP
        EXECUTE format('DROP POLICY %I ON companies', v_policy.policyname);
    END LOOP;

    CREATE POLICY companies_owner_all ON companies
        FOR ALL TO authenticated
        USING (owner_id = auth.uid())
        WITH CHECK (owner_id = auth.uid());

    REVOKE ALL ON companies FROM anon;
END;
$$;


-- -----------------------------------------------------------------------------
-- 10. erp_audit_logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS erp_audit_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID,
    company_id  TEXT,
    action      TEXT NOT NULL,
    module      TEXT NOT NULL,
    record_id   TEXT,
    old_values  JSONB,
    new_values  JSONB,
    ip_address  TEXT,
    user_agent  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
    -- Named so PostgREST can embed profiles (lib/services/audit.ts uses
    -- profiles!erp_audit_logs_user_id_fkey).
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'erp_audit_logs_user_id_fkey') THEN
        ALTER TABLE erp_audit_logs ADD CONSTRAINT erp_audit_logs_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_erp_audit_logs_user    ON erp_audit_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_erp_audit_logs_company ON erp_audit_logs (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_erp_audit_logs_record  ON erp_audit_logs (module, record_id);

ALTER TABLE erp_audit_logs ENABLE ROW LEVEL SECURITY;

-- The hand-run create_audit_logs_table.sql added "System can create audit logs"
-- WITH CHECK (true) for PUBLIC, which let anyone forge entries for any user.
DROP POLICY IF EXISTS "System can create audit logs" ON erp_audit_logs;
DROP POLICY IF EXISTS "Authenticated users can create audit logs" ON erp_audit_logs;
DROP POLICY IF EXISTS "Users can view their own audit logs" ON erp_audit_logs;
DROP POLICY IF EXISTS erp_audit_logs_insert_own ON erp_audit_logs;
DROP POLICY IF EXISTS erp_audit_logs_select_own ON erp_audit_logs;

CREATE POLICY erp_audit_logs_insert_own ON erp_audit_logs
    FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY erp_audit_logs_select_own ON erp_audit_logs
    FOR SELECT TO authenticated USING (user_id = auth.uid() OR company_id = auth.uid()::TEXT);

-- Append-only for clients.
REVOKE UPDATE, DELETE ON erp_audit_logs FROM anon, authenticated;
REVOKE ALL ON erp_audit_logs FROM anon;


-- -----------------------------------------------------------------------------
-- 11. Dashboard stats: caller's own data only
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS get_order_stats(UUID);
DROP FUNCTION IF EXISTS get_product_stats(UUID);

-- The parameter keeps its name (lib/services/dashboard-queries.ts passes { seller_id }).
CREATE FUNCTION get_order_stats(seller_id UUID)
RETURNS TABLE (
    total BIGINT, pending BIGINT,
    today_revenue NUMERIC, month_revenue NUMERIC, year_revenue NUMERIC,
    unique_customers BIGINT, new_customers BIGINT, repeat_customers BIGINT)
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    IF $1 IS DISTINCT FROM auth.uid() AND NOT erp_is_service_caller() THEN
        RAISE EXCEPTION 'Access denied for seller %', $1 USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    WITH o AS (
        SELECT ord.*, COALESCE(ord.user_id, ord.retailer_id) AS buyer_id
          FROM orders ord
         WHERE ord.seller_id = $1
    ),
    live AS (
        SELECT * FROM o WHERE LOWER(COALESCE(o.status, '')) <> 'cancelled'
    ),
    buyers AS (
        SELECT buyer_id, COUNT(*) AS n, MIN(created_at) AS first_at
          FROM live WHERE buyer_id IS NOT NULL GROUP BY buyer_id
    )
    SELECT
        (SELECT COUNT(*) FROM o)::BIGINT,
        (SELECT COUNT(*) FROM o WHERE LOWER(COALESCE(o.status, '')) IN ('pending', 'placed'))::BIGINT,
        (SELECT COALESCE(SUM(total_amount), 0) FROM live WHERE created_at::DATE = CURRENT_DATE)::NUMERIC,
        (SELECT COALESCE(SUM(total_amount), 0) FROM live
          WHERE date_trunc('month', created_at) = date_trunc('month', NOW()))::NUMERIC,
        (SELECT COALESCE(SUM(total_amount), 0) FROM live
          WHERE date_trunc('year', created_at) = date_trunc('year', NOW()))::NUMERIC,
        (SELECT COUNT(*) FROM buyers)::BIGINT,
        (SELECT COUNT(*) FROM buyers WHERE date_trunc('month', first_at) = date_trunc('month', NOW()))::BIGINT,
        (SELECT COUNT(*) FROM buyers WHERE n > 1)::BIGINT;
END;
$$;

CREATE FUNCTION get_product_stats(seller_id UUID)
RETURNS TABLE (total BIGINT, low_stock BIGINT)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public, pg_temp
AS $$
BEGIN
    IF $1 IS DISTINCT FROM auth.uid() AND NOT erp_is_service_caller() THEN
        RAISE EXCEPTION 'Access denied for seller %', $1 USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT COUNT(*)::BIGINT,
           COUNT(*) FILTER (WHERE COALESCE(p.stock_available, 0) <= COALESCE(p.min_quantity, 0))::BIGINT
      FROM products p
     WHERE p.seller_id = $1;
END;
$$;

REVOKE ALL ON FUNCTION get_order_stats(UUID)   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_product_stats(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_order_stats(UUID)   TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION get_product_stats(UUID) TO authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 12. Remove permissive policies left by hand-run scripts
-- -----------------------------------------------------------------------------
-- Policies are OR'd, so a single `USING (true)` / `WITH CHECK (true)` /
-- `auth.uid() IS NOT NULL` policy defeats the seller isolation on the same table. The
-- deleted root scripts (insert-sample-data.sql, temp-disable-rls.js, fix-rls-direct.sql,
-- setup-erp-phase1.js, apply-simple-rls.js) and several sql/*.sql files created exactly
-- those. Scope: console-owned tables only; shared storefront tables are untouched.
DO $$
DECLARE
    v_tables TEXT[] := ARRAY[
        'customers', 'invoices', 'invoice_items', 'payments', 'inventory_stock',
        'inventory_transactions', 'warehouses', 'suppliers', 'purchase_orders',
        'purchase_order_items', 'work_orders', 'sales_orders', 'sales_order_items',
        'erp_products', 'customer_credit_transactions', 'customer_credit_reminders',
        'end_of_day_summaries', 'shopping_lists', 'ai_scheduled_jobs', 'whatsapp_messages',
        'whatsapp_incoming_messages', 'erp_audit_logs', 'ocr_email_processing',
        'ocr_email_attachments'];
    v_pol RECORD;
    v_dropped INT := 0;
BEGIN
    FOR v_pol IN
        SELECT tablename, policyname
          FROM pg_policies
         WHERE schemaname = 'public'
           AND tablename = ANY (v_tables)
           AND (roles && ARRAY['public', 'anon', 'authenticated']::NAME[])
           AND (COALESCE(qual, '') IN ('true', '(auth.uid() IS NOT NULL)', '(auth.role() = ''authenticated''::text)')
                OR COALESCE(with_check, '') IN ('true', '(auth.uid() IS NOT NULL)', '(auth.role() = ''authenticated''::text)'))
    LOOP
        EXECUTE format('DROP POLICY %I ON %I', v_pol.policyname, v_pol.tablename);
        v_dropped := v_dropped + 1;
        RAISE NOTICE 'Dropped permissive policy % on %', v_pol.policyname, v_pol.tablename;
    END LOOP;

    -- customers had no isolation policy in these migrations; make sure one exists so the
    -- drop above cannot leave it closed to its owner (or open via RLS being off).
    IF to_regclass('public.customers') IS NOT NULL THEN
        ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
        IF NOT EXISTS (SELECT 1 FROM pg_policies
                        WHERE schemaname = 'public' AND tablename = 'customers'
                          AND policyname = 'customers_seller_isolation') THEN
            CREATE POLICY customers_seller_isolation ON customers
                FOR ALL TO authenticated
                USING (seller_id = auth.uid())
                WITH CHECK (seller_id = auth.uid());
        END IF;
    END IF;

    -- Back-office tables written by the scheduler / webhook: service role only.
    IF to_regclass('public.ai_scheduled_jobs') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS ai_scheduled_jobs_service ON ai_scheduled_jobs';
        EXECUTE 'CREATE POLICY ai_scheduled_jobs_service ON ai_scheduled_jobs FOR ALL TO service_role USING (true) WITH CHECK (true)';
    END IF;
    IF to_regclass('public.whatsapp_messages') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS whatsapp_messages_service ON whatsapp_messages';
        EXECUTE 'CREATE POLICY whatsapp_messages_service ON whatsapp_messages FOR ALL TO service_role USING (true) WITH CHECK (true)';
    END IF;
    IF to_regclass('public.whatsapp_incoming_messages') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS whatsapp_incoming_messages_service ON whatsapp_incoming_messages';
        EXECUTE 'CREATE POLICY whatsapp_incoming_messages_service ON whatsapp_incoming_messages FOR ALL TO service_role USING (true) WITH CHECK (true)';
    END IF;

    -- Own-row reads for the tables whose SELECT policy was USING (true).
    IF to_regclass('public.customer_credit_transactions') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS customer_credit_transactions_select_own ON customer_credit_transactions';
        EXECUTE 'CREATE POLICY customer_credit_transactions_select_own ON customer_credit_transactions FOR SELECT TO authenticated USING (created_by = auth.uid())';
    END IF;
    IF to_regclass('public.customer_credit_reminders') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS customer_credit_reminders_select_own ON customer_credit_reminders';
        EXECUTE 'CREATE POLICY customer_credit_reminders_select_own ON customer_credit_reminders FOR SELECT TO authenticated USING (sent_by = auth.uid())';
    END IF;
    IF to_regclass('public.end_of_day_summaries') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS end_of_day_summaries_select_own ON end_of_day_summaries';
        EXECUTE 'CREATE POLICY end_of_day_summaries_select_own ON end_of_day_summaries FOR SELECT TO authenticated USING (created_by = auth.uid())';
    END IF;
    IF to_regclass('public.shopping_lists') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS shopping_lists_select_own ON shopping_lists';
        EXECUTE 'CREATE POLICY shopping_lists_select_own ON shopping_lists FOR SELECT TO authenticated USING (created_by = auth.uid())';
    END IF;

    -- Product translations: public read stays; only the product's seller may write.
    IF to_regclass('public.product_localizations') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS product_localizations_insert_policy ON product_localizations';
        EXECUTE 'DROP POLICY IF EXISTS product_localizations_update_policy ON product_localizations';
        EXECUTE $p$CREATE POLICY product_localizations_insert_policy ON product_localizations
                   FOR INSERT TO authenticated
                   WITH CHECK (EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.seller_id = auth.uid()))$p$;
        EXECUTE $p$CREATE POLICY product_localizations_update_policy ON product_localizations
                   FOR UPDATE TO authenticated
                   USING (EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.seller_id = auth.uid()))
                   WITH CHECK (EXISTS (SELECT 1 FROM products p WHERE p.id = product_id AND p.seller_id = auth.uid()))$p$;
    END IF;

    RAISE NOTICE 'Permissive policy sweep: % dropped', v_dropped;
END;
$$;

-- No client-side SQL execution, whatever an older script may have installed.
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname IN ('exec_sql', 'execute_sql', 'run_sql',
                                                       'execute_custom_query')
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
        RAISE WARNING 'Revoked client access to % (arbitrary SQL). Drop it if unused.', v_fn;
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 13. Grants for everything touched here
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_fn RECORD;
    -- Internal: called only from inside other SECURITY DEFINER functions or triggers.
    v_internal TEXT[] := ARRAY[
        'erp_lookup_operation', 'erp_order_lines', 'erp_seller_state_code',
        'erp_reserve_document_number', 'erp_column_is_generated', 'erp_rollup_product_stock',
        'erp_inventory_stock_rollup_trigger', 'erp_touch_updated_at', 'erp_require_same_seller',
        'erp_guard_inventory_tenancy', 'erp_guard_invoice_tenancy', 'erp_guard_invoice_item_tenancy',
        'erp_guard_payment_tenancy', 'erp_guard_sales_order_tenancy',
        'erp_guard_sales_order_item_tenancy', 'erp_guard_invoice_direct_write',
        'erp_guard_invoice_item_direct_write', 'erp_guard_payment_direct_write',
        'erp_notifications_fill_recipient', 'erp_notify_sales_order_created',
        'erp_notify_payment_received', 'erp_notify_out_of_stock', 'erp_guard_profile_role'];
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT AS sig, p.proname
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname LIKE 'erp\_%'
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn.sig);
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn.sig);
        IF v_fn.proname = ANY (v_internal) THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', v_fn.sig);
        ELSE
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn.sig);
        END IF;
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn.sig);
    END LOOP;
END;
$$;

DO $$
BEGIN
    RAISE NOTICE 'Security hardening applied: ownership guard enforced, idempotency serialised, '
                 'tenancy and direct-write guards installed.';
END;
$$;
