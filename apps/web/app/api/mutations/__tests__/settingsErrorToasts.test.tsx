import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { AxiosError } from "axios";
import { beforeEach, expect, it, vi } from "vitest";

import { useUpdateRegistrationForm } from "../admin/useUpdateRegistrationForm";
import { useChangePassword } from "../useChangePassword";
import { useUpdateUserProfile } from "../useUpdateUserProfile";
import { useUpsertUserDetails } from "../useUpsertUserDetails";

import type { PropsWithChildren } from "react";

const mocks = vi.hoisted(() => ({ request: vi.fn(), toast: vi.fn() }));

vi.mock("~/api/api-client", () => ({
  ApiClient: {
    api: {
      settingsControllerUpdateRegistrationForm: mocks.request,
      userControllerChangePassword: mocks.request,
      userControllerUpdateUserProfile: mocks.request,
      userControllerUpsertUserDetails: mocks.request,
    },
  },
}));
vi.mock("~/api/queries/useCurrentUser", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCurrentUserSuspense: () => ({ data: { id: "user-1" } }),
}));
vi.mock("~/components/ui/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));

const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

beforeEach(() => {
  mocks.toast.mockReset();
  mocks.request.mockReset();
  mocks.request.mockRejectedValue(new AxiosError("Network Error", AxiosError.ERR_NETWORK));
});

it.each<{ action: string; useSave: () => () => Promise<unknown> }>([
  {
    action: "changing the password",
    useSave: () => {
      const { mutateAsync: changePassword } = useChangePassword();

      return () =>
        changePassword({ data: { newPassword: "", confirmPassword: "" }, hasPassword: false });
    },
  },
  {
    action: "saving the profile",
    useSave: () => {
      const { mutateAsync: updateUserProfile } = useUpdateUserProfile({ handleOnSuccess: vi.fn() });

      return () => updateUserProfile({ id: "user-1", data: {} });
    },
  },
  {
    action: "saving contact details",
    useSave: () => {
      const { mutateAsync: upsertUserDetails } = useUpsertUserDetails();

      return () => upsertUserDetails({ data: {} });
    },
  },
  {
    action: "saving the registration form",
    useSave: () => {
      const { mutateAsync: updateRegistrationForm } = useUpdateRegistrationForm();

      return () => updateRegistrationForm({ fields: [] });
    },
  },
])("shows an error when the server cannot be reached while $action", async ({ useSave }) => {
  const { result } = renderHook(useSave, { wrapper });

  await act(() => expect(result.current()).rejects.toThrow("Network Error"));

  expect(mocks.toast).toHaveBeenCalledWith({
    variant: "destructive",
    description: "Network Error",
  });
});
