import { MAX_AVATAR_FILE_SIZE_BYTES } from "@repo/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { queryClient } from "~/api/queryClient";
import { renderWith } from "~/utils/testUtils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";

import PersonalDetailsForm from "./PersonalDetailsForm";

import type { AxiosResponse } from "axios";
import type { CropperProps } from "react-easy-crop";

const userApi = vi.hoisted(() => ({
  userControllerUpdateUserProfile: vi.fn(),
  userControllerUpsertUserDetails: vi.fn(),
}));

const savedPhoto = vi.hoisted((): { url: string | null } => ({ url: null }));
const croppedPhoto = vi.hoisted(
  () => new File(["cropped"], "cropped.webp", { type: "image/webp" }),
);

vi.mock("~/api/api-client", () => ({ ApiClient: { api: userApi } }));
vi.mock("~/api/queries/useCurrentUser", () => ({
  currentUserQueryOptions: { queryKey: ["currentUser"] },
  useCurrentUserSuspense: () => ({ data: { id: "user-1", email: "ada@example.com" } }),
}));
vi.mock("~/api/queries/useUserDetails", () => ({
  userDetails: (id: string) => ({ queryKey: ["user-details", id] }),
  useUserDetailsSuspense: () => ({
    data: {
      firstName: "Ada",
      lastName: "Lovelace",
      description: "",
      contactEmail: "ada@example.com",
      contactPhone: "",
      jobTitle: "Engineer",
      profilePictureUrl: savedPhoto.url,
    },
  }),
}));

const CROPPER_TEST_ID = "cropper";
const CROPPED_AREA = { x: 0, y: 0, width: 10, height: 10 };

vi.mock("react-easy-crop", () => ({
  default: ({ onCropComplete }: Pick<CropperProps, "onCropComplete">) => (
    <button
      type="button"
      data-testid={CROPPER_TEST_ID}
      onClick={() => onCropComplete?.(CROPPED_AREA, CROPPED_AREA)}
    />
  ),
}));
vi.mock("~/components/FileUploadInput/utils/utils", () => ({
  generateImageCrop: async () => croppedPhoto,
}));

// The query client retries errors without a response, so the rejection carries one.
const rejectedRequest = new AxiosError("Request failed", undefined, undefined, undefined, {
  data: { message: "Request failed" },
} as AxiosResponse);

const field = (handle: string) => screen.getByTestId(handle);
const firstName = () => field(SETTINGS_PAGE_HANDLES.USER_DETAILS_FIRST_NAME);
const jobTitle = () => field(SETTINGS_PAGE_HANDLES.USER_DETAILS_JOB_TITLE);
const saveButton = () => field(SETTINGS_PAGE_HANDLES.USER_DETAILS_SAVE);
const cancelButton = () => field(SETTINGS_PAGE_HANDLES.USER_DETAILS_CANCEL);

const renderForm = () =>
  renderWith().render(
    <QueryClientProvider client={queryClient}>
      <PersonalDetailsForm canEditContactDetails />
    </QueryClientProvider>,
  );

const editNameAndJobTitle = async () => {
  renderForm();
  await userEvent.clear(firstName());
  await userEvent.type(firstName(), "Grace");
  await userEvent.clear(jobTitle());
  await userEvent.type(jobTitle(), "Admiral");
};

