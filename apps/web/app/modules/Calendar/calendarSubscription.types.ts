import type {
  GetCalendarSubscriptionsResponse,
  GetVisibleCalendarSubscriptionsResponse,
} from "~/api/generated-api";
import type { Option } from "~/components/ui/multiselect";

export type ManagedCalendarSubscription = GetCalendarSubscriptionsResponse["data"][number];

export type VisibleCalendarSubscription = GetVisibleCalendarSubscriptionsResponse["data"][number];

export type CalendarSubscriptionFormValues = {
  name: string;
  feedUrl: string;
  defaultColor: string;
  isAlwaysVisible: boolean;
  visibilityScope: ManagedCalendarSubscription["visibilityScope"];
  groups: Option[];
  users: Option[];
};
