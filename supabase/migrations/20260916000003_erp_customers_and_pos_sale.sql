-- =============================================================================
-- erp_upsert_customer + erp_create_pos_sale
--
-- Lets the POS select an existing customer OR add a new one, including while
-- offline, without the queued invoice ever depending on sync ordering.
-- =============================================================================
--
-- THE PROBLEM THIS SOLVES
--
-- A seller adds a customer at the counter while offline and bills them immediately.
-- Two writes are now queued: create the customer, then create the invoice. But
-- erp_create_invoice validates the customer exists and belongs to the seller
-- (section 2c, raising P0002 otherwise), so if the invoice replays first it fails.
--
-- lib/services/offline-sync.ts drains the queue in insertion order but executes each
-- batch with Promise.allSettled — concurrently, up to batchSize 10. So the customer
-- and the invoice run in parallel and the invoice can reach Postgres first. It would
-- eventually self-heal on a later retry, but only after showing the user a failure
-- and leaving the sale unsynced for up to the 5-minute auto-sync interval.
--
-- Rather than adding dependency tracking to the queue, erp_create_pos_sale below
-- composes the two into ONE transaction. The POS queues a single action, so there is
-- no ordering to get wrong and no partial state: either the customer and the invoice
-- both exist, or neither does.
--
-- WHY NOT EXTEND erp_create_invoice
--
-- Adding a parameter changes a function's signature, so CREATE OR REPLACE would
-- produce a second overload rather than replacing it — the whole ~400 line body would
-- have to be restated to drop and recreate it. erp_create_invoice is already applied
-- and verified, so this composes on top of it instead and leaves it alone.
--
-- IDEMPOTENCY
--
-- Both functions are safe to replay, which is what the offline queue requires:
--   * erp_upsert_customer keys on a CLIENT-GENERATED customer id, so a replay updates
--     the same row rather than inserting a duplicate.
--   * erp_create_pos_sale passes p_request_id through to erp_create_invoice, which
--     dedupes via erp_operation_log and returns the original invoice on a replay.
--
-- Requires: 20260916000000, 20260916000001, 20260916000002.
-- Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Guard
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                    WHERE n.nspname='public' AND p.proname='erp_create_invoice') THEN
        RAISE EXCEPTION 'erp_create_invoice is missing; apply 20260916000002 first';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema='public' AND table_name='customers'
                      AND column_name='state_code') THEN
        RAISE EXCEPTION 'customers.state_code is missing; apply 20260916000000 first';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. erp_upsert_customer
