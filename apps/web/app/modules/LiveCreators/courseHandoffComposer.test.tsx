import { screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, it, vi } from "vitest";

import { AuthoringBriefPanel } from "~/modules/CourseAuthoring/components/AuthoringBriefPanel";
import { renderWith } from "~/utils/testUtils";

it("prefills the course instruction, opens native attachment controls and selects bounded assistant history as a separate source once", async () => {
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
        conversationSource={{
          name: "Assistant transcript.txt",
          text: "User\nPrepare the sales team",
        }}
        sourceFocus
        onSelectSources={select}
        onSubmit={submit}
        onUploadSource={upload}
      />
    </StrictMode>,
  );
  await waitFor(() =>
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ sourceVersionIds: ["source"] })),
  );
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload.mock.calls[0][0]).toMatchObject({
    name: "Assistant transcript.txt",
    type: "text/plain",
  });
  expect(screen.getByTestId("course-authoring-brief-input")).toHaveValue("Teach interviewing");
  expect(screen.getByText("Attach files", { exact: true })).toBeVisible();
  expect(submit).not.toHaveBeenCalled();
});
