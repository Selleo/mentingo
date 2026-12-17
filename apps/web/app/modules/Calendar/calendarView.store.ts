import { match } from "ts-pattern";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { CalendarEventSourceType } from "@repo/shared";

export const CALENDAR_VIEWS = {
  MONTH: "month",
  WEEK: "week",
  DAY: "day",
} as const;

export type CalendarView = (typeof CALENDAR_VIEWS)[keyof typeof CALENDAR_VIEWS];

type CalendarViewStore = {
  view: CalendarView;
  hiddenSourceTypes: CalendarEventSourceType[];
  setView: (view: CalendarView) => void;
  setSourceTypeVisibility: (sourceType: CalendarEventSourceType, isVisible: boolean) => void;
};

export const useCalendarViewStore = create<CalendarViewStore>()(
  persist(
    (set) => ({
      view: CALENDAR_VIEWS.MONTH,
      hiddenSourceTypes: [],
      setView: (view) => set({ view }),
      setSourceTypeVisibility: (sourceType, isVisible) =>
        set((state) => ({
          hiddenSourceTypes: match(isVisible)
            .with(true, () =>
              state.hiddenSourceTypes.filter((hiddenType) => hiddenType !== sourceType),
            )
            .with(false, () => [...new Set([...state.hiddenSourceTypes, sourceType])])
            .exhaustive(),
        })),
    }),
    { name: "calendar-view-storage" },
  ),
);
