import { COURSE_STATUSES, PERMISSIONS } from "@repo/shared";
import { Globe, Info, RefreshCw, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useToggleCourseStudentMode } from "~/api/mutations";
import { useBulkGroupCourseEnroll } from "~/api/mutations/admin/useBulkGroupCourseEnroll";
import { useTransferCourseOwnership } from "~/api/mutations/admin/useTransferCourseOwnership";
import { useUpdateCourse } from "~/api/mutations/admin/useUpdateCourse";
import { useCurrentUser } from "~/api/queries";
import { useCourseOwnershipCandidates } from "~/api/queries/admin/useCourseOwnershipCandidates";
import { useGroupsByCourseQuery } from "~/api/queries/admin/useGroupsByCourse";
import { useContentCreatorCourses } from "~/api/queries/useContentCreatorCourses";
import { hasAllPermissions, hasPermission } from "~/common/permissions/permission.utils";
import { cn } from "~/lib/utils";
import { sumRemainingChapterDisplayDurations } from "~/modules/Courses/utils/formatDuration";

import { useCourseAccessProvider } from "../../context/CourseAccessProvider";
import CourseCertificate from "../CourseCertificate";
import { CHAPTER_PROGRESS_STATUSES } from "../lessonTypes";

import AuthorModal from "./AuthorModal";
import AuthorStatCard from "./AuthorStatCard";
import CertificateModal from "./CertificateModal";
import CertificateStatCard from "./CertificateStatCard";
import { CourseDetailsRow } from "./CourseDetailsRow";
import { shouldShowCourseSettingsCard } from "./CourseSettingsCard";
import DeadlineModal, { type GroupDeadline } from "./DeadlineModal";
import DeadlineStatCard from "./DeadlineStatCard";
import ProgressStatCard from "./ProgressStatCard";

import type { SupportedLanguages } from "@repo/shared";

type CourseHeroProps = {
  language: SupportedLanguages;
  /** `row` spreads the cards across the page; `column` stacks them in a side column from xl up. */
  layout?: "row" | "column";
};

const getGridClassName = ({
  showProgressCard,
  showAuthorCard,
}: {
  showProgressCard: boolean;
  showAuthorCard: boolean;
}) => {
  // The details card always shows: its language row is always there.
  const visibleCards = 1 + Number(showProgressCard) + Number(showAuthorCard);

  if (visibleCards === 1) return "grid-cols-1";
  if (visibleCards === 2) return "grid-cols-1 sm:grid-cols-2";
  if (visibleCards === 3) return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";
};

