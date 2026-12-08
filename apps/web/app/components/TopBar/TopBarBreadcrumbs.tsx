import { Link } from "@remix-run/react";
import { Fragment } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "~/components/ui/breadcrumb";
import { cn } from "~/lib/utils";

import type { TopBarBreadcrumb } from "./TopBar.types";

type TopBarBreadcrumbsProps = {
  breadcrumbs: TopBarBreadcrumb[];
};

// Mentingo design system breadcrumbs (.mds-breadcrumbs, specs/components/article.md): Body Small 600
// in the muted colour, "/" separators, current page in the accent colour. Hover and the current page
// use the tenant's Primary 700 instead of the fixed design system accent.
export const TopBarBreadcrumbs = ({ breadcrumbs }: TopBarBreadcrumbsProps) => {
  if (!breadcrumbs.length) return null;

  const lastIndex = breadcrumbs.length - 1;

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-mds-8 text-mds-body-sm font-semibold text-mds-text-muted sm:gap-mds-8">
        {breadcrumbs.map(({ title, href }, index) => {
          const isCurrentPage = index === lastIndex;

          return (
            <Fragment key={`${href}-${index}`}>
              {index > 0 && (
                <BreadcrumbSeparator className="font-normal text-mds-text-placeholder">
                  /
                </BreadcrumbSeparator>
              )}
              <BreadcrumbItem className={cn(isCurrentPage ? "min-w-0" : "shrink-0")}>
                {isCurrentPage ? (
                  <span aria-current="page" title={title} className="truncate text-primary-700">
                    {title}
                  </span>
                ) : (
                  <BreadcrumbLink
                    asChild
                    className="rounded-mds-control hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
                  >
                    <Link to={href}>{title}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
};
