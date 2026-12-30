import { useLocation, useNavigate, useParams, useSearchParams } from "@remix-run/react";
import { first, get, last, orderBy } from "lodash-es";
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { lessonQueryOptions, useCourse, useCurrentUser, useLesson } from "~/api/queries";
import { courseQueryOptions, getCourseQueryKey } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import ErrorPage from "~/components/ErrorPage/ErrorPage";
import { LoaderWithTextSequence } from "~/components/LoaderWithTextSequence";
import { PageWrapper } from "~/components/PageWrapper";
import { useLearningTimeTracker } from "~/hooks/useLearningTimeTracker";
import { usePageTitle } from "~/hooks/usePageTitle";
import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import Loader from "~/modules/common/Loader/Loader";
import {
  canUpdateCourseByAuthor,
  CourseAccessProvider,
  useCourseAccessProvider,
} from "~/modules/Courses/context/CourseAccessProvider";
import {
  COURSE_OVERVIEW_TAB_SEARCH_PARAM,
  COURSE_OVERVIEW_TABS,
} from "~/modules/Courses/CourseView/TableOfContent/CourseOverviewTabs";
import { canEditLessons } from "~/modules/Courses/Lesson/canEditLessons";
import {
  DRAFT_LESSON_CHAPTER_PARAM,
  DRAFT_LESSON_TYPE_PARAM,
  isLessonType,
  NEW_LESSON_ROUTE,
} from "~/modules/Courses/Lesson/draftLessonUrl";
import { LearningModeBanner } from "~/modules/Courses/Lesson/LearningModeBanner";
import { LessonContent } from "~/modules/Courses/Lesson/LessonContent";
import { LessonEditModeBanner } from "~/modules/Courses/Lesson/LessonEditModeBanner";
import {
  LessonEditorProvider,
  LessonEditorSession,
} from "~/modules/Courses/Lesson/LessonEditorContext";
import { LessonSideColumn } from "~/modules/Courses/Lesson/LessonSideColumn";
import { LessonVersionControls } from "~/modules/Courses/Lesson/LessonVersionControls";
import { LessonVersionRedirect } from "~/modules/Courses/Lesson/LessonVersionRedirect";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { setPageTitle } from "~/utils/setPageTitle";

import { CONTENT_ACCESS_HANDLES } from "../../../../e2e/data/auth/handles";

import { LessonPosition } from "./LessonPosition";

import type { MetaFunction } from "@remix-run/react";
import type { ReactNode } from "react";
import type { GetCourseResponse } from "~/api/generated-api";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.lesson");

const DraftLesson = lazy(() =>
  import("./LessonDraft").then(({ DraftLesson }) => ({ default: DraftLesson })),
);

type Chapters = GetCourseResponse["data"]["chapters"];

const checkOverallLessonPosition = (chapters: Chapters, currentLessonId: string) => {
  const sortedChapters = orderBy(
    chapters.filter(({ lessons }) => lessons.length > 0),
    ["displayOrder"],
    ["asc"],
  );

  const firstLesson = get(first(sortedChapters), "lessons[0]");
  const lastChapter = last(sortedChapters);
  const lastLesson = last(get(lastChapter, "lessons", []));

  return {
    isFirst: get(firstLesson, "id") === currentLessonId,
    isLast: get(lastLesson, "id") === currentLessonId,
  };
};