describe("PersonalDetailsForm", () => {
  beforeEach(() => {
    queryClient.clear();
    userApi.userControllerUpdateUserProfile.mockReset();
    userApi.userControllerUpsertUserDetails.mockReset();
    savedPhoto.url = null;
    userApi.userControllerUpdateUserProfile.mockResolvedValue({ data: {} });
    userApi.userControllerUpsertUserDetails.mockResolvedValue({ data: { data: { id: "user-1" } } });
  });

  it("marks the form as saved once both requests succeed", async () => {
    await editNameAndJobTitle();
    await userEvent.click(saveButton());

    await waitFor(() => expect(userApi.userControllerUpdateUserProfile).toHaveBeenCalledOnce());
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(firstName()).toHaveValue("Grace");
    expect(jobTitle()).toHaveValue("Admiral");
  });

  it("keeps every change available for a retry when the first request fails", async () => {
    userApi.userControllerUpsertUserDetails.mockRejectedValueOnce(rejectedRequest);
    await editNameAndJobTitle();
    await userEvent.click(saveButton());

    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(userApi.userControllerUpdateUserProfile).not.toHaveBeenCalled();

    await userEvent.click(saveButton());

    await waitFor(() => expect(userApi.userControllerUpdateUserProfile).toHaveBeenCalledOnce());
    expect(userApi.userControllerUpsertUserDetails).toHaveBeenCalledTimes(2);
  });

  it("retries and discards only the part that was not saved", async () => {
    userApi.userControllerUpdateUserProfile.mockRejectedValue(rejectedRequest);
    await editNameAndJobTitle();
    await userEvent.click(saveButton());

    await waitFor(() => expect(userApi.userControllerUpdateUserProfile).toHaveBeenCalledOnce());
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await userEvent.click(saveButton());

    await waitFor(() => expect(userApi.userControllerUpdateUserProfile).toHaveBeenCalledTimes(2));
    expect(userApi.userControllerUpsertUserDetails).toHaveBeenCalledOnce();

    await waitFor(() => expect(cancelButton()).toBeEnabled());
    await userEvent.click(cancelButton());

    expect(firstName()).toHaveValue("Ada");
    expect(jobTitle()).toHaveValue("Admiral");
  });

  describe("profile photo", () => {
    const photoInput = () => field(SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_INPUT);
    const removeButton = () => field(SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_REMOVE);

    const saveAndGetProfileRequest = async () => {
      await userEvent.click(saveButton());
      await waitFor(() => expect(userApi.userControllerUpdateUserProfile).toHaveBeenCalledOnce());
      const [{ data, userAvatar }] = userApi.userControllerUpdateUserProfile.mock.calls[0];

      return { data: JSON.parse(data), userAvatar };
    };

    beforeEach(() => {
      vi.stubGlobal(
        "URL",
        Object.assign(URL, { createObjectURL: () => "blob:photo", revokeObjectURL: () => {} }),
      );
    });

    it("uploads the cropped photo", async () => {
      renderForm();
      await userEvent.upload(photoInput(), new File(["photo"], "photo.png", { type: "image/png" }));
      await userEvent.click(await screen.findByTestId(CROPPER_TEST_ID));
      await userEvent.click(field(SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_APPLY));
      await waitFor(() => expect(saveButton()).toBeEnabled());

      expect(await saveAndGetProfileRequest()).toEqual({
        data: { firstName: "Ada", lastName: "Lovelace" },
        userAvatar: croppedPhoto,
      });
      await waitFor(() => expect(saveButton()).toBeDisabled());
    });

    it("removes the saved photo", async () => {
      savedPhoto.url = "https://example.com/ada.webp";
      renderForm();
      await userEvent.click(removeButton());

      expect(await saveAndGetProfileRequest()).toEqual({
        data: { firstName: "Ada", lastName: "Lovelace", userAvatar: null },
        userAvatar: undefined,
      });
    });

    it("keeps the saved photo when only the name changes", async () => {
      savedPhoto.url = "https://example.com/ada.webp";
      renderForm();
      await userEvent.type(firstName(), " Augusta");

      expect(await saveAndGetProfileRequest()).toEqual({
        data: { firstName: "Ada Augusta", lastName: "Lovelace" },
        userAvatar: undefined,
      });
    });

    it("restores the saved photo when the removal is cancelled", async () => {
      savedPhoto.url = "https://example.com/ada.webp";
      renderForm();
      await userEvent.click(removeButton());
      expect(screen.queryByTestId(SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_REMOVE)).toBeNull();

      await userEvent.click(cancelButton());

      expect(removeButton()).toBeInTheDocument();
      expect(saveButton()).toBeDisabled();
    });

    it("rejects a photo over the size limit", async () => {
      const oversizedPhoto = new File(["photo"], "photo.png", { type: "image/png" });
      Object.defineProperty(oversizedPhoto, "size", { value: MAX_AVATAR_FILE_SIZE_BYTES + 1 });
      renderForm();
      await userEvent.upload(photoInput(), oversizedPhoto);

      expect(screen.queryByTestId(SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_APPLY)).toBeNull();
      expect(saveButton()).toBeDisabled();
    });
  });
});
