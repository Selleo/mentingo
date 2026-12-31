import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { expect, it, vi } from "vitest";

import { CreatorReview } from "./CreatorReview";

import type { CreatorNames } from "./creatorChangeDetails";
import type { AxiosResponse } from "axios";

const nameless = () => undefined;
const names: CreatorNames = {
  category: nameless,
  competency: nameless,
  course: nameless,
  person: (id) => (id === "verifier" ? "Anna Nowak" : undefined),
  template: nameless,
  conditionField: nameless,
  recipient: nameless,
  text: (value) => value,
};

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
  const review = (operationIds: string[]) => (
    <CreatorReview
      names={names}
      items={[
        { id: "first", kind: "competency", value: { name: "First" } },
        { id: "other", kind: "competency", value: { name: "Second" } },
      ]}
      operationIds={operationIds}
      pending={false}
      onShow={vi.fn()}
      preview={preview}
      apply={apply}
    />
  );
  const { rerender } = render(review(["first", "other"]));
  fireEvent.click(await screen.findByLabelText("liveCreator.confirmDeletion First"));
  expect(screen.getByText("liveCreator.apply")).toBeDisabled();
  fireEvent.click(screen.getByLabelText("liveCreator.confirmVerifier Anna Nowak"));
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
  await waitFor(() => expect(screen.getByText("liveCreator.apply")).toBeEnabled());
  rerender(review(["first"]));
  expect(screen.getByTestId("live-creator-verdict-checking")).toBeVisible();
  expect(screen.getByText("liveCreator.apply")).toBeDisabled();
  await waitFor(() => expect(preview).toHaveBeenLastCalledWith(["first"]));
  expect(await screen.findByLabelText("liveCreator.confirmDeletion First")).not.toBeChecked();
  expect(screen.getByText("liveCreator.apply")).toBeDisabled();
});

it("explains a failed check and lets the author retry", async () => {
  const done = { previewToken: "p", issues: [], deletions: [], verifierIds: [], impact: {} };
  const preview = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(done);
  const review = (operationIds: string[]) => (
    <CreatorReview
      names={names}
      items={[{ id: "only", kind: "competency", value: { name: "Only" } }]}
      operationIds={operationIds}
      pending={false}
      onShow={vi.fn()}
      preview={preview}
      apply={vi.fn()}
    />
  );
  render(review(["only"]));
  expect(await screen.findByTestId("live-creator-verdict-failed")).toBeVisible();
  fireEvent.click(screen.getByText("competencies.retry"));
  expect(await screen.findByTestId("live-creator-verdict-ready")).toBeVisible();
  expect(screen.getByText("liveCreator.apply")).toBeEnabled();
});

it("checks again when the configuration changed before applying", async () => {
  const done = { previewToken: "p", issues: [], deletions: [], verifierIds: [], impact: {} };
  const preview = vi.fn().mockResolvedValue(done);
  const conflict = new AxiosError("conflict");
  conflict.response = { status: 409 } as AxiosResponse;
  render(
    <CreatorReview
      names={names}
      items={[{ id: "only", kind: "competency", value: { name: "Only" } }]}
      operationIds={["only"]}
      pending={false}
      onShow={vi.fn()}
      preview={preview}
      apply={vi.fn().mockRejectedValue(conflict)}
    />,
  );
  await screen.findByTestId("live-creator-verdict-ready");
  fireEvent.click(screen.getByText("liveCreator.apply"));
  await waitFor(() => expect(preview).toHaveBeenCalledTimes(2));
});

it("groups repeated blockers, preserves affected tags and prepares one correction in chat", async () => {
  const onRevise = vi.fn();
  const issue = { code: "missing_mapping", stepId: "action" };
  render(
    <CreatorReview
      names={names}
      items={[{ id: "action", kind: "step", value: { name: "Send reminder" } }]}
      operationIds={["action"]}
      onShow={vi.fn()}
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
  expect(screen.queryByTestId("live-creator-apply")).toBeNull();
  fireEvent.click(screen.getByText("liveCreator.revise"));
  expect(onRevise).toHaveBeenCalledWith(
    expect.stringContaining("Send reminder: name, Send reminder: reset_link"),
  );
});

it("gives the reason instead of a retry when the check would fail again", async () => {
  render(
    <CreatorReview
      names={names}
      items={[{ id: "saved", kind: "competency", value: { name: "Saved" } }]}
      operationIds={["saved"]}
      pending={false}
      onShow={vi.fn()}
      preview={vi.fn().mockRejectedValue(new Error("creator.invalidItems"))}
      apply={vi.fn()}
      explainFailure={() => "Leave out the saved competency"}
    />,
  );
  expect(await screen.findByText("Leave out the saved competency")).toBeVisible();
  expect(screen.queryByText("competencies.retry")).toBeNull();
  expect(screen.queryByTestId("live-creator-apply")).toBeNull();
});
