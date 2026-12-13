import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { parseCatalogSearch, queryCatalog } from "@/lib/shop";
import { seo } from "@/lib/seo";
import { fetchCategories, fetchPublishedProducts } from "@/integrations/supabase/storefront";
import { ImagePlaceholder, Logo, Section } from "@/components/store/bits";
import { ProductGrid } from "@/components/store/ProductCard";
import { Pagination } from "@/components/store/Catalog";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { page?: number | undefined } => ({
    page: parseCatalogSearch(s).page,
  }),
  loader: async () => {
    const [categories, products] = await Promise.all([fetchCategories(), fetchPublishedProducts()]);
    return { categories, products };
  },
  head: () => seo("Accueil", "FAMELIO SHOP — produits livrés en Tunisie."),
  component: Home,
});

function Home() {
  const { t, lang } = useStore();
  const { categories, products } = Route.useLoaderData();
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const homeCategories = categories.filter((c) => c.showOnHome !== false);
  const newest = [...products].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const all = queryCatalog({ page }, products);

  return (
    <>
      {/* Hero: texte à gauche, logo dans un cadre à droite (mobile: logo puis texte) */}
      <section className="border-b bg-brand-bar">
        <div className="container-page grid items-center gap-8 py-8 md:grid-cols-[1.15fr_0.85fr] md:gap-14 md:py-16 lg:py-20">
          <div className="order-2 flex flex-col items-center text-center md:order-1 md:items-start md:text-start">
            <p className="eyebrow mb-4">{t.home.heroEyebrow}</p>
            <h1 className="max-w-xl text-4xl leading-[1.1] md:text-[44px] lg:text-[56px] lg:leading-[1.05]">
              {t.home.heroTitle}
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-foreground/75">
              {t.home.heroText}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
              <Link
                to="/shop"
                className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-7 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {t.common.shopNow} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </div>
          </div>

          <div className="order-1 flex justify-center md:order-2 md:justify-end">
            <div className="w-44 rounded-2xl border border-foreground/10 bg-background/40 p-4 shadow-[var(--shadow-soft)] backdrop-blur-[2px] sm:w-56 md:w-full md:max-w-sm md:p-8">
              <div className="[&_img]:h-auto [&_img]:w-full">
                <Logo size="lg" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catégories: défilement horizontal sur téléphone, grille sur PC */}
      {homeCategories.length > 0 && (
        <Section title={t.home.categories} eyebrow="FAMELIO SHOP">
          <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 lg:grid-cols-6 [&::-webkit-scrollbar]:hidden">
            {homeCategories.map((c) => (
              <li key={c.slug} className="w-36 shrink-0 snap-start sm:w-44 md:w-auto">
                <Link
                  to="/shop"
                  search={{ cat: c.slug }}
                  className="group relative block aspect-[4/5] overflow-hidden rounded-xl border bg-surface transition hover:border-gold hover:shadow-[var(--shadow-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {c.image || !c.emoji ? (
                    <ImagePlaceholder src={c.image} alt={c.name[lang]} />
                  ) : (
                    <div
                      role="img"
                      aria-label={c.name[lang]}
                      className="flex h-full w-full items-center justify-center bg-placeholder text-5xl"
                    >
                      {c.emoji}
                    </div>
                  )}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-3 pt-10 text-sm font-semibold text-white">
                    {c.name[lang]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* Nouveautés: bande de surface pour rythmer la page */}
      {newest.length > 0 && (
        <div className="border-y bg-surface">
          <Section
            title={t.home.newArrivals}
            eyebrow={t.common.new}
            action={
              <Link
                to="/shop"
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"
              >
                {t.common.viewAll} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            }
          >
            <ProductGrid items={newest} />
          </Section>
        </div>
      )}

      {/* Tous les produits */}
      <Section title={t.home.all} eyebrow={`${all.total} ${t.common.products}`}>
        {all.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun produit publié pour le moment.</p>
        ) : (
          <>
            <ProductGrid items={all.items} />
            <Pagination
              page={all.page}
              pages={all.pages}
              onPage={(p) => navigate({ search: { page: p }, resetScroll: false })}
            />
          </>
        )}
      </Section>
    </>
  );
}
