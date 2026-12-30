import AiMentorLessonForm from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/AiMentorLessonForm";

import { DraftFormCard } from "./LessonDraftForms";
import { LessonForm, type LessonFormProps, useLessonForm } from "./LessonForm";

export function DraftAiMentorForm(props: LessonFormProps) {
  const session = useLessonForm(props);
  const { courseId, chapter, lesson, language, baseLanguage } = props.target;
  return (
    <AiMentorLessonForm
      chapterToEdit={chapter}
      lessonToEdit={lesson}
      baseLanguageLesson={language === baseLanguage ? lesson : null}
      language={language}
      baseLanguage={baseLanguage}
      setSelectedLesson={session.close}
      setContentTypeToDisplay={session.close}
      inline={{
        courseId,
        commit: session.commit,
        render: (fields, submit, pending, avatarDirty) => (
          <LessonForm
            session={session}
            kicker={props.kicker}
            submit={submit}
            disabled={pending}
            extraDirty={avatarDirty}
          >
            <DraftFormCard>{fields}</DraftFormCard>
          </LessonForm>
        ),
      }}
    />
  );
}
