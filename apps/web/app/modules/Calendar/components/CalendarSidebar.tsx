import { CALENDAR_EVENT_SOURCE_TYPES, type CalendarEventSourceType } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { Checkbox } from "~/components/ui/checkbox";

import { CALENDAR_HANDLES } from "../../../../e2e/data/live-training/handles";
import { useCalendarViewStore } from "../calendarView.store";

import { CALENDAR_SIDEBAR_ROW_CLASS_NAME, CalendarSidebarSection } from "./CalendarSidebarSection";
import { CalendarSubscriptionsSection } from "./CalendarSubscriptionsSection";

type CalendarSidebarProps = {
  availableSourceTypes: CalendarEventSourceType[];
  canManageSubscriptions: boolean;
  onManageSubscriptions: () => void;
};

const BUILT_IN_SOURCES = [
  {
    sourceType: CALENDAR_EVENT_SOURCE_TYPES.LIVE_TRAINING,
    labelKey: "calendarView.details.sourceType.liveTraining",
    checkboxClassName:
      "border-primary-700 data-[state=checked]:border-primary-700 data-[state=checked]:bg-primary-700 data-[state=checked]:text-white",
  },
  {
    sourceType: CALENDAR_EVENT_SOURCE_TYPES.COURSE_DUE_DATE,
    labelKey: "calendarView.details.sourceType.courseDueDate",
    checkboxClassName:
      "border-warning-600 data-[state=checked]:border-warning-600 data-[state=checked]:bg-warning-600 data-[state=checked]:text-white",
  },
  {
    sourceType: CALENDAR_EVENT_SOURCE_TYPES.MICROSOFT_OUTLOOK,
    labelKey: "calendarView.details.sourceType.microsoftOutlook",
    checkboxClassName:
      "border-[#0078d4] data-[state=checked]:border-[#0078d4] data-[state=checked]:bg-[#0078d4] data-[state=checked]:text-white",
  },
  {
    sourceType: CALENDAR_EVENT_SOURCE_TYPES.GOOGLE_CALENDAR,
    labelKey: "calendarView.details.sourceType.googleCalendar",
    checkboxClassName:
      "border-[#188038] data-[state=checked]:border-[#188038] data-[state=checked]:bg-[#188038] data-[state=checked]:text-white",
  },
] as const;

export function CalendarSidebar({
  availableSourceTypes,
  canManageSubscriptions,
  onManageSubscriptions,
}: CalendarSidebarProps) {
  const { t } = useTranslation();
  const hiddenSourceTypes = useCalendarViewStore((state) => state.hiddenSourceTypes);
  const setSourceTypeVisibility = useCalendarViewStore((state) => state.setSourceTypeVisibility);
  const visibleSources = BUILT_IN_SOURCES.filter(({ sourceType }) =>
    availableSourceTypes.includes(sourceType),
  );

  return (
    <aside className="flex shrink-0 flex-col gap-mds-16 self-start rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-12 max-lg:w-full lg:max-h-full lg:w-64 lg:overflow-y-auto">
      <CalendarSidebarSection
        title={t("calendarView.sidebar.myCalendars")}
        testId={CALENDAR_HANDLES.SOURCE_LEGEND}
      >
        <ul className="flex flex-wrap gap-x-mds-8 lg:flex-col lg:flex-nowrap">
          {visibleSources.map(({ sourceType, labelKey, checkboxClassName }) => {
            const checkboxId = `calendar-source-${sourceType}`;

            return (
              <li key={sourceType} className={CALENDAR_SIDEBAR_ROW_CLASS_NAME}>
                <Checkbox
                  id={checkboxId}
                  checked={!hiddenSourceTypes.includes(sourceType)}
                  onCheckedChange={(checked) =>
                    setSourceTypeVisibility(sourceType, checked === true)
                  }
                  className={checkboxClassName}
                />
                <label
                  htmlFor={checkboxId}
                  className="min-w-0 flex-1 cursor-pointer truncate text-mds-body-sm text-mds-text-body"
                >
                  {t(labelKey)}
                </label>
              </li>
            );
          })}
        </ul>
      </CalendarSidebarSection>

      <CalendarSubscriptionsSection
        canManageSubscriptions={canManageSubscriptions}
        onManageSubscriptions={onManageSubscriptions}
      />
    </aside>
  );
}
