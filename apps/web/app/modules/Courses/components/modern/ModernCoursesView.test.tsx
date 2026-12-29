import { PERMISSIONS } from "@repo/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import "~/utils/mocks/matchMedia.mock";

import ModernCoursesView from "./ModernCoursesView";

import type { ReactNode } from "react";

const state = vi.hoisted(() => ({
  canManageCategories: true,
  isCategoriesLoading: false,
  topCourses: [] as { id: string; title: string }[],
  studentCourses: [] as {
    id: string;
    title: string;
    courseChapterCount: number;
    completedChapterCount: number;
    isCompleted: boolean;
    progressPercentage: number;
  }[],
  continueLearningCourses: [] as {
    id: string;
    title: string;
    courseChapterCount: number;
    completedChapterCount: number;
    isCompleted: boolean;
    progressPercentage: number;
  }[],
}));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@remix-run/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@remix-run/react")>()),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ isLoading: false }) }));
vi.mock("~/api/queries", () => ({
  useCurrentUser: () => ({ data: { id: "user" } }),
  courseQueryOptions: () => ({}),
  useInfiniteAvailableCourses: () => ({
    data: { pages: [{ data: [{ id: "course", title: "Course", slug: "course" }] }] },
    isLoading: false,
    hasNextPage: false,
  }),
  useInfiniteStudentCourses: () => ({
    data: { pages: [{ data: state.continueLearningCourses }] },
    isLoading: false,
    hasNextPage: false,
  }),
  useStudentCourses: () => ({ data: state.studentCourses }),
  useInfiniteAvailableCourseCategories: () => ({
    data: { pages: [{ data: [{ id: "category", title: "Category" }] }] },
    isLoading: state.isCategoriesLoading,
    hasNextPage: false,
  }),
}));
vi.mock("~/api/queries/useGlobalSettings", () => ({ useGlobalSettings: () => ({ data: {} }) }));
vi.mock("~/api/queries/useTopCourses", () => ({
  useTopCourses: () => ({ data: state.topCourses, isLoading: false }),
}));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: ({ required }: { required: string | string[] }) => ({
    hasAccess: required === PERMISSIONS.CATEGORY_MANAGE && state.canManageCategories,
  }),
}));
vi.mock("~/modules/Dashboard/Settings/Language/LanguageStore", () => ({
  useLanguageStore: () => ({ language: "pl" }),
}));
vi.mock("~/components/PageWrapper", () => ({
  PageWrapper: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("~/modules/ContentMarketplace/components/ContentMarketplaceCoursesRow", () => ({
  ContentMarketplaceCoursesRow: () => <section aria-label="Course catalog" />,
}));
vi.mock("~/modules/Courses/components/CoursesViewToggle", () => ({
  CoursesViewToggle: () => null,
}));
vi.mock("~/modules/Courses/hooks/useCoursesViews", () => ({
  useCoursesViews: () => ["catalogue"],
}));
vi.mock("./admin/AddCategoryRow", () => ({
  AddCategoryRow: () => <button type="button">+ Dodaj kategorię</button>,
}));
vi.mock("./admin/AddCourseToCategoryButton", () => ({ AddCourseToCategoryButton: () => null }));
vi.mock("./admin/FeaturedCourseDialog", () => ({ FeaturedCourseDialog: () => null }));
vi.mock("./HeroBanner", () => ({ default: () => <section aria-label="Featured course" /> }));
vi.mock("./HeroBannerSkeleton", () => ({ default: () => <div>Loading featured course</div> }));
vi.mock("./ModernCourseCarousel", () => ({
  default: ({ title }: { title: string }) => <section aria-label={title} />,
}));
vi.mock("./ModernCourseRowSkeleton", () => ({ default: () => <div>Loading courses</div> }));
vi.mock("./TopCoursesCarousel", () => ({ default: () => null }));

describe("ModernCoursesView catalog placement", () => {
  beforeEach(() => {
    state.canManageCategories = true;
    state.isCategoriesLoading = false;
    state.topCourses = [];
    state.studentCourses = [];
    state.continueLearningCourses = [];
  });

  it("renders the catalog after the add-category control for category managers", () => {
    render(<ModernCoursesView />);

    const category = screen.getByRole("region", { name: "Category" });
    const addCategory = screen.getByRole("button", { name: "+ Dodaj kategorię" });
    const catalog = screen.getByRole("region", { name: "Course catalog" });

    expect(
      category.compareDocumentPosition(addCategory) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      addCategory.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps the catalog available without category-management permission", () => {
    state.canManageCategories = false;

    render(<ModernCoursesView />);

    expect(screen.getByRole("region", { name: "Course catalog" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Dodaj kategorię" })).not.toBeInTheDocument();
  });

  it.each([true, false])(
    "waits for categories before showing the catalog (category manager: %s)",
    (canManageCategories) => {
      state.canManageCategories = canManageCategories;
      state.isCategoriesLoading = true;

      const { rerender } = render(<ModernCoursesView />);

      // The hero is ready: this exercises the category guard, not the full-page loader.
      expect(screen.getByRole("region", { name: "Featured course" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Course catalog" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "+ Dodaj kategorię" })).not.toBeInTheDocument();
      expect(screen.getAllByText("Loading courses")).toHaveLength(4);

      state.isCategoriesLoading = false;
      rerender(<ModernCoursesView />);

      expect(screen.getByRole("region", { name: "Course catalog" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "+ Dodaj kategorię" }) !== null).toBe(
        canManageCategories,
      );
    },
  );

  it("lists the categories in the toolbar and narrows the page to search results", async () => {
    state.topCourses = [{ id: "top", title: "Top course" }];

    render(<ModernCoursesView />);

    expect(screen.getByTestId("course-catalog-category-chip")).toHaveTextContent("Category");
    expect(screen.getByText("studentCoursesView.modernView.topCourses")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("course-catalog-search"), {
      target: { value: "leadership" },
    });

    await waitFor(() =>
      expect(
        screen.queryByText("studentCoursesView.modernView.topCourses"),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("region", { name: "Course catalog" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Dodaj kategorię" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Category" })).toBeInTheDocument();
  });

  it("lists the user's finished courses in a Completed row at the bottom", () => {
    state.studentCourses = [
      {
        id: "done",
        title: "Done",
        courseChapterCount: 3,
        completedChapterCount: 3,
        isCompleted: true,
        progressPercentage: 100,
      },
      {
        id: "half",
        title: "Half",
        courseChapterCount: 4,
        completedChapterCount: 2,
        isCompleted: false,
        progressPercentage: 50,
      },
    ];

    render(<ModernCoursesView />);

    const catalog = screen.getByRole("region", { name: "Course catalog" });
    const completed = screen.getByRole("region", {
      name: "studentCoursesView.modernView.completedCourses",
    });

    expect(
      catalog.compareDocumentPosition(completed) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("moves finished courses out of Continue learning", () => {
    state.studentCourses = [
      {
        id: "done",
        title: "Done",
        courseChapterCount: 3,
        completedChapterCount: 3,
        isCompleted: true,
        progressPercentage: 100,
      },
    ];
    state.continueLearningCourses = state.studentCourses;

    render(<ModernCoursesView />);

    expect(
      screen.queryByRole("region", { name: "studentCoursesView.modernView.continueLearning" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "studentCoursesView.modernView.completedCourses" }),
    ).toBeInTheDocument();
  });

  it("keeps a completed course in the Completed row after a chapter is added to it", () => {
    state.studentCourses = [
      {
        id: "extended",
        title: "Extended",
        courseChapterCount: 4,
        completedChapterCount: 3,
        isCompleted: true,
        progressPercentage: 100,
      },
    ];
    state.continueLearningCourses = state.studentCourses;

    render(<ModernCoursesView />);

    expect(
      screen.queryByRole("region", { name: "studentCoursesView.modernView.continueLearning" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "studentCoursesView.modernView.completedCourses" }),
    ).toBeInTheDocument();
  });

  it("hides the Completed row when nothing is finished", () => {
    state.studentCourses = [
      {
        id: "half",
        title: "Half",
        courseChapterCount: 4,
        completedChapterCount: 2,
        isCompleted: false,
        progressPercentage: 50,
      },
    ];

    render(<ModernCoursesView />);

    expect(
      screen.queryByRole("region", { name: "studentCoursesView.modernView.completedCourses" }),
    ).not.toBeInTheDocument();
  });
});