--
-- Insert-or-update keyed on a caller-supplied id, so a customer created offline is
-- addressable on the device before the server has ever seen it — the same technique
-- lib/repositories/products-repository.ts uses for products.
--
-- The deployed `customers` table requires only seller_id, business_name and
-- phone_number; everything else is nullable. That matches what a counter operator can
-- realistically type while a queue forms behind them.
--
-- Column names are the deployed ones: business_name (not name) and phone_number (not
-- phone). Several existing code paths select name/phone and fail because of it.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_upsert_customer(
    p_seller_id     UUID,
    p_customer_id   UUID,
    p_business_name TEXT,
    p_phone_number  TEXT DEFAULT NULL,
    p_owner_name    TEXT DEFAULT NULL,
    p_email         TEXT DEFAULT NULL,
    p_gst_number    TEXT DEFAULT NULL,
    p_state_code    TEXT DEFAULT NULL,
    p_address       JSONB DEFAULT NULL,
    p_customer_type TEXT DEFAULT NULL,
    p_request_id    TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_owner      UUID;
    v_gstin      TEXT := NULLIF(TRIM(COALESCE(p_gst_number, '')), '');
    v_state      TEXT;
    v_created    BOOLEAN := FALSE;
    v_result     JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_customer_id IS NULL THEN
        RAISE EXCEPTION 'customer id is required (generate it on the client)'
            USING ERRCODE = '22004';
    END IF;

    IF NULLIF(TRIM(COALESCE(p_business_name, '')), '') IS NULL THEN
        RAISE EXCEPTION 'business_name is required' USING ERRCODE = '22004';
    END IF;

    -- customers.phone_number is NOT NULL in the deployed schema, so an omitted value
    -- would have to be stored as ''. Required instead: the phone is the only practical
    -- way to find this customer again, and a row full of blanks is worse than no row.
    -- A sale to someone who will not give details should pass p_customer => NULL and be
    -- billed as an anonymous walk-in.
    IF NULLIF(TRIM(COALESCE(p_phone_number, '')), '') IS NULL THEN
        RAISE EXCEPTION 'phone_number is required to save a customer; bill an anonymous '
                        'walk-in with no customer instead'
            USING ERRCODE = '22004';
    END IF;

    -- A GSTIN encodes its state in the leading two digits, so derive rather than make
    -- the operator type it twice. The customers_gst_state_consistent CHECK from
    -- 20260916000000 rejects a mismatch, so deriving also avoids a spurious failure.
    v_state := COALESCE(
        NULLIF(TRIM(COALESCE(p_state_code, '')), ''),
        CASE WHEN v_gstin ~ '^[0-9]{2}' THEN LEFT(v_gstin, 2) END);

    -- Insert first, ignoring a conflict, so two devices replaying the same
    -- client-generated id race harmlessly instead of one raising 23505.
    INSERT INTO customers (
        id, seller_id, business_name, phone_number, owner_name, email,
        gst_number, state_code, address, customer_type, status)
    VALUES (
        p_customer_id, p_seller_id, TRIM(p_business_name),
        TRIM(p_phone_number),
        NULLIF(TRIM(COALESCE(p_owner_name, '')), ''),
        NULLIF(TRIM(COALESCE(p_email, '')), ''),
        v_gstin, v_state, COALESCE(p_address, '{}'::JSONB),
        COALESCE(NULLIF(TRIM(COALESCE(p_customer_type, '')), ''), 'manual'),
        'active')
    ON CONFLICT (id) DO NOTHING;

    v_created := FOUND;

    -- Ownership is checked explicitly because this function is SECURITY DEFINER, so
    -- RLS does not apply to its own statements. Without this, a caller who guessed an
    -- id could overwrite another seller's customer record.
    SELECT seller_id INTO v_owner FROM customers WHERE id = p_customer_id;

    IF v_owner IS NULL THEN
        RAISE EXCEPTION 'Customer % could not be created', p_customer_id USING ERRCODE = 'P0002';
    END IF;

    IF v_owner <> p_seller_id THEN
        RAISE EXCEPTION 'Customer % belongs to another seller', p_customer_id
            USING ERRCODE = '42501';
    END IF;

    IF NOT v_created THEN
        -- Existing row: apply only the fields the caller actually supplied, so a
        -- partial edit from the POS cannot blank details captured elsewhere.
        UPDATE customers
           SET business_name = COALESCE(NULLIF(TRIM(COALESCE(p_business_name,'')),''), business_name),
               phone_number  = COALESCE(NULLIF(TRIM(COALESCE(p_phone_number,'')),''),  phone_number),
               owner_name    = COALESCE(NULLIF(TRIM(COALESCE(p_owner_name,'')),''),    owner_name),
               email         = COALESCE(NULLIF(TRIM(COALESCE(p_email,'')),''),         email),
               gst_number    = COALESCE(v_gstin, gst_number),
               state_code    = COALESCE(v_state, state_code),
               address       = COALESCE(p_address, address),
               updated_at    = NOW()
         WHERE id = p_customer_id AND seller_id = p_seller_id;
    END IF;

    SELECT jsonb_build_object(
               'customer_id',   c.id,
               'business_name', c.business_name,
               'phone_number',  c.phone_number,
               'gst_number',    c.gst_number,
               'state_code',    c.state_code,
               'created',       v_created)
      INTO v_result
      FROM customers c WHERE c.id = p_customer_id;

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'upsert_customer', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION erp_upsert_customer IS
    'Idempotent customer insert-or-update keyed on a client-generated id, so a customer '
    'added offline is addressable before it syncs. Only supplied fields are updated.';


-- -----------------------------------------------------------------------------
-- 2. erp_create_pos_sale
--
-- One call for a counter sale: optionally create or update the customer, then raise
-- the invoice, in a single transaction.
--
-- p_customer is NULL for an anonymous walk-in. Supply { "id": ... } alone to bill an
-- existing customer, or { "id": ..., "business_name": ..., "phone_number": ... } to
-- create one as part of the sale.
--
-- Everything else is delegated to erp_create_invoice, which owns the numbering, the
-- GST derivation, the stock movement, the offline auto-adjustment and the payment.
-- This function deliberately contains no tax or stock logic of its own — duplicating
-- any of it is how the four original invoice paths drifted apart.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_create_pos_sale(
    p_seller_id          UUID,
    p_lines              JSONB,
    p_customer           JSONB       DEFAULT NULL,
    p_amount_paid        NUMERIC     DEFAULT 0,
    p_payment_method     TEXT        DEFAULT NULL,
    p_warehouse_id       UUID        DEFAULT NULL,
    p_invoice_date       DATE        DEFAULT NULL,
    p_notes              TEXT        DEFAULT NULL,
    p_invoice_number     TEXT        DEFAULT NULL,
    p_device_id          TEXT        DEFAULT NULL,
    p_created_offline_at TIMESTAMPTZ DEFAULT NULL,
    p_created_by         UUID        DEFAULT NULL,
    p_request_id         TEXT        DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_customer_id UUID;
    v_customer    JSONB := NULL;
    v_invoice     JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_customer IS NOT NULL AND jsonb_typeof(p_customer) = 'object' THEN
        v_customer_id := NULLIF(p_customer ->> 'id', '')::UUID;

        IF v_customer_id IS NULL THEN
            RAISE EXCEPTION 'p_customer must carry an id generated on the client'
                USING ERRCODE = '22004';
        END IF;

        -- Only upsert when details were supplied. Billing an existing customer passes
        -- the id alone, and must not overwrite their record with nulls.
        IF NULLIF(TRIM(COALESCE(p_customer ->> 'business_name', '')), '') IS NOT NULL THEN
            v_customer := erp_upsert_customer(
                p_seller_id     => p_seller_id,
                p_customer_id   => v_customer_id,
                p_business_name => p_customer ->> 'business_name',
                p_phone_number  => p_customer ->> 'phone_number',
                p_owner_name    => p_customer ->> 'owner_name',
                p_email         => p_customer ->> 'email',
                p_gst_number    => p_customer ->> 'gst_number',
                p_state_code    => p_customer ->> 'state_code',
                p_address       => CASE WHEN jsonb_typeof(p_customer -> 'address') = 'object'
                                        THEN p_customer -> 'address' END,
                -- 'manual' is the column's own default and therefore known to satisfy
                -- any CHECK on customer_type. A distinct 'pos' value would be more
                -- informative but risks a constraint violation that has not been
                -- verified against this database; widen the CHECK first if you want it.
                p_customer_type => COALESCE(p_customer ->> 'customer_type', 'manual'),
                -- Derived so the customer upsert is independently replay-safe.
                p_request_id    => CASE WHEN p_request_id IS NULL THEN NULL
                                        ELSE p_request_id || ':customer' END);
        END IF;
    END IF;

    -- Named arguments: erp_create_invoice takes 21 parameters and positional calls
    -- would silently shift if its signature ever changes.
    v_invoice := erp_create_invoice(
        p_seller_id          => p_seller_id,
        p_lines              => p_lines,
        p_customer_id        => v_customer_id,
        p_invoice_type       => 'sales',
        -- Left NULL so erp_create_invoice derives b2b/b2c from the customer's GSTIN
        -- and the interstate split from the seller's GSTIN state.
        p_supply_segment     => NULL,
        p_is_interstate      => NULL,
        p_place_of_supply    => NULL,
        p_invoice_date       => p_invoice_date,
        p_notes              => p_notes,
        p_warehouse_id       => p_warehouse_id,
        -- A counter sale has no prior order, so stock moves now. NULL would resolve to
        -- the same thing; stated explicitly because it is the point of a POS sale.
        p_source_order_id    => NULL,
        p_apply_stock_movement => TRUE,
        p_amount_paid        => p_amount_paid,
        p_payment_method     => p_payment_method,
        p_invoice_number     => p_invoice_number,
        p_device_id          => p_device_id,
        p_created_offline_at => p_created_offline_at,
        p_created_by         => p_created_by,
        p_request_id         => p_request_id);

    RETURN v_invoice || jsonb_build_object('customer', v_customer);
END;
$$;

COMMENT ON FUNCTION erp_create_pos_sale IS
    'Counter sale in one transaction: optional customer upsert plus erp_create_invoice. '
    'Lets the POS queue a single offline action, so a new customer and the invoice that '
    'references them can never sync out of order.';


-- -----------------------------------------------------------------------------
-- 3. Grants — same policy as 20260901 section 6.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_upsert_customer','erp_create_pos_sale')
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn); END IF;
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 4. Summary
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_n INT;
BEGIN
    SELECT COUNT(*) INTO v_n
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname='public' AND p.proname IN ('erp_upsert_customer','erp_create_pos_sale');

    IF v_n = 2 THEN
        RAISE NOTICE 'Customer + POS sale commands installed. Next: repoint app/pos/page.tsx.';
    ELSE
        RAISE WARNING 'Expected 2 functions, found %', v_n;
    END IF;
END;
$$;
