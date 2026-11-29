-- Migration 008: real checkout (stock-safe) and admin order status.
do $$
begin
  if exists (select 1 from pg_constraint
             where conrelid = 'public.orders'::regclass and contype = 'c'
               and pg_get_constraintdef(oid) ilike '%status%') then
    raise exception 'orders.status has a CHECK constraint: send its definition before applying 008';
  end if;
end $$;

alter table public.orders
  add column if not exists reference text,
  add column if not exists market text,
  add column if not exists unit_price numeric;
create index if not exists orders_reference_idx on public.orders(reference);

alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
drop policy if exists "admin read orders" on public.orders;
create policy "admin read orders" on public.orders
  for select to authenticated using ((select public.is_admin()));

create or replace function public.place_order(
  p_market text, p_name text, p_phone text, p_address text, p_lines jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  l jsonb; v_ref text; v_pid uuid; v_color text; v_size text; v_qty int;
  v_variant uuid; v_stock int; v_row public.product_market_prices; v_unit numeric;
  v_color_name text; v_size_name text; v_has_rows boolean; v_prod public.products;
begin
  if p_market not in ('TN','IT') then
    raise exception 'invalid market' using errcode = '22023';
  end if;
  if coalesce(btrim(p_name),'') = '' or length(p_name) > 120
     or coalesce(btrim(p_phone),'') = '' or length(p_phone) > 30
     or coalesce(btrim(p_address),'') = '' or length(p_address) > 500 then
    raise exception 'invalid customer data' using errcode = '22023';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 50 then
    raise exception 'invalid lines' using errcode = '22023';
  end if;

  v_ref := 'AF-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));

  for l in select value from jsonb_array_elements(p_lines) loop
    v_pid   := (l->>'product_id')::uuid;
    v_color := nullif(btrim(coalesce(l->>'color','')), '');
    v_size  := nullif(btrim(coalesce(l->>'size','')), '');
    if v_color = '-' then v_color := null; end if;
    if v_size = '-' then v_size := null; end if;
    v_qty := (l->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then
      raise exception 'invalid quantity' using errcode = '22023';
    end if;
    if not public.is_product_public(v_pid) then
      raise exception 'product_unavailable' using errcode = 'P0002';
    end if;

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
     where variant_id = v_variant and market = p_market for update;
    if v_stock is null or v_stock < v_qty then
      raise exception 'out_of_stock' using errcode = 'P0001';
    end if;
    update public.variant_stock
       set quantity = quantity - v_qty, updated_at = now()
     where variant_id = v_variant and market = p_market;

    select * into v_prod from public.products where id = v_pid;
    select exists (select 1 from public.product_market_prices
                    where product_id = v_pid and is_active) into v_has_rows;
    if v_has_rows then
      select * into v_row from public.product_market_prices
       where product_id = v_pid and market = p_market and is_active;
      if not found then
        raise exception 'not_offered' using errcode = 'P0002';
      end if;
      v_unit := v_row.price;
      if v_row.original_price is not null and v_row.original_price > v_row.price
         and (v_row.promo_starts_at is not null or v_row.promo_ends_at is not null)
         and not ((v_row.promo_starts_at is null or v_row.promo_starts_at <= now())
              and (v_row.promo_ends_at is null or v_row.promo_ends_at > now())) then
        v_unit := v_row.original_price;  -- promotion not running: regular price
      end if;
    else
      if v_prod.market <> p_market then
        raise exception 'not_offered' using errcode = 'P0002';
      end if;
      v_unit := v_prod.price;
    end if;

    insert into public.orders
      (user_id, product_id, variant_id, color, size, qty, total_price, status,
       customer_name, customer_phone, customer_address, reference, market, unit_price)
    values
      ((select auth.uid()), v_pid, v_variant, v_color_name, v_size_name, v_qty, v_unit * v_qty, 'new',
       btrim(p_name), btrim(p_phone), btrim(p_address), v_ref, p_market, v_unit);
  end loop;

  return v_ref;
end $$;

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

revoke all on function public.place_order(text, text, text, text, jsonb) from public;
revoke all on function public.admin_set_order_status(uuid[], text) from public, anon;
grant execute on function public.place_order(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.admin_set_order_status(uuid[], text) to authenticated;
notify pgrst, 'reload schema';