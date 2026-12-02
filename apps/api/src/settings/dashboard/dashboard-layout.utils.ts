import { BadRequestException } from "@nestjs/common";
import {
  DASHBOARD_DEFAULT_LAYOUTS,
  DASHBOARD_SCHEMA_VERSION,
  DASHBOARD_WIDGET_CATALOG,
  FEATURE_SETTINGS_KEYS,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";

import type { DashboardCatalog } from "./dashboard.types";
import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type {
  DashboardLayoutWidget,
  DashboardSettings,
  DashboardWidgetDefinition,
  DashboardWidgetType,
  PermissionKey,
  SystemRoleSlug,
} from "@repo/shared";

const DASHBOARD_ROLE_PRIORITY: readonly SystemRoleSlug[] = [
  SYSTEM_ROLE_SLUGS.ADMIN,
  SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
  SYSTEM_ROLE_SLUGS.TRAINER,
  SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
  SYSTEM_ROLE_SLUGS.STUDENT,
  SYSTEM_ROLE_SLUGS.REVIEWER,
];

/** Widgets the user may place, given enabled features, AI availability and their permissions. */
export function buildDashboardCatalog({
  permissions,
  globalSettings,
  isAiConfigured,
}: {
  permissions: readonly PermissionKey[];
  globalSettings: GlobalSettingsJSONContentSchema;
  isAiConfigured: boolean;
}): DashboardCatalog {
  const userPermissions = new Set(permissions);
  const definitions: readonly DashboardWidgetDefinition[] = Object.values(DASHBOARD_WIDGET_CATALOG);

  return definitions
    .filter((definition) => {
      if (
        definition.requiredFeature &&
        !globalSettings[FEATURE_SETTINGS_KEYS[definition.requiredFeature]]
      ) {
        return false;
      }

      if (definition.requiresAiConfigured && !isAiConfigured) return false;

      if (
        definition.requiredPermissions &&
        !definition.requiredPermissions.every((permission) => userPermissions.has(permission))
      ) {
        return false;
      }

      return (
        !definition.anyPermissions ||
        definition.anyPermissions.some((permission) => userPermissions.has(permission))
      );
    })
    .map((definition) => ({
      type: definition.type,
      alwaysVisible: definition.alwaysVisible,
      allowedSizes: [...definition.allowedSizes],
      defaultSize: definition.defaultSize,
    }));
}

/** The default layout of the user's highest-priority role. */
export function buildDefaultDashboardLayout(roleSlugs: readonly string[]): DashboardSettings {
  const roleSet = new Set(roleSlugs);
  const primaryRole = DASHBOARD_ROLE_PRIORITY.find((roleSlug) => roleSet.has(roleSlug));
  const defaultWidgets = primaryRole ? DASHBOARD_DEFAULT_LAYOUTS[primaryRole] : [];

  return {
    schemaVersion: DASHBOARD_SCHEMA_VERSION,
    revision: 0,
    widgets: defaultWidgets.map((widget) => ({ ...widget, visible: true })),
  };
}

const isDashboardLayoutWidget = (value: unknown): value is DashboardLayoutWidget => {
  if (!value || typeof value !== "object") return false;
  if (!("type" in value) || !("size" in value) || !("visible" in value)) return false;

  return (
    typeof value.type === "string" &&
    typeof value.size === "string" &&
    typeof value.visible === "boolean" &&
    Object.prototype.hasOwnProperty.call(DASHBOARD_WIDGET_CATALOG, value.type)
  );
};

/** Reads a stored layout, returning `null` for anything from an older or unknown schema. */
export function readDashboardLayout(storedDashboard: unknown): DashboardSettings | null {
  if (!storedDashboard || typeof storedDashboard !== "object") return null;
  if (
    !("schemaVersion" in storedDashboard) ||
    !("revision" in storedDashboard) ||
    !("widgets" in storedDashboard)
  ) {
    return null;
  }

  const { schemaVersion, revision, widgets } = storedDashboard;

  if (
    schemaVersion !== DASHBOARD_SCHEMA_VERSION ||
    typeof revision !== "number" ||
    !Array.isArray(widgets) ||
    !widgets.every(isDashboardLayoutWidget)
  ) {
    return null;
  }

  return { schemaVersion: DASHBOARD_SCHEMA_VERSION, revision, widgets };
}

/**
 * The layout the user sees: stored widgets they can still access (with unsupported sizes reset),
 * followed by any accessible default widgets they have not placed yet.
 */
export function normalizeDashboardLayout(
  storedLayout: DashboardSettings | null,
  catalog: DashboardCatalog,
  defaults: DashboardSettings,
): DashboardSettings {
  const available = new Set(catalog.map((entry) => entry.type));
  const source = storedLayout ?? defaults;
  const widgets: DashboardLayoutWidget[] = [];
  const seen = new Set<DashboardWidgetType>();

  for (const widget of source.widgets) {
    if (!available.has(widget.type) || seen.has(widget.type)) continue;

    const definition = DASHBOARD_WIDGET_CATALOG[widget.type];
    const size = definition.allowedSizes.some((allowedSize) => allowedSize === widget.size)
      ? widget.size
      : definition.defaultSize;

    widgets.push({ type: widget.type, size, visible: definition.alwaysVisible || widget.visible });
    seen.add(widget.type);
  }

  for (const widget of defaults.widgets) {
    if (!available.has(widget.type) || seen.has(widget.type)) continue;

    widgets.push({
      ...widget,
      visible: DASHBOARD_WIDGET_CATALOG[widget.type].alwaysVisible || widget.visible,
    });
    seen.add(widget.type);
  }

  return { schemaVersion: DASHBOARD_SCHEMA_VERSION, revision: source.revision, widgets };
}

/**
 * The effective layout intentionally omits widgets the actor cannot currently access. Keep
 * those canonical entries in storage during autosaves so a later permission change restores
 * the user's previous choice instead of silently replacing it with a default.
 */
export function mergeInaccessibleDashboardWidgets(
  currentLayout: DashboardSettings | null,
  requestedWidgets: readonly DashboardLayoutWidget[],
  catalog: DashboardCatalog,
  defaults: DashboardSettings,
): DashboardLayoutWidget[] {
  const available = new Set(catalog.map((entry) => entry.type));
  const inaccessible = (currentLayout?.widgets ?? [])
    .map((widget, index) => ({ widget, index }))
    .filter(({ widget }) => !available.has(widget.type));
  const merged = requestedWidgets.map((widget) => ({
    ...widget,
    visible: DASHBOARD_WIDGET_CATALOG[widget.type].alwaysVisible || widget.visible,
  }));

  for (const { widget, index } of inaccessible) {
    merged.splice(Math.min(index, merged.length), 0, { ...widget });
  }

  for (const entry of catalog) {
    if (!entry.alwaysVisible || merged.some((widget) => widget.type === entry.type)) continue;

    const fallback =
      currentLayout?.widgets.find((widget) => widget.type === entry.type) ??
      defaults.widgets.find((widget) => widget.type === entry.type);
    const defaultIndex = defaults.widgets.findIndex((widget) => widget.type === entry.type);

    merged.splice(defaultIndex >= 0 ? Math.min(defaultIndex, merged.length) : merged.length, 0, {
      type: entry.type,
      size: fallback?.size ?? entry.defaultSize,
      visible: true,
    });
  }

  return merged;
}

export function assertDashboardWidgetsFitCatalog(
  widgets: readonly DashboardLayoutWidget[],
  catalog: DashboardCatalog,
): void {
  const catalogByType = new Map(catalog.map((entry) => [entry.type, entry]));
  const seen = new Set<DashboardWidgetType>();

  for (const widget of widgets) {
    if (seen.has(widget.type) || !catalogByType.has(widget.type)) {
      throw new BadRequestException("dashboardHome.error.invalidWidgetLayout");
    }

    if (!catalogByType.get(widget.type)?.allowedSizes.includes(widget.size)) {
      throw new BadRequestException("dashboardHome.error.invalidWidgetSize");
    }

    seen.add(widget.type);
  }
}
