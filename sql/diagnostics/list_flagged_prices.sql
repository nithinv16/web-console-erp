-- =============================================================================
-- The flagged-price worklist, as a spreadsheet you can fill in
-- =============================================================================
--
-- READ-ONLY except the very last (commented) block.
--
-- These products have price_review_required = TRUE and the POS refuses to sell them. Only
-- someone who knows the shop's prices can resolve them — a placeholder is flagged because
-- the RIGHT price is not in the data, so no query can compute it.
--
-- This file gives you the list in a form you can work from, ordered so the fastest wins
-- come first, and section 3 turns your answers into the UPDATE that clears them.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. How big is the job, by category
-- -----------------------------------------------------------------------------
SELECT category,
       COUNT(*)                                          AS to_price,
       ROUND(AVG(price), 2)                              AS current_avg_price,
       COUNT(*) FILTER (WHERE mrp IS NOT NULL)           AS have_mrp
FROM products
WHERE price_review_required
GROUP BY category
ORDER BY to_price DESC;


-- -----------------------------------------------------------------------------
-- 2. The worklist itself.
--
-- Ordered by category then name so identical products sit together and you can price a
-- run of "Cattle Feed 50kg ..." in one pass. `suggested_from_mrp` is filled ONLY where the
-- name states an MRP — it is the one price signal that is exact rather than a guess.
-- -----------------------------------------------------------------------------
SELECT
    p.id,
    p.category,
    p.name,
    p.unit,
    p.price                                              AS current_price,
    p.mrp,
    -- If the name carries "MRP 239" or similar, surface it: that is a real number you can
    -- price at or just under. NULL everywhere else — no invented figures.
    (regexp_match(p.name, 'MRP\s*:?\s*([0-9]+(?:\.[0-9]+)?)', 'i'))[1] AS mrp_in_name
FROM products p
WHERE p.price_review_required
ORDER BY p.category, p.name;


-- -----------------------------------------------------------------------------
-- 3. APPLY YOUR PRICES
--
-- Two ways, pick whichever suits how you gather the numbers.
--
-- (a) One product at a time. Setting the price clears the flag in the same statement, so a
--     product becomes sellable the moment it is priced:
--
--     UPDATE products
--        SET price = 1450.00, price_review_required = FALSE, updated_at = NOW()
--      WHERE id = '<paste id from section 2>';
--
-- (b) Many at once from a values list. Fill (id, price) pairs — the flag clears for exactly
--     the rows you supply, nothing else:
--
--     UPDATE products p
--        SET price = v.new_price, price_review_required = FALSE, updated_at = NOW()
--       FROM (VALUES
--               ('<id-1>'::uuid, 1450.00),
--               ('<id-2>'::uuid,  890.00),
--               ('<id-3>'::uuid,  145.00)
--            ) AS v(id, new_price)
--      WHERE p.id = v.id;
--
-- Whichever you use, the product form does the same thing: saving a price there clears the
-- flag too. So you can also just work the "Needs a price" filter on /products by hand.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 4. Progress check — run any time to see what is left
-- -----------------------------------------------------------------------------
SELECT COUNT(*) FILTER (WHERE price_review_required)      AS still_to_price,
       COUNT(*) FILTER (WHERE NOT price_review_required)  AS ready_to_sell,
       COUNT(*)                                           AS total
FROM products;
