// Manually maintained row types, verified against the live schema (migrations 001/002).
export const PRODUCT_IMAGES_BUCKET = "product-images";

export interface CategoryRow {
  id: string;
  name_fr: string;
  name_it: string | null;
  name_ar: string | null;
  emoji: string | null;
  sort_order: number | null;
  created_at: string | null;
  is_active: boolean;
  show_on_home: boolean;
  image_path: string | null;
  updated_at: string;
}

export const CATEGORY_COLUMNS =
  "id, name_fr, name_it, name_ar, emoji, sort_order, created_at, is_active, show_on_home, image_path, updated_at";