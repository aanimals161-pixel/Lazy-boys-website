-- Lazy Boys Supabase schema.
-- Run this once in Supabase Dashboard -> SQL Editor before starting the app.
-- The Next.js app never creates tables or runs migrations at runtime.

create table if not exists public.orders (
  id uuid primary key,
  code text not null unique,
  customer_name text not null,
  phone text not null,
  mode text not null check (mode in ('delivery', 'pickup')),
  address text,
  notes text,
  items text not null,
  subtotal integer not null,
  delivery_fee integer not null,
  tax_amount integer not null default 0,
  tax_rate numeric(6, 2) not null default 0,
  total integer not null,
  status text not null,
  admin_status text,
  payment_method text not null default 'cod'
    check (payment_method in ('cod', 'card', 'jazzcash', 'easypaisa')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'pending', 'paid', 'failed', 'cancelled')),
  payment_ref text,
  paid_at timestamptz,
  created_at timestamptz not null
);

create index if not exists idx_orders_code on public.orders (code);
create index if not exists idx_orders_created_at on public.orders (created_at desc);

create table if not exists public.payment_intents (
  token text primary key,
  order_code text not null references public.orders (code) on delete cascade,
  provider text not null,
  method text not null check (method in ('card', 'jazzcash', 'easypaisa')),
  amount integer not null,
  status text not null check (status in ('pending', 'paid', 'failed', 'cancelled')),
  provider_ref text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  paid_at timestamptz
);

create index if not exists idx_payment_intents_order on public.payment_intents (order_code);

create table if not exists public.catalog_categories (
  id text primary key,
  label text not null,
  icon text not null default '✦',
  description text not null default '',
  sort_order integer not null default 0,
  active boolean not null default true
);

create table if not exists public.catalog_products (
  id text primary key,
  category_id text not null,
  name text not null,
  price integer not null,
  description text not null default '',
  image text not null default '',
  tags text not null default '[]',
  emoji text not null default '🍔',
  note text not null default '',
  tone text not null default 'mustard',
  customizable boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0
);

create index if not exists idx_catalog_products_category on public.catalog_products (category_id);

create table if not exists public.tax_settings (
  id integer primary key check (id = 1),
  name text not null default 'Sales Tax',
  rate_percent numeric(6, 2) not null default 0,
  enabled boolean not null default false,
  applies_to_delivery boolean not null default false
);

-- Server-only access. The browser never receives the service-role key, and
-- row-level security keeps anon/authenticated clients away from these tables.
alter table public.orders enable row level security;
alter table public.payment_intents enable row level security;
alter table public.catalog_categories enable row level security;
alter table public.catalog_products enable row level security;
alter table public.tax_settings enable row level security;

grant usage on schema public to service_role;
grant all on table public.orders to service_role;
grant all on table public.payment_intents to service_role;
grant all on table public.catalog_categories to service_role;
grant all on table public.catalog_products to service_role;
grant all on table public.tax_settings to service_role;

-- Atomically create a payment intent and mark the order as payment-pending.
create or replace function public.create_payment_intent(
  p_token text,
  p_order_code text,
  p_provider text,
  p_method text,
  p_amount integer
)
returns setof public.payment_intents
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_intent public.payment_intents%rowtype;
  v_now timestamptz := now();
begin
  select * into v_order
  from public.orders
  where code = upper(p_order_code)
  for update;

  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.payment_status = 'paid' then
    raise exception 'Order is already paid.';
  end if;

  insert into public.payment_intents (
    token, order_code, provider, method, amount, status,
    provider_ref, created_at, updated_at, paid_at
  )
  values (
    p_token, v_order.code, p_provider, p_method, p_amount, 'pending',
    null, v_now, v_now, null
  )
  returning * into v_intent;

  update public.orders
  set payment_method = p_method,
      payment_status = 'pending',
      payment_ref = null,
      paid_at = null
  where code = v_order.code;

  return next v_intent;
  return;
end;
$$;

-- Atomically close a payment intent and update its order. Safe to call again
-- with the same paid intent; a paid intent can never be downgraded to failed.
create or replace function public.complete_payment_intent(
  p_token text,
  p_outcome text
)
returns setof public.payment_intents
language plpgsql
security definer
set search_path = public
as $$
declare
  v_intent public.payment_intents%rowtype;
  v_now timestamptz := now();
  v_paid_at timestamptz;
  v_provider_ref text;
begin
  select * into v_intent
  from public.payment_intents
  where token = p_token
  for update;

  if not found then
    raise exception 'Payment session not found.';
  end if;

  if v_intent.status = 'paid' then
    return next v_intent;
    return;
  end if;

  if v_intent.status <> 'pending' then
    raise exception 'Payment session is already closed.';
  end if;

  if p_outcome not in ('paid', 'failed') then
    raise exception 'Invalid payment outcome.';
  end if;

  v_paid_at := case when p_outcome = 'paid' then v_now else null end;
  v_provider_ref := case
    when p_outcome = 'paid' then 'sandbox_' || left(p_token, 12)
    else null
  end;

  update public.payment_intents
  set status = p_outcome,
      provider_ref = v_provider_ref,
      updated_at = v_now,
      paid_at = v_paid_at
  where token = p_token
  returning * into v_intent;

  update public.orders
  set payment_method = v_intent.method,
      payment_status = p_outcome,
      payment_ref = v_provider_ref,
      paid_at = v_paid_at
  where code = v_intent.order_code;

  return next v_intent;
  return;
end;
$$;

revoke all on function public.create_payment_intent(text, text, text, text, integer) from public;
revoke all on function public.complete_payment_intent(text, text) from public;
revoke all on function public.create_payment_intent(text, text, text, text, integer) from anon, authenticated;
revoke all on function public.complete_payment_intent(text, text) from anon, authenticated;
grant execute on function public.create_payment_intent(text, text, text, text, integer) to service_role;
grant execute on function public.complete_payment_intent(text, text) to service_role;
