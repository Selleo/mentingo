import { Globe2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  AuthoringToolGroup,
  AuthoringToolsMenu,
  ToggleRow,
} from "~/modules/CourseAuthoring/components/AuthoringToolsMenu";

import { CreatorSources } from "./CreatorSources";

import type { LiveCreatorSnapshot } from "./liveCreator.types";
import type { useChangeCreatorSource } from "~/api/mutations/liveCreators/useChangeCreatorSource";

export function CreatorTools({
  snapshot,
  disabled,
  mutation,
  open,
  onOpenChange,
  research,
  onResearchChange,
}: {
  snapshot: LiveCreatorSnapshot;
  disabled: boolean;
  mutation: ReturnType<typeof useChangeCreatorSource>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  research: boolean;
  onResearchChange: (next: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <AuthoringToolsMenu
      label={t("courseAuthoring.tools.open")}
      testId="live-creator-tools"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="max-h-[min(50dvh,var(--radix-popover-content-available-height))] overflow-auto p-1.5">
        <CreatorSources snapshot={snapshot} disabled={disabled} mutation={mutation} />
        {snapshot.domain === "competencies" && (
          <AuthoringToolGroup label={t("courseAuthoring.tools.aiSection")}>
            <ToggleRow
              icon={<Globe2 className="size-4" aria-hidden="true" />}
              label={t("courseAuthoring.tools.webSearch")}
              help={t("courseAuthoring.tools.webSearchHelp")}
              checked={research}
              disabled={disabled}
              onToggle={() => onResearchChange(!research)}
            />
          </AuthoringToolGroup>
        )}
      </div>
    </AuthoringToolsMenu>
  );
}
