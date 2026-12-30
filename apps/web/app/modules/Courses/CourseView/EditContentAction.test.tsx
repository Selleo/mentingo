import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { EditContentAction } from "./EditContentAction";

const {
  accessState,
  missingTranslationsState,
  navigateMock,
  translationState,
  useMissingTranslationsMock,
} = vi.hoisted(() => {
  const missingTranslationsState = { hasMissingTranslations: false };

  return {
    accessState: {
      isAdminExperience: true,
      originType: null as string | null,
      chapters: [] as { id: string; lessons: { id: string }[] }[],
    },
    missingTranslationsState,
    translationState: { isTranslationInProgress: false },
    navigateMock: vi.fn(),
    useMissingTranslationsMock: vi.fn(() => ({
      data: { data: { hasMissingTranslations: missingTranslationsState.hasMissingTranslations } },
    })),
  };
});

vi.mock("@remix-run/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@remix-run/react")>()),
  useNavigate: () => navigateMock,
}));

vi.mock("~/api/queries/admin/useHasMissingTranslations", () => ({
  useMissingTranslations: useMissingTranslationsMock,
}));

vi.mock("./useCourseTranslationState", () => ({
  useCourseTranslationState: () => translationState,
}));

vi.mock("../context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: {
      id: "course-1",
      slug: "course-slug",
      chapters: accessState.chapters,
      originType: accessState.originType,
    },
    isAdminExperience: accessState.isAdminExperience,
  }),
}));

describe("EditContentAction", () => {
  beforeEach(() => {
    accessState.isAdminExperience = true;
    accessState.originType = null;
    accessState.chapters = [];
    missingTranslationsState.hasMissingTranslations = false;
    translationState.isTranslationInProgress = false;
    navigateMock.mockClear();
    useMissingTranslationsMock.mockClear();
  });

  it("opens the first saved lesson inline even when the previous chapter is empty", async () => {
    accessState.chapters = [
      { id: "one", lessons: [] },
      { id: "two", lessons: [{ id: "lesson-2" }] },
    ];
    const user = userEvent.setup();
    renderWith().render(<EditContentAction language="en" />);
    await user.click(screen.getByRole("button", { name: "Edit content" }));
    expect(navigateMock).toHaveBeenCalledWith("/course/course-slug/lesson/lesson-2", {
      state: { editLesson: true },
    });
  });

  it("opens an unsaved content lesson when the author has a chapter but no lessons", async () => {
    accessState.chapters = [{ id: "one", lessons: [] }];
    const user = userEvent.setup();
    renderWith().render(<EditContentAction language="en" />);
    await user.click(screen.getByRole("button", { name: "Edit content" }));
    expect(navigateMock).toHaveBeenCalledWith(
      "/course/course-slug/lesson/new?draftLesson=content&draftChapter=one",
      { state: { chapterId: "one" } },
    );
  });

  it("opens the admin editor to create the very first chapter", async () => {
    const user = userEvent.setup();

    renderWith().render(<EditContentAction language="en" />);

    await user.click(screen.getByRole("button", { name: "Edit content" }));

    expect(navigateMock).toHaveBeenCalledWith("/admin/beta-courses/course-1");
    expect(screen.queryByRole("button", { name: "Missing translations" })).not.toBeInTheDocument();
  });

  it("warns about missing translations in the selected course language", async () => {
    const user = userEvent.setup();
    missingTranslationsState.hasMissingTranslations = true;

    renderWith().render(<EditContentAction language="pl" />);

    expect(useMissingTranslationsMock).toHaveBeenCalledWith("course-1", "pl", true);

    const warning = screen.getByRole("button", { name: "Missing translations" });
    const editContent = screen.getByRole("button", { name: "Edit content" });

    expect(warning.compareDocumentPosition(editContent)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await user.hover(warning);

    expect(
      await screen.findAllByText(
        "Some course content is missing a translation in the selected language.",
      ),
    ).not.toHaveLength(0);
  });

  it("hides the missing-translation warning while an AI translation is filling the gaps", () => {
    missingTranslationsState.hasMissingTranslations = true;
    translationState.isTranslationInProgress = true;

    renderWith().render(<EditContentAction language="pl" />);

    expect(screen.queryByRole("button", { name: "Missing translations" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit content" })).toBeInTheDocument();
  });

  it("is hidden for exported courses and outside the editor view", () => {
    accessState.originType = COURSE_ORIGIN_TYPES.EXPORTED;

    const { unmount } = renderWith().render(<EditContentAction language="en" />);

    expect(screen.queryByRole("button", { name: "Edit content" })).not.toBeInTheDocument();
    unmount();

    accessState.originType = null;
    accessState.chapters = [];
    accessState.isAdminExperience = false;

    renderWith().render(<EditContentAction language="en" />);

    expect(screen.queryByRole("button", { name: "Edit content" })).not.toBeInTheDocument();
  });
});
