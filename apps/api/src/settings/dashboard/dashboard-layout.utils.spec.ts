import {
  DASHBOARD_DEFAULT_LAYOUTS,
  DASHBOARD_SCHEMA_VERSION,
  DASHBOARD_WIDGET_CATALOG,
  DASHBOARD_WIDGET_SIZES,
  DASHBOARD_WIDGET_TYPES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";

import {
  buildDefaultDashboardLayout,
  normalizeDashboardLayout,
  readDashboardLayout,
} from "./dashboard-layout.utils";

import type { DashboardCatalog } from "./dashboard.types";
import type { DashboardSettings } from "@repo/shared";

const visibleDefaultWidgets = (roleSlug: keyof typeof DASHBOARD_DEFAULT_LAYOUTS) =>
  DASHBOARD_DEFAULT_LAYOUTS[roleSlug].map((widget) => ({ ...widget, visible: true }));

describe("dashboard layout", () => {
  it.each(Object.entries(DASHBOARD_DEFAULT_LAYOUTS))(
    "keeps every %s default widget size inside its catalog contract",
    (_roleSlug, widgets) => {
      for (const widget of widgets) {
        expect(DASHBOARD_WIDGET_CATALOG[widget.type].allowedSizes).toContain(widget.size);
        expect(widget.size.endsWith("x1")).toBe(false);
      }
    },
  );

  it.each([
    {
      description: "the admin profile for a user who also has the student role",
      roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT, SYSTEM_ROLE_SLUGS.ADMIN],
      expectedProfile: SYSTEM_ROLE_SLUGS.ADMIN,
    },
    {
      description: "the student profile for a student who is also a reviewer",
      roleSlugs: [SYSTEM_ROLE_SLUGS.REVIEWER, SYSTEM_ROLE_SLUGS.STUDENT],
      expectedProfile: SYSTEM_ROLE_SLUGS.STUDENT,
    },
  ])("uses $description", ({ roleSlugs, expectedProfile }) => {
    expect(buildDefaultDashboardLayout(roleSlugs).widgets).toEqual(
      visibleDefaultWidgets(expectedProfile),
    );
  });

  it("uses the Group Manager dashboard profile before the student profile", () => {
    const layout = buildDefaultDashboardLayout([
      SYSTEM_ROLE_SLUGS.STUDENT,
      SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
    ]);

    expect(layout.widgets).toEqual([
      {
        type: DASHBOARD_WIDGET_TYPES.TRAINING_COMPLETION,
        size: DASHBOARD_WIDGET_SIZES.THREE_BY_TWO,
        visible: true,
      },
      {
        type: DASHBOARD_WIDGET_TYPES.DEADLINE_RISKS,
        size: DASHBOARD_WIDGET_SIZES.THREE_BY_TWO,
        visible: true,
      },
      {
        type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
        size: DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO,
        visible: true,
      },
    ]);
  });

  it.each([
    {
      schemaVersion: 1,
      revision: 4,
      widgets: [
        {
          type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
          size: DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO,
          visible: true,
        },
      ],
    },
    {
      widgets: [{ id: "s_event_calendar", order: 0, width: 2 }],
    },
  ])("resets an obsolete dashboard layout instead of translating it", (obsoleteLayout) => {
    expect(readDashboardLayout(obsoleteLayout)).toBeNull();
  });

  it("maps unsupported Calendar and Deadline Risks sizes to their current catalog defaults", () => {
    const storedLayout: DashboardSettings = {
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      revision: 1,
      widgets: [
        {
          type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
          size: DASHBOARD_WIDGET_SIZES.THREE_BY_TWO,
          visible: true,
        },
        {
          type: DASHBOARD_WIDGET_TYPES.DEADLINE_RISKS,
          size: DASHBOARD_WIDGET_SIZES.FOUR_BY_ONE,
          visible: true,
        },
      ],
    };
    const defaults: DashboardSettings = {
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      revision: 0,
      widgets: [
        {
          type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
          size: DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO,
          visible: true,
        },
        {
          type: DASHBOARD_WIDGET_TYPES.DEADLINE_RISKS,
          size: DASHBOARD_WIDGET_SIZES.TWO_BY_ONE,
          visible: true,
        },
      ],
    };
    const catalog: DashboardCatalog = [
      {
        type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
        alwaysVisible: true,
        allowedSizes: [DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO, DASHBOARD_WIDGET_SIZES.FOUR_BY_THREE],
        defaultSize: DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO,
      },
      {
        type: DASHBOARD_WIDGET_TYPES.DEADLINE_RISKS,
        alwaysVisible: false,
        allowedSizes: [
          DASHBOARD_WIDGET_SIZES.TWO_BY_ONE,
          DASHBOARD_WIDGET_SIZES.TWO_BY_TWO,
          DASHBOARD_WIDGET_SIZES.THREE_BY_TWO,
        ],
        defaultSize: DASHBOARD_WIDGET_SIZES.TWO_BY_ONE,
      },
    ];

    expect(normalizeDashboardLayout(storedLayout, catalog, defaults).widgets).toEqual([
      {
        type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
        size: DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO,
        visible: true,
      },
      {
        type: DASHBOARD_WIDGET_TYPES.DEADLINE_RISKS,
        size: DASHBOARD_WIDGET_SIZES.TWO_BY_ONE,
        visible: true,
      },
    ]);
  });

  it("keeps required widgets visible and restores an omitted required widget", () => {
    const calendarWidget = {
      type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
      size: DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO,
    };
    const catalog: DashboardCatalog = [
      {
        type: DASHBOARD_WIDGET_TYPES.EVENT_CALENDAR,
        alwaysVisible: true,
        allowedSizes: [DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO],
        defaultSize: DASHBOARD_WIDGET_SIZES.FOUR_BY_TWO,
      },
    ];
    const defaults: DashboardSettings = {
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      revision: 0,
      widgets: [{ ...calendarWidget, visible: true }],
    };
    const storedLayout: DashboardSettings = {
      schemaVersion: DASHBOARD_SCHEMA_VERSION,
      revision: 3,
      widgets: [{ ...calendarWidget, visible: false }],
    };

    expect(normalizeDashboardLayout(storedLayout, catalog, defaults).widgets).toEqual([
      { ...calendarWidget, visible: true },
    ]);
  });
});
