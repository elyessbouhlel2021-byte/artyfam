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
const money = (n: number) => formatPrice(n, "fr");
const label = (s: string) => STATUSES.find((x) => x.value === s)?.label ?? s;
const statusLabel = (o: Order) => (o.status === "mixed" ? "Statuts mixtes" : label(o.status));

function deleteBlockReason(o: Order): string | null {
  if (o.status === "mixed") return "Statuts mixtes : les produits de cette commande n'ont pas tous le même statut.";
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
  const [expanded, setExpanded] = useState<string | null>(null);
  const [returning, setReturning] = useState<string | null>(null);
  const [returnIds, setReturnIds] = useState<string[]>([]);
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

  const openReturn = (o: Order) => {
    if (returning === o.key) {
      setReturning(null);
      return;
    }
    setReturning(o.key);
    // Par défaut : seuls les produits encore éligibles (pas déjà retournés/annulés) sont cochés.
    setReturnIds(o.lines.filter((l) => RETURNABLE_STATUSES.includes(l.status)).map((l) => l.id));
    setReceived(true);
    setDefective(false);
    setNote("");
  };

  const toggleReturnId = (id: string) => {
    setReturnIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const confirmReturn = (o: Order) => {
    if (returnIds.length === 0) {
      setError("Sélectionnez au moins un produit à retourner.");
      return;
    }
    const eligible = o.lines.filter((l) => RETURNABLE_STATUSES.includes(l.status));
    const multi = returnIds.length < eligible.length;
    const text = received && !defective
      ? "Le(s) produit(s) sélectionné(s) sera(seront) remis en stock vendable."
      : "Le(s) produit(s) sélectionné(s) ne sera(seront) PAS remis en stock vendable.";
    const scope = multi ? `${returnIds.length} article(s) sur ${eligible.length}` : "tous les articles concernés";
    if (!window.confirm(`Enregistrer le retour de ${o.reference} (${scope}) ? ${text}`)) return;
    void act(o.key, async () => {
      await returnOrders(returnIds, received, defective, note);
      setReturning(null);
      setReturnIds([]);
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
      <main className="container-page max-w-5xl py-8">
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
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-surface text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3">Référence</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Téléphone</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3">Créé le</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => {
                  const isOpen = expanded === o.key;
                  const block = deleteBlockReason(o);
                  const locked = o.status === "returned";
                  const anyReturnable = o.lines.some((l) => RETURNABLE_STATUSES.includes(l.status));
                  const wa = `https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(
                    `Bonjour ${o.name}, c'est FAMELIO SHOP au sujet de votre commande ${o.reference}.`)}`;
                  return (
                    <>
                      <tr key={o.key} className="cursor-pointer border-b last:border-0 hover:bg-accent/40"
                        onClick={() => setExpanded(isOpen ? null : o.key)}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">{o.reference}</td>
                        <td className="px-4 py-3">{o.name}</td>
                        <td className="px-4 py-3" dir="ltr">{o.phone}</td>
                        <td className="px-4 py-3 text-right">{money(o.total)}</td>
                        <td className="px-4 py-3">
                          <span className={"rounded px-2 py-0.5 text-xs " + (o.status === "mixed" ? "bg-amber-100 text-amber-800" : "bg-muted")}>
                            {statusLabel(o)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {o.createdAt ? new Date(o.createdAt).toLocaleString("fr-FR") : ""}
                        </td>
                        <td className="px-4 py-3 text-right text-muted-foreground">{isOpen ? "▾" : "▸"}</td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b bg-surface/60">
                          <td colSpan={7} className="px-4 py-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="text-sm text-muted-foreground">
                                {[o.governorate, o.delegation].filter(Boolean).join(" · ")}{o.governorate || o.delegation ? " — " : ""}{o.address}
                                {o.notes && <p className="mt-1">Note : {o.notes}</p>}
                              </div>
                              {locked ? (
                                <span className="rounded bg-muted px-2 py-1 text-xs">{label(o.status)}</span>
                              ) : o.status === "mixed" ? (
                                <span className="rounded bg-amber-100 px-2 py-1 text-xs text-amber-800"
                                  title="Les produits de cette commande n'ont pas tous le même statut.">Statuts mixtes</span>
                              ) : (
                                <select aria-label="Changer le statut" className={field} value={o.status} disabled={busy === o.key}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => changeStatus(o, e.target.value)}>
                                  {!SELECTABLE_STATUSES.some((s) => s.value === o.status) && <option value={o.status}>{label(o.status)}</option>}
                                  {SELECTABLE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                                </select>
                              )}
                            </div>

                            <ul className="mt-4 divide-y border-t text-sm">
                              {o.lines.map((l) => (
                                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                  <span className="flex flex-wrap items-center gap-2">
                                    {l.qty}× {l.productName}{l.color ? " · " + l.color : ""}{l.size ? " · " + l.size : ""}
                                    {l.status === "returned" && (
                                      <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] text-rose-700">Retournée</span>
                                    )}
                                    {l.status === "cancelled" && (
                                      <span className="rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Annulée</span>
                                    )}
                                  </span>
                                  <span>{money(l.total)}</span>
                                  {l.status === "returned" && (
                                    <span className="w-full text-[11px] text-muted-foreground">
                                      Retour : {l.returnReceived ? "reçu" : "non reçu"}, {l.returnDefective ? "défectueux" : "non défectueux"} —{" "}
                                      {l.returnRestocked ? "remis en stock" : "non remis en stock"}{l.returnNote ? ". " + l.returnNote : ""}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                            <div className="mt-2 space-y-1 border-t pt-3 text-sm">
                              <p className="flex justify-between"><span>Total articles</span><span>{money(o.subtotal)}</span></p>
                              <p className="flex justify-between"><span>Livraison</span><span>{o.deliveryFee > 0 ? money(o.deliveryFee) : "Offerte"}</span></p>
                              <p className="flex justify-between font-semibold"><span>Total</span><span>{money(o.total)}</span></p>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4" onClick={(e) => e.stopPropagation()}>
                              <a href={wa} target="_blank" rel="noreferrer" className={btn}>Écrire sur WhatsApp</a>
                              <button type="button" className={btn} disabled={busy === o.key || o.whatsappValidated}
                                onClick={() => void act(o.key, () => markWhatsappValidated(o.ids))}>
                                {o.whatsappValidated ? "Confirmé par WhatsApp ✓" : "Confirmé par WhatsApp"}
                              </button>
                              {anyReturnable && (
                                <button type="button" className={btn} disabled={busy === o.key}
                                  onClick={() => openReturn(o)}>Retour</button>
                              )}
                              <button type="button" className={btn + " text-destructive"} disabled={busy === o.key || block !== null}
                                title={block ?? "Supprimer la commande"} onClick={() => remove(o)}>Supprimer</button>
                            </div>
                            {block && <p className="mt-2 text-xs text-muted-foreground">Suppression impossible : {block}</p>}

                            {returning === o.key && (
                              <div className="mt-4 space-y-3 rounded-md border p-4 text-sm" onClick={(e) => e.stopPropagation()}>
                                {o.lines.filter((l) => RETURNABLE_STATUSES.includes(l.status)).length > 1 && (
                                  <div className="space-y-1">
                                    <p className="text-xs font-medium text-muted-foreground">Produit(s) concerné(s) par ce retour :</p>
                                    <ul className="space-y-1">
                                      {o.lines.filter((l) => RETURNABLE_STATUSES.includes(l.status)).map((l) => (
                                        <li key={l.id}>
                                          <label className="flex items-center gap-2">
                                            <input type="checkbox" className="h-4 w-4" checked={returnIds.includes(l.id)}
                                              onChange={() => toggleReturnId(l.id)} />
                                            {l.qty}× {l.productName}{l.color ? " · " + l.color : ""}{l.size ? " · " + l.size : ""} — {money(l.total)}
                                          </label>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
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
                                <button type="button" className={btn} disabled={busy === o.key || returnIds.length === 0} onClick={() => confirmReturn(o)}>
                                  Enregistrer le retour
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}