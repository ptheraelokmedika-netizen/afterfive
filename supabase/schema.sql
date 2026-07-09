-- AFTER FIVE POS Supabase schema
-- This is optional. The app still works with browser localStorage when Vite Supabase env variables are empty.
-- IMPORTANT: Do not expose a service_role key in the frontend. Use only the publishable/anon key with VITE_SUPABASE_PUBLISHABLE_KEY.
-- For a public deploy, configure Auth and stricter Row Level Security before real production use.

create table if not exists af_categories (
  id uuid primary key,
  name text not null,
  type text,
  sort_order int,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists af_menu_items (
  id uuid primary key,
  name text not null,
  category_id uuid null,
  category_name text,
  type text check (type in ('food', 'drink')),
  price numeric not null,
  is_active boolean default true,
  sort_order int,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists af_promos (
  id uuid primary key,
  name text,
  code text,
  discount_type text check (discount_type in ('percent', 'amount')),
  amount numeric,
  applies_to text,
  is_active boolean default true,
  start_date date null,
  end_date date null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists af_orders (
  id uuid primary key,
  order_number text unique,
  order_date date,
  customer_name text,
  cashier_name text,
  status text,
  subtotal numeric,
  item_discount_total numeric,
  soft_opening_discount numeric,
  global_discount numeric,
  promo_discount numeric,
  total numeric,
  total_paid numeric,
  change_amount numeric,
  payment_summary text,
  note text,
  instagram_tag_note text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists af_order_items (
  id uuid primary key,
  order_id uuid references af_orders(id) on delete cascade,
  menu_item_id uuid null,
  item_name text,
  category_name text,
  type text,
  qty numeric,
  unit_price numeric,
  item_discount_type text,
  item_discount_value numeric,
  item_discount_amount numeric,
  campaign_discount_amount numeric,
  line_total numeric,
  created_at timestamptz default now()
);

create table if not exists af_order_payments (
  id uuid primary key,
  order_id uuid references af_orders(id) on delete cascade,
  method text,
  amount numeric,
  reference_note text,
  created_at timestamptz default now()
);

create table if not exists af_settings (
  id text primary key default 'main',
  data jsonb,
  updated_at timestamptz default now()
);

alter table af_categories enable row level security;
alter table af_menu_items enable row level security;
alter table af_promos enable row level security;
alter table af_orders enable row level security;
alter table af_order_items enable row level security;
alter table af_order_payments enable row level security;
alter table af_settings enable row level security;

-- Internal-use option only:
-- If this POS is used by a trusted private team and the anon key is not shared publicly,
-- you may allow anon read/write during testing. For public production, replace this
-- with authenticated user policies scoped to your cafe/staff accounts.
create policy "internal anon access af_settings" on af_settings for all using (true) with check (true);
