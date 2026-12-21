-- =============================================================================
-- Price plausibility v2 — narrower comparison groups, plus two exact signals
-- =============================================================================
--
-- READ-ONLY. The UPDATEs that act on it are at the bottom, commented out.
--
-- WHY v1 PRODUCED FALSE POSITIVES AND FALSE NEGATIVES
--
-- v1 compared each product against the median implied price of its CATEGORY. Categories
-- here mix genuinely different price tiers, so the median suited neither tier:
--
--   FALSE POSITIVE. "Bru 75g" at ₹270 implies ₹3600/kg, which is correct for instant
--   coffee. But it sat in "Tea, Coffee & Drinks" alongside Horlicks at ~₹400/kg, so it
--   showed a ratio near 9 and looked alarming.
--
--   FALSE NEGATIVE. "Palm Oil Box 850g" at ₹1225 implies ₹1441/kg and IS a case price, but
--   "Oil & Ghee" also holds ghee at a genuine ₹800/litre. That lifted the median enough for
--   1441 to pass under the 3x threshold.
--
-- THREE CHANGES
--
-- 1. COMPARE WITHIN A PRODUCT FAMILY, not a category.
--
--    The family key is the first meaningful word of the name. "Ghee Rkg 2 Ltr", "Ghee
--    Milma 1 Ltr" and "Ghee 500ml" all become family 'ghee' and their implied prices
--    (810, 607, 820) form a tight cluster. Instant coffee is compared against other Bru,
--    not against malted drinks — which removes the Bru false positive outright.
--
--    Families below 4 members fall back to the category median, because a median of two
--    rows is not a reference. The `basis` column says which was used, so a small-sample
--    result can be discounted.
--
-- 2. THE WORD "BOX" IN THE NAME.
--
--    This is the strongest signal in the data and v1 ignored it. EVERY case-price row found
--    so far says Box: "SunFlower Oil 1 Liter Box", "Coconut Oil 800g Box", "Palm Oil Box
--    850g", "Coconut Oil 15kg Box". A name that states a small pack AND says Box is
--    describing a carton of that pack, so the price is almost certainly per carton while the
--    row will be billed as one unit.
--
--    This also fixes the family false negative. All three Palm Oil rows carry the SAME wrong
--    ₹1225, so a family median cannot see the error — every member agrees. The Box keyword
--    catches it regardless of ratio, which is exactly what a uniformly-wrong family needs.
--
-- 3. MRP EMBEDDED IN THE NAME.
--
--    Some names state it outright: "Boost 550g MRP 239", "Candle 200g MRP 75". Where present
--    this is exact, not statistical — selling above MRP is not permitted, so price > MRP is
--    a definite error rather than a suspicion. Only a few rows, but those few are certain.
--
-- WHAT IS STILL NOT SOLVED
--
-- A family whose every member is wrong AND whose name never says Box remains invisible to
-- all of this. Nothing statistical can find it, because there is no correct row to compare
-- against. Only someone who knows the prices can.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Parse the name: pack size, family, stated MRP, carton keyword
-- -----------------------------------------------------------------------------
DROP VIEW IF EXISTS pg_temp.v_price_plausibility;

