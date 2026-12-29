import { zodResolver } from "@hookform/resolvers/zod";
import { useParams } from "@remix-run/react";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCreateAiMentorLesson } from "~/api/mutations/admin/useCreateAiMentorLesson";
import { useDeleteLesson } from "~/api/mutations/admin/useDeleteLesson";
import { useUpdateAiMentorLesson } from "~/api/mutations/admin/useUpdateAiMentorLesson";
import { useUploadAiMentorAvatar } from "~/api/mutations/admin/useUploadAiMentorAvatar";
import { AI_JUDGE_CONFIGURATION_QUERY_KEY } from "~/api/queries/admin/useAiJudgeConfiguration";
import { AI_MENTOR_CONFIGURATION_QUERY_KEY } from "~/api/queries/admin/useAiMentorConfiguration";
import { COURSE_QUERY_KEY } from "~/api/queries/admin/useBetaCourse";
import { queryClient } from "~/api/queryClient";
import { useLeaveModal } from "~/context/LeaveModalContext";
import {
  type Chapter,
  ContentTypes,
  type Lesson,
} from "~/modules/Admin/EditCourse/EditCourse.types";
import { useDraftHandoffReset } from "~/modules/Admin/EditCourse/hooks/useDraftHandoffReset";
import { useLessonRevision } from "~/modules/Admin/EditCourse/hooks/useLessonRevision";

import {
  mapAiJudgeConfigurationDraftToBaseInput,
  mapAiJudgeConfigurationDraftToTranslationInput,
} from "../AiJudge/aiJudgeConfiguration.mappers";
import {
  mapAiMentorConfigurationDraftToBaseInput,
  mapAiMentorConfigurationDraftToTranslationInput,
} from "../AiMentorConfiguration/aiMentorConfiguration.mappers";
import { aiMentorLessonFormSchema } from "../validators/useAiMentorLessonFormSchema";

import {
  getAiMentorLessonFormDefaultValues,
  type LessonFormScope,
} from "./useAiMentorLessonForm.helpers";

import type { AiMentorLessonFormValues } from "../validators/useAiMentorLessonFormSchema";
import type { SupportedLanguages } from "@repo/shared";
import type { LessonCommit } from "~/api/mutations/useCommitLessonForm";

type AiMentorLessonFormProps = {
  commit?: (write: LessonCommit) => Promise<void>;
  chapterToEdit: Chapter | null;
  lessonToEdit: Lesson | null;
  setContentTypeToDisplay: (contentTypeToDisplay: string) => void;
  setOpenChapter?: (chapterId: string) => void;
  language: SupportedLanguages;
  baseLanguage: SupportedLanguages;
};

