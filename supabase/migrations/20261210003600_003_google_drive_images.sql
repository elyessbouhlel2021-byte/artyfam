begin;

alter table public.product_images
  add column if not exists drive_file_id text;

alter table public.product_images
  alter column storage_path drop not null;

alter table public.categories
  add column if not exists drive_file_id text;

create index if not exists product_images_drive_file_id_idx
  on public.product_images (drive_file_id)
  where drive_file_id is not null;

create index if not exists categories_drive_file_id_idx
  on public.categories (drive_file_id)
  where drive_file_id is not null;

comment on column public.product_images.drive_file_id
  is 'Google Drive file ID; storage_path remains as legacy fallback during migration.';

comment on column public.categories.drive_file_id
  is 'Google Drive file ID; image_path remains as legacy fallback during migration.';

notify pgrst, 'reload schema';

commit;
