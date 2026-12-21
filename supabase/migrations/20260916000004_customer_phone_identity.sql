-- =============================================================================
-- Customer identity by phone number
--
-- Adds UNIQUE (seller_id, phone_number) and makes erp_upsert_customer resolve an
-- existing customer by phone before inserting, so two devices that add the same
-- walk-in offline converge on one record instead of creating duplicates.
-- =============================================================================
--
-- WHY THE INDEX ALONE IS NOT ENOUGH
--
-- The index without resolution would make things WORSE, not better. Two devices add
-- the same customer offline, each with its own client-generated id. Both sales queue.
-- The first syncs. The second hits the unique index and raises 23505 — and because
-- erp_create_pos_sale wraps the customer upsert and the invoice in ONE transaction,
-- the whole sale rolls back. A real bill, already printed and handed over, would never
-- reach the server and would retry forever.
--
-- So the constraint and the resolution have to land together. That is why this
-- migration supersedes the erp_upsert_customer and erp_create_pos_sale definitions from
-- 20260916000003 rather than only adding an index.
--
-- WHY (seller_id, phone_number) AND NOT seller_id
--
-- seller_id alone would cap each seller at one customer. Uniqueness has to be WITHIN a
-- seller, because the same retail shop is routinely a customer of several distributors,
-- so one phone number legitimately appears once per seller. This matches every other
-- identity constraint in the schema: warehouses_seller_code_unique,
-- suppliers_seller_code_unique, invoices_seller_number_unique,
-- payments_seller_number_unique, uq_products_seller_barcode.
--
-- CONSEQUENCE FOR THE CLIENT
--
-- When resolution kicks in, the canonical customer id differs from the one the device
-- generated. The invoice is attached to the canonical row, which is correct, but the
-- device's local cache still holds its own id. The returned payload therefore carries
-- both `customer_id` (canonical) and `requested_id`, plus `resolved_by_phone`, so a
-- caller can reconcile. Offline, lib/services/offline-sync.ts discards RPC results, so
-- the local copy stays stale until the next online customer fetch prunes it — the same
-- behaviour pruneCachedProducts() provides for products.
--
-- Verified before writing: the duplicate check over (seller_id, TRIM(phone_number))
-- returned no rows, so the index can be created without merging anything.
--
-- Requires: 20260916000003. Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Normalise, then constrain
--
-- Trim first so the index cannot be defeated by trailing whitespace, and so the
-- equality lookup in erp_upsert_customer matches what is stored. Done before the
-- index is created, in case trimming itself reveals a collision.
-- -----------------------------------------------------------------------------
UPDATE customers
   SET phone_number = TRIM(phone_number)
 WHERE phone_number IS DISTINCT FROM TRIM(phone_number);

DO $$
DECLARE v_dupes BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_dupes FROM (
        SELECT seller_id, phone_number
          FROM customers
         WHERE phone_number <> ''
         GROUP BY seller_id, phone_number
        HAVING COUNT(*) > 1
    ) d;

    IF v_dupes > 0 THEN
        RAISE EXCEPTION
            '% (seller_id, phone_number) duplicates exist. Merge them first: repoint '
            'invoices.customer_id and payments.customer_id at the surviving row, then '
            're-run.', v_dupes;
    END IF;
END;
$$;

-- Partial: rows carrying an empty phone are legacy and must not collide with each
-- other. erp_upsert_customer now requires a phone, so no new blanks are created.
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_seller_phone
    ON customers (seller_id, phone_number)
    WHERE phone_number <> '';

COMMENT ON INDEX uq_customers_seller_phone IS
    'A phone number identifies a customer within one seller. Not globally unique: the '
    'same shop can be a customer of several sellers.';


