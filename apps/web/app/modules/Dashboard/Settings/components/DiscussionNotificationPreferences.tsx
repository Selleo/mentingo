import { DISCUSSION_NOTIFICATION_PREFERENCES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useUpdateNotificationPreferences } from "~/api/mutations/useUpdateNotificationPreferences";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";

import { SettingItem } from "./SettingItem";
import { SettingsSection } from "./SettingsSection";

import type { UserSettings } from "../types";
import type { DiscussionNotificationPreference } from "@repo/shared";

const PREFERENCES: { preference: DiscussionNotificationPreference; translationKey: string }[] = [
  { preference: DISCUSSION_NOTIFICATION_PREFERENCES.REPLY_IN_APP, translationKey: "replyInApp" },
  { preference: DISCUSSION_NOTIFICATION_PREFERENCES.REPLY_EMAILS, translationKey: "replyEmails" },
  {
    preference: DISCUSSION_NOTIFICATION_PREFERENCES.MENTION_EMAILS,
    translationKey: "mentionEmails",
  },
];

type DiscussionNotificationPreferencesProps = {
  settings: UserSettings;
  isStacked?: boolean;
};

export function DiscussionNotificationPreferences({
  settings,
  isStacked,
}: DiscussionNotificationPreferencesProps) {
  const { t } = useTranslation();
  const { mutate: updatePreferences, isPending } = useUpdateNotificationPreferences();

  return (
    <SettingsSection
      isStacked={isStacked}
      data-testid={SETTINGS_PAGE_HANDLES.DISCUSSION_NOTIFICATIONS_CARD}
      title={t("discussionNotifications.preferences.title")}
      contentClassName="flex flex-col divide-y divide-mds-border"
    >
      {PREFERENCES.map(({ preference, translationKey }) => {
        const isEnabled = settings[preference] !== false;

        return (
          <SettingItem
            key={preference}
            id={preference}
            label={t(`discussionNotifications.preferences.${translationKey}.label`)}
            description={t(`discussionNotifications.preferences.${translationKey}.description`)}
            checked={isEnabled}
            disabled={isPending}
            tooltipTranslationKey="discussionNotifications.preferences.saving"
            testId={SETTINGS_PAGE_HANDLES.discussionNotificationSwitch(preference)}
            onCheckedChange={() => updatePreferences({ [preference]: !isEnabled })}
          />
        );
      })}
    </SettingsSection>
  );
}
