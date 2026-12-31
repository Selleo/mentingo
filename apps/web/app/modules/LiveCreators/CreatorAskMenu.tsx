import { Command as CommandPrimitive } from "cmdk";
import { ArrowUp, LoaderCircle, Sparkles } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Command, CommandGroup, CommandItem, CommandList } from "~/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { cn } from "~/lib/utils";

import { creatorAskActions } from "./creatorAskActions";

import type { LiveCreatorItem } from "./liveCreator.types";
import type { ReactElement, SyntheticEvent } from "react";

const ITEM_CLASS_NAME =
  "cursor-pointer gap-mds-8 rounded-mds-field-sm px-mds-8 py-mds-8 text-sm text-mds-text data-[selected=true]:bg-primary-100 data-[selected=true]:text-primary-700 [&_svg]:size-4 [&_svg]:text-primary-700";

// The menu belongs to an element of the draft, which has its own clicks, drags and shortcuts.
const keepInMenu = (event: SyntheticEvent) => event.stopPropagation();

/** Quick requests for one element, opened right where the element is. */
export function CreatorAskMenu({
  label,
  title,
  kind,
  item,
  pending = false,
  disabled = false,
  testId,
  className,
  onSend,
  rationale,
  sources = [],
  children,
}: {
  label: string;
  title?: string;
  kind?: LiveCreatorItem["kind"];
  /** The element as the draft has it, if there is a draft. */
  item?: LiveCreatorItem;
  pending?: boolean;
  disabled?: boolean;
  testId: string;
  className?: string;
  onSend: (text: string) => void;
  /** Why AI suggests this change. */
  rationale?: string | null;
  sources?: readonly string[];
  /** Opens the menu instead of the AI icon. */
  children?: ReactElement;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const name = t("liveCreator.ask.action", { name: label });
  const request = query.trim();
  const actions = creatorAskActions(item?.kind ?? kind, item)
    .map((action) => ({ ...action, text: t(`liveCreator.ask.actions.${action.id}`) }))
    .filter(({ text }) => text.toLocaleLowerCase().includes(request.toLocaleLowerCase()));

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };
  const send = (text: string) => {
    if (!text) return;
    onSend(text);
    changeOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild data-testid={testId} onClick={keepInMenu}>
        {children ?? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("size-8 shrink-0 text-primary-700 hover:bg-primary-50", className)}
            aria-label={name}
            title={title ?? name}
            aria-busy={pending}
            disabled={disabled || pending}
          >
            {pending ? (
              <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />
            ) : (
              <Sparkles aria-hidden className="size-4" />
            )}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={16}
        data-testid="live-creator-ask-menu"
        aria-label={name}
        onClick={keepInMenu}
        onPointerDown={keepInMenu}
        onKeyDown={keepInMenu}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="w-80 overflow-hidden rounded-mds-card border-mds-border bg-mds-bg-surface p-0 shadow-xl"
      >
        {(rationale || sources.length > 0) && (
          <div className="space-y-mds-4 border-b border-mds-border px-mds-16 py-mds-12 text-sm leading-5 text-mds-text-body">
            {rationale && <p>{rationale}</p>}
            {sources.length > 0 && (
              <p className="break-words text-xs text-mds-text-muted">{sources.join(", ")}</p>
            )}
          </div>
        )}
        <Command shouldFilter={false} className="bg-transparent">
          <div className="flex items-center gap-mds-8 border-b border-mds-border py-mds-8 pl-mds-16 pr-mds-8">
            <CommandPrimitive.Input
              value={query}
              onValueChange={setQuery}
              aria-label={name}
              placeholder={t("liveCreator.ask.placeholder")}
              onKeyDown={(event) => {
                // Without a matching action, Enter sends the author's own words.
                if (event.key !== "Enter" || actions.length || event.nativeEvent.isComposing)
                  return;
                event.preventDefault();
                event.stopPropagation();
                send(request);
              }}
              className="h-8 min-w-0 flex-1 bg-transparent text-sm text-mds-text outline-none placeholder:text-mds-text-muted"
            />
            <Button
              type="button"
              size="icon"
              className="size-8 shrink-0 rounded-full"
              disabled={!request}
              aria-label={t("liveCreator.ask.send")}
              onClick={() => send(request)}
            >
              <ArrowUp aria-hidden className="size-4" />
            </Button>
          </div>
          <CommandList className="max-h-[min(20rem,calc(var(--radix-popover-content-available-height)-4rem))]">
            <CommandGroup className="p-mds-8">
              {actions.map(({ id: actionId, icon: ActionIcon, text }) => (
                <CommandItem
                  key={actionId}
                  value={actionId}
                  className={ITEM_CLASS_NAME}
                  onSelect={() => send(text)}
                >
                  <ActionIcon aria-hidden />
                  {text}
                </CommandItem>
              ))}
              {request && !actions.length && (
                <p className="px-mds-8 py-mds-4 text-sm text-mds-text-muted">
                  {t("liveCreator.ask.ownRequest")}
                </p>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
