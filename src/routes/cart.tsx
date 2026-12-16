import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { deliveryWindow, formatDeliveryWindow, formatPrice } from "@/lib/shop";
import type { Product } from "@/data/catalog";
import { seo } from "@/lib/seo";
import { ImagePlaceholder, PageHeader } from "@/components/store/bits";
import { OrderSummary, useCartLines } from "@/components/store/OrderSummary";
import { QtySelector } from "./product.$slug";

export const Route = createFileRoute("/cart")({
  head: () => seo("Panier", "Votre panier FAMELIO SHOP."),
  component: CartPage,
});

function CartPage() {
  const { t, lang, setQty, removeLine, hydrated } = useStore();
  const { lines, ready } = useCartLines();
  const f = (n: number) => formatPrice(n, lang);

  return (
    <>
      <PageHeader title={t.cart.title} />
      <div className="container-page py-8 md:py-12">
        {hydrated && ready && lines.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-xl border border-dashed px-6 py-16 text-center">
            <p className="font-display text-3xl">{t.cart.empty}</p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {t.cart.emptyText}
            </p>
            <Link
              to="/shop"
              className="mt-7 inline-flex h-12 items-center rounded-md bg-primary px-7 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {t.cart.continue}
            </Link>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_22rem] lg:gap-12">
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {lines.map((l) => (
                <li key={l.id} className="flex gap-4 p-4 sm:p-5">
                  <Link
                    to="/product/$slug"
                    params={{ slug: l.slug }}
                    className="h-32 w-24 shrink-0 overflow-hidden rounded-lg border sm:h-36 sm:w-28"
                  >
                    <ImagePlaceholder
                      src={l.colorObj?.images[0] ?? l.product.images?.[0]}
                      alt={l.product.name[lang]}
                      tint={l.colorObj?.hex}
                      label=" "
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="space-y-1 text-sm">
                      <Link
                        to="/product/$slug"
                        params={{ slug: l.slug }}
                        className="text-base font-medium leading-snug hover:underline"
                      >
                        {l.product.name[lang]}
                      </Link>
                      <p className="text-muted-foreground">
                        {t.product.color}: {l.colorObj?.name[lang] ?? l.color}
                      </p>
                      {l.size !== "-" && (
                        <p className="text-muted-foreground">
                          {t.filters.size}: {l.size}
                        </p>
                      )}
                      <p className="text-muted-foreground">
                        {t.cart.unitPrice}: {f(l.price)}
                      </p>
                      <DeliveryEta product={l.product} />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                      <QtySelector value={l.qty} onChange={(n) => setQty(l.id, n)} />
                      <p className="text-base font-semibold">
                        <span className="sr-only">{t.cart.lineTotal}: </span>
                        {f(l.total)}
                      </p>
                      <button
                        onClick={() => removeLine(l.id)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm text-muted-foreground transition hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Trash2 className="h-4 w-4" />
                        {t.cart.remove}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="lg:sticky lg:top-24 lg:self-start">
              <OrderSummary>
                <Link
                  to="/checkout"
                  className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {t.cart.checkout}
                </Link>
                <Link
                  to="/shop"
                  className="mt-2 flex min-h-11 items-center justify-center text-sm underline underline-offset-4"
                >
                  {t.cart.continue}
                </Link>
              </OrderSummary>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function DeliveryEta({ product }: { product: Product }) {
  const { t, lang } = useStore();
  const w = deliveryWindow(product.shipDate, product.deliveryDaysMin, product.deliveryDaysMax);
  if (!w) return null;
  return (
    <p className="text-muted-foreground">
      {t.product.estimatedDelivery}: {formatDeliveryWindow(w, lang)}
    </p>
  );
}
