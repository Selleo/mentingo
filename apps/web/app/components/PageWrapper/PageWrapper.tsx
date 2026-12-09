import { useEffect } from "react";

import { useBreadcrumbsStore } from "~/components/TopBar/breadcrumbsStore";
import { cn } from "~/lib/utils";

import type { HTMLAttributes, ReactNode } from "react";
import type { TopBarBackHeader, TopBarBreadcrumb } from "~/components/TopBar/TopBar.types";

type PageWrapperProps = HTMLAttributes<HTMLDivElement> & {
  /** Shown in the top bar of the layout; without them the bar shows the page name. */
  breadcrumbs?: TopBarBreadcrumb[];
  /** Shown in the top bar instead of the breadcrumbs: a back button, a kicker and a title. */
  topBarBackHeader?: TopBarBackHeader;
  isBarebones?: boolean;
  children: ReactNode;
  className?: string;
  wrapperClassName?: string;
  rightSideContent?: ReactNode;
  leftSideContent?: ReactNode;
  aboveBreadcrumbs?: ReactNode;
  /** Rendered at the top right of the page content, e.g. a view switcher. */
  breadcrumbsAction?: ReactNode;
};

// Pages build breadcrumbs inline, so compare by content instead of by array identity.
const usePageBreadcrumbs = (breadcrumbs: TopBarBreadcrumb[] | undefined) => {
  const setBreadcrumbs = useBreadcrumbsStore((state) => state.setBreadcrumbs);
  const clearBreadcrumbs = useBreadcrumbsStore((state) => state.clearBreadcrumbs);
  const breadcrumbsKey = JSON.stringify(breadcrumbs ?? []);

  useEffect(() => {
    const pageBreadcrumbs: TopBarBreadcrumb[] = JSON.parse(breadcrumbsKey);

    if (!pageBreadcrumbs.length) return;

    setBreadcrumbs(pageBreadcrumbs);

    return () => clearBreadcrumbs(pageBreadcrumbs);
  }, [breadcrumbsKey, setBreadcrumbs, clearBreadcrumbs]);
};

// Same content comparison as usePageBreadcrumbs: pages pass the back header as an inline object.
const usePageBackHeader = (backHeader: TopBarBackHeader | undefined) => {
  const setBackHeader = useBreadcrumbsStore((state) => state.setBackHeader);
  const clearBackHeader = useBreadcrumbsStore((state) => state.clearBackHeader);
  const backHeaderKey = backHeader ? JSON.stringify(backHeader) : null;

  useEffect(() => {
    if (!backHeaderKey) return;

    const pageBackHeader: TopBarBackHeader = JSON.parse(backHeaderKey);

    setBackHeader(pageBackHeader);

    return () => clearBackHeader(pageBackHeader);
  }, [backHeaderKey, setBackHeader, clearBackHeader]);
};

export const PageWrapper = ({
  className,
  breadcrumbs,
  topBarBackHeader,
  isBarebones,
  children,
  rightSideContent,
  leftSideContent,
  wrapperClassName,
  aboveBreadcrumbs,
  breadcrumbsAction,
  ...props
}: PageWrapperProps) => {
  usePageBreadcrumbs(breadcrumbs);
  usePageBackHeader(topBarBackHeader);

  const contentClasses = cn(
    "w-full",
    !isBarebones && "pt-4 px-4 pb-4 md:px-6 md:pb-6 3xl:pt-6 3xl:px-8 3xl:pb-8",
    className,
  );

  return (
    <div className={cn("flex justify-between", wrapperClassName)}>
      {leftSideContent}

      <div className="flex min-w-0 flex-1 flex-col">
        {aboveBreadcrumbs}
        <div className={contentClasses} {...props}>
          {breadcrumbsAction && (
            <div className="mb-mds-24 flex justify-end">{breadcrumbsAction}</div>
          )}
          {children}
        </div>
      </div>

      {rightSideContent}
    </div>
  );
};
