export type TopBarBreadcrumb = {
  title: string;
  href: string;
};

/** Replaces the breadcrumbs with a back button, a small kicker and a title (e.g. lesson pages). */
export type TopBarBackHeader = {
  href: string;
  backLabel: string;
  kicker: string;
  title: string;
};
