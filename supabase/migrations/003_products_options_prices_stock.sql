-- Migration 003: images, options, variants, per-market prices, per-market stock.
-- Additive only: product_variants is extended, never replaced (orders/cart_items reference it).
begin;

-- Visibility rule used by every public policy below.
create or replace function public.is_product_public(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.products p
    join public.categories c on c.id = p.category_id
    where p.id = p_id and p.status = 'published' and c.is_active
  );
$$;
grant execute on function public.is_product_public(uuid) to anon, authenticated;

-- Images (files live in the product-images bucket)
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  storage_path text not null,
  alt_fr text, alt_it text, alt_ar text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists product_images_product_idx on public.product_images(product_id, sort_order);
create unique index if not exists product_images_one_primary on public.product_images(product_id) where is_primary;

-- Free-form option groups (Couleur, Taille, Pointure, ...)
create table if not exists public.product_option_groups (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name_fr text not null check (btrim(name_fr) <> ''),
  name_it text, name_ar text,
  kind text not null default 'text' check (kind in ('text','color')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_option_groups_product_idx on public.product_option_groups(product_id, sort_order);

create table if not exists public.product_option_values (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.product_option_groups(id) on delete cascade,
  value_fr text not null check (btrim(value_fr) <> ''),
  value_it text, value_ar text,
  hex text check (hex is null or hex ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists product_option_values_group_idx on public.product_option_values(group_id, sort_order);

-- Variants: extend the existing table
alter table public.product_variants
  add column if not exists is_active boolean not null default true,
  add column if not exists sku text,
  add column if not exists option_key text;
create unique index if not exists product_variants_option_key_uq
  on public.product_variants(product_id, option_key) where option_key is not null;
create unique index if not exists product_variants_sku_uq
  on public.product_variants(sku) where sku is not null;

create table if not exists public.product_variant_options (
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  value_id uuid not null references public.product_option_values(id) on delete cascade,
  primary key (variant_id, value_id)
);

-- Independent price and promotion per market
create table if not exists public.product_market_prices (
  product_id uuid not null references public.products(id) on delete cascade,
  market text not null check (market in ('TN','IT')),
  price numeric(12,3) not null default 0 check (price >= 0),
  original_price numeric(12,3),
  promo_starts_at timestamptz,
  promo_ends_at timestamptz,
  promo_label_fr text, promo_label_it text, promo_label_ar text,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (product_id, market),
  check (original_price is null or original_price >= price),
  check (promo_ends_at is null or promo_starts_at is null or promo_ends_at > promo_starts_at)
);

-- Independent stock per variant and market (never exposed as an exact number)
create table if not exists public.variant_stock (
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  market text not null check (market in ('TN','IT')),
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (variant_id, market)
);

create or replace function public.variant_in_stock(p_variant uuid, p_market text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.variant_stock s
    join public.product_variants v on v.id = s.variant_id
    where s.variant_id = p_variant and s.market = p_market and s.quantity > 0
      and v.is_active and public.is_product_public(v.product_id)
  );
$$;
grant execute on function public.variant_in_stock(uuid, text) to anon, authenticated;

-- RLS
alter table public.product_images enable row level security;
alter table public.product_option_groups enable row level security;
alter table public.product_option_values enable row level security;
alter table public.product_variant_options enable row level security;
alter table public.product_market_prices enable row level security;
alter table public.variant_stock enable row level security;

do $$
declare t text;
begin
  foreach t in array array['product_images','product_option_groups','product_option_values',
                           'product_variant_options','product_market_prices','variant_stock']
  loop
    execute format('drop policy if exists "admin manage %1$s" on public.%1$I', t);
    execute format('create policy "admin manage %1$s" on public.%1$I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists "public read product_images" on public.product_images;
create policy "public read product_images" on public.product_images
  for select to anon, authenticated using (public.is_product_public(product_id));

drop policy if exists "public read product_option_groups" on public.product_option_groups;
create policy "public read product_option_groups" on public.product_option_groups
  for select to anon, authenticated using (public.is_product_public(product_id));

drop policy if exists "public read product_option_values" on public.product_option_values;
create policy "public read product_option_values" on public.product_option_values
  for select to anon, authenticated using (
    exists (select 1 from public.product_option_groups g
            where g.id = group_id and public.is_product_public(g.product_id)));

drop policy if exists "public read product_variant_options" on public.product_variant_options;
create policy "public read product_variant_options" on public.product_variant_options
  for select to anon, authenticated using (
    exists (select 1 from public.product_variants v
            where v.id = variant_id and v.is_active and public.is_product_public(v.product_id)));

drop policy if exists "public read product_market_prices" on public.product_market_prices;
create policy "public read product_market_prices" on public.product_market_prices
  for select to anon, authenticated using (is_active and public.is_product_public(product_id));

-- variant_stock: no public policy on purpose (use variant_in_stock()).

-- Backfill from the legacy columns
insert into public.product_market_prices (product_id, market, price, original_price)
select id, market, price, case when original_price >= price then original_price end
from public.products
on conflict do nothing;

insert into public.variant_stock (variant_id, market, quantity)
select v.id, p.market, greatest(coalesce(v.stock, 0), 0)
from public.product_variants v join public.products p on p.id = v.product_id
on conflict do nothing;

commit;