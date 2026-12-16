import type { Lang, Origin, Product } from "@/data/catalog";
import { PAGE_SIZE, STORE } from "@/data/config";

const LOCALES: Record<Lang, string> = { fr: "fr", it: "it", ar: "ar", en: "en" };

/** Every price in the store is in Tunisian dinars (TND), shown with 3 decimals. */
export function formatPrice(amount: number, lang: Lang) {
  return new Intl.NumberFormat(`${LOCALES[lang]}-${STORE.marketCode}`, {
    style: "currency",
    currency: STORE.currency,
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
    numberingSystem: "latn",
  }).format(amount);
}

export function unitPrice(p: Product) {
  return p.salePrice ?? p.price;
}

export interface CatalogQuery {
  q?: string | undefined;
  cat?: string | undefined;
  origin?: Origin | undefined;
  min?: number | undefined;
  max?: number | undefined;
  size?: string | undefined;
  color?: string | undefined;
  promo?: boolean | undefined;
  sort?: "newest" | "price_asc" | "price_desc" | undefined;
  page?: number | undefined;
}

export function queryCatalog(query: CatalogQuery, products: Product[]) {
  const q = query.q?.trim().toLowerCase();
  let list = products.filter((p) => {
    if (q && !Object.values(p.name).some((n) => n.toLowerCase().includes(q))) return false;
    if (query.cat && p.category !== query.cat) return false;
    if (p.soldInTunisia === false) return false;
    // Origin only filters the list: it never changes price, stock or shipping.
    if (query.origin && p.origin !== query.origin) return false;
    const price = unitPrice(p);
    if (query.min != null && price < query.min) return false;
    if (query.max != null && price > query.max) return false;
    if (query.size && !p.sizes.includes(query.size)) return false;
    if (query.color && !p.colors.some((c) => c.key === query.color)) return false;
    if (query.promo && !p.salePrice) return false;
    return true;
  });
  const sort = query.sort ?? "newest";
  list = [...list].sort((a, b) =>
    sort === "price_asc" ? unitPrice(a) - unitPrice(b)
    : sort === "price_desc" ? unitPrice(b) - unitPrice(a)
    : b.createdAt.localeCompare(a.createdAt),
  );
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  return { items: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), total, pages, page };
}

export function parseCatalogSearch(s: Record<string, unknown>): CatalogQuery {
  const num = (v: unknown) => (v === undefined || v === "" || isNaN(Number(v)) ? undefined : Number(v));
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const sort = str(s["sort"]);
  const origin = str(s["origin"]);
  return {
    q: str(s["q"]) ?? (typeof s["q"] === "number" ? String(s["q"]) : undefined),
    cat: str(s["cat"]),
    origin: origin === "tunisia" || origin === "italy" ? origin : undefined,
    min: num(s["min"]),
    max: num(s["max"]),
    size: str(s["size"]) ?? (typeof s["size"] === "number" ? String(s["size"]) : undefined),
    color: str(s["color"]),
    promo: s["promo"] === true || s["promo"] === 1 || s["promo"] === "1" ? true : undefined,
    sort: sort === "price_asc" || sort === "price_desc" || sort === "newest" ? sort : undefined,
    page: num(s["page"]),
  };
}

export function cartTotals(subtotal: number) {
  const threshold = STORE.freeDeliveryThreshold;
  const free = threshold != null && subtotal >= threshold;
  const delivery = subtotal === 0 || free ? 0 : STORE.deliveryFee;
  return { subtotal, delivery, total: subtotal + delivery, free, threshold };
}

/** Estimated delivery window: starts from the shipping date (or today if it has passed). */
export function deliveryWindow(
  shipDate: string | undefined,
  min: number | undefined,
  max: number | undefined,
  now: Date = new Date(),
): { from: Date; to: Date } | null {
  if (min === undefined && max === undefined) return null;
  const lo = min ?? max ?? 0;
  const hi = max ?? min ?? 0;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  let start = today;
  if (shipDate) {
    const d = new Date(shipDate + "T00:00:00");
    if (!Number.isNaN(d.getTime()) && d > today) start = d;
  }
  const add = (n: number) => {
    const d = new Date(start);
    d.setDate(d.getDate() + n);
    return d;
  };
  return { from: add(Math.min(lo, hi)), to: add(Math.max(lo, hi)) };
}

export function formatDeliveryWindow(w: { from: Date; to: Date }, lang: Lang) {
  const f = new Intl.DateTimeFormat(LOCALES[lang] + "-" + STORE.marketCode, {
    day: "numeric",
    month: "short",
    numberingSystem: "latn",
  });
  return f.format(w.from) + " – " + f.format(w.to);
}
