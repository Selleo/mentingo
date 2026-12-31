import { useParams } from "@remix-run/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAutomationTemplates } from "~/api/queries/useAutomationTemplates";

import { describeCreatorChange } from "./creatorChangeDetails";
import { creatorItemPresentation } from "./creatorItemPresentation";
import { CreatorNamesContext, CreatorViewContext } from "./creatorViewContext";
import { useCreatorNames } from "./useCreatorNames";
import { useCreatorOriginals } from "./useCreatorOriginals";

import type { CreatorSubject, CreatorView } from "./creatorViewContext";
import type { LiveCreatorItem, LiveCreatorSnapshot } from "./liveCreator.types";
import type { ReactNode } from "react";

/** Marks the AI panel, so using it does not stop the draft from following AI. */
const CREATOR_PANEL_ATTRIBUTE = "data-creator-panel";

// The draft shows what goes away after everything else.
const byReadingOrder = (left: LiveCreatorItem, right: LiveCreatorItem) =>
  Number(left.operation === "delete") - Number(right.operation === "delete") ||
  creatorItemPresentation(left).order - creatorItemPresentation(right).order;

/** Holds what the author looks at, separately from the draft, which belongs to the session. */
export function CreatorViewProvider({
  snapshot,
  children,
}: {
  snapshot: LiveCreatorSnapshot;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [panelOpen, setPanelOpen] = useState(true);
  const [focus, setFocus] = useState<{ id: string; nonce: number }>();
  const focusCount = useRef(0);
  const [currentId, setCurrentId] = useState<string>();
  const [subject, askAbout] = useState<CreatorSubject>();
  const [request, setRequest] = useState<CreatorView["request"]>();
  const [following, setFollowing] = useState(true);
  const [observed, setObserved] = useState(snapshot);
  const [suggestion, setSuggestion] = useState<{ text: string; nonce: number }>();
  const originals = useCreatorOriginals(snapshot);
  const names = useCreatorNames(snapshot.domain, snapshot.items, originals);
  const { items, changedItemIds } = snapshot;
  const changes = useMemo(
    () =>
      items
        .filter((item) => !changedItemIds || changedItemIds.includes(item.id))
        .filter((item) => {
          const before = originals.get(item.id);
          // AI can restore an element it changed before. Nothing is left to review then.
          return (
            item.operation === "delete" ||
            !before ||
            describeCreatorChange({ kind: item.kind, before, after: item.value, names, t }).length >
              0
          );
        })
        .sort(byReadingOrder),
    [items, changedItemIds, originals, names, t],
  );
  const { id: savedAutomationId } = useParams();
  const isAutomation = snapshot.domain === "automations";
  const templates = useAutomationTemplates(isAutomation).data;
  const working = snapshot.status === "generating";

  if (snapshot.sequence > observed.sequence) {
    setObserved(snapshot);
    if (working && observed.status !== "generating") setFollowing(true);
  }

  useEffect(() => {
    if (!working) return;
    const stopFollowing = (event: Event) => {
      if (event.target instanceof Element && !event.target.closest(`[${CREATOR_PANEL_ATTRIBUTE}]`))
        setFollowing(false);
    };
    window.addEventListener("wheel", stopFollowing, { passive: true, capture: true });
    window.addEventListener("pointerdown", stopFollowing, true);
    return () => {
      window.removeEventListener("wheel", stopFollowing, true);
      window.removeEventListener("pointerdown", stopFollowing, true);
    };
  }, [working]);

  const opensAtChange = useRef(!working);
  const focusItem = useCallback((id: string) => {
    opensAtChange.current = false;
    // On small screens the panel covers the requested element.
    setPanelOpen(false);
    focusCount.current += 1;
    setFocus({ id, nonce: focusCount.current });
    setCurrentId(id);
  }, []);
  // A reopened draft starts at its first change, which can be far down the page. Until the saved
  // version is loaded, a restored element still looks like one.
  const firstChange = changes[0];
  const isFirstChangeKnown =
    firstChange && (isAutomation || !firstChange.baseRevision || originals.has(firstChange.id));
  useEffect(() => {
    if (working) opensAtChange.current = false;
    if (!opensAtChange.current || !isFirstChangeKnown) return;
    focusItem(firstChange.id);
    setPanelOpen(true);
  }, [focusItem, working, isFirstChangeKnown, firstChange?.id]);
  // A short request can finish before the page follows it, so its first change is shown at the end.
  const itemsBefore = useRef<LiveCreatorItem[]>();
  const showResult = useRef<() => void>();
  showResult.current = () => {
    if (working) {
      itemsBefore.current ??= items;
      return;
    }
    const before = itemsBefore.current;
    itemsBefore.current = undefined;
    if (!before || !following) return;
    const known = new Map(before.map((item) => [item.id, JSON.stringify(item)]));
    const changed = changes.find((item) => known.get(item.id) !== JSON.stringify(item));
    if (changed) focusItem(changed.id);
  };
  useEffect(() => showResult.current?.(), [working]);
  const suggestInstruction = useCallback((text: string) => {
    setSuggestion((previous) => ({ text, nonce: (previous?.nonce ?? 0) + 1 }));
    setPanelOpen(true);
  }, []);
  const requestChange = useCallback((about: CreatorSubject, text: string) => {
    setRequest((previous) => ({ about, text, nonce: (previous?.nonce ?? 0) + 1 }));
  }, []);
  const clearFocus = useCallback(() => setFocus(undefined), []);
  const isNew = useCallback(
    (item: LiveCreatorItem) => {
      if (item.kind === "settings") return false;
      if (!isAutomation) return !item.baseRevision;
      if (item.kind === "emailTemplate")
        return Boolean(
          templates &&
            !templates.some(
              ({ reference }) => reference.type === "custom" && reference.id === item.id,
            ),
        );
      // Until the saved workflow is loaded, nothing can be called new.
      if (savedAutomationId && !originals.has(savedAutomationId)) return false;
      return !originals.has(item.id);
    },
    [isAutomation, originals, savedAutomationId, templates],
  );

  const view = useMemo(
    () => ({
      panelOpen,
      setPanelOpen,
      focus,
      focusItem,
      clearFocus,
      currentId,
      subject,
      askAbout,
      request,
      requestChange,
      following,
      setFollowing,
      changes,
      suggestion,
      suggestInstruction,
      originals,
      isNew,
    }),
    [
      panelOpen,
      focus,
      focusItem,
      clearFocus,
      currentId,
      subject,
      request,
      requestChange,
      following,
      changes,
      suggestion,
      suggestInstruction,
      originals,
      isNew,
    ],
  );
  return (
    <CreatorViewContext.Provider value={view}>
      <CreatorNamesContext.Provider value={names}>{children}</CreatorNamesContext.Provider>
    </CreatorViewContext.Provider>
  );
}
