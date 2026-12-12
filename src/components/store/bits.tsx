import { Moon, Sun, ImageIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useStore } from "@/lib/store";
import { LOGOS } from "@/data/config";
import type { Lang } from "@/data/catalog";
import { cn } from "@/lib/utils";

/**
 * Official FAMELIO logo (transparent PNGs in public/).
 * tone="auto": ink logo in light mode, cream logo in dark mode (for page backgrounds).
 * tone="cream": always the cream logo (for the header and footer, which are dark in both modes).
 */
export function Logo({
  size = "sm",
  tone = "auto",
}: {
  size?: "sm" | "lg";
  tone?: "auto" | "cream";
}) {
  const sizeCls = size === "lg" ? "h-44 md:h-60" : "h-7 md:h-8";
  const base = cn("w-auto max-w-none object-contain select-none", sizeCls);
  if (tone === "cream") {
    return (
      <span className="inline-flex items-center" dir="ltr">
        <img
          src={LOGOS.dark}
          alt="FAMELIO SHOP"
          decoding="async"
          draggable={false}
          className={base}
        />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center" dir="ltr">
      <img
        src={LOGOS.light}
        alt="FAMELIO SHOP"
        decoding="async"
        draggable={false}
        className={cn(base, "dark:hidden")}
      />
      <img
        src={LOGOS.dark}
        alt="FAMELIO SHOP"
        decoding="async"
        draggable={false}
        className={cn(base, "hidden dark:block")}
      />
    </span>
  );
}
export function ImagePlaceholder({
  src,
  alt,
  tint,
  className,
  label,
}: {
  src?: string | null | undefined;
  alt: string;
  tint?: string | undefined;
  className?: string | undefined;
  label?: string | undefined;
}) {
  const { t } = useStore();
  if (src)
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        className={cn("h-full w-full object-cover", className)}
      />
    );
  return (
    <div
      role="img"
      aria-label={`${alt} — ${t.common.imagePending}`}
      className={cn(
        "relative flex h-full w-full items-center justify-center bg-placeholder",
        className,
      )}
    >
      {tint && (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1.5"
          style={{ backgroundColor: tint }}
        />
      )}
      <span className="flex flex-col items-center gap-2 text-muted-foreground">
        <ImageIcon className="h-6 w-6 opacity-50" aria-hidden />
        <span className="text-[10px] uppercase tracking-[0.18em]">
          {label ?? t.common.imagePending}
        </span>
      </span>
    </div>
  );
}

const selectCls =
  "h-9 rounded-sm border border-almond/30 bg-transparent px-2 text-[11px] font-medium uppercase tracking-wider text-almond transition hover:border-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-ring *:bg-background *:text-foreground";

export function LanguageSelector({ className }: { className?: string }) {
  const { lang, setLang, t } = useStore();
  return (
    <select
      aria-label={t.common.language}
      value={lang}
      onChange={(e) => setLang(e.target.value as Lang)}
      className={cn(selectCls, className)}
    >
      <option value="fr">FR</option>
      <option value="it">IT</option>
      <option value="ar">عربي</option>
    </select>
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme, t } = useStore();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? t.common.lightMode : t.common.darkMode}
      className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-almond/80 transition hover:bg-white/10 hover:text-almond"
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function Section({
  title,
  eyebrow,
  action,
  children,
  className,
}: {
  title: string;
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("container-page py-12 md:py-16", className)}>
      <div className="mb-6 flex items-end justify-between gap-4 md:mb-8">
        <div>
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h2 className="text-3xl md:text-4xl">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="border-b bg-brand-bar">
      <div className="container-page py-10 md:py-14">
        <h1 className="text-4xl md:text-5xl">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
  );
}
