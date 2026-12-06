import type { ComponentType } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

type AdminNavCardProps = {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  to: NonNullable<LinkProps["to"]>;
  className?: string;
};

/**
 * Presentational navigation card for the admin dashboard.
 * Props only: it renders a link and holds no data access.
 */
export function AdminNavCard({ icon: Icon, title, description, to, className }: AdminNavCardProps) {
  return (
    <Link
      to={to}
      className={cn(
        "admin-card-lift group relative flex min-h-36 flex-col rounded-xl border bg-card p-6",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-4 text-xl font-semibold leading-tight">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <ArrowRight
        aria-hidden="true"
        className="absolute end-5 top-5 h-4 w-4 text-gold opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:transition-all motion-safe:group-hover:translate-x-0.5 rtl:rotate-180 rtl:motion-safe:group-hover:-translate-x-0.5"
      />
    </Link>
  );
}