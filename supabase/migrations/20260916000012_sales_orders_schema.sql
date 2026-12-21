-- =============================================================================
-- sales_orders + sales_order_items — a standalone, seller-scoped sales-order feature
-- =============================================================================
--
-- WHY
--
-- The ERP sales-order screen (app/erp/sales/orders/page.tsx and .../new/page.tsx)
-- was scaffolding pointed at tables that were never deployed:
--
--   * the list page read `sales_orders` filtered by `company_id`, but no
--     `sales_orders` table existed and there is no `company_id` anywhere in the
--     deployed tenancy model (the tenant is the seller: seller_id = auth.uid());
--   * the "New Order" save was a stub that console.logged and navigated away,
--     persisting nothing.
--
-- This migration creates the two tables the feature needs, keyed on seller_id like
-- every other ERP table (products.seller_id, customers.seller_id, invoices.seller_id).
--
-- WHAT A SALES ORDER IS, AND IS NOT
--
--   A sales order is a PRE-INVOICE document: a customer has committed to buy, but the
--   goods have not been billed or shipped yet. Deliberately, creating one:
--
--     * does NOT move stock — stock moves when the order is invoiced or shipped, not
--       when it is booked. erp_create_invoice already owns that, and posting an
--       outbound movement here would double-count.
--     * does NOT compute a GST CGST/SGST/IGST split — the tax invoice is the GST
--       document, and the split is derived there from place of supply. A sales order
--       carries an optional indicative tax amount only, for the order value the
--       customer sees.
--     * does NOT take payment — there is nothing to collect against an unbilled order.
--
--   The link to an invoice is one-directional and lives on the invoice side:
--   invoices.source_order_id already exists, so invoicing a sales order later is a
--   matter of passing the sales_order id there. Nothing here needs to change for that.
--
-- STATUS LIFECYCLE
--
--   draft -> confirmed -> processing -> shipped -> delivered, plus a terminal
--   cancelled. The list page's status filter already offers exactly these values, so
--   the CHECK below matches that UI. New orders default to 'draft'.
--
-- NUMBERING
--
--   so_number is allocated through the same erp_document_sequences machinery as
--   invoices (doc_type 'sales_order', or 'sales_order:<device>' offline), so it is
--   atomic, per-seller, per-period, and offline-safe. The command in the next
--   migration (erp_create_sales_order) does the allocation; the column here is just
--   NOT NULL UNIQUE per seller.
--
-- Idempotent. Safe to re-run.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. sales_orders (header)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sales_orders (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id         UUID NOT NULL,
    customer_id       UUID REFERENCES customers(id) ON DELETE SET NULL,

    so_number         TEXT NOT NULL,
    reference_number  TEXT,

    order_date        DATE NOT NULL DEFAULT CURRENT_DATE,
    delivery_date     DATE,

    status            TEXT NOT NULL DEFAULT 'draft',

    -- Order value the customer sees. tax_amount is indicative only; the GST document
    -- is the invoice. All default 0 so a header can be inserted before the lines are
    -- costed, then updated once the line loop has run (mirrors erp_create_invoice).
    subtotal          NUMERIC(15,2) NOT NULL DEFAULT 0,
    discount_amount   NUMERIC(15,2) NOT NULL DEFAULT 0,
    tax_amount        NUMERIC(15,2) NOT NULL DEFAULT 0,
    total_amount      NUMERIC(15,2) NOT NULL DEFAULT 0,

    notes             TEXT,
    payment_terms     TEXT,

    -- Offline provenance, same shape as invoices, so a sales order booked offline can
    -- be replayed and audited identically.
    device_id           TEXT,
    created_offline_at  TIMESTAMPTZ,

    created_by        UUID,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT sales_orders_status_check
        CHECK (status IN ('draft','confirmed','processing','shipped','delivered','cancelled')),
    CONSTRAINT sales_orders_seller_so_number_unique
        UNIQUE (seller_id, so_number)
);

CREATE INDEX IF NOT EXISTS idx_sales_orders_seller       ON sales_orders (seller_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_customer     ON sales_orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_seller_date  ON sales_orders (seller_id, order_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_orders_seller_status ON sales_orders (seller_id, status);


-- -----------------------------------------------------------------------------
-- 2. sales_order_items (lines)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sales_order_items (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sales_order_id      UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    -- A line may reference a catalogue product or be free-text (service / one-off),
    -- so product_id is nullable and description carries the printed text.
    product_id          UUID REFERENCES products(id) ON DELETE SET NULL,

    description         TEXT,
    hsn_code            TEXT,
    unit                TEXT,

    quantity            NUMERIC(14,3) NOT NULL,
    unit_price          NUMERIC(12,2) NOT NULL DEFAULT 0,
    discount_percentage NUMERIC(5,2)  NOT NULL DEFAULT 0,
    discount_amount     NUMERIC(14,2) NOT NULL DEFAULT 0,

    taxable_amount      NUMERIC(14,2) NOT NULL DEFAULT 0,
    -- Indicative order-value tax only; no CGST/SGST/IGST split at the order stage.
    tax_rate            NUMERIC(5,2),
    tax_amount          NUMERIC(14,2) NOT NULL DEFAULT 0,

    total_amount        NUMERIC(14,2) NOT NULL DEFAULT 0,
    sort_order          INTEGER NOT NULL DEFAULT 0,

    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT sales_order_items_quantity_check   CHECK (quantity > 0),
    CONSTRAINT sales_order_items_unit_price_check CHECK (unit_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sales_order_items_order   ON sales_order_items (sales_order_id);
CREATE INDEX IF NOT EXISTS idx_sales_order_items_product ON sales_order_items (product_id);


-- -----------------------------------------------------------------------------
-- 3. updated_at trigger on the header
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_sales_orders_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sales_orders_updated_at ON sales_orders;
CREATE TRIGGER trg_sales_orders_updated_at
    BEFORE UPDATE ON sales_orders
    FOR EACH ROW EXECUTE FUNCTION set_sales_orders_updated_at();


-- -----------------------------------------------------------------------------
-- 4. Row-level security — identical policy to the rest of the ERP tables:
--    the seller sees and writes only their own rows (seller_id = auth.uid()),
--    and service_role bypasses via its own policy. Items are scoped through their
--    parent order's seller_id.
-- -----------------------------------------------------------------------------
ALTER TABLE sales_orders      ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sales_orders_seller_all ON sales_orders;
CREATE POLICY sales_orders_seller_all ON sales_orders
    FOR ALL TO authenticated
    USING (seller_id = auth.uid())
    WITH CHECK (seller_id = auth.uid());

DROP POLICY IF EXISTS sales_order_items_seller_all ON sales_order_items;
CREATE POLICY sales_order_items_seller_all ON sales_order_items
    FOR ALL TO authenticated
    USING (EXISTS (SELECT 1 FROM sales_orders so
                    WHERE so.id = sales_order_items.sales_order_id
                      AND so.seller_id = auth.uid()))
    WITH CHECK (EXISTS (SELECT 1 FROM sales_orders so
                         WHERE so.id = sales_order_items.sales_order_id
                           AND so.seller_id = auth.uid()));


-- -----------------------------------------------------------------------------
-- 5. Summary
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regclass('public.sales_orders') IS NOT NULL
       AND to_regclass('public.sales_order_items') IS NOT NULL THEN
        RAISE NOTICE 'sales_orders and sales_order_items installed. '
                     'Next: erp_create_sales_order (20260916000013).';
    ELSE
        RAISE WARNING 'sales_orders schema did not install cleanly';
    END IF;
END;
$$;
