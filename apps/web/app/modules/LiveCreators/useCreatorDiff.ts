import { useContext } from "react";
import { useTranslation } from "react-i18next";

import { describeCreatorChange } from "./creatorChangeDetails";
import { CreatorNamesContext, useCreatorView } from "./creatorViewContext";
import { useLiveCreator } from "./liveCreatorContext";
import { useCreatorItemStatus } from "./useCreatorItem";

/** What the draft changes in one saved element, for showing it in the element itself. */
export function useCreatorDiff(id?: string) {
  const { t } = useTranslation();
  const session = useLiveCreator();
  const { originals } = useCreatorView();
  const names = useContext(CreatorNamesContext);
  const getStatus = useCreatorItemStatus();
  const snapshot = session?.snapshot;
  const item = snapshot?.items.find((entry) => entry.id === id);
  const before = id === undefined ? undefined : originals.get(id);
  // A half-written value would look like a removal.
  const isWriting = snapshot?.status === "generating" && snapshot.activeField?.itemId === id;
  const rows =
    item && before && !isWriting && getStatus(item) === "changed"
      ? describeCreatorChange({ kind: item.kind, before, after: item.value, names, t })
      : [];
  return {
    row: (key: string) => rows.find((entry) => entry.key === key),
    /** Differences the element does not show by itself. None may stay invisible. */
    rowsExcept: (shown: string[]) =>
      rows.filter((entry) => entry.detailsOnly || !shown.includes(entry.key)),
  };
}

/** Who a new email step writes to. The step shows its email, but not its recipients. */
export function useNewRecipients(id: string) {
  const { t } = useTranslation();
  const session = useLiveCreator();
  const names = useContext(CreatorNamesContext);
  const getStatus = useCreatorItemStatus();
  const item = session?.snapshot.items.find((entry) => entry.id === id);
  if (!item || item.value.type !== "send_email" || getStatus(item) !== "new") return undefined;
  return describeCreatorChange({ kind: item.kind, after: item.value, names, t }).find(
    ({ key }) => key === "recipients",
  );
}