CREATE TEMP VIEW v_price_plausibility AS
WITH parsed AS (
    SELECT
        p.id, p.name, p.category, p.unit, p.price, p.mrp,
        p.tax_rate, p.hsn_code, p.price_review_required,

        -- Pack size. Alternation order matters: 'kg' before 'g' and 'ml' before 'l', or
        -- "1kg" parses as "1 g". The (?![a-z]) stops 'g' matching inside "Gold".
        (regexp_match(lower(p.name),
            '([0-9]+(?:\.[0-9]+)?)\s*(kg|gm|ml|ltr|litre|liter|g|l)(?![a-z])')) AS size_m,

        -- MRP stated in the name, e.g. "Boost 550g MRP 239".
        (regexp_match(lower(p.name), 'mrp\s*:?\s*([0-9]+(?:\.[0-9]+)?)'))[1]::NUMERIC
            AS stated_mrp,

        -- Carton/case wording. Matched on a word boundary so "Boxer" does not qualify.
        (lower(p.name) ~ '\m(box|case|ctn|carton|outer)\M') AS says_carton,

        -- Family key: first alphabetic run of 3+ characters. Skips leading sizes such as
        -- "100g NS Kayam" and single letters such as the B in "B Gram 30kg".
        (regexp_match(lower(p.name), '([a-z]{3,})'))[1] AS family
    FROM products p
),
sized AS (
    SELECT parsed.*,
           (size_m[1])::NUMERIC AS pack_qty,
           size_m[2]            AS pack_uom,
           -- Normalise to kg or litre so one scale covers everything.
           CASE size_m[2]
               WHEN 'kg' THEN (size_m[1])::NUMERIC
               WHEN 'l'  THEN (size_m[1])::NUMERIC
               WHEN 'ltr' THEN (size_m[1])::NUMERIC
               WHEN 'litre' THEN (size_m[1])::NUMERIC
               WHEN 'liter' THEN (size_m[1])::NUMERIC
               ELSE (size_m[1])::NUMERIC / 1000   -- gm, g, ml
           END AS base_qty
    FROM parsed
    WHERE size_m IS NOT NULL
),
implied AS (
    SELECT sized.*,
           ROUND(price / base_qty, 2) AS implied_unit_price
    FROM sized
    -- Placeholder rows are excluded: including them would drag every median down.
    WHERE base_qty > 0 AND price > 1.00
),
-- A benchmark is only usable if the group AGREES WITH ITSELF. p75/p25 measures that:
-- the `ghee` family spans 820-884 at the quartiles (ratio 1.08) and is a solid reference,
-- while Rice & Grains spans 4.22-50.50 (ratio ~12) and is not a reference at all.
--
-- This matters because a median assumes most rows are RIGHT. In this catalogue most are
-- wrong, and a median taken over wrong rows endorses the error: "Brown Rice 50 kg" at a
-- correct ₹50.50/kg showed as 4.05x the Rice & Grains median, because that median had been
-- dragged to ₹12.47 by the two mispriced AASHIRVAAD rows. The statistical verdict was
-- exactly inverted — the wrong rows passed and the right one was flagged.
family_ref AS (
    SELECT family,
           COUNT(*) AS family_size,
           -- percentile_DISC not _cont: _cont returns double precision and Postgres has no
           -- round(double precision, int). _disc also returns a real observed price, which
           -- is the more meaningful benchmark.
           percentile_disc(0.5) WITHIN GROUP (ORDER BY implied_unit_price) AS family_median,
           ROUND(
             percentile_disc(0.75) WITHIN GROUP (ORDER BY implied_unit_price)
             / NULLIF(percentile_disc(0.25) WITHIN GROUP (ORDER BY implied_unit_price), 0),
             2) AS family_spread
    FROM implied
    WHERE family IS NOT NULL
    GROUP BY family
),
category_ref AS (
    SELECT category,
           COUNT(*) AS category_size,
           percentile_disc(0.5) WITHIN GROUP (ORDER BY implied_unit_price) AS category_median,
           ROUND(
             percentile_disc(0.75) WITHIN GROUP (ORDER BY implied_unit_price)
             / NULLIF(percentile_disc(0.25) WITHIN GROUP (ORDER BY implied_unit_price), 0),
             2) AS category_spread
    FROM implied
    GROUP BY category
)
SELECT
    i.id, i.name, i.category, i.unit, i.price, i.tax_rate, i.hsn_code,
    i.price_review_required, i.says_carton, i.stated_mrp,
    i.pack_qty, i.pack_uom, i.implied_unit_price,
    i.family,
    f.family_size,

    -- Family median when the family is big enough to mean something, category otherwise.
    CASE WHEN COALESCE(f.family_size, 0) >= 4 THEN f.family_median ELSE c.category_median END
        AS benchmark,
    CASE WHEN COALESCE(f.family_size, 0) >= 4
         THEN 'family: ' || i.family || ' (' || f.family_size || ')'
         ELSE 'category: ' || i.category END
        AS basis,

    ROUND(
        i.implied_unit_price
        / NULLIF(CASE WHEN COALESCE(f.family_size, 0) >= 4
                      THEN f.family_median ELSE c.category_median END, 0),
        2) AS ratio,

    -- Whether `ratio` means anything. Quartile spread under 3 means the comparison group
    -- broadly agrees on price, so an outlier against it is informative. Above that the
    -- group is mixing unrelated price tiers or is largely mispriced itself, and the ratio
    -- must not be reported as a verdict.
    (CASE WHEN COALESCE(f.family_size, 0) >= 4
          THEN f.family_spread ELSE c.category_spread END) <= 3 AS benchmark_reliable,

    CASE WHEN COALESCE(f.family_size, 0) >= 4
         THEN f.family_spread ELSE c.category_spread END AS benchmark_spread
FROM implied i
LEFT JOIN family_ref   f ON f.family   = i.family
JOIN      category_ref c ON c.category = i.category
WHERE c.category_size >= 5;


-- =============================================================================
-- OUTPUT — one result set, because the Supabase editor returns only the last grid.
--
-- Ordered by certainty: exact errors first, then the strong keyword signal, then the
-- statistical ones.
-- =============================================================================

