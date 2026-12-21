-- =============================================================================
-- ERP as an extension of the seller console (shared tables)
-- =============================================================================
--
-- GOAL
--
-- The ERP is an extension of the seller console, not a parallel system. It reads
-- and writes the SAME products / orders / customers rows the console already uses,
-- and only ADDS the capabilities the marketplace schema has no home for:
--
--   * multiple warehouses per seller
--   * per-warehouse stock with a reserved / available split
--   * an inventory movement ledger
--   * purchasing (suppliers, purchase orders)
--   * accounts-receivable invoices with a running balance
--   * manufacturing work orders
--
-- DESIGN CONSEQUENCE OF "MULTIPLE WAREHOUSES"
--
-- `products.stock_available` is a single number with no location dimension, so it
-- cannot hold per-warehouse stock. Therefore:
--
--   * `inventory_stock` (new) is the source of truth for stock per (product,
--     warehouse), including reserved quantity.
--   * `products.stock_available` becomes a DERIVED ROLLUP: a trigger keeps it equal
--     to SUM(available) across the seller's warehouses. The seller console keeps
--     reading `products.stock_available` unchanged and now simply sees an accurate,
--     warehouse-aware total.
--
-- TENANCY
--
--   seller_id = auth.uid() (= seller_details.user_id), the same value products.
--   seller_id and orders.seller_id already store. No data migration of existing
--   rows is required.
--
-- NON-INVASIVE GUARANTEES
--
--   * No existing table is dropped or renamed. No existing column is removed,
--     retyped, or made NOT NULL.
--   * The only mutation of existing tables is:
--       (a) additive nullable columns on `orders` (ERP lifecycle fields), and
--       (b) `products.stock_available` maintained as a rollup by an inventory
--           trigger — a value the console already treats as stock-on-hand.
--   * Every trigger that touches an existing table swallows ERP errors and
--     downgrades them to warnings, so ERP can never break a console/mobile/admin
--     write.
--
-- Idempotent. Run BEFORE 20260901000000_transactional_erp_commands.sql.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Guard
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.products') IS NULL OR to_regclass('public.orders') IS NULL THEN
        RAISE EXCEPTION 'products/orders are missing; this migration extends the existing marketplace schema';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Warehouses (new capability)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS warehouses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(200) NOT NULL,
    address JSONB,
    contact_person VARCHAR(200),
    phone VARCHAR(30),
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT warehouses_seller_code_unique UNIQUE (seller_id, code)
);

CREATE INDEX IF NOT EXISTS idx_warehouses_seller ON warehouses (seller_id);

-- At most one default warehouse per seller.
CREATE UNIQUE INDEX IF NOT EXISTS uq_warehouses_one_default
    ON warehouses (seller_id) WHERE is_default;

-- -----------------------------------------------------------------------------
-- 2. Per-warehouse inventory (new) — keyed to the REAL products.id
--
-- No erp_products mirror: the ERP uses products directly, so there is a single
-- catalogue. Inventory references products(id).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_stock (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 0,
    reserved_quantity INTEGER NOT NULL DEFAULT 0,
    available_quantity INTEGER GENERATED ALWAYS AS (quantity - reserved_quantity) STORED,
    average_cost NUMERIC(12,2) DEFAULT 0,
    last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT inventory_stock_identity_unique UNIQUE (product_id, warehouse_id),
    CONSTRAINT inventory_stock_quantity_non_negative CHECK (quantity >= 0),
    CONSTRAINT inventory_stock_reserved_non_negative CHECK (reserved_quantity >= 0),
    CONSTRAINT inventory_stock_reserved_within_quantity CHECK (reserved_quantity <= quantity)
);

CREATE INDEX IF NOT EXISTS idx_inventory_stock_seller ON inventory_stock (seller_id);
CREATE INDEX IF NOT EXISTS idx_inventory_stock_identity
    ON inventory_stock (seller_id, product_id, warehouse_id);

