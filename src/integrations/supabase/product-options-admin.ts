// Browser-side options, variants and stock administration (single store: Tunisia only).
// Rights are enforced by the database (admin-only RLS), never by this file.
import { db, describeDbError } from "./admin-db";
import { MARKET_CODE } from "./product-prices-admin";

export type OptionKind = "text" | "color";
export const MAX_COMBINATIONS = 200;
const TEXT_MAX = 60;

export interface OptionValue {
  id: string;
  group_id: string;
  value_fr: string;
  value_it: string;
  value_ar: string;
  value_en: string;
  hex: string;
  sort_order: number;
}
export interface OptionGroup {
  id: string;
  product_id: string;
  name_fr: string;
  name_it: string;
  name_ar: string;
  name_en: string;
  kind: OptionKind;
  sort_order: number;
  values: OptionValue[];
}
export interface Variant {
  id: string;
  sku: string;
  is_active: boolean;
  option_key: string;
  valueIds: string[];
  quantity: number;
}
export interface OptionsData {
  groups: OptionGroup[];
  variants: Variant[];
}

interface RawValue {
  id: string;
  group_id: string;
  value_fr: string;
  value_it: string | null;
  value_ar: string | null;
  value_en: string | null;
  hex: string | null;
  sort_order: number;
}
interface RawGroup {
  id: string;
  product_id: string;
  name_fr: string;
  name_it: string | null;
  name_ar: string | null;
  name_en: string | null;
  kind: string;
  sort_order: number;
  product_option_values: RawValue[] | null;
}
interface RawVariant {
  id: string;
  sku: string | null;
  is_active: boolean;
  option_key: string | null;
  product_variant_options: { value_id: string }[] | null;
  variant_stock: { market: string; quantity: number }[] | null;
}

function sortVariants(variants: Variant[], groups: OptionGroup[]): Variant[] {
  const pos = (v: Variant): number[] =>
    groups.map((g) => {
      const i = g.values.findIndex((x) => v.valueIds.includes(x.id));
      return i < 0 ? 9999 : i;
    });
  return [...variants].sort((a, b) => {
    const pa = pos(a);
    const pb = pos(b);
    for (let i = 0; i < pa.length; i++) {
      const d = (pa[i] ?? 0) - (pb[i] ?? 0);
      if (d !== 0) return d;
    }
    return 0;
  });
}

export function variantLabel(variant: Variant, groups: OptionGroup[]): string {
  const parts = groups
    .map((g) => g.values.find((v) => variant.valueIds.includes(v.id))?.value_fr)
    .filter((x): x is string => Boolean(x));
  return parts.length ? parts.join(" / ") : "Variante unique";
}

