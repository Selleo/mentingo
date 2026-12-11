import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseAboutTab } from "./CourseAboutTab";

import type { GetCourseResponse } from "~/api/generated-api";

const updateCourse = vi.fn();
let mockedCourse: GetCourseResponse["data"];
let mockedIsAdminExperience = false;

vi.mock("../../context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: mockedCourse,
    isAdminExperience: mockedIsAdminExperience,
  }),
}));

vi.mock("~/api/mutations/admin/useUpdateCourse", () => ({
  useUpdateCourse: () => ({ mutateAsync: updateCourse, isPending: false }),
}));

vi.mock("~/components/RichText/Editor", () => ({
  BaseEditor: ({ content, onChange }: { content: string; onChange: (value: string) => void }) => (
    <textarea
      aria-label="Course description editor"
      value={content}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

vi.mock("~/components/RichText/Viever", () => ({
  default: ({ content }: { content: string }) => <div>{content}</div>,
}));

const createCourse = (
  overrides: Partial<GetCourseResponse["data"]> = {},
): GetCourseResponse["data"] =>
  ({
    id: "course-1",
    description: "<p>Shorten content production from weeks to minutes.</p>",
    learningOutcomes: ["Build engaging courses", "Create quizzes with AI"],
    originType: COURSE_ORIGIN_TYPES.REGULAR,
    ...overrides,
  }) as GetCourseResponse["data"];

const renderTab = () =>
  renderWith().render(<CourseAboutTab idOrSlug="course-slug" language="en" />);

describe("CourseAboutTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateCourse.mockResolvedValue(undefined);
    mockedCourse = createCourse();
    mockedIsAdminExperience = false;
  });

  it("shows the description and learning outcomes read-only to learners", () => {
    renderTab();

    expect(screen.getByRole("heading", { name: "Course description" })).toBeInTheDocument();
    expect(screen.getByText(/Shorten content production/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Learning outcomes" })).toBeInTheDocument();
    expect(screen.getByText("Build engaging courses")).toBeInTheDocument();
    expect(screen.queryByLabelText("Course description editor")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add/i })).not.toBeInTheDocument();
  });

  it("hides cards without content from learners and explains when nothing is there", () => {
    mockedCourse = createCourse({ description: "<p></p>", learningOutcomes: [] });

    renderTab();

    expect(screen.queryByRole("heading", { name: "Learning outcomes" })).not.toBeInTheDocument();
    expect(
      screen.getByText("This course has no description or learning outcomes yet."),
    ).toBeInTheDocument();
  });

  it("keeps a shared course read-only for administrators", () => {
    mockedIsAdminExperience = true;
    mockedCourse = createCourse({ originType: COURSE_ORIGIN_TYPES.EXPORTED });

    renderTab();

    expect(
      screen.queryByRole("button", { name: "Edit course description" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Build engaging courses" }),
    ).not.toBeInTheDocument();
  });

  it("saves an edited description for the selected language", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Edit course description" }));
    const editor = screen.getByLabelText("Course description editor");
    await user.clear(editor);
    await user.type(editor, "New description");
    await user.tab();

    await waitFor(() =>
      expect(updateCourse).toHaveBeenCalledWith({
        courseId: "course-1",
        data: { description: "New description", language: "en" },
        courseOverviewCache: { idOrSlug: "course-slug", language: "en" },
      }),
    );
  });

  it("keeps the description editor open while clicking inside it and saves on a click outside", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Edit course description" }));
    const editor = screen.getByLabelText("Course description editor");
    await user.clear(editor);
    await user.type(editor, "Clicked away");
    await user.click(editor);

    expect(updateCourse).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Course description editor")).toBeInTheDocument();

    await user.click(screen.getByRole("heading", { name: "Learning outcomes" }));

    await waitFor(() =>
      expect(updateCourse).toHaveBeenCalledWith(
        expect.objectContaining({ data: { description: "Clicked away", language: "en" } }),
      ),
    );
    expect(screen.queryByLabelText("Course description editor")).not.toBeInTheDocument();
  });

  it("does not save an emptied description", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Edit course description" }));
    await user.clear(screen.getByLabelText("Course description editor"));
    await user.tab();

    expect(updateCourse).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Edit course description" })).toBeInTheDocument();
  });

  it("cancels description editing with Escape", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Edit course description" }));
    await user.type(screen.getByLabelText("Course description editor"), " more");
    await user.keyboard("{Escape}");

    expect(updateCourse).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Course description editor")).not.toBeInTheDocument();
  });

  it("lets administrators edit and remove learning outcomes", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Build engaging courses" }));
    const outcomeInput = screen.getByDisplayValue("Build engaging courses");
    await user.clear(outcomeInput);
    await user.type(outcomeInput, "Build courses people finish{Enter}");

    await waitFor(() =>
      expect(updateCourse).toHaveBeenCalledWith({
        courseId: "course-1",
        data: {
          language: "en",
          learningOutcomes: ["Build courses people finish", "Create quizzes with AI"],
        },
        courseOverviewCache: { idOrSlug: "course-slug", language: "en" },
      }),
    );

    await user.click(screen.getAllByRole("button", { name: "Remove learning outcome" })[1]);

    await waitFor(() =>
      expect(updateCourse).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: { language: "en", learningOutcomes: ["Build courses people finish"] },
        }),
      ),
    );
  });

  it("opens a new learning outcome as a field and saves it", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Add learning outcome" }));
    await user.keyboard("Record podcasts with AI{Enter}");

    await waitFor(() =>
      expect(updateCourse).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            language: "en",
            learningOutcomes: [
              "Build engaging courses",
              "Create quizzes with AI",
              "Record podcasts with AI",
            ],
          },
        }),
      ),
    );
  });

  it("drops a new learning outcome left empty without saving", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Add learning outcome" }));
    await user.keyboard("{Escape}");

    expect(updateCourse).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button", { name: "Remove learning outcome" })).toHaveLength(2);
  });

  it("does not save when the outcomes did not change", async () => {
    mockedIsAdminExperience = true;
    const user = userEvent.setup();
    renderTab();

    await user.click(screen.getByRole("button", { name: "Build engaging courses" }));
    await user.keyboard("{Enter}");

    expect(updateCourse).not.toHaveBeenCalled();
  });
});
