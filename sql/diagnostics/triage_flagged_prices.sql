-- =============================================================================
-- Triage: why are 661 products flagged, and how many are real prices?
-- =============================================================================
--
-- READ-ONLY. 661 flagged is far more than the ~130 placeholder ₹1 rows, which means the
-- flag is now catching real prices too — an over-flag. This splits the 661 by the ACTUAL
-- reason so we can clear the false positives in bulk and leave only the genuinely-missing
-- prices for hand entry.
-- =============================================================================

SELECT
    CASE
        WHEN price <= 1.00                       THEN '1 placeholder (<= 1.00) — genuinely needs a price'
        WHEN price IS NULL                       THEN '1 placeholder (null) — genuinely needs a price'
        WHEN name ~* '\m(box|case|ctn|carton|outer)\M'
                                                 THEN '2 carton price — needs real per-unit price'
        WHEN name ~* '(^|[^0-9])([1-9][0-9])\s*kg' AND price < 200
                                                 THEN '3 large pack, low price — likely real error'
        WHEN name ~* '(^|[^0-9])([1-9])\s*kg'   AND price < 20
                                                 THEN '3 large pack, low price — likely real error'
        WHEN name ~* '(^|[^0-9])([1-9])\s*(l|ltr|litre|liter)([^a-z]|$)' AND price < 20
                                                 THEN '3 large pack, low price — likely real error'
        ELSE                                          '4 FLAGGED BUT PRICE LOOKS REAL — probable false positive'
    END AS bucket,
    COUNT(*) AS products,
    ROUND(MIN(price), 2) AS min_price,
    ROUND(MAX(price), 2) AS max_price,
    MIN(name) AS example
FROM products
WHERE price_review_required
GROUP BY 1
ORDER BY 1;


-- Bucket 4 in detail: these carry a plausible price but got flagged anyway. If this list
-- looks like normal priced stock, it is safe to un-flag them in bulk (statement at the
-- bottom). Reviewed here first so nothing is un-flagged blind.
SELECT id, category, name, unit, price, tax_rate
FROM products
WHERE price_review_required
  AND price > 1.00
  AND name !~* '\m(box|case|ctn|carton|outer)\M'
  AND NOT (name ~* '(^|[^0-9])([1-9][0-9])\s*kg' AND price < 200)
  AND NOT (name ~* '(^|[^0-9])([1-9])\s*kg'      AND price < 20)
  AND NOT (name ~* '(^|[^0-9])([1-9])\s*(l|ltr|litre|liter)([^a-z]|$)' AND price < 20)
ORDER BY category, price DESC
LIMIT 200;


-- =============================================================================
-- TO CLEAR THE FALSE POSITIVES (bucket 4) — run only after eyeballing the list above.
--
-- Un-flags every product whose price is plausible: over ₹1, not a carton, and not a
-- large pack at an implausibly low price. What remains flagged is then only the rows that
-- genuinely need a price entered.
-- =============================================================================

-- UPDATE products
--    SET price_review_required = FALSE, updated_at = NOW()
--  WHERE price_review_required
--    AND price > 1.00
--    AND name !~* '\m(box|case|ctn|carton|outer)\M'
--    AND NOT (name ~* '(^|[^0-9])([1-9][0-9])\s*kg' AND price < 200)
--    AND NOT (name ~* '(^|[^0-9])([1-9])\s*kg'      AND price < 20)
--    AND NOT (name ~* '(^|[^0-9])([1-9])\s*(l|ltr|litre|liter)([^a-z]|$)' AND price < 20);

-- After running it, re-check the split:
-- SELECT COUNT(*) FILTER (WHERE price_review_required) AS still_to_price,
--        COUNT(*) FILTER (WHERE NOT price_review_required) AS ready_to_sell
-- FROM products;
