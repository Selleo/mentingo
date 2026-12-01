import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { useBreadcrumbsStore } from "~/components/TopBar/breadcrumbsStore";
import { TopBarBreadcrumbs } from "~/components/TopBar/TopBarBreadcrumbs";
import { UnsavedChangesExitGuard } from "~/modules/Admin/components/UnsavedChangesExitGuard";
import { renderWith } from "~/utils/testUtils";

import { PageWrapper } from "./PageWrapper";

const LayoutBreadcrumbs = () => {
  const breadcrumbs = useBreadcrumbsStore((state) => state.breadcrumbs);

  return <TopBarBreadcrumbs breadcrumbs={breadcrumbs} />;
};

describe("Page breadcrumbs", () => {
  it("shows the page breadcrumbs in the top bar and clears them when the page leaves", async () => {
    const router = createMemoryRouter(
      [
        {
          element: (
            <>
              <LayoutBreadcrumbs />
              <Outlet />
            </>
          ),
          children: [
            { path: "/templates", element: <p>Template catalog</p> },
            {
              path: "/templates/edit",
              element: (
                <PageWrapper
                  breadcrumbs={[
                    { title: "Email templates", href: "/templates" },
                    { title: "Edit template", href: "/templates/edit" },
                  ]}
                >
                  <p>Editor</p>
                </PageWrapper>
              ),
            },
          ],
        },
      ],
      { initialEntries: ["/templates/edit"] },
    );
    renderWith().render(<RouterProvider router={router} />);

    expect(screen.getByText("Edit template")).toHaveAttribute("aria-current", "page");

    await router.navigate("/templates");

    await waitFor(() => expect(screen.queryByText("Edit template")).not.toBeInTheDocument());
  });

  it("uses the app confirmation dialog before leaving an unsaved editor", async () => {
    const router = createMemoryRouter(
      [
        { path: "/templates", element: <p>Template catalog</p> },
        {
          path: "/templates/edit",
          element: (
            <>
              <LayoutBreadcrumbs />
              <PageWrapper
                breadcrumbs={[
                  { title: "Email templates", href: "/templates" },
                  { title: "Edit template", href: "/templates/edit" },
                ]}
              >
                <UnsavedChangesExitGuard
                  enabled
                  dialogTitle="Unsaved changes"
                  message="Your changes have not been saved."
                  cancelLabel="Keep editing"
                  leaveLabel="Leave without saving"
                />
              </PageWrapper>
            </>
          ),
        },
      ],
      { initialEntries: ["/templates/edit"] },
    );
    renderWith().render(<RouterProvider router={router} />);

    fireEvent.click(await screen.findByRole("link", { name: "Email templates" }));
    expect(await screen.findByRole("dialog", { name: "Unsaved changes" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/templates/edit");
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(router.state.location.pathname).toBe("/templates/edit");

    fireEvent.click(screen.getByRole("link", { name: "Email templates" }));
    fireEvent.click(await screen.findByRole("button", { name: "Leave without saving" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/templates"));
  });
});
