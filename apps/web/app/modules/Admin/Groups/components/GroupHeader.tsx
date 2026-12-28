import { useTranslation } from "react-i18next";

import { Icon } from "~/components/Icon";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { Button } from "~/components/ui/button";

import type { ReactNode } from "react";

type CreatePageHeaderProps = {
  title: string | ReactNode;
  handlePublish: (e?: React.MouseEvent<HTMLButtonElement>) => void;
  handleCancel: () => void;
  headingTestId?: string;
  cancelButtonTestId?: string;
  submitButtonTestId?: string;
};

export const GroupHeader = ({
  title,
  handlePublish,
  handleCancel,
  headingTestId,
  cancelButtonTestId,
  submitButtonTestId,
}: CreatePageHeaderProps) => {
  const { t } = useTranslation();

  return (
    <PageHeader
      title={title}
      headingTestId={headingTestId}
      actions={
        <>
          <Button
            data-testid={cancelButtonTestId}
            variant="outline"
            onClick={handleCancel}
            className="flex w-full items-center justify-center gap-2 md:w-fit"
          >
            <Icon name="IconX" className="size-5" /> {t("adminGroupsView.newGroup.cancel")}
          </Button>
          <Button
            data-testid={submitButtonTestId}
            variant="primary"
            onClick={handlePublish}
            className="flex w-full items-center justify-center gap-2 md:w-fit"
          >
            <Icon name="Checkmark" className="size-5" /> {t("adminGroupsView.newGroup.submit")}
          </Button>
        </>
      }
    />
  );
};
