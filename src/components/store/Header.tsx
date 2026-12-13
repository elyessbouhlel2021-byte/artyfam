import { Link, useNavigate } from "@tanstack/react-router";
import { Menu, Search, ShoppingBag, X } from "lucide-react";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { LanguageSelector, Logo, ThemeToggle } from "./bits";

function SearchForm({ onDone }: { onDone?: () => void }) {
  const { t } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      className="relative w-full"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({ to: "/search", search: { q: q.trim() } });
        onDone?.();
      }}
    >
      <label htmlFor="site-search" className="sr-only">
        {t.nav.search}
      </label>
      <Search
        className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-almond/70"
        aria-hidden
      />
      <input
        id="site-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t.common.searchPlaceholder}
        className="h-10 w-full rounded-md border border-almond/30 bg-white/5 ps-10 pe-3 text-sm text-almond placeholder:text-almond/60 transition hover:border-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </form>
  );
}

export function Header() {
  const { t, cartCount, hydrated } = useStore();
  const [open, setOpen] = useState(false);
  const linkCls =
    "inline-flex h-10 items-center text-sm font-medium tracking-wide text-almond/75 transition hover:text-almond focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm";
  const active = {
    className: "text-almond underline underline-offset-[10px] decoration-gold decoration-1",
  };
  const mobileLink =
    "flex min-h-11 items-center rounded-md px-2 text-base font-medium text-almond/90 transition hover:bg-white/10 hover:text-almond";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-primary text-almond backdrop-blur dark:bg-secondary">
      <div className="container-page flex h-14 items-center gap-3 md:h-16 md:gap-4">
        <button
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-almond transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          aria-label={t.nav.menu}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <Link to="/" aria-label={`FAMELIO SHOP — ${t.nav.home}`} className="shrink-0">
          <Logo tone="cream" />
        </Link>
        <nav aria-label="Main" className="ms-8 hidden items-center gap-8 md:flex">
          <Link to="/" className={linkCls} activeProps={active} activeOptions={{ exact: true }}>
            {t.nav.home}
          </Link>
          <Link to="/shop" className={linkCls} activeProps={active}>
            {t.nav.shop}
          </Link>
          <Link to="/contact" className={linkCls} activeProps={active}>
            {t.nav.contact}
          </Link>
        </nav>
        <div className="ms-auto hidden w-64 lg:block">
          <SearchForm />
        </div>
        <div className="ms-auto flex items-center gap-1.5 lg:ms-0">
          <LanguageSelector />
          <ThemeToggle />
          <Link
            to="/cart"
            aria-label={`${t.nav.cart} (${cartCount})`}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-md bg-almond text-[#29281e] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ShoppingBag className="h-4 w-4" />
            {hydrated && cartCount > 0 && (
              <span className="absolute -end-1.5 -top-1.5 min-w-5 rounded-full bg-promo px-1 text-center text-[10px] font-bold leading-5 text-promo-foreground">
                {cartCount}
              </span>
            )}
          </Link>
        </div>
      </div>
      <div className="container-page pb-3 lg:hidden">
        <SearchForm />
      </div>
      {open && (
        <nav
          aria-label="Mobile"
          className="border-t border-white/10 bg-primary text-almond dark:bg-secondary md:hidden"
        >
          <div className="container-page flex flex-col gap-1 py-3">
            <Link to="/" onClick={() => setOpen(false)} className={mobileLink}>
              {t.nav.home}
            </Link>
            <Link to="/shop" onClick={() => setOpen(false)} className={mobileLink}>
              {t.nav.shop}
            </Link>
            <Link to="/contact" onClick={() => setOpen(false)} className={mobileLink}>
              {t.nav.contact}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
