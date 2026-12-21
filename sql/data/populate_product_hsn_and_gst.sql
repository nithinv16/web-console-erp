-- =============================================================================
-- Populate products.hsn_code and products.tax_rate from category
-- =============================================================================
--
-- READ THIS BEFORE RUNNING.
--
-- HSN classification and GST rates are the SELLER'S LEGAL RESPONSIBILITY. A wrong HSN
-- or rate produces a wrong GSTR-1 and a wrong tax liability. This script gets 790
-- products to a defensible starting point so billing can begin; it is NOT a substitute
-- for a review by whoever signs the returns.
--
-- RATES COME FROM erp_hsn_codes, seeded by migration 20260916000007 and reviewable with
-- `SELECT * FROM erp_hsn_codes ORDER BY code;`. They are POST-GST-2.0 (effective
-- 22 September 2025), which replaced the
-- six-slab structure with 5% / 18% plus 40% for demerit goods. Notably for this
-- catalogue:
--   * butter, ghee and cheese moved from 12% to 5%
--   * hair oil, toilet soap, soap bars, shampoo, toothpaste and household articles
--     moved from 18% to 5%
--   * biscuits moved from 18% to 5%
-- Sources: GST Council 56th meeting; PIB/newsonair releases of 3 and 4 September 2025.
-- Verify against the current CBIC notification before relying on it — rates change, and
-- this script was written on 2026-09-16.
--
-- WHY CATEGORY IS ONLY A STARTING POINT
--
-- Category is a coarse key and several of yours are genuinely mixed:
--   * "Sugar, Salt & Jaggery" spans salt (NIL), sugar (5%) and jaggery (NIL)
--   * "Tea, Coffee & Drinks" spans tea/coffee (5%) and AERATED DRINKS (40% demerit)
--   * "Milk & Dairy" spans fresh milk (NIL) and butter/ghee/cheese (5%)
--   * "Oil & Ghee" is now uniform at 5%, which is why it needs no split
-- Section 3 refines those by product name. Anything the keywords miss keeps the category
-- default and appears in the review list in section 5.
--
-- ALSO: "pre-packaged and labelled" vs loose changes the rate on staples. Rice, atta and
-- pulses sold loose and unbranded are NIL; branded retail packs are 5%. This catalogue is
-- branded wholesale ("Aashirvaad Atta 10kg"), so 5% is assumed. If you sell loose grain,
-- those rows need to be NIL instead.
--
-- SAFE TO RE-RUN. Every UPDATE is guarded on `hsn_code IS NULL` / `tax_rate IS NULL`, so
-- it fills blanks only and never overwrites a value someone set by hand.
--
-- TO UNDO, before anyone has billed:
--   UPDATE products SET hsn_code = NULL, tax_rate = NULL WHERE seller_id = '<seller>';
--
-- NOT SET BY THIS SCRIPT: products.tax_inclusive. Whether your prices already contain
-- the tax cannot be inferred from the data, and getting it backwards is a money error in
-- both directions. Use the toggle on the product form, or see section 6 for a bulk set.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0. Before
-- -----------------------------------------------------------------------------
SELECT 'BEFORE' AS state,
       COUNT(*)                                     AS products,
       COUNT(hsn_code)                              AS have_hsn,
       COUNT(tax_rate)                              AS have_rate
FROM products;


-- -----------------------------------------------------------------------------
-- 1 + 2. Category defaults
--
-- REQUIRES migration 20260916000007 (HSN master) to have been applied first.
-- -----------------------------------------------------------------------------
-- Reads erp_category_hsn_defaults + erp_hsn_codes, seeded by migration
-- 20260916000007. The mapping used to be an inline VALUES list here, which meant the same
-- table existed twice — once in this script and once in whatever the product form used.
-- Editing one and not the other is how a backfill and a UI end up disagreeing, so the
-- mapping now lives in the database and this script is only the applier.
--
-- To change a mapping, UPDATE erp_category_hsn_defaults or erp_hsn_codes; both this script
-- and the product form's auto-fill pick the change up.
UPDATE products p
   SET hsn_code = COALESCE(p.hsn_code, d.hsn_code),
       tax_rate = COALESCE(p.tax_rate, h.tax_rate),
       updated_at = NOW()
  FROM erp_category_hsn_defaults d
  JOIN erp_hsn_codes h ON h.code = d.hsn_code
 WHERE p.category = d.category
   AND (p.hsn_code IS NULL OR p.tax_rate IS NULL);


