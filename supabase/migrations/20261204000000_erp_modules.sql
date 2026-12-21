-- ERP modules: quotations, purchase orders (save + goods receipt), RFQs, expenses,
-- employees, payroll and company (document) settings.
--
-- Every table is seller-scoped like the rest of the ERP (seller_id = auth.uid(), RLS
-- "<table>_seller_isolation", seller_id defaults to the caller). Nothing here touches a
-- table owned by the retailer app; products / customers / suppliers / warehouses are
-- only referenced, and every reference is checked to belong to the same seller.
--
-- Documents with money and lines (quotations, purchase orders) are written through
-- SECURITY DEFINER commands so the header, the lines and the totals change in one
-- transaction and the number comes from erp_next_document_number. Goods receipt posts
-- stock through erp_apply_stock_movement, so the ledger, the rollup on
-- products.stock_available and the average cost stay correct.
--
-- Stock adjustments need no table: they are inventory_transactions rows with
-- reference_type = 'stock_adjustment' (written by erp_apply_stock_movement).
--
-- Depends on: 20260831000000 (suppliers, warehouses, purchase_orders), 20260901000000
-- (erp_next_document_number, erp_apply_stock_movement, erp_assert_seller_owner),
-- 20260916000012 (sales_orders), 20261031000000 (erp_require_same_seller,
-- erp_lookup_operation, erp_is_service_caller), 20261031000002 (erp_financial_year_label).

