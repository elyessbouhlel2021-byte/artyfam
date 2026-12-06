-- Migration 009 (FINAL FOR REVIEW, NOT APPLIED)
-- Single Tunisian store (TND only), product origin, Tunisia-only checkout,
-- WhatsApp validation flag, safe order deletion.
-- Non-destructive: no table, column, row or policy is dropped. Legacy IT rows stay but are no longer used.
begin;

-- 1. Product origin: mandatory, no default, chosen by the administrator.
alter table public.products add column if not exists origin text;

-- Test assignments confirmed by the administrator (these two products only, matched by id AND name).
update public.products set origin = 'tunisia'
 where id = '9c3650d2-3158-464b-9cc7-d6d386129070' and name_fr = 'sac a dos' and origin is null;
update public.products set origin = 'italy'
 where id = '51047129-b653-4a31-9dc7-bd6248678da6' and name_fr = 'wrg' and origin is null;

-- Any other product without an origin stops the migration: nothing is guessed.
do $$
begin
  if exists (select 1 from public.products where origin is null) then
    raise exception 'origin_not_set: a product has no origin, choose it explicitly before migrating';
  end if;
end $$;

alter table public.products alter column origin set not null;   -- no DEFAULT on purpose
alter table public.products drop constraint if exists products_origin_check;
alter table public.products add constraint products_origin_check check (origin in ('tunisia','italy'));
create index if not exists products_origin_idx on public.products(origin);

-- 2. Delivery details and WhatsApp validation (notes already exists on orders).
alter table public.orders
  add column if not exists governorate text,
  add column if not exists delegation text,
  add column if not exists whatsapp_validated_at timestamptz,
  add column if not exists returned_at timestamptz,
  add column if not exists return_received boolean,
  add column if not exists return_defective boolean,
  add column if not exists return_restocked boolean,
  add column if not exists return_note text;

