-- =============================================================================
-- Invoicing schema prerequisites
--
-- Prepares products / invoices / invoice_items / customers to hold a correct,
-- GST-compliant invoice, so that a single transactional `erp_create_invoice`
-- command can be written on top of them.
-- =============================================================================
--
-- WHY THIS IS NEEDED
--
-- The application contains four independent invoice-creation paths and NONE of
-- them can succeed against the deployed schema. Verified against the live
-- database (information_schema, 2026-09-16):
--
--   * `invoices` is keyed by seller_id and has NO company_id column, yet three
--     paths insert one:
--       app/erp/accounting/invoices/new/page.tsx:404
--       app/api/erp/invoices/route.ts:172
--       lib/services/invoice.ts:291
--     lib/services/invoice.ts additionally inserts `sales_order_id` (the real
--     column is `source_order_id`) and `balance_amount`, which is
--     GENERATED ALWAYS and therefore rejects any write.
--
--   * lib/services/pos-interface.ts:194-207 omits invoice_number (NOT NULL with
--     no default and no trigger), inserts payment_method / payment_status which
--     do not exist, sets invoice_type='B2C' and status='PAID' against CHECK
--     constraints that permit neither, and then writes to `invoice_line_items`
--     and `inventory` — neither relation exists.
--
--   * There is nowhere to record a per-line GST breakdown. `invoice_items` has
--     no hsn_code and no cgst/sgst/igst columns, which is why
--     app/api/erp/invoices/route.ts computes those values at lines 116-124 and
--     then discards them, and why the invoice-level figures are JSON-stringified
--     into `invoices.notes` (route.ts:156-167). GSTR-1 needs per-line HSN and a
--     real tax split, so `notes` is not a viable home for them.
--
--   * `products` has no hsn_code and no tax_rate, so a line's tax rate cannot be
--     resolved from the catalogue at all. It also has no barcode, while
--     components/pos/BarcodeScannerInput.tsx and app/pos/page.tsx both expect one.
--
--   * `customers` has no gst_number and no state field, so place of supply cannot
--     be determined and every invoice would default to intrastate CGST+SGST.
--     lib/services/tax-calculation-engine.ts implements the correct interstate /
--     intrastate logic but has no data to drive it.
--
-- SAFETY
--
--   * Every change is additive: new nullable columns, new indexes, and one
--     widened CHECK constraint. No column is dropped, renamed, or retyped.
--   * invoices and invoice_items are both empty (0 rows), so there is no data to
--     backfill and no risk of violating a new constraint.
--   * products.seller_id is deliberately LEFT NULLABLE. All 790 rows currently
--     have a value, but `products` is a shared marketplace table written by
--     clients outside this repository (admin console, mobile app), so adding
--     NOT NULL here could start rejecting their inserts. Seller-scoped reads
--     already filter on seller_id, which makes a NULL-seller row invisible
--     rather than dangerous.
--   * Idempotent: safe to run more than once.
--
-- NOT IN THIS MIGRATION
--
--   * inventory_stock.quantity is INTEGER while invoice_items.quantity is
--     NUMERIC, so fractional units (the live unit list includes 'kg') can be
--     billed but not moved through stock. Converting it requires dropping and
--     recreating the generated available_quantity column and changing seven
--     function signatures, so it is a separate migration.
--   * `products.stock_quantity` is NULL in all 790 rows and nothing maintains it;
--     the rollup trigger only maintains `stock_available`. It is left in place
--     and marked deprecated rather than dropped.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Guard
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_missing TEXT[] := ARRAY[]::TEXT[];
    v_rel TEXT;
BEGIN
    FOREACH v_rel IN ARRAY ARRAY['products','invoices','invoice_items','customers'] LOOP
        IF to_regclass('public.' || v_rel) IS NULL THEN
            v_missing := array_append(v_missing, v_rel);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'Cannot apply invoicing prerequisites; missing relations: %',
            array_to_string(v_missing, ', ');
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. products — tax identity and barcode
--
-- hsn_code and tax_rate make the catalogue the ONLINE source for a line's tax
-- rate. Offline, the same rate is resolved from a cached HSN table; both paths
-- must go through one resolver so the two cannot disagree.
-- -----------------------------------------------------------------------------
ALTER TABLE products ADD COLUMN IF NOT EXISTS hsn_code VARCHAR(20);
ALTER TABLE products ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR(64);

