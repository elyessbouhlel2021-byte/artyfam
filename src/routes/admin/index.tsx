import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogOut, Package, Layers, ShoppingCart, Boxes } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminNavCard } from "@/components/admin/AdminNavCard";

export const Route = createFileRoute("/admin/")({
  component: AdminDashboard,
});

function AdminDashboard() {
  const navigate = useNavigate();

  const logout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/admin/login" });
  };

  const cards = [
    {
      icon: Package,
      title: "Produits",
      desc: "G\u00e9rer le catalogue",
      to: "/admin/products" as const,
    },
    {
      icon: Layers,
      title: "Cat\u00e9gories",
      desc: "G\u00e9rer les cat\u00e9gories",
      to: "/admin/categories" as const,
    },
    {
      icon: Boxes,
      title: "Stock",
      desc: "Voir et surveiller l'inventaire",
      to: "/admin/stock" as const,
    },
    {
      icon: ShoppingCart,
      title: "Commandes",
      desc: "Suivre les commandes",
      to: "/admin/orders" as const,
    },
  ];

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur supports-[backdrop-filter]:bg-card/70">
        <div className="container-page flex items-center justify-between py-3">
          <div className="flex items-baseline gap-3">
            <span className="font-display text-2xl font-semibold tracking-tight">FAMELIO</span>
            <span className="eyebrow">Admin</span>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex min-h-10 items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <LogOut className="h-4 w-4 rtl:rotate-180" />
            D&eacute;connexion
          </button>
        </div>
      </header>

      <main className="container-page py-10">
                <AdminPageHeader
          title="Tableau de bord"
          description={
            "G\u00e9rez le catalogue, les cat\u00e9gories, l'inventaire et les commandes de la boutique."
          }
        />

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <AdminNavCard
              key={c.title}
              icon={c.icon}
              title={c.title}
              description={c.desc}
              to={c.to}
            />
          ))}
        </div>
      </main>
    </div>
  );
}