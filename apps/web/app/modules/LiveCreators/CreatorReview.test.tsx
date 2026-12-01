import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { CreatorReview } from "./CreatorReview";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { name?: string }) => (values?.name ? key + " " + values.name : key),
  }),
}));

it("requires a fresh preview and explicit confirmations when the selection changes", async () => {
  const preview = vi.fn().mockResolvedValue({
    previewToken: "preview",
    issues: [],
    deletions: ["first"],
    verifierIds: ["verifier"],
    impact: {
      sharedTemplates: [
        { templateId: "mail", name: "Welcome", automations: [{ id: "job", name: "Onboarding" }] },
      ],
    },
  });
  const apply = vi.fn().mockResolvedValue(undefined);
  render(
    <CreatorReview
      items={[
        { id: "first", kind: "competency", value: { name: "First" } },
        { id: "other", kind: "competency", value: { name: "Second" } },
      ]}
      pending={false}
      preview={preview}
      apply={apply}
    />,
  );
  fireEvent.click(screen.getByText("liveCreator.preview"));
  expect(await screen.findByText("liveCreator.apply")).toBeDisabled();
  fireEvent.click(screen.getByLabelText("liveCreator.confirmDeletion First"));
  fireEvent.click(screen.getByLabelText("liveCreator.confirmVerifier verifier"));
  expect(screen.getByText("liveCreator.apply")).toBeDisabled();
  fireEvent.click(screen.getByLabelText("liveCreator.confirmShared Welcome"));
  fireEvent.click(screen.getByText("liveCreator.apply"));
  expect(apply).toHaveBeenCalledWith(
    expect.objectContaining({
      operationIds: ["first", "other"],
      confirmedSharedTemplateIds: ["mail"],
      confirmedDeletionIds: ["first"],
      confirmedVerifierIds: ["verifier"],
    }),
  );
  fireEvent.click(screen.getByLabelText("Second"));
  expect(screen.queryByText("liveCreator.apply")).toBeNull();
  fireEvent.click(screen.getByText("liveCreator.preview"));
  expect(preview).toHaveBeenLastCalledWith(["first"]);
  expect(await screen.findByText("liveCreator.apply")).toBeDisabled();
});