export default function LessonPage() {
  const { courseId = "", lessonId = "" } = useParams();
  const { language } = useLanguageStore();
  const { data: course, isPending, isFetching: isCourseFetching } = useCourse(courseId, language);
  const { data: user, isLoading: userLoading } = useCurrentUser();
  const navigate = useNavigate();
  const chapter = course?.chapters.find(({ lessons }) => lessons.some(({ id }) => id === lessonId));
  const currentLesson = chapter?.lessons.find(({ id }) => id === lessonId);
  const isNew = lessonId === NEW_LESSON_ROUTE;
  if (isPending || userLoading) return <Loader />;

  if (isNew) {
    if (!course) return <LessonNotAvailable courseId={courseId} />;
    return (
      <CourseAccessProvider course={course}>
        <NewLesson />
      </CourseAccessProvider>
    );
  }

  // Fetching a learner's AI Mentor lesson creates a conversation and generates
  // a welcome message. Authors edit the protected configuration directly.
  if (
    course &&
    chapter &&
    currentLesson?.type === LessonType.AI_MENTOR &&
    user &&
    !user.studentModeCourseIds?.includes(course.id) &&
    canEditLessons(
      course,
      canUpdateCourseByAuthor({
        authorId: course.authorId,
        currentUserId: user.id,
        permissions: user.permissions ?? [],
      }),
    )
  ) {
    return (
      <CourseAccessProvider course={course}>
        <LessonPageFrame course={course} courseId={courseId} lessonId={lessonId}>
          <AuthoringPageTitle lessonTitle={currentLesson.title} courseTitle={course.title} />
          <Suspense fallback={<Loader />}>
            <DraftLesson
              key={lessonId}
              type={LessonType.AI_MENTOR}
              course={course}
              chapterId={chapter.id}
              lessonId={lessonId}
              kicker={<LessonPosition course={course} lessonId={lessonId} />}
              onClose={() =>
                navigate(
                  `/course/${course.slug}?${COURSE_OVERVIEW_TAB_SEARCH_PARAM}=${COURSE_OVERVIEW_TABS.TOC}`,
                )
              }
            />
          </Suspense>
        </LessonPageFrame>
      </CourseAccessProvider>
    );
  }
  return <SavedLessonPage course={course} isCourseFetching={isCourseFetching} />;
}

