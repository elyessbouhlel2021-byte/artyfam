// Browser-side per-market price administration (Checkpoint G1).
// Rights are enforced by the database (RLS "admin manage product_market_prices"), never by this file.
import { db, describeDbError } from "./admin-db";

export type Market = "TN" | "IT";
export const MARKETS: { code: Market; title: string; currency: string }[] = [
  { code: "TN", title: "Tunisie", currency: "TND" },
  { code: "IT", title: "Italie", currency: "EUR" },
];

export interface MarketPriceForm {
  active: boolean;
  price: string;
  originalPrice: string;
  promoStart: string;
  promoEnd: string;
  labelFr: string;
  labelIt: string;
  labelAr: string;
}
export type MarketPricesForm = Record<Market, MarketPriceForm>;

const EMPTY: MarketPriceForm = {
  active: false, price: "", originalPrice: "", promoStart: "", promoEnd: "", labelFr: "", labelIt: "", labelAr: "",
};

interface RawRow {
  market: Market;
  price: number;
  original_price: number | null;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
  promo_label_fr: string | null;
  promo_label_it: string | null;
  promo_label_ar: string | null;
  is_active: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

function toLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIso(local: string, where: string): string | null {
  if (local.trim() === "") return null;
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) throw new Error(`${where} : date de promotion invalide.`);
  return d.toISOString();
}

const num = (raw: string) => Number(raw.trim().replace(",", "."));

export async function getMarketPrices(productId: string): Promise<MarketPricesForm> {
  const res = await db
    .from("product_market_prices")
    .select("market, price, original_price, promo_starts_at, promo_ends_at, promo_label_fr, promo_label_it, promo_label_ar, is_active")
    .eq("product_id", productId);
  if (res.error) throw new Error(describeDbError(res.error));

  const form: MarketPricesForm = { TN: { ...EMPTY }, IT: { ...EMPTY } };
  const rows = (res.data ?? []) as RawRow[];
  for (const r of rows) {
    form[r.market] = {
      active: r.is_active,
      price: Number(r.price) > 0 ? String(Number(r.price)) : "",
      originalPrice: r.original_price === null ? "" : String(Number(r.original_price)),
      promoStart: toLocal(r.promo_starts_at),
      promoEnd: toLocal(r.promo_ends_at),
      labelFr: r.promo_label_fr ?? "",
      labelIt: r.promo_label_it ?? "",
      labelAr: r.promo_label_ar ?? "",
    };
  }

  if (rows.length === 0) {
    // Product created before per-market prices: start from its legacy price.
    const p = await db.from("products").select("price, original_price, market").eq("id", productId).maybeSingle();
    if (p.error) throw new Error(describeDbError(p.error));
    const d = p.data as { price: number; original_price: number | null; market: Market } | null;
    if (d && (d.market === "TN" || d.market === "IT")) {
      form[d.market] = {
        ...EMPTY,
        active: Number(d.price) > 0,
        price: Number(d.price) > 0 ? String(Number(d.price)) : "",
        originalPrice: d.original_price === null ? "" : String(Number(d.original_price)),
      };
    }
  }
  return form;
}

export async function saveMarketPrices(productId: string, form: MarketPricesForm): Promise<void> {
  const now = new Date().toISOString();
  const text = (s: string) => s.trim().slice(0, 120) || null;

  const rows = MARKETS.map(({ code, title }) => {
    const f = form[code];
    const price = f.price.trim() === "" ? 0 : num(f.price);
    if (!Number.isFinite(price) || price < 0) throw new Error(`${title} : le prix doit être un nombre positif ou nul.`);
    if (f.active && price <= 0) throw new Error(`${title} : définissez un prix supérieur à 0 pour activer ce marché.`);

    let original: number | null = null;
    if (f.originalPrice.trim() !== "") {
      original = num(f.originalPrice);
      if (!Number.isFinite(original) || original < price) {
        throw new Error(`${title} : le prix barré doit être supérieur ou égal au prix.`);
      }
    }
    const starts = toIso(f.promoStart, title);
    const ends = toIso(f.promoEnd, title);
    if (starts && ends && ends <= starts) throw new Error(`${title} : la fin de la promotion doit être après son début.`);

    return {
      product_id: productId,
      market: code,
      price,
      original_price: original,
      promo_starts_at: starts,
      promo_ends_at: ends,
      promo_label_fr: text(f.labelFr),
      promo_label_it: text(f.labelIt),
      promo_label_ar: text(f.labelAr),
      is_active: f.active,
      updated_at: now,
    };
  });

  const up = await db.from("product_market_prices").upsert(rows, { onConflict: "product_id,market" }).select("market");
  if (up.error) throw new Error(describeDbError(up.error));
  if (!up.data || up.data.length < rows.length) throw new Error("Enregistrement refusé : droits insuffisants.");

  // Keep the legacy columns (read by the current storefront and the product list) in step:
  // Tunisia first, then Italy, only when that market is active with a price.
  const main =
    rows.find((r) => r.market === "TN" && r.is_active && r.price > 0) ??
    rows.find((r) => r.market === "IT" && r.is_active && r.price > 0);
  if (main) {
    const { data, error } = await db
      .from("products")
      .update({ price: main.price, original_price: main.original_price, market: main.market, updated_at: now })
      .eq("id", productId)
      .select("id");
    if (error) throw new Error(describeDbError(error));
    if (!data || data.length === 0) throw new Error("Mise à jour du produit refusée ou produit introuvable.");
  }
}