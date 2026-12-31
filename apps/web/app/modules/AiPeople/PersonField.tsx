import { Anchor } from "@radix-ui/react-popover";
import { Check, LoaderCircle, UserRound } from "lucide-react";
import { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { PersonMention } from "~/components/PersonMention";
import { Popover, PopoverContent } from "~/components/ui/popover";
import { Textarea, type TextareaProps } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";

import { hasPastedMention, resolvePastedPeople } from "./pastedPeople";
import { usePersonSelection, type PersonChoice } from "./personContext";
import { containsUnselectedPerson, mentionAtCaret, personText } from "./personText";

type Props = Omit<TextareaProps, "onChange" | "value"> & {
  value: string;
  onValueChange: (value: string) => void;
  onPendingChange?: (pending: boolean) => void;
  /** Shown while the field has focus, instead of the hint about selecting people. */
  focusedPlaceholder?: string;
};
export const PersonField = forwardRef<HTMLTextAreaElement, Props>(function PersonField(
  {
    value,
    onValueChange,
    onPendingChange,
    onKeyDown,
    onSelect,
    onFocus,
    onBlur,
    focusedPlaceholder,
    ...props
  },
  ref,
) {
  const { t } = useTranslation();
  const selection = usePersonSelection();
  const formatted = personText(value, selection?.people ?? [], t("aiPerson.unavailable"));
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [index, setIndex] = useState(0);
  const [matches, setMatches] = useState<{ key: string; people: PersonChoice[] }>();
  const input = useRef<HTMLTextAreaElement | null>(null);
  const highlightLayer = useRef<HTMLDivElement>(null);
  const hasMentions = formatted.spans.length > 0;
  useLayoutEffect(() => {
    const textarea = input.current;
    const layer = highlightLayer.current;
    if (!hasMentions || !textarea || !layer) return;
    const sync = () => {
      // Match the native editing viewport, including the space reserved for its scrollbar.
      layer.style.width = textarea.clientWidth + "px";
      layer.scrollTop = textarea.scrollTop;
      layer.scrollLeft = textarea.scrollLeft;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [hasMentions]);
  const latest = useRef({ value, selection });
  latest.current = { value, selection };
  const pasteRequest = useRef<AbortController>();
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      pasteRequest.current?.abort();
    };
  }, []);
  const listId = useId();
  const hintId = useId();
  const active =
    focused && !dismissed && selection?.available && !props.disabled
      ? mentionAtCaret(formatted, caret)
      : undefined;
  const query = active?.query;
  const scope = selection?.scopeId;
  useEffect(() => {
    if (!query?.trim() || !scope) return;
    const controller = new AbortController();
    setIndex(0);
    setError(false);
    setMatches(undefined);
    const timer = setTimeout(() => {
      void latest.current.selection
        ?.search(query.slice(0, 100), controller.signal)
        .then((people) => {
          if (!controller.signal.aborted) setMatches({ key: query, people });
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true);
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, scope]);
  const needsSelection =
    !!selection?.available && containsUnselectedPerson(value, selection.people);
  useEffect(() => {
    onPendingChange?.(busy || needsSelection);
    return () => onPendingChange?.(false);
  }, [busy, needsSelection, onPendingChange]);
  const options = matches?.key === query ? (matches?.people ?? []) : [];
  function focusAt(next: number) {
    requestAnimationFrame(() => {
      if (!input.current) return;
      input.current.focus();
      input.current.setSelectionRange(next, next);
      setCaret(next);
    });
  }
  async function pick(person: PersonChoice) {
    if (!selection || !active || busy) return;
    setBusy(true);
    setError(false);
    try {
      const bound = await selection.bind(person.id);
      if (
        !alive.current ||
        latest.current.value !== value ||
        latest.current.selection?.scopeId !== scope
      )
        return;
      const separator = formatted.visible.slice(active.end).startsWith(" ") ? "" : " ";
      onValueChange(formatted.replace(active.start, active.end, bound.ref + separator));
      setDismissed(true);
      focusAt(active.start + bound.displayName.length + 1 + separator.length);
    } catch {
      if (alive.current) setError(true);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  const describedBy =
    [props["aria-describedby"], selection?.available ? hintId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;
  let statusLabel = t("aiPerson.loading");
  if (!query?.trim()) statusLabel = t("aiPerson.query");
  else if (matches && !busy) statusLabel = t("aiPerson.empty");
  if (error) statusLabel = t("aiPerson.failed");
  const field = (
    <Textarea
      {...props}
      placeholder={
        focused && selection?.available
          ? (focusedPlaceholder ?? t("aiPerson.hint"))
          : props.placeholder
      }
      aria-describedby={describedBy}
      className={cn(
        props.className,
        formatted.spans.length > 0 &&
          "relative z-10 bg-transparent text-transparent caret-foreground selection:bg-primary-200/50",
      )}
      onPaste={(event) => {
        props.onPaste?.(event);
        if (event.defaultPrevented || !selection?.available || busy || props.readOnly) return;
        const element = event.currentTarget;
        const start = element.selectionStart;
        const end = element.selectionEnd;
        let pasted = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
        if (element.maxLength >= 0)
          pasted = pasted.slice(
            0,
            Math.max(0, element.maxLength - formatted.visible.length + end - start),
          );
        const preceding = formatted.visible.slice(0, start);
        if (!hasPastedMention(pasted, preceding)) return;
        event.preventDefault();
        const draft = formatted.replace(start, end, pasted);
        const controller = new AbortController();
        pasteRequest.current = controller;
        setBusy(true);
        onPendingChange?.(true);
        setError(false);
        setDismissed(true);
        onValueChange(draft);
        const current = () =>
          alive.current &&
          !controller.signal.aborted &&
          latest.current.selection?.scopeId === selection.scopeId &&
          (latest.current.value === draft || latest.current.value === value);
        void resolvePastedPeople(pasted, selection, controller.signal, preceding)
          .then((result) => {
            if (!current()) return;
            onValueChange(formatted.replace(start, end, result.raw));
            setDismissed(result.firstUnresolvedEnd === undefined);
            if (document.activeElement === element)
              focusAt(start + (result.firstUnresolvedEnd ?? pasted.length));
          })
          .catch(() => {
            if (!current()) return;
            setError(true);
            setDismissed(false);
            if (document.activeElement === element) focusAt(start + pasted.indexOf("@") + 1);
          })
          .finally(() => {
            if (alive.current && pasteRequest.current === controller) {
              setBusy(false);
              pasteRequest.current = undefined;
            }
          });
      }}
      onScroll={(event) => {
        if (highlightLayer.current) {
          highlightLayer.current.scrollTop = event.currentTarget.scrollTop;
          highlightLayer.current.scrollLeft = event.currentTarget.scrollLeft;
        }
        props.onScroll?.(event);
      }}
      onClick={(event) => {
        const element = event.currentTarget;
        if (element.selectionStart === element.selectionEnd) {
          const mention = formatted.spans.find(
            (span) => element.selectionStart > span.start && element.selectionStart < span.end,
          );
          if (mention) element.setSelectionRange(mention.start, mention.end);
        }
        props.onClick?.(event);
      }}
      value={formatted.visible}
      ref={(element) => {
        input.current = element;
        if (typeof ref === "function") ref(element);
        else if (ref) ref.current = element;
      }}
      aria-controls={active ? listId : undefined}
      aria-activedescendant={active && options[index] ? listId + index : undefined}
      readOnly={busy || props.readOnly}
      onFocus={(event) => {
        setFocused(true);
        setCaret(event.currentTarget.selectionStart);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onSelect={(event) => {
        setCaret(event.currentTarget.selectionStart);
        onSelect?.(event);
      }}
      onChange={(event) => {
        const next = event.currentTarget;
        setCaret(next.selectionStart);
        setDismissed(false);
        onValueChange(formatted.edit(next.value, next.selectionStart));
      }}
      onKeyDown={(event) => {
        if (active && !event.nativeEvent.isComposing) {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setDismissed(true);
            return;
          }
          if (["ArrowDown", "ArrowUp"].includes(event.key) && options.length) {
            event.preventDefault();
            setIndex(
              (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length,
            );
            return;
          }
          if (
            (event.key === "Enter" && !event.shiftKey) ||
            (event.key === "Tab" && options[index])
          ) {
            event.preventDefault();
            if (options[index]) void pick(options[index]);
            return;
          }
        }
        onKeyDown?.(event);
      }}
    />
  );
  if (!selection) return field;
  return (
    <>
      <Popover open={!!active}>
        <Anchor asChild>
          <div className="relative min-w-0">
            {formatted.spans.length > 0 && (
              <div
                aria-hidden="true"
                ref={highlightLayer}
                className={cn(
                  "pointer-events-none absolute inset-0 w-full whitespace-pre-wrap break-words rounded-md border px-3 py-2 text-sm",
                  props.className,
                  "absolute z-0 block min-h-0 overflow-hidden border-transparent bg-transparent text-foreground shadow-none [&_[data-person-mention]]:[font-weight:inherit] [&_[data-person-mention]]:[-webkit-text-stroke:0.2px_currentColor]",
                )}
              >
                {formatted.spans.map((span, index) => (
                  <span key={span.rawStart}>
                    {formatted.visible.slice(formatted.spans[index - 1]?.end ?? 0, span.start)}
                    <PersonMention>{formatted.visible.slice(span.start, span.end)}</PersonMention>
                  </span>
                ))}
                {formatted.visible.slice(formatted.spans[formatted.spans.length - 1].end)}
                {"\u200b"}
              </div>
            )}
            {field}
          </div>
        </Anchor>
        <PopoverContent
          align="start"
          side="top"
          data-vaul-no-drag
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            setDismissed(true);
          }}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          portalContainer={input.current?.closest<HTMLElement>("[data-vaul-drawer]") ?? undefined}
          className="z-[80] max-h-[35dvh] w-72 max-w-[calc(100vw-2rem)] overflow-auto p-1.5"
        >
          <div role="listbox" aria-label={t("aiPerson.search")} id={listId}>
            {options.map((person, position) => (
              <button
                type="button"
                role="option"
                aria-selected={position === index}
                tabIndex={-1}
                key={person.id}
                id={listId + position}
                disabled={busy}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => void pick(person)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-neutral-50",
                  position === index && "bg-neutral-50",
                )}
              >
                <UserRound aria-hidden className="size-4 shrink-0 text-neutral-500" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{person.displayName}</span>
                  {person.description && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {person.description}
                    </span>
                  )}
                </span>
                {position === index && <Check aria-hidden className="size-3.5" />}
              </button>
            ))}
          </div>
          {(!options.length || error || busy) && (
            <p
              role="status"
              className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground"
            >
              {((!!query && !matches && !error) || busy) && (
                <LoaderCircle aria-hidden className="size-3 animate-spin" />
              )}
              {statusLabel}
            </p>
          )}
        </PopoverContent>
      </Popover>
      {selection.available && (
        <span id={hintId} className="sr-only">
          {t(needsSelection && !active ? "aiPerson.choose" : "aiPerson.hint")}
        </span>
      )}
    </>
  );
});
