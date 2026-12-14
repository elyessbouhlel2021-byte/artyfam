// Browser-side product administration (Checkpoint D: general block).
// Rights are enforced by the database (RLS "admin manage products"), never by this file.
import { db, describeDbError } from "./admin-db";
import { publicUrl } from "./product-images-admin";
import { MARKET_CODE } from "./product-prices-admin";

export type ProductStatus = "draft" | "published" | "hidden";
export type ProductOrigin = "tunisia" | "italy";
export const PAGE_SIZE = 20;

export interface ProductListRow {
  id: string;
  name_fr: string;
  status: ProductStatus;
  price: number;
  original_price: number | null;
  category_id: string | null;
  is_featured: boolean;
  created_at: string;
  variantCount: number;
  imageUrl: string | null;
}

export interface ProductListQuery {
  page: number;
  search: string;
  status: ProductStatus | "all";
  categoryId: string;
}

export interface ProductListResult {
  rows: ProductListRow[];
  total: number;
}

export interface ProductFormValues {
  nameFr: string;
  nameIt: string;
  nameAr: string;
  nameEn: string;
  descriptionFr: string;
  descriptionIt: string;
  descriptionAr: string;
  descriptionEn: string;
  categoryId: string;
  origin: ProductOrigin | "";
  status: ProductStatus;
  isFeatured: boolean;
  // Provisional legacy fields, replaced by per-market pricing in a later checkpoint.
  price: string;
  originalPrice: string;
}

export const EMPTY_PRODUCT: ProductFormValues = {
  nameFr: "", nameIt: "", nameAr: "", nameEn: "",
  descriptionFr: "", descriptionIt: "", descriptionAr: "", descriptionEn: "",
  categoryId: "", origin: "", status: "draft", isFeatured: false,
  price: "", originalPrice: "",
};

export interface CategoryOption {
  id: string;
  name_fr: string;
  is_active: boolean;
}

interface RawListRow {
  id: string;
  name_fr: string;
  status: ProductStatus;
  price: number;
  original_price: number | null;
  category_id: string | null;
  is_featured: boolean;
  created_at: string;
  product_variants: { count: number }[] | null;
  product_images: { storage_path: string; is_primary: boolean; sort_order: number }[] | null;
}

interface RawProduct {
  id: string;
  name_fr: string;
  name_it: string | null;
  name_ar: string | null;
  name_en: string | null;
  description_fr: string | null;
  description_it: string | null;
  description_ar: string | null;
  description_en: string | null;
  price: number;
  original_price: number | null;
  category_id: string | null;
  origin: ProductOrigin;
  status: ProductStatus;
  is_featured: boolean;
}

const PRODUCT_COLUMNS =
  "id, name_fr, name_it, name_ar, name_en, description_fr, description_it, description_ar, description_en, price, original_price, category_id, origin, status, is_featured";

