import { defineRoutes } from "@remix-run/dev/dist/config/routes.js";

import { routes } from "../../../../routes";

import type { RouteManifest } from "@remix-run/dev/dist/config/routes.js";

const DESIGN_SYSTEM_FILE = "modules/DesignSystem/DesignSystem.page.tsx";

const hasDesignSystemRoute = (manifest: RouteManifest | Promise<RouteManifest>) => {
  if (manifest instanceof Promise) throw new Error("routes() must resolve synchronously");
  return Object.values(manifest).some(
    (route) => route.file === DESIGN_SYSTEM_FILE && route.path === "design-system",
  );
};

describe("/design-system route", () => {
  it("is left out by default, which is what production builds use", () => {
    expect(hasDesignSystemRoute(routes(defineRoutes))).toBe(false);
    expect(hasDesignSystemRoute(routes(defineRoutes, { includeDevRoutes: false }))).toBe(false);
  });

  it("is registered for development and test builds", () => {
    expect(hasDesignSystemRoute(routes(defineRoutes, { includeDevRoutes: true }))).toBe(true);
  });
});
