import { Link } from "@remix-run/react";
import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { copyToClipboard } from "~/utils/copyToClipboard";

import { DIRECTORY_SYNC_NOTICE_TONES, DirectorySyncNotice } from "./DirectorySyncNotice";

import type { GetDirectorySyncSetupDetailsResponse } from "~/api/generated-api";

type SetupDetails = GetDirectorySyncSetupDetailsResponse["data"];

type DirectorySyncSetupGuideProps = {
  setupDetails: SetupDetails | undefined;
  isServiceAccountKeyMissing: boolean;
};

export function DirectorySyncSetupGuide({
  setupDetails,
  isServiceAccountKeyMissing,
}: DirectorySyncSetupGuideProps) {
  const { t } = useTranslation();

  if (isServiceAccountKeyMissing) {
    return (
      <DirectorySyncNotice
        tone={DIRECTORY_SYNC_NOTICE_TONES.WARNING}
        title={t("directorySync.setup.keyMissingTitle")}
      >
        <p className="text-mds-text-secondary">{t("directorySync.setup.keyMissingDescription")}</p>
        <Button asChild size="sm" variant="outline" className="mt-2">
          <Link to="/admin/envs">{t("directorySync.setup.openEnvs")}</Link>
        </Button>
      </DirectorySyncNotice>
    );
  }

  if (!setupDetails) return null;

  return <DirectorySyncSetupInstructions setupDetails={setupDetails} />;
}

/** The steps, client ID and scopes to grant in the Google Admin console. */
export function DirectorySyncSetupInstructions({ setupDetails }: { setupDetails: SetupDetails }) {
  const { t } = useTranslation();

  const setupSteps = [
    t("directorySync.setup.stepOpenAdminConsole"),
    t("directorySync.setup.stepAddClient"),
    t("directorySync.setup.stepSaveAndVerify"),
  ];

  return (
    <div className="flex flex-col gap-mds-16 rounded-mds-field border border-mds-border p-mds-16">
      <ol className="flex flex-col gap-mds-8">
        {setupSteps.map((setupStep, index) => (
          <li key={setupStep} className="flex gap-mds-8 text-xs leading-5 text-mds-text-secondary">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-mds-bg-subtle text-mds-button-sm font-semibold text-mds-text">
              {index + 1}
            </span>
            <span>{setupStep}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-mds-12">
        <SetupValue label={t("directorySync.setup.clientId")} value={setupDetails.clientId} />
        <SetupValue
          label={t("directorySync.setup.scopes")}
          value={setupDetails.scopes.join(",")}
          displayValue={setupDetails.scopes.join("\n")}
        />
      </div>
    </div>
  );
}

function SetupValue({
  label,
  value,
  displayValue = value,
}: {
  label: string;
  value: string;
  displayValue?: string;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 flex-col gap-mds-4">
      <p className="text-sm font-semibold text-mds-text">{label}</p>
      <div className="flex items-center gap-mds-8 rounded-mds-field-sm border border-mds-border bg-mds-bg-field py-mds-4 pl-mds-12 pr-mds-4">
        <code className="min-w-0 flex-1 whitespace-pre-line break-all text-xs leading-5 text-mds-text">
          {displayValue}
        </code>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 shrink-0 gap-1.5 px-2"
          onClick={() =>
            copyToClipboard(
              value,
              t("directorySync.toast.copySuccess"),
              t("directorySync.toast.copyError"),
            )
          }
        >
          <Copy className="size-4" aria-hidden="true" />
          {t("directorySync.setup.copy")}
        </Button>
      </div>
    </div>
  );
}
