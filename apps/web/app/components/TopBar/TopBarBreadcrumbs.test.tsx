import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { TopBarBreadcrumbs } from "./TopBarBreadcrumbs";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const renderBreadcrumbs = (breadcrumbs: { title: string; href: string }[]) =>
  render(
    <MemoryRouter>
      <TopBarBreadcrumbs breadcrumbs={breadcrumbs} />
    </MemoryRouter>,
  );

describe("TopBarBreadcrumbs", () => {
  it("links the earlier crumbs and marks the last one as the current page", () => {
    renderBreadcrumbs([
      { title: "Users", href: "/admin/users" },
      { title: "User details", href: "/admin/users/1" },
    ]);

    expect(screen.getByRole("navigation", { name: "a11y.breadcrumb" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
    expect(screen.queryByRole("link", { name: "User details" })).not.toBeInTheDocument();
    expect(screen.getByText("User details")).toHaveAttribute("aria-current", "page");
  });

  it("separates crumbs with a hidden slash", () => {
    renderBreadcrumbs([
      { title: "Courses", href: "/courses" },
      { title: "Course A", href: "/course/a" },
    ]);

    expect(screen.getByText("/")).toHaveAttribute("aria-hidden", "true");
  });

  it("renders nothing without crumbs", () => {
    const { container } = renderBreadcrumbs([]);

    expect(container).toBeEmptyDOMElement();
  });
});
