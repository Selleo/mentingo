import { AUTOMATION_EVENT_KINDS, AUTOMATION_STATUSES, AUTOMATION_STEP_TYPES } from "@repo/shared";
import { fireEvent, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { AutomationCard } from "./AutomationCard";

import type { AutomationDefinition, AutomationDto, AutomationEventDefinition } from "@repo/shared";

const { enableAutomation, disableAutomation } = vi.hoisted(() => ({
  enableAutomation: vi.fn(() => Promise.resolve()),
  disableAutomation: vi.fn(() => Promise.resolve()),
}));

vi.mock("~/api/mutations/automations/useEnableAutomation", () => ({
  useEnableAutomation: () => ({ mutateAsync: enableAutomation, isPending: false }),
}));
vi.mock("~/api/mutations/automations/useDisableAutomation", () => ({
  useDisableAutomation: () => ({ mutateAsync: disableAutomation, isPending: false }),
}));

const definition: AutomationDefinition = {
  name: "Welcome message",
  description: "Greets new people",
  workflow: {
    rootStepId: "trigger",
    steps: [
      {
        id: "trigger",
        parentId: null,
        position: 0,
        type: AUTOMATION_STEP_TYPES.TRIGGER,
        config: { eventKind: AUTOMATION_EVENT_KINDS.WELCOME },
      },
      {
        id: "email",
        parentId: "trigger",
        position: 0,
        type: AUTOMATION_STEP_TYPES.SEND_EMAIL,
        config: {},
      },
    ],
  },
};

const automation: AutomationDto = {
  ...definition,
  id: "automation-1",
  status: AUTOMATION_STATUSES.DISABLED,
  executionVersion: 1,
  hasUnappliedChanges: false,
  appliedDefinition: definition,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const welcomeEvent: AutomationEventDefinition = {
  kind: AUTOMATION_EVENT_KINDS.WELCOME,
  label: "A new user joins",
  description: "",
  recipientPolicy: "",
  fields: [],
  providedVariables: [],
};

const renderCard = (overrides: Partial<AutomationDto> = {}) =>
  renderWith({ withQuery: true }).render(
    <MemoryRouter>
      <ul>
        <AutomationCard automation={{ ...automation, ...overrides }} events={[welcomeEvent]} />
      </ul>
    </MemoryRouter>,
  );

describe("AutomationCard", () => {
  beforeEach(() => {
    enableAutomation.mockClear();
    disableAutomation.mockClear();
  });

  it("reads as a rule and links to its editor", () => {
    renderCard();

    expect(screen.getByRole("link", { name: "Welcome message" })).toHaveAttribute(
      "href",
      "/admin/automations/automation-1",
    );
    expect(screen.getByText("A new user joins")).toBeInTheDocument();
    expect(screen.getByText("1 e-mail")).toBeInTheDocument();
  });

  it("describes the rule that is running, not unapplied edits", () => {
    const edited = {
      workflow: { ...definition.workflow, steps: definition.workflow.steps.slice(0, 1) },
      hasUnappliedChanges: true,
    };
    const { unmount } = renderCard({ ...edited, status: AUTOMATION_STATUSES.ENABLED });
    expect(screen.getByText("1 e-mail")).toBeInTheDocument();
    expect(screen.getByText("Unapplied changes")).toBeInTheDocument();
    unmount();

    renderCard(edited);
    expect(screen.queryByText("1 e-mail")).not.toBeInTheDocument();
  });

  it("switches an inactive automation on and an active one off", () => {
    const { unmount } = renderCard();
    fireEvent.click(screen.getByRole("switch"));
    expect(enableAutomation).toHaveBeenCalledWith("automation-1");
    unmount();

    renderCard({ status: AUTOMATION_STATUSES.ENABLED });
    expect(screen.getByRole("switch")).toBeChecked();
    fireEvent.click(screen.getByRole("switch"));
    expect(disableAutomation).toHaveBeenCalledWith("automation-1");
  });

  it.each([
    { hasUnappliedChanges: true },
    { appliedDefinition: null, status: AUTOMATION_STATUSES.DRAFT },
    { status: AUTOMATION_STATUSES.ARCHIVED },
  ])("cannot be switched on when %o", (overrides) => {
    renderCard(overrides);

    expect(screen.getByRole("switch")).toBeDisabled();
  });
});
