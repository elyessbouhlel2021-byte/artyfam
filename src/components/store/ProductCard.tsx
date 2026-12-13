import { Link } from "@tanstack/react-router";
import type { Product } from "@/data/catalog";
import { useStore } from "@/lib/store";
import { formatPrice } from "@/lib/shop";
import { ImagePlaceholder } from "./bits";

export function PriceTag({ product, className }: { product: Product; className?: string }) {
  const { lang } = useStore();
  return (
    <div className={className}>
      {product.salePrice ? (
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold text-promo dark:text-foreground">
            {formatPrice(product.salePrice, lang)}
          </span>
          <s className="text-xs text-muted-foreground">{formatPrice(product.price, lang)}</s>
        </span>
      ) : (
        <span className="font-semibold">{formatPrice(product.price, lang)}</span>
      )}
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { lang, t } = useStore();
  const first = product.colors[0];
  const out = product.availability === "out";
  return (
    <article className="group relative flex flex-col">
      <Link
        to="/product/$slug"
        params={{ slug: product.slug }}
        aria-label={product.name[lang]}
        className="relative block overflow-hidden rounded-xl border bg-card transition duration-300 hover:border-gold hover:shadow-[var(--shadow-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="relative aspect-[4/5] overflow-hidden">
          <div className="h-full w-full transition duration-500 group-hover:scale-[1.03]">
            <ImagePlaceholder
              src={product.images?.[0] ?? first?.images[0]}
              alt={product.name[lang]}
              tint={first?.hex}
            />
          </div>
        </div>
        <div className="absolute start-2 top-2 flex flex-col items-start gap-1">
          {product.promoLabel && (
            <span className="rounded-md bg-promo px-2 py-1 text-[11px] font-semibold text-promo-foreground">
              {product.promoLabel[lang]}
            </span>
          )}
          {out && (
            <span className="rounded-md bg-card px-2 py-1 text-[11px] font-medium text-muted-foreground shadow-sm">
              {t.common.outOfStock}
            </span>
          )}
        </div>
      </Link>
      <div className="mt-3 flex flex-col gap-1">
        <h3 className="font-sans text-sm font-medium leading-snug md:text-[15px]">
          <Link to="/product/$slug" params={{ slug: product.slug }} className="hover:underline">
            {product.name[lang]}
          </Link>
        </h3>
        <PriceTag product={product} className="text-sm md:text-[15px]" />
        {product.colors.length > 1 && (
          <div className="mt-1 flex gap-1.5" aria-hidden>
            {product.colors.map((c) => (
              <span
                key={c.key}
                className="h-3.5 w-3.5 rounded-full border border-foreground/20"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function ProductGrid({ items }: { items: Product[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 md:gap-y-10 lg:grid-cols-4">
      {items.map((p) => (
        <ProductCard key={p.slug} product={p} />
      ))}
    </div>
  );
}
