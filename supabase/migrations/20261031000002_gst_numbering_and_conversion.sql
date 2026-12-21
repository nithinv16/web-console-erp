-- =============================================================================
-- GST-compliant numbering, sales-order invoicing, GST return storage, rate limiting
-- (audit 2026-10-31, follow-up)
-- =============================================================================
--
-- GENERATED in part: erp_create_invoice and erp_create_credit_note below are the
-- 20261031000001 definitions with numbering changes marked [20261031b].
--
-- 1. Invoice / credit-note numbers follow CGST Rule 46(b): at most 16 characters, a
--    consecutive series unique per FINANCIAL YEAR (the old series reset daily and ran to
--    17-37 characters, e.g. INV-AB12-20261031-0001).
--        online invoice   INV/2627/000123      (15)
--        offline invoice  AB12/2627/00042      (15, per-device series)
--        credit note      CN/2627/000007       (14)
--    Bills already printed offline in the old INV-<device>-YYYYMMDD-NNNN shape are still
--    accepted when their queued request syncs, so nothing in flight is lost.
-- 2. erp_convert_sales_order_to_invoice: invoices a confirmed sales order in one
--    transaction (moving stock, which sales orders never do) and links the two. The old
--    header comment in 20260916000012 promised this via source_order_id, which points at
--    marketplace orders and could not work.
-- 3. gst_returns / gstr_cache: the tables lib/services/gst-filing.ts and
--    reconciliation/gst-reconciliation.ts read and write. Neither existed, so every GST
--    return screen failed.
-- 4. erp_rate_limit_hit: a fixed-window counter shared by every server instance, for the
--    API's per-user limits (the in-memory limiter only counted per instance).
--
-- Requires 20261031000001. Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Numbering helpers
-- -----------------------------------------------------------------------------
-- '2627' for any date in 1 Apr 2026 .. 31 Mar 2027.
CREATE OR REPLACE FUNCTION erp_financial_year_label(p_date DATE)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp
AS $$
    SELECT lpad((CASE WHEN extract(month FROM p_date) >= 4
                      THEN extract(year FROM p_date) ELSE extract(year FROM p_date) - 1 END
                 % 100)::INT::TEXT, 2, '0')
        || lpad(((CASE WHEN extract(month FROM p_date) >= 4
                       THEN extract(year FROM p_date) ELSE extract(year FROM p_date) - 1 END
                  + 1) % 100)::INT::TEXT, 2, '0');
$$;

-- PREFIX/FY/NNNNNN from the seller's per-FY series. Refuses a number GST would reject.
CREATE OR REPLACE FUNCTION erp_next_gst_number(
    p_seller_id UUID, p_doc_type TEXT, p_prefix TEXT, p_fy TEXT, p_width INT DEFAULT 6)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_next   BIGINT;
    v_number TEXT;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_prefix !~ '^[A-Z0-9]{1,4}$' OR p_fy !~ '^[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid GST number prefix % or financial year %', p_prefix, p_fy
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO erp_document_sequences (seller_id, doc_type, period, last_value)
    VALUES (p_seller_id, p_doc_type, 'FY' || p_fy, 1)
    ON CONFLICT (seller_id, doc_type, period)
    DO UPDATE SET last_value = erp_document_sequences.last_value + 1
    RETURNING last_value INTO v_next;

    v_number := p_prefix || '/' || p_fy || '/'
             || lpad(v_next::TEXT, GREATEST(p_width, length(v_next::TEXT)), '0');

    IF length(v_number) > 16 THEN
        RAISE EXCEPTION 'Document series % exhausted for FY %: % exceeds the 16-character GST limit',
            p_doc_type, p_fy, v_number USING ERRCODE = '22023';
    END IF;

    RETURN v_number;
END;
$$;


-- -----------------------------------------------------------------------------
-- 2. Links between sales orders and invoices
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.sales_orders') IS NULL THEN
        RAISE EXCEPTION 'sales_orders is missing; apply 20260916000012 first';
    END IF;
