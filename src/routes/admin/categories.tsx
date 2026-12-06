import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import type { CategoryRow } from "@/integrations/supabase/db-types";
import {
  MAX_IMAGE_BYTES,
  countProductsByCategory,
  createCategory,
  deleteCategory,
  listCategories,
  publicImageUrl,
  reassignCategory,
  removeStorageObject,
  reorderCategories,
  setCategoryActive,
  updateCategory,
  uploadCategoryImage,
  type CategoryInput,
} from "@/integrations/supabase/categories-admin";

export const Route = createFileRoute("/admin/categories")({
  head: () => ({ meta: [{ title: "Catégories | FAMELIO SHOP Admin" }, { name: "robots", content: "noindex" }] }),
  component: AdminCategoriesPage,
});

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");
const inputCls = "h-10 w-full rounded-md border border-input bg-card px-3 text-sm";
const labelCls = "mb-1.5 block text-sm font-medium";
const iconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground transition hover:bg-accent disabled:pointer-events-none disabled:opacity-40";
const actionBtn =
  "inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm transition hover:bg-accent disabled:pointer-events-none disabled:opacity-50";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border bg-card p-6 shadow-soft">
        <h2 id={titleId} className="text-2xl">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Thumb({ c }: { c: CategoryRow }) {
  const url = c.image_path ? publicImageUrl(c.image_path) : null;
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-placeholder text-2xl">
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : c.emoji ? (
        <span aria-hidden>{c.emoji}</span>
      ) : (
        <ImageIcon className="h-5 w-5 text-muted-foreground" aria-hidden />
      )}
    </div>
  );
}