COMMENT ON COLUMN products.hsn_code IS
    'HSN/SAC code. Primary key for tax-rate lookup and required per line in GSTR-1.';
COMMENT ON COLUMN products.tax_rate IS
    'Total GST percentage for this product (e.g. 18.00). Split into CGST/SGST or IGST '
    'at invoice time based on place of supply. NULL means fall back to HSN lookup.';
COMMENT ON COLUMN products.barcode IS
    'Scanned identifier (EAN/UPC or an internal code). Unique per seller where set.';

-- Deprecation notice for the dead stock column. NULL in all 790 rows; the rollup
-- trigger erp_inventory_stock_rollup_trigger only maintains stock_available.
COMMENT ON COLUMN products.stock_quantity IS
    'DEPRECATED and unmaintained — NULL in every row. Use stock_available, which the '
    'inventory rollup trigger keeps equal to SUM(inventory_stock.available_quantity). '
    'Retained only so existing readers do not error on a missing column.';

COMMENT ON COLUMN products.stock_available IS
    'DERIVED. Maintained by trg_inventory_stock_rollup from inventory_stock. Never '
    'write directly and never sync upward from a client: offline changes must be '
    'expressed as inventory_stock movements.';

-- Barcode lookup must be an exact, unambiguous hit for POS scanning, so it is
-- unique per seller. Partial, because almost every existing row has no barcode
-- and NULLs must not collide.
CREATE UNIQUE INDEX IF NOT EXISTS uq_products_seller_barcode
    ON products (seller_id, barcode)
    WHERE barcode IS NOT NULL;

-- Rate lookups scan by HSN when the product carries no explicit rate.
CREATE INDEX IF NOT EXISTS idx_products_hsn_code
    ON products (hsn_code)
    WHERE hsn_code IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 2. invoices — GST breakdown, supply segment, and offline provenance