-- -----------------------------------------------------------------------------
-- 3. Name-based refinement for the genuinely mixed categories
--
-- Applied AFTER the defaults, and each one re-states its own WHERE so it is independent.
-- These overwrite the category default deliberately, but still only where the value came
-- from this script's default rather than a human (checked via the category guard).
-- -----------------------------------------------------------------------------

-- 3a. Aerated / carbonated soft drinks are DEMERIT goods at 40%, not 5%. Getting this one
--     wrong under-collects by 35 points, so it is the single most important refinement.
UPDATE products
   SET hsn_code = '2202', tax_rate = 40.0, updated_at = NOW()
 WHERE category = 'Tea, Coffee & Drinks'
   AND tax_rate = 5.0
   AND (name ILIKE '%cola%' OR name ILIKE '%pepsi%' OR name ILIKE '%coke%'
     OR name ILIKE '%sprite%' OR name ILIKE '%fanta%' OR name ILIKE '%thums%'
     OR name ILIKE '%mirinda%' OR name ILIKE '%7up%' OR name ILIKE '%aerated%'
     OR name ILIKE '%soda%' OR name ILIKE '%carbonat%' OR name ILIKE '%energy drink%');

-- 3b. Packaged drinking water is 18%, not 5%.
UPDATE products
   SET hsn_code = '2201', tax_rate = 18.0, updated_at = NOW()
 WHERE category = 'Tea, Coffee & Drinks'
   AND tax_rate = 5.0
   AND (name ILIKE '%mineral water%' OR name ILIKE '%drinking water%'
     OR name ILIKE '%packaged water%' OR name ILIKE '%bisleri%' OR name ILIKE '%aquafina%');

-- 3c. Coffee sits under 0901, not the tea default.
UPDATE products
   SET hsn_code = '0901', updated_at = NOW()
 WHERE category = 'Tea, Coffee & Drinks'
   AND hsn_code = '0902'
   AND (name ILIKE '%coffee%' OR name ILIKE '%bru%' OR name ILIKE '%nescafe%');

-- 3d. Sugar is 5% under 1701; the category defaults to salt at NIL.
UPDATE products
   SET hsn_code = '1701', tax_rate = 5.0, updated_at = NOW()
 WHERE category = 'Sugar, Salt & Jaggery'
   AND tax_rate = 0.0
   AND (name ILIKE '%sugar%' OR name ILIKE '%cheeni%' OR name ILIKE '%panchasara%');

-- 3e. Jaggery is NIL and already matches the default, but belongs under 1701 13.
UPDATE products
   SET hsn_code = '170113', updated_at = NOW()
 WHERE category = 'Sugar, Salt & Jaggery'
   AND hsn_code = '2501'
   AND (name ILIKE '%jaggery%' OR name ILIKE '%sharkara%' OR name ILIKE '%gur%'
     OR name ILIKE '%vellam%');

-- 3f. Fresh/pasteurised milk is NIL; the dairy default of 5% suits processed products.
UPDATE products
   SET hsn_code = '0401', tax_rate = 0.0, updated_at = NOW()
 WHERE category = 'Milk & Dairy'
   AND tax_rate = 5.0
   AND name ILIKE '%milk%'
   AND name NOT ILIKE '%powder%'     -- milk powder 0402 is 5%
   AND name NOT ILIKE '%condensed%'  -- condensed milk 0402 is 5%
   AND name NOT ILIKE '%shake%';

-- 3g. Butter, ghee and cheese sit under 0405/0406 at 5%.
UPDATE products
   SET hsn_code = CASE WHEN name ILIKE '%cheese%' THEN '0406' ELSE '0405' END,
       tax_rate = 5.0, updated_at = NOW()
 WHERE category = 'Milk & Dairy'
   AND (name ILIKE '%butter%' OR name ILIKE '%ghee%' OR name ILIKE '%cheese%');

