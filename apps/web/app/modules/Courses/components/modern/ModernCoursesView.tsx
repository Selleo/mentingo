import { Link } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, PlusIcon } from "lucide-react";
import { type Ref, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import {
  useCurrentUser,
  courseQueryOptions,
  useInfiniteAvailableCourseCategories,
  useInfiniteAvailableCourses,
  useInfiniteStudentCourses,
  useStudentCourses,
} from "~/api/queries";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useTopCourses } from "~/api/queries/useTopCourses";
import { PageWrapper } from "~/components/PageWrapper";
import { Button } from "~/components/ui/button";
import { COURSES_TABLE_PERMISSIONS } from "~/config/routeAccessConfig";
import { useDebounce } from "~/hooks/useDebounce";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { ADD_COURSE_FROM_CATALOGUE_PATH } from "~/modules/Admin/AddCourse/utils/addCourseOrigin";
import { ContentMarketplaceCoursesRow } from "~/modules/ContentMarketplace/components/ContentMarketplaceCoursesRow";
import {
  COURSES_VIEW_ACTIONS_CLASS_NAME,
  COURSES_VIEW_TOGGLE_CORNER_CLASS_NAME,
  CoursesViewToggle,
} from "~/modules/Courses/components/CoursesViewToggle";
import { CreateCourseButton } from "~/modules/Courses/components/CreateCourseButton";
import { COURSES_VIEWS } from "~/modules/Courses/utils/coursesView";
import { sumChapterDisplayDurations } from "~/modules/Courses/utils/formatDuration";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { CERTIFICATES_SECTION_ID } from "~/modules/Profile/Certificates/certificates.constants";

import { COURSES_PAGE_HANDLES } from "../../../../../e2e/data/courses/handles";

import { AddCategoryRow } from "./admin/AddCategoryRow";
import { AddCourseToCategoryButton } from "./admin/AddCourseToCategoryButton";
import { FeaturedCourseDialog } from "./admin/FeaturedCourseDialog";
import { CourseCatalogToolbar } from "./CourseCatalogToolbar";
import HeroBanner from "./HeroBanner";
import HeroBannerSkeleton from "./HeroBannerSkeleton";
import ModernCourseCarousel from "./ModernCourseCarousel";
import ModernCourseRowSkeleton from "./ModernCourseRowSkeleton";
import TopCoursesCarousel from "./TopCoursesCarousel";

import type { GetAllCategoriesResponse } from "~/api/generated-api";

const COURSE_PAGE_SIZE = 5;
const CATEGORY_PAGE_SIZE = 4;
// The toolbar lists every category at once; rows keep loading four at a time.
const TOOLBAR_CATEGORY_PAGE_SIZE = 100;
const COMPLETED_COURSES_ANCHOR_ID = "completed-courses";

type CourseChapterProgress = {
  id: string;
  courseChapterCount: number;
  completedChapterCount?: number | null;
};

const getCourseProgressPercent = (course: CourseChapterProgress) =>
  Math.round(((course.completedChapterCount ?? 0) / course.courseChapterCount) * 100);

const isCourseCompleted = (course: CourseChapterProgress) =>
  course.courseChapterCount > 0 && getCourseProgressPercent(course) >= 100;

const getProgressByCourseId = (courses: CourseChapterProgress[]) =>
  courses.reduce<Record<string, number | undefined>>((progress, course) => {
    if (course.courseChapterCount > 0) progress[course.id] = getCourseProgressPercent(course);
    return progress;
  }, {});

const getCategoryAnchorId = (categoryId: string) => `catalog-category-${categoryId}`;

// Search results are counted per search term, so counts from an earlier term never leak into the next.
const getResultCountKey = (searchTitle: string, categoryId: string) =>
  `${categoryId}:${searchTitle}`;

type CategoryCoursesRowProps = {
  category: GetAllCategoriesResponse["data"][number];
  progressByCourseId: Record<string, number | undefined>;
  userId?: string;
  rowRef?: Ref<HTMLElement>;
  canAddCourses: boolean;
  searchTitle: string;
  onResultCountChange: (searchTitle: string, categoryId: string, count: number) => void;
};

type PendingCategory = { id: string; title: string };

type HeroCourse = {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
  trailerUrl?: string | null;
  estimatedDurationMinutes?: number;
  lessonCount?: number;
  slug: string;
};

