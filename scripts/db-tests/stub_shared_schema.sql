-- Minimal stand-in for the shared DukaaOn marketplace schema + Supabase built-ins,
-- shaped after the live-DB facts recorded in the migrations' own headers.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticator NOINHERIT LOGIN;
GRANT anon, authenticated, service_role TO authenticator;

CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, phone text, email text, phone_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.role', true), '') $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_number text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'retailer',
  status text DEFAULT 'active',
  business_details jsonb,
  location_address text, latitude numeric, longitude numeric,
  wallet_balance numeric DEFAULT 0,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
-- The live, permissive policies recorded in 20260915000000's header.
CREATE POLICY "Anyone can read profiles" ON profiles FOR SELECT USING (true);
CREATE POLICY "Authenticated users can insert profiles" ON profiles FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update profiles" ON profiles FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE seller_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  business_name text NOT NULL, owner_name text NOT NULL,
  seller_type text CHECK (seller_type IN ('wholesaler','manufacturer')),
  status text CHECK (status IN ('pending','approved','rejected')),
  address jsonb, location_address text, gst_number text, registration_number text,
  years_in_business int, description text, tags text[], is_active bool DEFAULT true,
  image_url text, latitude numeric, longitude numeric,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE seller_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY sd_read ON seller_details FOR SELECT USING (true);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid, name text NOT NULL, price numeric DEFAULT 0, mrp numeric,
  stock_available integer DEFAULT 0, stock_quantity integer, min_quantity integer,
  unit text, category text, status text DEFAULT 'available', is_active bool DEFAULT true,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY p_read ON products FOR SELECT USING (true);
CREATE POLICY p_own ON products FOR ALL TO authenticated USING (seller_id = auth.uid()) WITH CHECK (seller_id = auth.uid());

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid, business_name text, owner_name text, email text, phone_number text NOT NULL DEFAULT '',
  address jsonb, customer_type text DEFAULT 'manual', status text DEFAULT 'active', created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY c_own ON customers FOR ALL TO authenticated USING (seller_id = auth.uid()) WITH CHECK (seller_id = auth.uid());

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid, user_id uuid, retailer_id uuid REFERENCES profiles(id), customer_id uuid,
  items jsonb, status text DEFAULT 'pending', total_amount numeric DEFAULT 0,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY o_own ON orders FOR ALL TO authenticated USING (seller_id = auth.uid() OR user_id = auth.uid());

-- Legacy wholesaler notifications table.
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid, title text, message text, type text, data jsonb, read boolean DEFAULT false,
  created_at timestamptz DEFAULT now());
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE companies (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text);

-- A permissive policy of the kind the deleted seed scripts created.
CREATE POLICY "Allow all customer inserts" ON customers FOR INSERT WITH CHECK (true);
