import {
  ArrowRightLeft,
  ArrowRightToLine,
  Archive,
  Bell,
  CheckCircle2,
  CirclePlus,
  Copy,
  Download,
  KeyRound,
  Languages,
  LogIn,
  LogOut,
  MailPlus,
  Pencil,
  Play,
  Power,
  PowerOff,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Tags,
  Trash2,
  type LucideIcon,
  Upload,
  Users2,
} from "lucide-react";

import type { ActivityLogActionType as SharedActivityLogActionType } from "@repo/shared";
import type i18next from "i18next";
import type { GetActivityLogsResponse } from "~/api/generated-api";

export type ActivityLogItem = GetActivityLogsResponse["data"][number];
export type ActivityLogActionType = SharedActivityLogActionType;

export type ActivityLogActionConfig = {
  icon: LucideIcon;
  badgeClassName: string;
  iconClassName: string;
};

const defaultActionConfig: ActivityLogActionConfig = {
  icon: Pencil,
  badgeClassName: "border-neutral-200 bg-neutral-50 text-neutral-700",
  iconClassName: "text-blue-700",
};

export const activityLogActionConfig: Record<ActivityLogActionType, ActivityLogActionConfig> = {
  save_automation_draft: {
    icon: Save,
    badgeClassName: "border-blue-200 bg-blue-50 text-blue-700",
    iconClassName: "text-blue-700",
  },
  simulate_automation: {
    icon: Play,
    badgeClassName: "border-violet-200 bg-violet-50 text-violet-700",
    iconClassName: "text-violet-700",
  },
  apply_automation: {
    icon: Send,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  enable_automation: {
    icon: Power,
    badgeClassName: "border-green-200 bg-green-50 text-green-700",
    iconClassName: "text-green-700",
  },
  disable_automation: {
    icon: PowerOff,
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-700",
    iconClassName: "text-amber-700",
  },
  duplicate_automation: {
    icon: Copy,
    badgeClassName: "border-indigo-200 bg-indigo-50 text-indigo-700",
    iconClassName: "text-indigo-700",
  },
  archive_automation: {
    icon: Archive,
    badgeClassName: "border-slate-200 bg-slate-50 text-slate-700",
    iconClassName: "text-slate-700",
  },
  create: {
    icon: CirclePlus,
    badgeClassName: "border-green-200 bg-green-50 text-green-700",
    iconClassName: "text-green-700",
  },
  update: {
    icon: Pencil,
    badgeClassName: "border-blue-200 bg-blue-50 text-blue-700",
    iconClassName: "text-blue-700",
  },
  bulk_course_category_update: {
    icon: Tags,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  bulk_course_status_update: {
    icon: ArrowRightLeft,
    badgeClassName: "border-cyan-200 bg-cyan-50 text-cyan-700",
    iconClassName: "text-cyan-700",
  },
  delete: {
    icon: Trash2,
    badgeClassName: "border-red-200 bg-red-50 text-red-700",
    iconClassName: "text-red-700",
  },
  login: {
    icon: LogIn,
    badgeClassName: "border-violet-200 bg-violet-50 text-violet-700",
    iconClassName: "text-violet-700",
  },
  login_failed: {
    icon: ShieldAlert,
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
    iconClassName: "text-amber-700",
  },
  logout: {
    icon: LogOut,
    badgeClassName: "border-pink-200 bg-pink-50 text-pink-700",
    iconClassName: "text-pink-700",
  },
  enroll_course: {
    icon: ArrowRightToLine,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  unenroll_course: {
    icon: ArrowRightLeft,
    badgeClassName: "border-orange-200 bg-orange-50 text-orange-700",
    iconClassName: "text-orange-700",
  },
  start_course: {
    icon: Play,
    badgeClassName: "border-sky-200 bg-sky-50 text-sky-700",
    iconClassName: "text-sky-700",
  },
  group_assignment: {
    icon: Users2,
    badgeClassName: "border-indigo-200 bg-indigo-50 text-indigo-700",
    iconClassName: "text-indigo-700",
  },
  users_import: {
    icon: Users2,
    badgeClassName: "border-cyan-200 bg-cyan-50 text-cyan-700",
    iconClassName: "text-cyan-700",
  },
  publish_email_template: {
    icon: Send,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  archive_email_template: {
    icon: Archive,
    badgeClassName: "border-slate-200 bg-slate-50 text-slate-700",
    iconClassName: "text-slate-700",
  },
  restore_email_template: {
    icon: RotateCcw,
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
    iconClassName: "text-amber-700",
  },
  add_email_template_language: {
    icon: Languages,
    badgeClassName: "border-teal-200 bg-teal-50 text-teal-700",
    iconClassName: "text-teal-700",
  },
  remove_email_template_language: {
    icon: Trash2,
    badgeClassName: "border-orange-200 bg-orange-50 text-orange-700",
    iconClassName: "text-orange-700",
  },
  send_password_reset_email: {
    icon: KeyRound,
    badgeClassName: "border-sky-200 bg-sky-50 text-sky-700",
    iconClassName: "text-sky-700",
  },
  resend_password_creation_email: {
    icon: MailPlus,
    badgeClassName: "border-teal-200 bg-teal-50 text-teal-700",
    iconClassName: "text-teal-700",
  },
  complete_lesson: {
    icon: CheckCircle2,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  complete_course: {
    icon: CheckCircle2,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  complete_chapter: {
    icon: CheckCircle2,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  expire_certificate: {
    icon: Archive,
    badgeClassName: "border-slate-200 bg-slate-50 text-slate-700",
    iconClassName: "text-slate-700",
  },
  reset_certificate: {
    icon: RotateCcw,
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
    iconClassName: "text-amber-700",
  },
  view_announcement: {
    icon: Bell,
    badgeClassName: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700",
    iconClassName: "text-fuchsia-700",
  },
  enroll_learning_path: {
    icon: ArrowRightToLine,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  start_learning_path: {
    icon: Play,
    badgeClassName: "border-sky-200 bg-sky-50 text-sky-700",
    iconClassName: "text-sky-700",
  },
  complete_learning_path: {
    icon: CheckCircle2,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  play_scorm: {
    icon: Play,
    badgeClassName: "border-sky-200 bg-sky-50 text-sky-700",
    iconClassName: "text-sky-700",
  },
  complete_scorm: {
    icon: CheckCircle2,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  export: {
    icon: Upload,
    badgeClassName: "border-indigo-200 bg-indigo-50 text-indigo-700",
    iconClassName: "text-indigo-700",
  },
  import: {
    icon: Download,
    badgeClassName: "border-teal-200 bg-teal-50 text-teal-700",
    iconClassName: "text-teal-700",
  },
  start_course_draft: {
    icon: Pencil,
    badgeClassName: "border-sky-200 bg-sky-50 text-sky-700",
    iconClassName: "text-sky-700",
  },
  publish_course_version: {
    icon: Send,
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    iconClassName: "text-emerald-700",
  },
  discard_course_draft: {
    icon: Trash2,
    badgeClassName: "border-orange-200 bg-orange-50 text-orange-700",
    iconClassName: "text-orange-700",
  },
  force_course_version_switch: {
    icon: ArrowRightLeft,
    badgeClassName: "border-violet-200 bg-violet-50 text-violet-700",
    iconClassName: "text-violet-700",
  },
};

export const getActivityLogActionConfig = (actionType: ActivityLogActionType) =>
  activityLogActionConfig[actionType] ?? defaultActionConfig;

export const getActivityLogActionLabel = (
  t: typeof i18next.t,
  actionType: ActivityLogActionType | string | null,
) => {
  if (!actionType) return t("activityLogsView.fallbacks.unknown");

  return t(`activityLogsView.actions.${actionType}`, { defaultValue: actionType });
};

export const getActivityLogEntityLabel = (t: typeof i18next.t, resourceType: string | null) => {
  if (!resourceType) return t("activityLogsView.fallbacks.unknown");

  return t(`activityLogsView.entity.${resourceType}`, { defaultValue: resourceType });
};

export type ActivityLogDetailSection = {
  key: "before" | "after" | "context";
  value: unknown;
};

export type ActivityLogMetadataPayload = {
  before?: unknown | null;
  after?: unknown | null;
  context?: unknown | null;
  operation?: string | null;
  changedFields?: unknown[] | null;
};

const activityLogDetailKeys = ["before", "after", "context"] as const;

export const getActivityLogDetailSections = (
  metadata: ActivityLogMetadataPayload | null | undefined,
): ActivityLogDetailSection[] => {
  if (metadata == null || typeof metadata !== "object" || Array.isArray(metadata)) {
    return [];
  }

  return activityLogDetailKeys.flatMap((key) => {
    const value = metadata[key as keyof ActivityLogMetadataPayload];

    if (value === null || value === undefined) {
      return [];
    }

    return [{ key, value }];
  });
};