const CategoryCoursesRow = ({
  category,
  progressByCourseId,
  userId,
  rowRef,
  canAddCourses,
  searchTitle,
  onResultCountChange,
}: CategoryCoursesRowProps) => {
  const { language } = useLanguageStore();
  const prefetchedAfterPageRef = useRef(0);
  const hasNextPageRef = useRef(false);
  const isCoursePageFetchQueuedRef = useRef(false);
  const previousVisibleCourseCountRef = useRef<number | null>(null);
  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteAvailableCourses(
      {
        category: category.title,
        language,
        userId,
        ...(searchTitle && { title: searchTitle }),
      },
      COURSE_PAGE_SIZE,
      { notifyOnChangeProps: ["data", "isLoading", "hasNextPage", "isFetchingNextPage"] },
    );
  const fetchNextPageRef = useRef(fetchNextPage);

  useEffect(() => {
    hasNextPageRef.current = hasNextPage;
    fetchNextPageRef.current = fetchNextPage;
  }, [fetchNextPage, hasNextPage]);

  const courses = useMemo(
    () => data?.pages.flatMap((page) => page.data).filter((course) => !course.enrolled) ?? [],
    [data],
  );
  const loadedCoursePages = data?.pages.length ?? 0;
  const isSearching = searchTitle.length > 0;
  const anchorId = getCategoryAnchorId(category.id);

  useEffect(() => {
    if (isLoading) return;

    onResultCountChange(searchTitle, category.id, courses.length);
  }, [category.id, courses.length, isLoading, onResultCountChange, searchTitle]);
  const watchedSlideIndex = loadedCoursePages > 1 ? courses.length - 1 : undefined;

  const prefetchNextPageAfter = useCallback((currentPage: number) => {
    if (prefetchedAfterPageRef.current >= currentPage) return;
    if (!hasNextPageRef.current) return;
    if (isCoursePageFetchQueuedRef.current) return;

    prefetchedAfterPageRef.current = currentPage;
    isCoursePageFetchQueuedRef.current = true;

    requestAnimationFrame(() => {
      void fetchNextPageRef.current().finally(() => {
        isCoursePageFetchQueuedRef.current = false;
      });
    });
  }, []);

  useEffect(() => {
    if (!data?.pages.length) return;

    prefetchNextPageAfter(1);
  }, [data?.pages.length, prefetchNextPageAfter]);

  useEffect(() => {
    if (!data?.pages.length) return;

    const previousVisibleCourseCount = previousVisibleCourseCountRef.current;
    previousVisibleCourseCountRef.current = courses.length;

    if (previousVisibleCourseCount === null) return;
    if (courses.length > previousVisibleCourseCount) return;

    prefetchNextPageAfter(loadedCoursePages);
  }, [courses.length, data?.pages.length, loadedCoursePages, prefetchNextPageAfter]);

  const handleWatchedSlideVisible = useCallback(
    (slideIndex: number) => {
      const visiblePage = Math.floor(slideIndex / COURSE_PAGE_SIZE) + 1;

      prefetchNextPageAfter(visiblePage);
    },
    [prefetchNextPageAfter],
  );

  if (isLoading) {
    return <ModernCourseRowSkeleton title={category.title} />;
  }

  // While searching, rows without matches collapse, even the admin's empty rows with "Add course".
  // The placeholder stays for the scroll anchor and the next-page observer; its negative margin
  // cancels one of the 48px gaps around it, so hidden rows leave no extra space.
  if (!courses.length && (!canAddCourses || isSearching)) {
    return (
      <div
        id={anchorId}
        ref={rowRef as Ref<HTMLDivElement>}
        className="-mt-mds-48 h-0 scroll-mt-[calc(var(--top-bar-height)+var(--mds-space-24))]"
      />
    );
  }

  return (
    <ModernCourseCarousel
      title={category.title}
      courses={courses}
      progressByCourseId={progressByCourseId}
      hasNextPage={hasNextPage}
      isFetchingNextPage={isFetchingNextPage}
      fetchNextPage={fetchNextPage}
      watchSlideIndex={watchedSlideIndex}
      onWatchedSlideVisible={handleWatchedSlideVisible}
      rowRef={rowRef}
      anchorId={anchorId}
      headerAction={
        canAddCourses && (
          <AddCourseToCategoryButton categoryId={category.id} categoryTitle={category.title} />
        )
      }
    />
  );
};

