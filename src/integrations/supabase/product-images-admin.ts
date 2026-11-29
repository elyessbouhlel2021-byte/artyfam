// Browser-side product image administration (Checkpoint F).
// Rights are enforced by the database and storage policies (admin only), never by this file.
import { db, describeDbError } from "./admin-db";

export const BUCKET = "product-images";
export const MAX_BYTES = 5 * 1024 * 1024;
export const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export interface ProductImage {
  id: string;
  product_id: string;
  storage_path: string;
  sort_order: number;
  is_primary: boolean;
  option_value_id: string | null;
  url: string;
}

interface RawImage {
  id: string;
  product_id: string;
  storage_path: string;
  sort_order: number;
  is_primary: boolean;
  option_value_id: string | null;
}

export function publicUrl(path: string): string {
  return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export function checkFile(file: File): string | null {
  if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) {
    return `« ${file.name} » : format refusé (JPEG, PNG ou WebP uniquement).`;
  }
  if (file.size > MAX_BYTES) return `« ${file.name} » dépasse 5 Mo.`;
  return null;
}

export async function listImages(productId: string): Promise<ProductImage[]> {
  const { data, error } = await db
    .from("product_images")
    .select("id, product_id, storage_path, sort_order, is_primary, option_value_id")
    .eq("product_id", productId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(describeDbError(error));
  return ((data ?? []) as RawImage[]).map((r) => ({ ...r, url: publicUrl(r.storage_path) }));
}

export async function uploadImage(productId: string, file: File): Promise<void> {
  const problem = checkFile(file);
  if (problem) throw new Error(problem);
  const existing = await listImages(productId);
  const path = `products/${productId}/${crypto.randomUUID()}.${EXT[file.type] ?? "jpg"}`;

  const up = await db.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (up.error) {
    const m = up.error.message;
    if (/row-level security|unauthorized|not allowed/i.test(m)) {
      throw new Error("Téléversement refusé : vérifiez que vous êtes connecté en administrateur.");
    }
    throw new Error(m);
  }

  const sort = existing.length ? Math.max(...existing.map((i) => i.sort_order)) + 1 : 0;
  const { error } = await db
    .from("product_images")
    .insert({ product_id: productId, storage_path: path, sort_order: sort, is_primary: existing.length === 0 });
  if (error) {
    await db.storage.from(BUCKET).remove([path]);
    throw new Error(describeDbError(error));
  }
}

export async function setImageColor(imageId: string, valueId: string | null): Promise<void> {
  const { data, error } = await db.from("product_images").update({ option_value_id: valueId }).eq("id", imageId).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou image introuvable.");
}

export async function setPrimaryImage(productId: string, imageId: string): Promise<void> {
  // The unique index allows one primary per product: unset the old one first.
  const unset = await db.from("product_images").update({ is_primary: false }).eq("product_id", productId).eq("is_primary", true);
  if (unset.error) throw new Error(describeDbError(unset.error));
  const { data, error } = await db.from("product_images").update({ is_primary: true }).eq("id", imageId).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou image introuvable.");
}

export async function moveImage(productId: string, imageId: string, direction: -1 | 1): Promise<void> {
  const list = await listImages(productId);
  const i = list.findIndex((x) => x.id === imageId);
  const j = i + direction;
  const a = list[i];
  const b = list[j];
  if (i < 0 || !a || !b) return;
  const next = [...list];
  next[i] = b;
  next[j] = a;
  const changed = next.map((img, k) => ({ img, k })).filter(({ img, k }) => img.sort_order !== k);
  const results = await Promise.all(
    changed.map(({ img, k }) => db.from("product_images").update({ sort_order: k }).eq("id", img.id)),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(describeDbError(failed.error));
}

export async function deleteImage(productId: string, image: ProductImage): Promise<void> {
  const { data, error } = await db.from("product_images").delete().eq("id", image.id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Suppression refusée ou image introuvable.");
  await db.storage.from(BUCKET).remove([image.storage_path]); // best effort
  if (image.is_primary) {
    const rest = await listImages(productId);
    const first = rest[0];
    if (first) await setPrimaryImage(productId, first.id);
  }
}