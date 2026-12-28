import { useLocation, useNavigate, useParams, useSearchParams } from "@remix-run/react";
import { first, get, last, orderBy } from "lodash-es";
import { useEffect, useState } from "react";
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
import {
  DRAFT_LESSON_CHAPTER_PARAM,
  DRAFT_LESSON_TYPE_PARAM,
  isLessonType,
} from "~/modules/Courses/Lesson/draftLessonUrl";
import { LearningModeBanner } from "~/modules/Courses/Lesson/LearningModeBanner";
import { LessonContent } from "~/modules/Courses/Lesson/LessonContent";
import { DraftLesson } from "~/modules/Courses/Lesson/LessonDraft";
import { LessonEditModeBanner } from "~/modules/Courses/Lesson/LessonEditModeBanner";
import { LessonEditorProvider } from "~/modules/Courses/Lesson/LessonEditorContext";
import { lessonPrototypeEnabled } from "~/modules/Courses/Lesson/lessonPrototype";
import { LessonSideColumn } from "~/modules/Courses/Lesson/LessonSideColumn";
import { LessonVersionRedirect } from "~/modules/Courses/Lesson/LessonVersionRedirect";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { setPageTitle } from "~/utils/setPageTitle";

import { CONTENT_ACCESS_HANDLES } from "../../../../e2e/data/auth/handles";

import type { MetaFunction } from "@remix-run/react";
import type { GetCourseResponse } from "~/api/generated-api";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.lesson");

type Chapters = GetCourseResponse["data"]["chapters"];

const checkOverallLessonPosition = (chapters: Chapters, currentLessonId: string) => {
  const sortedChapters = orderBy(chapters, ["displayOrder"], ["asc"]);

  const firstLesson = get(first(sortedChapters), "lessons[0]");
  const lastChapter = last(sortedChapters);
  const lastLesson = last(get(lastChapter, "lessons", []));

  return {
    isFirst: get(firstLesson, "id") === currentLessonId,
    isLast: get(lastLesson, "id") === currentLessonId,
  };
};

export default function LessonPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { courseId = "", lessonId = "" } = useParams();
  // Edit mode mock: "Add lesson" opens an empty lesson here instead of the one in the URL.
  const [searchParams] = useSearchParams();
  const draftLessonType = searchParams.get(DRAFT_LESSON_TYPE_PARAM);
  const draftChapterId = searchParams.get(DRAFT_LESSON_CHAPTER_PARAM);
  const showPrototypeDraft =
    lessonPrototypeEnabled && isLessonType(draftLessonType) && Boolean(draftChapterId);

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
  const { data: course, isFetching: isCourseFetching } = useCourse(courseId, language);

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

    const denied = (
      <ErrorPage
        testId={CONTENT_ACCESS_HANDLES.LESSON_NOT_AUTHORIZED}
        title={t("studentLessonView.error.notAuthorizedTitle")}
        description={t("studentLessonView.error.notAuthorizedDescription")}
        actionLabel={t("studentLessonView.error.goBackToCourse")}
        actionIcon="ArrowRight"
        to={`/course/${courseId}`}
      />
    );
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

  const topBarBackHeader = {
    href: `/course/${courseId}?${COURSE_OVERVIEW_TAB_SEARCH_PARAM}=${COURSE_OVERVIEW_TABS.TOC}`,
    backLabel: t("studentLessonView.topBar.backToCourse"),
    kicker: t("studentLessonView.topBar.courseKicker"),
    title: course.title,
  };

  return (
    <CourseAccessProvider course={course}>
      <LessonLearningTimeTracker lessonId={lesson.id} learningStateId={lesson.learningStateId} />
      <PageWrapper
        className="h-auto pt-6"
        topBarBackHeader={topBarBackHeader}
        aboveBreadcrumbs={<LearningModeBanner />}
      >
        <div className="flex w-full max-w-full flex-col gap-6">
          <LessonEditorProvider>
            <div className="flex w-full max-w-full flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:items-start">
              {/* Above the lesson content only, so the side column starts at the top. */}
              <div className="flex w-full min-w-0 flex-col gap-6">
                <LessonEditModeBanner />
                {showPrototypeDraft && draftChapterId ? (
                  <DraftLesson type={draftLessonType} course={course} chapterId={draftChapterId} />
                ) : (
                  <LessonContent
                    showPreviewNotice
                    focusTitleOnMount={focusedLessonId !== lessonId}
                    onTitleFocused={() => setFocusedLessonId(lessonId)}
                    key={`${lesson.id}:${lesson.learningStateId ?? "current"}`}
                    lesson={lesson}
                    course={course}
                    handlePrevious={() => handlePrevLesson(lessonId, course.chapters)}
                    handleNext={() => handleNextLesson(lessonId, course.chapters)}
                    isFirstLesson={isFirst}
                    isLastLesson={isLast}
                    lessonLoading={lessonLoading}
                  />
                )}
              </div>
              {/* With a draft open no saved lesson is current. */}
              <LessonSideColumn
                course={course}
                lessonId={showPrototypeDraft ? "" : lessonId}
                isDraftQuiz={showPrototypeDraft && draftLessonType === "quiz"}
              />
            </div>
          </LessonEditorProvider>
        </div>
      </PageWrapper>
    </CourseAccessProvider>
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
