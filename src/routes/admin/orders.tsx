import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  DELETABLE_STATUSES,
  RETURNABLE_STATUSES,
  SELECTABLE_STATUSES,
  STATUSES,
  deleteOrders,
  listOrders,
  markWhatsappValidated,
  returnOrders,
  setOrderStatus,
  waNumber,
  type Order,
} from "@/integrations/supabase/orders-admin";
import { formatPrice } from "@/lib/shop";

export const Route = createFileRoute("/admin/orders")({
  component: OrdersPage,
});

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");
const field = "h-10 rounded-md border border-input bg-card px-3 text-sm";
const btn = "inline-flex h-9 items-center rounded-md border bg-card px-3 text-xs transition hover:bg-accent disabled:pointer-events-none disabled:opacity-50";
const money = (n: number) => formatPrice(n, "TN", "fr");
const label = (s: string) => STATUSES.find((x) => x.value === s)?.label ?? s;

function deleteBlockReason(o: Order): string | null {
  if (!DELETABLE_STATUSES.includes(o.status)) return "Commande encore active : elle doit être Livrée, Annulée ou Retournée.";
  if (!o.whatsappValidated) return "Validation WhatsApp manquante.";
  return null;
}

function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [returning, setReturning] = useState<string | null>(null);
  const [received, setReceived] = useState(true);
  const [defective, setDefective] = useState(false);
  const [note, setNote] = useState("");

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

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errMsg(e));
    }
    await load();
    setBusy(null);
  };

  const changeStatus = (o: Order, status: string) => {
    if (status === "cancelled" && !window.confirm("Annuler cette commande ? Le stock sera remis.")) return;
    void act(o.key, () => setOrderStatus(o.ids, status));
  };

  const remove = (o: Order) => {
    if (!window.confirm(`Supprimer définitivement la commande ${o.reference} ? Cette action est irréversible. Le stock ne sera pas modifié.`)) return;
    void act(o.key, () => deleteOrders(o.ids));
  };

  const confirmReturn = (o: Order) => {
    const text = received && !defective
      ? "Le produit sera remis en stock vendable."
      : "Le produit ne sera PAS remis en stock vendable.";
    if (!window.confirm(`Enregistrer le retour de ${o.reference} ? ${text}`)) return;
    void act(o.key, async () => {
      await returnOrders(o.ids, received, defective, note);
      setReturning(null);
      setNote("");
    });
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
        <Link to="/admin" className="text-sm text-muted-foreground underline underline-offset-4">Tableau de bord</Link>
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
            {shown.map((o) => {
              const block = deleteBlockReason(o);
              const locked = o.status === "returned";
              const wa = `https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(
                `Bonjour ${o.name}, c'est ARTYFAM au sujet de votre commande ${o.reference}.`)}`;
              return (
                <li key={o.key} className="rounded-lg border bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-sm font-semibold">{o.reference}</p>
                      <p className="text-xs text-muted-foreground">{o.createdAt ? new Date(o.createdAt).toLocaleString("fr-FR") : ""}</p>
                    </div>
                    {locked ? (
                      <span className="rounded bg-muted px-2 py-1 text-xs">{label(o.status)}</span>
                    ) : (
                      <select aria-label="Changer le statut" className={field} value={o.status} disabled={busy === o.key}
                        onChange={(e) => changeStatus(o, e.target.value)}>
                        {!SELECTABLE_STATUSES.some((s) => s.value === o.status) && <option value={o.status}>{label(o.status)}</option>}
                        {SELECTABLE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    )}
                  </div>

                  <div className="mt-4 text-sm">
                    <p className="font-medium">{o.name}</p>
                    <p dir="ltr" className="text-muted-foreground">{o.phone}</p>
                    <p className="text-muted-foreground">
                      {[o.governorate, o.delegation].filter(Boolean).join(" · ")}{o.governorate || o.delegation ? " — " : ""}{o.address}
                    </p>
                    {o.notes && <p className="mt-1 text-muted-foreground">Note : {o.notes}</p>}
                  </div>

                  <ul className="mt-4 divide-y border-t text-sm">
                    {o.lines.map((l) => (
                      <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
                        <span>{l.qty}× {l.productName}{l.color ? " · " + l.color : ""}{l.size ? " · " + l.size : ""}</span>
                        <span>{money(l.total)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex justify-between border-t pt-3 text-sm font-semibold">
                    <span>Total articles</span><span>{money(o.total)}</span>
                  </p>

                  {locked && (
                    <p className="mt-3 rounded-md bg-surface p-3 text-xs text-muted-foreground">
                      Retour : {o.returnReceived ? "reçu" : "non reçu"}, {o.returnDefective ? "défectueux" : "non défectueux"} —{" "}
                      {o.returnRestocked ? "remis en stock" : "non remis en stock"}{o.returnNote ? ". " + o.returnNote : ""}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
                    <a href={wa} target="_blank" rel="noreferrer" className={btn}>Écrire sur WhatsApp</a>
                    <button type="button" className={btn} disabled={busy === o.key || o.whatsappValidated}
                      onClick={() => void act(o.key, () => markWhatsappValidated(o.ids))}>
                      {o.whatsappValidated ? "Confirmé par WhatsApp ✓" : "Confirmé par WhatsApp"}
                    </button>
                    {RETURNABLE_STATUSES.includes(o.status) && (
                      <button type="button" className={btn} disabled={busy === o.key}
                        onClick={() => setReturning(returning === o.key ? null : o.key)}>Retour</button>
                    )}
                    <button type="button" className={btn + " text-destructive"} disabled={busy === o.key || block !== null}
                      title={block ?? "Supprimer la commande"} onClick={() => remove(o)}>Supprimer</button>
                  </div>
                  {block && <p className="mt-2 text-xs text-muted-foreground">Suppression impossible : {block}</p>}

                  {returning === o.key && (
                    <div className="mt-4 space-y-3 rounded-md border p-4 text-sm">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4" checked={received}
                          onChange={(e) => setReceived(e.target.checked)} /> Produit reçu
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4" checked={defective}
                          onChange={(e) => setDefective(e.target.checked)} /> Produit défectueux
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {received && !defective ? "Remise en stock vendable." : "Pas de remise en stock vendable."}
                      </p>
                      <input aria-label="Note de retour" placeholder="Note (optionnel)" maxLength={500} className={field + " w-full"}
                        value={note} onChange={(e) => setNote(e.target.value)} />
                      <button type="button" className={btn} disabled={busy === o.key} onClick={() => confirmReturn(o)}>
                        Enregistrer le retour
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}