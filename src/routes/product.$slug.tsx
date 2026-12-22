import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { fetchProductById } from "@/integrations/supabase/storefront";
import { useStore } from "@/lib/store";
import { seo } from "@/lib/seo";
import { deliveryWindow, formatDeliveryWindow } from "@/lib/shop";
import { ImagePlaceholder } from "@/components/store/bits";
import { PriceTag } from "@/components/store/ProductCard";
import { cn } from "@/lib/utils";
import { ImageZoom } from "@/components/store/ImageZoom";

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ params }) => {
    const product = await fetchProductById(params.slug);
    if (!product) throw notFound();
    return { product };
  },
  head: ({ loaderData }) =>
    loaderData
      ? seo(loaderData.product.name.fr, loaderData.product.description.fr.slice(0, 150))
      : { meta: [{ title: "Produit | FAMELIO SHOP" }, { name: "robots", content: "noindex" }] },
  component: ProductPage,
});

export function QtySelector({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { t } = useStore();
  const b =
    "inline-flex h-11 w-11 items-center justify-center transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";
  return (
    <div className="inline-flex items-center rounded-md border bg-card">
      <button
        type="button"
        className={b}
        aria-label={t.product.decrease}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-10 text-center text-sm font-medium" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={b}
        aria-label={t.product.increase}
        disabled={value >= 99}
        onClick={() => onChange(value + 1)}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function ProductPage() {
  const { product } = Route.useLoaderData();
  const { t, lang, addToCart } = useStore();
  const firstColor = product.colors[0] ?? null;
  const [colorKey, setColorKey] = useState(firstColor?.key ?? "");
  const [size, setSize] = useState<string | null>(
    product.sizes.length === 1 ? (product.sizes[0] ?? null) : null,
  );
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const [sizeError, setSizeError] = useState(false);
  const color = product.colors.find((c) => c.key === colorKey) ?? firstColor;
  const images = color?.images.length ? color.images : (product.images ?? []);
  const gallerySlots = images.length > 0 ? images.length : 4;
  const out = product.availability === "out";
  const deliveryEstimate = (() => {
    const w = deliveryWindow(product.shipDate, product.deliveryDaysMin, product.deliveryDaysMax);
    return w ? formatDeliveryWindow(w, lang) : null;
  })();
  const variantOk = (colorKey: string | null, sz: string | null) => {
    const list = product.variantStock;
    if (!list || list.length === 0) return true;
    return list.some(
      (v) =>
        (colorKey === null || v.colorKey === colorKey) &&
        (sz === null || v.size === sz) &&
        v.inStock,
    );
  };

  const add = () => {
    if (product.sizes.length > 0 && !size) {
      setSizeError(true);
      return;
    }
    if (!variantOk(color?.key ?? null, size)) {
      toast.error(t.common.outOfStock);
      return;
    }
    addToCart({ slug: product.slug, color: color?.key ?? "-", size: size ?? "-", qty });
    toast.success(t.common.added, { description: product.name[lang] });
  };

  return (
    <div className="container-page py-6 md:py-12">
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted-foreground md:mb-8">
        <Link to="/shop" className="inline-flex min-h-9 items-center hover:underline">
          ← {t.nav.shop}
        </Link>
      </nav>
      <div className="grid gap-8 md:grid-cols-2 lg:gap-16">
        <div className="md:sticky md:top-24 md:self-start">
  <div className={images[imgIdx] ? "flex justify-center" : "aspect-[4/5] overflow-hidden rounded-xl border bg-card"}>
  {images[imgIdx] ? (
    <ImageZoom key={images[imgIdx]} src={images[imgIdx]} alt={product.name[lang]} />
  ) : (
    <ImagePlaceholder
      alt={product.name[lang]}
      tint={color?.hex}
      label={color ? `${color.name[lang]} · ${imgIdx + 1}/${gallerySlots}` : " "}
    />
  )}
</div>
          {(color || images.length > 1) && (
            <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
              {Array.from({ length: gallerySlots }, (_, i) => (
                <button
                  key={i}
                  onClick={() => setImgIdx(i)}
                  aria-label={`${i + 1}`}
                  aria-current={i === imgIdx}
                  className={cn(
                    "aspect-square overflow-hidden rounded-lg border transition hover:border-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    i === imgIdx && "ring-2 ring-ring",
                  )}
                >
                  <ImagePlaceholder src={images[i]} alt="" tint={color?.hex} label=" " />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          {product.promoLabel && (
            <span className="mb-3 inline-block rounded-md bg-promo px-2.5 py-1 text-xs font-semibold text-promo-foreground">
              {product.promoLabel[lang]}
            </span>
          )}
          <h1 className="text-[34px] leading-[1.1] md:text-5xl">{product.name[lang]}</h1>
          <PriceTag product={product} className="mt-4 text-xl md:text-2xl" />
          <p
            className={cn(
              "mt-2 text-sm font-medium",
              out
                ? "text-muted-foreground"
                : product.availability === "low"
                  ? "text-promo dark:text-gold"
                  : "text-success",
            )}
          >
            {out
              ? t.common.outOfStock
              : product.availability === "low"
                ? t.common.lowStock
                : t.common.inStock}
          </p>

          {deliveryEstimate && (
            <p className="mt-1 text-sm text-muted-foreground">
              {t.product.estimatedDelivery}: <span className="font-medium text-foreground">{deliveryEstimate}</span>
            </p>
          )}

          {product.colors.length > 0 && (
            <fieldset className="mt-8">
              <legend className="eyebrow mb-3">
                {t.product.color}:{" "}
                <span className="normal-case tracking-normal text-foreground">
                  {color?.name[lang]}
                </span>
              </legend>
              <div className="flex flex-wrap gap-3">
                {product.colors.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    aria-label={c.name[lang]}
                    aria-pressed={c.key === colorKey}
                    title={c.name[lang]}
                    onClick={() => {
                      setColorKey(c.key);
                      setImgIdx(0);
                    }}
                    className={cn(
                      "h-10 w-10 rounded-full border border-foreground/20 ring-offset-2 ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      c.key === colorKey && "ring-2 ring-ring",
                    )}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </fieldset>
          )}

          {product.sizes.length > 0 && (
            <fieldset className="mt-7">
              <legend className="eyebrow mb-3">{t.product.size}</legend>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!variantOk(color?.key ?? null, s)}
                    aria-pressed={size === s}
                    onClick={() => {
                      setSize(s);
                      setSizeError(false);
                    }}
                    className={cn(
                      "h-11 min-w-12 rounded-md border px-4 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:line-through disabled:opacity-40",
                      size === s
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-card hover:border-gold hover:bg-accent",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {sizeError && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {t.product.selectSize}
                </p>
              )}
            </fieldset>
          )}

          <div className="mt-7">
            <p className="eyebrow mb-3">{t.product.quantity}</p>
            {/* Sticky at the bottom of the screen on phones, normal row on larger screens */}
            <div className="sticky bottom-0 z-10 -mx-4 flex gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
              <QtySelector value={qty} onChange={setQty} />
              <button
                onClick={add}
                disabled={out}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-md bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-40"
              >
                {out ? t.common.outOfStock : t.common.addToCart}
              </button>
            </div>
          </div>

          {product.description[lang] && (
            <div className="mt-10 border-t pt-6">
              <h2 className="eyebrow mb-3">{t.product.description}</h2>
              <p className="max-w-prose leading-relaxed text-muted-foreground">
                {product.description[lang]}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
