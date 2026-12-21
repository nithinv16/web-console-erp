-- =============================================================================
-- Existing prices are GST-INCLUSIVE
-- =============================================================================
--
-- Confirmed by the seller: every price currently in `products` already contains the GST.
-- That is normal for Indian retail and wholesale, where the figure quoted is what the
-- customer pays.
--
-- WHY THIS MATTERS MORE THAN IT LOOKS
--
-- Migration 20260916000006 added products.tax_inclusive defaulting to FALSE, chosen so
-- that adding the column changed nothing about how existing rows behaved. With the
-- catalogue now known to be inclusive, leaving it FALSE means erp_create_invoice ADDS tax
-- on top of a price that already contains it:
--
--     a ₹118 product at 18%, flagged FALSE -> taxable 118, tax 21.24, total 139.24
--     the same product,      flagged TRUE  -> taxable 100, tax 18.00, total 118.00
--
-- So every line was over-charging the customer by the tax amount, and overstating output
-- tax in GSTR-1. This is the single highest-value data change in the whole sequence.
--
-- TWO CHANGES, AND THE SECOND IS THE ONE PEOPLE FORGET
--
--   1. Backfill the 790 existing rows.
--   2. Change the COLUMN DEFAULT to TRUE, so a product added tomorrow inherits the
--      seller's actual convention. Without this, the backfill fixes today's catalogue and
--      the problem quietly returns one product at a time.
--
-- A NOTE ON SCOPE
--
-- `products` is shared across all sellers, so this sets one convention for everyone. That
-- is defensible here: every seller_details row is pre-launch (none has status 'approved')
-- and the whole catalogue is uniformly inclusive. If a seller is later onboarded who
-- quotes ex-tax trade prices, they have two ways out that need no schema change — the
-- per-product toggle on the product form, and the bill-level Excl. GST override in the POS.
--
-- If mixed conventions become common, the right fix is a seller-level default
-- (seller_details.default_tax_inclusive) that new products inherit, rather than a single
-- column default. Not built now because there is no seller who needs it.
--
-- REVERSIBLE. To undo:
--   ALTER TABLE products ALTER COLUMN tax_inclusive SET DEFAULT FALSE;
--   UPDATE products SET tax_inclusive = FALSE;
-- Safe to do at any point BEFORE invoices have been raised. Afterwards, issued invoices
-- keep their own copy in invoice_items.price_includes_tax and are unaffected either way —
-- which is exactly why that column exists.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Guard
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema='public' AND table_name='products'
                      AND column_name='tax_inclusive') THEN
        RAISE EXCEPTION 'products.tax_inclusive is missing; apply 20260916000006 first';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. Before
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_incl BIGINT; v_excl BIGINT;
BEGIN
    SELECT COUNT(*) FILTER (WHERE tax_inclusive),
           COUNT(*) FILTER (WHERE NOT tax_inclusive)
      INTO v_incl, v_excl
      FROM products;

    RAISE NOTICE 'Before: % inclusive, % exclusive', v_incl, v_excl;
END;
$$;


-- -----------------------------------------------------------------------------
-- 2. Backfill, then change the default
--
-- Unconditional rather than guarded on the current value: the seller has stated the whole
-- catalogue is inclusive, so any FALSE is wrong regardless of how it got there.
-- -----------------------------------------------------------------------------
UPDATE products
   SET tax_inclusive = TRUE,
       updated_at = NOW()
 WHERE tax_inclusive IS DISTINCT FROM TRUE;

ALTER TABLE products ALTER COLUMN tax_inclusive SET DEFAULT TRUE;

COMMENT ON COLUMN products.tax_inclusive IS
    'TRUE when `price` already contains GST, which is the convention for this catalogue and '
    'now the column default. Tax is back-calculated out of the price rather than added on '
    'top, so the customer pays exactly the quoted figure. Override per product on the '
    'product form, or per bill with the POS price-mode control.';


-- -----------------------------------------------------------------------------
-- 3. After, with a worked example so the effect is visible rather than asserted
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_incl BIGINT;
    v_excl BIGINT;
    v_default TEXT;
BEGIN
    SELECT COUNT(*) FILTER (WHERE tax_inclusive),
           COUNT(*) FILTER (WHERE NOT tax_inclusive)
      INTO v_incl, v_excl
      FROM products;

    SELECT column_default INTO v_default
      FROM information_schema.columns
     WHERE table_schema='public' AND table_name='products' AND column_name='tax_inclusive';

    RAISE NOTICE 'After:  % inclusive, % exclusive. New products default to %.',
        v_incl, v_excl, v_default;

    IF v_excl > 0 THEN
        RAISE WARNING '% products are still marked exclusive', v_excl;
    END IF;
END;
$$;

-- What a handful of real rows will now bill at. taxable + tax must equal the price, which
-- is the whole point: the shelf figure is what the customer pays.
SELECT p.name,
       p.category,
       p.price                                                        AS quoted_price,
       p.tax_rate                                                     AS gst_rate,
       ROUND(p.price * 100 / (100 + p.tax_rate), 2)                    AS taxable_value,
       ROUND(p.price - (p.price * 100 / (100 + p.tax_rate)), 2)        AS gst_amount,
       p.price                                                        AS customer_pays
FROM products p
WHERE p.tax_rate IS NOT NULL
  AND p.price > 1          -- skip the placeholder ₹1.00 rows, which tell you nothing
ORDER BY p.price DESC
LIMIT 15;
