import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CompetencySubject } from "./CompetencySubject";

import type { CompetencySubjectWorkspace } from "../competencies.types";

vi.mock("~/api/api-client", () => ({ ApiClient: { api: {} } }));

const createDefinition = (id: string, name: string) => ({
  id,
  revision: 1,
  archived: false,
  name,
  description: "",
  categoryId: null,
  categoryName: null,
  levels: [
    {
      id: `${id}-basic`,
      name: "Basic",
      conditions: [{ id: `${id}-document`, kind: "document", description: "Certificate" }],
    },
    { id: `${id}-expert`, name: "Expert", conditions: [] },
  ],
});

const createStanding = (competencyId: string, isExpiring: boolean, hasLevel: boolean) => ({
  competencyId,
  currentLevelId: hasLevel ? `${competencyId}-basic` : null,
  attainedLevelId: null,
  attainedLevelName: null,
  expiring: isExpiring,
  levels: [
    {
      levelId: `${competencyId}-basic`,
      conditions: [
        {
          conditionId: `${competencyId}-document`,
          met: hasLevel,
          effectiveUntil: isExpiring ? "2026-12-20T12:00:00.000Z" : null,
        },
      ],
    },
  ],
});

const createWorkspace = (warningDays: number | null) =>
  ({
    asOf: "2026-12-10T12:00:00.000Z",
    warningDays,
    canPlan: false,
    person: { id: "learner", name: "Learner" },
    tracks: [{ id: "track", name: "Team leader" }],
    competencies: [
      createDefinition("feedback", "Giving feedback"),
      createDefinition("safety", "Workplace safety"),
      createDefinition("security", "Cyber security"),
    ],
    standings: [
      createStanding("feedback", false, true),
      createStanding("safety", warningDays !== null, true),
      createStanding("security", false, false),
    ],
    evidence: [],
    overrides: [],
    assessment: {
      tracks: [{ id: "track", name: "Team leader" }],
      coverage: 2 / 3,
      metCount: 2,
      requirementCount: 3,
      requirements: ["feedback", "safety", "security"].map((competencyId) => ({
        requirement: { competencyId, levelId: `${competencyId}-basic` },
        met: competencyId !== "security",
      })),
    },
  }) as unknown as CompetencySubjectWorkspace;

const renderSubject = (warningDays: number | null) =>
  renderWith({ withTheme: true, withQuery: true }).render(
    <CompetencySubject
      workspace={createWorkspace(warningDays)}
      subjectId="learner"
      userId="learner"
      isOwnPage
    />,
  );

const getFigures = () => within(screen.getByRole("region", { name: "Readiness" }));

beforeEach(() => vi.clearAllMocks());

it("counts readiness, missing and expiring requirements from the assessment", () => {
  renderSubject(30);

  expect(getFigures().getByText("66")).toBeVisible();
  expect(getFigures().getByText("2 of 3 met")).toBeVisible();
  expect(getFigures().getByText(/Workplace safety · /)).toBeVisible();
  expect(getFigures().getAllByText("1")).toHaveLength(2);
});

it("does not show an expiring figure while reminders are off", () => {
  renderSubject(null);

  expect(getFigures().getByText("–")).toBeVisible();
  expect(getFigures().getByText("Expiry reminders are turned off")).toBeVisible();
});

it("lists current and required levels and filters by status", async () => {
  renderSubject(30);

  expect(screen.getByText("Level: None · required: Basic")).toBeVisible();
  await userEvent.click(screen.getByRole("radio", { name: /^Not confirmed/ }));

  const list = within(screen.getByRole("region", { name: "Required competencies" }));
  expect(list.getByText("Cyber security")).toBeVisible();
  expect(list.queryByText("Giving feedback")).not.toBeInTheDocument();
});
