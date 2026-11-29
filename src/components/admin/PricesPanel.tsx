import { useEffect, useState } from "react";
import {
  MARKETS,
  getMarketPrices,
  saveMarketPrices,
  type Market,
  type MarketPriceForm,
  type MarketPricesForm,
} from "@/integrations/supabase/product-prices-admin";

const inputCls = "h-10 w-full rounded-md border border-input bg-card px-3 text-sm";
const labelCls = "mb-1.5 block text-sm font-medium";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");

export function PricesPanel({ productId }: { productId: string }) {
  const [form, setForm] = useState<MarketPricesForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setForm(null);
    getMarketPrices(productId)
      .then((f) => { if (!cancelled) setForm(f); })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [productId]);

  const set = <K extends keyof MarketPriceForm>(m: Market, key: K, value: MarketPriceForm[K]) =>
    setForm((f) => (f ? { ...f, [m]: { ...f[m], [key]: value } } : f));

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveMarketPrices(productId, form);
      setNotice("Prix enregistrés.");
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
        Chaque marché a son propre prix et sa propre promotion. Un marché avec un prix est publié automatiquement (Italie seule, Tunisie seule, ou les deux). Décochez « Marché actif » pour le retirer de la vente.
        Ces prix sont enregistrés par le bouton ci-dessous, indépendamment du bouton « Enregistrer » du produit.
      </p>

      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {notice && <div role="status" className="rounded-md border bg-card p-3 text-sm">{notice}</div>}

      {MARKETS.map(({ code, title, currency }) => {
        const f = form[code];
        const id = `pm-${code}`;
        return (
          <fieldset key={code} className="space-y-4 rounded-lg border bg-card p-4">
            <legend className="px-1 text-sm font-semibold">{title} ({currency})</legend>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={f.active} onChange={(e) => set(code, "active", e.target.checked)} />
              Marché actif
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-price`} className={labelCls}>Prix ({currency})</label>
                <input id={`${id}-price`} inputMode="decimal" className={inputCls} value={f.price} onChange={(e) => { const v = e.target.value; set(code, "price", v); set(code, "active", Number(v.trim().replace(",", ".")) > 0); }} />
              </div>
              <div>
                <label htmlFor={`${id}-orig`} className={labelCls}>Prix barré (optionnel)</label>
                <input id={`${id}-orig`} inputMode="decimal" className={inputCls} value={f.originalPrice} onChange={(e) => set(code, "originalPrice", e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-ps`} className={labelCls}>Début de la promotion</label>
                <input id={`${id}-ps`} type="datetime-local" className={inputCls} value={f.promoStart} onChange={(e) => set(code, "promoStart", e.target.value)} />
              </div>
              <div>
                <label htmlFor={`${id}-pe`} className={labelCls}>Fin de la promotion</label>
                <input id={`${id}-pe`} type="datetime-local" className={inputCls} value={f.promoEnd} onChange={(e) => set(code, "promoEnd", e.target.value)} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor={`${id}-lf`} className={labelCls}>Libellé promo (FR)</label>
                <input id={`${id}-lf`} className={inputCls} maxLength={120} value={f.labelFr} onChange={(e) => set(code, "labelFr", e.target.value)} />
              </div>
              <div>
                <label htmlFor={`${id}-li`} className={labelCls}>Libellé promo (IT)</label>
                <input id={`${id}-li`} className={inputCls} maxLength={120} value={f.labelIt} onChange={(e) => set(code, "labelIt", e.target.value)} />
              </div>
              <div>
                <label htmlFor={`${id}-la`} className={labelCls}>Libellé promo (AR)</label>
                <input id={`${id}-la`} className={inputCls} dir="rtl" maxLength={120} value={f.labelAr} onChange={(e) => set(code, "labelAr", e.target.value)} />
              </div>
            </div>
          </fieldset>
        );
      })}

      <div className="flex justify-end">
        <button type="button" onClick={() => void save()} disabled={saving}
          className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60">
          {saving ? "Enregistrement…" : "Enregistrer les prix"}
        </button>
      </div>
    </div>
  );
}