WITH above_mrp AS (
    -- Exact. Not a heuristic: selling above the stated MRP is not permitted.
    SELECT '1 ABOVE STATED MRP'            AS section,
           name, category, price,
           pack_qty || ' ' || pack_uom     AS pack,
           implied_unit_price, benchmark, ratio, basis,
           'Name states MRP ' || stated_mrp || ' but price is ' || price
             || ' — cannot sell above MRP' AS finding
    FROM v_price_plausibility
    WHERE stated_mrp IS NOT NULL AND price > stated_mrp
),
carton AS (
    -- Strong keyword signal. Catches families where every member shares the same error, so
    -- no median can see it.
    SELECT '2 CARTON PRICE SUSPECTED',
           name, category, price, pack_qty || ' ' || pack_uom,
           implied_unit_price, benchmark, ratio, basis,
           'Name says box/case but states a ' || pack_qty || pack_uom || ' pack. Price is '
             || 'likely per CARTON while this row bills as one unit — it would OVER-CHARGE.'
    FROM v_price_plausibility
    WHERE says_carton
      AND ratio >= 1.5
),
over_priced AS (
    SELECT '3 HIGH vs COMPARABLES',
           name, category, price, pack_qty || ' ' || pack_uom,
           implied_unit_price, benchmark, ratio, basis,
           ratio || 'x the benchmark for comparable products'
    FROM v_price_plausibility
    WHERE ratio >= 3 AND NOT says_carton AND benchmark_reliable
),
under_priced AS (
    SELECT '4 LOW vs COMPARABLES',
           name, category, price, pack_qty || ' ' || pack_uom,
           implied_unit_price, benchmark, ratio, basis,
           'Only ' || ratio || 'x the benchmark for comparable products'
    FROM v_price_plausibility
    WHERE ratio <= 0.33 AND NOT price_review_required AND benchmark_reliable
),
hsn_conflict AS (
    SELECT '5 HSN/RATE CONFLICT',
           p.name, p.category, p.price, p.hsn_code,
           p.tax_rate, h.tax_rate, NULL::NUMERIC, 'erp_hsn_codes',
           'Product rate ' || p.tax_rate || '% but HSN ' || p.hsn_code || ' ('
             || h.description || ') is ' || h.tax_rate || '% in the master'
    FROM products p
    JOIN erp_hsn_codes h ON h.code = p.hsn_code
    WHERE p.tax_rate IS DISTINCT FROM h.tax_rate
),
unparseable AS (
    SELECT '6 NO PACK SIZE IN NAME',
           p.name, p.category, p.price, COALESCE(p.unit, '(no unit)'),
           NULL::NUMERIC, NULL::NUMERIC, NULL::NUMERIC, 'not checkable',
           'Pack size could not be read from the name, so no plausibility check was '
             || 'possible — needs checking by eye'
    FROM products p
    WHERE p.price > 1.00
      AND regexp_match(lower(p.name),
            '([0-9]+(?:\.[0-9]+)?)\s*(kg|gm|ml|ltr|litre|liter|g|l)(?![a-z])') IS NULL
),
worklist AS (
    SELECT '7 WORKLIST',
           name, category, price, pack_qty || ' ' || pack_uom,
           implied_unit_price, benchmark, ratio, basis,
           CASE
             -- Keyword and exact signals stand regardless of benchmark quality.
             WHEN says_carton AND ratio >= 1.5 THEN 'carton price suspected'
             WHEN NOT benchmark_reliable
               THEN 'NO USABLE BENCHMARK (comparables span ' || benchmark_spread
                    || 'x) — needs a human price check'
             WHEN ratio >= 3    THEN 'high vs comparables'
             WHEN ratio >= 1.8  THEN 'somewhat high'
             WHEN ratio <= 0.33 THEN 'low vs comparables'
             WHEN ratio <= 0.6  THEN 'somewhat low'
             ELSE 'in line with comparables'
           END
    FROM v_price_plausibility
)
SELECT * FROM (
    SELECT * FROM above_mrp
    UNION ALL SELECT * FROM carton
    UNION ALL SELECT * FROM over_priced
    UNION ALL SELECT * FROM under_priced
    UNION ALL SELECT * FROM hsn_conflict
    UNION ALL SELECT * FROM unparseable
    UNION ALL SELECT * FROM worklist
) findings
ORDER BY section,
         GREATEST(COALESCE(ratio, 1), 1 / NULLIF(COALESCE(ratio, 1), 0)) DESC,
         category, name;


-- =============================================================================
-- TO ACT — review the output first. Two of my earlier heuristics were wrong.
-- =============================================================================

-- Flag for review: exact MRP breaches, suspected cartons, and statistical outliers.
--
-- UPDATE products p
--    SET price_review_required = TRUE, updated_at = NOW()
--  WHERE p.id IN (
--      SELECT id FROM v_price_plausibility
--       WHERE (stated_mrp IS NOT NULL AND price > stated_mrp)
--          OR (says_carton AND ratio >= 1.5)
--          OR (ratio >= 3    AND benchmark_reliable)
--          OR (ratio <= 0.33 AND benchmark_reliable)
--          -- No usable benchmark is itself a reason to confirm the price by hand.
--          OR NOT benchmark_reliable
--  );

-- Align every product's rate with its HSN master entry. Unambiguous: erp_hsn_codes is the
-- reviewed source of truth and products.tax_rate was only ever populated from it.
--
-- UPDATE products p
--    SET tax_rate = h.tax_rate, updated_at = NOW()
--   FROM erp_hsn_codes h
--  WHERE h.code = p.hsn_code
--    AND p.tax_rate IS DISTINCT FROM h.tax_rate;
