import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateLiveTrainingMaxParallelSessions } from "~/api/mutations/admin/useUpdateLiveTrainingMaxParallelSessions";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

type LiveTrainingMaxParallelSessionsSettingProps = {
  value: number;
};

export function LiveTrainingMaxParallelSessionsSetting({
  value,
}: LiveTrainingMaxParallelSessionsSettingProps) {
  const { t } = useTranslation();
  const [currentValue, setCurrentValue] = useState(String(value));
  const { mutate: updateMaxParallelSessions, isPending } =
    useUpdateLiveTrainingMaxParallelSessions();

  useEffect(() => {
    setCurrentValue(String(value));
  }, [value]);

  const parsedValue = Number(currentValue);
  const normalizedValue = Number.isNaN(parsedValue) ? value : Math.max(1, Math.floor(parsedValue));
  const isDirty = normalizedValue !== value;

  const handleSave = () => {
    updateMaxParallelSessions({ liveTrainingMaxParallelSessions: normalizedValue });
  };

  return (
    <SettingsSection
      id="live-training-max-parallel-sessions"
      title={t("adminPreferences.field.liveTrainingMaxParallelSessions")}
      description={t("adminPreferences.field.liveTrainingMaxParallelSessionsDescription")}
      contentClassName="flex items-center lg:justify-end"
    >
      <Label htmlFor="liveTrainingMaxParallelSessions" className="sr-only">
        {t("adminPreferences.field.liveTrainingMaxParallelSessions")}
      </Label>
      <div className="flex w-full items-center gap-mds-8 lg:w-auto">
        <Input
          id="liveTrainingMaxParallelSessions"
          type="number"
          min={1}
          step={1}
          value={currentValue}
          disabled={isPending}
          data-testid={SETTINGS_PAGE_HANDLES.LIVE_TRAINING_MAX_PARALLEL_SESSIONS_INPUT}
          onChange={(event) => setCurrentValue(event.target.value)}
          onBlur={() => setCurrentValue(String(normalizedValue))}
          className="w-full sm:w-64"
        />
        {isDirty && (
          <Button
            type="button"
            disabled={isPending}
            onClick={handleSave}
            data-testid={SETTINGS_PAGE_HANDLES.LIVE_TRAINING_MAX_PARALLEL_SESSIONS_SAVE}
          >
            {t("common.button.save")}
          </Button>
        )}
      </div>
    </SettingsSection>
  );
}