export async function loadOptions(productId: string): Promise<OptionsData> {
  const g = await db
    .from("product_option_groups")
    .select(
      "id, product_id, name_fr, name_it, name_ar, name_en, kind, sort_order, product_option_values(id, group_id, value_fr, value_it, value_ar, value_en, hex, sort_order)",
    )
    .eq("product_id", productId)
    .order("sort_order", { ascending: true });
  if (g.error) throw new Error(describeDbError(g.error));

  const v = await db
    .from("product_variants")
    .select("id, sku, is_active, option_key, product_variant_options(value_id), variant_stock(market, quantity)")
    .eq("product_id", productId)
    .not("option_key", "is", null)
    .order("created_at", { ascending: true });
  if (v.error) throw new Error(describeDbError(v.error));

  const groups: OptionGroup[] = ((g.data ?? []) as RawGroup[]).map((r) => ({
    id: r.id,
    product_id: r.product_id,
    name_fr: r.name_fr,
    name_it: r.name_it ?? "",
    name_ar: r.name_ar ?? "",
    name_en: r.name_en ?? "",
    kind: r.kind === "color" ? "color" : "text",
    sort_order: r.sort_order,
    values: [...(r.product_option_values ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((x) => ({
        id: x.id,
        group_id: x.group_id,
        value_fr: x.value_fr,
        value_it: x.value_it ?? "",
        value_ar: x.value_ar ?? "",
        value_en: x.value_en ?? "",
        hex: x.hex ?? "",
        sort_order: x.sort_order,
      })),
  }));

  const variants: Variant[] = ((v.data ?? []) as RawVariant[]).map((r) => {
    const stockRow = (r.variant_stock ?? []).find((s) => s.market === MARKET_CODE);
    return {
      id: r.id,
      sku: r.sku ?? "",
      is_active: r.is_active,
      option_key: r.option_key ?? "",
      valueIds: (r.product_variant_options ?? []).map((o) => o.value_id),
      quantity: stockRow ? Number(stockRow.quantity) : 0,
    };
  });

  return { groups, variants: sortVariants(variants, groups) };
}

/* ---------- groups ---------- */

export async function addGroup(productId: string, nameFr: string, kind: OptionKind, sortOrder: number): Promise<void> {
  const name = nameFr.trim().slice(0, TEXT_MAX);
  if (!name) throw new Error("Le nom du groupe est requis.");
  const c = await db
    .from("product_variants")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId)
    .not("option_key", "is", null);
  if (c.error) throw new Error(describeDbError(c.error));
  if ((c.count ?? 0) > 0) {
    throw new Error("Supprimez d'abord les variantes existantes : ajouter un groupe d'options change toutes les combinaisons.");
  }
  const { error } = await db
    .from("product_option_groups")
    .insert({ product_id: productId, name_fr: name, kind, sort_order: sortOrder });
  if (error) throw new Error(describeDbError(error));
}

export async function updateGroupField(
  id: string,
  field: "name_fr" | "name_it" | "name_ar" | "name_en" | "kind",
  value: string,
): Promise<void> {
  const v = value.trim().slice(0, TEXT_MAX);
  if (field === "name_fr" && !v) throw new Error("Le nom du groupe est requis.");
  if (field === "kind" && v !== "text" && v !== "color") throw new Error("Type de groupe invalide.");
  const stored = field === "name_fr" || field === "kind" ? v : v || null;
  const { data, error } = await db.from("product_option_groups").update({ [field]: stored }).eq("id", id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou groupe introuvable.");
}

export async function deleteVariants(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { data, error } = await db.from("product_variants").delete().in("id", ids).select("id");
  if (error) {
    if (error.code === "23503") {
      throw new Error("Une variante est référencée par une commande ou un panier et ne peut pas être supprimée. Désactivez-la plutôt.");
    }
    throw new Error(describeDbError(error));
  }
  if (!data || data.length < ids.length) throw new Error("Suppression refusée ou variante introuvable.");
}

async function deleteVariantsUsing(valueIds: string[]): Promise<void> {
  if (valueIds.length === 0) return;
  const links = await db.from("product_variant_options").select("variant_id").in("value_id", valueIds);
  if (links.error) throw new Error(describeDbError(links.error));
  const ids = Array.from(new Set(((links.data ?? []) as { variant_id: string }[]).map((r) => r.variant_id)));
  await deleteVariants(ids);
}

export async function deleteGroup(group: OptionGroup): Promise<void> {
  await deleteVariantsUsing(group.values.map((v) => v.id));
  const { data, error } = await db.from("product_option_groups").delete().eq("id", group.id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Suppression refusée ou groupe introuvable.");
}

/* ---------- values ---------- */

export async function addValue(group: OptionGroup, valueFr: string, hex: string | null): Promise<void> {
  const fr = valueFr.trim().slice(0, TEXT_MAX);
  if (!fr) throw new Error("La valeur est requise.");
  if (group.values.some((v) => v.value_fr.trim().toLowerCase() === fr.toLowerCase())) {
    throw new Error(`« ${fr} » existe déjà dans ce groupe.`);
  }
  if (hex !== null && !/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error("Code couleur invalide.");
  const sort = group.values.length ? Math.max(...group.values.map((v) => v.sort_order)) + 1 : 0;
  const { error } = await db
    .from("product_option_values")
    .insert({ group_id: group.id, value_fr: fr, hex: hex ? hex.toLowerCase() : null, sort_order: sort });
  if (error) throw new Error(describeDbError(error));
}

export async function updateValueField(
  id: string,
  field: "value_fr" | "value_it" | "value_ar" | "value_en" | "hex",
  value: string,
): Promise<void> {
  const v = value.trim().slice(0, TEXT_MAX);
  if (field === "value_fr" && !v) throw new Error("La valeur est requise.");
  if (field === "hex" && v !== "" && !/^#[0-9a-fA-F]{6}$/.test(v)) throw new Error("Code couleur invalide.");
  const stored = field === "value_fr" ? v : field === "hex" ? (v ? v.toLowerCase() : null) : v || null;
  const { data, error } = await db.from("product_option_values").update({ [field]: stored }).eq("id", id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou valeur introuvable.");
}

export async function deleteValue(value: OptionValue): Promise<void> {
  await deleteVariantsUsing([value.id]);
  const { data, error } = await db.from("product_option_values").delete().eq("id", value.id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Suppression refusée ou valeur introuvable.");
}

export async function moveValue(group: OptionGroup, valueId: string, direction: -1 | 1): Promise<void> {
  const i = group.values.findIndex((v) => v.id === valueId);
  const j = i + direction;
  const a = group.values[i];
  const b = group.values[j];
  if (i < 0 || !a || !b) return;
  const next = [...group.values];
  next[i] = b;
  next[j] = a;
  const changed = next.map((v, k) => ({ v, k })).filter(({ v, k }) => v.sort_order !== k);
  const results = await Promise.all(
    changed.map(({ v, k }) => db.from("product_option_values").update({ sort_order: k }).eq("id", v.id)),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(describeDbError(failed.error));
}

/* ---------- variants ---------- */

export function countCombinations(groups: OptionGroup[]): number {
  if (!groups.every((g) => g.values.length > 0)) return 0;
  return groups.reduce((n, g) => n * g.values.length, 1);
}

export async function generateVariants(productId: string, groups: OptionGroup[], existing: Variant[]): Promise<number> {
  for (const g of groups) {
    if (g.values.length === 0) throw new Error(`Le groupe « ${g.name_fr} » n'a aucune valeur.`);
  }
  let combos: OptionValue[][] = [[]];
  for (const g of groups) combos = combos.flatMap((c) => g.values.map((v) => [...c, v]));
  if (combos.length > MAX_COMBINATIONS) {
    throw new Error(`Trop de combinaisons (${combos.length}). Maximum : ${MAX_COMBINATIONS}.`);
  }

  const keyOf = (c: OptionValue[]) => (c.length === 0 ? "default" : c.map((v) => v.id).sort().join("|"));
  const have = new Set(existing.map((v) => v.option_key));
  const missing = combos.filter((c) => !have.has(keyOf(c)));
  if (missing.length === 0) return 0;

  const kindOf = new Map(groups.map((g) => [g.id, g.kind] as const));
  const rows = missing.map((c) => {
    const color = c.find((v) => kindOf.get(v.group_id) === "color");
    const size = c.find((v) => kindOf.get(v.group_id) !== "color");
    // Legacy columns are filled so older code reading them keeps working.
    return {
      product_id: productId,
      option_key: keyOf(c),
      is_active: true,
      color: color?.value_fr ?? "",
      color_it: color?.value_it || null,
      color_ar: color?.value_ar || null,
      color_hex: color?.hex || null,
      size: size?.value_fr ?? "",
      stock: 0,
    };
  });

  const ins = await db.from("product_variants").insert(rows).select("id, option_key");
  if (ins.error) {
    if (ins.error.code === "23505") throw new Error("Certaines combinaisons existent déjà. Rechargez la page.");
    throw new Error(describeDbError(ins.error));
  }
  const created = (ins.data ?? []) as { id: string; option_key: string }[];

  try {
    const byKey = new Map(missing.map((c) => [keyOf(c), c] as const));
    const links: { variant_id: string; value_id: string }[] = [];
    const stockRows: { variant_id: string; market: string; quantity: number }[] = [];
    for (const r of created) {
      for (const v of byKey.get(r.option_key) ?? []) links.push({ variant_id: r.id, value_id: v.id });
      stockRows.push({ variant_id: r.id, market: MARKET_CODE, quantity: 0 });
    }
    if (links.length) {
      const l = await db.from("product_variant_options").insert(links);
      if (l.error) throw new Error(describeDbError(l.error));
    }
    const s = await db.from("variant_stock").insert(stockRows);
    if (s.error) throw new Error(describeDbError(s.error));
  } catch (e) {
    await db.from("product_variants").delete().in("id", created.map((r) => r.id)); // roll back
    throw e;
  }
  return created.length;
}

export async function setVariantActive(id: string, active: boolean): Promise<void> {
  const { data, error } = await db.from("product_variants").update({ is_active: active }).eq("id", id).select("id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou variante introuvable.");
}

export async function setVariantSku(id: string, sku: string): Promise<void> {
  const v = sku.trim().slice(0, TEXT_MAX) || null;
  const { data, error } = await db.from("product_variants").update({ sku: v }).eq("id", id).select("id");
  if (error) {
    if (error.code === "23505") throw new Error("Cette référence (SKU) est déjà utilisée par une autre variante.");
    throw new Error(describeDbError(error));
  }
  if (!data || data.length === 0) throw new Error("Mise à jour refusée ou variante introuvable.");
}

/* ---------- stock ---------- */

export async function saveStock(entries: { variantId: string; quantity: string }[]): Promise<void> {
  const now = new Date().toISOString();
  const rows: { variant_id: string; market: string; quantity: number; updated_at: string }[] = [];
  for (const e of entries) {
    const raw = e.quantity.trim();
    const n = raw === "" ? 0 : /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isInteger(n) || n < 0 || n > 1000000) {
      throw new Error("La quantité doit être un entier positif ou nul.");
    }
    rows.push({ variant_id: e.variantId, market: MARKET_CODE, quantity: n, updated_at: now });
  }
  if (rows.length === 0) return;
  const { data, error } = await db
    .from("variant_stock")
    .upsert(rows, { onConflict: "variant_id,market" })
    .select("variant_id");
  if (error) throw new Error(describeDbError(error));
  if (!data || data.length < rows.length) throw new Error("Enregistrement refusé : droits insuffisants.");
}