END;
$$;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS source_sales_order_id UUID
    REFERENCES sales_orders(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_source_sales_order
    ON invoices (source_sales_order_id) WHERE source_sales_order_id IS NOT NULL;

ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS invoice_id UUID
    REFERENCES invoices(id) ON DELETE SET NULL;
ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS invoiced_at TIMESTAMPTZ;


-- -----------------------------------------------------------------------------
-- 3. GST returns
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gst_returns (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- The seller (= auth user id) in this deployment; the service calls it company_id.
    company_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    return_type            TEXT NOT NULL
        CHECK (return_type IN ('GSTR1','GSTR2A','GSTR2B','GSTR3B','GSTR9','GSTR9C')),
    tax_period             DATE NOT NULL,
    -- 'filed' here means "approved by the CA, ready to file"; the ARN below records that
    -- it was actually filed on the GST portal.
    status                 TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','under_review','approved','filed','rejected')),
    prepared_date          TIMESTAMPTZ,
    filed_date             TIMESTAMPTZ,
    acknowledgement_number TEXT
        CHECK (acknowledgement_number IS NULL OR acknowledgement_number ~ '^[A-Z]{2}[0-9]{2}[0-9A-Z]{11}$'),
    rejection_reason       TEXT,
    return_data            JSONB NOT NULL DEFAULT '{}'::JSONB,
    validation_errors      JSONB NOT NULL DEFAULT '[]'::JSONB,
    ca_id                  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ca_comments            TEXT,
    ca_approved_date       TIMESTAMPTZ,
    created_by             UUID DEFAULT auth.uid(),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT gst_returns_one_per_period UNIQUE (company_id, return_type, tax_period)
);

CREATE INDEX IF NOT EXISTS idx_gst_returns_company_period ON gst_returns (company_id, tax_period DESC);
CREATE INDEX IF NOT EXISTS idx_gst_returns_ca ON gst_returns (ca_id) WHERE ca_id IS NOT NULL;

ALTER TABLE gst_returns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gst_returns_owner_all ON gst_returns;
DROP POLICY IF EXISTS gst_returns_ca_read ON gst_returns;
DROP POLICY IF EXISTS gst_returns_ca_review ON gst_returns;
CREATE POLICY gst_returns_owner_all ON gst_returns
    FOR ALL TO authenticated
    USING (company_id = auth.uid()) WITH CHECK (company_id = auth.uid());
-- The CA assigned to a return may read it and record a review decision, nothing else.
CREATE POLICY gst_returns_ca_read ON gst_returns
    FOR SELECT TO authenticated USING (ca_id = auth.uid());
CREATE POLICY gst_returns_ca_review ON gst_returns
    FOR UPDATE TO authenticated
    USING (ca_id = auth.uid() AND status = 'under_review')
    WITH CHECK (ca_id = auth.uid() AND status IN ('under_review','filed','approved','rejected'));
REVOKE ALL ON gst_returns FROM anon;

DROP TRIGGER IF EXISTS trg_gst_returns_touch ON gst_returns;
CREATE TRIGGER trg_gst_returns_touch BEFORE UPDATE ON gst_returns
    FOR EACH ROW EXECUTE FUNCTION erp_touch_updated_at();

CREATE TABLE IF NOT EXISTS gstr_cache (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    gstr_type   TEXT NOT NULL CHECK (gstr_type IN ('GSTR2A','GSTR2B')),
    tax_period  TEXT NOT NULL,
    entries     JSONB NOT NULL DEFAULT '[]'::JSONB,
    source      TEXT NOT NULL DEFAULT 'upload' CHECK (source IN ('upload','portal')),
    fetched_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT gstr_cache_one_per_period UNIQUE (company_id, gstr_type, tax_period)
);
ALTER TABLE gstr_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gstr_cache_owner_all ON gstr_cache;
CREATE POLICY gstr_cache_owner_all ON gstr_cache
    FOR ALL TO authenticated
    USING (company_id = auth.uid()) WITH CHECK (company_id = auth.uid());
REVOKE ALL ON gstr_cache FROM anon;


-- -----------------------------------------------------------------------------
-- 4. Shared rate limiter
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS erp_rate_limits (
    subject      TEXT NOT NULL,
    scope        TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    hits         INT NOT NULL DEFAULT 0,
    PRIMARY KEY (subject, scope)
);
ALTER TABLE erp_rate_limits ENABLE ROW LEVEL SECURITY;  -- no policies: functions only
REVOKE ALL ON erp_rate_limits FROM anon, authenticated;

-- Count one hit for the caller in `p_scope`; fixed window. The subject is always the
-- verified JWT subject, never a caller-supplied value.
CREATE OR REPLACE FUNCTION erp_rate_limit_hit(p_scope TEXT, p_limit INT, p_window_seconds INT)
RETURNS JSONB LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_subject TEXT := auth.uid()::TEXT;
    v_hits    INT;
    v_start   TIMESTAMPTZ;
    v_window  INTERVAL;
BEGIN
    IF v_subject IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;
    IF p_scope IS NULL OR p_scope !~ '^[a-z0-9:_./-]{1,64}$'
       OR p_limit NOT BETWEEN 1 AND 100000 OR p_window_seconds NOT BETWEEN 1 AND 86400 THEN
        RAISE EXCEPTION 'Invalid rate limit parameters' USING ERRCODE = '22023';
    END IF;

    v_window := make_interval(secs => p_window_seconds);

    INSERT INTO erp_rate_limits AS r (subject, scope, window_start, hits)
    VALUES (v_subject, p_scope, NOW(), 1)
    ON CONFLICT (subject, scope) DO UPDATE
       SET hits         = CASE WHEN r.window_start <= NOW() - v_window THEN 1 ELSE r.hits + 1 END,
           window_start = CASE WHEN r.window_start <= NOW() - v_window THEN NOW() ELSE r.window_start END
    RETURNING hits, window_start INTO v_hits, v_start;

    RETURN jsonb_build_object(
        'allowed',     v_hits <= p_limit,
        'remaining',   GREATEST(p_limit - v_hits, 0),
        'retry_after', CASE WHEN v_hits <= p_limit THEN 0
                            ELSE GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_start + v_window - NOW())))::INT) END);
