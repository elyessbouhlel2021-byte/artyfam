import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listStock, type StockRow } from "@/integrations/supabase/stock-admin";

export const Route = createFileRoute("/admin/stock")({
  component: StockPage,
});

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");

function StockPage() {
  const [rows, setRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(3);
  const [lowOnly, setLowOnly] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listStock()
      .then((r) => { if (!cancelled) setRows(r); })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const low = (n: number) => n <= threshold;
  const shown = rows.filter((r) => !lowOnly || low(r.TN) || low(r.IT));
  const lowCount = rows.filter((r) => low(r.TN) || low(r.IT)).length;
  const cell = (n: number) => (n === 0 ? "font-semibold text-destructive" : low(n) ? "font-semibold text-promo" : "");

  return (
    <div className="min-h-screen bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4">
        <h1 className="text-xl font-display">Stock</h1>
        <Link to="/admin/" className="text-sm text-muted-foreground underline underline-offset-4">Tableau de bord</Link>
      </header>
      <main className="container-page max-w-4xl py-8">
        <div className="mb-6 flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            Alerte quand le stock est ≤
            <input type="number" min={0} className="h-10 w-20 rounded-md border border-input bg-card px-3 text-sm" value={threshold}
              onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-4 w-4" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
            Stock bas seulement
          </label>
          <span className="text-muted-foreground">{lowCount} variante(s) à réapprovisionner</span>
        </div>

        {error && <div role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}

        {loading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : shown.length === 0 ? (
          <p className="rounded-lg border border-dashed bg-card p-6 text-sm text-muted-foreground">Aucune variante à afficher.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Produit</th>
                  <th className="px-4 py-3">Variante</th>
                  <th className="px-4 py-3">Tunisie</th>
                  <th className="px-4 py-3">Italie</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.variantId} className="border-t align-middle">
                    <td className="px-4 py-3 font-medium">{r.productName}</td>
                    <td className="px-4 py-3">
                      {r.label}
                      {!r.active && <span className="ms-2 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">Inactive</span>}
                    </td>
                    <td className={"px-4 py-3 " + cell(r.TN)}>{r.TN}</td>
                    <td className={"px-4 py-3 " + cell(r.IT)}>{r.IT}</td>
                    <td className="px-4 py-3">
                      <Link to="/admin/products/$productId" params={{ productId: r.productId }} className="text-xs underline underline-offset-4">Modifier</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}