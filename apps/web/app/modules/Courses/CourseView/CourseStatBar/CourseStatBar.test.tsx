import { PERMISSIONS } from "@repo/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseStatBar } from "./CourseStatBar";

const mocks = vi.hoisted(() => ({
  enrolledGroups: [
    {
      id: "mandatory-group",
      name: "Mandatory group",
      isMandatory: true,
      dueDate: "2026-08-01T00:00:00Z",
    },
    {
      id: "optional-group",
      name: "Optional group",
      isMandatory: false,
      dueDate: "2026-08-02T00:00:00Z",
    },
  ],
  useContentCreatorCourses: vi.fn(() => ({
    data: [],
  })),
  useGroupsByCourseQuery: vi.fn(),
  permissions: [] as string[],
  isAuthenticated: true,
  courseAccessState: {
    canEditCourse: true,
    dueDate: null as string | null,
    enrolledParticipantCount: undefined as number | undefined,
    isAdminExperience: true,
    updatedAt: undefined as string | undefined,
    baseLanguage: undefined as string | undefined,
    availableLocales: undefined as string[] | undefined,
    originType: "regular" as "regular" | "master" | "exported",
  },
  toggleLearningMode: vi.fn(),
  transferCourseOwnership: vi.fn(),
  updateCourse: vi.fn(),
  updateGroupDeadlines: vi.fn(),
}));

vi.mock("~/api/mutations", () => ({
  useToggleCourseStudentMode: () => ({
    mutate: mocks.toggleLearningMode,
  }),
}));

vi.mock("~/api/mutations/admin/useBulkGroupCourseEnroll", () => ({
  useBulkGroupCourseEnroll: () => ({
    mutate: mocks.updateGroupDeadlines,
    isPending: false,
  }),
}));

vi.mock("~/api/mutations/admin/useTransferCourseOwnership", () => ({
  useTransferCourseOwnership: () => ({
    mutateAsync: mocks.transferCourseOwnership,
    isPending: false,
  }),
}));

vi.mock("~/api/mutations/admin/useUpdateCourse", () => ({
  useUpdateCourse: () => ({
    mutateAsync: mocks.updateCourse,
    isPending: false,
  }),
}));

vi.mock("~/api/queries/admin/useGroupsByCourse", () => ({
  useGroupsByCourseQuery: (courseId: string, language: string) => {
    mocks.useGroupsByCourseQuery(courseId, language);

    return {
      data: courseId ? mocks.enrolledGroups : undefined,
    };
  },
}));

vi.mock("~/api/queries/admin/useCourseOwnershipCandidates", () => ({
  useCourseOwnershipCandidates: () => ({
    data: undefined,
  }),
}));

vi.mock("~/api/queries", () => ({
  useCurrentUser: () => ({
    data: mocks.isAuthenticated ? { permissions: mocks.permissions } : undefined,
  }),
}));

vi.mock("~/api/queries/useContentCreatorCourses", () => ({
  useContentCreatorCourses: mocks.useContentCreatorCourses,
}));

vi.mock("~/api/queries/useUserDetails", () => ({
  useUserDetails: () => ({
    data: undefined,
  }),
}));

vi.mock("../../context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: {
      id: "course-1",
      authorId: "author-1",
      chapters: [],
      completedChapterCount: 0,
      courseChapterCount: 0,
      dueDate: mocks.courseAccessState.dueDate,
      enrolledParticipantCount: mocks.courseAccessState.enrolledParticipantCount,
      hasCertificate: false,
      showAuthorSection: true,
      title: "Course title",
      updatedAt: mocks.courseAccessState.updatedAt,
      baseLanguage: mocks.courseAccessState.baseLanguage,
      availableLocales: mocks.courseAccessState.availableLocales,
      originType: mocks.courseAccessState.originType,
    },
    canEditCourse: mocks.courseAccessState.canEditCourse,
    isAdminExperience: mocks.courseAccessState.isAdminExperience,
  }),
}));

vi.mock("./ProgressStatCard", () => ({
  default: () => <div>Your progress</div>,
}));

vi.mock("../CourseCertificate", () => ({
  default: () => null,
}));

vi.mock("./DeadlineStatCard", () => ({
  default: ({ onOpen }: { onOpen?: () => void }) =>
    onOpen ? (
      <button type="button" onClick={onOpen}>
        Open deadline settings
      </button>
    ) : (
      <div>Deadline information</div>
    ),
}));

vi.mock("./CertificateStatCard", () => ({
  default: ({ onOpen }: { onOpen?: () => void }) =>
    onOpen ? (
      <button type="button" onClick={onOpen}>
        Open certificate settings
      </button>
    ) : (
      <div>Certificate row</div>
    ),
}));

vi.mock("./AuthorStatCard", () => ({
  default: () => null,
}));

