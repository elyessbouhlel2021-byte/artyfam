import { createFileRoute } from "@tanstack/react-router";
import { parseCatalogSearch } from "@/lib/shop";
import { seo } from "@/lib/seo";
import { useStore } from "@/lib/store";
import { PageHeader } from "@/components/store/bits";
import { Catalog } from "@/components/store/Catalog";
import { fetchCategories, fetchPublishedProducts } from "@/integrations/supabase/storefront";

export const Route = createFileRoute("/search")({
  validateSearch: parseCatalogSearch,
  loader: async () => {
    const [products, categories] = await Promise.all([fetchPublishedProducts(), fetchCategories()]);
    return { products, categories };
  },
  head: () => seo("Recherche", "Recherchez parmi les produits FAMELIO SHOP."),
  component: SearchPage,
});

function SearchPage() {
  const { t } = useStore();
  const query = Route.useSearch();
  const { products, categories } = Route.useLoaderData();

  return (
    <>
      <PageHeader title={query.q ? `${t.filters.searchFor} « ${query.q} »` : t.nav.search} />
      <Catalog query={query} hideSearch products={products} categories={categories} />
    </>
  );
}
