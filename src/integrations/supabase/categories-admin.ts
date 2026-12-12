// Browser-side category administration. Rights are enforced by the database
// (RLS + admin RPCs that check is_admin() via auth.uid()), never by this file.
import { db, describeDbError } from "./admin-db";
import { CATEGORY_COLUMNS, PRODUCT_IMAGES_BUCKET, type CategoryRow } from "./db-types";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export interface CategoryInput {
  nameFr: string;
  nameIt: string;
  nameAr: string;
  emoji: string;
  isActive: boolean;
  showOnHome: boolean;
}
export type CategoryPatch = Partial<CategoryInput> & { imagePath?: string | null };

function toRow(p: CategoryPatch): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (p.nameFr !== undefined) {
    const v = p.nameFr.trim();
    if (!v) throw new Error("Le nom en français est requis.");
    if (v.length > 80) throw new Error("Le nom est trop long (80 caractères maximum).");
    row["name_fr"] = v;
  }
  if (p.nameIt !== undefined) row["name_it"] = p.nameIt.trim().slice(0, 80) || null;
  if (p.nameAr !== undefined) row["name_ar"] = p.nameAr.trim().slice(0, 80) || null;
  if (p.emoji !== undefined) {
    const v = p.emoji.trim();
    if ([...v].length > 4) throw new Error("Emoji invalide (4 caractères maximum).");
    row["emoji"] = v || null;
  }
  if (p.isActive !== undefined) row["is_active"] = p.isActive;
  if (p.showOnHome !== undefined) row["show_on_home"] = p.showOnHome;
  if (p.imagePath !== undefined) row["image_path"] = p.imagePath;
  return row;
}

export async function listCategories(): Promise<CategoryRow[]> {
  const { data, error } = await db
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(describeDbError(error));
  return (data ?? []) as CategoryRow[];
}

/** Product counts per category (admins can read every product through RLS). */
export async function countProductsByCategory(): Promise<Record<string, number>> {
  const { data, error } = await db.from("products").select("category_id");
  if (error) throw new Error(describeDbError(error));
  const counts: Record<string, number> = {};
  for (const r of (data ?? []) as { category_id: string | null }[]) {
    if (r.category_id) counts[r.category_id] = (counts[r.category_id] ?? 0) + 1;
  }
  return counts;
}

export async function createCategory(input: CategoryInput): Promise<CategoryRow> {
  const row = toRow(input);
  const { data: maxRows } = await db
    .from("categories")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);
  const top = (maxRows as { sort_order: number | null }[] | null)?.[0]?.sort_order ?? 0;
  const { data, error } = await db
    .from("categories")
    .insert({ ...row, sort_order: top + 1 })
    .select(CATEGORY_COLUMNS)
    .single();
  if (error) throw new Error(describeDbError(error));
  return data as CategoryRow;
}

export async function updateCategory(id: string, patch: CategoryPatch): Promise<void> {
  const row = toRow(patch);
  const { data, error } = await db.from("categories").update(row).eq("id", id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou catégorie introuvable.");
}

export const setCategoryActive = (id: string, isActive: boolean) =>
  updateCategory(id, { isActive });

export async function reorderCategories(ids: string[]): Promise<void> {
  const { error } = await db.rpc("admin_reorder_categories", { p_ids: ids });
  if (error) throw new Error(describeDbError(error));
}

export async function reassignCategory(fromId: string, toId: string): Promise<number> {
  const { data, error } = await db.rpc("admin_reassign_category", { p_from: fromId, p_to: toId });
  if (error) throw new Error(describeDbError(error));
  return typeof data === "number" ? data : 0;
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await db.rpc("admin_delete_category", { p_id: id });
  if (error) throw new Error(describeDbError(error));
}

export function publicImageUrl(path: string): string {
  return db.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
}

async function sniffImageType(file: File): Promise<string | null> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  )
    return "image/webp";
  return null;
}

export async function uploadCategoryImage(categoryId: string, file: File): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Image trop lourde (5 Mo maximum).");
  const type = await sniffImageType(file);
  const ext = type ? EXT_BY_TYPE[type] : undefined;
  if (!type || !ext) throw new Error("Format non pris en charge (JPEG, PNG ou WebP uniquement).");
  const path = `categories/${categoryId}/${[...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("")}.${ext}`;
  const { error } = await db.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(path, file, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(describeDbError(error));
  return path;
}

/** Best effort: an orphaned file is harmless, so failures are only logged. */
export async function removeStorageObject(path: string): Promise<void> {
  const { error } = await db.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
  if (error) console.warn("[storage] could not remove", path, error.message);
}
