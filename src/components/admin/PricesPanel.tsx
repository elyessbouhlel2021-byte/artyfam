import { useEffect, useState } from "react";
import { fillTranslations } from "@/lib/translate";
import { EUR_TO_TND } from "@/data/config";
import { getPrice, savePrice, type PriceForm } from "@/integrations/supabase/product-prices-admin";

const inputCls = "h-10 w-full rounded-md border border-input bg-card px-3 text-sm";
const labelCls = "mb-1.5 block text-sm font-medium";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");

export function PricesPanel({ productId, isItaly }: { productId: string; isItaly?: boolean }) {
  const [form, setForm] = useState<PriceForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setForm(null);
    getPrice(productId)
      .then((f) => { if (!cancelled) setForm(f); })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [productId]);

  const set = <K extends keyof PriceForm>(key: K, value: PriceForm[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const [translating, setTranslating] = useState(false);
  const translate = async () => {
    if (!form) return;
    setTranslating(true);
    setError(null);
    setNotice(null);
    try {
      const t = await fillTranslations({ fr: form.labelFr, en: form.labelEn, ar: form.labelAr, it: form.labelIt });
      setForm((f) => (f ? { ...f, labelFr: t.fr, labelEn: t.en, labelAr: t.ar, labelIt: t.it } : f));
      setNotice("Libellés traduits : vérifiez-les puis cliquez sur « Enregistrer le prix ».");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setTranslating(false);
    }
  };
  
  const save = async () => {
    if (!form) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await savePrice(productId, form);
      setNotice("Prix enregistré.");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return error ? (
      <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>
    ) : (
      <p className="text-sm text-muted-foreground">Chargement…</p>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Prix en dinars tunisiens (TND). Un prix supérieur à 0, avec « Actif » coché, met le produit en vente.
        Décochez « Actif » pour le retirer de la vente sans le supprimer.
        Ce prix est enregistré par le bouton ci-dessous, indépendamment du bouton « Enregistrer » du produit.
      </p>

      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {notice && <div role="status" className="rounded-md border bg-card p-3 text-sm">{notice}</div>}

      <fieldset className="space-y-4 rounded-lg border bg-card p-4">
        <legend className="px-1 text-sm font-semibold">Tunisie (TND)</legend>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
          Actif
        </label>

        {isItaly && (
          <div>
            <label htmlFor="price-eur" className={labelCls}>Prix SHEIN (EUR)</label>
            <input id="price-eur" inputMode="decimal" className={inputCls} value={form.sourceEur}
              onChange={(e) => {
                const v = e.target.value;
                set("sourceEur", v);
                const n = Number(v.trim().replace(",", "."));
                if (Number.isFinite(n) && n > 0) {
                  set("price", String(Math.round(n * EUR_TO_TND * 100) / 100));
                  set("active", true);
                }
              }} />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Le prix en TND se calcule tout seul : 1 € = {EUR_TO_TND} TND. Vous pouvez le modifier ensuite. Ce prix SHEIN reste privé.
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="price-price" className={labelCls}>Prix (TND)</label>
            <input id="price-price" inputMode="decimal" className={inputCls} value={form.price}
              onChange={(e) => { const v = e.target.value; set("price", v); set("active", Number(v.trim().replace(",", ".")) > 0); }} />
          </div>
          <div>
            <label htmlFor="price-orig" className={labelCls}>Prix barré (optionnel)</label>
            <input id="price-orig" inputMode="decimal" className={inputCls} value={form.originalPrice} onChange={(e) => set("originalPrice", e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="price-ps" className={labelCls}>Début de la promotion</label>
            <input id="price-ps" type="datetime-local" className={inputCls} value={form.promoStart} onChange={(e) => set("promoStart", e.target.value)} />
          </div>
          <div>
            <label htmlFor="price-pe" className={labelCls}>Fin de la promotion</label>
            <input id="price-pe" type="datetime-local" className={inputCls} value={form.promoEnd} onChange={(e) => set("promoEnd", e.target.value)} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label htmlFor="price-lf" className={labelCls}>Libellé promo (FR)</label>
            <input id="price-lf" className={inputCls} maxLength={120} value={form.labelFr} onChange={(e) => set("labelFr", e.target.value)} />
          </div>
          <div>
            <label htmlFor="price-le" className={labelCls}>Libellé promo (EN)</label>
            <input id="price-le" className={inputCls} maxLength={120} value={form.labelEn} onChange={(e) => set("labelEn", e.target.value)} />
          </div>
          <div>
            <label htmlFor="price-li" className={labelCls}>Libellé promo (IT)</label>
            <input id="price-li" className={inputCls} maxLength={120} value={form.labelIt} onChange={(e) => set("labelIt", e.target.value)} />
          </div>
          <div>
            <label htmlFor="price-la" className={labelCls}>Libellé promo (AR)</label>
            <input id="price-la" className={inputCls} dir="rtl" maxLength={120} value={form.labelAr} onChange={(e) => set("labelAr", e.target.value)} />
          </div>
        </div>
        <button type="button" onClick={() => void translate()} disabled={translating}
          className="inline-flex h-9 items-center rounded-md border bg-card px-3 text-xs transition hover:bg-accent disabled:opacity-50">
          {translating ? "Traduction…" : "Traduire le libellé"}
        </button>
      </fieldset>

      <div className="flex justify-end">
        <button type="button" onClick={() => void save()} disabled={saving}
          className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60">
          {saving ? "Enregistrement…" : "Enregistrer le prix"}
        </button>
      </div>
    </div>
  );
}