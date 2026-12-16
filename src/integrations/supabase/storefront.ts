// Public storefront data from Supabase, mapped into the Product/Category shapes of
// src/data/catalog.ts. Uses the public anon client: RLS restricts what is visible.
// Routing still uses the real row id as slug.
// Extras (images, per-market prices, options, stock flags) degrade gracefully:
// if one of them fails to load, the product still shows with legacy data.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "./client";
import type { Availability, Category, ColorVariant, Product, L10n } from "@/data/catalog";
import { STORE } from "@/data/config";

const sb = supabase as unknown as SupabaseClient;
import { resolveImageUrl } from "@/lib/image-source";
const BUCKET = "product-images";
const PRODUCT_COLUMNS =
  "id, name_fr, name_it, name_ar, name_en, description_fr, description_it, description_ar, description_en, price, original_price, category_id, status, created_at, ship_date, delivery_days_min, delivery_days_max";

interface RawCategory {
  id: string;
  name_fr: string | null;
  name_it: string | null;
  name_ar: string | null;
  emoji: string | null;
  sort_order: number | null;
  show_on_home: boolean | null;
  image_path: string | null;
}

interface RawProduct {
  id: string;
  name_fr: string | null;
  name_it: string | null;
  name_ar: string | null;
  description_fr: string | null;
  description_it: string | null;
  description_ar: string | null;
  name_en: string | null;
  description_en: string | null;
  price: number;
  original_price: number | null;
  category_id: string | null;
  status: string;
  created_at: string;
  origin?: string | null;
  ship_date?: string | null;
  delivery_days_min?: number | null;
  delivery_days_max?: number | null;
}

interface RawImage { product_id: string; storage_path: string; sort_order: number; is_primary: boolean; option_value_id: string | null }
interface RawPrice {
  product_id: string;
  market: "TN" | "IT";
  price: number;
  original_price: number | null;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
  promo_label_fr: string | null;
  promo_label_it: string | null;
  promo_label_ar: string | null;
  promo_label_en: string | null;
}
interface RawValue { id: string; value_fr: string; value_it: string | null; value_ar: string | null; value_en: string | null; hex: string | null; sort_order: number }
interface RawGroup { id: string; product_id: string; kind: string; sort_order: number; product_option_values: RawValue[] | null }
interface RawVariant { variant_id: string; product_id: string; value_ids: string[] | null; in_stock_tn: boolean; in_stock_it: boolean }

function l10n(fr: string | null, it: string | null, ar: string | null, en: string | null = null): L10n {
  const fallback = fr ?? it ?? ar ?? "";
  return { fr: fr ?? fallback, it: it ?? fallback, ar: ar ?? fallback, en: en ?? fallback };
}

const publicUrl = (path: string) => resolveImageUrl(path, (p) => sb.storage.from(BUCKET).getPublicUrl(p).data.publicUrl);

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories" as never)
    .select("id, name_fr, name_it, name_ar, emoji, sort_order, show_on_home, image_path")
    .order("sort_order")
    .returns<RawCategory[]>();

  if (error) throw new Error(`Échec du chargement des catégories : ${error.message}`);

  return (data ?? []).map((c) => ({
    slug: c.id,
    name: l10n(c.name_fr, c.name_it, c.name_ar),
    image: c.image_path ? publicUrl(c.image_path) : null,
    emoji: c.emoji,
    showOnHome: c.show_on_home !== false,
  }));
}

function groupBy<T extends { product_id: string }>(rows: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const a = m.get(r.product_id);
    if (a) a.push(r);
    else m.set(r.product_id, [r]);
  }
  return m;
}

function rowsOf<T>(label: string, r: { data: unknown; error: { message: string } | null }): T[] {
  if (r.error) {
    console.warn(`[storefront] ${label} unavailable:`, r.error.message);
    return [];
  }
  return (r.data ?? []) as T[];
}

