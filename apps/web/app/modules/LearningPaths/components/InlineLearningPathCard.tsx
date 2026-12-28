import { Award } from "lucide-react";
import { useTranslation } from "react-i18next";

import { getLocalizedResourceLanguage } from "~/components/LanguageSelector/utils";
import { StatusBadge } from "~/components/ui/status-badge";
import { cn } from "~/lib/utils";
import { LearningPathLanguageSelector } from "~/modules/Admin/LearningPaths/LearningPathLanguageSelector";

import { LEARNING_PATH_CARD_HANDLES } from "../../../../e2e/data/learning-paths/handles";
import { useLearningPathCardContent } from "../hooks/useLearningPathCardContent";
import { isPathCompleted } from "../utils/learningPathCourses";

import { LearningPathCardFooter } from "./LearningPathCardFooter";
import { LearningPathCertificate } from "./LearningPathCertificate";
import { LearningPathCourseList } from "./LearningPathCourseList";
import { LearningPathDeleteDialog } from "./LearningPathDeleteDialog";
import { LearningPathEditableText } from "./LearningPathEditableText";
import { LearningPathEnrollmentDrawer } from "./LearningPathEnrollmentDrawer";
import { LearningPathProgressBar } from "./LearningPathProgressBar";
import { LearningPathSettingsDrawer } from "./LearningPathSettingsDrawer";
import { LearningPathStatusBadge } from "./LearningPathStatusBadge";

import type { LearningPathListItem } from "./learningPaths.types";
import type { SupportedLanguages } from "@repo/shared";
import type { UpdateLearningPathBody } from "~/api/generated-api";
import type { Option } from "~/components/ui/multiselect";

type InlineLearningPathCardProps = {
  learningPath: LearningPathListItem;
  canEdit: boolean;
  canUpdateCourses: boolean;
  canDelete: boolean;
  canManageEnrollment: boolean;
  canExport?: boolean;
  currentLanguage: SupportedLanguages;
  selectedLanguage: SupportedLanguages;
  onLanguageChange: (language: SupportedLanguages) => void;
  onUpdate: (data: UpdateLearningPathBody) => Promise<void>;
  onLanguageCreated?: () => Promise<void> | void;
  onDelete: () => void;
  onAddCourses: (courseIds: string[]) => Promise<void>;
  onRemoveCourse: (courseId: string) => Promise<void>;
  onReorderCourses: (courseIds: string[]) => Promise<void>;
  onEnrollCurrentUser?: () => Promise<void>;
  onEnrollStudents?: (studentIds: string[]) => Promise<void>;
  onEnrollGroups?: (groupIds: string[]) => Promise<void>;
  onUnenrollStudents?: (studentIds: string[]) => Promise<void>;
  onUnenrollGroups?: (groupIds: string[]) => Promise<void>;
  groupOptions: Option[];
  isPending?: boolean;
  showCertificate?: boolean;
  showCourseProgress?: boolean;
};