CREATE TABLE IF NOT EXISTS inventory_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    transaction_type VARCHAR(20) NOT NULL
        CHECK (transaction_type IN ('in', 'out', 'transfer', 'adjustment')),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost NUMERIC(12,2),
    reference_type VARCHAR(50),
    reference_id UUID,
    batch_number VARCHAR(100),
    expiry_date DATE,
    notes TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_transactions_history
    ON inventory_transactions (seller_id, product_id, warehouse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_transactions_reference
    ON inventory_transactions (reference_type, reference_id);

-- -----------------------------------------------------------------------------
-- 3. Extend `orders` with ERP lifecycle fields (additive, nullable)
--
-- The ERP drives fulfilment on the SAME order rows. The marketplace status set is
-- pending/confirmed/shipped/delivered/cancelled; ERP adds picking/packed as a
-- finer-grained sub-state stored separately so existing status logic is untouched.
-- -----------------------------------------------------------------------------
ALTER TABLE orders ADD COLUMN IF NOT EXISTS erp_warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS erp_fulfillment_status VARCHAR(20)
    DEFAULT 'unfulfilled'
    CHECK (erp_fulfillment_status IN ('unfulfilled','reserved','picking','packed','shipped','delivered','cancelled'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS erp_reserved BOOLEAN DEFAULT FALSE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS erp_payment_status VARCHAR(20) DEFAULT 'pending';

-- NOTE: line items in this database live in orders.items (a JSONB array), and the
-- order_items table is empty/legacy. So there are no per-line ERP columns to add;
-- fulfilment is tracked at the order level via orders.erp_fulfillment_status above.
-- The transactional commands read line items from orders.items via
-- erp_order_lines().

-- -----------------------------------------------------------------------------
-- 4. Suppliers and purchasing (new)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    supplier_code VARCHAR(50),
    name VARCHAR(300) NOT NULL,
    contact_person VARCHAR(200),
    email VARCHAR(200),
    phone VARCHAR(30),
    address JSONB,
    gst_number VARCHAR(20),
    pan_number VARCHAR(20),
    payment_terms VARCHAR(100),
    credit_limit NUMERIC(15,2),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT suppliers_seller_code_unique UNIQUE (seller_id, supplier_code)
);

CREATE INDEX IF NOT EXISTS idx_suppliers_seller ON suppliers (seller_id);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    po_number VARCHAR(100) NOT NULL,
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
    order_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_delivery_date DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'draft',
    subtotal NUMERIC(15,2) DEFAULT 0,
    discount_amount NUMERIC(15,2) DEFAULT 0,
    tax_amount NUMERIC(15,2) DEFAULT 0,
    total_amount NUMERIC(15,2) DEFAULT 0,
    notes TEXT,
    created_by UUID,
    approved_by UUID,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT purchase_orders_seller_number_unique UNIQUE (seller_id, po_number)
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_seller_created
    ON purchase_orders (seller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    description TEXT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    received_quantity INTEGER NOT NULL DEFAULT 0,
    unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
    discount_percentage NUMERIC(5,2) DEFAULT 0,
    discount_amount NUMERIC(12,2) DEFAULT 0,
    tax_rate NUMERIC(5,2) DEFAULT 0,
    tax_amount NUMERIC(12,2) DEFAULT 0,
    total_amount NUMERIC(12,2) DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_order_items_order
    ON purchase_order_items (purchase_order_id);

-- -----------------------------------------------------------------------------
-- 5. Invoices and payments (new AR ledger)
--
-- source_order_id links an invoice to the real marketplace order it bills.
-- customer_id references the existing customers table.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    invoice_number VARCHAR(100) NOT NULL,
    invoice_type VARCHAR(20) NOT NULL DEFAULT 'sales'
        CHECK (invoice_type IN ('sales', 'purchase')),
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    source_order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
    purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
    invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    subtotal NUMERIC(15,2) DEFAULT 0,
    discount_amount NUMERIC(15,2) DEFAULT 0,
    tax_amount NUMERIC(15,2) DEFAULT 0,
    total_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
    paid_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
    balance_amount NUMERIC(15,2) GENERATED ALWAYS AS (total_amount - paid_amount) STORED,
    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','sent','partial','paid','overdue','cancelled')),
    payment_terms VARCHAR(100),
    notes TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT invoices_seller_number_unique UNIQUE (seller_id, invoice_number),
    CONSTRAINT invoices_paid_not_negative CHECK (paid_amount >= 0),
    CONSTRAINT invoices_paid_within_total CHECK (paid_amount <= total_amount)
);

CREATE INDEX IF NOT EXISTS idx_invoices_seller_created
    ON invoices (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_status
    ON invoices (seller_id, customer_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_source_order
    ON invoices (source_order_id);

CREATE TABLE IF NOT EXISTS invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    description TEXT,
    quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
    unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
    discount_percentage NUMERIC(5,2) DEFAULT 0,
    discount_amount NUMERIC(12,2) DEFAULT 0,
    tax_rate NUMERIC(5,2) DEFAULT 0,
    tax_amount NUMERIC(12,2) DEFAULT 0,
    total_amount NUMERIC(12,2) DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items (invoice_id);

CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    payment_number VARCHAR(100) NOT NULL,
    payment_type VARCHAR(20) NOT NULL DEFAULT 'received'
        CHECK (payment_type IN ('received', 'made')),
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
    amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(50),
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    reference_number VARCHAR(100),
    notes TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT payments_seller_number_unique UNIQUE (seller_id, payment_number)
);

CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments (invoice_id, seller_id);
CREATE INDEX IF NOT EXISTS idx_payments_seller_date ON payments (seller_id, payment_date DESC);

-- -----------------------------------------------------------------------------
-- 6. Manufacturing (new)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS work_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    work_order_number VARCHAR(100) NOT NULL,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    source_order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
    quantity_to_produce INTEGER NOT NULL CHECK (quantity_to_produce > 0),
    quantity_produced INTEGER NOT NULL DEFAULT 0 CHECK (quantity_produced >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned','released','in_progress','completed','cancelled','on_hold')),
    priority VARCHAR(10) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low','medium','high','urgent')),
    planned_start_date DATE,
    planned_end_date DATE,
    actual_start_date TIMESTAMPTZ,
    actual_end_date TIMESTAMPTZ,
    due_date DATE,
    estimated_cost NUMERIC(15,2),
    actual_cost NUMERIC(15,2),
    notes TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT work_orders_seller_number_unique UNIQUE (seller_id, work_order_number),
    CONSTRAINT work_orders_produced_within_plan CHECK (quantity_produced <= quantity_to_produce)
);

CREATE INDEX IF NOT EXISTS idx_work_orders_seller_status
    ON work_orders (seller_id, status);

-- -----------------------------------------------------------------------------
-- 7. Row Level Security — per seller, fail closed
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_table TEXT;
    -- Child tables reached through their parent: [child, parent, fk column].
    v_child TEXT[][] := ARRAY[
        ARRAY['purchase_order_items', 'purchase_orders', 'purchase_order_id'],
        ARRAY['invoice_items',        'invoices',        'invoice_id']
    ];
    v_c TEXT;   -- child table
    v_p TEXT;   -- parent table
    v_fk TEXT;  -- fk column on the child
    i INT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY[
        'warehouses','inventory_stock','inventory_transactions','suppliers',
        'purchase_orders','invoices','payments','work_orders'
    ] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_table);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_table || '_seller_isolation', v_table);
        EXECUTE format($f$
            CREATE POLICY %I ON %I
                FOR ALL TO authenticated
                USING (seller_id = auth.uid())
                WITH CHECK (seller_id = auth.uid())
        $f$, v_table || '_seller_isolation', v_table);
    END LOOP;

    FOR i IN 1 .. array_length(v_child, 1) LOOP
        -- Index the 2D array element-wise. A slice such as v_child[i:i][1:3]
        -- keeps 2 dimensions, so v_pair[1] would be NULL and format('%I', NULL)
        -- fails with "null values cannot be formatted as an SQL identifier".
        v_c  := v_child[i][1];
        v_p  := v_child[i][2];
        v_fk := v_child[i][3];

        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', v_c);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_c || '_seller_isolation', v_c);
        EXECUTE format($f$
            CREATE POLICY %I ON %I
                FOR ALL TO authenticated
                USING (EXISTS (SELECT 1 FROM %I p WHERE p.id = %I.%I AND p.seller_id = auth.uid()))
                WITH CHECK (EXISTS (SELECT 1 FROM %I p WHERE p.id = %I.%I AND p.seller_id = auth.uid()))
        $f$,
            v_c || '_seller_isolation', v_c,
            v_p, v_c, v_fk,
            v_p, v_c, v_fk);
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. updated_at maintenance
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    v_table TEXT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY[
        'warehouses','suppliers','purchase_orders','invoices','work_orders'
    ] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', 'trg_' || v_table || '_touch', v_table);
        EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I
                          FOR EACH ROW EXECUTE FUNCTION erp_touch_updated_at()',
                       'trg_' || v_table || '_touch', v_table);
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 9. Keep products.stock_available in sync with warehouse stock
--
-- This is what makes the console and the ERP show ONE truth. The console keeps
-- reading products.stock_available; the ERP owns the per-warehouse detail.
-- Wrapped so an ERP-side issue can never break a catalogue write.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_rollup_product_stock(p_product_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_total INTEGER;
BEGIN
    SELECT COALESCE(SUM(available_quantity), 0) INTO v_total
      FROM inventory_stock
     WHERE product_id = p_product_id;

    -- Only touch the rollup column; never anything else on products.
    UPDATE products SET stock_available = v_total WHERE id = p_product_id;
END;
$$;

CREATE OR REPLACE FUNCTION erp_inventory_stock_rollup_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    BEGIN
        IF TG_OP = 'DELETE' THEN
            PERFORM erp_rollup_product_stock(OLD.product_id);
            RETURN OLD;
        ELSE
            PERFORM erp_rollup_product_stock(NEW.product_id);
            IF TG_OP = 'UPDATE' AND NEW.product_id IS DISTINCT FROM OLD.product_id THEN
                PERFORM erp_rollup_product_stock(OLD.product_id);
            END IF;
            RETURN NEW;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Stock rollup skipped for product: %', SQLERRM;
        RETURN COALESCE(NEW, OLD);
    END;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_stock_rollup ON inventory_stock;
CREATE TRIGGER trg_inventory_stock_rollup
    AFTER INSERT OR UPDATE OF quantity, reserved_quantity, product_id OR DELETE
    ON inventory_stock
    FOR EACH ROW
    EXECUTE FUNCTION erp_inventory_stock_rollup_trigger();

-- -----------------------------------------------------------------------------
-- 10. Helpers used by ERP flows
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_is_service_caller()
RETURNS BOOLEAN
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_role TEXT;
BEGIN
    BEGIN v_role := current_setting('request.jwt.claim.role', TRUE);
    EXCEPTION WHEN OTHERS THEN v_role := NULL; END;
    IF v_role IS NULL THEN
        BEGIN v_role := (current_setting('request.jwt.claims', TRUE)::jsonb) ->> 'role';
        EXCEPTION WHEN OTHERS THEN v_role := NULL; END;
    END IF;
    RETURN COALESCE(v_role, '') = 'service_role'
        OR current_user IN ('postgres', 'service_role', 'supabase_admin');
END;
$$;

-- Ensure a seller has a default warehouse; returns its id.
CREATE OR REPLACE FUNCTION erp_ensure_default_warehouse(p_seller_id UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_id UUID;
BEGIN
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
-- 11. Backfill: opening stock from products.stock_available
--
-- Existing products keep their current stock number; it is simply moved into the
-- seller's default warehouse so the rollup stays consistent. Fault-isolated per
-- product. The rollup trigger will recompute stock_available to the same value.
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_seller UUID;
    v_warehouse UUID;
    v_product RECORD;
    v_sellers INT := 0;
    v_products INT := 0;
    v_skipped INT := 0;
BEGIN
    FOR v_seller IN SELECT DISTINCT seller_id FROM products WHERE seller_id IS NOT NULL LOOP
        v_warehouse := erp_ensure_default_warehouse(v_seller);
        v_sellers := v_sellers + 1;

        FOR v_product IN SELECT * FROM products WHERE seller_id = v_seller LOOP
            BEGIN
                INSERT INTO inventory_stock (
                    seller_id, product_id, warehouse_id, quantity, reserved_quantity, average_cost
                )
                VALUES (
                    v_seller, v_product.id, v_warehouse,
                    GREATEST(COALESCE(v_product.stock_available, 0), 0),
                    0, COALESCE(v_product.price, 0)
                )
                ON CONFLICT (product_id, warehouse_id) DO NOTHING;
                v_products := v_products + 1;
            EXCEPTION WHEN OTHERS THEN
                v_skipped := v_skipped + 1;
                RAISE WARNING 'Opening-stock backfill skipped product % : %', v_product.id, SQLERRM;
            END;
        END LOOP;
    END LOOP;

    RAISE NOTICE 'ERP inventory backfill: % sellers, % products seeded, % skipped',
        v_sellers, v_products, v_skipped;
END;
$$;

-- -----------------------------------------------------------------------------
-- 11b. Backward-compatibility view: current_inventory
--
-- ~15 files read a table named `current_inventory` with a `company_id` column.
-- Rather than rewrite them all, expose inventory_stock under that name and alias,
-- so existing ERP reads keep working while the canonical store is inventory_stock.
--
-- Created only if `current_inventory` does not already exist as a base table, so
-- this never clobbers a real table on a differently-provisioned database.
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.current_inventory') IS NULL THEN
        EXECUTE $v$
            CREATE VIEW current_inventory
            WITH (security_invoker = true) AS
            SELECT
                id,
                seller_id,
                seller_id AS company_id,   -- compatibility alias for existing queries
                product_id,
                warehouse_id,
                quantity,
                reserved_quantity,
                available_quantity,
                average_cost,
                last_updated
            FROM inventory_stock
        $v$;
    ELSE
        RAISE NOTICE 'current_inventory already exists as a base object; skipping compatibility view';
    END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 12. Grants
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname IN ('erp_ensure_default_warehouse')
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

-- Internal trigger/rollup helpers: not client-callable.
DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public'
           AND p.proname IN ('erp_rollup_product_stock','erp_inventory_stock_rollup_trigger',
                             'erp_touch_updated_at','erp_is_service_caller')
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', v_fn); END IF;
    END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 13. Summary
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_table TEXT;
    v_missing TEXT[] := ARRAY[]::TEXT[];
BEGIN
    FOREACH v_table IN ARRAY ARRAY[
        'warehouses','inventory_stock','inventory_transactions','suppliers',
        'purchase_orders','purchase_order_items','invoices','invoice_items',
        'payments','work_orders'
    ] LOOP
        IF to_regclass('public.' || v_table) IS NULL THEN
            v_missing := array_append(v_missing, v_table);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE WARNING 'ERP schema incomplete, still missing: %', array_to_string(v_missing, ', ');
    ELSE
        RAISE NOTICE 'ERP extension ready. Shared: products, orders, order_items, customers. Tenant: seller_id = auth.uid().';
    END IF;
END;
$$;
