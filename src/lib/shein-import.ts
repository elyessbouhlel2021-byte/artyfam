import { db } from "@/integrations/supabase/admin-db";
import type { OptionsData, OptionValue } from "@/integrations/supabase/product-options-admin";

export interface SheinSku { size: string | null; stock: number }
export interface SheinResult {
  delivery: { from: string; to: string } | null;
  colors: { name: string; skus: SheinSku[] }[];
  warnings: string[];
  debug?: unknown;
}

export async function fetchShein(url: string): Promise<SheinResult> {
  const { data, error } = await db.functions.invoke("shein-fetch", { body: { url } });
  if (error) {
    let msg = `SHEIN : ${error.message}`;
    try {
      const ctx = (error as { context?: unknown }).context;
      if (ctx instanceof Response) {
        const j = JSON.parse(await ctx.text());
        msg = `SHEIN : ${j?.error ?? ctx.status}`;
      }
    } catch { /* keep message */ }
    throw new Error(msg);
  }
  return data as SheinResult;
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const COLOR_GROUPS: string[][] = [
  ["noir", "black"], ["blanc", "white", "ivoire", "ivory"], ["gris", "gray", "grey"],
  ["bleu", "blue"], ["bleu marine", "navy", "navy blue", "dark blue"], ["rouge", "red"],
  ["vert", "green"], ["kaki", "khaki", "army green"], ["jaune", "yellow"], ["rose", "pink"],
  ["violet", "purple"], ["marron", "brown", "chocolate", "coffee", "cafe", "dark brown"],
  ["beige", "apricot", "cream", "creme"], ["camel", "tan"], ["sable", "sand", "champagne"],
  ["orange"], ["bordeaux", "burgundy", "wine red"], ["olive", "olive green"],
];
const canon = (s: string) => {
  const n = norm(s);
  return COLOR_GROUPS.find((g) => g.includes(n))?.[0] ?? n;
};
const sameColor = (a: string, b: string) => !!a && !!b && canon(a) === canon(b);

function sizeMatches(sheinSize: string, v: OptionValue): boolean {
  const tokens = new Set<string>([norm(sheinSize)]);
  for (const t of sheinSize.split(/[\s()/,-]+/)) if (t) tokens.add(norm(t));
  return [v.value_fr, v.value_en, v.value_it].some((x) => x && tokens.has(norm(x)));
}

export interface StockPlan {
  entries: { variantId: string; quantity: string }[];
  unmatched: string[];
  inStock: boolean;
}

export function planStock(data: OptionsData, res: SheinResult): StockPlan {
  const colorGroup = data.groups.find((g) => g.kind === "color");
  const sizeGroup = data.groups.find((g) => g.kind !== "color");
  const entries: StockPlan["entries"] = [];
  const unmatched: string[] = [];

  for (const v of data.variants) {
    const cv = colorGroup?.values.find((x) => v.valueIds.includes(x.id));
    const sv = sizeGroup?.values.find((x) => v.valueIds.includes(x.id));

    const sc = cv
      ? res.colors.find((c) => sameColor(c.name, cv.value_fr) || sameColor(c.name, cv.value_en))
      : res.colors.length === 1 ? res.colors[0] : undefined;
    if (!sc) { unmatched.push(`Couleur « ${cv?.value_fr ?? "?"} » introuvable sur SHEIN`); continue; }

    let stock: number | undefined;
    if (sv) stock = sc.skus.find((s) => s.size && sizeMatches(s.size, sv))?.stock;
    else stock = sc.skus.length ? Math.max(...sc.skus.map((s) => s.stock)) : undefined;
    if (stock === undefined) {
      unmatched.push(`Taille « ${sv?.value_fr ?? "?"} » (${cv?.value_fr ?? "-"}) introuvable sur SHEIN`);
      continue;
    }
    entries.push({ variantId: v.id, quantity: String(Math.max(0, Math.round(stock))) });
  }
  return {
    entries,
    unmatched: [...new Set(unmatched)],
    inStock: entries.some((e) => Number(e.quantity) > 0),
  };
}

/** Days from today (local midnight) to an ISO date. */
export function daysFromToday(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y!, m! - 1, d!);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((t.getTime() - today.getTime()) / 86400000));
}