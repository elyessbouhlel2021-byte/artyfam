-- Migration 007: an image can belong to one option value (a color).
alter table public.product_images
  add column if not exists option_value_id uuid references public.product_option_values(id) on delete set null;
notify pgrst, 'reload schema';