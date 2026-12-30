import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import type { LessonEditingPresence, LessonEditor } from "@repo/shared";

const MAX_VISIBLE_EDITORS = 3;

const fullName = ({ firstName, lastName }: LessonEditor) => `${firstName} ${lastName}`.trim();

type LessonEditorsProps = Pick<LessonEditingPresence, "editors">;

/** Shows who else has the lesson open for editing, or that the author has it open twice. */
export function LessonEditors({ editors }: LessonEditorsProps) {
  const { t } = useTranslation();
  const { data: currentUser } = useCurrentUser();

  if (!currentUser) return null;

  const others = editors.filter(({ id }) => id !== currentUser.id);
  const currentEditor = editors.find(({ id }) => id === currentUser.id);

  const isOwnTab = !others.length;

  if (isOwnTab && (currentEditor?.tabs ?? 0) < 2) return null;

  const people = isOwnTab && currentEditor ? [currentEditor] : others;
  const visible = people.slice(0, MAX_VISIBLE_EDITORS);
  const hiddenCount = people.length - visible.length;
  const heading = isOwnTab
    ? t("studentLessonView.inline.presenceOwnTab")
    : t("studentLessonView.inline.presence");
  const label = isOwnTab ? heading : `${heading}: ${people.map(fullName).join(", ")}`;

  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className="flex shrink-0 cursor-default items-center -space-x-2 rounded-full"
            data-testid={LEARNING_HANDLES.INLINE_PRESENCE}
          >
            {visible.map((editor) => (
              <span key={editor.id} className="relative">
                <EditorAvatar editor={editor} className="size-8 ring-2 ring-mds-bg-surface" />
                {isOwnTab ? (
                  <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full bg-primary-700 text-white ring-2 ring-mds-bg-surface">
                    <Copy aria-hidden className="size-2.5" />
                  </span>
                ) : (
                  <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-success-500 ring-2 ring-mds-bg-surface" />
                )}
              </span>
            ))}
            {hiddenCount > 0 && (
              <span className="relative grid size-8 place-items-center rounded-full bg-primary-700 text-xs font-semibold text-white ring-2 ring-mds-bg-surface">
                +{hiddenCount}
              </span>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          align="end"
          className="flex flex-col gap-mds-8 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-12 text-mds-text shadow-md"
        >
          <p className="text-xs font-medium text-mds-text-muted">{heading}</p>
          {!isOwnTab &&
            people.map((editor) => (
              <div key={editor.id} className="flex items-center gap-mds-8">
                <EditorAvatar editor={editor} className="size-6" />
                <span className="text-sm font-medium">{fullName(editor)}</span>
              </div>
            ))}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function EditorAvatar({ editor, className }: { editor: LessonEditor; className?: string }) {
  return (
    <Avatar aria-hidden className={className}>
      <AvatarImage src={editor.profilePictureUrl ?? undefined} alt="" className="object-cover" />
      <AvatarFallback className="bg-primary-100 text-xs font-semibold text-primary-700">
        {`${editor.firstName.charAt(0)}${editor.lastName.charAt(0)}`.toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}
