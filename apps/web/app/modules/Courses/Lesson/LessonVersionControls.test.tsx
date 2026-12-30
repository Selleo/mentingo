import { PERMISSIONS } from "@repo/shared";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { LessonVersionControls } from "./LessonVersionControls";

import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  course: {
    id: "course-1",
    baseLanguage: "en",
    courseType: "default",
    originType: "regular",
    isContentReadonly: false,
  },
  isAdminExperience: true,
  courseGenerationEnabled: true,
  permissions: [] as string[],
  navigate: vi.fn(),
  flush: vi.fn(),
  restartSession: vi.fn(),
  fetchQuery: vi.fn(),
  forgetEditedLessons: vi.fn(),
}));

vi.mock("~/api/utils/lessonAuthoring", () => ({
  forgetEditedLessons: mocks.forgetEditedLessons,
}));

vi.mock("@remix-run/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@remix-run/react")>()),
  useNavigate: () => mocks.navigate,
}));
vi.mock("~/api/queryClient", () => ({ queryClient: { fetchQuery: mocks.fetchQuery } }));
vi.mock("~/api/queries/useLumaConfigured", () => ({
  useLumaConfigured: () => ({ data: { courseGenerationEnabled: mocks.courseGenerationEnabled } }),
}));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: ({ all }: { all: string[] }) => ({
    hasAccess: all.every((permission) => mocks.permissions.includes(permission)),
  }),
}));
vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: mocks.course,
    isAdminExperience: mocks.isAdminExperience,
  }),
}));
vi.mock("./LessonEditorContext", () => ({
  useOptionalLessonEditor: () => ({
    actions: { flush: mocks.flush },
    formBusy: false,
    restartSession: mocks.restartSession,
  }),
}));

type BarProps = {
  actions: ReactNode;
  onBeforePublish: () => Promise<boolean>;
  onBeforeDiscard: () => Promise<void>;
  onPublished: (publication: { isNewVersion: boolean }) => void;
  onDiscarded: () => void;
};

vi.mock("~/modules/Admin/EditCourse/components/CourseVersion/CourseVersionBar", () => ({
  CourseVersionBar: (props: BarProps) => {
    const publish = async (isNewVersion: boolean) => {
      if (await props.onBeforePublish()) props.onPublished({ isNewVersion });
    };
    const discard = async () => {
      await props.onBeforeDiscard();
      props.onDiscarded();
    };
    return (
      <div>
        {props.actions}
        <button onClick={() => publish(true)}>Publish version</button>
        <button onClick={() => publish(false)}>Publish fix</button>
        <button onClick={discard}>Discard</button>
      </div>
    );
  },
}));

const renderControls = (lessonId = "draft-lesson") =>
  renderWith().render(<LessonVersionControls courseId="course-slug" lessonId={lessonId} />);

describe("LessonVersionControls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdminExperience = true;
    mocks.courseGenerationEnabled = true;
    mocks.permissions = [PERMISSIONS.COURSE_AI_GENERATION];
    mocks.flush.mockResolvedValue(true);
    mocks.fetchQuery.mockResolvedValue({
      data: { lessons: [{ draftLessonId: "draft-lesson", publishedLessonId: "live-lesson" }] },
    });
  });

  it("stays on the lesson after publishing a new version", async () => {
    const user = userEvent.setup();
    renderControls();
    await user.click(screen.getByRole("button", { name: "Publish version" }));
    await waitFor(() => expect(mocks.restartSession).toHaveBeenCalledOnce());
    expect(mocks.forgetEditedLessons).toHaveBeenCalledOnce();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("opens the new version's lesson when the address still shows the replaced one", async () => {
    const user = userEvent.setup();
    renderControls("live-lesson");
    await user.click(screen.getByRole("button", { name: "Publish version" }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith("/course/course-slug/lesson/draft-lesson", {
        replace: true,
      }),
    );
  });

  it.each(["Publish fix", "Discard"])("returns to the published lesson after %s", async (name) => {
    const user = userEvent.setup();
    renderControls();
    await user.click(screen.getByRole("button", { name }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith("/course/course-slug/lesson/live-lesson", {
        replace: true,
      }),
    );
  });

  it("returns to the course when the discarded lesson was never published", async () => {
    const user = userEvent.setup();
    mocks.fetchQuery.mockResolvedValue({
      data: { lessons: [{ draftLessonId: "draft-lesson", publishedLessonId: null }] },
    });
    renderControls();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith("/course/course-slug", { replace: true }),
    );
  });

  it("does not publish or leave while edits cannot be saved", async () => {
    const user = userEvent.setup();
    mocks.flush.mockResolvedValue(false);
    renderControls();
    await user.click(screen.getByRole("button", { name: "Publish version" }));
    await user.click(screen.getByTestId(LEARNING_HANDLES.EDIT_WITH_AI));
    expect(mocks.restartSession).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("opens the AI chat of the course editor in the base language", async () => {
    const user = userEvent.setup();
    renderControls();
    await user.click(screen.getByTestId(LEARNING_HANDLES.EDIT_WITH_AI));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        "/admin/beta-courses/course-1/authoring?language=en",
      ),
    );
  });

  it("hides the AI entry without the permission or the service", () => {
    mocks.permissions = [];
    const { unmount } = renderControls();
    expect(screen.queryByTestId(LEARNING_HANDLES.EDIT_WITH_AI)).not.toBeInTheDocument();
    unmount();
    mocks.permissions = [PERMISSIONS.COURSE_AI_GENERATION];
    mocks.courseGenerationEnabled = false;
    renderControls();
    expect(screen.queryByTestId(LEARNING_HANDLES.EDIT_WITH_AI)).not.toBeInTheDocument();
  });

  it("is hidden from learners and in learning mode", () => {
    mocks.isAdminExperience = false;
    renderControls();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