export const useAiMentorLessonForm = ({
  commit,
  chapterToEdit,
  lessonToEdit,
  setContentTypeToDisplay,
  setOpenChapter,
  language,
  baseLanguage,
}: AiMentorLessonFormProps) => {
  const { id: courseId } = useParams();
  const { t } = useTranslation();
  const { mutateAsync: createAiMentorLesson } = useCreateAiMentorLesson();
  const { mutateAsync: updateAiMentorLesson } = useUpdateAiMentorLesson();
  const { mutateAsync: deleteAiMentorLesson } = useDeleteLesson();
  const { mutateAsync: uploadAvatar } = useUploadAiMentorAvatar();
  const { isLeavingContent, setIsCurrectFormDirty } = useLeaveModal();
  const lessonFormScopeRef = useRef<LessonFormScope | null>(null);

  const form = useForm<AiMentorLessonFormValues>({
    resolver: zodResolver(aiMentorLessonFormSchema(t, !lessonToEdit)),
    defaultValues: getAiMentorLessonFormDefaultValues(lessonToEdit),
  });

  const { register } = form;
  const reset = useDraftHandoffReset(form, lessonToEdit?.id);
  const { follow, advance, getRevision } = useLessonRevision(form, lessonToEdit, language);
  register("aiMentorConfiguration");
  register("aiJudgeConfiguration");

  useEffect(() => {
    if (!lessonToEdit) return;

    const nextScope = { lessonId: lessonToEdit.id, language };
    const shouldKeepDirtyValues =
      lessonFormScopeRef.current?.lessonId === nextScope.lessonId &&
      lessonFormScopeRef.current.language === nextScope.language;

    const isDirty = Object.keys(form.formState.dirtyFields).length > 0;
    follow({ keepsEdits: shouldKeepDirtyValues && isDirty });
    reset(
      getAiMentorLessonFormDefaultValues(lessonToEdit),
      shouldKeepDirtyValues ? { keepDirtyValues: true } : undefined,
    );
    lessonFormScopeRef.current = nextScope;
  }, [follow, form, language, lessonToEdit, reset]);

  // The lesson is already saved by now, and the upload reports its own error. Failing the whole
  // save would make a retry conflict with the revision that was just written.
  const saveAvatar = (lessonId: string, file?: File | null) =>
    file === undefined ? undefined : uploadAvatar({ lessonId, file }).catch(() => undefined);

  const refreshConfigurations = (lessonId: string, refetchType: "none" | "active") => {
    for (const key of [AI_JUDGE_CONFIGURATION_QUERY_KEY, AI_MENTOR_CONFIGURATION_QUERY_KEY]) {
      void queryClient.invalidateQueries({ queryKey: [...key, lessonId], refetchType });
    }
  };

  const onSubmit = async (values: AiMentorLessonFormValues, file?: File | null) => {
    if (!chapterToEdit) return;

    const { aiJudgeConfiguration, aiMentorConfiguration, ...lessonValues } = values;

    const normalizedVoiceValues = {
      voiceMode: lessonValues.voiceMode,
      ttsPreset: lessonValues.ttsPreset,
      customTtsReference: lessonValues.customTtsReference?.trim() || null,
    };

    if (commit) {
      return commit(async ({ chapterId, lessonId, writeGuard, remap }) => {
        const common = {
          ...remap(lessonValues),
          ...normalizedVoiceValues,
          title: values.title.trim(),
          writeGuard,
        };
        if (!lessonId) {
          if (!aiMentorConfiguration || !aiJudgeConfiguration)
            throw new Error("studentLessonView.inline.invalidContent");
          const result = await createAiMentorLesson({
            data: {
              ...common,
              chapterId,
              aiMentorConfiguration:
                mapAiMentorConfigurationDraftToBaseInput(aiMentorConfiguration),
              aiJudgeConfiguration: mapAiJudgeConfigurationDraftToBaseInput(aiJudgeConfiguration),
            },
          });
          return result.data.id;
        }
        const mentor = form.formState.dirtyFields.aiMentorConfiguration
          ? aiMentorConfiguration
          : undefined;
        const judge = form.formState.dirtyFields.aiJudgeConfiguration
          ? aiJudgeConfiguration
          : undefined;
        const structural = language === baseLanguage;
        await updateAiMentorLesson({
          lessonId,
          data: {
            ...common,
            language,
            configuration:
              structural && (mentor || judge)
                ? {
                    mentor: mentor && remap(mapAiMentorConfigurationDraftToBaseInput(mentor)),
                    judge: judge && remap(mapAiJudgeConfigurationDraftToBaseInput(judge)),
                  }
                : undefined,
            translation:
              !structural && (mentor || judge)
                ? {
                    mentor:
                      mentor && remap(mapAiMentorConfigurationDraftToTranslationInput(mentor)),
                    judge: judge && remap(mapAiJudgeConfigurationDraftToTranslationInput(judge)),
                  }
                : undefined,
          },
        });
        await saveAvatar(lessonId, file);
        refreshConfigurations(lessonId, "none");
        void queryClient.invalidateQueries({ queryKey: ["threadMessages", { lessonId }] });
        return lessonId;
      });
    }

    try {
      if (lessonToEdit) {
        const { dirtyFields } = form.formState;
        const isBaseLanguage = language === baseLanguage;
        const mentor =
          isBaseLanguage && dirtyFields.aiMentorConfiguration ? aiMentorConfiguration : undefined;
        const judge =
          isBaseLanguage && dirtyFields.aiJudgeConfiguration ? aiJudgeConfiguration : undefined;

        await updateAiMentorLesson({
          data: {
            ...lessonValues,
            ...normalizedVoiceValues,
            language,
            expectedRevision: getRevision(),
            configuration:
              mentor || judge
                ? {
                    mentor: mentor && mapAiMentorConfigurationDraftToBaseInput(mentor),
                    judge: judge && mapAiJudgeConfigurationDraftToBaseInput(judge),
                  }
                : undefined,
          },
          lessonId: lessonToEdit.id,
        });
        await saveAvatar(lessonToEdit.id, file);
        refreshConfigurations(lessonToEdit.id, "active");
      } else {
        if (!aiMentorConfiguration || !aiJudgeConfiguration) return;

        await createAiMentorLesson({
          data: {
            ...lessonValues,
            ...normalizedVoiceValues,
            chapterId: chapterToEdit.id,
            aiMentorConfiguration: mapAiMentorConfigurationDraftToBaseInput(aiMentorConfiguration),
            aiJudgeConfiguration: mapAiJudgeConfigurationDraftToBaseInput(aiJudgeConfiguration),
          },
        });
        setOpenChapter && setOpenChapter(chapterToEdit.id);
      }

      if (!isLeavingContent) {
        setContentTypeToDisplay(ContentTypes.EMPTY);
      }
      setIsCurrectFormDirty(false);
      await queryClient.invalidateQueries({ queryKey: [COURSE_QUERY_KEY, { id: courseId }] });
      await queryClient.invalidateQueries({ queryKey: ["lesson", lessonToEdit?.id] });
      await queryClient.invalidateQueries({
        queryKey: ["threadMessages", { lessonId: lessonToEdit?.id }],
      });
    } catch (error) {
      console.error("Error creating/updating AI Mentor lesson:", error);
    }
  };

  const onDelete = async () => {
    if (!chapterToEdit?.id || !lessonToEdit?.id) {
      console.error("Course ID or Chapter ID is missing.");
      return;
    }

    try {
      await deleteAiMentorLesson({ chapterId: chapterToEdit?.id, lessonId: lessonToEdit.id });
      await queryClient.invalidateQueries({
        queryKey: [COURSE_QUERY_KEY, { id: courseId }],
      });
      setContentTypeToDisplay(ContentTypes.EMPTY);
    } catch (error) {
      console.error("Failed to delete AI Mentor lesson:", error);
    }
  };

  return {
    form,
    onSubmit,
    onDelete,
    onConfigurationSaved: advance,
  };
};
