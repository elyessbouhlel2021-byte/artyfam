import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { fillTranslations, T_LANGS } from "@/lib/translate";
import {
  addGroup,
  addValue,
  countCombinations,
  deleteGroup,
  deleteValue,
  deleteVariants,
  generateVariants,
  loadOptions,
  moveValue,
  setVariantActive,
  setVariantSku,
  updateGroupField,
  updateValueField,
  variantLabel,
  type OptionKind,
  type OptionsData,
} from "@/integrations/supabase/product-options-admin";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Erreur inconnue.");
const inputCls = "h-10 w-full rounded-md border border-input bg-card px-3 text-sm";
const smallInput = "h-9 rounded-md border border-input bg-card px-2 text-sm";
const actionBtn =
  "inline-flex h-9 items-center gap-1 rounded-md border bg-card px-3 text-xs transition hover:bg-accent disabled:pointer-events-none disabled:opacity-50";
const iconBtn =
  "inline-flex h-9 w-9 items-center justify-center rounded-md border bg-card transition hover:bg-accent disabled:pointer-events-none disabled:opacity-50";

// These inputs live inside the product <form>: Enter must never submit the product.
const noEnterSubmit = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key === "Enter") {
    e.preventDefault();
    e.currentTarget.blur();
  }
};

function BlurInput(props: {
  value: string;
  onCommit: (v: string) => void;
  label: string;
  required?: boolean;
  dir?: "rtl";
  className?: string;
}) {
  const { value, onCommit, label, required, dir, className } = props;
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  return (
    <input aria-label={label} placeholder={label} dir={dir} maxLength={60} className={className ?? inputCls} value={v}
      onChange={(e) => setV(e.target.value)} onKeyDown={noEnterSubmit}
      onBlur={() => {
        if (required && v.trim() === "") { setV(value); return; }
        if (v.trim() !== value.trim()) onCommit(v);
      }} />
  );
}

function HexInput({ value, disabled, onCommit }: { value: string; disabled: boolean; onCommit: (hex: string) => void }) {
  const [v, setV] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { setV(value); }, [value]);
  useEffect(() => () => { clearTimeout(timer.current); }, []);
  return (
    <input type="color" aria-label="Couleur" value={v} disabled={disabled}
      className="h-9 w-12 cursor-pointer rounded border bg-card p-1"
      onChange={(e) => {
        const next = e.target.value;
        setV(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => onCommit(next), 500);
      }} />
  );
}

