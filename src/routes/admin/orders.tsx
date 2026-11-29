import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { STATUSES, listOrders, setOrderStatus, type Order } from "@/integrations/supabase/orders-admin";
import { formatPrice } from "@/lib/shop";

export const Route = createFileRoute("/admin/orders")({
  component: OrdersPage,
});

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");
const field = "h-10 rounded-md border border-input bg-card px-3 text-sm";

function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      setOrders(await listOrders());
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const change = async (o: Order, status: string) => {
    if (status === "cancelled" && !window.confirm("Annuler cette commande ? Le stock sera remis.")) return;
    setBusy(o.key);
    setError(null);
    try {
      await setOrderStatus(o.ids, status);
    } catch (e) {
      setError(errMsg(e));
    }
    await load();
    setBusy(null);
  };

  const q = search.trim().toLowerCase();
  const shown = orders.filter((o) =>
    (filter === "all" || o.status === filter) &&
    (!q || [o.reference, o.name, o.phone].some((x) => x.toLowerCase().includes(q))),
  );

  return (
    <div className="min-h-screen bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4">
        <h1 className="text-xl font-display">Commandes</h1>
        <Link to="/admin/" className="text-sm text-muted-foreground underline underline-offset-4">Tableau de bord</Link>
      </header>
      <main className="container-page max-w-4xl py-8">
        <div className="mb-6 flex flex-wrap gap-3">
          <input aria-label="Rechercher" placeholder="Référence, nom, téléphone…" className={field + " w-64"}
            value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label="Statut" className={field} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Tous les statuts</option>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>

        {error && <div role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}

        {loading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : shown.length === 0 ? (
          <p className="rounded-lg border border-dashed bg-card p-6 text-sm text-muted-foreground">Aucune commande.</p>
        ) : (
          <ul className="space-y-4">
            {shown.map((o) => (
              <li key={o.key} className="rounded-lg border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold">{o.reference}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.createdAt ? new Date(o.createdAt).toLocaleString("fr-FR") : ""} · {o.market === "TN" ? "Tunisie" : "Italie"}
                    </p>
                  </div>
                  <select aria-label="Changer le statut" className={field} value={o.status} disabled={busy === o.key}
                    onChange={(e) => void change(o, e.target.value)}>
                    {!STATUSES.some((s) => s.value === o.status) && <option value={o.status}>{o.status}</option>}
                    {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>

                <div className="mt-4 text-sm">
                  <p className="font-medium">{o.name}</p>
                  <p dir="ltr" className="text-muted-foreground">{o.phone}</p>
                  <p className="text-muted-foreground">{o.address}</p>
                </div>

                <ul className="mt-4 divide-y border-t text-sm">
                  {o.lines.map((l) => (
                    <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>
                        {l.qty}× {l.productName}
                        {l.color ? " · " + l.color : ""}
                        {l.size ? " · " + l.size : ""}
                      </span>
                      <span>{formatPrice(l.total, o.market, "fr")}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 flex justify-between border-t pt-3 text-sm font-semibold">
                  <span>Total articles</span>
                  <span>{formatPrice(o.total, o.market, "fr")}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}