END;
$$;


-- erp_create_invoice: 20261031000001 + [20261031b] numbering
CREATE OR REPLACE FUNCTION erp_create_invoice(
    p_seller_id          UUID,
    p_lines              JSONB,
    p_customer_id        UUID        DEFAULT NULL,
    p_supplier_id        UUID        DEFAULT NULL,
    p_invoice_type       TEXT        DEFAULT 'sales',
    p_supply_segment     TEXT        DEFAULT NULL,
    p_is_interstate      BOOLEAN     DEFAULT NULL,
    p_place_of_supply    TEXT        DEFAULT NULL,
    p_invoice_date       DATE        DEFAULT NULL,
    p_due_date           DATE        DEFAULT NULL,
    p_payment_terms      TEXT        DEFAULT NULL,
    p_notes              TEXT        DEFAULT NULL,
    p_warehouse_id       UUID        DEFAULT NULL,
    p_source_order_id    UUID        DEFAULT NULL,
    p_apply_stock_movement BOOLEAN   DEFAULT NULL,
    p_amount_paid        NUMERIC     DEFAULT 0,
    p_payment_method     TEXT        DEFAULT NULL,
    p_invoice_number     TEXT        DEFAULT NULL,
    p_device_id          TEXT        DEFAULT NULL,
    p_created_offline_at TIMESTAMPTZ DEFAULT NULL,
    p_created_by         UUID        DEFAULT NULL,
    p_request_id         TEXT        DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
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
            total_amount, sort_order, tax_rate_source, price_includes_tax)
        VALUES (
            v_invoice_id, v_product_id, v_label, v_hsn, v_unit,
            v_qty, v_price, v_disc_pct, v_disc_amt,
            v_taxable, v_rate, v_tax,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_cgst,
            CASE WHEN v_interstate THEN 0 ELSE v_rate / 2 END, v_sgst,
            CASE WHEN v_interstate THEN v_rate ELSE 0 END, v_igst,
            v_line_total, v_sort, v_rate_source, v_inclusive);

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
$$;

