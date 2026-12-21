-- =============================================================================
-- HSN master + category defaults
--
-- One source of truth for HSN codes and GST rates, used by three consumers:
--   1. the one-off backfill (sql/data/populate_product_hsn_and_gst.sql)
--   2. auto-fill when a seller picks a category on the product form
--   3. the offline cache, so a product can be added correctly with no network
-- =============================================================================
--
-- WHY NEW TABLES RATHER THAN THE EXISTING ONES
--
-- `hsn_codes`, `hsn_tax_rates`, `tax_rates` and `state_tax_rules` are declared in
-- sql/tax_management_migration.sql and sql/production_readiness_migration.sql, and
-- lib/services/tax-calculation-engine.ts and lib/services/tax-rate-manager.ts query them
-- across ~10 call sites. Verified against information_schema: ALL FOUR ARE ABSENT from
-- the deployed database.
--
-- That has a consequence worth stating plainly. tax-calculation-engine.ts:367-390 queries
-- `hsn_tax_rates` and then does `if (error || !data) return { cgst_rate: 9, sgst_rate: 9,
-- igst_rate: 18 }`. Because the table does not exist the query ALWAYS errors, so that
-- engine has been returning 18% for every HSN code ever asked of it — and the
-- /api/tax/calculate, /api/tax/calculate-bulk and /api/tax/validate routes are built on
-- it. Post-GST-2.0 most of a grocery catalogue is 5%, so it is silently wrong nearly
-- everywhere.
--
-- These tables are deliberately named erp_* to avoid colliding with those unbuilt ones,
-- so the legacy services can be migrated or deleted on their own schedule rather than
-- this migration having to fix them at the same time.
--
-- RATES ARE POST-GST-2.0 (effective 22 September 2025), which replaced six slabs with
-- 5% / 18% plus 40% for demerit goods. Seeded from the GST Council 56th meeting outcome.
-- THIS IS A STARTER SET FOR AN INDIAN GROCERY / KIRANA CATALOGUE AND MUST BE REVIEWED BY
-- WHOEVER SIGNS THE GST RETURNS. Rates change; `effective_from` and the notes exist so a
-- change can be applied without guesswork about what the old value meant.
--
-- TENANCY: none. This is reference data shared by every seller, readable by any
-- authenticated user and writable only by service_role. A seller's own choice lives on
-- products.hsn_code / products.tax_rate and always wins.
--
-- Idempotent.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. HSN master
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS erp_hsn_codes (
    code            VARCHAR(20) PRIMARY KEY,
    description     TEXT NOT NULL,
    tax_rate        NUMERIC(5,2) NOT NULL CHECK (tax_rate >= 0 AND tax_rate <= 100),
    is_service      BOOLEAN NOT NULL DEFAULT FALSE,
    effective_from  DATE NOT NULL DEFAULT '2025-09-22',
    note            TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE erp_hsn_codes IS
    'HSN/SAC master with the GST rate for each code. Reference data, shared across '
    'sellers. A product may override via products.tax_rate.';
COMMENT ON COLUMN erp_hsn_codes.effective_from IS
    'When this rate took effect. Defaults to 2025-09-22, the GST 2.0 changeover.';
COMMENT ON COLUMN erp_hsn_codes.note IS
    'Caveats that matter at billing time — most importantly whether a staple is only '
    'rated when pre-packaged and labelled, versus NIL when sold loose.';

-- Description search for the product form's HSN picker. pg_trgm gives useful partial
-- matches ("cocnut" -> "coconut"); a plain LIKE would not.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_trgm') THEN
        CREATE EXTENSION IF NOT EXISTS pg_trgm;
        CREATE INDEX IF NOT EXISTS idx_erp_hsn_codes_description_trgm
            ON erp_hsn_codes USING gin (description gin_trgm_ops);
    ELSE
        -- Falls back to a prefix-capable btree so the picker still works, just without
        -- fuzzy matching.
        CREATE INDEX IF NOT EXISTS idx_erp_hsn_codes_description
            ON erp_hsn_codes (lower(description));
    END IF;
END;
$$;


-- -----------------------------------------------------------------------------
-- 2. Category -> default HSN
--
-- Keyed on the free-text `products.category` values actually in use. A category is a
-- coarse key, so this is a starting suggestion, never an assertion.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS erp_category_hsn_defaults (
    category    VARCHAR(120) PRIMARY KEY,
    hsn_code    VARCHAR(20) NOT NULL REFERENCES erp_hsn_codes(code) ON UPDATE CASCADE,
    confidence  VARCHAR(10) NOT NULL DEFAULT 'medium'
                CHECK (confidence IN ('high','medium','low')),
    note        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE erp_category_hsn_defaults IS
    'Suggested HSN per product category, used to pre-fill the product form. `confidence` '
    'says how uniform the category is: low means it genuinely spans several rates and the '
    'suggestion will be wrong for some products.';
COMMENT ON COLUMN erp_category_hsn_defaults.confidence IS
    'high = category maps to one code. medium = one code dominates. low = genuinely mixed, '
    'so the UI should prompt the user to confirm rather than quietly accept the default.';


-- -----------------------------------------------------------------------------
-- 3. Seed the HSN master
--
-- ON CONFLICT DO UPDATE so re-running corrects a rate rather than silently skipping it —
-- which is what you want when a Council meeting changes something.
-- -----------------------------------------------------------------------------
INSERT INTO erp_hsn_codes (code, description, tax_rate, note, is_service) VALUES
    -- Cereals, flours and staples
    ('1006',   'Rice',                                          5.0,  'NIL if sold loose/unbranded; 5% pre-packaged and labelled', FALSE),
    ('1101',   'Wheat flour (atta), maida',                     5.0,  'NIL if loose/unbranded', FALSE),
    ('1102',   'Cereal flours other than wheat',                5.0,  'NIL if loose/unbranded', FALSE),
    ('1103',   'Cereal groats, meal and pellets (sooji, rava)', 5.0,  NULL, FALSE),
    ('1104',   'Rolled or flaked grains (aval, poha)',          5.0,  NULL, FALSE),
    ('0713',   'Dried leguminous vegetables (dal, pulses)',     5.0,  'NIL if loose/unbranded', FALSE),
    ('1902',   'Pasta, noodles, semiya, vermicelli',            5.0,  NULL, FALSE),
    ('1905',   'Bread, biscuits, rusk, bakery products',        5.0,  'Reduced from 18% on 22-09-2025', FALSE),
    ('2106',   'Food preparations not elsewhere specified',     5.0,  'Namkeen, mixes, instant foods', FALSE),

    -- Spices and condiments
    ('0904',   'Pepper and chillies',                           5.0,  NULL, FALSE),
    ('0906',   'Cinnamon',                                      5.0,  NULL, FALSE),
    ('0907',   'Cloves',                                        5.0,  NULL, FALSE),
    ('0908',   'Nutmeg, mace, cardamom',                        5.0,  NULL, FALSE),
    ('0909',   'Coriander, cumin, fennel, fenugreek seeds',     5.0,  NULL, FALSE),
    ('0910',   'Ginger, turmeric, other spices, mixed spices',  5.0,  NULL, FALSE),
    ('2103',   'Sauces, mixed condiments, curry powder',        5.0,  'Reduced from 12% on 22-09-2025', FALSE),
    ('1301',   'Gums and resins (asafoetida / kayam)',          5.0,  NULL, FALSE),

    -- Oils and fats
    ('1507',   'Soya-bean oil',                                 5.0,  NULL, FALSE),
    ('1508',   'Groundnut oil',                                 5.0,  NULL, FALSE),
    ('1511',   'Palm oil',                                      5.0,  NULL, FALSE),
    ('1512',   'Sunflower, safflower or cotton-seed oil',       5.0,  NULL, FALSE),
    ('1513',   'Coconut, palm kernel or babassu oil',           5.0,  NULL, FALSE),
    ('1514',   'Rape, colza or mustard oil',                    5.0,  NULL, FALSE),
    ('1515',   'Other fixed vegetable fats and oils',           5.0,  NULL, FALSE),

    -- Dairy
    ('0401',   'Milk and cream, not concentrated',              0.0,  'Fresh/pasteurised is NIL; UHT and flavoured are 5%', FALSE),
    ('0402',   'Milk powder, condensed milk',                   5.0,  NULL, FALSE),
    ('0405',   'Butter and ghee',                               5.0,  'Reduced from 12% on 22-09-2025', FALSE),
    ('0406',   'Cheese and curd',                               5.0,  'Reduced from 12% on 22-09-2025', FALSE),

    -- Beverages
    ('0901',   'Coffee',                                        5.0,  NULL, FALSE),
    ('0902',   'Tea',                                           5.0,  NULL, FALSE),
    ('2009',   'Fruit and vegetable juices',                    5.0,  'Reduced from 12% on 22-09-2025', FALSE),
    ('2201',   'Packaged drinking and mineral water',          18.0,  NULL, FALSE),
    ('2202',   'Aerated and sweetened beverages',              40.0,  'DEMERIT RATE. Colas, sodas, energy drinks', FALSE),

    -- Sugar and salt
    ('1701',   'Cane or beet sugar',                            5.0,  NULL, FALSE),
    ('170113', 'Jaggery, khandsari (vellam, sharkara)',         0.0,  'NIL rated', FALSE),
    ('1702',   'Other sugars, glucose, honey substitutes',      5.0,  NULL, FALSE),
    ('2501',   'Salt, including iodised salt',                  0.0,  'NIL rated', FALSE),

    -- Household and personal care. All moved to 5% on 22-09-2025.
    ('3401',   'Soap, toilet soap, soap bars',                  5.0,  'Reduced from 18% on 22-09-2025', FALSE),
    ('3402',   'Detergents and washing preparations',           5.0,  'Reduced from 18% on 22-09-2025', FALSE),
    ('3305',   'Hair oil, shampoo and hair preparations',       5.0,  'Reduced from 18% on 22-09-2025', FALSE),
    ('3306',   'Toothpaste and oral hygiene preparations',      5.0,  'Reduced from 18% on 22-09-2025', FALSE),
    ('3307',   'Shaving, deodorant and bath preparations',      5.0,  NULL, FALSE),
    ('330741', 'Agarbathi and other odoriferous preparations',  5.0,  NULL, FALSE),
    ('9603',   'Brooms, brushes, mops',                         5.0,  'Reduced from 18% on 22-09-2025', FALSE),
    ('2914',   'Ketones, including camphor',                   18.0,  NULL, FALSE),

    -- Agriculture
    ('2309',   'Animal and cattle feed preparations',           0.0,  'NIL rated', FALSE),
    ('3101',   'Organic fertilisers',                           5.0,  NULL, FALSE),

    -- Fresh produce, all NIL
    ('0701',   'Potatoes, fresh or chilled',                    0.0,  'NIL rated', FALSE),
    ('0703',   'Onions, garlic, leeks, fresh',                  0.0,  'NIL rated', FALSE),
    ('0707',   'Cucumbers and gherkins, fresh',                 0.0,  'NIL rated', FALSE),
    ('0803',   'Bananas, fresh',                                0.0,  'NIL rated', FALSE),
    ('0805',   'Citrus fruit, fresh',                           0.0,  'NIL rated', FALSE),

    -- Hardware
    ('3214',   'Mastics, fillers, sealants (M-Seal type)',     18.0,  NULL, FALSE),
    ('3208',   'Paints and varnishes',                         18.0,  NULL, FALSE),

    -- Common services, for service lines on an invoice
    ('996511', 'Road transport of goods (freight)',             5.0,  NULL, TRUE),
    ('9997',   'Other services',                               18.0, NULL, TRUE)
ON CONFLICT (code) DO UPDATE
   SET description = EXCLUDED.description,
       tax_rate    = EXCLUDED.tax_rate,
       note        = EXCLUDED.note,
       is_service  = EXCLUDED.is_service,
       updated_at  = NOW();


-- -----------------------------------------------------------------------------
-- 4. Seed the category defaults
--
-- Categories are the live `products.category` values. `confidence` drives whether the UI
-- treats the suggestion as safe or asks the user to confirm.
-- -----------------------------------------------------------------------------
INSERT INTO erp_category_hsn_defaults (category, hsn_code, confidence, note) VALUES
    ('Rice & Grains',         '1006',   'medium', 'Atta/maida belong to 1101; assumes pre-packaged'),
    ('Dal & Pulses',          '0713',   'high',   'Assumes pre-packaged and labelled'),
    ('Masala & Spices',       '0904',   'low',    'Per-spice codes differ: 0909, 0910, 2103'),
    ('Oil & Ghee',            '1513',   'medium', 'Ghee is 0405; both are 5% so the rate is safe'),
    ('Tea, Coffee & Drinks',  '0902',   'low',    'Coffee 0901, water 2201 at 18%, aerated 2202 at 40%'),
    ('Packet Food',           '2106',   'low',    'Papad 1905, pasta 1902 differ'),
    ('Biscuits & Snacks',     '1905',   'medium', 'Namkeen is 2106; both 5%'),
    ('Pooja Items',           '330741', 'low',    'Camphor 2914 is 18%; lamps and brassware differ'),
    ('Cattle Feed & Farm',    '2309',   'high',   'Animal feed is NIL rated'),
    ('Cleaning & Washing',    '3402',   'medium', 'Soap 3401, brooms 9603; all 5%'),
    ('Soap & Personal Care',  '3401',   'medium', 'Hair oil 3305, toothpaste 3306; all 5%'),
    ('Sugar, Salt & Jaggery', '2501',   'low',    'Salt NIL, sugar 1701 at 5%, jaggery NIL'),
    ('Milk & Dairy',          '0405',   'low',    'Fresh milk 0401 is NIL; butter/ghee/cheese 5%'),
    ('Vegetables & Fruits',   '0703',   'high',   'Fresh produce is NIL rated'),
    ('Hardware & Paint',      '3214',   'medium', 'Paints 3208; both 18%')
ON CONFLICT (category) DO UPDATE
   SET hsn_code   = EXCLUDED.hsn_code,
       confidence = EXCLUDED.confidence,
       note       = EXCLUDED.note;


-- -----------------------------------------------------------------------------
-- 5. Resolver
--
-- Single function the app and the backfill both call, so the two can never disagree
-- about what a category defaults to.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION erp_resolve_category_hsn(p_category TEXT)
RETURNS TABLE (hsn_code TEXT, tax_rate NUMERIC, confidence TEXT, description TEXT, note TEXT)
LANGUAGE sql STABLE
AS $$
    SELECT h.code::TEXT, h.tax_rate, d.confidence::TEXT, h.description,
           COALESCE(d.note, h.note)
      FROM erp_category_hsn_defaults d
      JOIN erp_hsn_codes h ON h.code = d.hsn_code
     WHERE d.category = p_category;
$$;

COMMENT ON FUNCTION erp_resolve_category_hsn(TEXT) IS
    'Suggested HSN and GST rate for a product category. Returns no rows for an unmapped '
    'category, which callers must treat as "ask the user" rather than substituting a rate.';


-- -----------------------------------------------------------------------------
-- 6. RLS — reference data: everyone reads, only service_role writes
-- -----------------------------------------------------------------------------
ALTER TABLE erp_hsn_codes             ENABLE ROW LEVEL SECURITY;
ALTER TABLE erp_category_hsn_defaults ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE v_table TEXT;
BEGIN
    FOREACH v_table IN ARRAY ARRAY['erp_hsn_codes','erp_category_hsn_defaults'] LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', v_table || '_read', v_table);

        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format($f$
                CREATE POLICY %I ON %I FOR SELECT TO authenticated USING (TRUE)
            $f$, v_table || '_read', v_table);
        END IF;

        -- No INSERT/UPDATE/DELETE policy is created, so with RLS enabled these are
        -- read-only for `authenticated`. service_role bypasses RLS and remains able to
        -- maintain them.
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format('GRANT SELECT ON %I TO authenticated', v_table);
        END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
            EXECUTE format('GRANT ALL ON %I TO service_role', v_table);
        END IF;
    END LOOP;
END;
$$;

DO $$
DECLARE v_fn TEXT;
BEGIN
    FOR v_fn IN
        SELECT p.oid::regprocedure::TEXT
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = 'erp_resolve_category_hsn'
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', v_fn);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', v_fn); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
            EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn); END IF;
    END LOOP;
END;
$$;


-- -----------------------------------------------------------------------------
-- 7. Summary
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_codes INT;
    v_cats  INT;
    v_orphan INT;
BEGIN
    SELECT COUNT(*) INTO v_codes FROM erp_hsn_codes;
    SELECT COUNT(*) INTO v_cats  FROM erp_category_hsn_defaults;

    -- Categories in use with no default: these are what a seller will have to fill in by
    -- hand, so they are worth naming now.
    SELECT COUNT(DISTINCT p.category) INTO v_orphan
      FROM products p
      LEFT JOIN erp_category_hsn_defaults d ON d.category = p.category
     WHERE p.category IS NOT NULL AND d.category IS NULL;

    RAISE NOTICE 'HSN master ready: % codes, % category defaults.', v_codes, v_cats;

    IF v_orphan > 0 THEN
        RAISE WARNING '% product categories have no HSN default and will not auto-fill. '
                      'List them with: SELECT DISTINCT p.category FROM products p LEFT JOIN '
                      'erp_category_hsn_defaults d ON d.category = p.category WHERE '
                      'd.category IS NULL;', v_orphan;
    END IF;
END;
$$;
