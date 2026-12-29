import { ENTITY_TYPES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useInlineLesson, type InlineLesson } from "~/api/queries/useInlineLesson";
import Viewer from "~/components/RichText/Viever";
import { RICH_TEXT_VIEWER_VARIANT } from "~/components/RichText/viewerTypes";
import { SAVE_STATUS } from "~/modules/Editing/editableDocument.types";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { InlineLessonTitle } from "./InlineLessonTitle";
import { InlineSaveStatus } from "./InlineSaveStatus";
import { LessonBlockInserter } from "./LessonBlockInserter";
import { LESSON_PROSE_CLASS_NAME } from "./LessonContentRenderer";
import { useInlineLessonSession } from "./useInlineLessonSession";

import type { SupportedLanguages } from "@repo/shared";

type InlineLessonEditorProps = {
  routeId: string;
  userId: string;
  language: SupportedLanguages;
  kicker: React.ReactNode;
  fallback: React.ReactNode;
};

export default function InlineLessonEditor({
  routeId,
  userId,
  language,
  kicker,
  fallback,
}: InlineLessonEditorProps) {
  const { t } = useTranslation();
  const { data, isError } = useInlineLesson(routeId, language, userId);
  if (!data && isError)
    return (
      <>
        <p role="status">{t("studentLessonView.inline.unavailable")}</p>
        {fallback}
      </>
    );
  if (!data) return <p role="status">{t("studentLessonView.inline.loading")}</p>;
  return <EditingSession routeId={routeId} initial={data} userId={userId} kicker={kicker} />;
}

type EditingSessionProps = Pick<InlineLessonEditorProps, "routeId" | "userId" | "kicker"> & {
  initial: InlineLesson;
};

function EditingSession({ routeId, initial, userId, kicker }: EditingSessionProps) {
  const { t } = useTranslation();
  const {
    editor,
    state,
    editable,
    recovery,
    resolveRecovery,
    tiptap,
    setTiptap,
    body,
    changeBody,
    editors,
  } = useInlineLessonSession(routeId, userId, initial);
  const { base, value, status, conflict } = state;
  return (
    <section
      className="flex min-w-0 flex-col gap-mds-16"
      data-testid={LEARNING_HANDLES.INLINE_EDITOR}
    >
      <div className="flex min-w-0 flex-col gap-mds-8">
        <InlineSaveStatus
          editor={editor}
          kicker={kicker}
          status={status}
          isDraft={base.versionMinor === null}
          editors={editors}
          invalid={!value.title.trim()}
          recovery={Boolean(recovery)}
          resolveRecovery={resolveRecovery}
          conflictTitle={conflict?.title}
          preview={
            conflict && (
              <Viewer variant={RICH_TEXT_VIEWER_VARIANT.CONTENT} content={conflict.description} />
            )
          }
        />
        <InlineLessonTitle
          value={value.title}
          disabled={!editable}
          invalid={status === SAVE_STATUS.ERROR && !value.title.trim()}
          onChange={(title) => editor.update({ title }, null)}
          onBlur={() => {
            if (editable) void editor.flush();
          }}
        />
      </div>
      <LessonBlockInserter
        assetLibrary={{
          entityType: ENTITY_TYPES.LESSON,
          entityId: base.id,
          language: base.language,
        }}
        enabled={editable}
        editor={tiptap}
        onStructureChange={() => {
          if (!tiptap) return;
          changeBody(tiptap.getHTML(), true);
        }}
      >
        <Viewer
          variant={RICH_TEXT_VIEWER_VARIANT.CONTENT}
          onEditorReady={setTiptap}
          editable={editable}
          content={body}
          ariaLabel={t("studentLessonView.inline.body")}
          className={LESSON_PROSE_CLASS_NAME}
          onChange={changeBody}
          onSave={() => void editor.flush()}
          onBlur={() => {
            if (editable) void editor.flush();
          }}
        />
      </LessonBlockInserter>
    </section>
  );
}
