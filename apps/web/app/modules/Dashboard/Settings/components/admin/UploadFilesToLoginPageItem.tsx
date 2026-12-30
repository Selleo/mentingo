import { useTranslation } from "react-i18next";

import { Icon } from "~/components/Icon";
import { Button } from "~/components/ui/button";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import type { GetLoginPageFilesResponse } from "~/api/generated-api";

export type LoginPageResource = GetLoginPageFilesResponse["resources"][number];

interface UploadFilesToLoginPageItemProps {
  resource: LoginPageResource;
  onPreview: (resource: LoginPageResource) => void;
  onDelete: (resource: LoginPageResource) => void;
}

export const UploadFilesToLoginPageItem = ({
  resource,
  onPreview,
  onDelete,
}: UploadFilesToLoginPageItemProps) => {
  const { t } = useTranslation();

  return (
    <div
      className="flex items-center justify-between gap-mds-12 rounded-mds-field border border-mds-border bg-mds-bg-surface px-mds-12 py-mds-8 transition-colors duration-mds-control hover:border-primary-200"
      data-testid={SETTINGS_PAGE_HANDLES.loginPageFileItem(resource.name)}
    >
      <div className="flex min-w-0 items-center gap-mds-12">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-mds-field-sm bg-primary-50 text-primary-700">
          <Icon name="Article" className="size-4" />
        </div>
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onPreview(resource)}
            className="block w-full truncate text-left text-xs font-medium text-mds-text underline-offset-2 hover:underline"
            data-testid={SETTINGS_PAGE_HANDLES.loginPageFilePreview(resource.name)}
          >
            {resource.name}
          </button>
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        type="button"
        className="size-8 text-destructive hover:bg-red-100 hover:text-destructive"
        aria-label={t("common.button.delete")}
        onClick={() => onDelete(resource)}
        data-testid={SETTINGS_PAGE_HANDLES.loginPageFileDelete(resource.name)}
      >
        <Icon name="TrashIcon" className="size-4" />
      </Button>
    </div>
  );
};