function LessonNotAvailable({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  return (
    <ErrorPage
      testId={CONTENT_ACCESS_HANDLES.LESSON_NOT_AUTHORIZED}
      title={t("studentLessonView.error.notAuthorizedTitle")}
      description={t("studentLessonView.error.notAuthorizedDescription")}
      actionLabel={t("studentLessonView.error.goBackToCourse")}
      actionIcon="ArrowRight"
      to={`/course/${courseId}`}
    />
  );
}

function AuthoringPageTitle({
  lessonTitle,
  courseTitle,
}: {
  lessonTitle?: string;
  courseTitle: string;
}) {
  const { t } = useTranslation();
  usePageTitle([lessonTitle ?? t("studentLessonView.editMode.addLesson.newLesson"), courseTitle]);
  return null;
}

function NewLesson() {
  const { course, isAdminExperience } = useCourseAccessProvider();
  const [searchParams] = useSearchParams();
  const type = searchParams.get(DRAFT_LESSON_TYPE_PARAM);
  const chapterId = searchParams.get(DRAFT_LESSON_CHAPTER_PARAM);
  if (
    !canEditLessons(course, isAdminExperience) ||
    !chapterId ||
    !isLessonType(type) ||
    !course.chapters.some(({ id }) => id === chapterId)
  ) {
    return <LessonNotAvailable courseId={course.slug} />;
  }
  return (
    <LessonPageFrame
      course={course}
      courseId={course.slug}
      lessonId=""
      isDraftQuiz={type === LessonType.QUIZ}
    >
      <AuthoringPageTitle courseTitle={course.title} />
      <Suspense fallback={<Loader />}>
        <DraftLesson
          key={`${chapterId}:${type}`}
          type={type}
          course={course}
          chapterId={chapterId}
        />
      </Suspense>
    </LessonPageFrame>
  );
}

function SavedLessonPage({
  course,
  isCourseFetching,
}: {
  course?: GetCourseResponse["data"];
  isCourseFetching: boolean;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { courseId = "", lessonId = "" } = useParams();
  const { language, setLanguage } = useLanguageStore();
  const { data: user } = useCurrentUser();

  const [freshLessonRequestKey, setFreshLessonRequestKey] = useState<string | null>(null);

  // Focus the lesson heading only after moving to another lesson: not on the initial page load
  // and not when the same lesson remounts (e.g. a new learning state after a quiz retake).
  const [focusedLessonId, setFocusedLessonId] = useState(lessonId);

  const lessonRequestKey = `${lessonId}:${language}:${user?.id ?? ""}`;

  const {
    data: lesson,
    isFetching: lessonLoading,
    isError: lessonError,
  } = useLesson(lessonId, language, user?.id || "");

  usePageTitle([lesson?.id === lessonId ? lesson.title : undefined, course?.title]);

  useEffect(() => {
    if (course && !course.availableLocales.includes(language)) setLanguage(course.baseLanguage);
  }, [course, language, setLanguage]);

  useEffect(() => {
    let isCurrentRequest = true;

    setFreshLessonRequestKey(null);

    void queryClient
      .fetchQuery({
        ...lessonQueryOptions(lessonId, language, user?.id ?? ""),
        staleTime: 0,
      })
      .then(() => {
        if (isCurrentRequest) setFreshLessonRequestKey(lessonRequestKey);
      })
      .catch(() => undefined);

    return () => {
      isCurrentRequest = false;
    };
  }, [language, lessonId, lessonRequestKey, user?.id]);

  useEffect(() => {
    if (!lesson?.id || !courseId) return;

    queryClient.invalidateQueries(courseQueryOptions(courseId, language));
  }, [courseId, language, lesson?.id]);

  const isLessonReady = lesson?.id === lessonId && freshLessonRequestKey === lessonRequestKey;
  const isLessonInCourse = Boolean(
    course?.chapters.some((chapter) => chapter.lessons.some(({ id }) => id === lessonId)),
  );
  const isLessonOutsideCourse =
    isLessonReady && Boolean(course) && !isCourseFetching && !isLessonInCourse;

  if (lessonError || isLessonOutsideCourse) {
    if (!user) {
      return (
        <ErrorPage
          testId={CONTENT_ACCESS_HANDLES.LESSON_LOGIN_REQUIRED}
          iconName="LogIn"
          title={t("studentLessonView.error.loginTitle")}
          description={t("studentLessonView.error.loginDescription")}
          actionLabel={t("studentCoursesView.courseUnavailable.goToLogin")}
          actionIcon="ArrowRight"
          to={`/auth/login?returnTo=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`}
        />
      );
    }

    const denied = <LessonNotAvailable courseId={courseId} />;
    if (
      course &&
      !isCourseFetching &&
      !isLessonInCourse &&
      canUpdateCourseByAuthor({
        authorId: course.authorId,
        currentUserId: user.id,
        permissions: user.permissions ?? [],
      })
    ) {
      return <LessonVersionRedirect course={course} fallback={denied} />;
    }
    return denied;
  }

  if (!isLessonReady || !course || !isLessonInCourse) {
    const targetLessonType = course?.chapters
      .flatMap((chapter) => chapter.lessons)
      .find((courseLesson) => courseLesson.id === lessonId)?.type;

    return (
      <div className="fixed inset-0 grid place-items-center">
        {targetLessonType === LessonType.AI_MENTOR ? (
          <LoaderWithTextSequence preset="aiMentor" />
        ) : (
          <Loader />
        )}
      </div>
    );
  }

  const { isFirst, isLast } = checkOverallLessonPosition(course.chapters, lessonId);

  function findCurrentLessonIndex(
    lessons: GetCourseResponse["data"]["chapters"][number]["lessons"],
    currentLessonId: string,
  ) {
    return lessons.findIndex((lesson) => lesson.id === currentLessonId);
  }

  function handleNextLesson(currentLessonId: string, chapters: Chapters) {
    if (isLast) {
      navigate(`/course/${courseId}`);
      return;
    }

    for (const chapter of chapters) {
      const lessonIndex = findCurrentLessonIndex(chapter.lessons, currentLessonId);
      if (lessonIndex !== -1) {
        if (lessonIndex + 1 < chapter.lessons.length) {
          const nextLessonId = chapter.lessons[lessonIndex + 1].id;
          queryClient.invalidateQueries({ queryKey: getCourseQueryKey(courseId) });
          navigate(`/course/${courseId}/lesson/${nextLessonId}`, {
            state: { chapterId: chapter.id },
          });
        } else {
          const currentChapterIndex = chapters.indexOf(chapter);
          if (currentChapterIndex + 1 < chapters.length) {
            const nextLessonId = chapters[currentChapterIndex + 1].lessons[0].id;
            queryClient.invalidateQueries({ queryKey: getCourseQueryKey(courseId) });
            navigate(`/course/${courseId}/lesson/${nextLessonId}`, {
              state: { chapterId: chapters[currentChapterIndex + 1].id },
            });
          }
        }
      }
    }

    return null;
  }

  function handlePrevLesson(
    currentLessonId: string,
    chapters: GetCourseResponse["data"]["chapters"],
  ) {
    for (const chapter of chapters) {
      const lessonIndex = findCurrentLessonIndex(chapter.lessons, currentLessonId);
      if (lessonIndex !== -1) {
        if (lessonIndex > 0) {
          const prevLessonId = chapter.lessons[lessonIndex - 1].id;
          navigate(`/course/${courseId}/lesson/${prevLessonId}`, {
            state: { chapterId: chapter.id },
          });
        } else {
          const currentChapterIndex = chapters.indexOf(chapter);
          if (currentChapterIndex > 0) {
            const prevChapter = chapters[currentChapterIndex - 1];
            const prevLessonId = prevChapter.lessons[prevChapter.lessons.length - 1].id;

            navigate(`/course/${courseId}/lesson/${prevLessonId}`, {
              state: { chapterId: prevChapter.id },
            });
          }
        }
      }
    }

    return null;
  }

  return (
    <CourseAccessProvider course={course}>
      <LessonLearningTimeTracker lessonId={lesson.id} learningStateId={lesson.learningStateId} />
      <LessonPageFrame courseId={courseId} course={course} lessonId={lessonId}>
        <LessonContent
          editOnMount={Boolean(location.state?.editLesson)}
          showPreviewNotice
          focusTitleOnMount={focusedLessonId !== lessonId}
          onTitleFocused={() => setFocusedLessonId(lessonId)}
          key={`${lesson.id}:${lesson.learningStateId ?? "current"}`}
          lesson={lesson}
          course={course}
          handlePrevious={() =>
            handlePrevLesson(
              lessonId,
              course.chapters.filter(({ lessons }) => lessons.length > 0),
            )
          }
          handleNext={() =>
            handleNextLesson(
              lessonId,
              course.chapters.filter(({ lessons }) => lessons.length > 0),
            )
          }
          isFirstLesson={isFirst}
          isLastLesson={isLast}
          lessonLoading={lessonLoading}
        />
      </LessonPageFrame>
    </CourseAccessProvider>
  );
}

function LessonPageFrame({
  courseId,
  course,
  lessonId,
  isDraftQuiz,
  children,
}: {
  courseId: string;
  course: GetCourseResponse["data"];
  lessonId: string;
  isDraftQuiz?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const topBarBackHeader = {
    href: `/course/${courseId}?${COURSE_OVERVIEW_TAB_SEARCH_PARAM}=${COURSE_OVERVIEW_TABS.TOC}`,
    backLabel: t("studentLessonView.topBar.backToCourse"),
    kicker: t("studentLessonView.topBar.courseKicker"),
    title: course.title,
  };

  return (
    <PageWrapper
      className="h-auto pt-6"
      topBarBackHeader={topBarBackHeader}
      aboveBreadcrumbs={<LearningModeBanner />}
    >
      <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-6">
        <LessonEditorProvider>
          <div className="flex w-full max-w-full flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:items-start">
            {/* Above the lesson content only, so the side column starts at the top. */}
            <div className="mx-auto flex w-full min-w-0 max-w-[820px] flex-col gap-6">
              <div className="flex flex-col gap-mds-12">
                <LessonEditModeBanner />
                <LessonVersionControls courseId={courseId} lessonId={lessonId} />
              </div>
              <LessonEditorSession>{children}</LessonEditorSession>
            </div>
            {/* With a draft open no saved lesson is current. */}
            <LessonSideColumn course={course} lessonId={lessonId} isDraftQuiz={isDraftQuiz} />
          </div>
        </LessonEditorProvider>
      </div>
    </PageWrapper>
  );
}

function LessonLearningTimeTracker({
  lessonId,
  learningStateId,
}: {
  lessonId: string;
  learningStateId?: string | null;
}) {
  const { course, isEffectiveStudentExperience } = useCourseAccessProvider();
  useLearningTimeTracker({
    lessonId,
    learningStateId,
    courseId: course.id,
    enabled: isEffectiveStudentExperience && !course.isManagerPreview,
  });
  return null;
}
