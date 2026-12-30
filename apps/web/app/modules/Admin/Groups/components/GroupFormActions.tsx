import { useNavigate } from "@remix-run/react";
import { useTranslation } from "react-i18next";

import { Icon } from "~/components/Icon";
import { Button } from "~/components/ui/button";

import { GROUP_FORM_HANDLES } from "../../../../../e2e/data/groups/handles";

type GroupFormActionsProps = { onSubmit: () => void };

export function GroupFormActions({ onSubmit }: GroupFormActionsProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <>
      <Button
        type="button"
        data-testid={GROUP_FORM_HANDLES.CANCEL_BUTTON}
        variant="outline"
        onClick={() => navigate("/admin/groups")}
        className="gap-2"
      >
        <Icon name="IconX" className="size-5" /> {t("adminGroupsView.newGroup.cancel")}
      </Button>
      <Button
        type="button"
        data-testid={GROUP_FORM_HANDLES.SUBMIT_BUTTON}
        variant="primary"
        onClick={onSubmit}
        className="gap-2"
      >
        <Icon name="Checkmark" className="size-5" /> {t("adminGroupsView.newGroup.submit")}
      </Button>
    </>
  );
}
