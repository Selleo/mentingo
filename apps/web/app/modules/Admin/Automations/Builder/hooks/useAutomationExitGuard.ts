import { useBeforeUnload, useBlocker } from "@remix-run/react";

import { useNavigateAfterSave } from "~/hooks/useNavigateAfterSave";

export function useAutomationExitGuard(hasUnsavedChanges: boolean) {
  const { isNavigatingAfterSave, navigateAfterSave } = useNavigateAfterSave();
  const blocker = useBlocker(() => hasUnsavedChanges && !isNavigatingAfterSave.current);

  useBeforeUnload((event) => {
    if (!hasUnsavedChanges) return;

    event.preventDefault();
    event.returnValue = "";
  });

  return { blocker, navigateAfterSave };
}
