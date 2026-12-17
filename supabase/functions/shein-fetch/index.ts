// Fetches a SHEIN product page and extracts delivery dates, colors, sizes and stock.
// Pages can also be pasted by the admin (copied from their own browser), which avoids SHEIN's bot blocking.
// Supports both the old format (productIntroData) and the new one (window.gbRawData).
// Only a signed-in admin can call it (public.is_admin()).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const HOST_OK = /(^|\.)shein\.(com|fr|it|top|de|es|co\.uk)$/i;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

/** Drops the query string and hash (tracking params can trigger redirects). */
function cleanUrl(raw: string): string {
  const u = new URL(raw);
  u.search = "";
  u.hash = "";
  return u.toString();
}

async function getHtml(url: string): Promise<{ html: string; finalUrl: string }> {
  const key = Deno.env.get("SCRAPER_API_KEY");
  // Tunable without redeploying: supabase secrets set SCRAPER_PARAMS="render=true&ultra_premium=true&country_code=it"
  const params = Deno.env.get("SCRAPER_PARAMS") ?? "render=true&premium=true&country_code=it";
  const target = key
    ? `https://api.scraperapi.com/?api_key=${key}&${params}&url=${encodeURIComponent(url)}`
    : url;
  const res = await fetch(target, {
    redirect: "follow",
    headers: key
      ? {}
      : {
          "User-Agent": UA,
          "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
          "Accept-Encoding": "gzip, deflate, br",
          "Sec-Fetch-Dest": "document",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Sec-Fetch-User": "?1",
          "Upgrade-Insecure-Requests": "1",
          Referer: "https://www.google.com/",
          Cookie: "currency=EUR; SiteUID=; language=fr",
        },
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 200);
    throw new Error(`SHEIN HTTP ${res.status} ${key ? "(ScraperAPI)" : "(sans clé)"} ${body}`);
  }
  const html = await res.text();
  return { html, finalUrl: key ? url : res.url };
}

