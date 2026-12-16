// Browser-side product price administration (single store: Tunisia / TND only).
// Rights are enforced by the database (RLS "admin manage product_market_prices"), never by this file.
import { db, describeDbError } from "./admin-db";

export const MARKET_CODE = "TN" as const;
export const CURRENCY = "TND";

export interface PriceForm {
  active: boolean;
  price: string;
  originalPrice: string;
  promoStart: string;
  promoEnd: string;
  labelFr: string;
  labelIt: string;
  labelAr: string;
  labelEn: string;
  sourceEur: string;
}

const EMPTY: Omit<PriceForm, "sourceEur"> = {
  active: false, price: "", originalPrice: "", promoStart: "", promoEnd: "", labelFr: "", labelIt: "", labelAr: "", labelEn: "",
};

interface RawRow {
  price: number;
  original_price: number | null;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
  promo_label_fr: string | null;
  promo_label_it: string | null;
  promo_label_ar: string | null;
  promo_label_en: string | null;
  is_active: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

function toLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIso(local: string): string | null {
  if (local.trim() === "") return null;
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) throw new Error("Date de promotion invalide.");
  return d.toISOString();
}

const num = (raw: string) => Number(raw.trim().replace(",", "."));

async function getPriceBase(productId: string): Promise<Omit<PriceForm, "sourceEur">> {
  const res = await db
    .from("product_market_prices")
    .select("price, original_price, promo_starts_at, promo_ends_at, promo_label_fr, promo_label_it, promo_label_ar, promo_label_en, is_active")
    .eq("product_id", productId)
    .eq("market", MARKET_CODE)
    .maybeSingle();
  if (res.error) throw new Error(describeDbError(res.error));

  const r = res.data as RawRow | null;
  if (r) {
    return {
      active: r.is_active,
      price: Number(r.price) > 0 ? String(Number(r.price)) : "",
      originalPrice: r.original_price === null ? "" : String(Number(r.original_price)),
      promoStart: toLocal(r.promo_starts_at),
      promoEnd: toLocal(r.promo_ends_at),
      labelFr: r.promo_label_fr ?? "",
      labelIt: r.promo_label_it ?? "",
      labelAr: r.promo_label_ar ?? "",
      labelEn: r.promo_label_en ?? "",
    };
  }

  // Product created before per-market prices: start from its legacy price.
  const p = await db.from("products").select("price, original_price").eq("id", productId).maybeSingle();
  if (p.error) throw new Error(describeDbError(p.error));
  const d = p.data as { price: number; original_price: number | null } | null;
  if (d) {
    return {
      ...EMPTY,
      active: Number(d.price) > 0,
      price: Number(d.price) > 0 ? String(Number(d.price)) : "",
      originalPrice: d.original_price === null ? "" : String(Number(d.original_price)),
    };
  }
  return { ...EMPTY };
}

export async function savePrice(productId: string, form: PriceForm): Promise<void> {
  const now = new Date().toISOString();
  const text = (s: string) => s.trim().slice(0, 120) || null;

  const price = form.price.trim() === "" ? 0 : num(form.price);
  if (!Number.isFinite(price) || price < 0) throw new Error("Le prix doit être un nombre positif ou nul.");
  if (form.active && price <= 0) throw new Error("Définissez un prix supérieur à 0 pour activer la vente.");

  let original: number | null = null;
  if (form.originalPrice.trim() !== "") {
    original = num(form.originalPrice);
    if (!Number.isFinite(original) || original < price) {
      throw new Error("Le prix barré doit être supérieur ou égal au prix.");
    }
  }
  const starts = toIso(form.promoStart);
  const ends = toIso(form.promoEnd);
  if (starts && ends && ends <= starts) throw new Error("La fin de la promotion doit être après son début.");

  const eurRaw = form.sourceEur.trim();
  const eur = eurRaw === "" ? null : num(eurRaw);
  if (eur !== null && (!Number.isFinite(eur) || eur < 0)) throw new Error("Le prix SHEIN doit être un nombre positif.");

  const row = {
    product_id: productId,
    market: MARKET_CODE,
    price,
    original_price: original,
    promo_starts_at: starts,
    promo_ends_at: ends,
    promo_label_fr: text(form.labelFr),
    promo_label_it: text(form.labelIt),
    promo_label_ar: text(form.labelAr),
    promo_label_en: text(form.labelEn),
    is_active: form.active,
    updated_at: now,
  };

  const up = await db.from("product_market_prices").upsert(row, { onConflict: "product_id,market" }).select("market");
  if (up.error) throw new Error(describeDbError(up.error));
  if (!up.data || up.data.length === 0) throw new Error("Enregistrement refusé : droits insuffisants.");

  if (eur !== null) {
    const s = await db
      .from("product_sources")
      .upsert({ product_id: productId, source_price_eur: eur, updated_at: now }, { onConflict: "product_id" })
      .select("product_id");
    if (s.error) throw new Error(describeDbError(s.error));
  } else {
    const s = await db.from("product_sources").update({ source_price_eur: null }).eq("product_id", productId);
    if (s.error) throw new Error(describeDbError(s.error));
  }

  // Keep the legacy columns (read by the product list and as the Supabase storefront's fallback) in step.
  if (form.active && price > 0) {
    const { data, error } = await db
      .from("products")
      .update({ price, original_price: original, market: MARKET_CODE, updated_at: now })
      .eq("id", productId)
      .select("id");
    if (error) throw new Error(describeDbError(error));
    if (!data || data.length === 0) throw new Error("Mise à jour du produit refusée ou produit introuvable.");
  }
}
export async function getPrice(productId: string): Promise<PriceForm> {
  const base = await getPriceBase(productId);
  const s = await db.from("product_sources").select("source_price_eur").eq("product_id", productId).maybeSingle();
  if (s.error) throw new Error(describeDbError(s.error));
  const eur = (s.data as { source_price_eur: number | null } | null)?.source_price_eur;
  return { ...base, sourceEur: eur === null || eur === undefined ? "" : String(Number(eur)) };
}
