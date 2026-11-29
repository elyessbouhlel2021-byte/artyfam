import { useEffect, useState, type KeyboardEvent } from "react";
import { MARKETS, type Market } from "@/integrations/supabase/product-prices-admin";
import { loadOptions, saveStock, variantLabel, type OptionsData } from "@/integrations/supabase/product-options-admin";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");
const qtyCls = "h-9 w-28 rounded-md border border-input bg-card px-2 text-sm";
const noEnterSubmit = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key === "Enter") e.preventDefault();
};

export function StockPanel({ productId }: { productId?: string | undefined }) {
  const [data, setData] = useState<OptionsData | null>(null);
  const [qty, setQty] = useState<Record<string, Record<Market, string>>>({});
  const [loading, setLoading] = useState(Boolean(productId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (productId) {
      loadOptions(productId)
        .then((d) => {
          if (cancelled) return;
          setData(d);
          const q: Record<string, Record<Market, string>> = {};
          for (const v of d.variants) q[v.id] = { TN: String(v.quantities.TN), IT: String(v.quantities.IT) };
          setQty(q);
        })
        .catch((e) => { if (!cancelled) setError(errMsg(e)); })
        .finally(() => { if (!cancelled) setLoading(false); });
    } else {
      setLoading(false);
    }
    return () => { cancelled = true; };
  }, [productId]);

  if (!productId) {
    return (
      <div className="rounded-lg border border-dashed bg-card p-6 text-sm">
        <p className="font-medium">Stock</p>
        <p className="mt-2 text-muted-foreground">Enregistrez d'abord le produit, puis créez ses variantes.</p>
      </div>
    );
  }
  if (loading) return <p className="text-sm text-muted-foreground">Chargement…</p>;

  const groups = data?.groups ?? [];
  const variants = data?.variants ?? [];

  if (variants.length === 0) {
    return (
      <div className="rounded-lg border border-dashed bg-card p-6 text-sm">
        <p className="font-medium">Aucune variante</p>
        <p className="mt-2 text-muted-foreground">
          Le stock se gère par variante. Allez dans « Options et variantes » et cliquez sur « Générer les variantes ».
        </p>
      </div>
    );
  }

  const save = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveStock(variants.map((v) => ({
        variantId: v.id,
        quantities: qty[v.id] ?? { TN: String(v.quantities.TN), IT: String(v.quantities.IT) },
      })));
      setNotice("Stock enregistré.");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Stock indépendant par variante et par marché. Les clients ne voient jamais la quantité exacte, seulement la disponibilité.
      </p>
      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {notice && <div role="status" className="rounded-md border bg-card p-3 text-sm">{notice}</div>}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Variante</th>
              {MARKETS.map((m) => <th key={m.code} className="px-4 py-3">{m.title}</th>)}
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => {
              const base: Record<Market, string> = { TN: String(v.quantities.TN), IT: String(v.quantities.IT) };
              const row = qty[v.id] ?? base;
              return (
                <tr key={v.id} className="border-t align-middle">
                  <td className="px-4 py-3 font-medium">
                    {variantLabel(v, groups)}
                    {!v.is_active && <span className="ms-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">Inactive</span>}
                  </td>
                  {MARKETS.map((m) => (
                    <td key={m.code} className="px-4 py-3">
                      <input inputMode="numeric" aria-label={`Stock ${variantLabel(v, groups)} - ${m.title}`} className={qtyCls}
                        value={row[m.code]} onKeyDown={noEnterSubmit}
                        onChange={(e) => {
                          const value = e.target.value;
                          setQty((q) => ({ ...q, [v.id]: { ...(q[v.id] ?? base), [m.code]: value } }));
                        }} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <button type="button" onClick={() => void save()} disabled={saving}
          className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60">
          {saving ? "Enregistrement…" : "Enregistrer le stock"}
        </button>
      </div>
    </div>
  );
}