function AddValue({ kind, disabled, onAdd }: { kind: OptionKind; disabled: boolean; onAdd: (fr: string, hex: string | null) => void }) {
  const [fr, setFr] = useState("");
  const [hex, setHex] = useState("#000000");
  const submit = () => {
    if (!fr.trim()) return;
    onAdd(fr, kind === "color" ? hex : null);
    setFr("");
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {kind === "color" && (
        <input type="color" aria-label="Couleur de la nouvelle valeur" value={hex}
          onChange={(e) => setHex(e.target.value)} className="h-9 w-12 cursor-pointer rounded border bg-card p-1" />
      )}
      <input aria-label="Nouvelle valeur (français)" placeholder={kind === "color" ? "Nouvelle couleur (FR)" : "Nouvelle valeur (FR)"}
        maxLength={60} value={fr} className={smallInput + " w-56"} onChange={(e) => setFr(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />
      <button type="button" className={actionBtn} disabled={disabled || !fr.trim()} onClick={submit}>
        <Plus className="h-3.5 w-3.5" aria-hidden /> Ajouter la valeur
      </button>
    </div>
  );
}

async function translateOptions(groups: OptionsData["groups"]): Promise<number> {
  let n = 0;
  for (const g of groups) {
    const name = { fr: g.name_fr, en: g.name_en, ar: g.name_ar, it: g.name_it };
    const names = await fillTranslations(name);
    for (const l of T_LANGS) {
      if (!name[l].trim() && names[l]) { await updateGroupField(g.id, `name_${l}`, names[l]); n++; }
    }
    for (const v of g.values) {
      const value = { fr: v.value_fr, en: v.value_en, ar: v.value_ar, it: v.value_it };
      const values = await fillTranslations(value);
      for (const l of T_LANGS) {
        if (!value[l].trim() && values[l]) { await updateValueField(v.id, `value_${l}`, values[l]); n++; }
      }
    }
  }
  return n;
}

export function ProductOptions({ productId }: { productId?: string | undefined }) {
  const [data, setData] = useState<OptionsData | null>(null);
  const [loading, setLoading] = useState(Boolean(productId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [groupName, setGroupName] = useState("");
  const [groupKind, setGroupKind] = useState<OptionKind>("text");

  useEffect(() => {
    let cancelled = false;
    if (productId) {
      loadOptions(productId)
        .then((d) => { if (!cancelled) setData(d); })
        .catch((e) => { if (!cancelled) setError(errMsg(e)); })
        .finally(() => { if (!cancelled) setLoading(false); });
    } else {
      setLoading(false);
    }
    return () => { cancelled = true; };
  }, [productId, reloadKey]);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (ok) setNotice(ok);
    } catch (e) {
      setError(errMsg(e));
    }
    setReloadKey((k) => k + 1);
    setBusy(false);
  };

  if (!productId) {
    return (
      <div className="rounded-lg border border-dashed bg-card p-6 text-sm">
        <p className="font-medium">Options et variantes</p>
        <p className="mt-2 text-muted-foreground">Enregistrez d'abord le produit pour définir ses options.</p>
      </div>
    );
  }
  if (loading) return <p className="text-sm text-muted-foreground">Chargement…</p>;

  const groups = data?.groups ?? [];
  const variants = data?.variants ?? [];
  const combos = countCombinations(groups);
  const nextGroupSort = groups.length ? Math.max(...groups.map((g) => g.sort_order)) + 1 : 0;

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">
        Créez vos groupes d'options librement (Couleur, Taille, Pointure, Contenance, Matière…). Les modifications sont enregistrées
        automatiquement. Un produit sans option aura une seule variante.
      </p>

      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {notice && <div role="status" className="rounded-md border bg-card p-3 text-sm">{notice}</div>}

      <div>
        <button type="button" className={actionBtn} disabled={busy || groups.length === 0}
          onClick={() => void run(async () => {
            const n = await translateOptions(groups);
            setNotice(n === 0 ? "Rien à traduire." : n + " traduction(s) ajoutée(s). Vérifiez-les.");
          })}>
          Traduire (FR / EN / AR / IT)
        </button>
      </div>

      <section className="space-y-4" aria-label="Groupes d'options">
        {groups.map((g) => (
          <fieldset key={g.id} className="space-y-4 rounded-lg border bg-card p-4">
            <legend className="px-1 text-sm font-semibold">{g.name_fr}</legend>
            <div className="grid gap-2 sm:grid-cols-5">
              <BlurInput label="Nom (FR)" required value={g.name_fr} onCommit={(v) => void run(() => updateGroupField(g.id, "name_fr", v))} />
              <BlurInput label="Nom (EN)" value={g.name_en} onCommit={(v) => void run(() => updateGroupField(g.id, "name_en", v))} />
              <BlurInput label="Nom (IT)" value={g.name_it} onCommit={(v) => void run(() => updateGroupField(g.id, "name_it", v))} />
              <BlurInput label="Nom (AR)" dir="rtl" value={g.name_ar} onCommit={(v) => void run(() => updateGroupField(g.id, "name_ar", v))} />
              <select aria-label="Type du groupe" className={inputCls} value={g.kind} disabled={busy}
                onChange={(e) => void run(() => updateGroupField(g.id, "kind", e.target.value))}>
                <option value="text">Texte (taille, matière…)</option>
                <option value="color">Couleur (avec code HEX)</option>
              </select>
            </div>

            <ul className="space-y-2">
              {g.values.map((v, i) => (
                <li key={v.id} className="flex flex-wrap items-center gap-2">
                  {g.kind === "color" && (
                    <HexInput value={v.hex || "#000000"} disabled={busy} onCommit={(hex) => void run(() => updateValueField(v.id, "hex", hex))} />
                  )}
                  <BlurInput label="Valeur (FR)" required value={v.value_fr} className={smallInput + " w-40"}
                    onCommit={(x) => void run(() => updateValueField(v.id, "value_fr", x))} />
                  <BlurInput label="Valeur (EN)" value={v.value_en} className={smallInput + " w-40"}
                    onCommit={(x) => void run(() => updateValueField(v.id, "value_en", x))} />
                  <BlurInput label="Valeur (IT)" value={v.value_it} className={smallInput + " w-40"}
                    onCommit={(x) => void run(() => updateValueField(v.id, "value_it", x))} />
                  <BlurInput label="Valeur (AR)" dir="rtl" value={v.value_ar} className={smallInput + " w-40"}
                    onCommit={(x) => void run(() => updateValueField(v.id, "value_ar", x))} />
                  <button type="button" className={iconBtn} disabled={busy || i === 0} aria-label="Monter la valeur"
                    onClick={() => void run(() => moveValue(g, v.id, -1))}><ArrowUp className="h-4 w-4" aria-hidden /></button>
                  <button type="button" className={iconBtn} disabled={busy || i === g.values.length - 1} aria-label="Descendre la valeur"
                    onClick={() => void run(() => moveValue(g, v.id, 1))}><ArrowDown className="h-4 w-4" aria-hidden /></button>
                  <button type="button" className={iconBtn + " text-destructive"} disabled={busy} aria-label="Supprimer la valeur"
                    onClick={() => {
                      if (!window.confirm(`Supprimer « ${v.value_fr} » et les variantes qui l'utilisent ?`)) return;
                      void run(() => deleteValue(v));
                    }}><Trash2 className="h-4 w-4" aria-hidden /></button>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <AddValue kind={g.kind} disabled={busy} onAdd={(fr, hex) => void run(() => addValue(g, fr, hex))} />
              <button type="button" className={actionBtn + " text-destructive"} disabled={busy}
                onClick={() => {
                  if (!window.confirm(`Supprimer le groupe « ${g.name_fr} » et toutes les variantes ?`)) return;
                  void run(() => deleteGroup(g));
                }}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Supprimer le groupe
              </button>
            </div>
          </fieldset>
        ))}

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed bg-card p-4">
          <input aria-label="Nom du nouveau groupe (français)" placeholder="Nouveau groupe (ex. Couleur, Taille)" maxLength={60}
            value={groupName} className={smallInput + " w-64"} onChange={(e) => setGroupName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (!groupName.trim()) return;
                void run(() => addGroup(productId, groupName, groupKind, nextGroupSort));
                setGroupName("");
              }
            }} />
          <select aria-label="Type du nouveau groupe" className={smallInput} value={groupKind}
            onChange={(e) => setGroupKind(e.target.value === "color" ? "color" : "text")}>
            <option value="text">Texte</option>
            <option value="color">Couleur (HEX)</option>
          </select>
          <button type="button" className={actionBtn} disabled={busy || !groupName.trim()}
            onClick={() => { void run(() => addGroup(productId, groupName, groupKind, nextGroupSort)); setGroupName(""); }}>
            <Plus className="h-3.5 w-3.5" aria-hidden /> Ajouter un groupe
          </button>
        </div>
      </section>

      <section className="space-y-4" aria-label="Variantes">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Variantes ({variants.length})</h3>
            <p className="text-xs text-muted-foreground">
              {groups.length === 0
                ? "Produit sans option : une variante unique sera créée."
                : combos === 0
                  ? "Chaque groupe doit avoir au moins une valeur."
                  : `${combos} combinaison${combos > 1 ? "s" : ""} possible${combos > 1 ? "s" : ""}.`}
            </p>
          </div>
          <button type="button" className={actionBtn} disabled={busy || combos === 0}
            onClick={() => void run(async () => {
              const n = await generateVariants(productId, groups, variants);
              setNotice(n === 0 ? "Toutes les combinaisons existent déjà." : `${n} variante${n > 1 ? "s" : ""} créée${n > 1 ? "s" : ""}.`);
            })}>
            {variants.length ? "Ajouter les combinaisons manquantes" : "Générer les variantes"}
          </button>
        </div>

        {variants.length > 0 && (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Variante</th>
                  <th className="px-4 py-3">Référence (SKU)</th>
                  <th className="px-4 py-3">Active</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => (
                  <tr key={v.id} className="border-t align-middle">
                    <td className="px-4 py-3 font-medium">{variantLabel(v, groups)}</td>
                    <td className="px-4 py-3">
                      <BlurInput label="SKU" value={v.sku} className={smallInput + " w-44"}
                        onCommit={(x) => void run(() => setVariantSku(v.id, x))} />
                    </td>
                    <td className="px-4 py-3">
                      <input type="checkbox" className="h-4 w-4" aria-label="Variante active" checked={v.is_active} disabled={busy}
                        onChange={(e) => void run(() => setVariantActive(v.id, e.target.checked))} />
                    </td>
                    <td className="px-4 py-3">
                      <button type="button" className={iconBtn + " text-destructive"} disabled={busy} aria-label="Supprimer la variante"
                        onClick={() => {
                          if (!window.confirm("Supprimer cette variante ?")) return;
                          void run(() => deleteVariants([v.id]));
                        }}><Trash2 className="h-4 w-4" aria-hidden /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}