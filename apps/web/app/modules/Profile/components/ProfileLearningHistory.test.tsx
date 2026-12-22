import { createRemixStub } from "@remix-run/testing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import i18next from "~/utils/mocks/i18next.mock";
import { server } from "~/utils/mocks/node";
import { renderWith } from "~/utils/testUtils";

import { ProfileLearningHistory } from "./ProfileLearningHistory";

const LEARNING_HISTORY_URL = "/api/course/learning-history";

const recentCourse = {
  courseId: "course-1",
  slug: "fire-safety",
  title: "Fire safety",
  thumbnailUrl: null,
  isCompleted: false,
  progressPercentage: 40,
};
const completedCourse = {
  ...recentCourse,
  courseId: "course-2",
  slug: "first-aid",
  title: "First aid",
  isCompleted: true,
  progressPercentage: 100,
};

const emptyMessage = i18next.t("profileView.learningHistory.empty");
const loadErrorMessage = i18next.t("profileView.learningHistory.loadError");

const renderLearningHistory = () => {
  const RemixStub = createRemixStub([{ path: "/", Component: ProfileLearningHistory }]);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  renderWith().render(
    <QueryClientProvider client={queryClient}>
      <RemixStub />
    </QueryClientProvider>,
  );
};

describe("ProfileLearningHistory", () => {
  it("keeps the order returned by the API", async () => {
    server.use(
      http.get(LEARNING_HISTORY_URL, () =>
        HttpResponse.json({ data: [recentCourse, completedCourse] }),
      ),
    );
    renderLearningHistory();

    const links = await screen.findAllByRole("link");

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/course/fire-safety",
      "/course/first-aid",
    ]);
  });

  it("says there are no courses only once the empty history has loaded", async () => {
    server.use(http.get(LEARNING_HISTORY_URL, () => HttpResponse.json({ data: [] })));
    renderLearningHistory();

    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
    expect(await screen.findByText(emptyMessage)).toBeInTheDocument();
  });

  it("reports a failed request and loads the history on retry", async () => {
    server.use(http.get(LEARNING_HISTORY_URL, () => new HttpResponse(null, { status: 500 })));
    renderLearningHistory();

    expect(await screen.findByText(loadErrorMessage)).toBeInTheDocument();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();

    server.use(http.get(LEARNING_HISTORY_URL, () => HttpResponse.json({ data: [recentCourse] })));
    await userEvent.click(screen.getByRole("button", { name: i18next.t("gamification.retry") }));

    expect(await screen.findByText("Fire safety")).toBeInTheDocument();
  });
});