function matchBrace(s: string, start: number): string | null {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

// deno-lint-ignore no-explicit-any
type Json = any;

/** Returns the product data object: old `productIntroData` or new `window.gbRawData`. */
function extractIntro(html: string): Json | null {
  // Old format
  for (const m of ["productIntroData:", '"productIntroData":', "productIntroData ="]) {
    const i = html.indexOf(m);
    if (i < 0) continue;
    const b = html.indexOf("{", i + m.length);
    if (b < 0) continue;
    const raw = matchBrace(html, b);
    if (!raw) continue;
    try {
      return JSON.parse(raw);
    } catch { /* try next marker */ }
  }
  // New format
  for (const m of ["window.gbRawData = ", "window.gbRawData=", "gbRawData = "]) {
    const i = html.indexOf(m);
    if (i < 0) continue;
    const rest = html.slice(i + m.length, i + m.length + 20);
    if (!rest.trimStart().startsWith("{")) continue;
    const b = html.indexOf("{", i + m.length);
    if (b < 0) continue;
    const raw = matchBrace(html, b);
    if (!raw) continue;
    try {
      return JSON.parse(raw);
    } catch { /* try next marker */ }
  }
  return null;
}

function findKey(node: Json, key: string, depth = 0): Json | undefined {
  if (!node || typeof node !== "object" || depth > 14) return undefined;
  if (!Array.isArray(node) && key in node) return node[key];
  for (const k of Object.keys(node)) {
    const r = findKey(node[k], key, depth + 1);
    if (r !== undefined) return r;
  }
  return undefined;
}

function collectSkus(node: Json, out: Json[], depth = 0) {
  if (!node || typeof node !== "object" || depth > 14) return;
  if (Array.isArray(node)) {
    for (const n of node) collectSkus(n, out, depth + 1);
    return;
  }
  if (Array.isArray(node.sku_sale_attr) && ("stock" in node || "mall_stock" in node)) {
    out.push(node);
    return;
  }
  for (const k of Object.keys(node)) collectSkus(node[k], out, depth + 1);
}

interface Sku { size: string | null; stock: number }

function parseSkus(intro: Json | null): Sku[] {
  if (!intro) return [];
  const nodes: Json[] = [];
  collectSkus(intro, nodes);
  const bySize = new Map<string, Sku>();
  for (const n of nodes) {
    const attrs: Json[] = n.sku_sale_attr ?? [];
    const sizeAttr = attrs.find((a) =>
      /size|taille|pointure|taglia|talla/i.test(String(a.attr_name_en ?? a.attr_name ?? "")),
    );
    const size = sizeAttr ? String(sizeAttr.attr_value_name ?? sizeAttr.attr_value_name_en ?? "").trim() : null;
    const mall = Array.isArray(n.mall_stock) && n.mall_stock.length > 0
      ? n.mall_stock.reduce((s: number, m: Json) => s + (Number(m.stock) || 0), 0)
      : null;
    const stock = typeof n.stock === "number" ? n.stock : mall ?? (Number(n.stock) || 0);
    const k = size ?? "__single__";
    const prev = bySize.get(k);
    if (!prev || stock > prev.stock) bySize.set(k, { size, stock });
  }
  return [...bySize.values()];
}

function strip(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

const MONTHS: Record<string, number> = {
  jan: 0, janv: 0, feb: 1, fev: 1, "févr": 1, mar: 2, mars: 2, apr: 3, avr: 3, may: 4, mai: 4,
  jun: 5, juin: 5, jul: 6, juil: 6, aug: 7, aou: 7, "août": 7, sep: 8, sept: 8, oct: 9,
  nov: 10, dec: 11, "déc": 11,
};
const monthOf = (s: string) => MONTHS[s.toLowerCase().replace(/\./g, "")];

function parseDelivery(text: string, now = new Date()): { from: string; to: string } | null {
  const kw = /QuickShip|Arrive in|Livraison|Delivery|Consegna/i.exec(text);
  if (!kw) return null;
  const win = text.slice(kw.index, kw.index + 160);
  const iso = (m: number, d: number) => {
    let y = now.getFullYear();
    if (m < now.getMonth() - 2) y += 1; // December -> January rollover
    return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  // FR/IT: "22 déc. - 23 déc."
  let m = /(\d{1,2})\s*([A-Za-zéûô]{3,5})\.?\s*[-–—]\s*(\d{1,2})\s*([A-Za-zéûô]{3,5})/.exec(win);
  if (m) {
    const a = monthOf(m[2]!), b = monthOf(m[4]!);
    if (a !== undefined && b !== undefined) return { from: iso(a, +m[1]!), to: iso(b, +m[3]!) };
  }
  // EN: "Dec 22 - Dec 23" or "Dec 22 - 23"
  m = /([A-Za-z]{3,5})\.?\s+(\d{1,2})\s*[-–—]\s*(?:([A-Za-z]{3,5})\.?\s+)?(\d{1,2})/.exec(win);
  if (m) {
    const a = monthOf(m[1]!);
    const b = m[3] ? monthOf(m[3]) : a;
    if (a !== undefined && b !== undefined) return { from: iso(a, +m[2]!), to: iso(b, +m[4]!) };
  }
  return null;
}

const colorName = (it: Json, i: number): string =>
  String(
    it?.mainSaleAttribute?.attr_value_name ?? it?.goods_color_name ?? it?.color_name ??
      it?.attr_value_name ?? it?.attr_value ?? `Couleur ${i + 1}`,
  ).trim();

/** Color variants: old `relation_color` or new `saleAttr.mainSaleAttribute.info`. */
function getColorList(intro: Json | null): Json[] {
  if (!intro) return [];
  const rel = findKey(intro, "relation_color");
  if (Array.isArray(rel) && rel.length > 0) return rel;
  const info = findKey(intro, "mainSaleAttribute")?.info;
  return Array.isArray(info) ? info : [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        ...CORS,
        "Access-Control-Allow-Headers":
          req.headers.get("access-control-request-headers") ?? "authorization, apikey, content-type, x-client-info",
      },
    });
  }
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  // Only signed-in admins.
  const authHeader = req.headers.get("Authorization");
  const apikey = req.headers.get("apikey");
  if (!authHeader || !apikey) return json({ error: "unauthorized" }, 401);
  const userDb = createClient(Deno.env.get("SUPABASE_URL")!, apikey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: isAdmin, error: adminErr } = await userDb.rpc("is_admin");
  if (adminErr || isAdmin !== true) return json({ error: "forbidden" }, 403);

  let url: string;
  let pages: { url: string; html: string }[] = [];
  try {
    const body = await req.json();
    const raw = String(body.url ?? "").trim();
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol) || !HOST_OK.test(u.hostname)) throw new Error("host");
    url = cleanUrl(raw);
    if (Array.isArray(body.pages)) {
      pages = body.pages
        .slice(0, 13)
        .map((p: Json) => ({ url: String(p?.url ?? ""), html: String(p?.html ?? "") }))
        .filter((p: { url: string; html: string }) => p.html.length > 0 && p.html.length < 4_000_000);
    }
  } catch {
    return json({ error: "Lien SHEIN invalide." }, 400);
  }

  // Pages pasted by the admin, indexed by SHEIN product id.
  const provided = new Map<string, string>();
  for (const p of pages) {
    const id = /-p-(\d+)/.exec(p.url)?.[1];
    if (id) provided.set(id, p.html);
  }

  const warnings: string[] = [];
  try {
    const mainId = /-p-(\d+)/.exec(url)?.[1] ?? "";
    const mainPage = provided.get(mainId) ?? pages[0]?.html;
    const { html, finalUrl } = mainPage ? { html: mainPage, finalUrl: url } : await getHtml(url);
    const host = new URL(finalUrl).origin;
    if (!HOST_OK.test(new URL(finalUrl).hostname)) return json({ error: "Redirection refusée." }, 400);

    const intro = extractIntro(html);
    const titleSnippet = /<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? null;
    const blockedHint =
      /captcha|verify you are human|unusual traffic|access denied|robot check|enable javascript/i.exec(html)?.[0] ??
      null;
    const pageKind = intro
      ? "product"
      : /Shop Online Fashion|Mode en ligne|Moda online|Women's & Men's|Women's &amp; Men's/i.test(titleSnippet ?? "")
        ? "home"
        : !titleSnippet
          ? "captcha-or-empty"
          : "other";

    if (!intro) {
      warnings.push(
        pageKind === "home"
          ? "SHEIN a renvoyé la page d'accueil (redirection) au lieu du produit."
          : pageKind === "captcha-or-empty"
            ? "SHEIN a renvoyé une page de vérification (captcha) au lieu du produit."
            : "Données produit introuvables dans la page.",
      );
    }

    const currentId = String(
      findKey(intro, "goods_id") ?? /-p-(\d+)/.exec(finalUrl)?.[1] ?? "",
    );
    const mainSkus = parseSkus(intro);
    const delivery = parseDelivery(strip(html));
    if (!delivery) warnings.push("Date de livraison non trouvée dans la page.");

    const rel = getColorList(intro);
    const colors: { name: string; skus: Sku[] }[] = [];

    if (rel.length === 0) {
      colors.push({ name: colorName(findKey(intro, "mainSaleAttribute") ?? {}, 0), skus: mainSkus });
    } else {
      const list = rel.slice(0, 12);
      const missing: string[] = [];
      const results = await Promise.all(
        list.map(async (it, i): Promise<{ name: string; skus: Sku[] } | null> => {
          const id = String(it.goods_id ?? "");
          const name = colorName(it, i);
          if (id === currentId) return { name, skus: mainSkus };
          const provHtml = provided.get(id);
          if (!provHtml && pages.length > 0) {
            missing.push(name);
            return null;
          }
          try {
            const slug = String(it.goods_url_name ?? "p").replace(/[^\w\-%.]/g, "-");
            const page = provHtml ? { html: provHtml } : await getHtml(`${host}/${slug}-p-${id}.html`);
            return { name, skus: parseSkus(extractIntro(page.html)) };
          } catch (e) {
            warnings.push(`Couleur « ${name} » : ${(e as Error).message}`);
            return { name, skus: [] as Sku[] };
          }
        }),
      );
      for (const r of results) if (r) colors.push(r);
      if (missing.length > 0) {
        warnings.push(`Autres couleurs non importées (collez aussi leur page SHEIN) : ${missing.join(", ")}.`);
      }
    }

    return json({
      delivery,
      colors,
      warnings,
      debug: {
        gotIntro: !!intro,
        format: html.includes("productIntroData") ? "productIntroData" : intro ? "gbRawData" : null,
        pageKind,
        currentId,
        relationColors: rel.length,
        mainSkus: mainSkus.length,
        htmlLength: html.length,
        blockedHint,
        titleSnippet,
        viaPaste: !!mainPage,
        scraperKey: !!Deno.env.get("SCRAPER_API_KEY"),
        scraperParams: Deno.env.get("SCRAPER_PARAMS") ?? "(défaut)",
        head: strip(html).slice(0, 300),
        finalUrl,
      },
    });
  } catch (e) {
    return json({ error: (e as Error).message }, 502);
  }
});