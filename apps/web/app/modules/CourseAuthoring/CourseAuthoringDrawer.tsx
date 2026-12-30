import { Maximize2, Minimize2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "~/components/ui/drawer";
import { cn } from "~/lib/utils";

import { COURSE_AUTHORING_HANDLES } from "../../../e2e/data/curriculum/handles";

import { useRegisterCreatorDrawer } from "./authoringSessionVisibility";

import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
} from "react";

type CourseAuthoringDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  background?: ReactNode;
  headerAction?: ReactNode;
  courseLayout?: boolean;
  keepMounted?: boolean;
  animateClose?: boolean;
  contentRef?: RefObject<HTMLDivElement>;
};

const MIN_DRAWER_HEIGHT = 360;
const MAX_DRAWER_HEIGHT_RATIO = 0.9;
const RESIZE_STEP = 48;

/** Lets the focused authoring popup consume Escape before Vaul dismisses the drawer. */
const handleAuthoringDrawerEscape = (event: KeyboardEvent) => {
  if (!(event.target instanceof Element)) return;
  const popup = event.target.closest("[data-course-authoring-popup]");
  if (!popup) return;
  event.preventDefault();
  popup.dispatchEvent(new Event("course-authoring-popup-escape"));
};

/** Provides the same drawer, resize controls, and conversation layout for both authoring flows. */
export const CourseAuthoringDrawer = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  background,
  headerAction,
  courseLayout = false,
  keepMounted = false,
  animateClose = false,
  contentRef,
}: CourseAuthoringDrawerProps) => {
  useRegisterCreatorDrawer(open);
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!animateClose) return;
    if (open) {
      setLeaving(true);
      return;
    }
    const timer = window.setTimeout(() => setLeaving(false), 250);
    return () => window.clearTimeout(timer);
  }, [animateClose, open]);
  const [drawerHeight, setDrawerHeight] = useState<number | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const internalDrawerRef = useRef<HTMLDivElement>(null);
  const drawerRef = contentRef ?? internalDrawerRef;
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // A force-mounted Vaul dialog hides the curriculum from screen readers even
  // after closing. Keep only the conversation mounted while reviewing a proposal.
  const [sessionHost] = useState(() => {
    if (!keepMounted || typeof document === "undefined") return null;
    const host = document.createElement("div");
    host.className = "h-full min-w-0";
    return host;
  });
  const attachSession = useCallback(
    (parent: HTMLDivElement | null) => {
      if (!sessionHost) return;
      if (parent) parent.appendChild(sessionHost);
      else sessionHost.remove();
    },
    [sessionHost],
  );

  useEffect(
    () => () => {
      resizeCleanupRef.current?.();
    },
    [],
  );
  useEffect(() => {
    if (!open) resizeCleanupRef.current?.();
  }, [open]);

  /** Caps the drawer at ninety percent of the viewport while remaining usable on short screens. */
  const getMaxDrawerHeight = () =>
    Math.min(
      window.innerHeight,
      Math.max(MIN_DRAWER_HEIGHT, Math.round(window.innerHeight * MAX_DRAWER_HEIGHT_RATIO)),
    );

  /** Clamps a requested drawer height to the current viewport bounds. */
  const clampDrawerHeight = (height: number) =>
    Math.min(Math.max(height, MIN_DRAWER_HEIGHT), getMaxDrawerHeight());

  /** Starts pointer resizing from the grab handle and restores global interaction styles on exit. */
  const handleResizeStart = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    event.preventDefault();
    event.stopPropagation();
    resizeCleanupRef.current?.();
    setExpanded(false);
    setDrawerHeight(clampDrawerHeight(window.innerHeight - event.clientY));
    const previousBodyCursor = document.body.style.cursor;
    const previousHtmlCursor = document.documentElement.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "ns-resize";
    document.documentElement.style.cursor = "ns-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (moveEvent: PointerEvent) => {
      setDrawerHeight(clampDrawerHeight(window.innerHeight - moveEvent.clientY));
    };
    /** Ends pointer resizing for both normal release and browser cancellation. */
    const handlePointerUp = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      document.body.style.cursor = previousBodyCursor;
      document.documentElement.style.cursor = previousHtmlCursor;
      document.body.style.userSelect = previousUserSelect;
      resizeCleanupRef.current = null;
    };

    resizeCleanupRef.current = handlePointerUp;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
  };

  /** Adjusts the drawer height from the keyboard without starting Vaul’s swipe gesture. */
  const handleResizeKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    let nextHeight: number | null = null;
    const currentHeight =
      drawerHeight ?? drawerRef.current?.getBoundingClientRect().height ?? getMaxDrawerHeight();
    switch (event.key) {
      case "ArrowUp":
        nextHeight = currentHeight + RESIZE_STEP;
        break;
      case "ArrowDown":
        nextHeight = currentHeight - RESIZE_STEP;
        break;
      case "Home":
        nextHeight = MIN_DRAWER_HEIGHT;
        break;
      case "End":
        nextHeight = getMaxDrawerHeight();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    setExpanded(false);
    setDrawerHeight(clampDrawerHeight(nextHeight));
  };

  return (
    <Drawer open={open} modal={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      {background}
      {sessionHost && createPortal(children, sessionHost)}
      {(open || leaving) && (
        <DrawerContent
          ref={drawerRef}
          forceMount={leaving || undefined}
          renderOverlay={open}
          data-testid={COURSE_AUTHORING_HANDLES.DRAWER}
          overlayClassName="z-[49] bg-[rgba(0,0,0,0.3)]"
          onEscapeKeyDown={handleAuthoringDrawerEscape}
          onOpenAutoFocus={() => closeButtonRef.current?.focus({ preventScroll: true })}
          style={!expanded && drawerHeight !== null ? { height: `${drawerHeight}px` } : undefined}
          className={cn(
            "scrollbar-hide overflow-visible rounded-t-2xl border-neutral-200 bg-white p-0 shadow-2xl [&>div:first-child]:hidden",
            !open &&
              "pointer-events-none motion-safe:animate-out motion-safe:slide-out-to-bottom-full motion-safe:duration-200",
            {
              "h-[90dvh]": expanded,
              "h-[min(48rem,82dvh)]": !expanded && courseLayout,
              "h-[min(32rem,82dvh)]": !expanded && !courseLayout,
            },
          )}
          aria-hidden={!open}
        >
          <DrawerTitle className="sr-only">{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{description}</DrawerDescription>
          <div
            data-vaul-no-drag
            className={cn(
              "relative flex h-12 shrink-0 items-center justify-center border-b border-neutral-100 pt-mds-8 sm:h-10 sm:pt-0",
              courseLayout && "border-mds-border sm:h-12",
            )}
          >
            <button
              type="button"
              data-vaul-no-drag
              data-testid={COURSE_AUTHORING_HANDLES.RESIZE_HANDLE}
              aria-label={t("courseAuthoring.conversation.resize", {
                defaultValue: "Resize drawer",
              })}
              onPointerDown={handleResizeStart}
              onKeyDown={handleResizeKeyDown}
              className="group absolute inset-0 flex h-full w-full cursor-ns-resize touch-none items-start justify-center pt-mds-4 sm:items-center sm:pt-0"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-1 w-10 rounded-full bg-neutral-300 transition-colors group-hover:bg-neutral-500",
                  courseLayout && "hidden md:block",
                )}
              />
            </button>
            <div className="pointer-events-auto absolute left-2 z-10 max-w-[calc(100%-7rem)] sm:max-w-[calc(50%-2rem)]">
              {headerAction ?? (
                <span className="body-sm-md truncate px-2 text-neutral-950">{title}</span>
              )}
            </div>
            <div className="pointer-events-auto absolute right-2 z-10 flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                data-testid={COURSE_AUTHORING_HANDLES.RESIZE_TOGGLE}
                onClick={() => setExpanded((value) => !value)}
                aria-label={t(
                  expanded
                    ? "courseAuthoring.conversation.collapse"
                    : "courseAuthoring.conversation.expand",
                )}
              >
                {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </Button>
              <Button
                ref={closeButtonRef}
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => onOpenChange(false)}
                aria-label={t("courseAuthoring.conversation.close")}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
          <div ref={attachSession} data-vaul-no-drag className="min-h-0 flex-1 overflow-hidden">
            {!sessionHost && <div className="h-full min-w-0">{children}</div>}
          </div>
        </DrawerContent>
      )}
    </Drawer>
  );
};
