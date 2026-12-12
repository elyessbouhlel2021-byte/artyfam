import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeft, ArrowRight, Star, Trash2, Upload } from "lucide-react";
import {
  ALLOWED_TYPES,
  deleteImage,
  listImages,
  moveImage,
  setImageColor,
  setPrimaryImage,
  uploadImage,

  uploadImageToDrive,
  type ProductImage,
} from "@/integrations/supabase/product-images-admin";
import { loadOptions } from "@/integrations/supabase/product-options-admin";
import { compressImage } from "@/lib/compress-image";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");
const iconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-md border bg-card transition hover:bg-accent disabled:pointer-events-none disabled:opacity-50";

export function ProductImages({ productId }: { productId?: string | undefined }) {
  const [images, setImages] = useState<ProductImage[]>([]);
  const [loading, setLoading] = useState(Boolean(productId));
  const [busy, setBusy] = useState(false);
  
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [colors, setColors] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    loadOptions(productId)
      .then((d) => {
        if (cancelled) return;
        setColors(d.groups.filter((g) => g.kind === "color").flatMap((g) => g.values.map((v) => ({ id: v.id, name: v.value_fr }))));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [productId]);

  useEffect(() => {
    let cancelled = false;
    if (productId) {
      setLoading(true);
      listImages(productId)
        .then((r) => { if (!cancelled) setImages(r); })
        .catch((e) => { if (!cancelled) setError(errMsg(e)); })
        .finally(() => { if (!cancelled) setLoading(false); });
    } else {
      setLoading(false);
    }
    return () => { cancelled = true; };
  }, [productId]);

  const reload = async () => {
    if (!productId) return;
    try { setImages(await listImages(productId)); } catch (e) { setError(errMsg(e)); }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(errMsg(e)); }
    await reload();
    setBusy(false);
  };

  

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!productId || files.length === 0) return;
    void run(async () => {
      const problems: string[] = [];
      for (const f of files) {
        try {
          await uploadImageToDrive(productId, f.size > 9 * 1024 * 1024 ? await compressImage(f) : f);
        } catch (driveErr) {
          try {
            await uploadImage(productId, await compressImage(f));
            problems.push(`${errMsg(driveErr)} L'image a \u00e9t\u00e9 enregistr\u00e9e dans Supabase \u00e0 la place.`);
          } catch (err) {
            problems.push(`${errMsg(driveErr)} | ${errMsg(err)}`);
          }
        }
      }
      if (problems.length) throw new Error(problems.join(" "));
    });
  };

  if (!productId) {
    return (
      <div className="rounded-lg border border-dashed bg-card p-6 text-sm">
        <p className="font-medium">Images du produit</p>
        <p className="mt-2 text-muted-foreground">Enregistrez d'abord le produit pour ajouter des images.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">JPEG, PNG ou WebP. Les images sont enregistr&eacute;es sur Google Drive. La première image est la principale.</p>
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-md border bg-card px-4 text-sm hover:bg-accent disabled:opacity-60">
          <Upload className="h-4 w-4" aria-hidden /> {busy ? "Traitement…" : "Ajouter des images"}
        </button>
        <input ref={inputRef} type="file" multiple accept={ALLOWED_TYPES.join(",")} className="sr-only" tabIndex={-1} onChange={onPick} />
      </div>

      

      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}

      {loading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : images.length === 0 ? (
        <p className="rounded-lg border border-dashed bg-card p-6 text-sm text-muted-foreground">Aucune image pour ce produit.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((img, i) => (
            <li key={img.id} className="overflow-hidden rounded-lg border bg-card">
              <div className="relative aspect-square bg-placeholder">
                <img src={img.url} alt={`Image ${i + 1} du produit`} loading="lazy" className="h-full w-full object-cover" />
                {img.is_primary && (
                  <span className="absolute start-2 top-2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">Principale</span>
                )}
              </div>
              {colors.length > 0 && (
                <div className="px-2 pt-2">
                  <select aria-label="Couleur de l'image" className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs"
                    value={img.option_value_id ?? ""} disabled={busy}
                    onChange={(e) => void run(() => setImageColor(img.id, e.target.value || null))}>
                    <option value="">Toutes les couleurs</option>
                    {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              )}
              <div className="flex items-center justify-between gap-1 p-2">
                <div className="flex gap-1">
                  <button type="button" className={iconBtn} disabled={busy || i === 0} aria-label="Déplacer avant"
                    onClick={() => void run(() => moveImage(productId, img.id, -1))}>
                    <ArrowLeft className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" className={iconBtn} disabled={busy || i === images.length - 1} aria-label="Déplacer après"
                    onClick={() => void run(() => moveImage(productId, img.id, 1))}>
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <div className="flex gap-1">
                  <button type="button" className={iconBtn} disabled={busy || img.is_primary} aria-label="Définir comme image principale"
                    onClick={() => void run(() => setPrimaryImage(productId, img.id))}>
                    <Star className="h-4 w-4" aria-hidden />
                  </button>
                  <button type="button" className={iconBtn + " text-destructive"} disabled={busy} aria-label="Supprimer l'image"
                    onClick={() => {
                      if (!window.confirm("Supprimer cette image ?")) return;
                      void run(() => deleteImage(productId, img));
                    }}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}