function sanitizeSearch(raw: string): string {
  return raw.replace(/[,()*%_\\"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

function pickThumb(imgs: RawListRow["product_images"]): string | null {
  const list = imgs ?? [];
  const main = list.find((i) => i.is_primary) ?? [...list].sort((a, b) => a.sort_order - b.sort_order)[0];
  return main ? publicUrl(main.storage_path) : null;
}

export async function listProducts(q: ProductListQuery): Promise<ProductListResult> {
  const from = (Math.max(1, q.page) - 1) * PAGE_SIZE;
  let query = db
    .from("products")
    .select(
      "id, name_fr, status, price, original_price, category_id, is_featured, created_at, product_variants(count), product_images(storage_path, is_primary, sort_order)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  const s = sanitizeSearch(q.search);
  if (s) query = query.or(`name_fr.ilike.%${s}%,name_it.ilike.%${s}%,name_ar.ilike.%${s}%,name_en.ilike.%${s}%`);
  if (q.status !== "all") query = query.eq("status", q.status);
  if (q.categoryId !== "all") query = query.eq("category_id", q.categoryId);

  const { data, error, count } = await query;
  if (error) {
    if (error.code === "PGRST103") return { rows: [], total: count ?? 0 }; // page past the end
    throw new Error(describeDbError(error));
  }
  const rows = ((data ?? []) as RawListRow[]).map((r) => ({
    id: r.id,
    name_fr: r.name_fr,
    status: r.status,
    price: Number(r.price),
    original_price: r.original_price === null ? null : Number(r.original_price),
    category_id: r.category_id,
    is_featured: r.is_featured,
    created_at: r.created_at,
    variantCount: r.product_variants?.[0]?.count ?? 0,
    imageUrl: pickThumb(r.product_images),
  }));
  return { rows, total: count ?? rows.length };
}

export async function listCategoryOptions(): Promise<CategoryOption[]> {
  const { data, error } = await db
    .from("categories")
    .select("id, name_fr, is_active")
    .order("sort_order", { ascending: true });
  if (error) throw new Error(describeDbError(error));
  return (data ?? []) as CategoryOption[];
}

function toPayload(v: ProductFormValues): Record<string, unknown> {
  const nameFr = v.nameFr.trim();
  if (!nameFr) throw new Error("Le nom en français est requis.");
  if (nameFr.length > 200) throw new Error("Le nom est trop long (200 caractères maximum).");
  if (!v.categoryId) throw new Error("La catégorie est requise.");
  if (v.origin !== "tunisia" && v.origin !== "italy") {
    throw new Error("L'origine du produit (Tunisie ou Italie) est requise.");
  }

  const parse = (raw: string): number => Number(raw.trim().replace(",", "."));
  const price = v.price.trim() === "" ? 0 : parse(v.price);
  if (!Number.isFinite(price) || price < 0) throw new Error("Le prix doit être un nombre positif ou nul.");
  let originalPrice: number | null = null;
  if (v.originalPrice.trim() !== "") {
    originalPrice = parse(v.originalPrice);
    if (!Number.isFinite(originalPrice) || originalPrice < price) {
      throw new Error("Le prix barré doit être supérieur ou égal au prix.");
    }
  }
  if (v.status === "published" && price <= 0) {
    throw new Error("Définissez un prix supérieur à 0 avant de publier.");
  }

  const text = (s: string, max: number) => s.trim().slice(0, max) || null;
  return {
    name_fr: nameFr,
    name_it: text(v.nameIt, 200),
    name_ar: text(v.nameAr, 200),
    name_en: text(v.nameEn, 200),
    description_fr: text(v.descriptionFr, 5000),
    description_it: text(v.descriptionIt, 5000),
    description_ar: text(v.descriptionAr, 5000),
    description_en: text(v.descriptionEn, 5000),
    category_id: v.categoryId,
    origin: v.origin,
    status: v.status,
    is_featured: v.isFeatured,
    price,
    original_price: originalPrice,
    market: MARKET_CODE,
  };
}

function fromRaw(r: RawProduct): ProductFormValues {
  return {
    nameFr: r.name_fr,
    nameIt: r.name_it ?? "",
    nameAr: r.name_ar ?? "",
    nameEn: r.name_en ?? "",
    descriptionFr: r.description_fr ?? "",
    descriptionIt: r.description_it ?? "",
    descriptionAr: r.description_ar ?? "",
    descriptionEn: r.description_en ?? "",
    categoryId: r.category_id ?? "",
    origin: r.origin,
    status: r.status,
    isFeatured: r.is_featured,
    price: String(Number(r.price)),
    originalPrice: r.original_price === null ? "" : String(Number(r.original_price)),
  };
}

export async function getProduct(id: string): Promise<ProductFormValues> {
  const { data, error } = await db.from("products").select(PRODUCT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(describeDbError(error));
  if (!data) throw new Error("Produit introuvable.");
  return fromRaw(data as RawProduct);
}

export async function createProduct(values: ProductFormValues): Promise<string> {
  const { data, error } = await db.from("products").insert(toPayload(values)).select("id").single();
  if (error) throw new Error(describeDbError(error));
  return (data as { id: string }).id;
}

export async function updateProduct(id: string, values: ProductFormValues): Promise<void> {
  // Price and market are managed per market (product_market_prices): keep the stored legacy values.
  const cur = await db.from("products").select("price, original_price").eq("id", id).maybeSingle();
  if (cur.error) throw new Error(describeDbError(cur.error));
  if (!cur.data) throw new Error("Produit introuvable.");
  const stored = cur.data as { price: number; original_price: number | null };
  const checked = toPayload({
    ...values,
    price: String(Number(stored.price)),
    originalPrice: stored.original_price === null ? "" : String(Number(stored.original_price)),
  });
  delete checked["price"];
  delete checked["original_price"];
  delete checked["market"];
  const payload = { ...checked, updated_at: new Date().toISOString() };
  const { data, error } = await db.from("products").update(payload).eq("id", id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou produit introuvable.");
}

export async function setProductStatus(id: string, status: ProductStatus): Promise<void> {
  const { data, error } = await db
    .from("products")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou produit introuvable.");
}

export async function duplicateProduct(id: string): Promise<string> {
  const source = await getProduct(id);
  return createProduct({ ...source, nameFr: `${source.nameFr} (copie)`.slice(0, 200), status: "draft", isFeatured: false });
}

export async function deleteProduct(id: string): Promise<void> {
  const { data, error } = await db.from("products").delete().eq("id", id).select("id");
  if (error) {
    if (error.code === "23503") {
      throw new Error("Ce produit est référencé par une commande ou un panier et ne peut pas être supprimé. Masquez-le plutôt.");
    }
    throw new Error(describeDbError(error));
  }
  if (!data || data.length === 0) throw new Error("Suppression refusée ou produit introuvable.");
}