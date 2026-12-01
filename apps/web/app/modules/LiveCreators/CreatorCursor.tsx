import { MousePointer2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useLiveCreator } from "./liveCreatorContext";

export function CreatorCursor({ itemId, field }: { itemId?: string; field?: string }) {
  const session = useLiveCreator();
  const { t } = useTranslation();
  const active = session?.snapshot.activeField;
  if (
    !itemId ||
    session?.snapshot.status !== "generating" ||
    (active?.itemId ?? session.activeItemId) !== itemId ||
    (field && !active?.path.includes(field))
  )
    return null;
  return (
    <span className="pointer-events-none inline-flex items-center gap-1 rounded bg-primary-50 px-1.5 py-0.5 text-xs text-primary-700">
      <MousePointer2 className="size-3" aria-hidden="true" />
      {t("liveCreator.writing")}
    </span>
  );
}
