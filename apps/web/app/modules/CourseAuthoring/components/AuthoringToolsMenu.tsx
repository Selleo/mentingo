import { FileUp, Plus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { type ReactNode, useCallback, useId, useState } from "react";

import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { cn } from "~/lib/utils";

import { useAuthoringPopupRef } from "../hooks/useAuthoringPopupRef";
export const TOOLS_VIEW = { ROOT: "root", IMAGES: "images", SCOPE: "scope" } as const;
type ToolsView = (typeof TOOLS_VIEW)[keyof typeof TOOLS_VIEW];

const VIEW_WIDTH_PX: Record<ToolsView, number> = {
  [TOOLS_VIEW.ROOT]: 320,
  [TOOLS_VIEW.IMAGES]: 448,
  [TOOLS_VIEW.SCOPE]: 448,
};

const viewWidth = (view: ToolsView) =>
  typeof window === "undefined"
    ? VIEW_WIDTH_PX[view]
    : Math.min(VIEW_WIDTH_PX[view], window.innerWidth - 32);

export const MENU_ROW_CLASS =
  "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-primary-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50";

export const MenuIcon = ({ children }: { children: ReactNode }) => (
  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
    {children}
  </span>
);

export const ToggleRow = ({
  icon,
  label,
  help,
  checked,
  disabled,
  onToggle,
}: {
  icon: ReactNode;
  label: string;
  help?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) => {
  const helpId = useId();
  return (
    <button
      type="button"
      aria-label={label}
      aria-describedby={help ? helpId : undefined}
      className="flex min-h-10 w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50"
      disabled={disabled}
      aria-pressed={checked}
      onClick={onToggle}
    >
      <span className={cn("shrink-0", checked ? "text-primary-700" : "text-neutral-500")}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-neutral-900">{label}</span>
        {help && (
          <span id={helpId} className="block whitespace-normal text-xs text-neutral-500">
            {help}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "relative h-[18px] w-8 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary-600" : "bg-neutral-200",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-3.5 rounded-full bg-white shadow-sm transition-transform",
            checked ? "translate-x-4" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
};

export function AuthoringFileRow({
  inputId,
  label,
  help,
  disabled,
  children,
}: {
  inputId: string;
  label: string;
  help?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={inputId}
      className={cn(
        MENU_ROW_CLASS,
        "cursor-pointer focus-within:ring-2 focus-within:ring-inset focus-within:ring-primary-500",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <MenuIcon>
        <FileUp className="size-4" aria-hidden="true" />
      </MenuIcon>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-neutral-900">{label}</span>
        {help && <span className="block text-xs text-neutral-500">{help}</span>}
      </span>
      {children}
    </label>
  );
}
export function AuthoringToolGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <p className="px-2.5 pb-1.5 pt-3 text-xs font-medium text-neutral-500">{label}</p>
      <div className="mx-1 mb-1 divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200">
        {children}
      </div>
    </>
  );
}
export function AuthoringToolsMenu({
  open,
  onOpenChange: setOpen,
  disabled,
  label,
  testId,
  view = TOOLS_VIEW.ROOT,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  label: string;
  testId: string;
  view?: ToolsView;
  children: ReactNode;
}) {
  const [drawerPortalContainer, setDrawerPortalContainer] = useState<HTMLElement | null>(null);
  const shouldReduceMotion = useReducedMotionConfig();
  const setPopupRef = useAuthoringPopupRef(useCallback(() => setOpen(false), [setOpen]));
  const setTriggerRef = useCallback((element: HTMLButtonElement | null) => {
    setDrawerPortalContainer(element?.closest<HTMLElement>("[data-vaul-drawer]") ?? null);
  }, []);

  const width = viewWidth(view);
  const transition = shouldReduceMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.8 };
  const direction = view === TOOLS_VIEW.SCOPE ? 1 : -1;

  return (
    <Popover modal={false} open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={setTriggerRef}
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 rounded-lg text-neutral-700 hover:bg-primary-50 hover:text-primary-700 data-[state=open]:bg-primary-50 data-[state=open]:text-primary-700"
          disabled={disabled}
          aria-label={label}
          data-testid={testId}
          data-vaul-no-drag
          onPointerDown={(event) => event.stopPropagation()}
        >
          <Plus
            className="size-5 transition-transform duration-200 [[data-state=open]>&]:rotate-45"
            aria-hidden="true"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={setPopupRef}
        portalContainer={drawerPortalContainer}
        align="start"
        sideOffset={8}
        data-course-authoring-popup
        data-vaul-no-drag
        className="pointer-events-auto z-[70] w-auto min-h-0 overflow-hidden rounded-xl border-neutral-200 bg-white p-0 shadow-xl"
        onEscapeKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <motion.div
          data-course-authoring-view
          className="relative min-h-0 overflow-hidden"
          layout="size"
          initial={false}
          animate={{ width }}
          transition={transition}
        >
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            <motion.div
              key={view}
              custom={direction}
              style={{ width }}
              initial={shouldReduceMotion ? false : { opacity: 0, x: direction * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, x: direction * -24 }}
              transition={
                shouldReduceMotion ? { duration: 0 } : { duration: 0.18, ease: "easeOut" }
              }
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </PopoverContent>
    </Popover>
  );
}
