import { useState } from "react";
import { daysFromToday, importSheinData, parseClipboard, type SheinResult, type StockPlan } from "@/lib/shein-import";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");

function sourceName(url: string | undefined): string {
  const u = (url ?? "").toLowerCase();
  if (u.includes("zalando-prive")) return "ZALANDO PRIV\u00c9";
  if (u.includes("zalando")) return "ZALANDO";
  return "SHEIN";
}

export function SheinImport({
  productId, url, onDelivery,
}: {
  productId?: string | undefined;
  url?: string;
  onDelivery: (min: number, max: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [plan, setPlan] = useState<StockPlan | null>(null);
  const [raw, setRaw] = useState<SheinResult | null>(null);
  const [manual, setManual] = useState("");
  const source = sourceName(url);

  const run = async (text: string) => {
    setBusy(true); setError(null); setLines([]); setPlan(null); setRaw(null);
    try {
      const res = parseClipboard(text);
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
        out.push("Enregistrez d'abord le produit (bouton « Créer le produit »), puis recollez pour importer couleurs, tailles et stock.");
      } else {
        const r = await importSheinData(productId, res);
        out.push(...r.lines);
        setPlan(r.plan);
      }
      setLines([...out, ...(res.warnings ?? [])]);
      setManual("");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const paste = async () => {
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setError("Accès au presse-papiers refusé : autorisez-le dans le navigateur, ou collez dans la zone ci-dessous.");
      return;
    }
    await run(text);
  };

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => void paste()} disabled={busy}
        className="inline-flex h-9 items-center rounded-md border bg-card px-3 text-xs transition hover:bg-accent disabled:opacity-50">
        {busy ? "Import…" : "Coller depuis un shop"}
      </button>
      <p className="text-xs text-muted-foreground">
        {"1) Ouvrez la page " + source + " du produit, cliquez sur le favori \u00ab Copier " + source + " \u00bb. 2) Revenez ici et cliquez sur ce bouton."}
      </p>

      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">Collage manuel (si le bouton est refusé)</summary>
        <textarea value={manual} onChange={(e) => setManual(e.target.value)} rows={3}
          className="mt-2 w-full rounded-md border border-input bg-card px-3 py-2 font-mono text-xs" />
        <button type="button" onClick={() => void run(manual)} disabled={busy || !manual.trim()}
          className="mt-2 inline-flex h-9 items-center rounded-md border bg-card px-3 text-xs hover:bg-accent disabled:opacity-50">
          Importer
        </button>
      </details>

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