--
-- These columns replace the JSON blob that app/api/erp/invoices/route.ts writes
-- into `notes`. Storing them as real columns is what makes GST totals queryable
-- for returns and reconciliation.
-- -----------------------------------------------------------------------------
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS taxable_amount  NUMERIC(15,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cgst_amount     NUMERIC(15,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sgst_amount     NUMERIC(15,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS igst_amount     NUMERIC(15,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cess_amount     NUMERIC(15,2) DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS round_off       NUMERIC(6,2)  DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS place_of_supply VARCHAR(2);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS reverse_charge  BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_method  VARCHAR(50);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_status  VARCHAR(20);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS billing_address  JSONB;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS shipping_address JSONB;

-- B2B vs B2C is a property of the SUPPLY, not of whether this is a sales or a
-- purchase invoice, and GSTR-1 reports the two separately. Keeping it in its own
-- column means invoice_type stays 'sales'/'purchase' and a POS bill is simply
-- invoice_type='sales', supply_segment='b2c'.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supply_segment VARCHAR(10);

-- Offline provenance. device_id identifies which installation allocated the
-- number (each device gets its own invoice series so two disconnected machines
-- cannot collide). created_offline_at records when the user actually raised the
-- bill, which may be well before created_at, when the queued command replayed.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS device_id VARCHAR(32);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS created_offline_at TIMESTAMPTZ;

COMMENT ON COLUMN invoices.taxable_amount IS
    'Sum of line taxable values (after discount, before tax). Distinct from subtotal.';
COMMENT ON COLUMN invoices.place_of_supply IS
    'Two-digit GST state code of the place of supply. Drives the CGST+SGST vs IGST '
    'split in lib/services/tax-calculation-engine.ts.';
COMMENT ON COLUMN invoices.supply_segment IS
    'GST supply classification: b2b (recipient has a GSTIN), b2c, export, or sez.';
COMMENT ON COLUMN invoices.device_id IS
    'Installation that allocated this invoice number. Each device owns a separate '
    'invoice series so offline billing on multiple machines cannot collide.';
COMMENT ON COLUMN invoices.created_offline_at IS
    'When the bill was raised on the device. NULL for invoices created online. '
    'Differs from created_at, which is when the queued command reached the server.';

-- Constrain the new enumerations. Guarded so re-running does not fail.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'public.invoices'::regclass
                      AND conname  = 'invoices_supply_segment_check') THEN
        ALTER TABLE invoices ADD CONSTRAINT invoices_supply_segment_check
            CHECK (supply_segment IS NULL
                   OR supply_segment IN ('b2b','b2c','export','sez'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'public.invoices'::regclass
                      AND conname  = 'invoices_payment_status_check') THEN
        ALTER TABLE invoices ADD CONSTRAINT invoices_payment_status_check
            CHECK (payment_status IS NULL
                   OR payment_status IN ('pending','partial','paid','failed','refunded'));
    END IF;

    -- Totals must not be negative. Cheap guard against a bad client computation
    -- reaching the ledger.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'public.invoices'::regclass
                      AND conname  = 'invoices_tax_amounts_non_negative') THEN
        ALTER TABLE invoices ADD CONSTRAINT invoices_tax_amounts_non_negative
            CHECK (COALESCE(cgst_amount,0) >= 0
               AND COALESCE(sgst_amount,0) >= 0
               AND COALESCE(igst_amount,0) >= 0
               AND COALESCE(cess_amount,0) >= 0);
    END IF;

    -- CGST/SGST and IGST are mutually exclusive on a single supply.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'public.invoices'::regclass
                      AND conname  = 'invoices_gst_split_exclusive') THEN
        ALTER TABLE invoices ADD CONSTRAINT invoices_gst_split_exclusive
            CHECK (
                COALESCE(igst_amount,0) = 0
                OR (COALESCE(cgst_amount,0) = 0 AND COALESCE(sgst_amount,0) = 0)
            );
    END IF;
END;
$$;

-- Reporting indexes: GSTR-1 is produced per period and per segment.
CREATE INDEX IF NOT EXISTS idx_invoices_seller_date_segment
    ON invoices (seller_id, invoice_date DESC, supply_segment);

-- Locating invoices raised on a given device, for reconciling an offline batch.
CREATE INDEX IF NOT EXISTS idx_invoices_device
    ON invoices (seller_id, device_id)
    WHERE device_id IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 3. invoice_items — per-line HSN and tax split
--
-- Required for GSTR-1, which reports at HSN granularity, and for reprinting an
-- invoice exactly as issued. Without these the line values computed in
-- app/api/erp/invoices/route.ts:116-124 have nowhere to be stored.
-- -----------------------------------------------------------------------------
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS hsn_code       VARCHAR(20);
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS unit           VARCHAR(20);
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS taxable_amount NUMERIC(12,2) DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS cgst_rate      NUMERIC(5,2)  DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS cgst_amount    NUMERIC(12,2) DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS sgst_rate      NUMERIC(5,2)  DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS sgst_amount    NUMERIC(12,2) DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS igst_rate      NUMERIC(5,2)  DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS igst_amount    NUMERIC(12,2) DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS cess_amount    NUMERIC(12,2) DEFAULT 0;
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS sort_order     INTEGER DEFAULT 0;

-- Records where the rate came from, so a rate applied offline from a stale cache
-- can be found and reviewed later. NULL for rows written before this existed.
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS tax_rate_source VARCHAR(16);

COMMENT ON COLUMN invoice_items.hsn_code IS
    'HSN/SAC as applied to THIS line. Copied at invoice time, not joined from '
    'products, so a later catalogue edit cannot alter an issued invoice.';
COMMENT ON COLUMN invoice_items.taxable_amount IS
    'quantity * unit_price - discount_amount. The base the GST amounts apply to.';
COMMENT ON COLUMN invoice_items.unit IS
    'UOM as printed on the invoice. Copied from products.unit at invoice time.';
COMMENT ON COLUMN invoice_items.tax_rate_source IS
    'Where the rate was resolved from: product, hsn, hsn_cache (offline), or '
    'manual. Lets a rate applied from a stale offline cache be audited.';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'public.invoice_items'::regclass
                      AND conname  = 'invoice_items_tax_rate_source_check') THEN
        ALTER TABLE invoice_items ADD CONSTRAINT invoice_items_tax_rate_source_check
            CHECK (tax_rate_source IS NULL
                   OR tax_rate_source IN ('product','hsn','hsn_cache','manual'));
    END IF;

    -- Same mutual exclusion as the header: a line is intrastate or interstate.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'public.invoice_items'::regclass
                      AND conname  = 'invoice_items_gst_split_exclusive') THEN
        ALTER TABLE invoice_items ADD CONSTRAINT invoice_items_gst_split_exclusive
            CHECK (
                COALESCE(igst_amount,0) = 0
                OR (COALESCE(cgst_amount,0) = 0 AND COALESCE(sgst_amount,0) = 0)
            );
    END IF;
