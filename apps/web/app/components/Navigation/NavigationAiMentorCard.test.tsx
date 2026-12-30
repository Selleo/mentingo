import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NavigationAiMentorCard } from "./NavigationAiMentorCard";

const state = vi.hoisted(() => ({ hasAccess: true, enabled: true }));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasAccess: state.hasAccess }),
}));
vi.mock("~/api/queries/useAIConfigured", () => ({
  useAIConfigured: () => ({ data: { enabled: state.enabled } }),
}));

const renderCard = () =>
  render(
    <MemoryRouter>
      <NavigationAiMentorCard onNavigate={vi.fn()} />
    </MemoryRouter>,
  );

describe("NavigationAiMentorCard", () => {
  beforeEach(() => {
    state.hasAccess = true;
    state.enabled = true;
  });

  it("links to a new practice", () => {
    renderCard();

    expect(screen.getByRole("link")).toHaveAttribute("href", "/ai-mentor/practice/new");
  });

  it("is hidden without the AI permission", () => {
    state.hasAccess = false;
    renderCard();

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("is hidden when AI is not configured", () => {
    state.enabled = false;
    renderCard();

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
