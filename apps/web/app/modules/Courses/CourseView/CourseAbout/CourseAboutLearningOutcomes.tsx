import { MAX_COURSE_LEARNING_OUTCOMES, type SupportedLanguages } from "@repo/shared";
import { Check, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateCourse } from "~/api/mutations/admin/useUpdateCourse";
import { cn } from "~/lib/utils";
import { LearningPathEditableText } from "~/modules/LearningPaths/components/LearningPathEditableText";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";
import { useCourseAccessProvider } from "../../context/CourseAccessProvider";

import { CourseAboutCard } from "./CourseAboutCard";

import type { LucideIcon } from "lucide-react";

type CourseAboutLearningOutcomesProps = {
  canEdit: boolean;
  courseOutcomes: string[];
  idOrSlug: string;
  language: SupportedLanguages;
  Icon: LucideIcon;
  title: string;
};

const limitOutcomes = (outcomes: string[]) => outcomes.slice(0, MAX_COURSE_LEARNING_OUTCOMES);

const normalizeOutcomes = (outcomes: string[]) =>
  limitOutcomes(outcomes.map((outcome) => outcome.trim()).filter(Boolean));

const areOutcomesEqual = (first: string[], second: string[]) =>
  first.length === second.length && first.every((outcome, index) => outcome === second[index]);

export function CourseAboutLearningOutcomes({
  canEdit,
  courseOutcomes,
  idOrSlug,
  language,
  Icon,
  title,
}: CourseAboutLearningOutcomesProps) {
  const { t } = useTranslation();
  const { course } = useCourseAccessProvider();
  const { mutateAsync: updateCourse, isPending } = useUpdateCourse();

  const [outcomesDraft, setOutcomesDraft] = useState(limitOutcomes(courseOutcomes));
  // The outcome just added with "+": it opens as a field, and is dropped again if left empty.
  const [newOutcomeIndex, setNewOutcomeIndex] = useState<number | null>(null);

  useEffect(() => {
    setOutcomesDraft(limitOutcomes(courseOutcomes));
  }, [courseOutcomes]);

  const handleNewOutcomeEditingChange = useCallback(
    (isEditing: boolean) => {
      if (isEditing || newOutcomeIndex === null) return;

      setNewOutcomeIndex(null);
      setOutcomesDraft((currentOutcomes) =>
        currentOutcomes.filter(
          (outcome, outcomeIndex) => outcomeIndex !== newOutcomeIndex || outcome.trim(),
        ),
      );
    },
    [newOutcomeIndex],
  );

  const saveOutcomes = async (nextOutcomes: string[]) => {
    const normalizedOutcomes = normalizeOutcomes(nextOutcomes);

    setOutcomesDraft(normalizedOutcomes);

    if (areOutcomesEqual(normalizedOutcomes, normalizeOutcomes(courseOutcomes))) return;

    // Shown at once; a failed save puts the old outcomes back and shows an error toast.
    await updateCourse({
      courseId: course.id,
      data: { language, learningOutcomes: normalizedOutcomes },
      courseOverviewCache: { idOrSlug, language },
    }).catch(() => {});
  };

  const addOutcome = () => {
    setOutcomesDraft((currentOutcomes) => {
      if (currentOutcomes.length >= MAX_COURSE_LEARNING_OUTCOMES) return currentOutcomes;

      setNewOutcomeIndex(currentOutcomes.length);

      return [...currentOutcomes, ""];
    });
  };

  const saveOutcome = (index: number, value: string) =>
    saveOutcomes(
      outcomesDraft.map((outcome, outcomeIndex) => (outcomeIndex === index ? value : outcome)),
    );

  const removeOutcome = (index: number) => {
    void saveOutcomes(outcomesDraft.filter((_, outcomeIndex) => outcomeIndex !== index));
  };

  const editActions = canEdit && (
    <>
      <span className="body-sm text-mds-text-muted">
        {outcomesDraft.length}/{MAX_COURSE_LEARNING_OUTCOMES}
      </span>
      <button
        type="button"
        onClick={addOutcome}
        disabled={isPending || outcomesDraft.length >= MAX_COURSE_LEARNING_OUTCOMES}
        aria-label={t("modernCourseView.overview.addLearningOutcome")}
        className="inline-flex size-8 items-center justify-center rounded-mds-field-sm border border-mds-border text-neutral-950 transition-colors hover:bg-mds-bg-page disabled:opacity-50"
      >
        <Plus className="size-4" />
      </button>
    </>
  );

  return (
    <CourseAboutCard
      data-testid={COURSE_OVERVIEW_HANDLES.LEARNING_OUTCOMES}
      Icon={Icon}
      title={title}
      actions={editActions}
    >
      {outcomesDraft.length === 0 && (
        <p className="body-base text-mds-text-muted">
          {t("modernCourseView.overview.noLearningOutcomes")}
        </p>
      )}

      {outcomesDraft.length > 0 && (
        <ul
          className={cn(
            "grid grid-cols-1 gap-x-mds-24 md:grid-cols-2",
            canEdit ? "gap-y-mds-4" : "gap-y-mds-12",
          )}
        >
          {outcomesDraft.map((outcome, index) => (
            <li key={index} className="group/outcome flex items-start gap-mds-4">
              {/* Editable outcomes sit in a padded box, so the check moves down to their first line. */}
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-600",
                  canEdit ? "mt-3" : "mt-0.5",
                )}
              >
                <Check className="size-3" strokeWidth={3} aria-hidden />
              </span>

              <LearningPathEditableText
                value={outcome}
                fallback={t("modernCourseView.overview.learningOutcomePlaceholder")}
                // Stays editable while a save runs, so the outcomes do not change look mid-save.
                canEdit={canEdit}
                wrap
                startInEditMode={index === newOutcomeIndex}
                // Same font, weight and colour as text and as field, so clicking does not change it.
                className={cn(
                  "body-sm min-w-0 flex-1 text-[length:var(--mds-text-body-sm-size)] font-normal leading-[var(--mds-text-body-sm-line)] text-mds-text-body hover:text-mds-text-body",
                  { "pl-mds-8": !canEdit },
                )}
                onEditingChange={
                  index === newOutcomeIndex ? handleNewOutcomeEditingChange : undefined
                }
                onSave={(value) => saveOutcome(index, value)}
              />

              {canEdit && index !== newOutcomeIndex && (
                <button
                  type="button"
                  onClick={() => removeOutcome(index)}
                  disabled={isPending}
                  aria-label={t("modernCourseView.overview.removeLearningOutcome")}
                  className="mt-2.5 inline-flex size-6 shrink-0 items-center justify-center rounded text-mds-text-muted opacity-0 hover:bg-mds-bg-page hover:text-neutral-950 focus-visible:opacity-100 group-hover/outcome:opacity-100 disabled:opacity-50"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </CourseAboutCard>
  );
}
