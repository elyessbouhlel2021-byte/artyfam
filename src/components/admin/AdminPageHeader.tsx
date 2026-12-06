import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { cn } from "@/lib/utils";

export type AdminCrumb = {
  label: string;
  /** Omit for the current page (last crumb). */
  to?: LinkProps["to"];
};

type AdminPageHeaderProps = {
  title: string;
  description?: string;
  crumbs?: AdminCrumb[];
  /** Buttons or controls shown on the opposite side of the title. */
  actions?: ReactNode;
  className?: string;
};

/**
 * Presentational page header for admin screens: breadcrumb, title,
 * optional description and an actions slot. Props only, no data access.
 */
export function AdminPageHeader({
  title,
  description,
  crumbs,
  actions,
  className,
}: AdminPageHeaderProps) {
  return (
    <div className={cn("admin-page-enter flex flex-col gap-4", className)}>
      {crumbs && crumbs.length > 0 && (
        <Breadcrumb>
          <BreadcrumbList>
            {crumbs.map((crumb, index) => {
              const isLast = index === crumbs.length - 1;
              return (
                <span key={crumb.label} className="contents">
                  <BreadcrumbItem>
                    {crumb.to && !isLast ? (
                      <BreadcrumbLink asChild>
                        <Link to={crumb.to}>{crumb.label}</Link>
                      </BreadcrumbLink>
                    ) : (
                      <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                    )}
                  </BreadcrumbItem>
                  {!isLast && (
                    <BreadcrumbSeparator>
                      <ChevronRight className="rtl:rotate-180" />
                    </BreadcrumbSeparator>
                  )}
                </span>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">
            {title}
          </h1>
          {description && (
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}