function CategoryEditor({ initial, onClose }: { initial: CategoryRow | null; onClose: () => void }) {
  const uid = useId();
  const [savedId, setSavedId] = useState<string | null>(initial?.id ?? null);
  const [nameFr, setNameFr] = useState(initial?.name_fr ?? "");
  const [nameIt, setNameIt] = useState(initial?.name_it ?? "");
  const [nameAr, setNameAr] = useState(initial?.name_ar ?? "");
  const [emoji, setEmoji] = useState(initial?.emoji ?? "");
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [showOnHome, setShowOnHome] = useState(initial?.show_on_home ?? true);
  const [imagePath, setImagePath] = useState<string | null>(initial?.image_path ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shownImage = removeImage ? null : (preview ?? (imagePath ? publicImageUrl(imagePath) : null));

  const onPickFile = (f: File | null) => {
    setFormError(null);
    if (f && f.size > MAX_IMAGE_BYTES) {
      setFormError("Image trop lourde (5 Mo maximum).");
      return;
    }
    setFile(f);
    if (f) setRemoveImage(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const values: CategoryInput = { nameFr, nameIt, nameAr, emoji, isActive, showOnHome };
      let id = savedId;
      if (id) {
        await updateCategory(id, values);
      } else {
        const created = await createCategory(values);
        id = created.id;
        setSavedId(id);
      }
      if (file) {
        const path = await uploadCategoryImage(id, file);
        await updateCategory(id, { imagePath: path });
        const old = imagePath;
        setImagePath(path);
        setFile(null);
        if (old) await removeStorageObject(old);
      } else if (removeImage && imagePath) {
        await updateCategory(id, { imagePath: null });
        await removeStorageObject(imagePath);
        setImagePath(null);
      }
      onClose();
    } catch (err) {
      setFormError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={initial ? "Modifier la catégorie" : "Nouvelle catégorie"} onClose={onClose}>
      <form onSubmit={submit} className="mt-5 space-y-4">
        {formError && (
          <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{formError}</div>
        )}
        <div>
          <label htmlFor={`${uid}-fr`} className={labelCls}>Nom en français *</label>
          <input id={`${uid}-fr`} className={inputCls} value={nameFr} onChange={(e) => setNameFr(e.target.value)} maxLength={80} required />
        </div>
        <div>
          <label htmlFor={`${uid}-it`} className={labelCls}>Nom en italien</label>
          <input id={`${uid}-it`} className={inputCls} value={nameIt} onChange={(e) => setNameIt(e.target.value)} maxLength={80} />
        </div>
        <div>
          <label htmlFor={`${uid}-ar`} className={labelCls}>Nom en arabe</label>
          <input id={`${uid}-ar`} className={inputCls} dir="rtl" value={nameAr} onChange={(e) => setNameAr(e.target.value)} maxLength={80} />
        </div>
        <div>
          <label htmlFor={`${uid}-emoji`} className={labelCls}>Emoji (si aucune image)</label>
          <input id={`${uid}-emoji`} className={inputCls + " w-28"} value={emoji} onChange={(e) => setEmoji(e.target.value)} />
        </div>
        <div>
          <p className={labelCls}>Image (JPEG, PNG ou WebP, 5 Mo max.)</p>
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-placeholder">
              {shownImage ? <img src={shownImage} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-muted-foreground" aria-hidden />}
            </div>
            <div className="space-y-2">
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choisir une image" className="block text-sm"
                onChange={(e) => onPickFile(e.target.files?.[0] ?? null)} />
              {(imagePath || file) && !removeImage && (
                <button type="button" className="text-sm text-destructive underline underline-offset-4"
                  onClick={() => { setFile(null); setRemoveImage(true); }}>Retirer l'image</button>
              )}
            </div>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Visible sur la boutique (décocher pour masquer la catégorie et ses produits)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={showOnHome} onChange={(e) => setShowOnHome(e.target.checked)} />
          Afficher sur la page d'accueil
        </label>
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className={actionBtn}>Annuler</button>
          <button type="submit" disabled={saving} className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60">
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ReassignDialog({
  category, others, count, busy, onCancel, onReassignDelete, onHide,
}: {
  category: CategoryRow; others: CategoryRow[]; count: number; busy: boolean;
  onCancel: () => void; onReassignDelete: (toId: string) => void; onHide: () => void;
}) {
  const uid = useId();
  const [target, setTarget] = useState(others[0]?.id ?? "");
  return (
    <Modal title={`Supprimer « ${category.name_fr} »`} onClose={onCancel}>
      <p className="mt-3 text-sm text-muted-foreground">
        Cette catégorie contient {count} produit{count > 1 ? "s" : ""}. Réaffectez-les à une autre catégorie avant de la supprimer, ou masquez-la simplement (rien n'est perdu).
      </p>
      {others.length > 0 && (
        <div className="mt-4">
          <label htmlFor={`${uid}-target`} className={labelCls}>Réaffecter les produits à</label>
          <select id={`${uid}-target`} className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}>
            {others.map((o) => <option key={o.id} value={o.id}>{o.name_fr}{o.is_active ? "" : " (masquée)"}</option>)}
          </select>
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onCancel} disabled={busy} className={actionBtn}>Annuler</button>
        <button type="button" onClick={onHide} disabled={busy} className={actionBtn}>Masquer plutôt</button>
        <button type="button" disabled={busy || !target} onClick={() => onReassignDelete(target)}
          className="inline-flex h-9 items-center rounded-md bg-destructive px-4 text-sm font-medium text-destructive-foreground disabled:opacity-50">
          Réaffecter et supprimer
        </button>
      </div>
    </Modal>
  );
}

function AdminCategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<CategoryRow | "new" | null>(null);
  const [reassigning, setReassigning] = useState<CategoryRow | null>(null);
  const busy = busyId !== null;

  const load = useCallback(async (silent: boolean) => {
    if (!silent) setLoading(true);
    try {
      const [r, c] = await Promise.all([listCategories(), countProductsByCategory()]);
      setRows(r);
      setCounts(c);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(false); }, [load]);

  const closeEditor = useCallback(() => { setEditing(null); void load(true); }, [load]);

  const run = async (id: string, fn: () => Promise<void>, okMsg?: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (okMsg) setNotice(okMsg);
      await load(true);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  const move = (index: number, dir: -1 | 1) => {
    const a = rows[index];
    const b = rows[index + dir];
    if (!a || !b) return;
    const ids = rows.map((r) => r.id);
    ids[index] = b.id;
    ids[index + dir] = a.id;
    void run(a.id, () => reorderCategories(ids));
  };

  const toggleActive = (c: CategoryRow) =>
    void run(c.id, () => setCategoryActive(c.id, !c.is_active), c.is_active ? "Catégorie masquée." : "Catégorie réactivée.");

  const onDelete = (c: CategoryRow) => {
    if ((counts[c.id] ?? 0) > 0) { setReassigning(c); return; }
    if (!window.confirm(`Supprimer définitivement la catégorie « ${c.name_fr} » ?`)) return;
    void run(c.id, async () => {
      await deleteCategory(c.id);
      if (c.image_path) await removeStorageObject(c.image_path);
    }, "Catégorie supprimée.");
  };

  return (
    <div className="min-h-screen bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4">
        <div>
          <h1 className="text-xl font-display">Catégories</h1>
          <Link to="/admin" className="text-xs text-muted-foreground underline underline-offset-4">Tableau de bord</Link>
        </div>
        <button type="button" onClick={() => setEditing("new")}
          className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
          <Plus className="h-4 w-4" aria-hidden /> Ajouter une catégorie
        </button>
      </header>
      <main className="container-page max-w-3xl py-8">
        <p className="mb-6 text-sm text-muted-foreground">
          Une catégorie masquée disparaît de la boutique publique (accueil et filtres), ainsi que ses produits. Rien n'est supprimé : réactivez-la pour tout rétablir.
        </p>
        {error && <div role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded-md border bg-card p-3 text-sm">{notice}</div>}

        {loading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune catégorie.</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((c, i) => {
              const n = counts[c.id] ?? 0;
              const translations = [c.name_it, c.name_ar].filter(Boolean).join(" · ");
              return (
                <li key={c.id} className={"flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4" + (c.is_active ? "" : " opacity-70")}>
                  <div className="flex flex-col gap-1">
                    <button type="button" className={iconBtn} aria-label={`Monter ${c.name_fr}`} disabled={busy || i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp className="h-4 w-4" aria-hidden />
                    </button>
                    <button type="button" className={iconBtn} aria-label={`Descendre ${c.name_fr}`} disabled={busy || i === rows.length - 1} onClick={() => move(i, 1)}>
                      <ArrowDown className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  <Thumb c={c} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.name_fr}</p>
                    <p className="text-xs text-muted-foreground">{translations || "Traductions non renseignées"}</p>
                    <p className="mt-1 flex flex-wrap gap-2 text-xs">
                      <span className={"rounded px-2 py-0.5 " + (c.is_active ? "bg-success/15 text-success" : "bg-muted text-muted-foreground")}>
                        {c.is_active ? "Visible" : "Masquée"}
                      </span>
                      {c.show_on_home && <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground">Accueil</span>}
                      <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground">{n} produit{n > 1 ? "s" : ""}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={actionBtn} disabled={busy} onClick={() => setEditing(c)}>
                      <Pencil className="h-4 w-4" aria-hidden /> Modifier
                    </button>
                    <button type="button" className={actionBtn} disabled={busy} onClick={() => toggleActive(c)}>
                      {c.is_active ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                      {c.is_active ? "Masquer" : "Réactiver"}
                    </button>
                    <button type="button" className={actionBtn + " text-destructive"} disabled={busy} onClick={() => onDelete(c)}>
                      <Trash2 className="h-4 w-4" aria-hidden /> Supprimer
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {editing && <CategoryEditor initial={editing === "new" ? null : editing} onClose={closeEditor} />}
      {reassigning && (
        <ReassignDialog
          category={reassigning}
          others={rows.filter((r) => r.id !== reassigning.id)}
          count={counts[reassigning.id] ?? 0}
          busy={busy}
          onCancel={() => setReassigning(null)}
          onHide={() => { const c = reassigning; setReassigning(null); void run(c.id, () => setCategoryActive(c.id, false), "Catégorie masquée."); }}
          onReassignDelete={(toId) => {
            const c = reassigning;
            setReassigning(null);
            void run(c.id, async () => {
              await reassignCategory(c.id, toId);
              await deleteCategory(c.id);
              if (c.image_path) await removeStorageObject(c.image_path);
            }, "Produits réaffectés, catégorie supprimée.");
          }}
        />
      )}
    </div>
  );
}