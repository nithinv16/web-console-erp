-- ============================================================
-- DukaaOn Operational Intelligence Platform — Supabase schema
-- Run this in the Supabase SQL editor. All tables are prefixed
-- oi_. The app automatically switches from demo data to these
-- tables once they exist and contain rows.
-- ============================================================

create table if not exists oi_retailers (
  id text primary key,
  name text not null,
  owner text,
  area text not null,
  phone text,
  credit_limit numeric default 0,
  credit_days int default 14,
  segment text default 'C' check (segment in ('A','B','C')),
  archetype text default 'average',
  since date default now(),
  created_at timestamptz default now()
);

create table if not exists oi_orders (
  id text primary key,
  retailer_id text references oi_retailers(id),
  date date not null,
  amount numeric not null,
  items int default 0,
  status text default 'delivered' check (status in ('delivered','pending','cancelled')),
  created_at timestamptz default now()
);

create table if not exists oi_invoices (
  id text primary key,
  order_id text,
  retailer_id text references oi_retailers(id),
  amount numeric not null,
  issue_date date not null,
  due_date date not null,
  paid_date date,
  paid_amount numeric default 0,
  created_at timestamptz default now()
);

create table if not exists oi_reps (
  id text primary key,
  name text not null,
  phone text,
  joined date default now(),
  created_at timestamptz default now()
);

create table if not exists oi_routes (
  id text primary key,
  name text not null,
  area text not null,
  day int not null check (day between 0 and 6),
  rep_id text references oi_reps(id),
  retailer_ids text[] default '{}',
  created_at timestamptz default now()
);

create table if not exists oi_visits (
  id text primary key,
  date date not null,
  route_id text references oi_routes(id),
  rep_id text references oi_reps(id),
  retailer_id text references oi_retailers(id),
  status text default 'productive' check (status in ('productive','no_order','missed')),
  order_amount numeric default 0,
  collected_amount numeric default 0,
  no_order_reason text,
  created_at timestamptz default now()
);

create table if not exists oi_stock (
  sku text primary key,
  name text not null,
  category text,
  warehouse text default 'Main Godown',
  qty numeric default 0,
  unit_cost numeric default 0,
  mrp numeric default 0,
  avg_daily_sales numeric default 0,
  last_sold_days_ago int default 0,
  reorder_level numeric default 0,
  created_at timestamptz default now()
);

create table if not exists oi_stock_movements (
  id text primary key,
  sku text references oi_stock(sku),
  type text check (type in ('in','out','adjust')),
  qty numeric not null,
  date date not null,
  ref text,
  warehouse text,
  created_at timestamptz default now()
);

create table if not exists oi_schemes (
  id text primary key,
  name text not null,
  type text check (type in ('qty_discount','free_goods','display','cashback')),
  product_focus text,
  start_date date,
  end_date date,
  budget numeric default 0,
  spent numeric default 0,
  target_count int default 0,
  participating_ids text[] default '{}',
  baseline_sales numeric default 0,
  scheme_sales numeric default 0,
  created_at timestamptz default now()
);

create table if not exists oi_market_signals (
  id text primary key,
  date date not null,
  area text,
  rep_id text,
  type text check (type in ('competitor','demand','price','stockout')),
  note text not null,
  severity text default 'low' check (severity in ('low','medium','high')),
  created_at timestamptz default now()
);

create table if not exists oi_memory_notes (
  id text primary key,
  retailer_id text references oi_retailers(id),
  date date not null,
  author text,
  note text not null,
  tag text default 'general' check (tag in ('preference','credit','complaint','opportunity','general')),
  created_at timestamptz default now()
);

-- RLS: enable and allow authenticated users full access (adjust to your org model)
do $$
declare t text;
begin
  foreach t in array array['oi_retailers','oi_orders','oi_invoices','oi_reps','oi_routes','oi_visits','oi_stock','oi_stock_movements','oi_schemes','oi_market_signals','oi_memory_notes']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "authenticated_all_%s" on %I', t, t);
    execute format('create policy "authenticated_all_%s" on %I for all to authenticated using (true) with check (true)', t, t);
  end loop;
end $$;
