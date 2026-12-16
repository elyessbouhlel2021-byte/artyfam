import { createFileRoute, Link, Outlet, useMatches } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Eye, EyeOff, ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import {
  PAGE_SIZE,
  deleteProduct,
  duplicateProduct,
  listCategoryOptions,
  listProducts,
  setProductStatus,
  type CategoryOption,
  type ProductOrigin,
  type ProductListResult,
  type ProductListRow,
  type ProductStatus,
} from "@/integrations/supabase/products-admin";

export const Route = createFileRoute("/admin/products")({
  head: () => ({ meta: [{ title: "Produits | FAMELIO SHOP Admin" }, { name: "robots", content: "noindex" }] }),
  component: AdminProductsLayout,
});

function AdminProductsLayout() {
  const matches = useMatches();
  const isList = matches[matches.length - 1]?.routeId === "/admin/products";
  return isList ? <ProductsListPage /> : <Outlet />;
}

const STATUS_BADGE: Record<ProductStatus, { label: string; cls: string }> = {
  draft: { label: "Brouillon", cls: "bg-muted text-muted-foreground" },
  published: { label: "Publié", cls: "bg-success/15 text-success" },
  hidden: { label: "Masqué", cls: "bg-muted text-muted-foreground" },
};
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");
const fieldCls = "h-10 rounded-md border border-input bg-card px-3 text-sm";
const actionBtn =
  "inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs transition hover:bg-accent disabled:pointer-events-none disabled:opacity-50";

function formatPrice(p: ProductListRow): string {
  return `${p.price.toFixed(3)} TND`;
}

function ProductsListPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ProductStatus | "all">("all");
  const [categoryId, setCategoryId] = useState("all");
  const [origin, setOrigin] = useState<ProductOrigin | "all">("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProductListResult>({ rows: [], total: 0 });
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name_fr] as const)), [categories]);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    listCategoryOptions().then(setCategories).catch((e) => setError(errMsg(e)));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listProducts({ page, search, status, categoryId, origin })
      .then((res) => { if (!cancelled) { setData(res); setError(null); } })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [page, search, status, categoryId, origin, reloadKey]);

  useEffect(() => {
    if (!loading && data.rows.length === 0 && page > 1 && data.total > 0) setPage(lastPage);
  }, [loading, data, page, lastPage]);

  const act = async (id: string, fn: () => Promise<unknown>, okMsg: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  const togglePublish = (p: ProductListRow) => {
    if (p.status !== "published" && p.price <= 0) {
      setError("Définissez un prix supérieur à 0 avant de publier ce produit.");
      return;
    }
    void act(p.id, () => setProductStatus(p.id, p.status === "published" ? "draft" : "published"),
      p.status === "published" ? "Produit dépublié (brouillon)." : "Produit publié.");
  };

  const onDelete = (p: ProductListRow) => {
    if (!window.confirm(`Supprimer définitivement « ${p.name_fr} » ? Cette action est irréversible.`)) return;
    void act(p.id, () => deleteProduct(p.id), "Produit supprimé.");
  };

  return (
    <div className="min-h-screen bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4">
        <div>
          <h1 className="text-xl font-display">Produits</h1>
          <Link to="/admin" className="text-xs text-muted-foreground underline underline-offset-4">Tableau de bord</Link>
        </div>
        <Link to="/admin/products/new" className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
          <Plus className="h-4 w-4" aria-hidden /> Ajouter un produit
        </Link>
      </header>

      <main className="container-page py-8">
        <div className="mb-6 flex flex-wrap gap-3">
          <input type="search" aria-label="Rechercher un produit" placeholder="Rechercher (FR, IT, AR)…" value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)} className={fieldCls + " w-64"} />
          <select aria-label="Filtrer par statut" value={status}
            onChange={(e) => { setStatus(e.target.value as ProductStatus | "all"); setPage(1); }} className={fieldCls}>
            <option value="all">Tous les statuts</option>
            <option value="draft">Brouillon</option>
            <option value="published">Publié</option>
            <option value="hidden">Masqué</option>
          </select>
          <select aria-label="Filtrer par catégorie" value={categoryId}
            onChange={(e) => { setCategoryId(e.target.value); setPage(1); }} className={fieldCls}>
            <option value="all">Toutes les catégories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name_fr}{c.is_active ? "" : " (masquée)"}</option>)}
          </select>
          <select aria-label="Filtrer par origine" value={origin}
            onChange={(e) => { setOrigin(e.target.value as ProductOrigin | "all"); setPage(1); }} className={fieldCls}>
            <option value="all">Toutes les origines</option>
            <option value="tunisia">Tunisie</option>
            <option value="italy">Italie</option>
          </select>
        </div>

        {error && <div role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded-md border bg-card p-3 text-sm">{notice}</div>}

        {loading && data.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : data.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun produit trouvé.</p>
        ) : (
          <div className={"overflow-x-auto rounded-lg border bg-card" + (loading ? " opacity-60" : "")}>
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Image</th>
                  <th className="px-4 py-3">Produit</th>
                  <th className="px-4 py-3">Catégorie</th>
                  <th className="px-4 py-3">Prix</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3">Variantes</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Créé le</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((p) => {
                  const busy = busyId === p.id;
                  const badge = STATUS_BADGE[p.status];
                  return (
                    <tr key={p.id} className="border-t align-middle">
                      <td className="px-4 py-3">
                        <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-md border bg-placeholder">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                          ) : (
                            <ImageIcon className="h-4 w-4 text-muted-foreground" aria-hidden />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {p.name_fr}
                        {p.is_featured && <span className="ms-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">Mis en avant</span>}
                      </td>
                      <td className="px-4 py-3">{p.category_id ? (categoryName.get(p.category_id) ?? "—") : "—"}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatPrice(p)}
                        {p.original_price !== null && p.original_price > p.price && (
                          <s className="ms-2 text-xs text-muted-foreground">{p.original_price}</s>
                        )}
                      </td>
                      <td className="px-4 py-3"><span className={"rounded px-2 py-0.5 text-xs " + badge.cls}>{badge.label}</span></td>
                      <td className="px-4 py-3">{p.variantCount}</td>
                      <td className="px-4 py-3 text-muted-foreground">—</td>
                      <td className="px-4 py-3 whitespace-nowrap">{new Date(p.created_at).toLocaleDateString("fr-FR")}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Link to="/admin/products/$productId" params={{ productId: p.id }} className={actionBtn}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden /> Modifier
                          </Link>
                          {p.status === "published" && (
                            <Link to="/product/$slug" params={{ slug: p.id }} target="_blank" rel="noreferrer" className={actionBtn}>Aperçu</Link>
                          )}
                          <button type="button" className={actionBtn} disabled={busy} onClick={() => togglePublish(p)}>
                            {p.status === "published" ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                            {p.status === "published" ? "Dépublier" : "Publier"}
                          </button>
                          <button type="button" className={actionBtn} disabled={busy}
                            onClick={() => void act(p.id, () => duplicateProduct(p.id), "Produit dupliqué (brouillon).")}>
                            <Copy className="h-3.5 w-3.5" aria-hidden /> Dupliquer
                          </button>
                          <button type="button" className={actionBtn + " text-destructive"} disabled={busy} onClick={() => onDelete(p)}>
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Supprimer
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data.total > 0 && (
          <nav aria-label="Pagination" className="mt-6 flex items-center justify-between text-sm">
            <p className="text-muted-foreground">{data.total} produit{data.total > 1 ? "s" : ""}</p>
            <div className="flex items-center gap-2">
              <button type="button" className={actionBtn} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} aria-label="Page précédente">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <span aria-live="polite">Page {Math.min(page, lastPage)} / {lastPage}</span>
              <button type="button" className={actionBtn} disabled={page >= lastPage || loading} onClick={() => setPage((p) => p + 1)} aria-label="Page suivante">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </nav>
        )}
      </main>
    </div>
  );
}