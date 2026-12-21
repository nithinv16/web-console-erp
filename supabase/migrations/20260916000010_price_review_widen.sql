-- =============================================================================
-- Correct the price-review heuristic
-- =============================================================================
--
-- WHY 20260916000009 GOT THIS WRONG
--
-- That migration flagged `price <= 1` only when `unit` was a weight or volume
-- (kg/gram/liter/box/packet/dozen), on the reasoning that "a ₹1 piece is believable, a ₹1
-- kilogram is not".
--
-- The assumption was that `unit` carries the pack size. In this catalogue it does not:
-- `unit` is 'pieces' on essentially every row, because a wholesaler sells a sack as one
-- piece. The pack size lives in the PRODUCT NAME.
--
-- So the rule let through precisely the rows that matter most. All of these were priced
-- ₹1.00 with unit 'pieces', and none were flagged:
--
--     Cattle Feed 50kg Annam        B Gram 30kg Apple        LOBA 50 KG
--     Surf Excel 1kg                Domex Toilet Cleaner Ocean 5l
--     Sunlight Powder 1kg           Green Gram 30 Kg Indian
--     Unibic Butter Cookies         Comfort Fabric Conditioner
--
-- A 50kg sack of cattle feed is not ₹1. Neither is a branded 1kg detergent.
--
-- THE CORRECTED RULE
--
-- `price <= 1.00` is the signal on its own, regardless of unit. The earlier category
-- report already said as much: Packet Food, Cattle Feed & Farm and Cleaning & Washing each
-- had min_price AND max_price of ₹1.00 — an entire category priced identically at ₹1 is
-- seed data, not a price list.
--
-- Over-flagging costs nothing here. If a genuine ₹1 item exists, the seller clears it while
-- setting prices anyway, and the flag clears itself on save. Under-flagging costs a wrong
-- invoice handed to a customer, which cannot be taken back. Given that asymmetry, flagging
-- everything at or below ₹1 is the right trade.
--
-- Idempotent, and guarded on `NOT price_review_required` so it cannot un-review anything a
-- human has already confirmed since 000009 ran.
-- =============================================================================


DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema='public' AND table_name='products'
                      AND column_name='price_review_required') THEN
        RAISE EXCEPTION 'products.price_review_required is missing; apply 20260916000009 first';
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 1. Widen: any price at or below ₹1.00, whatever the unit says
-- -----------------------------------------------------------------------------
UPDATE products
   SET price_review_required = TRUE,
       updated_at = NOW()
 WHERE NOT price_review_required
   AND (price IS NULL OR price <= 1.00);


-- -----------------------------------------------------------------------------
-- 2. Also flag where the NAME states a pack size but the price cannot match it
--
-- Catches the case the ₹1 rule would miss as prices are partially filled in: a product
-- named "... 50kg" priced at ₹40 is still wrong, just less obviously. The thresholds are
-- deliberately conservative — they only fire on prices that are implausible for the stated
-- size by an order of magnitude, not merely cheap.
-- -----------------------------------------------------------------------------
UPDATE products
   SET price_review_required = TRUE,
       updated_at = NOW()
 WHERE NOT price_review_required
   AND price IS NOT NULL
   AND (
        -- Sacks and large packs, 10kg and up. `[1-9][0-9]` rather than `[2-9][0-9]` so
        -- 10-19kg is covered: "Aashirvaad Atta 10kg" at ₹15 must not slip through, and the
        -- two-digit-then-kg pattern never matches a 1-9kg name.
        (name ~* '(^|[^0-9])([1-9][0-9])\s*kg' AND price < 200)
        -- 1-9 kg packs under ₹20.
     OR (name ~* '(^|[^0-9])([1-9])\s*kg'      AND price < 20)
        -- Litre/5-litre containers under ₹20.
     OR (name ~* '(^|[^0-9])([1-9])\s*(l|ltr|litre|liter)([^a-z]|$)' AND price < 20)
   );


-- -----------------------------------------------------------------------------
-- 3. Report
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_total BIGINT;
    v_flagged BIGINT;
    v_ok BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_total FROM products;
    SELECT COUNT(*) INTO v_flagged FROM products WHERE price_review_required;
    v_ok := v_total - v_flagged;

    RAISE NOTICE '% of % products need a price. % have a confirmed price and can be sold.',
        v_flagged, v_total, v_ok;

    IF v_ok = 0 THEN
        RAISE WARNING 'NO product currently has a confirmed price, so nothing can be billed. '
                      'That is expected if the whole catalogue was seeded at 1.00 — but if '
                      'you believe some prices are real, review the rules in this migration '
                      'before proceeding.';
    END IF;
END;
$$;

-- Per category, so the scale of the data-entry job is visible.
SELECT category,
       COUNT(*)                                              AS total,
       COUNT(*) FILTER (WHERE price_review_required)          AS needs_price,
       COUNT(*) FILTER (WHERE NOT price_review_required)      AS ready,
       ROUND(MIN(price) FILTER (WHERE NOT price_review_required), 2) AS ready_min_price,
       ROUND(MAX(price) FILTER (WHERE NOT price_review_required), 2) AS ready_max_price
FROM products
GROUP BY category
ORDER BY needs_price DESC;

-- The products that ARE ready to sell. If this list looks wrong, the rules above are wrong.
SELECT name, category, unit, price, tax_rate, hsn_code
FROM products
WHERE NOT price_review_required
ORDER BY price DESC
LIMIT 60;
