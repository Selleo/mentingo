import { createRemixStub } from "@remix-run/testing";
import { PERMISSIONS } from "@repo/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, it, expect, vi } from "vitest";

import ProfilePage from "~/modules/Profile/Profile.page";
import i18next from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import type { CertificateType } from "~/types/certificate";

const certificate: CertificateType = {
  id: "certificate-1",
  userId: "1234",
  courseTitle: "Safety basics",
  fullName: "John Doe",
  completionDate: "2026-01-15",
  createdAt: "2026-01-15",
};

const PROFILE_OWNER_ID = "1234";
const VISITOR_ID = "9999";

const { session, grantedPermissions, apiRequests } = vi.hoisted(() => ({
  session: { currentUserId: "" },
  grantedPermissions: new Set<string>(),
  apiRequests: {
    certificates: vi.fn(),
    statistics: vi.fn(),
    learningHistory: vi.fn(),
  },
}));

vi.mock("~/api/queries/useInfiniteCertificates", () => ({
  useInfiniteCertificates: () => {
    apiRequests.certificates();
    return {
      data: { certificates: [certificate], totalItems: 150 },
      isLoading: false,
      isError: false,
      hasNextPage: false,
    };
  },
}));

vi.mock("~/api/queries/useUserStatistics", () => ({
  useUserStatistics: () => {
    apiRequests.statistics();
    return {
      data: {
        averageStats: {
          courseStats: { started: 3, completed: 2 },
          lessonStats: { completed: 9, completionRate: 50 },
        },
        streak: { current: 1, longest: 4 },
      },
    };
  },
}));

vi.mock("~/api/queries/useLearningHistory", () => ({
  useLearningHistory: () => {
    apiRequests.learningHistory();
    return { data: [], isError: false, refetch: vi.fn() };
  },
}));

vi.mock("~/modules/Gamification/ProfileAchievements", () => ({ ProfileAchievements: () => null }));

vi.mock("./components/ProfileSettingsLinks", () => ({ ProfileSettingsLinks: () => null }));

vi.mock("~/hooks/usePermissions", () => ({
  usePermissions: ({ required }: { required: string | string[] }) => ({
    hasAccess: [required].flat().some((permission) => grantedPermissions.has(permission)),
  }),
}));

vi.mock("~/api/queries/useCurrentUser", async () => {
  const actual = await vi.importActual("~/api/queries/useCurrentUser");

  return {
    ...actual,
    useCurrentUser: () => ({ data: { id: session.currentUserId } }),
  };
});

const RemixStub = createRemixStub([{ path: "/profile/:id", Component: ProfilePage }]);

const shareCertificateLabel = i18next.t("studentCertificateView.button.shareLinkedIn");
const downloadCertificateLabel = i18next.t("studentCertificateView.button.download");

const LEARNER_PERMISSIONS = [
  PERMISSIONS.CERTIFICATE_READ,
  PERMISSIONS.CERTIFICATE_RENDER,
  PERMISSIONS.CERTIFICATE_SHARE,
  PERMISSIONS.STATISTICS_READ_SELF,
  PERMISSIONS.COURSE_READ_ASSIGNED,
];

const grantPermissions = (permissions: string[]) => {
  grantedPermissions.clear();
  permissions.forEach((permission) => grantedPermissions.add(permission));
};

describe("ProfilePage", () => {
  beforeEach(() => {
    session.currentUserId = PROFILE_OWNER_ID;
    grantPermissions(LEARNER_PERMISSIONS);
    Object.values(apiRequests).forEach((apiRequest) => apiRequest.mockClear());
  });

  it("renders and shows user details when present", async () => {
    renderWith({ withQuery: true }).render(<RemixStub initialEntries={["/profile/1234"]} />);
    const text = await screen.findAllByText("John Doe");
    expect(text.length).toBeGreaterThan(0);
  });

  it("scrolls to the certificates when the link points at them", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    renderWith({ withQuery: true }).render(
      <RemixStub initialEntries={["/profile/1234#certificates"]} />,
    );

    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" }),
    );
    expect(scrollIntoView.mock.contexts[0]).toHaveAttribute("id", "certificates");
  });

  const openCertificatePreview = async () => {
    renderWith({ withQuery: true }).render(<RemixStub initialEntries={["/profile/1234"]} />);

    await userEvent.click(await screen.findByRole("button", { name: /Safety basics/ }));

    return screen.findByRole("dialog", { name: "Safety basics" });
  };

  it("opens the certificate preview as a dialog with its own controls and no clickable overlay", async () => {
    const dialog = await openCertificatePreview();

    expect(
      within(dialog).getByRole("button", {
        name: i18next.t("studentCertificateView.button.shareLinkedIn"),
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: i18next.t("common.button.close") }),
    ).toBeInTheDocument();
    expect(document.querySelector('[role="button"]')).toBeNull();
  });

  it("offers certificate actions to the owner on the card", async () => {
    renderWith({ withQuery: true }).render(<RemixStub initialEntries={["/profile/1234"]} />);

    expect(await screen.findByRole("button", { name: shareCertificateLabel })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: downloadCertificateLabel })).toBeInTheDocument();
  });

  it("offers visitors neither profile sharing nor certificate actions", async () => {
    session.currentUserId = VISITOR_ID;

    const dialog = await openCertificatePreview();

    expect(within(dialog).queryByRole("button", { name: shareCertificateLabel })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: downloadCertificateLabel })).toBeNull();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(screen.queryByRole("button", { name: shareCertificateLabel })).toBeNull();
    expect(screen.queryByRole("button", { name: downloadCertificateLabel })).toBeNull();
    expect(
      screen.queryByRole("button", { name: i18next.t("contentCreatorView.button.share") }),
    ).toBeNull();
  });

  it("hides certificate sharing from an owner without the share permission", async () => {
    grantPermissions(
      LEARNER_PERMISSIONS.filter((permission) => permission !== PERMISSIONS.CERTIFICATE_SHARE),
    );

    const dialog = await openCertificatePreview();

    expect(within(dialog).queryByRole("button", { name: shareCertificateLabel })).toBeNull();
  });

  it("shows the total certificate count, not the number of loaded certificates", async () => {
    renderWith({ withQuery: true }).render(<RemixStub initialEntries={["/profile/1234"]} />);

    expect(await screen.findByText("150")).toBeInTheDocument();
  });

  it("does not request learning data the owner has no permission to read", async () => {
    grantPermissions([]);
    renderWith({ withQuery: true }).render(<RemixStub initialEntries={["/profile/1234"]} />);

    await screen.findAllByText("John Doe");

    expect(apiRequests.statistics).not.toHaveBeenCalled();
    expect(apiRequests.learningHistory).not.toHaveBeenCalled();
    expect(apiRequests.certificates).not.toHaveBeenCalled();
  });

  it("closes the certificate preview with Escape", async () => {
    await openCertificatePreview();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes the certificate preview with its close button", async () => {
    const dialog = await openCertificatePreview();

    await userEvent.click(
      within(dialog).getByRole("button", { name: i18next.t("common.button.close") }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("redirect if forbidden", () => {
    renderWith({ withQuery: true }).render(<RemixStub initialEntries={["/profile/5678"]} />);
    expect(screen.queryByRole("main")).not.toBeInTheDocument();
  });
});
