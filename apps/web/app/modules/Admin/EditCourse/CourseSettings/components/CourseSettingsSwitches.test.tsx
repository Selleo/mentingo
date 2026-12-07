import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseSettingsSwitches } from "./CourseSettingsSwitches";

const mockMutate = vi.fn();
const mockUseUpdateCourseSettings = vi.fn(() => ({
  mutate: mockMutate,
  isPending: false,
}));

const mockUseCourseSettings = vi.fn(() => ({
  data: {
    quizFeedbackEnabled: true,
    lessonSequenceEnabled: false,
    videoCompletionTrackingEnabled: true,
  },
  isLoading: false,
}));

vi.mock("~/api/mutations/useUpdateCourseSettings", () => ({
  useUpdateCourseSettings: () => mockUseUpdateCourseSettings(),
}));

vi.mock("~/api/queries/useCourseSettings", () => ({
  useCourseSettings: () => mockUseCourseSettings(),
}));

vi.mock("~/components/ui/use-toast", () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

describe("CourseSettingsSwitches", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseUpdateCourseSettings.mockReturnValue({
      mutate: mockMutate,
      isPending: false,
    });
    mockUseCourseSettings.mockReturnValue({
      data: {
        quizFeedbackEnabled: true,
        lessonSequenceEnabled: false,
        videoCompletionTrackingEnabled: true,
      },
      isLoading: false,
    });
  });

  it("renders both switches", () => {
    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    expect(screen.getByLabelText(/enforce lesson sequence/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/quiz feedback/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/video completion tracking/i)).toBeInTheDocument();
  });

  it("displays quiz feedback switch as checked when enabled", () => {
    mockUseCourseSettings.mockReturnValue({
      data: {
        quizFeedbackEnabled: true,
        lessonSequenceEnabled: false,
        videoCompletionTrackingEnabled: true,
      },
      isLoading: false,
    });

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    const quizFeedbackSwitch = screen.getByLabelText(/quiz feedback/i);
    expect(quizFeedbackSwitch).toBeChecked();
  });

  it("displays quiz feedback switch as unchecked when disabled", () => {
    mockUseCourseSettings.mockReturnValue({
      data: {
        quizFeedbackEnabled: false,
        lessonSequenceEnabled: false,
        videoCompletionTrackingEnabled: true,
      },
      isLoading: false,
    });

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    const quizFeedbackSwitch = screen.getByLabelText(/quiz feedback/i);
    expect(quizFeedbackSwitch).not.toBeChecked();
  });

  it("calls updateCourseSettings when quiz feedback switch is toggled", async () => {
    const user = userEvent.setup();

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    const quizFeedbackSwitch = screen.getByLabelText(/quiz feedback/i);
    await user.click(quizFeedbackSwitch);

    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith({
        courseId: "test-course-id",
        data: { quizFeedbackEnabled: false },
      });
    });
  });

  it("calls updateCourseSettings when quiz feedback switch is toggled from false to true", async () => {
    const user = userEvent.setup();

    mockUseCourseSettings.mockReturnValue({
      data: {
        quizFeedbackEnabled: false,
        lessonSequenceEnabled: false,
        videoCompletionTrackingEnabled: true,
      },
      isLoading: false,
    });

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    const quizFeedbackSwitch = screen.getByLabelText(/quiz feedback/i);
    await user.click(quizFeedbackSwitch);

    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith({
        courseId: "test-course-id",
        data: { quizFeedbackEnabled: true },
      });
    });
  });

  it("calls updateCourseSettings when video completion tracking switch is toggled", async () => {
    const user = userEvent.setup();

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    const videoTrackingSwitch = screen.getByLabelText(/video completion tracking/i);
    await user.click(videoTrackingSwitch);

    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith({
        courseId: "test-course-id",
        data: { videoCompletionTrackingEnabled: false },
      });
    });
  });

  it("disables switches when loading", () => {
    mockUseCourseSettings.mockReturnValue({
      data: undefined,
      isLoading: true,
    } as unknown as ReturnType<typeof mockUseCourseSettings>);

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    const quizFeedbackSwitch = screen.getByLabelText(/quiz feedback/i);
    expect(quizFeedbackSwitch).toBeDisabled();
  });

  it("disables switches when updating", () => {
    mockUseUpdateCourseSettings.mockReturnValue({
      mutate: mockMutate,
      isPending: true,
    });

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="test-course-id" />);

    const quizFeedbackSwitch = screen.getByLabelText(/quiz feedback/i);
    expect(quizFeedbackSwitch).toBeDisabled();
  });

  it("does not call updateCourseSettings when courseId is empty", async () => {
    const user = userEvent.setup();

    renderWith({ withQuery: true }).render(<CourseSettingsSwitches courseId="" />);

    const quizFeedbackSwitch = screen.getByLabelText(/quiz feedback/i);
    await user.click(quizFeedbackSwitch);

    await waitFor(() => {
      expect(mockMutate).not.toHaveBeenCalled();
    });
  });

  it("lists the settings as rows with the switch on the right", () => {
    renderWith({ withQuery: true }).render(
      <CourseSettingsSwitches courseId="test-course-id" variant="rows" />,
    );

    const lessonSequenceRow = screen.getByLabelText(/enforce lesson sequence/i).parentElement;

    expect(lessonSequenceRow).toHaveClass("flex-row-reverse", "justify-between");
    expect(lessonSequenceRow).not.toHaveClass("rounded-lg");
  });
});
