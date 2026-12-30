import { useNavigate } from "@remix-run/react";
import { useRef } from "react";

/** Lets a saved form leave the page while `UnsavedChangesExitGuard` still sees it as dirty. */
export function useNavigateAfterSave() {
  const navigate = useNavigate();
  const isNavigatingAfterSave = useRef(false);

  const navigateAfterSave = (path: string) => {
    isNavigatingAfterSave.current = true;
    try {
      navigate(path);
    } finally {
      isNavigatingAfterSave.current = false;
    }
  };

  return { isNavigatingAfterSave, navigateAfterSave };
}