END;
$$;

-- GSTR-1 aggregates by HSN across a period.
CREATE INDEX IF NOT EXISTS idx_invoice_items_hsn
    ON invoice_items (hsn_code)
    WHERE hsn_code IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 4. customers — GSTIN and state
--
-- Without these, determineSupplyType() in tax-calculation-engine.ts has no input
-- and every invoice falls through to intrastate CGST+SGST. The presence of a
-- GSTIN is also what separates B2B from B2C in GSTR-1.
--
-- Note the existing column names on this table: business_name (not name) and
-- phone_number (not phone). Several code paths select name/phone/gst_number and
-- currently fail; they are corrected in the application, not renamed here.
-- -----------------------------------------------------------------------------
ALTER TABLE customers ADD COLUMN IF NOT EXISTS gst_number VARCHAR(20);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS pan_number VARCHAR(20);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS state_code VARCHAR(2);

COMMENT ON COLUMN customers.gst_number IS
    'Recipient GSTIN. Presence classifies the supply as b2b; absence as b2c.';
COMMENT ON COLUMN customers.state_code IS
    'Two-digit GST state code. Compared against the seller state to decide '
    'CGST+SGST versus IGST. Derivable from the first two digits of gst_number '
    'when that is present.';

-- A GSTIN encodes its state in the first two characters, so the two must agree
-- when both are supplied. Validated loosely (length and prefix only): full GSTIN
-- checksum validation stays in application code, which can give a better error.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'public.customers'::regclass
                      AND conname  = 'customers_gst_state_consistent') THEN
        ALTER TABLE customers ADD CONSTRAINT customers_gst_state_consistent
            CHECK (
                gst_number IS NULL
                OR state_code IS NULL
                OR LEFT(gst_number, 2) = state_code
            );
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_customers_seller_gst
    ON customers (seller_id, gst_number)
    WHERE gst_number IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 5. Summary
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_expected TEXT[][] := ARRAY[
        ARRAY['products','hsn_code'],
        ARRAY['products','tax_rate'],
        ARRAY['products','barcode'],
        ARRAY['invoices','cgst_amount'],
        ARRAY['invoices','sgst_amount'],
        ARRAY['invoices','igst_amount'],
        ARRAY['invoices','place_of_supply'],
        ARRAY['invoices','supply_segment'],
        ARRAY['invoices','device_id'],
        ARRAY['invoice_items','hsn_code'],
        ARRAY['invoice_items','taxable_amount'],
        ARRAY['invoice_items','cgst_amount'],
        ARRAY['invoice_items','igst_amount'],
        ARRAY['customers','gst_number'],
        ARRAY['customers','state_code']
    ];
    v_missing TEXT[] := ARRAY[]::TEXT[];
    i INT;
BEGIN
    FOR i IN 1 .. array_length(v_expected, 1) LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public'
               AND table_name  = v_expected[i][1]
               AND column_name = v_expected[i][2]
        ) THEN
            v_missing := array_append(v_missing,
                v_expected[i][1] || '.' || v_expected[i][2]);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE WARNING 'Invoicing prerequisites incomplete, missing: %',
            array_to_string(v_missing, ', ');
    ELSE
        RAISE NOTICE 'Invoicing prerequisites ready. Next: erp_create_invoice + '
                     'device-scoped erp_next_document_number.';
    END IF;
END;
$$;
