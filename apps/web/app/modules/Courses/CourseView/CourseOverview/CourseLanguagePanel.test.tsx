import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseLanguagePanel } from "./CourseLanguagePanel";

const { accessState } = vi.hoisted(() => ({ accessState: { isAdminExperience: true } }));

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
  });

  it("shows the language switcher to course editors", () => {
    renderPanel();

    expect(screen.getByText("Language selector")).toBeInTheDocument();
  });

  it("hides the language switcher outside the editor view", () => {
    accessState.isAdminExperience = false;

    renderPanel();

    expect(screen.queryByText("Language selector")).not.toBeInTheDocument();
  });
});
