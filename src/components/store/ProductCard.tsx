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
        className="relative block overflow-hidden bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="aspect-[3/4] overflow-hidden">
          <div className="h-full w-full transition duration-700 ease-out group-hover:scale-[1.04]">
            <ImagePlaceholder
              src={product.images?.[0] ?? first?.images[0]}
              alt={product.name[lang]}
              tint={first?.hex}
            />
          </div>
        </div>
        <div className="absolute start-0 top-3 flex flex-col items-start gap-1">
          {product.promoLabel && (
            <span className="bg-promo px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-promo-foreground">
              {product.promoLabel[lang]}
            </span>
          )}
          {out && (
            <span className="bg-background px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {t.common.outOfStock}
            </span>
          )}
        </div>
      </Link>
      <div className="mt-4 flex flex-col gap-1.5">
        <h3 className="font-sans text-[13px] font-medium uppercase leading-snug tracking-[0.08em]">
          <Link to="/product/$slug" params={{ slug: product.slug }} className="hover:underline">
            {product.name[lang]}
          </Link>
        </h3>
        <PriceTag product={product} className="text-sm" />
        {product.colors.length > 1 && (
          <div className="mt-1 flex gap-1.5" aria-hidden>
            {product.colors.map((c) => (
              <span
                key={c.key}
                className="h-3 w-3 rounded-full border border-foreground/25"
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
    <div className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-6 md:grid-cols-3 md:gap-y-14 lg:grid-cols-4">
      {items.map((p) => (
        <ProductCard key={p.slug} product={p} />
      ))}
    </div>
  );
}
