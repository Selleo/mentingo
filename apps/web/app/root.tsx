import { Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteError } from "@remix-run/react";
import { Suspense } from "react";

import { version } from "~/../version.json";

import { PlatformFavicon } from "./components/PlatformFavicon";
import { Toaster } from "./components/ui/toaster";
import { useNavigationTracker } from "./hooks/useNavigationTracker";
import css from "./index.css?url";
import { AccessibilityMotionConfig } from "./modules/Accessibility/AccessibilityMotionConfig";
import { ACCESSIBILITY_SETTINGS_PRE_PAINT_SCRIPT } from "./modules/Accessibility/applyAccessibilitySettings";
import { useApplyAccessibilitySettings } from "./modules/Accessibility/useApplyAccessibilitySettings";
import CustomErrorBoundary from "./modules/common/ErrorBoundary/ErrorBoundary";
import Loader from "./modules/common/Loader/Loader";
import { Providers } from "./modules/Global/Providers";
import { ThemeWrapper } from "./modules/Global/ThemeWrapper";

import type { LinksFunction } from "@remix-run/node";

export const links: LinksFunction = () => {
  return [
    { rel: "icon", href: "/app-signet.svg", type: "image/svg+xml" },
    { rel: "shortcut icon", href: "/app-signet.svg", type: "image/svg+xml" },
    { rel: "apple-touch-icon", href: "/app-signet.svg" },
    { rel: "manifest", href: "/api/settings/manifest.webmanifest" },
    { rel: "stylesheet", href: css },
  ];
};

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the pre-paint script adds accessibility attributes before React hydrates.
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        {/* Applies saved accessibility settings before first paint, so a reload does not flash defaults. */}
        <script dangerouslySetInnerHTML={{ __html: ACCESSIBILITY_SETTINGS_PRE_PAINT_SCRIPT }} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="generator" content={`Mentingo LMS ${version}`} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
        <Toaster />
      </body>
    </html>
  );
}

export default function Root() {
  useNavigationTracker();
  useApplyAccessibilitySettings();

  return (
    <Providers>
      <Suspense
        fallback={
          <div
            role="status"
            aria-busy="true"
            className="flex min-h-screen items-center justify-center"
          >
            <Loader />
          </div>
        }
      >
        <ThemeWrapper>
          <AccessibilityMotionConfig>
            <PlatformFavicon />
            <Outlet />
          </AccessibilityMotionConfig>
        </ThemeWrapper>
      </Suspense>
    </Providers>
  );
}

export function HydrateFallback() {
  return <div />;
}
export function ErrorBoundary() {
  const error = useRouteError();

  return <CustomErrorBoundary error={error} />;
}
