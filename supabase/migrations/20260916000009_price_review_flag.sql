-- =============================================================================
-- Flag products whose price has not been confirmed
-- =============================================================================
--
-- THE PROBLEM
--
-- Roughly 130 products carry a price of ₹0.97-₹1.00 that is clearly placeholder data:
-- "Ada 1kg suraj" at ₹1.00, all 33 Cattle Feed & Farm products at exactly ₹1.00, all 32
-- Cleaning & Washing the same. Now that pricing is tax-inclusive these bill as taxable
-- ₹0.95 + ₹0.05 GST = ₹1.00 — arithmetically correct and commercially meaningless.
--
-- WHY A FLAG RATHER THAN A PRICE THRESHOLD
--
-- The obvious approach is to refuse to bill anything under some floor. That is wrong: a
-- single toffee, a matchbox or a sachet can legitimately cost ₹1, and a hard floor would
-- block real sales while still letting a mispriced ₹1.00 sack of cattle feed through if it
-- happened to sit above the line.
--
-- An explicit flag separates the two questions. "Is this price cheap?" is a guess. "Has a
-- human confirmed this price?" is a fact, and it is the one that matters. The flag is set
-- once by the heuristic below, and cleared the moment someone saves a price — so it decays
-- to zero as the catalogue is reviewed, rather than needing to be maintained.
--
-- WHAT USES IT
--
--   * the POS refuses to add a flagged product to the cart, naming the reason
--   * the products list can filter to just the flagged ones for review
--   * saving a product through the form clears the flag automatically
--
-- Deliberately NOT enforced in erp_create_invoice. A queued offline bill must never fail
-- on sync because of a data-quality flag — the sale already happened. The block belongs at
-- the point of sale, before the customer is committed.
--
-- TO CLEAR EVERYTHING (if you would rather review by eye than be blocked):
--   UPDATE products SET price_review_required = FALSE;
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. The flag
-- -----------------------------------------------------------------------------
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS price_review_required BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN products.price_review_required IS
    'TRUE when the price has not been confirmed by a human and the product must not be '
    'billed. Set by the placeholder-detection backfill in migration 20260916000009; '
    'cleared automatically when a price is saved through the product form.';

CREATE INDEX IF NOT EXISTS idx_products_price_review
    ON products (seller_id)
    WHERE price_review_required;


-- -----------------------------------------------------------------------------
-- 2. Flag the implausible ones
--
-- Two rules, both about implausibility rather than cheapness:
--
--   a) price <= 1 on a unit that cannot plausibly cost ₹1 — a kilogram, a litre, a box,
--      a packet or a dozen of anything. A ₹1 'piece' is believable; a ₹1 kg is not.
--
--   b) price <= 1 while mrp is set and materially higher. The seller has already told us
--      what the item is worth, and the selling price contradicts it.
--
-- Guarded on `NOT price_review_required` so re-running cannot un-review something a human
-- has already confirmed.
-- -----------------------------------------------------------------------------
UPDATE products
   SET price_review_required = TRUE,
       updated_at = NOW()
 WHERE NOT price_review_required
   AND price IS NOT NULL
   AND price <= 1.00
   AND (
        lower(COALESCE(unit, '')) IN ('kg','gram','liter','litre','ml','box','packet','dozen')
     OR (mrp IS NOT NULL AND mrp > price * 5)
   );


-- -----------------------------------------------------------------------------
-- 3. Report — sanity-check the heuristic before trusting it
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_flagged BIGINT; v_total BIGINT; v_cheap BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_total FROM products;
    SELECT COUNT(*) INTO v_flagged FROM products WHERE price_review_required;
    -- Cheap but NOT flagged: a ₹1 'piece' that the rules above left alone. Worth eyeballing
    -- in case the unit is simply missing rather than genuinely a piece.
    SELECT COUNT(*) INTO v_cheap
      FROM products WHERE price <= 1.00 AND NOT price_review_required;

    RAISE NOTICE 'Flagged % of % products for price review. % more are priced <= 1.00 but '
                 'were not flagged (unit looks plausible) — check those by eye.',
                 v_flagged, v_total, v_cheap;
END;
$$;

-- What got flagged, by category.
SELECT category,
       COUNT(*)          AS flagged,
       MIN(price)        AS min_price,
       MAX(price)        AS max_price,
       string_agg(DISTINCT COALESCE(unit, '(no unit)'), ', ') AS units,
       MIN(name)         AS example
FROM products
WHERE price_review_required
GROUP BY category
ORDER BY flagged DESC;

-- Cheap but unflagged: confirm these really are ₹1 items rather than missing a unit.
SELECT name, category, unit, price, mrp
FROM products
WHERE price <= 1.00
  AND NOT price_review_required
ORDER BY category, name
LIMIT 100;
