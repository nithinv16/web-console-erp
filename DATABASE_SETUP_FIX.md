# 🔧 Database Setup & Error Fix Guide

## Current Errors

You're seeing these errors because your Supabase database needs the correct tables and functions:

```
✅ Supabase is connected!
❌ column profiles_1.business_name does not exist
❌ Failed to load dashboard data
```

## What's Wrong

The database is missing or has incorrectly configured:
1. SQL RPC functions (`get_order_stats`, `get_product_stats`)
2. Required tables (`orders`, `products`, `seller_details`, etc.)

## Solution Steps

### Option 1: Run SQL Migration (Recommended)

1. **Open Supabase Dashboard**:
   - Go to https://supabase.com/dashboard
   - Select your project
   - Click "SQL Editor" in left sidebar

2. **Run the Migration**:
   - Click "New query"
   - Copy the contents from `supabase/migrations/fix_business_stats.sql`
   - Paste into the SQL editor
   - Click "Run" or press `Ctrl+Enter`

3. **Verify Success**:
   - You should see "Success. No rows returned"
   - Functions `get_order_stats` and `get_product_stats` are now created

4. **Restart Your App**:
   ```bash
   npm run dev
   ```

### Option 2: Manual SQL Fix

If you prefer to fix it manually, run this SQL in Supabase SQL Editor:

```sql
-- Create get_order_stats function
CREATE OR REPLACE FUNCTION get_order_stats(seller_id uuid)
RETURNS TABLE (
  total bigint,
  pending bigint,
  today_revenue numeric,
  month_revenue numeric,
  year_revenue numeric,
  unique_customers bigint,
  new_customers bigint,
  repeat_customers bigint
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  WITH order_stats AS (
    SELECT
      COUNT(*) as total_orders,
      COUNT(*) FILTER (WHERE status = 'pending') as pending_orders,
      COALESCE(SUM(total_amount) FILTER (WHERE DATE(created_at) = CURRENT_DATE), 0) as revenue_today,
      COALESCE(SUM(total_amount) FILTER (WHERE DATE_TRUNC('month', created_at) = DATE_TRUNC('month', CURRENT_DATE)), 0) as revenue_month,
      COALESCE(SUM(total_amount) FILTER (WHERE DATE_TRUNC('year', created_at) = DATE_TRUNC('year', CURRENT_DATE)), 0) as revenue_year,
      COUNT(DISTINCT retailer_id) as customers_unique
    FROM orders
    WHERE orders.seller_id = $1
  )
  SELECT
    total_orders::bigint,
    pending_orders::bigint,
    revenue_today::numeric,
    revenue_month::numeric,
    revenue_year::numeric,
    customers_unique::bigint,
    0::bigint,  -- new_customers
    0::bigint   -- repeat_customers
  FROM order_stats;
END;
$$;

-- Create get_product_stats function
CREATE OR REPLACE FUNCTION get_product_stats(seller_id uuid)
RETURNS TABLE (
  total bigint,
  low_stock bigint
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::bigint as total_products,
    COUNT(*) FILTER (WHERE stock_available <= min_quantity)::bigint as low_stock_products
  FROM products
  WHERE products.seller_id = $1;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION get_order_stats(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_product_stats(uuid) TO authenticated;
```

### Option 3: Create Required Tables

If tables don't exist, create them:

```sql
-- Create seller_details table
CREATE TABLE IF NOT EXISTS seller_details (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name text NOT NULL,
  owner_name text,
  seller_type text CHECK (seller_type IN ('wholesaler', 'manufacturer', 'distributor')),
  gst_number text,
  phone text,
  address jsonb,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id)
);

-- Create orders table
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_number text UNIQUE NOT NULL,
  seller_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  retailer_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  total_amount numeric(10,2) NOT NULL,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create products table
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  brand text,
  category text,
  subcategory text,
  price numeric(10,2) NOT NULL,
  min_quantity integer DEFAULT 1,
  stock_available integer DEFAULT 0,
  unit text DEFAULT 'pcs',
  status text DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create master_products table for Quick Add
CREATE TABLE IF NOT EXISTS master_products (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name text NOT NULL,
  brand text NOT NULL,
  category text NOT NULL,
  subcategory text,
  min_qty integer DEFAULT 1,
  unit text DEFAULT 'pcs',
  created_at timestamptz DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_orders_seller_id ON orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_seller_id ON products(seller_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_master_products_name ON master_products(name);

-- Enable Row Level Security
ALTER TABLE seller_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE master_products ENABLE ROW LEVEL SECURITY;

-- Create RLS Policies
CREATE POLICY "Users can view their own seller details" ON seller_details
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own seller details" ON seller_details
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Sellers can view their orders" ON orders
  FOR SELECT USING (auth.uid() = seller_id OR auth.uid() = retailer_id);

CREATE POLICY "Sellers can view their products" ON products
  FOR SELECT USING (auth.uid() = seller_id);

CREATE POLICY "Anyone can view master products" ON master_products
  FOR SELECT USING (true);
```

## Verification Steps

### 1. Check Functions Exist

Run in SQL Editor:
```sql
SELECT 
  routine_name,
  routine_type
FROM information_schema.routines 
WHERE routine_name IN ('get_order_stats', 'get_product_stats');
```

**Expected**: Should return 2 rows

### 2. Check Tables Exist

Run in SQL Editor:
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_name IN ('orders', 'products', 'seller_details', 'master_products');
```

**Expected**: Should return 4 rows

### 3. Test Functions

Run in SQL Editor:
```sql
-- Replace 'your-user-id' with actual user ID
SELECT * FROM get_order_stats('your-user-id');
SELECT * FROM get_product_stats('your-user-id');
```

**Expected**: Should return stats (may be zeros if no data)

## After Fixing

1. **Restart Dev Server**:
   ```bash
   npm run dev
   ```

2. **Check Browser Console**:
   - Should see: ✅ Dashboard loaded successfully
   - No more "column does not exist" errors

3. **Check Dashboard**:
   - Orange warning banner should disappear
   - Stats should show (may be zeros if no data)
   - No "Failed to load" message

## Adding Sample Data (Optional)

To test with actual data, add some sample records:

```sql
-- Insert sample seller details
INSERT INTO seller_details (user_id, business_name, owner_name, seller_type)
VALUES (auth.uid(), 'Test Business', 'Test Owner', 'wholesaler');

-- Insert sample products
INSERT INTO products (seller_id, name, brand, category, price, stock_available)
VALUES 
  (auth.uid(), 'Product 1', 'Brand A', 'Category 1', 100.00, 50),
  (auth.uid(), 'Product 2', 'Brand B', 'Category 2', 150.00, 30);

-- Insert sample master products
INSERT INTO master_products (name, brand, category, unit)
VALUES 
  ('Rice', 'Brand X', 'Food', 'kg'),
  ('Sugar', 'Brand Y', 'Food', 'kg'),
  ('Cooking Oil', 'Brand Z', 'Food', 'litre');
```

## Troubleshooting

### Error: "function get_order_stats does not exist"
**Solution**: Run the SQL migration (Option 1 or 2 above)

### Error: "relation orders does not exist"
**Solution**: Create tables using Option 3 above

### Error: "permission denied for function"
**Solution**: Grant execute permissions:
```sql
GRANT EXECUTE ON FUNCTION get_order_stats(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_product_stats(uuid) TO authenticated;
```

### Still seeing "column profiles_1.business_name"
**Solution**: 
1. Make sure you ran the migration
2. Restart your app: `npm run dev`
3. Hard refresh browser: `Ctrl + Shift + R`

## Summary

| Issue | Solution |
|-------|----------|
| Missing functions | Run SQL migration |
| Missing tables | Create tables (Option 3) |
| Column does not exist | Functions were using profiles instead of seller_details |
| Permission denied | Grant execute permissions |

## Next Steps

After fixing the database:
1. ✅ Functions created
2. ✅ Tables exist
3. ✅ Permissions granted
4. ✅ App restarted
5. ✅ Dashboard loads data!

---

**Need Help?**
- Check Supabase Dashboard → SQL Editor for errors
- View logs in Supabase Dashboard → Logs
- Check browser console for specific error messages

Your database should now be properly configured! 🎉

