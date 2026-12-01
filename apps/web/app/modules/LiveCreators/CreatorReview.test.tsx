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
  expect(preview).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("liveCreator.selectedCount"));
  fireEvent.click(screen.getByLabelText("Second"));
  expect(screen.queryByText("liveCreator.apply")).toBeNull();
  fireEvent.click(screen.getByText("liveCreator.preview"));
  expect(preview).toHaveBeenLastCalledWith(["first"]);
  expect(await screen.findByText("liveCreator.apply")).toBeDisabled();
});

it("puts the trigger before the action and explains why skipping it excludes the dependent action", () => {
  render(
    <CreatorReview
      items={[
        { id: "action", kind: "step", value: { type: "send_email", parentId: "trigger" } },
        { id: "trigger", kind: "step", value: { type: "trigger", name: "Password reset" } },
      ]}
      pending={false}
      preview={vi.fn()}
      apply={vi.fn()}
    />,
  );
  const [trigger, action] = screen.getAllByRole("checkbox");
  expect(trigger).toHaveAccessibleName("Password reset");
  expect(action).toHaveAccessibleName("automations.sendEmail");
  fireEvent.click(trigger);
  expect(action).toBeDisabled();
  expect(action).not.toBeChecked();
  expect(screen.getByText("liveCreator.dependencySkipped")).toBeVisible();
  expect(screen.getByText("liveCreator.preview")).toBeDisabled();
  fireEvent.click(trigger);
  expect(action).toBeEnabled();
  expect(action).toBeChecked();
});

it("groups repeated blockers, preserves affected tags and prepares one correction in chat", async () => {
  const onRevise = vi.fn();
  const issue = { code: "missing_mapping", stepId: "action" };
  render(
    <CreatorReview
      items={[{ id: "action", kind: "step", value: { name: "Send reminder" } }]}
      pending={false}
      preview={vi.fn().mockResolvedValue({
        previewToken: "preview",
        issues: [issue.code, issue.code],
        deletions: [],
        verifierIds: [],
        impact: {
          simulation: {
            issues: [
              { ...issue, placeholder: "name" },
              { ...issue, placeholder: "reset_link" },
            ],
          },
        },
      })}
      apply={vi.fn()}
      onRevise={onRevise}
    />,
  );
  expect(await screen.findAllByRole("alert")).toHaveLength(1);
  expect(screen.getAllByText("automationBuilder.condition.issues.missing_mapping")).toHaveLength(1);
  expect(screen.queryByText("liveCreator.apply")).toBeNull();
  fireEvent.click(screen.getByText("liveCreator.revise"));
  expect(onRevise).toHaveBeenCalledWith(
    expect.stringContaining("Send reminder · name, Send reminder · reset_link"),
  );
});