const ModernCoursesView = () => {
  const { t } = useTranslation();

  const { language } = useLanguageStore();
  const { data: currentUser } = useCurrentUser();
  const { data: globalSettings } = useGlobalSettings();
  const featuredCourseId = globalSettings?.featuredCourseId ?? null;
  const { data: featuredCourse, isLoading: isFeaturedCourseLoading } = useQuery({
    ...courseQueryOptions(featuredCourseId ?? "", language),
    enabled: Boolean(featuredCourseId),
  });
  const { hasAccess: canManageFeaturedCourse } = usePermissions({
    required: PERMISSIONS.SETTINGS_MANAGE,
  });
  const { hasAccess: canOpenCoursesTable } = usePermissions({
    required: COURSES_TABLE_PERMISSIONS,
  });
  const { hasAccess: canManageCategories } = usePermissions({
    required: PERMISSIONS.CATEGORY_MANAGE,
  });
  const { hasAccess: canCreateCourse } = usePermissions({
    required: PERMISSIONS.COURSE_CREATE,
  });
  const [pendingCategories, setPendingCategories] = useState<PendingCategory[]>([]);
  const [isFeaturedDialogOpen, setIsFeaturedDialogOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const searchTitle = useDebounce(searchValue.trim(), 300);
  const isSearching = searchTitle.length > 0;
  const [pendingCategoryId, setPendingCategoryId] = useState<string | null>(null);
  const [isCompletedScrollPending, setIsCompletedScrollPending] = useState(false);
  const [resultCounts, setResultCounts] = useState<Record<string, number>>({});

  const handleResultCountChange = useCallback(
    (rowSearchTitle: string, categoryId: string, count: number) => {
      const key = getResultCountKey(rowSearchTitle, categoryId);

      setResultCounts((current) =>
        current[key] === count ? current : { ...current, [key]: count },
      );
    },
    [],
  );

  const { data: availableHeroCoursesData, isLoading: isAvailableHeroCoursesLoading } =
    useInfiniteAvailableCourses(
      {
        language,
        userId: currentUser?.id,
      },
      COURSE_PAGE_SIZE,
    );

  const { data: topCourses, isLoading: isTopCoursesLoading } = useTopCourses({
    limit: 5,
    days: 30,
    language,
  });

  const {
    data: studentCoursesData,
    isLoading: isStudentCoursesLoading,
    hasNextPage: hasNextStudentCoursesPage,
    isFetchingNextPage: isFetchingNextStudentCoursesPage,
    fetchNextPage: fetchNextStudentCoursesPage,
  } = useInfiniteStudentCourses({ language }, COURSE_PAGE_SIZE);

  const {
    data: categoriesData,
    isLoading: isCategoriesLoading,
    hasNextPage: hasNextCategoriesPage,
    isFetchingNextPage: isFetchingNextCategoriesPage,
    fetchNextPage: fetchNextCategoriesPage,
  } = useInfiniteAvailableCourseCategories(
    { language, userId: currentUser?.id },
    CATEGORY_PAGE_SIZE,
  );

  const categories = useMemo(
    () =>
      categoriesData?.pages
        .flatMap((page) => page.data)
        .sort((a, b) => a.title.localeCompare(b.title)) ?? [],
    [categoriesData],
  );

  const { data: toolbarCategoriesData } = useInfiniteAvailableCourseCategories(
    { language, userId: currentUser?.id },
    TOOLBAR_CATEGORY_PAGE_SIZE,
  );

  const toolbarCategories = useMemo(
    () =>
      (toolbarCategoriesData?.pages.flatMap((page) => page.data) ?? [])
        .map(({ id, title }) => ({ id, title }))
        .sort((first, second) => first.title.localeCompare(second.title)),
    [toolbarCategoriesData],
  );

  // A chip's row may not be loaded yet (rows arrive four at a time), so keep loading until it exists.
  useEffect(() => {
    if (!pendingCategoryId) return;

    const row = document.getElementById(getCategoryAnchorId(pendingCategoryId));
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "start" });
      setPendingCategoryId(null);
      return;
    }

    if (!hasNextCategoriesPage) {
      setPendingCategoryId(null);
      return;
    }

    if (!isFetchingNextCategoriesPage) void fetchNextCategoriesPage();
  }, [
    categories,
    fetchNextCategoriesPage,
    hasNextCategoriesPage,
    isFetchingNextCategoriesPage,
    pendingCategoryId,
  ]);

  // "Completed" sits below every category row and is hidden while searching, so clear the search
  // and load the remaining rows first; otherwise they would push the row down after the scroll.
  useEffect(() => {
    if (!isCompletedScrollPending || isSearching || isCategoriesLoading) return;

    if (hasNextCategoriesPage) {
      if (!isFetchingNextCategoriesPage) void fetchNextCategoriesPage();
      return;
    }

    document
      .getElementById(COMPLETED_COURSES_ANCHOR_ID)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    setIsCompletedScrollPending(false);
  }, [
    categories,
    fetchNextCategoriesPage,
    hasNextCategoriesPage,
    isCategoriesLoading,
    isCompletedScrollPending,
    isFetchingNextCategoriesPage,
    isSearching,
  ]);

  const handleCompletedSelect = useCallback(() => {
    setSearchValue("");
    setIsCompletedScrollPending(true);
  }, []);

  const hasNoSearchResults =
    isSearching &&
    !isCategoriesLoading &&
    !hasNextCategoriesPage &&
    categories.every((category) => resultCounts[getResultCountKey(searchTitle, category.id)] === 0);

  const emptyPendingCategories = useMemo(() => {
    const loadedCategoryIds = new Set(categories.map((category) => category.id));

    return pendingCategories.filter((category) => !loadedCategoryIds.has(category.id));
  }, [categories, pendingCategories]);

  const handleCategoryCreated = useCallback((category: PendingCategory) => {
    setPendingCategories((current) => [...current, category]);
  }, []);

  const studentCourses = useMemo(
    () => studentCoursesData?.pages.flatMap((page) => page.data) ?? [],
    [studentCoursesData],
  );

  const availableHeroCourses = useMemo(
    () => availableHeroCoursesData?.pages.flatMap((page) => page.data) ?? [],
    [availableHeroCoursesData],
  );

  const progressByCourseId = useMemo(() => getProgressByCourseId(studentCourses), [studentCourses]);

  // Finished courses move to the "Completed" row at the bottom.
  const unfinishedStudentCourses = useMemo(
    () => studentCourses.filter((course) => !isCourseCompleted(course)),
    [studentCourses],
  );
  const isWaitingForUnfinishedCourses =
    unfinishedStudentCourses.length === 0 && Boolean(hasNextStudentCoursesPage);

  // Loaded pages may hold only finished courses; keep loading until one to continue shows up.
  useEffect(() => {
    if (isWaitingForUnfinishedCourses && !isFetchingNextStudentCoursesPage) {
      void fetchNextStudentCoursesPage();
    }
  }, [
    fetchNextStudentCoursesPage,
    isFetchingNextStudentCoursesPage,
    isWaitingForUnfinishedCourses,
  ]);

  // "Completed" needs every enrolled course, not only the pages "Continue learning" has loaded.
  const { data: allStudentCourses } = useStudentCourses({ language });

  const completedCourses = useMemo(
    () => (allStudentCourses ?? []).filter(isCourseCompleted),
    [allStudentCourses],
  );

  const completedProgressByCourseId = useMemo(
    () => getProgressByCourseId(completedCourses),
    [completedCourses],
  );

  const { heroCourse, isHeroLoading } = useMemo<{
    heroCourse?: HeroCourse;
    isHeroLoading: boolean;
  }>(() => {
    if (featuredCourseId) {
      if (featuredCourse) {
        return {
          heroCourse: {
            id: featuredCourse.id,
            title: featuredCourse.title,
            thumbnailUrl: featuredCourse.thumbnailUrl,
            trailerUrl: featuredCourse.trailerUrl,
            estimatedDurationMinutes:
              sumChapterDisplayDurations(
                featuredCourse.chapters.map((chapter) => chapter.estimatedDurationSeconds),
              ) / 60,
            lessonCount: featuredCourse.chapters.reduce(
              (total, chapter) => total + chapter.lessonCount,
              0,
            ),
            slug: featuredCourse.slug,
          },
          isHeroLoading: false,
        };
      }

      if (isFeaturedCourseLoading) return { heroCourse: undefined, isHeroLoading: true };
    }

    const topHero = topCourses?.[0];
    if (topHero) return { heroCourse: topHero, isHeroLoading: false };
    if (isTopCoursesLoading) return { heroCourse: undefined, isHeroLoading: true };

    const availableHero = availableHeroCourses.find((course) => !course.enrolled);
    if (availableHero) return { heroCourse: availableHero, isHeroLoading: false };
    if (isAvailableHeroCoursesLoading) return { heroCourse: undefined, isHeroLoading: true };

    const studentHero = studentCourses?.[0];
    if (studentHero) return { heroCourse: studentHero, isHeroLoading: false };
    if (isStudentCoursesLoading) return { heroCourse: undefined, isHeroLoading: true };

    return { heroCourse: undefined, isHeroLoading: false };
  }, [
    topCourses,
    availableHeroCourses,
    studentCourses,
    isTopCoursesLoading,
    isAvailableHeroCoursesLoading,
    isStudentCoursesLoading,
    featuredCourse,
    featuredCourseId,
    isFeaturedCourseLoading,
  ]);

  const categoryObserverRef = useRef<IntersectionObserver | null>(null);
  const isCategoryFetchQueuedRef = useRef(false);
  const lastCategoryRowRef = useCallback(
    (node: HTMLElement | null) => {
      categoryObserverRef.current?.disconnect();
      categoryObserverRef.current = null;

      if (!node) return;
      if (!hasNextCategoriesPage) return;

      categoryObserverRef.current = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) return;
          if (entry.intersectionRatio < 0.35) return;
          if (isFetchingNextCategoriesPage) return;
          if (isCategoryFetchQueuedRef.current) return;

          isCategoryFetchQueuedRef.current = true;
          void fetchNextCategoriesPage().finally(() => {
            isCategoryFetchQueuedRef.current = false;
          });
        },
        { threshold: 0.35 },
      );

      categoryObserverRef.current.observe(node);
    },
    [fetchNextCategoriesPage, hasNextCategoriesPage, isFetchingNextCategoriesPage],
  );

  useEffect(() => {
    return () => {
      categoryObserverRef.current?.disconnect();
    };
  }, []);

  const renderCourses = () => {
    if (isHeroLoading && !heroCourse) {
      return (
        <>
          <HeroBannerSkeleton />
          <div className="relative z-30 flex flex-col gap-y-mds-48 py-6 pb-12 md:py-8 md:pb-8">
            <ModernCourseRowSkeleton />
            {Array.from({ length: CATEGORY_PAGE_SIZE }).map((_, index) => (
              <ModernCourseRowSkeleton key={index} />
            ))}
          </div>
        </>
      );
    }

    if (!heroCourse) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 text-neutral-800">
          {t("studentCoursesView.other.cannotFindCourses")}
          {canCreateCourse && (
            <Button asChild>
              <Link to="/admin/beta-courses/new">
                <PlusIcon className="mr-1 size-5" />
                {t("adminCourseView.settings.header")}
              </Link>
            </Button>
          )}
        </div>
      );
    }

    return (
      <>
        <HeroBanner
          id={heroCourse.id}
          title={heroCourse.title}
          thumbnailUrl={heroCourse.thumbnailUrl}
          trailerUrl={heroCourse.trailerUrl}
          estimatedDurationMinutes={heroCourse.estimatedDurationMinutes}
          lessonCount={heroCourse.lessonCount}
          courseSlug={heroCourse.slug}
          onEditFeatured={canManageFeaturedCourse ? () => setIsFeaturedDialogOpen(true) : undefined}
        />

        {canManageFeaturedCourse && (
          <FeaturedCourseDialog
            open={isFeaturedDialogOpen}
            onOpenChange={setIsFeaturedDialogOpen}
            featuredCourseId={featuredCourseId}
          />
        )}

        {/* While searching, few or no matching rows would make the page shorter than its scroll
            position; the browser would then pull the page up. At least a screen of height keeps
            the search field where it was. */}
        <div
          className={cn("relative z-30 flex flex-col gap-y-mds-48 py-6 pb-12 md:py-8 md:pb-8", {
            "min-h-screen": isSearching,
          })}
        >
          {match({
            hasCourses: unfinishedStudentCourses.length > 0,
            isLoading: isStudentCoursesLoading || isWaitingForUnfinishedCourses,
          })
            .with({ isLoading: true }, () => (
              <ModernCourseRowSkeleton
                title={t("studentCoursesView.modernView.continueLearning")}
              />
            ))
            .with({ hasCourses: true }, () => (
              <ModernCourseCarousel
                title={t("studentCoursesView.modernView.continueLearning")}
                courses={unfinishedStudentCourses}
                progressByCourseId={progressByCourseId}
                hasNextPage={hasNextStudentCoursesPage}
                isFetchingNextPage={isFetchingNextStudentCoursesPage}
                fetchNextPage={() => void fetchNextStudentCoursesPage()}
              />
            ))
            .otherwise(() => null)}

          <CourseCatalogToolbar
            categories={toolbarCategories}
            searchValue={searchValue}
            onSearchChange={setSearchValue}
            onCategorySelect={setPendingCategoryId}
            completedCount={completedCourses.length}
            onCompletedSelect={handleCompletedSelect}
            canEditCategories={canManageCategories}
          />

          {hasNoSearchResults && (
            <p className="body-base px-4 text-mds-text-muted md:px-8">
              {t("studentCoursesView.modernView.catalogToolbar.noResults", {
                query: searchTitle,
              })}
            </p>
          )}

          {!isSearching && Boolean(topCourses?.length) && (
            <section>
              <h2 className="h3 px-4 md:px-8">{t("studentCoursesView.modernView.topCourses")}</h2>
              <TopCoursesCarousel courses={topCourses ?? []} />
            </section>
          )}

          {match({ isLoading: isCategoriesLoading })
            .with({ isLoading: true }, () =>
              Array.from({ length: CATEGORY_PAGE_SIZE }).map((_, index) => (
                <ModernCourseRowSkeleton key={index} />
              )),
            )
            .otherwise(() =>
              categories.map((category, index) => (
                <CategoryCoursesRow
                  key={category.id}
                  category={category}
                  progressByCourseId={progressByCourseId}
                  userId={currentUser?.id}
                  rowRef={index === categories.length - 1 ? lastCategoryRowRef : undefined}
                  canAddCourses={canCreateCourse}
                  searchTitle={searchTitle}
                  onResultCountChange={handleResultCountChange}
                />
              )),
            )}

          {canCreateCourse &&
            !isSearching &&
            emptyPendingCategories.map((category) => (
              <ModernCourseCarousel
                key={category.id}
                title={category.title}
                courses={[]}
                headerAction={
                  <AddCourseToCategoryButton
                    categoryId={category.id}
                    categoryTitle={category.title}
                  />
                }
              />
            ))}

          {canManageCategories && !isCategoriesLoading && !isSearching && (
            <div className="px-4 md:px-8">
              <AddCategoryRow onCreated={handleCategoryCreated} />
            </div>
          )}

          {!isCategoriesLoading && !isSearching && <ContentMarketplaceCoursesRow />}

          {!isSearching && completedCourses.length > 0 && (
            <ModernCourseCarousel
              title={t("studentCoursesView.modernView.completedCourses")}
              eyebrow={
                <>
                  <span>{t("studentCoursesView.modernView.completedCoursesHint")}</span>
                  {currentUser && (
                    <>
                      {/* Left padding matches the link's inner padding, so the dot sits halfway between the texts. */}
                      <span aria-hidden className="pl-mds-8">
                        ·
                      </span>
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="-my-mds-4 h-auto gap-x-mds-8 px-mds-8 py-mds-4"
                      >
                        <Link to={`/profile/${currentUser.id}#${CERTIFICATES_SECTION_ID}`}>
                          {t("studentCoursesView.modernView.downloadCertificates")}
                          <ArrowRight className="size-4" aria-hidden />
                        </Link>
                      </Button>
                    </>
                  )}
                </>
              }
              anchorId={COMPLETED_COURSES_ANCHOR_ID}
              courses={completedCourses}
              progressByCourseId={completedProgressByCourseId}
            />
          )}

          {isFetchingNextCategoriesPage &&
            Array.from({ length: CATEGORY_PAGE_SIZE }).map((_, index) => (
              <ModernCourseRowSkeleton key={`next-category-skeleton-${index}`} />
            ))}
        </div>
      </>
    );
  };

  return (
    <PageWrapper isBarebones className="mb-4 min-h-screen w-full p-0" wrapperClassName="min-h-full">
      <div className="relative min-h-screen" data-testid={COURSES_PAGE_HANDLES.MODERN_VIEW}>
        {(canOpenCoursesTable || canCreateCourse) && (
          <div
            className={cn(COURSES_VIEW_TOGGLE_CORNER_CLASS_NAME, COURSES_VIEW_ACTIONS_CLASS_NAME)}
          >
            {canOpenCoursesTable && <CoursesViewToggle active={COURSES_VIEWS.CATALOGUE} />}
            {canCreateCourse && (
              <CreateCourseButton
                testId={COURSES_PAGE_HANDLES.CATALOGUE_CREATE_BUTTON}
                to={ADD_COURSE_FROM_CATALOGUE_PATH}
                // Phones: it would cover the featured course; courses are created on larger screens.
                className="hidden md:inline-flex"
              />
            )}
          </div>
        )}
        <div className="overflow-x-hidden">{renderCourses()}</div>
      </div>
    </PageWrapper>
  );
};

export default ModernCoursesView;
