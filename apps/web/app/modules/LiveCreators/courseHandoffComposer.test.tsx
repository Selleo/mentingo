import { fireEvent, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, it, vi } from "vitest";

import { AuthoringBriefPanel } from "~/modules/CourseAuthoring/components/AuthoringBriefPanel";
import { renderWith } from "~/utils/testUtils";

it("starts a course from the editable assistant brief without requiring a source upload", async () => {
  const upload = vi.fn().mockResolvedValue("source");
  const select = vi.fn();
  const submit = vi.fn();
  renderWith().render(
    <StrictMode>
      <AuthoringBriefPanel
        sessionId="handoff-course"
        course={{ language: "en", chapters: [] }}
        initialSourcePolicy={null}
        initialInstruction="Teach interviewing"
        sourceFocus
        onSelectSources={select}
        onSubmit={submit}
        onUploadSource={upload}
      />
    </StrictMode>,
  );
  expect(screen.getByTestId("course-authoring-brief-input")).toHaveValue("Teach interviewing");
  expect(screen.getByText("Attach files", { exact: true })).toBeVisible();
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTestId("course-authoring-brief-submit-button"));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ instruction: "Teach interviewing", attachedSourceVersionIds: [] }),
    ),
  );
  expect(upload).not.toHaveBeenCalled();
});