export function InlineLearningPathCard({
  learningPath,
  canEdit,
  canUpdateCourses,
  canDelete,
  canManageEnrollment,
  canExport = false,
  currentLanguage,
  selectedLanguage,
  onLanguageChange,
  onUpdate,
  onLanguageCreated,
  onDelete,
  onAddCourses,
  onRemoveCourse,
  onReorderCourses,
  onEnrollCurrentUser,
  onEnrollStudents,
  onEnrollGroups,
  onUnenrollStudents,
  onUnenrollGroups,
  groupOptions,
  isPending = false,
  showCertificate = false,
  showCourseProgress = true,
}: InlineLearningPathCardProps) {
  const { t } = useTranslation();
  const { localizedLearningPath, title, description, coverUrl, updateCover, updateText } =
    useLearningPathCardContent({
      learningPath,
      canEdit,
      currentLanguage,
      selectedLanguage,
      onUpdate,
    });
  const { status, sequenceEnabled, includesCertificate } = localizedLearningPath;
  const { courses, isEnrolled, settings } = learningPath;

  const { formKey, selectorProps } = getLocalizedResourceLanguage({
    value: selectedLanguage,
    onChange: onLanguageChange,
    baseLanguage: learningPath.baseLanguage,
    availableLocales: learningPath.availableLocales,
    formKeyParts: [learningPath.id, title, description],
  });

  const hasManagementActions = canEdit || canExport || canDelete || canManageEnrollment;
  const isCertificateReady = includesCertificate && isPathCompleted(courses);
  const showsProgress = showCourseProgress && isEnrolled;

  return (
    <article
      className="flex min-w-0 flex-col gap-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24"
      data-testid={LEARNING_PATH_CARD_HANDLES.card(learningPath.id)}
    >
      <header className="flex flex-col gap-mds-8">
        <div className="flex items-center justify-between gap-mds-8">
          <p className="font-mds-display text-xs font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-muted">
            {t("learningPathsView.hero.coursesCount", { count: courses.length })}
            {sequenceEnabled && ` · ${t("learningPathsView.badges.sequenceEnabled")}`}
          </p>
          {(canEdit || canExport || canDelete) && (
            <div className="-my-mds-8 -mr-mds-8 flex shrink-0">
              {(canEdit || canExport) && (
                <LearningPathSettingsDrawer
                  canEdit={canEdit}
                  canExport={canExport}
                  learningPathId={learningPath.id}
                  title={title}
                  status={status}
                  sequenceEnabled={sequenceEnabled}
                  includesCertificate={includesCertificate}
                  certificateSignatureUrl={settings.certificateSignatureUrl}
                  certificateFontColor={settings.certificateFontColor}
                  isPending={isPending}
                  coverUrl={coverUrl}
                  onCoverUpload={updateCover}
                  onStatusChange={(nextStatus) => onUpdate({ status: nextStatus })}
                  onSequenceEnabledChange={(isEnabled) => onUpdate({ sequenceEnabled: isEnabled })}
                  onCertificateChange={(isIncluded) =>
                    onUpdate({ includesCertificate: isIncluded })
                  }
                  onCertificateSignatureUpload={(certificateSignature) =>
                    onUpdate({ certificateSignature })
                  }
                  onRemoveCertificateSignature={() =>
                    onUpdate({ settings: { removeCertificateSignature: true } })
                  }
                  onCertificateFontColorChange={(certificateFontColor) =>
                    onUpdate({ settings: { certificateFontColor } })
                  }
                />
              )}
              {canDelete && <LearningPathDeleteDialog isPending={isPending} onDelete={onDelete} />}
            </div>
          )}
        </div>

        {(hasManagementActions || includesCertificate) && (
          <div className="flex flex-wrap items-center gap-mds-8">
            {hasManagementActions && <LearningPathStatusBadge status={status} />}
            {includesCertificate && (
              <StatusBadge variant="progress" icon={Award}>
                {t("learningPathsView.badges.certificate")}
              </StatusBadge>
            )}
          </div>
        )}

        <div className="flex items-start gap-mds-12">
          {coverUrl && (
            <img src={coverUrl} alt="" className="mt-mds-4 size-12 rounded-lg object-cover" />
          )}
          <h2 className="min-w-0 flex-1">
            <LearningPathEditableText
              value={title}
              fallback={t("adminLearningPathsView.table.untitled")}
              canEdit={canEdit}
              wrap
              testId={LEARNING_PATH_CARD_HANDLES.TITLE}
              displayTextClassName="line-clamp-2"
              className={cn(
                "w-full font-mds-display text-lg font-semibold leading-snug text-mds-text",
                { "-mx-3 py-1": canEdit },
              )}
              onSave={(nextTitle) => updateText({ title: nextTitle })}
            />
          </h2>
        </div>

        <LearningPathEditableText
          value={description}
          fallback={t("adminLearningPathsView.table.emptyDescription")}
          canEdit={canEdit}
          multiline
          testId={LEARNING_PATH_CARD_HANDLES.DESCRIPTION}
          displayTextClassName="line-clamp-2"
          className={cn("w-full text-sm font-normal leading-5 text-mds-text-muted", {
            "-mx-3 py-1": canEdit,
          })}
          onSave={(nextDescription) => updateText({ description: nextDescription })}
        />
      </header>

      <LearningPathCourseList
        courses={courses}
        availableCourseOptions={learningPath.availableCourseOptions}
        canManage={canUpdateCourses}
        canOpenCourses={isEnrolled || canEdit || canUpdateCourses}
        showProgress={showsProgress}
        isPending={isPending}
        onAddCourses={onAddCourses}
        onReorderCourses={onReorderCourses}
        onRemoveCourse={onRemoveCourse}
      />

      {showsProgress && courses.length > 0 && <LearningPathProgressBar courses={courses} />}

      {showCertificate && isCertificateReady && (
        <LearningPathCertificate
          learningPathId={learningPath.id}
          title={title || t("learningPathsView.detailsTitle")}
          certificateReady={isCertificateReady}
          certificateSignatureUrl={settings.certificateSignatureUrl}
          certificateFontColor={settings.certificateFontColor}
          className="flex-wrap"
        />
      )}

      <LearningPathCardFooter
        learningPath={learningPath}
        isPending={isPending}
        onEnrollCurrentUser={hasManagementActions ? undefined : onEnrollCurrentUser}
        languageSelector={
          canEdit && (
            <LearningPathLanguageSelector
              formKey={formKey}
              learningPathId={learningPath.id}
              language={selectorProps.value}
              availableLocales={selectorProps.availableLocales}
              baseLanguage={selectorProps.baseLanguage ?? undefined}
              onChange={selectorProps.onChange}
              onLanguageCreated={onLanguageCreated}
              canCreateLanguage={canEdit}
              size="sm"
            />
          )
        }
        enrollmentDrawer={
          canManageEnrollment &&
          onEnrollStudents &&
          onEnrollGroups &&
          onUnenrollStudents &&
          onUnenrollGroups && (
            <LearningPathEnrollmentDrawer
              learningPathId={learningPath.id}
              groupOptions={groupOptions}
              isPending={isPending}
              onEnrollStudents={onEnrollStudents}
              onEnrollGroups={onEnrollGroups}
              onUnenrollStudents={onUnenrollStudents}
              onUnenrollGroups={onUnenrollGroups}
            />
          )
        }
      />
    </article>
  );
}
