// Free machine translation (MyMemory). Quality is basic: always review before saving.
function chunks(text: string, max: number): string[] {
  const parts = text.match(/[^.!?\n]+[.!?]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const raw of parts) {
    let p = raw;
    while (p.length > max) {
      if (cur) { out.push(cur); cur = ""; }
      out.push(p.slice(0, max));
      p = p.slice(max);
    }
    if ((cur + p).length > max) { out.push(cur); cur = p; } else cur += p;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

export async function translateText(text: string, to: TLang, from: TLang = "fr"): Promise<string> {
  const src = text.trim();
  if (!src) return "";
  const out: string[] = [];
  for (const c of chunks(src, 450)) {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(c)}&langpair=${from}|${to}`);
    if (!res.ok) throw new Error("Traduction indisponible.");
    const json = (await res.json()) as { responseData?: { translatedText?: string }; responseStatus?: number | string };
    const t = json.responseData?.translatedText;
    if (!t || Number(json.responseStatus) !== 200) throw new Error("Traduction indisponible (limite journalière atteinte ?).");
    out.push(t.trim());
  }
  return out.join(" ");
}
export const T_LANGS = ["fr", "en", "ar", "it"] as const;
export type TLang = (typeof T_LANGS)[number];

/** Fills only the empty languages, translating from the first filled one. */
export async function fillTranslations(values: Record<TLang, string>): Promise<Record<TLang, string>> {
  const out = { ...values };
  const from = T_LANGS.find((l) => values[l].trim());
  if (!from) return out;
  for (const to of T_LANGS) {
    if (!out[to].trim()) out[to] = await translateText(values[from], to, from);
  }
  return out;
}