async function loadExtras(ids: string[]) {
  if (ids.length === 0) {
    return { images: new Map<string, RawImage[]>(), prices: new Map<string, RawPrice[]>(), groups: new Map<string, RawGroup[]>(), variants: new Map<string, RawVariant[]>() };
  }
  const [img, pr, gr, va] = await Promise.all([
    sb.from("product_images").select("product_id, storage_path, sort_order, is_primary, option_value_id").in("product_id", ids).order("sort_order", { ascending: true }),
    sb.from("product_market_prices")
      .select("product_id, market, price, original_price, promo_starts_at, promo_ends_at, promo_label_fr, promo_label_it, promo_label_ar, promo_label_en")
      .in("product_id", ids),
    sb.from("product_option_groups")
      .select("id, product_id, kind, sort_order, product_option_values(id, value_fr, value_it, value_ar, value_en, hex, sort_order)")
      .in("product_id", ids)
      .order("sort_order", { ascending: true }),
    sb.rpc("storefront_variants", { p_product_ids: ids }),
  ]);
  return {
    images: groupBy(rowsOf<RawImage>("images", img)),
    prices: groupBy(rowsOf<RawPrice>("prices", pr)),
    groups: groupBy(rowsOf<RawGroup>("options", gr)),
    variants: groupBy(rowsOf<RawVariant>("variants", va)),
  };
}

interface Legacy { price: number; original: number | null }

function marketPrice(row: RawPrice | undefined, legacy: Legacy, now: number): { regular: number; sale: number | null } {
  const p = row ? Number(row.price) : legacy.price;
  const o = row ? (row.original_price === null ? null : Number(row.original_price)) : legacy.original;
  if (o === null || o <= p) return { regular: p, sale: null };
  const start = row?.promo_starts_at ? Date.parse(row.promo_starts_at) : null;
  const end = row?.promo_ends_at ? Date.parse(row.promo_ends_at) : null;
  const hasWindow = start !== null || end !== null;
  const live = (start === null || start <= now) && (end === null || end > now);
  if (hasWindow && !live) return { regular: o, sale: null }; // promo not running: show the pre-promo price
  return { regular: o, sale: p };
}

function promoLabel(rows: (RawPrice | undefined)[]): L10n {
  for (const r of rows) {
    if (r && (r.promo_label_fr || r.promo_label_it || r.promo_label_ar || r.promo_label_en)) {
      return l10n(r.promo_label_fr, r.promo_label_it, r.promo_label_ar, r.promo_label_en);
    }
  }
  return { fr: "Promo", it: "Promo", ar: "تخفيض", en: "Sale" };
}

const sortedValues = (g: RawGroup | undefined): RawValue[] =>
  [...(g?.product_option_values ?? [])].sort((a, b) => a.sort_order - b.sort_order);

