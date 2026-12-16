import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  EMPTY_PRODUCT,
  createProduct,
  getProduct,
  listCategoryOptions,
  updateProduct,
  type CategoryOption,
  type ProductFormValues,
  type ProductStatus,
} from "@/integrations/supabase/products-admin";
import { ProductImages } from "./ProductImages";
import { fillTranslations } from "@/lib/translate";
import { deliveryWindow, formatDeliveryWindow } from "@/lib/shop";
import { PricesPanel } from "./PricesPanel";
import { ProductOptions } from "./ProductOptions";
import { StockPanel } from "./StockPanel";
import { SheinImport } from "./SheinImport";

const TABS = [
  { id: "general", label: "Informations générales" },
  { id: "images", label: "Images du produit" },
  { id: "prices", label: "Prix et marchés" },
  { id: "options", label: "Options et variantes" },
  { id: "stock", label: "Stock" },
  { id: "publication", label: "Publication" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const inputCls = "h-10 w-full rounded-md border border-input bg-card px-3 text-sm";
const areaCls = "min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm";
const labelCls = "mb-1.5 block text-sm font-medium";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");

const STATUS_LABELS: Record<ProductStatus, { title: string; help: string }> = {
  draft: { title: "Brouillon", help: "Non visible pour les clients." },
  published: { title: "Publié", help: "Visible dans la boutique si sa catégorie est visible." },
  hidden: { title: "Masqué", help: "Retiré de la boutique, conservé dans l'administration." },
};

function Upcoming({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed bg-card p-6 text-sm">
      <p className="font-medium">{title}</p>
      <div className="mt-2 text-muted-foreground">{children}</div>
    </div>
  );
}

export function ProductForm({ productId }: { productId?: string | undefined }) {
  const uid = useId();
  const navigate = useNavigate();
  const [values, setValues] = useState<ProductFormValues>(EMPTY_PRODUCT);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [tab, setTab] = useState<TabId>("general");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const editing = Boolean(productId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cats, product] = await Promise.all([
          listCategoryOptions(),
          productId ? getProduct(productId) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setCategories(cats);
        if (product) setValues(product);
      } catch (e) {
        if (!cancelled) setError(errMsg(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [productId]);

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const [translating, setTranslating] = useState(false);
  const autoTranslate = async () => {
    setTranslating(true);
    setError(null);
    setNotice(null);
    try {
      const name = await fillTranslations({ fr: values.nameFr, en: values.nameEn, ar: values.nameAr, it: values.nameIt });
      if (!name.fr.trim()) throw new Error("Écrivez d'abord le nom dans une langue.");
      const desc = await fillTranslations({
        fr: values.descriptionFr, en: values.descriptionEn, ar: values.descriptionAr, it: values.descriptionIt,
      });
      setValues({
        ...values,
        nameFr: name.fr, nameEn: name.en, nameAr: name.ar, nameIt: name.it,
        descriptionFr: desc.fr, descriptionEn: desc.en, descriptionAr: desc.ar, descriptionIt: desc.it,
      });
      setNotice("Traductions ajoutées : vérifiez-les puis cliquez sur Enregistrer.");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setTranslating(false);
    }
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + TABS.length) % TABS.length;
    else return;
    e.preventDefault();
    const next = TABS[n];
    if (next) {
      setTab(next.id);
      document.getElementById(`${uid}-tab-${next.id}`)?.focus();
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (productId) {
        await updateProduct(productId, values);
        setNotice("Produit enregistré.");
      } else {
        const id = await createProduct(values);
        await navigate({ to: "/admin/products/$productId", params: { productId: id } });
      }
    } catch (err) {
      const message = errMsg(err);
      setError(message);
      if (/nom en français|catégorie est requise|origine du produit/i.test(message)) setTab("general");
      else if (/prix/i.test(message)) setTab("prices");
    } finally {
      setSaving(false);
    }
  };

  const estimateWindow = deliveryWindow(
    values.shipDate || undefined,
    values.deliveryDaysMin.trim() === "" ? undefined : Number(values.deliveryDaysMin),
    values.deliveryDaysMax.trim() === "" ? undefined : Number(values.deliveryDaysMax),
  );
  const estimate = estimateWindow ? formatDeliveryWindow(estimateWindow, "fr") : "";

  return (
    <div className="min-h-screen bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4">
        <div>
          <h1 className="text-xl font-display">{editing ? "Modifier le produit" : "Ajouter un produit"}</h1>
          <Link to="/admin/products" className="text-xs text-muted-foreground underline underline-offset-4">Retour à la liste</Link>
        </div>
        {editing && values.status === "published" && productId && (
          <Link to="/product/$slug" params={{ slug: productId }} target="_blank" rel="noreferrer"
            className="text-sm underline underline-offset-4">Voir sur la boutique</Link>
        )}
      </header>

      <main className="container-page max-w-3xl py-8">
        {loading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <form onSubmit={submit} noValidate>
            <div role="tablist" aria-label="Sections du produit" className="mb-6 flex flex-wrap gap-1 border-b">
              {TABS.map((t, i) => (
                <button key={t.id} type="button" role="tab" id={`${uid}-tab-${t.id}`}
                  aria-selected={tab === t.id} aria-controls={`${uid}-panel`} tabIndex={tab === t.id ? 0 : -1}
                  onClick={() => setTab(t.id)} onKeyDown={(e) => onTabKey(e, i)}
                  className={"-mb-px border-b-2 px-3 py-2 text-sm transition " +
                    (tab === t.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                  {t.label}
                </button>
              ))}
            </div>

            {error && <div role="alert" className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
            {notice && <div role="status" className="mb-4 rounded-md border bg-card p-3 text-sm">{notice}</div>}

            <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} className="space-y-6">
              {tab === "general" && (
                <>
                  <fieldset className="space-y-3">
                    <legend className="mb-2 text-sm font-semibold">Nom du produit</legend>
                    <button type="button" onClick={() => void autoTranslate()} disabled={translating}
                      className="inline-flex h-9 items-center rounded-md border bg-card px-3 text-xs transition hover:bg-accent disabled:opacity-50">
                      {translating ? "Traduction…" : "Traduire le nom et la description"}
                    </button>
                    <div>
                      <label htmlFor={`${uid}-nfr`} className={labelCls}>Français *</label>
                      <input id={`${uid}-nfr`} className={inputCls} value={values.nameFr} maxLength={200} onChange={(e) => set("nameFr", e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-nen`} className={labelCls}>Anglais</label>
                      <input id={`${uid}-nen`} className={inputCls} value={values.nameEn} maxLength={200} onChange={(e) => set("nameEn", e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-nit`} className={labelCls}>Italien</label>
                      <input id={`${uid}-nit`} className={inputCls} value={values.nameIt} maxLength={200} onChange={(e) => set("nameIt", e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-nar`} className={labelCls}>Arabe</label>
                      <input id={`${uid}-nar`} className={inputCls} dir="rtl" value={values.nameAr} maxLength={200} onChange={(e) => set("nameAr", e.target.value)} />
                    </div>
                  </fieldset>
                  <fieldset className="space-y-3">
                    <legend className="mb-2 text-sm font-semibold">Description</legend>
                    <div>
                      <label htmlFor={`${uid}-dfr`} className={labelCls}>Français</label>
                      <textarea id={`${uid}-dfr`} className={areaCls} value={values.descriptionFr} onChange={(e) => set("descriptionFr", e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-den`} className={labelCls}>Anglais</label>
                      <textarea id={`${uid}-den`} className={areaCls} value={values.descriptionEn} onChange={(e) => set("descriptionEn", e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-dit`} className={labelCls}>Italien</label>
                      <textarea id={`${uid}-dit`} className={areaCls} value={values.descriptionIt} onChange={(e) => set("descriptionIt", e.target.value)} />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-dar`} className={labelCls}>Arabe</label>
                      <textarea id={`${uid}-dar`} className={areaCls} dir="rtl" value={values.descriptionAr} onChange={(e) => set("descriptionAr", e.target.value)} />
                    </div>
                  </fieldset>
                  <div>
                    <label htmlFor={`${uid}-cat`} className={labelCls}>Catégorie *</label>
                    <select id={`${uid}-cat`} className={inputCls} value={values.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                      <option value="">Choisir une catégorie…</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name_fr}{c.is_active ? "" : " (masquée)"}</option>)}
                    </select>
                    {categories.find((c) => c.id === values.categoryId && !c.is_active) && (
                      <p className="mt-1.5 text-xs text-muted-foreground">Cette catégorie est masquée : le produit n'est pas visible publiquement tant qu'elle l'est.</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor={`${uid}-origin`} className={labelCls}>Origine du produit *</label>
                    <select id={`${uid}-origin`} className={inputCls} value={values.origin}
                      onChange={(e) => set("origin", e.target.value as ProductFormValues["origin"])}>
                      <option value="">Choisir l'origine…</option>
                      <option value="tunisia">Tunisie</option>
                      <option value="italy">Italie</option>
                    </select>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      L'origine n'affecte ni le prix ni la livraison : tous les produits sont vendus et livrés en Tunisie.
                    </p>
                  </div>
                {values.origin === "italy" && (
                  <fieldset className="space-y-3 rounded-lg border bg-card p-4">
                    <legend className="px-1 text-sm font-semibold">Produit d'Italie (SHEIN)</legend>
                    <div>
                      <label htmlFor={uid + "-src"} className={labelCls}>Lien SHEIN</label>
                      <input id={uid + "-src"} type="url" className={inputCls} placeholder="https://it.shein.com/…" maxLength={500}
                        value={values.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} />
                      <p className="mt-1.5 text-xs text-muted-foreground">Visible uniquement dans l'administration. Le prix SHEIN se saisit dans l'onglet Prix et marchés.</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label htmlFor={uid + "-ship"} className={labelCls}>Date d'envoi vers la Tunisie</label>
                        <input id={uid + "-ship"} type="date" className={inputCls} value={values.shipDate} onChange={(e) => set("shipDate", e.target.value)} />
                      </div>
                      <div>
                        <label htmlFor={uid + "-dmin"} className={labelCls}>Délai min (jours)</label>
                        <input id={uid + "-dmin"} inputMode="numeric" className={inputCls} value={values.deliveryDaysMin} onChange={(e) => set("deliveryDaysMin", e.target.value)} />
                      </div>
                      <div>
                        <label htmlFor={uid + "-dmax"} className={labelCls}>Délai max (jours)</label>
                        <input id={uid + "-dmax"} inputMode="numeric" className={inputCls} value={values.deliveryDaysMax} onChange={(e) => set("deliveryDaysMax", e.target.value)} />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Les jours comptent à partir de la date d'envoi (ou d'aujourd'hui si elle est passée). Livraison estimée affichée au client : <strong>{estimate || "—"}</strong>
                    </p>
                    <SheinImport
                      productId={productId}
                      url={values.sourceUrl}
                      onDelivery={(min, max) =>
                        setValues((v) => ({ ...v, deliveryDaysMin: String(min), deliveryDaysMax: String(max) }))
                      }
                    />
                  </fieldset>
                )}
                </>
              )}

              {tab === "images" && <ProductImages productId={productId} />}

              {tab === "prices" && (
                <>
                  {productId ? <PricesPanel productId={productId} isItaly={values.origin === "italy"} /> : (<><Upcoming title="Prix en dinars tunisiens (TND)">
                    Un seul prix en TND pour toute la boutique. Après l'enregistrement du produit, l'onglet Prix permet de définir la promotion (dates et libellés FR/IT/AR).
                  </Upcoming>
                  <fieldset className="space-y-3 rounded-lg border bg-card p-4">
                    <legend className="px-1 text-sm font-semibold">Prix provisoire</legend>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`${uid}-price`} className={labelCls}>Prix</label>
                        <input id={`${uid}-price`} inputMode="decimal" className={inputCls} value={values.price} onChange={(e) => set("price", e.target.value)} />
                      </div>
                      <div>
                        <label htmlFor={`${uid}-orig`} className={labelCls}>Prix barré (optionnel)</label>
                        <input id={`${uid}-orig`} inputMode="decimal" className={inputCls} value={values.originalPrice} onChange={(e) => set("originalPrice", e.target.value)} />
                      </div>
                    </div>
                  </fieldset></>)}
                </>
              )}

              {tab === "options" && <ProductOptions productId={productId} />}

              {tab === "stock" && <StockPanel productId={productId} />}

              {tab === "publication" && (
                <>
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-semibold">Statut</legend>
                    {(Object.keys(STATUS_LABELS) as ProductStatus[]).map((s) => (
                      <label key={s} className="flex items-start gap-3 rounded-md border bg-card p-3 text-sm">
                        <input type="radio" name={`${uid}-status`} className="mt-1" checked={values.status === s} onChange={() => set("status", s)} />
                        <span>
                          <span className="block font-medium">{STATUS_LABELS[s].title}</span>
                          <span className="text-muted-foreground">{STATUS_LABELS[s].help}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="h-4 w-4" checked={values.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} />
                    Produit mis en avant
                  </label>
                </>
              )}
            </div>

            <div className="mt-8 flex items-center justify-end gap-3 border-t pt-4">
              <Link to="/admin/products" className="inline-flex h-10 items-center rounded-md border px-4 text-sm hover:bg-accent">Annuler</Link>
              <button type="submit" disabled={saving}
                className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60">
                {saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer le produit"}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}