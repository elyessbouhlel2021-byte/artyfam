import { useState } from "react";
import { loadOptions, saveStock } from "@/integrations/supabase/product-options-admin";
import { daysFromToday, fetchShein, planStock, type SheinResult, type StockPlan } from "@/lib/shein-import";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");

export function SheinImport({
  productId, url, onDelivery,
}: {
  productId?: string | undefined;
  url: string;
  onDelivery: (min: number, max: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [plan, setPlan] = useState<StockPlan | null>(null);
  const [raw, setRaw] = useState<SheinResult | null>(null);

  const run = async () => {
    setBusy(true); setError(null); setLines([]); setPlan(null); setRaw(null);
    try {
      const res = await fetchShein(url.trim());
      setRaw(res);
      const out: string[] = [];

      if (res.delivery) {
        const min = daysFromToday(res.delivery.from);
        const max = Math.max(min, daysFromToday(res.delivery.to));
        onDelivery(min, max);
        out.push(`Livraison SHEIN ${res.delivery.from} → ${res.delivery.to} : délai min ${min} j, max ${max} j. Cliquez sur « Enregistrer » du produit pour les garder.`);
      } else {
        out.push("Délai non trouvé : saisissez-le à la main.");
      }

      if (!productId) {
        out.push("Enregistrez d'abord le produit pour importer le stock.");
      } else {
        const data = await loadOptions(productId);
        if (data.variants.length === 0) {
          out.push("Aucune variante : créez les options puis « Générer les variantes », puis relancez.");
        } else {
          const p = planStock(data, res);
          if (p.entries.length > 0) await saveStock(p.entries);
          setPlan(p);
          out.push(`Stock mis à jour pour ${p.entries.length} variante(s). Produit : ${p.inStock ? "EN STOCK" : "HORS STOCK"}.`);
        }
      }
      setLines([...out, ...res.warnings]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <button type="button" onClick={() => void run()} disabled={busy || !url.trim()}
        className="inline-flex h-9 items-center rounded-md border bg-card px-3 text-xs transition hover:bg-accent disabled:opacity-50">
        {busy ? "Récupération…" : "Récupérer depuis SHEIN"}
      </button>
      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">{error}</div>}
      {lines.length > 0 && (
        <ul className="space-y-1 rounded-md border bg-card p-3 text-xs">
          {lines.map((l, i) => <li key={i}>{l}</li>)}
          {plan?.unmatched.map((u, i) => <li key={"u" + i} className="text-muted-foreground">⚠ {u} (non modifié)</li>)}
        </ul>
      )}
      {raw && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Détails techniques</summary>
          <pre className="mt-2 max-h-64 overflow-auto rounded-md border bg-card p-2">{JSON.stringify(raw, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}