export function CourseStatBar({ language, layout = "row" }: CourseHeroProps) {
  const { t, i18n } = useTranslation();
  const { course, canEditCourse, isAdminExperience, isEffectiveStudentExperience } =
    useCourseAccessProvider();
  const { data: currentUser } = useCurrentUser();
  const canManageDeadlines = hasAllPermissions(currentUser?.permissions, [
    PERMISSIONS.COURSE_ENROLLMENT,
    PERMISSIONS.GROUP_READ,
  ]);
  const canManageCourseOwnership = hasPermission(
    currentUser?.permissions,
    PERMISSIONS.COURSE_UPDATE,
  );
  const showProgressCard = !hasPermission(
    currentUser?.permissions,
    PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
  );

  const hasCertificate = Boolean(course.hasCertificate);
  const hasAuthor = Boolean(course.authorId);
  const showAuthorSection = course.showAuthorSection ?? true;

  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);
  const [showAuthorModal, setShowAuthorModal] = useState(false);
  const [showAuthorSectionDraft, setShowAuthorSectionDraft] = useState(showAuthorSection);
  const [deadlineEnabledDraft, setDeadlineEnabledDraft] = useState(Boolean(course.dueDate));
  const [groupDeadlines, setGroupDeadlines] = useState<GroupDeadline[]>([]);

  const { mutateAsync: updateCourse, isPending: isUpdatingAuthorSection } = useUpdateCourse();
  const { mutate: updateGroupDeadlines, isPending: isUpdatingDeadlines } = useBulkGroupCourseEnroll(
    course.id,
  );
  const { mutateAsync: transferCourseOwnership, isPending: isTransferringOwner } =
    useTransferCourseOwnership();
  const { mutate: toggleLearningMode } = useToggleCourseStudentMode(course.id);

  const { data: otherCourses = [] } = useContentCreatorCourses(
    course.authorId,
    {
      scope: "all",
      excludeCourseId: course.id,
      language,
    },
    !course.isContentReadonly,
  );

  const { data: enrolledGroups } = useGroupsByCourseQuery(
    canEditCourse && canManageDeadlines ? course.id : "",
    language,
  );
  const { data: courseOwnershipCandidates } = useCourseOwnershipCandidates({
    id: course.id,
    enabled: canManageCourseOwnership && !course.isContentReadonly,
  });
  const groupDeadlineDueDate = enrolledGroups
    ?.filter((group) => group.isMandatory && group.dueDate)
    .map((group) => group.dueDate)
    .sort()[0];
  const author = course.author;
  const deadlineDueDate = groupDeadlineDueDate ?? course.dueDate;
  const hasDeadline = Boolean(deadlineDueDate);
  const showDeadlineCard = isAdminExperience ? canManageDeadlines : hasDeadline;
  // Editors toggle the certificate in the settings card; only shared-course editors still see it here.
  const showCertificateCard =
    isAdminExperience &&
    !shouldShowCourseSettingsCard({ isAdminExperience, originType: course.originType });
  const showAuthorCard = isAdminExperience || (showAuthorSection && hasAuthor);
  // CourseCertificate renders nothing outside the learner experience or without a certificate.
  const showLearnerCertificate =
    !isAdminExperience && hasCertificate && isEffectiveStudentExperience;
  const canEditOwner = Boolean(
    isAdminExperience &&
      canManageCourseOwnership &&
      !course.isContentReadonly &&
      courseOwnershipCandidates?.possibleCandidates?.length,
  );

  const resetDeadlineDraft = useCallback(() => {
    const groups = enrolledGroups ?? [];

    setGroupDeadlines(
      groups.map((group) => ({
        id: group.id,
        isMandatory: Boolean(group.isMandatory),
        name: group.name,
        deadline: group.dueDate?.slice(0, 10) ?? "",
      })),
    );
    setDeadlineEnabledDraft(groups.some((group) => Boolean(group.isMandatory && group.dueDate)));
  }, [enrolledGroups]);

  useEffect(() => {
    setShowAuthorSectionDraft(showAuthorSection);
  }, [showAuthorSection]);

  useEffect(() => {
    resetDeadlineDraft();
  }, [resetDeadlineDraft]);

  const openCertificateModal = () => {
    setShowCertificateModal(true);
  };

  const closeCertificateModal = () => {
    setShowCertificateModal(false);
  };

  const openAuthorModal = () => {
    setShowAuthorSectionDraft(showAuthorSection);
    setShowAuthorModal(true);
  };

  const closeAuthorModal = () => {
    setShowAuthorSectionDraft(showAuthorSection);
    setShowAuthorModal(false);
  };

  const transferOwner = async (userId: string) => {
    if (userId === course.authorId) return;

    await transferCourseOwnership({ courseId: course.id, userId });
    setShowAuthorModal(false);
  };

  const openDeadlineModal = () => {
    resetDeadlineDraft();
    setShowDeadlineModal(true);
  };

  const closeDeadlineModal = () => {
    resetDeadlineDraft();
    setShowDeadlineModal(false);
  };

  const enterLearningMode = () => {
    toggleLearningMode({ enabled: true });
  };

  const toggleDeadlineDraft = (enabled: boolean) => {
    setDeadlineEnabledDraft(enabled);
  };

  const toggleShowAuthorSectionDraft = (visible: boolean) => {
    setShowAuthorSectionDraft(visible);
  };

  const saveDeadlines = () => {
    updateGroupDeadlines(
      {
        groups: groupDeadlines.map((group) => ({
          id: group.id,
          isMandatory: deadlineEnabledDraft ? true : group.isMandatory,
          dueDate:
            deadlineEnabledDraft && group.deadline ? new Date(group.deadline).toISOString() : null,
        })),
      },
      {
        onSuccess: () => setShowDeadlineModal(false),
      },
    );
  };

  const saveAuthorSection = async () => {
    await updateCourse({
      courseId: course.id,
      data: {
        language,
        showAuthorSection: showAuthorSectionDraft,
      },
    });

    setShowAuthorModal(false);
  };

  const updatedMonthLabel = useMemo(
    () =>
      course.updatedAt
        ? new Intl.DateTimeFormat(i18n.language, { month: "long", year: "numeric" }).format(
            new Date(course.updatedAt),
          )
        : null,
    [course.updatedAt, i18n.language],
  );

  const courseLanguagesLabel = useMemo(() => {
    const otherLocales = (course.availableLocales ?? []).filter(
      (locale) => locale !== course.baseLanguage,
    );
    const courseLanguages = course.baseLanguage
      ? [course.baseLanguage, ...otherLocales]
      : otherLocales;
    const shownLanguages = courseLanguages.length ? courseLanguages : [language];

    return shownLanguages
      .map((courseLanguage) => t(`common.languages.${courseLanguage}`))
      .join(", ");
  }, [course.availableLocales, course.baseLanguage, language, t]);

  const timeLeftSeconds = useMemo(
    () => sumRemainingChapterDisplayDurations(course.chapters, CHAPTER_PROGRESS_STATUSES.COMPLETED),
    [course.chapters],
  );

  return (
    <div
      className={cn(
        "grid gap-3 md:gap-4",
        layout === "column"
          ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-1"
          : getGridClassName({ showProgressCard, showAuthorCard }),
      )}
    >
      {showProgressCard && (
        <ProgressStatCard
          completedChapterCount={course.completedChapterCount ?? 0}
          courseChapterCount={course.courseChapterCount}
          isDraftCourse={course.status === COURSE_STATUSES.DRAFT}
          isAdminExperience={isAdminExperience}
          onEnterLearningMode={enterLearningMode}
          timeLeftSeconds={timeLeftSeconds}
        />
      )}

      <section className="flex flex-col gap-y-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-5">
        <h3 className="flex items-center gap-x-mds-8 text-base font-bold text-mds-text">
          <Info aria-hidden className="size-mds-icon-md text-mds-text-muted" />
          {t("modernCourseView.stats.details")}
        </h3>
        <div className="flex flex-col divide-y divide-mds-border [&>*:last-child]:pb-0">
          {showDeadlineCard && (
            <DeadlineStatCard
              dueDate={deadlineDueDate}
              hasDeadline={hasDeadline}
              isAdminExperience={isAdminExperience}
              onOpen={openDeadlineModal}
            />
          )}

          {showCertificateCard && (
            <CertificateStatCard
              hasCertificate={hasCertificate}
              isAdminExperience={isAdminExperience}
              onOpen={openCertificateModal}
            />
          )}

          {showLearnerCertificate && <CourseCertificate courseId={course.id} />}

          <CourseDetailsRow
            Icon={Globe}
            label={t("modernCourseView.stats.language")}
            value={courseLanguagesLabel}
          />

          {course.enrolledParticipantCount !== undefined && (
            <CourseDetailsRow
              Icon={Users}
              label={t("modernCourseView.stats.participants")}
              value={course.enrolledParticipantCount}
            />
          )}

          {updatedMonthLabel && (
            <CourseDetailsRow
              Icon={RefreshCw}
              label={t("modernCourseView.stats.updated")}
              value={updatedMonthLabel}
            />
          )}
        </div>
      </section>

      {showAuthorCard && (
        <AuthorStatCard
          author={author}
          isAdminExperience={isAdminExperience}
          onOpen={openAuthorModal}
          showAuthorSection={showAuthorSection}
        />
      )}

      {showCertificateModal && (
        <CertificateModal
          courseTitle={course.title}
          hasCertificate={hasCertificate}
          onClose={closeCertificateModal}
        />
      )}

      {showDeadlineModal && canManageDeadlines && (
        <DeadlineModal
          deadlineEnabledDraft={deadlineEnabledDraft}
          groupDeadlines={groupDeadlines}
          isSaving={isUpdatingDeadlines}
          onChangeGroupDeadlines={setGroupDeadlines}
          onClose={closeDeadlineModal}
          onSave={saveDeadlines}
          onToggleDeadline={toggleDeadlineDraft}
        />
      )}

      {showAuthorModal && (
        <AuthorModal
          author={author}
          canEditOwner={canEditOwner}
          courseOwnershipCandidates={courseOwnershipCandidates?.possibleCandidates}
          isAdminExperience={isAdminExperience}
          isSaving={isUpdatingAuthorSection}
          isTransferringOwner={isTransferringOwner}
          onClose={closeAuthorModal}
          onSave={saveAuthorSection}
          onTransferOwner={transferOwner}
          onToggleShowAuthorSection={toggleShowAuthorSectionDraft}
          otherCourses={otherCourses}
          showOtherCourses={!course.isContentReadonly}
          showAuthorSectionDraft={showAuthorSectionDraft}
        />
      )}
    </div>
  );
}