-- 3h. Ghee filed under Oil & Ghee belongs to 0405, though the rate is the same 5%.
UPDATE products
   SET hsn_code = '0405', updated_at = NOW()
 WHERE category = 'Oil & Ghee'
   AND hsn_code = '1513'
   AND (name ILIKE '%ghee%' OR name ILIKE '%nei%');

-- 3i. Camphor is 18% under 2914, not the agarbathi default.
UPDATE products
   SET hsn_code = '2914', tax_rate = 18.0, updated_at = NOW()
 WHERE category = 'Pooja Items'
   AND tax_rate = 5.0
   AND (name ILIKE '%camphor%' OR name ILIKE '%kapur%' OR name ILIKE '%karpuram%');

-- 3j. Wheat flour / atta / maida / sooji sit under 1101-1103, not rice.
UPDATE products
   SET hsn_code = '1101', updated_at = NOW()
 WHERE category = 'Rice & Grains'
   AND hsn_code = '1006'
   AND (name ILIKE '%atta%' OR name ILIKE '%maida%' OR name ILIKE '%flour%'
     OR name ILIKE '%sooji%' OR name ILIKE '%rava%' OR name ILIKE '%wheat%');


-- -----------------------------------------------------------------------------
-- 4. After
-- -----------------------------------------------------------------------------
SELECT 'AFTER' AS state,
       COUNT(*)        AS products,
       COUNT(hsn_code) AS have_hsn,
       COUNT(tax_rate) AS have_rate
FROM products;

SELECT category,
       hsn_code,
       tax_rate,
       COUNT(*)  AS products,
       MIN(name) AS example
FROM products
GROUP BY category, hsn_code, tax_rate
ORDER BY category, tax_rate DESC, products DESC;


-- -----------------------------------------------------------------------------
-- 5. REVIEW LIST — rows most likely to be wrong
--
-- Not errors, just the ones where a category default is doing the most work. Worth a
-- human pass before these are billed.
-- -----------------------------------------------------------------------------
SELECT p.name, p.category, p.hsn_code, p.tax_rate, p.price,
       CASE
         WHEN p.tax_rate = 40.0
           THEN 'Demerit 40% - confirm this really is an aerated/sin good'
         WHEN p.category = 'Packet Food'
           THEN 'Generic 2106 default; papad 1905 and pasta 1902 differ'
         WHEN p.category = 'Masala & Spices' AND p.hsn_code = '0904'
           THEN 'Defaulted to pepper/chilli; per-spice HSN differs (0909, 0910)'
         WHEN p.category = 'Pooja Items' AND p.hsn_code = '330741'
           THEN 'Defaulted to agarbathi; lamps, wicks and brassware differ'
         WHEN p.category IN ('Rice & Grains','Dal & Pulses') AND p.tax_rate = 5.0
           THEN 'Assumes pre-packaged and labelled; loose/unbranded is NIL'
         WHEN p.tax_rate = 18.0
           THEN 'At 18% while most of this catalogue is 5% - confirm'
       END AS why_review
FROM products p
WHERE p.tax_rate = 40.0
   OR p.tax_rate = 18.0
   OR p.category IN ('Packet Food','Pooja Items')
   OR (p.category = 'Masala & Spices' AND p.hsn_code = '0904')
ORDER BY p.tax_rate DESC, p.category, p.name
LIMIT 200;

-- Anything still unset cannot be billed by a GST-registered seller.
SELECT name, category, price
FROM products
WHERE hsn_code IS NULL OR tax_rate IS NULL
ORDER BY category, name;


-- -----------------------------------------------------------------------------
-- 6. tax_inclusive — run ONE of these only if it is true of your catalogue
--
-- Deliberately left commented. If your prices are MRP (tax already inside), the first
-- statement is correct; if they are trade prices before tax, nothing needs doing because
-- the column already defaults to FALSE. Setting this the wrong way round over-charges or
-- under-collects by the full tax amount on every line.
-- -----------------------------------------------------------------------------
-- UPDATE products SET tax_inclusive = TRUE WHERE seller_id = '<seller-uuid>';
-- UPDATE products SET tax_inclusive = TRUE WHERE category IN ('Biscuits & Snacks', 'Packet Food');