describe("CourseStatBar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.permissions = [PERMISSIONS.COURSE_ENROLLMENT, PERMISSIONS.GROUP_READ];
    mocks.isAuthenticated = true;
    mocks.courseAccessState.canEditCourse = true;
    mocks.courseAccessState.dueDate = null;
    mocks.courseAccessState.isAdminExperience = true;
    mocks.courseAccessState.enrolledParticipantCount = undefined;
    mocks.courseAccessState.updatedAt = undefined;
    mocks.courseAccessState.baseLanguage = undefined;
    mocks.courseAccessState.availableLocales = undefined;
    mocks.courseAccessState.originType = "regular";
  });

  it("shows the deadline and certificate read-only to editors of their own course", () => {
    renderWith().render(<CourseStatBar language="en" />);

    expect(screen.getByText("Certificate row")).toBeInTheDocument();
    expect(screen.getByText("Deadline information")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open certificate settings" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open deadline settings" }),
    ).not.toBeInTheDocument();
  });

  it("lets editors of a shared course open the deadline and certificate settings", () => {
    mocks.courseAccessState.originType = "exported";

    renderWith().render(<CourseStatBar language="en" />);

    expect(screen.getByRole("button", { name: "Open certificate settings" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open deadline settings" })).toBeInTheDocument();
  });

  it("loads all other published courses by the author", () => {
    renderWith().render(<CourseStatBar language="en" />);

    expect(mocks.useContentCreatorCourses).toHaveBeenCalledWith(
      "author-1",
      {
        scope: "all",
        excludeCourseId: "course-1",
        language: "en",
      },
      true,
    );
  });

  it("preserves each group's assignment status when disabling deadlines", async () => {
    const user = userEvent.setup();
    // Shared-course editors still manage deadlines from the details card.
    mocks.courseAccessState.originType = "exported";

    renderWith().render(<CourseStatBar language="en" />);

    await user.click(screen.getByRole("button", { name: "Open deadline settings" }));
    await user.click(screen.getByRole("switch"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(mocks.updateGroupDeadlines).toHaveBeenCalledWith(
      {
        groups: [
          {
            id: "mandatory-group",
            isMandatory: true,
            dueDate: null,
          },
          {
            id: "optional-group",
            isMandatory: false,
            dueDate: null,
          },
        ],
      },
      expect.objectContaining({
        onSuccess: expect.any(Function),
      }),
    );
  });

  it("hides deadline management from a content creator", () => {
    mocks.permissions = [PERMISSIONS.COURSE_UPDATE_OWN];

    renderWith().render(<CourseStatBar language="en" />);

    expect(
      screen.queryByRole("button", { name: "Open deadline settings" }),
    ).not.toBeInTheDocument();
    expect(mocks.useGroupsByCourseQuery).toHaveBeenCalledWith("", "en");
  });

  it("hides deadline management without group read access", () => {
    mocks.permissions = [PERMISSIONS.COURSE_ENROLLMENT];

    renderWith().render(<CourseStatBar language="en" />);

    expect(
      screen.queryByRole("button", { name: "Open deadline settings" }),
    ).not.toBeInTheDocument();
    expect(mocks.useGroupsByCourseQuery).toHaveBeenCalledWith("", "en");
  });

  it("hides personal progress from Group Managers", () => {
    mocks.permissions = [PERMISSIONS.MANAGED_GROUP_RESULTS_READ];
    mocks.courseAccessState.canEditCourse = false;
    mocks.courseAccessState.isAdminExperience = false;

    renderWith().render(<CourseStatBar language="en" />);

    expect(screen.queryByText("Your progress")).not.toBeInTheDocument();
  });

  it("shows an assigned deadline as read-only to an unauthenticated visitor", () => {
    mocks.isAuthenticated = false;
    mocks.permissions = [];
    mocks.courseAccessState.canEditCourse = false;
    mocks.courseAccessState.dueDate = "2026-08-01T00:00:00Z";
    mocks.courseAccessState.isAdminExperience = false;

    renderWith().render(<CourseStatBar language="en" />);

    expect(screen.getByRole("heading", { name: "Details" })).toBeInTheDocument();
    expect(screen.getByText("Deadline information")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open deadline settings" }),
    ).not.toBeInTheDocument();
    expect(mocks.useGroupsByCourseQuery).toHaveBeenCalledWith("", "en");
  });

  it("lists the course language, participants and last update in the details card", () => {
    mocks.courseAccessState.enrolledParticipantCount = 28;
    mocks.courseAccessState.updatedAt = "2026-09-15T10:00:00.000Z";

    renderWith().render(<CourseStatBar language="pl" />);

    expect(screen.getByText("Language")).toBeInTheDocument();
    expect(screen.getByText("Polish")).toBeInTheDocument();
    expect(screen.getByText("Participants")).toBeInTheDocument();
    expect(screen.getByText("28")).toBeInTheDocument();
    expect(screen.getByText("Updated")).toBeInTheDocument();
    expect(
      screen.getByText(new Date("2026-09-15T10:00:00.000Z").toLocaleDateString("en")),
    ).toBeInTheDocument();
  });

  it("hides the participant count from learners but keeps the last update", () => {
    mocks.courseAccessState.isAdminExperience = false;
    mocks.courseAccessState.enrolledParticipantCount = 28;
    mocks.courseAccessState.updatedAt = "2026-09-15T10:00:00.000Z";

    renderWith().render(<CourseStatBar language="en" />);

    expect(screen.queryByText("Participants")).not.toBeInTheDocument();
    expect(screen.queryByText("28")).not.toBeInTheDocument();
    expect(screen.getByText("Updated")).toBeInTheDocument();
  });

  it("lists every language the course is available in, starting with its base language", () => {
    mocks.courseAccessState.baseLanguage = "en";
    mocks.courseAccessState.availableLocales = ["pl", "en", "de"];

    renderWith().render(<CourseStatBar language="pl" />);

    expect(screen.getByText("English, Polish, German")).toBeInTheDocument();
  });

  it("leaves out participants and last update when the course does not send them", () => {
    renderWith().render(<CourseStatBar language="en" />);

    expect(screen.getByText("Language")).toBeInTheDocument();
    expect(screen.queryByText("Participants")).not.toBeInTheDocument();
    expect(screen.queryByText("Updated")).not.toBeInTheDocument();
  });
});
