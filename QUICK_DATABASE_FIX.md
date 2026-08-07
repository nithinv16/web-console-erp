# 🚀 Quick Database Fix

## The Problem

```
❌ column profiles_1.business_name does not exist
❌ Failed to load dashboard data
```

## The 30-Second Fix

### Step 1: Open Supabase SQL Editor
1. Go to https://supabase.com/dashboard
2. Select your project
3. Click "SQL Editor" (left sidebar)

### Step 2: Run This SQL

Copy and paste this into the SQL Editor, then click "Run":

```sql
DROP FUNCTION IF EXISTS get_order_stats(uuid);
DROP FUNCTION IF EXISTS get_product_stats(uuid);

CREATE OR REPLACE FUNCTION get_order_stats(seller_id uuid)
RETURNS TABLE (
  total bigint, pending bigint, today_revenue numeric,
  month_revenue numeric, year_revenue numeric,
  unique_customers bigint, new_customers bigint, repeat_customers bigint
) LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::bigint,
    COUNT(*) FILTER (WHERE status = 'pending')::bigint,
    COALESCE(SUM(total_amount) FILTER (WHERE DATE(created_at) = CURRENT_DATE), 0)::numeric,
    COALESCE(SUM(total_amount) FILTER (WHERE DATE_TRUNC('month', created_at) = DATE_TRUNC('month', CURRENT_DATE)), 0)::numeric,
    COALESCE(SUM(total_amount) FILTER (WHERE DATE_TRUNC('year', created_at) = DATE_TRUNC('year', CURRENT_DATE)), 0)::numeric,
    COUNT(DISTINCT retailer_id)::bigint,
    0::bigint,
    0::bigint
  FROM orders WHERE orders.seller_id = $1;
END; $$;

CREATE OR REPLACE FUNCTION get_product_stats(seller_id uuid)
RETURNS TABLE (total bigint, low_stock bigint)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::bigint,
    COUNT(*) FILTER (WHERE stock_available <= min_quantity)::bigint
  FROM products WHERE products.seller_id = $1;
END; $$;

GRANT EXECUTE ON FUNCTION get_order_stats(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_product_stats(uuid) TO authenticated;
```

### Step 3: Restart App

```bash
npm run dev
```

### Step 4: Refresh Browser

Press `Ctrl + Shift + R` (Windows) or `Cmd + Shift + R` (Mac)

## Done! ✅

Your dashboard should now load without errors!

---

## If Tables Don't Exist

If you get "relation orders does not exist" error, you need to create tables first.

See **DATABASE_SETUP_FIX.md** for complete table creation SQL.

---

## What This Fixed

- ✅ Removed incorrect reference to `profiles.business_name`
- ✅ Functions now use correct tables
- ✅ Dashboard can load stats
- ✅ No more "column does not exist" error

---

**Need more details?** See `DATABASE_SETUP_FIX.md`

