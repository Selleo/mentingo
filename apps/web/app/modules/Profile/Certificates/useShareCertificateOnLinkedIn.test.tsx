import { SUPPORTED_LANGUAGES } from "@repo/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { server } from "~/utils/mocks/node";

import { useShareCertificateOnLinkedIn } from "./useShareCertificateOnLinkedIn";

import type { ReactNode } from "react";

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));

vi.mock("~/components/ui/use-toast", () => ({ useToast: () => ({ toast }), toast }));

const SHARE_LINK_URL = "/api/certificates/share-link";
const LINKEDIN_SHARE_URL = "https://www.linkedin.com/sharing/share-offsite/";
const certificate = { certificateId: "certificate-1", language: SUPPORTED_LANGUAGES.EN };

const renderShareHook = () => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return renderHook(() => useShareCertificateOnLinkedIn(), { wrapper });
};

describe("useShareCertificateOnLinkedIn", () => {
  const openWindow = vi.fn();

  beforeEach(() => {
    toast.mockReset();
    openWindow.mockReset();
    vi.stubGlobal("open", openWindow);
  });

  it("opens the created share link on LinkedIn", async () => {
    server.use(
      http.post(SHARE_LINK_URL, () =>
        HttpResponse.json({ shareUrl: "", linkedinShareUrl: LINKEDIN_SHARE_URL }),
      ),
    );
    const { result } = renderShareHook();

    act(() => result.current.shareCertificateOnLinkedIn(certificate));

    await waitFor(() =>
      expect(openWindow).toHaveBeenCalledWith(LINKEDIN_SHARE_URL, "_blank", "noopener,noreferrer"),
    );
  });

  it("shows an error and opens nothing when the share link cannot be created", async () => {
    server.use(http.post(SHARE_LINK_URL, () => new HttpResponse(null, { status: 404 })));
    const { result } = renderShareHook();

    act(() => result.current.shareCertificateOnLinkedIn(certificate));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" })),
    );
    expect(openWindow).not.toHaveBeenCalled();
  });
});
