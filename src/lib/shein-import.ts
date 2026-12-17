import {
  addGroup,
  addValue,
  countCombinations,
  generateVariants,
  loadOptions,
  saveStock,
  updateValueField,
  type OptionsData,
  type OptionValue,
} from "@/integrations/supabase/product-options-admin";

import { listImages, setImageColor, uploadImage, uploadImageToDrive } from "@/integrations/supabase/product-images-admin";
import { compressImage } from "@/lib/compress-image";

export interface SheinSku { size: string | null; stock: number }
export interface SheinResult {
  delivery: { from: string; to: string } | null;
  colors: { name: string; skus: SheinSku[]; images?: string[] }[];
  warnings?: string[];
  debug?: unknown;
}

export function parseClipboard(text: string): SheinResult {
  let j: SheinResult;
  try {
    j = JSON.parse(text.trim()) as SheinResult;
  } catch {
    throw new Error("Presse-papiers invalide : cliquez d'abord sur le favori « Copier SHEIN » dans la page SHEIN.");
  }
  if (!j || !Array.isArray(j.colors)) {
    throw new Error("Données invalides : relancez le favori « Copier SHEIN » sur la page du produit.");
  }
  return j;
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const COLOR_GROUPS: string[][] = [
  ["noir", "black", "nero"],
  ["blanc", "white", "ivoire", "ivory", "bianco"],
  ["gris", "gray", "grey", "grigio"],
  ["anthracite", "charcoal", "dark gray", "dark grey", "dark grey"],
  ["bleu", "blue", "blu"],
  ["bleu marine", "navy", "navy blue", "dark blue"],
  ["rouge", "red", "rosso"],
  ["vert", "green", "verde"],
  ["kaki", "khaki", "army green"],
  ["jaune", "yellow", "giallo"],
  ["moutarde", "mustard"],
  ["rose", "pink", "rosa"],
  ["violet", "purple", "viola"],
  ["marron", "brown", "chocolate", "coffee", "cafe", "dark brown", "marrone"],
  ["beige", "apricot", "cream", "creme"],
  ["camel", "tan"],
  ["sable", "sand", "champagne"],
  ["orange", "arancione"],
  ["bordeaux", "burgundy", "wine red"],
  ["olive", "olive green"],
  ["turquoise", "teal", "cyan"],
  ["menthe", "mint", "mint green"],
];
const HEX: Record<string, string> = {
  noir: "#111111", blanc: "#f5f5f5", gris: "#808080", anthracite: "#3a3a3a", bleu: "#1e40af",
  "bleu marine": "#1e2a4a", rouge: "#c0262d", vert: "#2f7d4f", kaki: "#6b6b3a", jaune: "#f2c200",
  moutarde: "#c8901a", rose: "#e88aa5", violet: "#7b3fa0", marron: "#5a3a22", beige: "#d9c3a0",
  camel: "#b08a5b", sable: "#e7d4bb", orange: "#e8801a", bordeaux: "#6d1f2f", olive: "#6b6b2a",
  turquoise: "#1f8a8a", menthe: "#8fd3b0",
};

const group = (s: string) => COLOR_GROUPS.find((g) => g.includes(norm(s)));
const canon = (s: string) => group(s)?.[0] ?? norm(s);
const sameColor = (a: string, b: string) => !!a && !!b && canon(a) === canon(b);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const frName = (s: string) => (group(s) ? cap(group(s)![0]!) : s.trim()).slice(0, 60);
const hexFor = (s: string) => HEX[canon(s)] ?? "#808080";
const generic = (s: string) => /^Couleur \d+$/.test(s.trim());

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
      unmatched.push(`Taille « ${sv?.value_fr ?? "?"} » (${cv?.value_fr ?? "-"}) absente sur SHEIN`);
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

const SIZE_ORDER = ["xxs", "xs", "s", "m", "l", "xl", "xxl", "2xl", "3xl", "4xl"];

function collectSizes(res: SheinResult): string[] {
  const seen: string[] = [];
  for (const c of res.colors) for (const s of c.skus) if (s.size && !seen.includes(s.size)) seen.push(s.size);
  const rank = (s: string) => SIZE_ORDER.indexOf(norm(s));
  if (seen.every((s) => rank(s) >= 0)) seen.sort((a, b) => rank(a) - rank(b));
  return seen;
}

/** Creates missing options/values/variants from SHEIN data, then writes the stock. */
export async function importSheinData(
  productId: string,
  res: SheinResult,
): Promise<{ lines: string[]; plan: StockPlan }> {
  const lines: string[] = [];
  const sheinColors = res.colors.filter((c) => !generic(c.name));
  const sizes = collectSizes(res);

  let data = await loadOptions(productId);

  // 1) groups (only possible while the product has no variants)
  if (data.variants.every((v) => v.valueIds.length === 0)) {
    let sort = data.groups.length ? Math.max(...data.groups.map((g) => g.sort_order)) + 1 : 0;
    if (!data.groups.some((g) => g.kind === "color") && sheinColors.length > 0) {
      await addGroup(productId, "Couleur", "color", sort++);
      lines.push("Groupe « Couleur » créé.");
    }
    if (!data.groups.some((g) => g.kind !== "color") && sizes.length > 0) {
      await addGroup(productId, "Taille", "text", sort++);
      lines.push("Groupe « Taille » créé.");
    }
    data = await loadOptions(productId);
  }

  const colorGroup = data.groups.find((g) => g.kind === "color");
  const sizeGroup = data.groups.find((g) => g.kind !== "color");

  // 2) values
  const originalEn = new Map<string, string>();
  let added = 0;
  if (colorGroup) {
    for (const c of sheinColors) {
      if (colorGroup.values.some((v) => sameColor(c.name, v.value_fr) || sameColor(c.name, v.value_en))) continue;
      try {
        await addValue(colorGroup, frName(c.name), hexFor(c.name));
        originalEn.set(frName(c.name).toLowerCase(), c.name.trim().slice(0, 60));
        added++;
      } catch (e) {
        lines.push(`Couleur « ${c.name} » non ajoutée : ${(e as Error).message}`);
      }
    }
  } else if (sheinColors.length > 0) {
    lines.push("Le produit a déjà des variantes sans groupe Couleur : couleurs non créées.");
  }
  if (sizeGroup) {
    for (const s of sizes) {
      if (sizeGroup.values.some((v) => sizeMatches(s, v))) continue;
      try {
        await addValue(sizeGroup, s.trim().slice(0, 60), null);
        added++;
      } catch (e) {
        lines.push(`Taille « ${s} » non ajoutée : ${(e as Error).message}`);
      }
    }
  } else if (sizes.length > 0) {
    lines.push("Le produit a déjà des variantes sans groupe Taille : tailles non créées.");
  }
  if (added > 0) lines.push(`${added} valeur(s) ajoutée(s) (couleurs / tailles).`);

  data = await loadOptions(productId);

  // English name = SHEIN name, so later imports match even if the French name was edited
  const cg = data.groups.find((g) => g.kind === "color");
  if (cg) {
    for (const v of cg.values) {
      const en = originalEn.get(v.value_fr.toLowerCase());
      if (en && !v.value_en) await updateValueField(v.id, "value_en", en);
    }
    data = await loadOptions(productId);
  }

  // 3) variants
  if (countCombinations(data.groups) > 0) {
    const n = await generateVariants(productId, data.groups, data.variants);
    if (n > 0) lines.push(`${n} variante(s) créée(s).`);
    data = await loadOptions(productId);
  }

  // 4) stock
  const plan = planStock(data, res);
  if (plan.entries.length > 0) await saveStock(plan.entries);
  lines.push(`Stock mis à jour pour ${plan.entries.length} variante(s). Produit : ${plan.inStock ? "EN STOCK" : "HORS STOCK"}.`);
  try { await importImages(productId, res, lines); } catch (e) { lines.push("Images : " + (e as Error).message); }
  return { lines, plan };
}

const MAX_IMAGES_PER_COLOR = 5;

async function fetchAsFile(url: string, name: string): Promise<File> {
  const r = await fetch(url);
  if (!r.ok) throw new Error("HTTP " + r.status);
  const b = await r.blob();
  const type = ["image/jpeg", "image/png", "image/webp"].includes(b.type) ? b.type : "image/jpeg";
  return new File([b], name, { type });
}

/** Downloads each color's SHEIN images, stores them, and links them to the color. Skips colors that already have images. */
async function importImages(productId: string, res: SheinResult, lines: string[]): Promise<void> {
  const data = await loadOptions(productId);
  const colorGroup = data.groups.find((g) => g.kind === "color");
  if (!colorGroup) return;
  let existing = await listImages(productId);
  let total = 0;
  let skipped = 0;
  const problems: string[] = [];

  for (const c of res.colors) {
    const urls = (c.images ?? []).slice(0, MAX_IMAGES_PER_COLOR);
    if (urls.length === 0) continue;
    const val = colorGroup.values.find((v) => sameColor(c.name, v.value_fr) || sameColor(c.name, v.value_en));
    if (!val) continue;
    if (existing.some((i) => i.option_value_id === val.id)) { skipped++; continue; }

    for (let k = 0; k < urls.length; k++) {
      const u = urls[k];
      if (!u) continue;
      try {
        const file = await fetchAsFile(u, "shein-" + k + ".webp");
        const before = new Set(existing.map((i) => i.id));
        try {
          await uploadImageToDrive(productId, file.size > 9 * 1024 * 1024 ? await compressImage(file) : file);
        } catch {
          await uploadImage(productId, await compressImage(file));
        }
        existing = await listImages(productId);
        const added = existing.find((i) => !before.has(i.id));
        if (added) await setImageColor(added.id, val.id);
        total++;
      } catch (e) {
        problems.push(c.name + " : " + (e as Error).message);
      }
    }
    existing = await listImages(productId);
  }

  lines.push(total + " image(s) importée(s) et reliée(s) à leur couleur." + (skipped ? " " + skipped + " couleur(s) avaient déjà des images (ignorées)." : ""));
  for (const p of problems.slice(0, 5)) lines.push("⚠ Image : " + p);
}

/** Days from today (local midnight) to an ISO date. */
export function daysFromToday(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y!, m! - 1, d!);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((t.getTime() - today.getTime()) / 86400000));
}