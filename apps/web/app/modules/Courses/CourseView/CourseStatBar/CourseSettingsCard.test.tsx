import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { COURSE_SETTINGS_HANDLES } from "../../../../../e2e/data/courses/handles";

import { CourseSettingsCard } from "./CourseSettingsCard";

const mocks = vi.hoisted(() => ({
  courseState: {
    hasCertificate: false,
    isAdminExperience: true,
    originType: "regular" as "regular" | "master" | "exported",
  },
  updateCourse: vi.fn(),
  updateHasCertificate: vi.fn(),
  courseSettingsSwitches: vi.fn(),
  deadlineSettings: {
    canManageDeadlines: true,
    deadlineDueDate: null as string | null,
    hasDeadline: false,
    isModalOpen: false,
    openModal: vi.fn(),
    modalProps: {},
  },
}));

vi.mock("../../context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: {
      id: "course-1",
      category: "Learning & Development",
      categoryId: "category-1",
      courseType: "default",
      hasCertificate: mocks.courseState.hasCertificate,
      originType: mocks.courseState.originType,
      status: "draft",
      title: "Course title",
    },
    isAdminExperience: mocks.courseState.isAdminExperience,
  }),
}));

vi.mock("~/api/queries/useCategories", () => ({
  useCategories: () => ({
    data: [
      { id: "category-1", title: "Learning & Development" },
      { id: "category-2", title: "Security" },
    ],
  }),
}));

vi.mock("~/api/mutations/admin/useUpdateCourse", () => ({
  useUpdateCourse: () => ({ mutateAsync: mocks.updateCourse, isPending: false }),
}));

vi.mock("~/api/mutations/useUpdateHasCertificate", () => ({
  useUpdateHasCertificate: () => ({ mutate: mocks.updateHasCertificate, isPending: false }),
}));

vi.mock("~/modules/Admin/EditCourse/CourseSettings/components/CourseSettingsSwitches", () => ({
  CourseSettingsSwitches: (props: { courseId: string; courseType: string; variant: string }) => {
    mocks.courseSettingsSwitches(props);
    return <div>Course settings switches</div>;
  },
}));

vi.mock("./useCourseDeadlineSettings", () => ({
  useCourseDeadlineSettings: () => mocks.deadlineSettings,
}));

vi.mock("../CourseOverview/CourseLanguagePanel", () => ({
  CourseLanguagePanel: ({ selectId }: { selectId?: string }) => (
    <button type="button" id={selectId}>
      English
    </button>
  ),
}));

const cardProps = {
  idOrSlug: "course-1",
  language: "en" as const,
  onLanguageChange: vi.fn(),
  setOpenGenerateTranslationModal: vi.fn(),
};

vi.mock("./CourseStatusSetting", () => ({
  CourseStatusSetting: (props: { courseId: string; status: string }) => (
    <div>{`Status ${props.status} of ${props.courseId}`}</div>
  ),
}));

vi.mock("./CertificateModal", () => ({
  default: () => <div>Certificate configuration</div>,
}));

describe("CourseSettingsCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.courseState.hasCertificate = false;
    mocks.courseState.isAdminExperience = true;
    mocks.courseState.originType = "regular";
    mocks.deadlineSettings.canManageDeadlines = true;
    mocks.deadlineSettings.deadlineDueDate = null;
  });

  it("shows the category and certificate to an editor", () => {
    renderWith().render(<CourseSettingsCard {...cardProps} />);

    expect(screen.getByText("Status draft of course-1")).toBeInTheDocument();
    expect(screen.getByLabelText("Language")).toHaveTextContent("English");

    expect(screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD)).toBeInTheDocument();
    expect(
      screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_CATEGORY_SELECT),
    ).toHaveTextContent("Learning & Development");
    expect(
      screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_CERTIFICATE_SWITCH),
    ).not.toBeChecked();
  });

  it("reveals the other course setting switches under More settings", async () => {
    renderWith().render(<CourseSettingsCard {...cardProps} />);

    const moreToggle = screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_MORE_TOGGLE);

    expect(screen.queryByText("Course settings switches")).not.toBeInTheDocument();
    expect(moreToggle).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(moreToggle);

    expect(moreToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Course settings switches")).toBeInTheDocument();
    expect(mocks.courseSettingsSwitches).toHaveBeenCalledWith({
      courseId: "course-1",
      courseType: "default",
      variant: "rows",
    });
  });

  it("is hidden in the learner experience", () => {
    mocks.courseState.isAdminExperience = false;

    renderWith().render(<CourseSettingsCard {...cardProps} />);

    expect(screen.queryByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD)).not.toBeInTheDocument();
  });

  it("is hidden on a shared course", () => {
    mocks.courseState.originType = "exported";

    renderWith().render(<CourseSettingsCard {...cardProps} />);

    expect(screen.queryByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD)).not.toBeInTheDocument();
  });

  it("turns the certificate on", async () => {
    renderWith().render(<CourseSettingsCard {...cardProps} />);

    await userEvent.click(
      screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_CERTIFICATE_SWITCH),
    );

    expect(mocks.updateHasCertificate).toHaveBeenCalledWith({
      courseId: "course-1",
      data: { hasCertificate: true },
    });
  });

  it("opens the certificate configuration", async () => {
    renderWith().render(<CourseSettingsCard {...cardProps} />);

    await userEvent.click(screen.getByTestId(COURSE_SETTINGS_HANDLES.CERTIFICATE_CONFIGURE_BUTTON));

    expect(screen.getByText("Certificate configuration")).toBeInTheDocument();
  });

  it("shows that the course has no deadline and opens the deadline settings", async () => {
    renderWith().render(<CourseSettingsCard {...cardProps} />);

    expect(screen.getByText("No deadline")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId(COURSE_SETTINGS_HANDLES.DEADLINE_CONFIGURE_BUTTON));

    expect(mocks.deadlineSettings.openModal).toHaveBeenCalled();
  });

  it("hides the deadline from editors who cannot manage group deadlines", () => {
    mocks.deadlineSettings.canManageDeadlines = false;

    renderWith().render(<CourseSettingsCard {...cardProps} />);

    expect(
      screen.queryByTestId(COURSE_SETTINGS_HANDLES.DEADLINE_CONFIGURE_BUTTON),
    ).not.toBeInTheDocument();
  });
});
