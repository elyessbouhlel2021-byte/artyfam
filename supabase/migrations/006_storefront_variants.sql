-- Migration 006: public, read-only variant list for the storefront (no exact quantities).
create or replace function public.storefront_variants(p_product_ids uuid[])
returns table (variant_id uuid, product_id uuid, value_ids uuid[], in_stock_tn boolean, in_stock_it boolean)
language sql stable security definer set search_path = public as $$
  select v.id, v.product_id,
    coalesce((select array_agg(o.value_id) from public.product_variant_options o where o.variant_id = v.id), '{}'::uuid[]),
    coalesce((select s.quantity > 0 from public.variant_stock s where s.variant_id = v.id and s.market = 'TN'), false),
    coalesce((select s.quantity > 0 from public.variant_stock s where s.variant_id = v.id and s.market = 'IT'), false)
  from public.product_variants v
  where v.product_id = any(p_product_ids)
    and v.is_active
    and v.option_key is not null
    and public.is_product_public(v.product_id);
$$;
revoke all on function public.storefront_variants(uuid[]) from public;
grant execute on function public.storefront_variants(uuid[]) to anon, authenticated;
notify pgrst, 'reload schema';