-- erp_create_credit_note: 20261031000001 + [20261031b] numbering
CREATE OR REPLACE FUNCTION erp_create_credit_note(
    p_seller_id    UUID,
    p_invoice_id   UUID,
    p_lines        JSONB,
    p_reason       TEXT    DEFAULT NULL,
    p_credit_date  DATE    DEFAULT NULL,
    p_restock      BOOLEAN DEFAULT TRUE,
    p_warehouse_id UUID    DEFAULT NULL,
    p_created_by   UUID    DEFAULT NULL,
    p_request_id   TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing   JSONB;
    v_invoice    RECORD;
    v_item       RECORD;
    v_elem       JSONB;
    v_item_id    UUID;
    v_product_id UUID;
    v_matches    INT;
    v_cn_id      UUID;
    v_cn_number  TEXT;
    v_date       DATE := COALESCE(p_credit_date, CURRENT_DATE);
    v_warehouse  UUID;
    v_segment    TEXT;
    v_interstate BOOLEAN;
    v_sort       INT := 0;

    v_qty        NUMERIC(14,3);
    v_prev_qty   NUMERIC(14,3);
    v_remaining  NUMERIC(14,3);
    v_ratio      NUMERIC;
    v_full       BOOLEAN;
    v_prev       RECORD;

    v_taxable    NUMERIC(14,2);
    v_cgst       NUMERIC(14,2);
    v_sgst       NUMERIC(14,2);
    v_igst       NUMERIC(14,2);
    v_cess       NUMERIC(14,2);
    v_disc       NUMERIC(14,2);
    v_tax        NUMERIC(14,2);
    v_line       NUMERIC(14,2);

    v_sum_taxable NUMERIC(15,2) := 0;
    v_sum_cgst    NUMERIC(15,2) := 0;
    v_sum_sgst    NUMERIC(15,2) := 0;
    v_sum_igst    NUMERIC(15,2) := 0;
    v_sum_cess    NUMERIC(15,2) := 0;
    v_sum_disc    NUMERIC(15,2) := 0;
    v_total       NUMERIC(15,2);
    v_applied     NUMERIC(15,2);
    v_result      JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'create_credit_note', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'A credit note needs at least one line' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_invoice FROM invoices
     WHERE id = p_invoice_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_invoice IS NULL THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id USING ERRCODE = 'P0002';
    END IF;
    IF v_invoice.reverses_invoice_id IS NOT NULL THEN
        RAISE EXCEPTION '% is itself a credit note', v_invoice.invoice_number USING ERRCODE = '23514';
    END IF;
    IF v_invoice.status IN ('cancelled', 'draft') THEN
        RAISE EXCEPTION 'Cannot credit a % invoice', v_invoice.status USING ERRCODE = '23514';
    END IF;

    v_segment := COALESCE(v_invoice.supply_segment, 'b2c') || '_credit';
    v_interstate := COALESCE(v_invoice.igst_amount, 0) > 0;

    -- [20261031b] Per-financial-year GST series: CN/<FY>/NNNNNN.
    v_cn_number := erp_next_gst_number(p_seller_id, 'credit_note', 'CN',
                                       erp_financial_year_label(v_date), 6);

    IF p_restock THEN
        IF p_warehouse_id IS NOT NULL THEN
            IF NOT EXISTS (SELECT 1 FROM warehouses
                            WHERE id = p_warehouse_id AND seller_id = p_seller_id) THEN
                RAISE EXCEPTION 'Warehouse % not found for this seller', p_warehouse_id
                    USING ERRCODE = 'P0002';
            END IF;
            v_warehouse := p_warehouse_id;
        ELSE
            v_warehouse := erp_ensure_default_warehouse(p_seller_id);
        END IF;
    END IF;

    INSERT INTO invoices (
        seller_id, invoice_number, invoice_type, customer_id, supplier_id,
        reverses_invoice_id, invoice_date, due_date, status,
        supply_segment, place_of_supply, buyer_name, buyer_gstin, billing_address, created_by,
        notes, subtotal, taxable_amount, tax_amount, total_amount, paid_amount)
    VALUES (
        p_seller_id, v_cn_number, v_invoice.invoice_type, v_invoice.customer_id,
        v_invoice.supplier_id, p_invoice_id, v_date, v_date, 'sent',
        v_segment, v_invoice.place_of_supply, v_invoice.buyer_name, v_invoice.buyer_gstin,
        v_invoice.billing_address, p_created_by,
        'Credit note for ' || v_invoice.invoice_number || COALESCE('. Reason: ' || p_reason, ''),
        0, 0, 0, 0, 0)
    RETURNING id INTO v_cn_id;

    FOR v_elem IN SELECT line FROM jsonb_array_elements(p_lines) AS t(line)
    LOOP
        v_sort := v_sort + 1;
        v_item_id    := NULLIF(v_elem ->> 'invoice_item_id', '')::UUID;
        v_product_id := NULLIF(v_elem ->> 'product_id', '')::UUID;

        IF v_item_id IS NULL AND v_product_id IS NOT NULL THEN
            SELECT COUNT(*), MIN(id::TEXT)::UUID INTO v_matches, v_item_id
              FROM invoice_items WHERE invoice_id = p_invoice_id AND product_id = v_product_id;
            IF v_matches = 0 THEN
                RAISE EXCEPTION 'Line %: product % is not on invoice %', v_sort, v_product_id,
                    v_invoice.invoice_number USING ERRCODE = 'P0002';
            ELSIF v_matches > 1 THEN
                RAISE EXCEPTION 'Line %: product % appears on % lines of %; pass invoice_item_id',
                    v_sort, v_product_id, v_matches, v_invoice.invoice_number USING ERRCODE = '22023';
            END IF;
        END IF;

        IF v_item_id IS NULL THEN
            RAISE EXCEPTION 'Line %: invoice_item_id is required', v_sort USING ERRCODE = '22023';
        END IF;

        SELECT * INTO v_item FROM invoice_items
         WHERE id = v_item_id AND invoice_id = p_invoice_id;
        IF v_item IS NULL THEN
            RAISE EXCEPTION 'Line %: % is not a line of invoice %', v_sort, v_item_id,
                v_invoice.invoice_number USING ERRCODE = 'P0002';
        END IF;

        v_qty := COALESCE(NULLIF(v_elem ->> 'quantity', '')::NUMERIC, 0);
        IF v_qty <= 0 THEN
            RAISE EXCEPTION 'Line %: quantity must be greater than 0', v_sort USING ERRCODE = '22023';
        END IF;

        -- What has already been credited against this line (earlier notes, and earlier
        -- lines of this note), excluding cancelled notes.
        SELECT COALESCE(SUM(-ci.quantity), 0)        AS qty,
               COALESCE(SUM(-ci.taxable_amount), 0)  AS taxable,
               COALESCE(SUM(-ci.cgst_amount), 0)     AS cgst,
               COALESCE(SUM(-ci.sgst_amount), 0)     AS sgst,
               COALESCE(SUM(-ci.igst_amount), 0)     AS igst,
               COALESCE(SUM(-COALESCE(ci.cess_amount, 0)), 0) AS cess,
               COALESCE(SUM(-COALESCE(ci.discount_amount, 0)), 0) AS disc
          INTO v_prev
          FROM invoice_items ci
          JOIN invoices cn ON cn.id = ci.invoice_id
         WHERE ci.reverses_item_id = v_item.id AND cn.status <> 'cancelled';

        v_prev_qty  := v_prev.qty;
        v_remaining := v_item.quantity - v_prev_qty;
        IF v_qty > v_remaining THEN
            RAISE EXCEPTION 'Line % (%): only % of % remain creditable, requested %',
                v_sort, v_item.description, v_remaining, v_item.quantity, v_qty
                USING ERRCODE = '23514';
        END IF;

        -- The last unit takes the remainder exactly, so prorating never leaves paise behind.
        v_full  := v_qty = v_remaining;
        v_ratio := v_qty / v_item.quantity;

        IF v_full THEN
            v_taxable := COALESCE(v_item.taxable_amount, 0) - v_prev.taxable;
            v_cgst    := COALESCE(v_item.cgst_amount, 0)    - v_prev.cgst;
            v_sgst    := COALESCE(v_item.sgst_amount, 0)    - v_prev.sgst;
            v_igst    := COALESCE(v_item.igst_amount, 0)    - v_prev.igst;
            v_cess    := COALESCE(v_item.cess_amount, 0)    - v_prev.cess;
            v_disc    := COALESCE(v_item.discount_amount, 0) - v_prev.disc;
        ELSE
            -- Prorate what the customer was CHARGED for the line, then take tax as the
            -- difference: prorating taxable and tax separately drifts by a paisa on
            -- tax-inclusive lines (e.g. half of 169.49 + 30.51 would credit 100.01).
            v_line    := ROUND(COALESCE(v_item.total_amount, 0) * v_ratio, 2);
            v_taxable := ROUND(COALESCE(v_item.taxable_amount, 0) * v_ratio, 2);
            v_cess    := ROUND(COALESCE(v_item.cess_amount, 0)    * v_ratio, 2);
            v_disc    := ROUND(COALESCE(v_item.discount_amount, 0) * v_ratio, 2);
            v_tax     := v_line - v_taxable - v_cess;
            IF COALESCE(v_item.igst_amount, 0) <> 0 THEN
                v_igst := v_tax; v_cgst := 0; v_sgst := 0;
            ELSE
                v_igst := 0;
                v_sgst := ROUND(v_tax / 2.0, 2);
                v_cgst := v_tax - v_sgst;
            END IF;
        END IF;
        v_tax := v_cgst + v_sgst + v_igst;

        INSERT INTO invoice_items (
            invoice_id, product_id, description, hsn_code, unit,
            quantity, unit_price, discount_percentage, discount_amount,
            taxable_amount, tax_rate, tax_amount,
            cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_amount,
            total_amount, sort_order, tax_rate_source, price_includes_tax, reverses_item_id)
        VALUES (
            v_cn_id, v_item.product_id, v_item.description, v_item.hsn_code, v_item.unit,
            -v_qty, v_item.unit_price, v_item.discount_percentage, -v_disc,
            -v_taxable, v_item.tax_rate, -v_tax,
            v_item.cgst_rate, -v_cgst, v_item.sgst_rate, -v_sgst, v_item.igst_rate, -v_igst, -v_cess,
            -(v_taxable + v_tax + v_cess), v_sort, v_item.tax_rate_source, v_item.price_includes_tax,
            v_item.id);

        v_sum_taxable := v_sum_taxable + v_taxable;
        v_sum_cgst    := v_sum_cgst + v_cgst;
        v_sum_sgst    := v_sum_sgst + v_sgst;
        v_sum_igst    := v_sum_igst + v_igst;
        v_sum_cess    := v_sum_cess + v_cess;
        v_sum_disc    := v_sum_disc + v_disc;

        -- Goods came back (sales) or went back (purchase). Valued at current average cost.
        IF p_restock AND v_item.product_id IS NOT NULL THEN
            PERFORM erp_apply_stock_movement(
                p_seller_id, v_item.product_id, v_warehouse,
                CASE WHEN v_invoice.invoice_type = 'purchase' THEN 'out' ELSE 'in' END,
                v_qty, NULL, 'credit_note', v_cn_id, NULL, NULL,
                'Return on credit note ' || v_cn_number, p_created_by, 0);
        END IF;
    END LOOP;

    v_total := v_sum_taxable + v_sum_cgst + v_sum_sgst + v_sum_igst + v_sum_cess;

    UPDATE invoices
       SET subtotal        = -v_sum_taxable,
           taxable_amount  = -v_sum_taxable,
           discount_amount = -v_sum_disc,
           cgst_amount     = -v_sum_cgst,
           sgst_amount     = -v_sum_sgst,
           igst_amount     = -v_sum_igst,
           cess_amount     = -v_sum_cess,
           tax_amount      = -(v_sum_cgst + v_sum_sgst + v_sum_igst),
           round_off       = 0,
           total_amount    = -v_total,
           updated_at      = NOW()
     WHERE id = v_cn_id;

    -- The original was rounded to the rupee; a full credit of every line can exceed its
    -- total by that round-off, so the amount applied is capped at what is left.
    v_applied := LEAST(v_total,
                       COALESCE(v_invoice.total_amount, 0) - COALESCE(v_invoice.credited_amount, 0));

    UPDATE invoices
       SET credited_amount = COALESCE(credited_amount, 0) + v_applied,
           status = erp_settlement_status(status, total_amount, paid_amount,
                                          COALESCE(credited_amount, 0) + v_applied),
           updated_at = NOW()
     WHERE id = p_invoice_id;

    v_result := jsonb_build_object(
        'credit_note_id',     v_cn_id,
        'credit_note_number', v_cn_number,
        'reverses_invoice',   p_invoice_id,
        'supply_segment',     v_segment,
        'is_interstate',      v_interstate,
        'taxable_amount',     -v_sum_taxable,
        'tax_amount',         -(v_sum_cgst + v_sum_sgst + v_sum_igst),
        'total_amount',       -v_total,
        'applied_to_invoice', v_applied,
        -- Already paid beyond what is now owed: the customer is due a refund.
        'refund_due',         GREATEST(0, COALESCE(v_invoice.paid_amount, 0)
                                          - (COALESCE(v_invoice.total_amount, 0)
                                             - COALESCE(v_invoice.credited_amount, 0) - v_applied)),
        'restocked',          p_restock);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'create_credit_note', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;


-- -----------------------------------------------------------------------------
-- 5. erp_convert_sales_order_to_invoice
-- -----------------------------------------------------------------------------
-- Invoices a confirmed (or later) sales order: same customer, the order's lines at the
-- order's prices, discounts and rates (the order's prices are ex-tax), stock moved now.
-- One sales order produces at most one invoice; calling again returns that invoice.
CREATE OR REPLACE FUNCTION erp_convert_sales_order_to_invoice(
    p_seller_id      UUID,
    p_sales_order_id UUID,
    p_invoice_date   DATE    DEFAULT NULL,
    p_due_date       DATE    DEFAULT NULL,
    p_warehouse_id   UUID    DEFAULT NULL,
    p_created_by     UUID    DEFAULT NULL,
    p_request_id     TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing JSONB;
    v_so       RECORD;
    v_lines    JSONB;
    v_invoice  JSONB;
    v_result   JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);

    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'convert_sales_order', p_request_id);
        IF v_existing IS NOT NULL THEN
            RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE);
        END IF;
    END IF;

    SELECT * INTO v_so FROM sales_orders
     WHERE id = p_sales_order_id AND seller_id = p_seller_id FOR UPDATE;
    IF v_so IS NULL THEN
        RAISE EXCEPTION 'Sales order % not found', p_sales_order_id USING ERRCODE = 'P0002';
    END IF;
    IF v_so.invoice_id IS NOT NULL THEN
        RAISE EXCEPTION 'Sales order % is already invoiced (%)', v_so.so_number,
            (SELECT invoice_number FROM invoices WHERE id = v_so.invoice_id)
            USING ERRCODE = '23505';
    END IF;
    IF v_so.status IN ('draft', 'cancelled') THEN
        RAISE EXCEPTION 'Sales order % is %; confirm it before invoicing', v_so.so_number, v_so.status
            USING ERRCODE = '23514';
    END IF;

    SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'product_id',          i.product_id,
               'description',         i.description,
               'hsn_code',            i.hsn_code,
               'unit',                i.unit,
               'quantity',            i.quantity,
               'unit_price',          i.unit_price,
               'discount_percentage', i.discount_percentage,
               'tax_rate',            i.tax_rate,
               'tax_rate_source',     CASE WHEN i.tax_rate IS NOT NULL THEN 'manual' END,
               'tax_inclusive',       FALSE))
           ORDER BY i.sort_order, i.created_at)
      INTO v_lines
      FROM sales_order_items i
     WHERE i.sales_order_id = v_so.id;

    IF v_lines IS NULL OR jsonb_array_length(v_lines) = 0 THEN
        RAISE EXCEPTION 'Sales order % has no lines', v_so.so_number USING ERRCODE = '22023';
    END IF;

    v_invoice := erp_create_invoice(
        p_seller_id            => p_seller_id,
        p_lines                => v_lines,
        p_customer_id          => v_so.customer_id,
        p_invoice_type         => 'sales',
        p_invoice_date         => p_invoice_date,
        p_due_date             => p_due_date,
        p_payment_terms        => v_so.payment_terms,
        p_notes                => 'Against sales order ' || v_so.so_number
                                  || COALESCE(E'\n' || NULLIF(TRIM(v_so.notes), ''), ''),
        p_warehouse_id         => p_warehouse_id,
        -- A sales order reserves nothing and ships nothing, so the invoice moves the stock.
        p_apply_stock_movement => TRUE,
        p_created_by           => p_created_by,
        p_request_id           => CASE WHEN p_request_id IS NULL THEN NULL
                                       ELSE p_request_id || ':invoice' END);

    UPDATE invoices SET source_sales_order_id = v_so.id
     WHERE id = (v_invoice ->> 'invoice_id')::UUID AND seller_id = p_seller_id;

    UPDATE sales_orders
       SET invoice_id = (v_invoice ->> 'invoice_id')::UUID,
           invoiced_at = NOW(),
           updated_at = NOW()
     WHERE id = v_so.id;

    v_result := v_invoice || jsonb_build_object(
        'sales_order_id', v_so.id, 'so_number', v_so.so_number);

    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'convert_sales_order', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;

    RETURN v_result;
END;
$$;


-- -----------------------------------------------------------------------------
-- 6. Time zone, grants
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn RECORD;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT AS sig, p.proname
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_create_invoice', 'erp_create_credit_note', 'erp_next_gst_number',
                             'erp_convert_sales_order_to_invoice', 'erp_rate_limit_hit',
                             'erp_financial_year_label')
    LOOP
        IF v_fn.proname IN ('erp_create_invoice', 'erp_create_credit_note', 'erp_next_gst_number',
                            'erp_convert_sales_order_to_invoice') THEN
            EXECUTE format('ALTER FUNCTION %s SET timezone = %L', v_fn.sig, 'Asia/Kolkata');
        END IF;
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn.sig);
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn.sig);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', v_fn.sig);
    END LOOP;
END;
$$;

COMMENT ON FUNCTION erp_convert_sales_order_to_invoice IS
    'Invoice a confirmed sales order (one invoice per order), moving stock. Idempotent by p_request_id.';

DO $$
BEGIN
    RAISE NOTICE 'GST numbering (<=16 chars, per FY), sales-order invoicing, gst_returns and the '
                 'shared rate limiter installed.';
END;
$$;
