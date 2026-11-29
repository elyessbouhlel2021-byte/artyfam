-- Migration 004: table privileges for the Data API (RLS still decides which rows are visible).
grant select on public.product_images, public.product_option_groups, public.product_option_values,
  public.product_variant_options, public.product_market_prices to anon, authenticated;
grant insert, update, delete on public.product_images, public.product_option_groups,
  public.product_option_values, public.product_variant_options, public.product_market_prices to authenticated;
grant select, insert, update, delete on public.variant_stock to authenticated;
notify pgrst, 'reload schema';