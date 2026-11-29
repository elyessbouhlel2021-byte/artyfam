// Browser-side stock overview (all variants, both markets). Admin only through RLS.
import { db, describeDbError } from "./admin-db";

export interface StockRow {
  variantId: string;
  productId: string;
  productName: string;
  label: string;
  sku: string;
  active: boolean;
  TN: number;
  IT: number;
}

type Maybe<T> = T | T[] | null;
const one = <T,>(x: Maybe<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);

interface RawVariant {
  id: string;
  product_id: string;
  is_active: boolean;
  sku: string | null;
  products: Maybe<{ name_fr: string }>;
  product_variant_options:
    | {
        product_option_values: Maybe<{
          value_fr: string;
          product_option_groups: Maybe<{ sort_order: number }>;
        }>;
      }[]
    | null;
  variant_stock: { market: string; quantity: number }[] | null;
}

export async function listStock(): Promise<StockRow[]> {
  const { data, error } = await db
    .from("product_variants")
    .select(
      "id, product_id, is_active, sku, products(name_fr), product_variant_options(product_option_values(value_fr, product_option_groups(sort_order))), variant_stock(market, quantity)",
    )
    .not("option_key", "is", null)
    .limit(2000);
  if (error) throw new Error(describeDbError(error));

  const rows = ((data ?? []) as RawVariant[]).map((r): StockRow => {
    const parts = (r.product_variant_options ?? [])
      .map((o) => {
        const v = one(o.product_option_values);
        return v ? { text: v.value_fr, order: one(v.product_option_groups)?.sort_order ?? 0 } : null;
      })
      .filter((x): x is { text: string; order: number } => x !== null)
      .sort((a, b) => a.order - b.order);
    const q = { TN: 0, IT: 0 };
    for (const s of r.variant_stock ?? []) {
      if (s.market === "TN") q.TN = Number(s.quantity);
      if (s.market === "IT") q.IT = Number(s.quantity);
    }
    return {
      variantId: r.id,
      productId: r.product_id,
      productName: one(r.products)?.name_fr ?? "Produit",
      label: parts.length ? parts.map((p) => p.text).join(" / ") : "Variante unique",
      sku: r.sku ?? "",
      active: r.is_active,
      TN: q.TN,
      IT: q.IT,
    };
  });
  return rows.sort((a, b) => a.productName.localeCompare(b.productName) || a.label.localeCompare(b.label));
}