-- -----------------------------------------------------------------------------
-- 0. Purchase order quantities: fractional units (kg, litre) like the inventory tables
-- -----------------------------------------------------------------------------
ALTER TABLE purchase_order_items ALTER COLUMN quantity TYPE NUMERIC(14,3);
ALTER TABLE purchase_order_items ALTER COLUMN received_quantity TYPE NUMERIC(14,3);
ALTER TABLE purchase_order_items ALTER COLUMN received_quantity SET DEFAULT 0;
ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS unit TEXT;
ALTER TABLE purchase_order_items ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS rfq_id UUID;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_orders_status_check') THEN
        UPDATE purchase_orders SET status = 'draft' WHERE status IS NULL
            OR status NOT IN ('draft','sent','partially_received','received','cancelled');
        ALTER TABLE purchase_orders ADD CONSTRAINT purchase_orders_status_check
            CHECK (status IN ('draft','sent','partially_received','received','cancelled'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_order_items_received_check') THEN
        ALTER TABLE purchase_order_items ADD CONSTRAINT purchase_order_items_received_check
            CHECK (received_quantity >= 0 AND received_quantity <= quantity);
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quotations (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id         UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    quotation_number  TEXT NOT NULL,
    customer_id       UUID REFERENCES customers(id) ON DELETE SET NULL,
    quotation_date    DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE,
    valid_until       DATE,
    status            TEXT NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft','sent','accepted','rejected','expired','converted')),
    subtotal          NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount_amount   NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_amount        NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    notes             TEXT,
    terms_conditions  TEXT,
    sales_order_id    UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
    created_by        UUID,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT quotations_seller_number_unique UNIQUE (seller_id, quotation_number),
    CONSTRAINT quotations_valid_after_date CHECK (valid_until IS NULL OR valid_until >= quotation_date)
);
CREATE INDEX IF NOT EXISTS idx_quotations_seller ON quotations (seller_id, quotation_date DESC);

CREATE TABLE IF NOT EXISTS quotation_items (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_id        UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    product_id          UUID REFERENCES products(id) ON DELETE SET NULL,
    description         TEXT NOT NULL,
    unit                TEXT,
    quantity            NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
    unit_price          NUMERIC(14,2) NOT NULL CHECK (unit_price >= 0),
    discount_percentage NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_percentage BETWEEN 0 AND 100),
    tax_rate            NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate BETWEEN 0 AND 100),
    taxable_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    tax_amount          NUMERIC(14,2) NOT NULL DEFAULT 0,
    total_amount        NUMERIC(14,2) NOT NULL DEFAULT 0,
    sort_order          INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation ON quotation_items (quotation_id);

CREATE TABLE IF NOT EXISTS rfqs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id          UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    rfq_number         TEXT NOT NULL,
    title              TEXT NOT NULL,
    required_by        DATE,
    status             TEXT NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft','sent','closed','awarded','cancelled')),
    notes              TEXT,
    awarded_quote_id   UUID,
    purchase_order_id  UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
    created_by         UUID,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT rfqs_seller_number_unique UNIQUE (seller_id, rfq_number)
);
CREATE INDEX IF NOT EXISTS idx_rfqs_seller ON rfqs (seller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rfq_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rfq_id      UUID NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
    product_id  UUID REFERENCES products(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    unit        TEXT,
    quantity    NUMERIC(14,3) NOT NULL CHECK (quantity > 0),
    sort_order  INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_rfq_items_rfq ON rfq_items (rfq_id);

-- One supplier's reply. line_prices = {"<rfq_item_id>": unit_price, ...}.
CREATE TABLE IF NOT EXISTS rfq_quotes (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rfq_id         UUID NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
    supplier_id    UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    line_prices    JSONB NOT NULL DEFAULT '{}'::JSONB,
    total_amount   NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    delivery_days  INT CHECK (delivery_days IS NULL OR delivery_days >= 0),
    valid_until    DATE,
    notes          TEXT,
    status         TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','accepted','rejected')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT rfq_quotes_one_per_supplier UNIQUE (rfq_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS expenses (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id        UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    expense_number   TEXT NOT NULL,
    expense_date     DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE,
    category         TEXT NOT NULL,
    description      TEXT NOT NULL,
    supplier_id      UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    vendor_name      TEXT,
    amount           NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    tax_amount       NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    payment_method   TEXT,
    reference_number TEXT,
    status           TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','unpaid')),
    notes            TEXT,
    created_by       UUID,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT expenses_seller_number_unique UNIQUE (seller_id, expense_number),
    CONSTRAINT expenses_tax_within_amount CHECK (tax_amount <= amount)
);
CREATE INDEX IF NOT EXISTS idx_expenses_seller ON expenses (seller_id, expense_date DESC);

CREATE TABLE IF NOT EXISTS employees (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id        UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    employee_code    TEXT NOT NULL,
    full_name        TEXT NOT NULL,
    phone            TEXT,
    email            TEXT,
    designation      TEXT,
    department       TEXT,
    date_of_joining  DATE,
    employment_type  TEXT NOT NULL DEFAULT 'full_time'
                     CHECK (employment_type IN ('full_time','part_time','contract','daily_wage')),
    status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','terminated')),
    monthly_salary   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (monthly_salary >= 0),
    allowances       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (allowances >= 0),
    pan              TEXT,
    uan              TEXT,
    bank_account     TEXT,
    bank_ifsc        TEXT,
    address          TEXT,
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT employees_seller_code_unique UNIQUE (seller_id, employee_code)
);
CREATE INDEX IF NOT EXISTS idx_employees_seller ON employees (seller_id, status);

CREATE TABLE IF NOT EXISTS payroll_records (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id         UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    employee_id       UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    period_month      DATE NOT NULL CHECK (EXTRACT(DAY FROM period_month) = 1),
    working_days      NUMERIC(5,1) NOT NULL DEFAULT 26 CHECK (working_days > 0),
    paid_days         NUMERIC(5,1) NOT NULL DEFAULT 26 CHECK (paid_days >= 0),
    basic             NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (basic >= 0),
    allowances        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (allowances >= 0),
    overtime          NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (overtime >= 0),
    bonus             NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (bonus >= 0),
    pf                NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (pf >= 0),
    esi               NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (esi >= 0),
    professional_tax  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (professional_tax >= 0),
    tds               NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tds >= 0),
    other_deductions  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (other_deductions >= 0),
    gross_pay         NUMERIC(12,2) GENERATED ALWAYS AS (basic + allowances + overtime + bonus) STORED,
    total_deductions  NUMERIC(12,2) GENERATED ALWAYS AS (pf + esi + professional_tax + tds + other_deductions) STORED,
    net_pay           NUMERIC(12,2) GENERATED ALWAYS AS
                      ((basic + allowances + overtime + bonus) - (pf + esi + professional_tax + tds + other_deductions)) STORED,
    status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','paid')),
    paid_on           DATE,
    payment_method    TEXT,
    notes             TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT payroll_one_per_employee_month UNIQUE (employee_id, period_month),
    CONSTRAINT payroll_paid_days_within CHECK (paid_days <= working_days),
    CONSTRAINT payroll_net_not_negative CHECK (
        (basic + allowances + overtime + bonus) >= (pf + esi + professional_tax + tds + other_deductions)),
    CONSTRAINT payroll_paid_has_date CHECK (status <> 'paid' OR paid_on IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_payroll_seller_month ON payroll_records (seller_id, period_month DESC);

-- Document preferences. Business identity (name, GSTIN, address) stays in
-- seller_details, which invoicing already reads (erp_seller_state_code).
CREATE TABLE IF NOT EXISTS company_settings (
    seller_id              UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    contact_phone          TEXT,
    contact_email          TEXT,
    bank_name              TEXT,
    bank_account           TEXT,
    bank_ifsc              TEXT,
    upi_id                 TEXT,
    default_payment_terms  TEXT,
    quotation_valid_days   INT NOT NULL DEFAULT 15 CHECK (quotation_valid_days BETWEEN 1 AND 365),
    invoice_terms          TEXT,
    invoice_footer         TEXT,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. Row level security
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_table TEXT;
    v_child TEXT[][] := ARRAY[
        ARRAY['quotation_items', 'quotations', 'quotation_id'],
        ARRAY['rfq_items',       'rfqs',       'rfq_id'],
        ARRAY['rfq_quotes',      'rfqs',       'rfq_id']
    ];
    i INT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY['quotations','rfqs','expenses','employees','payroll_records','company_settings'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_table);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_table || '_seller_isolation', v_table);
        EXECUTE format($f$
            CREATE POLICY %I ON %I FOR ALL TO authenticated
                USING (seller_id = auth.uid()) WITH CHECK (seller_id = auth.uid())
        $f$, v_table || '_seller_isolation', v_table);
        EXECUTE format('REVOKE ALL ON %I FROM anon', v_table);
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO authenticated', v_table);
    END LOOP;
    FOR i IN 1 .. array_length(v_child, 1) LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_child[i][1]);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_child[i][1] || '_seller_isolation', v_child[i][1]);
        EXECUTE format($f$
            CREATE POLICY %I ON %I FOR ALL TO authenticated
                USING (EXISTS (SELECT 1 FROM %I p WHERE p.id = %I.%I AND p.seller_id = auth.uid()))
                WITH CHECK (EXISTS (SELECT 1 FROM %I p WHERE p.id = %I.%I AND p.seller_id = auth.uid()))
        $f$, v_child[i][1] || '_seller_isolation', v_child[i][1],
             v_child[i][2], v_child[i][1], v_child[i][3],
             v_child[i][2], v_child[i][1], v_child[i][3]);
        EXECUTE format('REVOKE ALL ON %I FROM anon', v_child[i][1]);
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO authenticated', v_child[i][1]);
    END LOOP;
END;
$$;

-- Money documents: lines and totals only through the commands below.
REVOKE INSERT, UPDATE, DELETE ON quotation_items FROM authenticated;
REVOKE INSERT ON quotations FROM authenticated;
-- quotations: the client may still change status / notes / terms / validity directly,
-- and delete drafts (trigger below). Column-level UPDATE grants make that explicit.
REVOKE UPDATE ON quotations FROM authenticated;
GRANT UPDATE (status, notes, terms_conditions, valid_until, updated_at) ON quotations TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Tenancy guards and housekeeping triggers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_guard_module_refs()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_seller UUID;
BEGIN
    IF TG_TABLE_NAME = 'quotations' THEN
        PERFORM erp_require_same_seller('customers', NEW.customer_id, NEW.seller_id, 'Customer');
        PERFORM erp_require_same_seller('sales_orders', NEW.sales_order_id, NEW.seller_id, 'Sales order');
    ELSIF TG_TABLE_NAME = 'expenses' THEN
        PERFORM erp_require_same_seller('suppliers', NEW.supplier_id, NEW.seller_id, 'Supplier');
    ELSIF TG_TABLE_NAME = 'rfqs' THEN
        PERFORM erp_require_same_seller('purchase_orders', NEW.purchase_order_id, NEW.seller_id, 'Purchase order');
    ELSIF TG_TABLE_NAME IN ('rfq_items', 'rfq_quotes') THEN
        SELECT seller_id INTO v_seller FROM rfqs WHERE id = NEW.rfq_id;
        IF TG_TABLE_NAME = 'rfq_items' THEN
            PERFORM erp_require_same_seller('products', NEW.product_id, v_seller, 'Product');
        ELSE
            PERFORM erp_require_same_seller('suppliers', NEW.supplier_id, v_seller, 'Supplier');
        END IF;
    ELSIF TG_TABLE_NAME = 'payroll_records' THEN
        SELECT seller_id INTO v_seller FROM employees WHERE id = NEW.employee_id;
        IF v_seller IS DISTINCT FROM NEW.seller_id THEN
            RAISE EXCEPTION 'Employee % belongs to another seller', NEW.employee_id USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DO $$
DECLARE v_table TEXT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY['quotations','expenses','rfqs','rfq_items','rfq_quotes','payroll_records'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', 'trg_guard_' || v_table || '_refs', v_table);
        EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON %I
                        FOR EACH ROW EXECUTE FUNCTION erp_guard_module_refs()', 'trg_guard_' || v_table || '_refs', v_table);
    END LOOP;
    FOREACH v_table IN ARRAY ARRAY['quotations','rfqs','expenses','employees','payroll_records','company_settings'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', 'trg_' || v_table || '_touch', v_table);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I
                        FOR EACH ROW EXECUTE FUNCTION erp_touch_updated_at()', 'trg_' || v_table || '_touch', v_table);
    END LOOP;
END;
$$;

-- A paid payroll record is history: it can no longer be edited or deleted.
CREATE OR REPLACE FUNCTION erp_guard_paid_payroll()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.status = 'paid' THEN
        RAISE EXCEPTION 'A paid payroll record cannot be changed' USING ERRCODE = '42501';
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_paid_payroll ON payroll_records;
CREATE TRIGGER trg_guard_paid_payroll BEFORE UPDATE OR DELETE ON payroll_records
    FOR EACH ROW EXECUTE FUNCTION erp_guard_paid_payroll();

-- Only draft quotations can be deleted by a client; sent/accepted ones are records.
CREATE OR REPLACE FUNCTION erp_guard_quotation_delete()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.status <> 'draft' AND NOT erp_is_service_caller() THEN
        RAISE EXCEPTION 'Only draft quotations can be deleted; reject or let it expire instead'
            USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_quotation_delete ON quotations;
CREATE TRIGGER trg_guard_quotation_delete BEFORE DELETE ON quotations
    FOR EACH ROW EXECUTE FUNCTION erp_guard_quotation_delete();

-- Purchase orders: only drafts can be deleted (a sent/received PO is a record).
CREATE OR REPLACE FUNCTION erp_guard_po_delete()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.status <> 'draft' AND NOT erp_is_service_caller() THEN
        RAISE EXCEPTION 'Only draft purchase orders can be deleted; cancel it instead'
            USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_po_delete ON purchase_orders;
CREATE TRIGGER trg_guard_po_delete BEFORE DELETE ON purchase_orders
    FOR EACH ROW EXECUTE FUNCTION erp_guard_po_delete();

-- -----------------------------------------------------------------------------
-- 4. Line maths shared by quotations and purchase orders
-- -----------------------------------------------------------------------------
-- p_lines: [{product_id?, description?, unit?, quantity, unit_price?, discount_percentage?,
--            tax_rate?}]. Missing price / tax / unit / description come from the product.
-- Prices are tax-EXCLUSIVE on these documents (tax is added on top).
CREATE OR REPLACE FUNCTION erp_resolve_lines(p_seller_id UUID, p_lines JSONB)
RETURNS TABLE (
    product_id UUID, description TEXT, unit TEXT, quantity NUMERIC, unit_price NUMERIC,
    discount_percentage NUMERIC, tax_rate NUMERIC, taxable_amount NUMERIC, tax_amount NUMERIC,
    total_amount NUMERIC, sort_order INT)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_line JSONB;
    v_idx INT := 0;
    -- Scalars, not a RECORD: a free-text line has no product, and reading a field of an
    -- unassigned RECORD raises.
    v_pname TEXT;
    v_punit TEXT;
    v_pprice NUMERIC;
    v_prate NUMERIC;
    v_pid UUID;
    v_qty NUMERIC;
    v_price NUMERIC;
    v_disc NUMERIC;
    v_rate NUMERIC;
    v_gross NUMERIC;
BEGIN
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'At least one line is required' USING ERRCODE = '22023';
    END IF;
    FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        v_idx := v_idx + 1;
        v_pid := NULLIF(v_line->>'product_id', '')::UUID;
        v_pname := NULL; v_punit := NULL; v_pprice := NULL; v_prate := NULL;
        IF v_pid IS NOT NULL THEN
            SELECT p.name, p.unit, p.price, p.tax_rate INTO v_pname, v_punit, v_pprice, v_prate
              FROM products p WHERE p.id = v_pid AND p.seller_id = p_seller_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Line %: product % is not one of your products', v_idx, v_pid
                    USING ERRCODE = '42501';
            END IF;
        END IF;
        v_qty := (v_line->>'quantity')::NUMERIC;
        IF v_qty IS NULL OR v_qty <= 0 THEN
            RAISE EXCEPTION 'Line %: quantity must be greater than 0', v_idx USING ERRCODE = '22023';
        END IF;
        v_price := COALESCE(NULLIF(v_line->>'unit_price', '')::NUMERIC, v_pprice);
        IF v_price IS NULL OR v_price < 0 THEN
            RAISE EXCEPTION 'Line %: price is required', v_idx USING ERRCODE = '22023';
        END IF;
        v_disc := COALESCE(NULLIF(v_line->>'discount_percentage', '')::NUMERIC, 0);
        IF v_disc < 0 OR v_disc > 100 THEN
            RAISE EXCEPTION 'Line %: discount must be between 0 and 100', v_idx USING ERRCODE = '22023';
        END IF;
        v_rate := COALESCE(NULLIF(v_line->>'tax_rate', '')::NUMERIC, v_prate, 0);
        IF v_rate < 0 OR v_rate > 100 THEN
            RAISE EXCEPTION 'Line %: tax rate must be between 0 and 100', v_idx USING ERRCODE = '22023';
        END IF;
        v_gross := ROUND(v_qty * v_price, 2);
        product_id := v_pid;
        description := COALESCE(NULLIF(TRIM(v_line->>'description'), ''), v_pname);
        IF description IS NULL THEN
            RAISE EXCEPTION 'Line %: description is required', v_idx USING ERRCODE = '22023';
        END IF;
        unit := COALESCE(NULLIF(TRIM(v_line->>'unit'), ''), v_punit);
        quantity := v_qty;
        unit_price := v_price;
        discount_percentage := v_disc;
        tax_rate := v_rate;
        taxable_amount := ROUND(v_gross * (1 - v_disc / 100), 2);
        tax_amount := ROUND(taxable_amount * v_rate / 100, 2);
        total_amount := taxable_amount + tax_amount;
        sort_order := v_idx;
        RETURN NEXT;
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. erp_save_quotation — create or replace a draft quotation (header + lines)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_quotation(
    p_seller_id       UUID,
    p_lines           JSONB,
    p_quotation_id    UUID    DEFAULT NULL,
    p_customer_id     UUID    DEFAULT NULL,
    p_quotation_date  DATE    DEFAULT NULL,
    p_valid_until     DATE    DEFAULT NULL,
    p_notes           TEXT    DEFAULT NULL,
    p_terms           TEXT    DEFAULT NULL,
    p_created_by      UUID    DEFAULT NULL,
    p_request_id      TEXT    DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_id UUID := p_quotation_id;
    v_number TEXT;
    v_status TEXT;
    v_date DATE := COALESCE(p_quotation_date, CURRENT_DATE);
    v_valid DATE;
    v_days INT;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'save_quotation', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    PERFORM erp_require_same_seller('customers', p_customer_id, p_seller_id, 'Customer');

    SELECT COALESCE(cs.quotation_valid_days, 15) INTO v_days FROM company_settings cs WHERE cs.seller_id = p_seller_id;
    v_valid := COALESCE(p_valid_until, v_date + COALESCE(v_days, 15));

    IF v_id IS NULL THEN
        v_number := erp_next_document_number(p_seller_id, 'quotation', 'QT', erp_financial_year_label(v_date));
        INSERT INTO quotations (seller_id, quotation_number, customer_id, quotation_date, valid_until,
                                notes, terms_conditions, created_by)
        VALUES (p_seller_id, v_number, p_customer_id, v_date, v_valid, p_notes, p_terms, p_created_by)
        RETURNING id INTO v_id;
    ELSE
        SELECT status, quotation_number INTO v_status, v_number
          FROM quotations WHERE id = v_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Quotation % not found', v_id USING ERRCODE = 'P0002'; END IF;
        IF v_status <> 'draft' THEN
            RAISE EXCEPTION 'Only draft quotations can be edited (this one is %)', v_status USING ERRCODE = '42501';
        END IF;
        UPDATE quotations SET customer_id = p_customer_id, quotation_date = v_date, valid_until = v_valid,
               notes = p_notes, terms_conditions = p_terms
         WHERE id = v_id;
        DELETE FROM quotation_items WHERE quotation_id = v_id;
    END IF;

    INSERT INTO quotation_items (quotation_id, product_id, description, unit, quantity, unit_price,
                                 discount_percentage, tax_rate, taxable_amount, tax_amount, total_amount, sort_order)
    SELECT v_id, l.product_id, l.description, l.unit, l.quantity, l.unit_price, l.discount_percentage,
           l.tax_rate, l.taxable_amount, l.tax_amount, l.total_amount, l.sort_order
      FROM erp_resolve_lines(p_seller_id, p_lines) l;

    UPDATE quotations q SET
        subtotal        = t.gross,
        discount_amount = t.gross - t.taxable,
        tax_amount      = t.tax,
        total_amount    = t.taxable + t.tax
      FROM (SELECT COALESCE(SUM(ROUND(quantity * unit_price, 2)), 0) gross,
                   COALESCE(SUM(taxable_amount), 0) taxable, COALESCE(SUM(tax_amount), 0) tax
              FROM quotation_items WHERE quotation_id = v_id) t
     WHERE q.id = v_id;

    SELECT jsonb_build_object('quotation_id', q.id, 'quotation_number', q.quotation_number,
                              'total_amount', q.total_amount)
      INTO v_result FROM quotations q WHERE q.id = v_id;
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'save_quotation', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Accepted quotation -> confirmed sales order (erp_create_sales_order), linked both ways.
CREATE OR REPLACE FUNCTION erp_convert_quotation_to_sales_order(
    p_seller_id UUID, p_quotation_id UUID, p_created_by UUID DEFAULT NULL, p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_q RECORD;
    v_lines JSONB;
    v_so JSONB;
    v_so_id UUID;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    SELECT * INTO v_q FROM quotations WHERE id = p_quotation_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Quotation % not found', p_quotation_id USING ERRCODE = 'P0002'; END IF;
    IF v_q.sales_order_id IS NOT NULL THEN
        RETURN jsonb_build_object('sales_order_id', v_q.sales_order_id, 'already_converted', TRUE);
    END IF;
    IF v_q.status NOT IN ('sent', 'accepted', 'draft') THEN
        RAISE EXCEPTION 'A % quotation cannot be converted', v_q.status USING ERRCODE = '42501';
    END IF;
    SELECT jsonb_agg(jsonb_build_object(
               'product_id', product_id, 'description', description, 'unit', unit,
               'quantity', quantity, 'unit_price', unit_price,
               'discount_percentage', discount_percentage, 'tax_rate', tax_rate)
             ORDER BY sort_order)
      INTO v_lines FROM quotation_items WHERE quotation_id = p_quotation_id;
    v_so := erp_create_sales_order(
        p_seller_id => p_seller_id, p_lines => v_lines, p_customer_id => v_q.customer_id,
        p_status => 'confirmed', p_reference_number => v_q.quotation_number,
        p_notes => 'From quotation ' || v_q.quotation_number, p_created_by => p_created_by,
        p_request_id => COALESCE(p_request_id, 'quotation:' || p_quotation_id::TEXT));
    v_so_id := (v_so->>'sales_order_id')::UUID;
    UPDATE quotations SET status = 'converted', sales_order_id = v_so_id WHERE id = p_quotation_id;
    RETURN v_so || jsonb_build_object('quotation_id', p_quotation_id);
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Purchase orders: save draft, goods receipt
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_save_purchase_order(
    p_seller_id      UUID,
    p_lines          JSONB,
    p_po_id          UUID DEFAULT NULL,
    p_supplier_id    UUID DEFAULT NULL,
    p_warehouse_id   UUID DEFAULT NULL,
    p_order_date     DATE DEFAULT NULL,
    p_expected_date  DATE DEFAULT NULL,
    p_notes          TEXT DEFAULT NULL,
    p_rfq_id         UUID DEFAULT NULL,
    p_created_by     UUID DEFAULT NULL,
    p_request_id     TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_id UUID := p_po_id;
    v_status TEXT;
    v_date DATE := COALESCE(p_order_date, CURRENT_DATE);
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NOT NULL THEN
        v_existing := erp_lookup_operation(p_seller_id, 'save_purchase_order', p_request_id);
        IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;
    END IF;
    IF p_supplier_id IS NULL THEN
        RAISE EXCEPTION 'Choose a supplier for the purchase order' USING ERRCODE = '22023';
    END IF;
    PERFORM erp_require_same_seller('suppliers', p_supplier_id, p_seller_id, 'Supplier');
    PERFORM erp_require_same_seller('warehouses', p_warehouse_id, p_seller_id, 'Warehouse');
    IF p_expected_date IS NOT NULL AND p_expected_date < v_date THEN
        RAISE EXCEPTION 'Expected delivery cannot be before the order date' USING ERRCODE = '22023';
    END IF;

    IF v_id IS NULL THEN
        INSERT INTO purchase_orders (seller_id, po_number, supplier_id, warehouse_id, order_date,
                                     expected_delivery_date, status, notes, rfq_id, created_by)
        VALUES (p_seller_id,
                erp_next_document_number(p_seller_id, 'purchase_order', 'PO', erp_financial_year_label(v_date)),
                p_supplier_id, COALESCE(p_warehouse_id, erp_ensure_default_warehouse(p_seller_id)),
                v_date, p_expected_date, 'draft', p_notes, p_rfq_id, p_created_by)
        RETURNING id INTO v_id;
    ELSE
        SELECT status INTO v_status FROM purchase_orders WHERE id = v_id AND seller_id = p_seller_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order % not found', v_id USING ERRCODE = 'P0002'; END IF;
        IF v_status <> 'draft' THEN
            RAISE EXCEPTION 'Only draft purchase orders can be edited (this one is %)', v_status USING ERRCODE = '42501';
        END IF;
        UPDATE purchase_orders SET supplier_id = p_supplier_id,
               warehouse_id = COALESCE(p_warehouse_id, warehouse_id), order_date = v_date,
               expected_delivery_date = p_expected_date, notes = p_notes, updated_at = NOW()
         WHERE id = v_id;
        DELETE FROM purchase_order_items WHERE purchase_order_id = v_id;
    END IF;

    INSERT INTO purchase_order_items (purchase_order_id, product_id, description, unit, quantity,
                                      unit_price, discount_percentage, discount_amount, tax_rate,
                                      tax_amount, total_amount, sort_order, received_quantity)
    SELECT v_id, l.product_id, l.description, l.unit, l.quantity, l.unit_price, l.discount_percentage,
           ROUND(l.quantity * l.unit_price, 2) - l.taxable_amount, l.tax_rate, l.tax_amount,
           l.total_amount, l.sort_order, 0
      FROM erp_resolve_lines(p_seller_id, p_lines) l;

    UPDATE purchase_orders po SET
        subtotal = t.taxable, discount_amount = t.disc, tax_amount = t.tax, total_amount = t.total
      FROM (SELECT COALESCE(SUM(total_amount - tax_amount), 0) taxable, COALESCE(SUM(discount_amount), 0) disc,
                   COALESCE(SUM(tax_amount), 0) tax, COALESCE(SUM(total_amount), 0) total
              FROM purchase_order_items WHERE purchase_order_id = v_id) t
     WHERE po.id = v_id;

    SELECT jsonb_build_object('purchase_order_id', id, 'po_number', po_number, 'total_amount', total_amount)
      INTO v_result FROM purchase_orders WHERE id = v_id;
    IF p_request_id IS NOT NULL THEN
        INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
        VALUES (p_seller_id, 'save_purchase_order', p_request_id, v_result)
        ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    END IF;
    RETURN v_result;
END;
$$;

-- Goods receipt. p_lines: [{item_id, quantity}] (quantity received now). Lines that
-- reference a product add stock at the PO's unit price (moving average cost); free-text
-- lines are only marked received.
CREATE OR REPLACE FUNCTION erp_receive_purchase_order(
    p_seller_id UUID, p_po_id UUID, p_lines JSONB, p_created_by UUID DEFAULT NULL,
    p_request_id TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
DECLARE
    v_existing JSONB;
    v_po RECORD;
    v_line JSONB;
    v_item RECORD;
    v_qty NUMERIC;
    v_received NUMERIC := 0;
    v_open NUMERIC;
    v_status TEXT;
    v_result JSONB;
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    IF p_request_id IS NULL THEN
        RAISE EXCEPTION 'p_request_id is required for a goods receipt' USING ERRCODE = '22023';
    END IF;
    v_existing := erp_lookup_operation(p_seller_id, 'receive_purchase_order', p_request_id);
    IF v_existing IS NOT NULL THEN RETURN v_existing || jsonb_build_object('idempotent_replay', TRUE); END IF;

    SELECT * INTO v_po FROM purchase_orders WHERE id = p_po_id AND seller_id = p_seller_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order % not found', p_po_id USING ERRCODE = 'P0002'; END IF;
    IF v_po.status IN ('cancelled', 'received') THEN
        RAISE EXCEPTION 'This purchase order is % and cannot receive goods', v_po.status USING ERRCODE = '42501';
    END IF;
    IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
        RAISE EXCEPTION 'Enter at least one received quantity' USING ERRCODE = '22023';
    END IF;

    FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
        v_qty := (v_line->>'quantity')::NUMERIC;
        IF v_qty IS NULL OR v_qty = 0 THEN CONTINUE; END IF;
        IF v_qty < 0 THEN RAISE EXCEPTION 'Received quantity cannot be negative' USING ERRCODE = '22023'; END IF;
        SELECT * INTO v_item FROM purchase_order_items
         WHERE id = (v_line->>'item_id')::UUID AND purchase_order_id = p_po_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Line % is not on this purchase order', v_line->>'item_id' USING ERRCODE = 'P0002'; END IF;
        v_open := v_item.quantity - COALESCE(v_item.received_quantity, 0);
        IF v_qty > v_open THEN
            RAISE EXCEPTION '%: only % left to receive', v_item.description, v_open USING ERRCODE = '23514';
        END IF;
        IF v_item.product_id IS NOT NULL THEN
            PERFORM erp_apply_stock_movement(
                p_seller_id, v_item.product_id,
                COALESCE(v_po.warehouse_id, erp_ensure_default_warehouse(p_seller_id)), 'in', v_qty,
                CASE WHEN v_item.quantity > 0 THEN ROUND((v_item.total_amount - v_item.tax_amount) / v_item.quantity, 4) END,
                'purchase_order', p_po_id, NULL, NULL,
                'Received on ' || v_po.po_number, p_created_by, 0);
        END IF;
        UPDATE purchase_order_items SET received_quantity = COALESCE(received_quantity, 0) + v_qty WHERE id = v_item.id;
        v_received := v_received + v_qty;
    END LOOP;
    IF v_received = 0 THEN
        RAISE EXCEPTION 'Enter at least one received quantity' USING ERRCODE = '22023';
    END IF;

    SELECT CASE WHEN bool_and(received_quantity >= quantity) THEN 'received' ELSE 'partially_received' END
      INTO v_status FROM purchase_order_items WHERE purchase_order_id = p_po_id;
    UPDATE purchase_orders SET status = v_status,
           received_at = CASE WHEN v_status = 'received' THEN NOW() ELSE received_at END,
           updated_at = NOW()
     WHERE id = p_po_id;

    v_result := jsonb_build_object('purchase_order_id', p_po_id, 'status', v_status, 'received_quantity', v_received);
    INSERT INTO erp_operation_log (seller_id, operation, request_id, result)
    VALUES (p_seller_id, 'receive_purchase_order', p_request_id, v_result)
    ON CONFLICT (seller_id, operation, request_id) DO NOTHING;
    RETURN v_result;
END;
$$;

-- Client-side status changes on POs: only these transitions, never into a receipt state.
CREATE OR REPLACE FUNCTION erp_guard_po_status()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF erp_is_service_caller() OR NOT erp_is_api_role() OR NEW.status IS NOT DISTINCT FROM OLD.status THEN
        RETURN NEW;
    END IF;
    IF NOT ((OLD.status = 'draft' AND NEW.status IN ('sent', 'cancelled'))
         OR (OLD.status = 'sent'  AND NEW.status IN ('draft', 'cancelled'))) THEN
        RAISE EXCEPTION 'A purchase order cannot go from % to %', OLD.status, NEW.status USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_po_status ON purchase_orders;
CREATE TRIGGER trg_guard_po_status BEFORE UPDATE OF status ON purchase_orders
    FOR EACH ROW EXECUTE FUNCTION erp_guard_po_status();

-- -----------------------------------------------------------------------------
-- 7. Numbers for client-written records (RFQ, expense, employee code)
-- -----------------------------------------------------------------------------
-- Same sequence table and FY period as invoices; one call per new record.
CREATE OR REPLACE FUNCTION erp_next_module_number(p_seller_id UUID, p_kind TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
SET timezone = 'Asia/Kolkata'
AS $$
BEGIN
    PERFORM erp_assert_seller_owner(p_seller_id);
    RETURN CASE p_kind
        WHEN 'rfq'      THEN erp_next_document_number(p_seller_id, 'rfq', 'RFQ', erp_financial_year_label(CURRENT_DATE))
        WHEN 'expense'  THEN erp_next_document_number(p_seller_id, 'expense', 'EXP', erp_financial_year_label(CURRENT_DATE))
        -- Employee codes do not reset per year.
        WHEN 'employee' THEN erp_next_document_number(p_seller_id, 'employee', 'EMP', 'all')
        ELSE NULL END;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. Grants
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_save_quotation', 'erp_convert_quotation_to_sales_order',
                             'erp_save_purchase_order', 'erp_receive_purchase_order',
                             'erp_next_module_number', 'erp_resolve_lines')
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
-- erp_resolve_lines is internal (called by the commands above).
REVOKE EXECUTE ON FUNCTION erp_resolve_lines(UUID, JSONB) FROM authenticated;
