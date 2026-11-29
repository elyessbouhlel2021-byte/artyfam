-- Migration 005: admin access to product_variants through the Data API.
-- anon gets nothing here on purpose (legacy stock column holds exact quantities).
grant select, insert, update, delete on public.product_variants to authenticated;

alter table public.product_variants enable row level security;
drop policy if exists "admin manage product_variants" on public.product_variants;
create policy "admin manage product_variants" on public.product_variants
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

notify pgrst, 'reload schema';