-- 3. Tunisia-only checkout. Always TND. Price and stock come from the 'TN' rows.
create or replace function public.place_order_tn(
  p_name text, p_phone text, p_governorate text, p_delegation text,
  p_address text, p_notes text, p_lines jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  l jsonb; v_ref text; v_pid uuid; v_color text; v_size text; v_qty int;
  v_variant uuid; v_stock int; v_row public.product_market_prices; v_unit numeric;
  v_color_name text; v_size_name text; v_has_row boolean; v_prod public.products;
  v_phone text;
begin
  v_phone := regexp_replace(coalesce(p_phone, ''), '[[:space:]().-]', '', 'g');
  if v_phone !~ '^(\+216|00216)?[0-9]{8}$' then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  if coalesce(btrim(p_name), '') = '' or length(p_name) > 120
     or coalesce(btrim(p_governorate), '') = '' or length(p_governorate) > 60
     or length(coalesce(p_delegation, '')) > 60
     or coalesce(btrim(p_address), '') = '' or length(p_address) > 500
     or length(coalesce(p_notes, '')) > 1000 then
    raise exception 'invalid customer data' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 50 then
    raise exception 'invalid lines' using errcode = '22023';
  end if;

  v_ref := 'AF-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));

  for l in select value from jsonb_array_elements(p_lines) loop
    v_pid   := (l->>'product_id')::uuid;
    v_color := nullif(btrim(coalesce(l->>'color', '')), '');
    v_size  := nullif(btrim(coalesce(l->>'size', '')), '');
    if v_color = '-' then v_color := null; end if;
    if v_size = '-' then v_size := null; end if;
    v_qty := (l->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then
      raise exception 'invalid quantity' using errcode = '22023';
    end if;
    if not public.is_product_public(v_pid) then
      raise exception 'product_unavailable' using errcode = 'P0002';
    end if;

    v_variant := null;
    select v.id into v_variant
    from public.product_variants v
    where v.product_id = v_pid and v.is_active and v.option_key is not null
      and (v_color is null or exists (
            select 1 from public.product_variant_options o
            join public.product_option_values ov on ov.id = o.value_id
            join public.product_option_groups g on g.id = ov.group_id
            where o.variant_id = v.id and g.kind = 'color'
              and lower(btrim(ov.value_fr)) = lower(v_color)))
      and (v_size is null or exists (
            select 1 from public.product_variant_options o
            join public.product_option_values ov on ov.id = o.value_id
            join public.product_option_groups g on g.id = ov.group_id
            where o.variant_id = v.id and g.kind <> 'color'
              and btrim(ov.value_fr) = v_size))
    order by v.created_at
    limit 1;
    if v_variant is null then
      raise exception 'variant_not_found' using errcode = 'P0002';
    end if;

    select max(ov.value_fr) filter (where g.kind = 'color'),
           max(ov.value_fr) filter (where g.kind <> 'color')
      into v_color_name, v_size_name
    from public.product_variant_options o
    join public.product_option_values ov on ov.id = o.value_id
    join public.product_option_groups g on g.id = ov.group_id
    where o.variant_id = v_variant;

    select quantity into v_stock from public.variant_stock
     where variant_id = v_variant and market = 'TN' for update;
    if v_stock is null or v_stock < v_qty then
      raise exception 'out_of_stock' using errcode = 'P0001';
    end if;
    update public.variant_stock
       set quantity = quantity - v_qty, updated_at = now()
     where variant_id = v_variant and market = 'TN';

    -- Price in TND: the TN price row if present, else the legacy flat price.
    select * into v_prod from public.products where id = v_pid;
    select * into v_row from public.product_market_prices
     where product_id = v_pid and market = 'TN' and is_active;
    v_has_row := found;
    if v_has_row then
      v_unit := v_row.price;
      if v_row.original_price is not null and v_row.original_price > v_row.price
         and (v_row.promo_starts_at is not null or v_row.promo_ends_at is not null)
         and not ((v_row.promo_starts_at is null or v_row.promo_starts_at <= now())
              and (v_row.promo_ends_at is null or v_row.promo_ends_at > now())) then
        v_unit := v_row.original_price;  -- promotion not running: regular price
      end if;
    else
      v_unit := v_prod.price;
    end if;
    if v_unit is null or v_unit <= 0 then
      raise exception 'not_offered' using errcode = 'P0002';
    end if;

    insert into public.orders
      (user_id, product_id, variant_id, color, size, qty, total_price, status,
       customer_name, customer_phone, customer_address, notes,
       governorate, delegation, reference, market, unit_price)
    values
      (null, v_pid, v_variant, v_color_name, v_size_name, v_qty, v_unit * v_qty, 'new',
       btrim(p_name), v_phone, btrim(p_address), nullif(btrim(coalesce(p_notes, '')), ''),
       btrim(p_governorate), nullif(btrim(coalesce(p_delegation, '')), ''), v_ref, 'TN', v_unit);
  end loop;

  return v_ref;
end $$;

-- 4. Administrator confirms the customer was contacted by WhatsApp (no automatic sending).
create or replace function public.admin_mark_whatsapp_validated(p_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare n integer;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.orders set whatsapp_validated_at = now(), updated_at = now()
   where id = any(p_ids) and whatsapp_validated_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- 5. Authorized deletion. Allowed only for Delivered or Cancelled orders with WhatsApp validation.
--    Never touches stock (delivered orders consumed it; cancelled orders already restored it).
--    Deletes only the selected order rows: no product, variant or customer is affected.
create or replace function public.admin_delete_orders(p_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare n integer; active_count integer; unvalidated integer;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 then
    raise exception 'empty id list' using errcode = '22023';
  end if;
  perform 1 from public.orders where id = any(p_ids) for update;
  select count(*) into active_count from public.orders
   where id = any(p_ids) and coalesce(status, 'new') not in ('delivered', 'cancelled', 'returned');
  if active_count > 0 then
    raise exception 'order_active' using errcode = 'P0001';
  end if;
  select count(*) into unvalidated from public.orders
   where id = any(p_ids) and whatsapp_validated_at is null;
  if unvalidated > 0 then
    raise exception 'whatsapp_not_validated' using errcode = 'P0001';
  end if;
  delete from public.orders where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

-- 6. Status changes. 'returned' is only reachable through admin_return_orders.
--    A delivered order cannot be cancelled (it would put a delivered item back in stock).
create or replace function public.admin_set_order_status(p_ids uuid[], p_status text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare r record; n integer := 0;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_status not in ('new','paid','shipped','delivered','cancelled') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  for r in select * from public.orders where id = any(p_ids) for update loop
    if r.status = 'returned' then
      raise exception 'order_returned' using errcode = 'P0001';
    end if;
    if p_status = 'cancelled' and r.status = 'delivered' then
      raise exception 'use_return_for_delivered' using errcode = 'P0001';
    end if;
    if r.status is distinct from p_status then
      if r.variant_id is not null and r.market is not null then
        if p_status = 'cancelled' and r.status is distinct from 'cancelled' then
          update public.variant_stock set quantity = quantity + r.qty, updated_at = now()
           where variant_id = r.variant_id and market = r.market;
        elsif r.status = 'cancelled' and p_status <> 'cancelled' then
          update public.variant_stock set quantity = quantity - r.qty, updated_at = now()
           where variant_id = r.variant_id and market = r.market and quantity >= r.qty;
          if not found then
            raise exception 'out_of_stock' using errcode = 'P0001';
          end if;
        end if;
      end if;
      update public.orders set status = p_status, updated_at = now() where id = r.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- 7. Return of a shipped or delivered order. Restock ONLY if received AND not defective.
create or replace function public.admin_return_orders(
  p_ids uuid[], p_received boolean, p_defective boolean, p_note text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare r record; n integer := 0; v_restock boolean;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 or p_received is null or p_defective is null then
    raise exception 'invalid arguments' using errcode = '22023';
  end if;
  if length(coalesce(p_note, '')) > 500 then
    raise exception 'invalid arguments' using errcode = '22023';
  end if;
  v_restock := p_received and not p_defective;
  for r in select * from public.orders where id = any(p_ids) for update loop
    if r.status is distinct from 'shipped' and r.status is distinct from 'delivered' then
      raise exception 'order_not_returnable' using errcode = 'P0001';
    end if;
    if v_restock and r.variant_id is not null and r.market is not null then
      update public.variant_stock set quantity = quantity + r.qty, updated_at = now()
       where variant_id = r.variant_id and market = r.market;
    end if;
    update public.orders
       set status = 'returned', returned_at = now(), return_received = p_received,
           return_defective = p_defective, return_restocked = v_restock,
           return_note = nullif(btrim(coalesce(p_note, '')), ''), updated_at = now()
     where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.place_order_tn(text, text, text, text, text, text, jsonb) from public;
revoke all on function public.admin_mark_whatsapp_validated(uuid[]) from public, anon;
revoke all on function public.admin_delete_orders(uuid[]) from public, anon;
grant execute on function public.place_order_tn(text, text, text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.admin_mark_whatsapp_validated(uuid[]) to authenticated;
grant execute on function public.admin_delete_orders(uuid[]) to authenticated;
revoke all on function public.admin_return_orders(uuid[], boolean, boolean, text) from public, anon;
grant execute on function public.admin_return_orders(uuid[], boolean, boolean, text) to authenticated;
notify pgrst, 'reload schema';

commit;