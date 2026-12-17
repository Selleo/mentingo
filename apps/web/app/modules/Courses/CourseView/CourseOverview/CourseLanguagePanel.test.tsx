import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseLanguagePanel } from "./CourseLanguagePanel";

const { accessState, translationState } = vi.hoisted(() => ({
  accessState: { isAdminExperience: true },
  translationState: {
    translationJob: undefined as
      | {
          status: "queued" | "running" | "completed" | "failed";
          completedFields: number;
          totalFields: number;
        }
      | undefined,
    isStartingTranslation: false,
    isTranslationInProgress: false,
  },
}));

vi.mock("../useCourseTranslationState", () => ({
  useCourseTranslationState: () => translationState,
}));

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: { id: "course-1", baseLanguage: "en", availableLocales: ["en"], originType: null },
    isAdminExperience: accessState.isAdminExperience,
  }),
}));

vi.mock("~/api/queries/useAIConfigured", () => ({
  useAIConfigured: () => ({ data: { enabled: false } }),
}));

vi.mock("~/api/queries/admin/useHasMissingTranslations", () => ({
  useMissingTranslations: () => ({ data: { data: { hasMissingTranslations: false } } }),
}));

vi.mock("~/modules/Admin/EditCourse/components/CourseLanguageSelector", () => ({
  CourseLanguageSelector: () => <div>Language selector</div>,
}));

const renderPanel = () =>
  renderWith().render(
    <CourseLanguagePanel
      language="en"
      onLanguageChange={vi.fn()}
      setOpenGenerateTranslationModal={vi.fn()}
    />,
  );

describe("CourseLanguagePanel", () => {
  beforeEach(() => {
    accessState.isAdminExperience = true;
    translationState.translationJob = undefined;
    translationState.isStartingTranslation = false;
    translationState.isTranslationInProgress = false;
  });

  it("shows the language switcher to course editors", () => {
    renderPanel();

    expect(screen.getByText("Language selector")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the progress of a running AI translation under the language switcher", () => {
    translationState.translationJob = { status: "running", completedFields: 3, totalFields: 12 };
    translationState.isTranslationInProgress = true;

    renderPanel();

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("3 of 12 items")).toBeInTheDocument();
  });

  it("hides the language switcher outside the editor view", () => {
    accessState.isAdminExperience = false;

    renderPanel();

    expect(screen.queryByText("Language selector")).not.toBeInTheDocument();
  });
});