-- -----------------------------------------------------------------------------
-- 2. erp_upsert_customer — supersedes the 20260916000003 definition
--
-- Resolution order:
--   1. an existing customer of this seller with the same phone  -> update that row
--   2. otherwise insert using the caller's client-generated id
--
-- Returns the CANONICAL id, which may differ from the one passed in.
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
    v_target_id UUID;
    v_owner     UUID;
    v_phone     TEXT := NULLIF(TRIM(COALESCE(p_phone_number, '')), '');
    v_name      TEXT := NULLIF(TRIM(COALESCE(p_business_name, '')), '');
    v_gstin     TEXT := NULLIF(TRIM(COALESCE(p_gst_number, '')), '');
    v_state     TEXT;
    v_created   BOOLEAN := FALSE;
    v_result    JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_customer_id IS NULL THEN
        RAISE EXCEPTION 'customer id is required (generate it on the client)'
            USING ERRCODE = '22004';
    END IF;

    IF v_name IS NULL THEN
        RAISE EXCEPTION 'business_name is required' USING ERRCODE = '22004';
    END IF;

    -- customers.phone_number is NOT NULL, so omitting it would store ''. Required
    -- instead: the phone is now the identity key, and a row without one can never be
    -- found or de-duplicated. Bill a customer who will not give details as an
    -- anonymous walk-in (no customer at all) rather than saving a blank record.
    IF v_phone IS NULL THEN
        RAISE EXCEPTION 'phone_number is required to save a customer; bill an anonymous '
                        'walk-in with no customer instead'
            USING ERRCODE = '22004';
    END IF;

    -- A GSTIN encodes its state in the leading two digits. Derived rather than typed
    -- twice, which also avoids tripping customers_gst_state_consistent.
    v_state := COALESCE(
        NULLIF(TRIM(COALESCE(p_state_code, '')), ''),
        CASE WHEN v_gstin ~ '^[0-9]{2}' THEN LEFT(v_gstin, 2) END);

    -- 1. Same phone under this seller? That IS this customer, whatever id the device
    --    generated. This is what stops two offline devices producing duplicates.
    SELECT id INTO v_target_id
      FROM customers
     WHERE seller_id = p_seller_id AND phone_number = v_phone
     LIMIT 1;

    -- 2. Otherwise insert under the caller's id.
    IF v_target_id IS NULL THEN
        BEGIN
            INSERT INTO customers (
                id, seller_id, business_name, phone_number, owner_name, email,
                gst_number, state_code, address, customer_type, status)
            VALUES (
                p_customer_id, p_seller_id, v_name, v_phone,
                NULLIF(TRIM(COALESCE(p_owner_name, '')), ''),
                NULLIF(TRIM(COALESCE(p_email, '')), ''),
                v_gstin, v_state, COALESCE(p_address, '{}'::JSONB),
                COALESCE(NULLIF(TRIM(COALESCE(p_customer_type, '')), ''), 'manual'),
                'active');

            v_target_id := p_customer_id;
            v_created := TRUE;
        EXCEPTION WHEN unique_violation THEN
            -- Either a concurrent session just inserted this phone, or the id itself
            -- already exists. Re-resolve by phone; if that finds nothing the collision
            -- was on the primary key, so target that row and treat this as an edit.
            SELECT id INTO v_target_id
              FROM customers
             WHERE seller_id = p_seller_id AND phone_number = v_phone
             LIMIT 1;

            IF v_target_id IS NULL THEN
                v_target_id := p_customer_id;
            END IF;
        END;
    END IF;

    -- Ownership is checked explicitly: this function is SECURITY DEFINER, so RLS does
    -- not apply to its own statements and a guessed id would otherwise let a caller
    -- overwrite another seller's customer.
    SELECT seller_id INTO v_owner FROM customers WHERE id = v_target_id;

    IF v_owner IS NULL THEN
        RAISE EXCEPTION 'Customer % could not be created', p_customer_id USING ERRCODE = 'P0002';
    END IF;

    IF v_owner <> p_seller_id THEN
        RAISE EXCEPTION 'Customer % belongs to another seller', v_target_id
            USING ERRCODE = '42501';
    END IF;

    IF NOT v_created THEN
        -- Only fields the caller actually supplied, so a hurried counter edit cannot
        -- blank details captured elsewhere.
        UPDATE customers
           SET business_name = COALESCE(v_name, business_name),
               phone_number  = COALESCE(v_phone, phone_number),
               owner_name    = COALESCE(NULLIF(TRIM(COALESCE(p_owner_name,'')),''), owner_name),
               email         = COALESCE(NULLIF(TRIM(COALESCE(p_email,'')),''),      email),
               gst_number    = COALESCE(v_gstin, gst_number),
               state_code    = COALESCE(v_state, state_code),
               address       = COALESCE(p_address, address),
               updated_at    = NOW()
         WHERE id = v_target_id AND seller_id = p_seller_id;
    END IF;

    SELECT jsonb_build_object(
               'customer_id',       c.id,
               'requested_id',      p_customer_id,
               'resolved_by_phone', c.id <> p_customer_id,
               'business_name',     c.business_name,
               'phone_number',      c.phone_number,
               'gst_number',        c.gst_number,
               'state_code',        c.state_code,
               'created',           v_created)
      INTO v_result
      FROM customers c WHERE c.id = v_target_id;

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'upsert_customer', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION erp_upsert_customer IS
    'Idempotent customer insert-or-update. Resolves an existing customer by '
    '(seller_id, phone_number) first, so offline devices with different client-generated '
    'ids converge on one record. Returns the canonical customer_id, which may differ '
    'from the requested one.';


-- -----------------------------------------------------------------------------
-- 3. erp_create_pos_sale — supersedes the 20260916000003 definition
--
-- Only change: the invoice is attached to the id erp_upsert_customer RESOLVED, not the
-- id the device generated. Without this, a resolved duplicate would leave the invoice
-- pointing at a customer row that was never inserted, and erp_create_invoice would
-- raise P0002 for a customer that does exist under another id.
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
        -- the id alone and must not overwrite their record.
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
                -- 'manual' is the column default and therefore known to satisfy any
                -- CHECK on customer_type. Widen that CHECK before using a 'pos' value.
                p_customer_type => COALESCE(p_customer ->> 'customer_type', 'manual'),
                p_request_id    => CASE WHEN p_request_id IS NULL THEN NULL
                                        ELSE p_request_id || ':customer' END);

            -- Use the canonical id. It differs from v_customer_id whenever an existing
            -- customer was matched by phone.
            v_customer_id := (v_customer ->> 'customer_id')::UUID;
        END IF;
    END IF;

    -- Named arguments: erp_create_invoice takes 21 parameters and a positional call
    -- would shift silently if its signature ever changed.
    v_invoice := erp_create_invoice(
        p_seller_id          => p_seller_id,
        p_lines              => p_lines,
        p_customer_id        => v_customer_id,
        p_invoice_type       => 'sales',
        -- NULL so erp_create_invoice derives b2b/b2c from the customer's GSTIN and the
        -- interstate split from the seller's GSTIN state. One place, one rule.
        p_supply_segment     => NULL,
        p_is_interstate      => NULL,
        p_place_of_supply    => NULL,
        p_invoice_date       => p_invoice_date,
        p_notes              => p_notes,
        p_warehouse_id       => p_warehouse_id,
        p_source_order_id    => NULL,
        -- A counter sale has no prior order, so stock moves now.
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


-- -----------------------------------------------------------------------------
-- 4. Summary
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes
                    WHERE schemaname='public' AND indexname='uq_customers_seller_phone') THEN
        RAISE WARNING 'uq_customers_seller_phone was not created';
    ELSE
        RAISE NOTICE 'Customer phone identity ready. Next: repoint app/pos/page.tsx.';
    END IF;
END;
$$;