async function buildProducts(rows: RawProduct[]): Promise<Product[]> {
  const x = await loadExtras(rows.map((r) => r.id));
  const now = Date.now();

  return rows.map((p): Product => {
    const imgRows = [...(x.images.get(p.id) ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
    const imgs = [...(x.images.get(p.id) ?? [])]
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
      .map((i) => publicUrl(i.storage_path));

    const prices = x.prices.get(p.id) ?? [];
    const tn = prices.find((r) => r.market === "TN");
    const legacy: Legacy = { price: Number(p.price), original: p.original_price === null ? null : Number(p.original_price) };
    const pTn = marketPrice(tn, legacy, now);
    const onSale = pTn.sale !== null;

    const groups = x.groups.get(p.id) ?? [];
    const colorGroup = groups.find((g) => g.kind === "color");
    const textGroup = groups.find((g) => g.kind !== "color");
    const colors: ColorVariant[] = sortedValues(colorGroup).map((v) => ({
      key: v.value_fr.trim().toLowerCase(),
      hex: v.hex ?? "#808080",
      name: l10n(v.value_fr, v.value_it, v.value_ar, v.value_en),
      images: (() => {
        const own = imgRows.filter((i) => i.option_value_id === v.id);
        const shared = imgRows.filter((i) => !i.option_value_id);
        const use = own.length ? [...own, ...shared] : imgRows;
        return use.map((i) => publicUrl(i.storage_path));
      })(),
    }));
    const sizes = sortedValues(textGroup).map((v) => v.value_fr);

    const variants = x.variants.get(p.id) ?? [];
    const avail = (flag: (v: RawVariant) => boolean): Availability =>
      variants.length === 0 || variants.some(flag) ? "in_stock" : "out";
    const soldInTunisia = prices.length === 0 ? undefined : tn !== undefined;
    const availability: Availability = soldInTunisia === false || !avail((v) => v.in_stock_tn) ? "out" : "in_stock";
    const colorIds = new Map(sortedValues(colorGroup).map((v) => [v.id, v.value_fr.trim().toLowerCase()] as const));
    const sizeIds = new Map(sortedValues(textGroup).map((v) => [v.id, v.value_fr] as const));
    const variantStock = variants.map((v) => {
      const ids = v.value_ids ?? [];
      return {
        colorKey: ids.map((i) => colorIds.get(i)).find(Boolean) ?? null,
        size: ids.map((i) => sizeIds.get(i)).find(Boolean) ?? null,
        inStock: v.in_stock_tn,
      };
    });

    return {
      slug: p.id,
      name: l10n(p.name_fr, p.name_it, p.name_ar, p.name_en),
      description: l10n(p.description_fr, p.description_it, p.description_ar, p.description_en),
      category: p.category_id ?? "",
      price: pTn.regular,
      salePrice: onSale ? (pTn.sale ?? pTn.regular) : undefined,
      promoLabel: onSale ? promoLabel([tn]) : undefined,
      colors,
      sizes,
      availability,
      createdAt: p.created_at,
      featured: false,
      images: imgs,
      soldInTunisia,
      origin: p.origin === "tunisia" || p.origin === "italy" ? p.origin : undefined,
      variantStock,
      shipDate: p.origin === "italy" ? (p.ship_date ?? undefined) : undefined,
      deliveryDaysMin: p.origin === "italy" ? (p.delivery_days_min ?? undefined) : undefined,
      deliveryDaysMax: p.origin === "italy" ? (p.delivery_days_max ?? undefined) : undefined,
    };
  });
}

type Res<T> = { data: T | null; error: { message: string } | null };

// "origin" only exists after migration 009. Ask for it first; if the database says the column
// is missing, retry without it so the storefront works before and after the migration.
async function withOrigin<T>(run: (columns: string) => PromiseLike<Res<T>>): Promise<Res<T>> {
  const first = await run(`${PRODUCT_COLUMNS}, origin`);
  if (first.error && /origin/i.test(first.error.message)) return run(PRODUCT_COLUMNS);
  return first;
}

export async function fetchPublishedProducts(): Promise<Product[]> {
  const { data, error } = await withOrigin<RawProduct[]>((columns) =>
    supabase.from("products" as never).select(columns).eq("status", "published").order("created_at", { ascending: false }).returns<RawProduct[]>(),
  );

  if (error) throw new Error(`\u00c9chec du chargement des produits : ${error.message}`);
  return buildProducts(data ?? []);
}

export async function fetchProductById(id: string): Promise<Product | null> {
  const { data, error } = await withOrigin<RawProduct>((columns) =>
    supabase.from("products" as never).select(columns).eq("id", id).returns<RawProduct[]>().maybeSingle(),
  );

  if (error) throw new Error(`\u00c9chec du chargement du produit : ${error.message}`);
  if (!data) return null;
  const [product] = await buildProducts([data]);
  return product ?? null;
}

export async function fetchProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const { data, error } = await withOrigin<RawProduct[]>((columns) =>
    sb.from("products").select(columns).in("id", ids).eq("status", "published") as unknown as PromiseLike<Res<RawProduct[]>>,
  );
  if (error) throw new Error("\u00c9chec du chargement du panier : " + error.message);
  return buildProducts(data ?? []);
}

export async function placeOrder(input: {
  name: string;
  phone: string;
  address: string;
  lines: { product_id: string; color: string; size: string; qty: number }[];
}): Promise<string> {
  const { data, error } = await sb.rpc("place_order", {
    p_market: STORE.marketCode,
    p_name: input.name,
    p_phone: input.phone,
    p_address: input.address,
    p_lines: input.lines,
  });
  if (error) throw new Error(error.message);
  return String(data);
}
