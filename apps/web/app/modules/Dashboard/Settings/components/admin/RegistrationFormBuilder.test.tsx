import { QueryClientProvider } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { AxiosError } from "axios";
import { beforeEach, expect, it, vi } from "vitest";

import { queryClient } from "~/api/queryClient";
import { renderWith } from "~/utils/testUtils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { RegistrationFormBuilder } from "./RegistrationFormBuilder";

import type { AxiosResponse } from "axios";

const settingsApi = vi.hoisted(() => ({
  settingsControllerGetAdminRegistrationForm: vi.fn(),
  settingsControllerUpdateRegistrationForm: vi.fn(),
}));

vi.mock("~/api/api-client", () => ({ ApiClient: { api: settingsApi } }));

const label = {
  en: "Terms",
  pl: "Terms",
  de: "Terms",
  lt: "Terms",
  cs: "Terms",
  es: "Terms",
  fr: "Terms",
};
const savedField = {
  id: "2f1c1f0e-4a55-4d0e-9a57-0d7a1c1b2a3d",
  type: "checkbox",
  label,
  required: false,
  archived: false,
  displayOrder: 0,
};

const editButton = () => screen.findByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldEdit(0));
const saveButton = () => screen.getByTestId(SETTINGS_PAGE_HANDLES.REGISTRATION_FORM_SAVE);
const cancelButton = () => screen.getByRole("button", { name: "Cancel" });

const renderBuilderWithEditedField = async () => {
  renderWith().render(
    <QueryClientProvider client={queryClient}>
      <RegistrationFormBuilder />
    </QueryClientProvider>,
  );

  await userEvent.click(await editButton());
  await userEvent.click(screen.getByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldRequired(0)));
  await userEvent.click(screen.getByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldClose(0)));
};

beforeEach(() => {
  queryClient.clear();
  settingsApi.settingsControllerGetAdminRegistrationForm.mockReset();
  settingsApi.settingsControllerUpdateRegistrationForm.mockReset();
  settingsApi.settingsControllerGetAdminRegistrationForm.mockResolvedValue({
    data: { data: { fields: [savedField] } },
  });
});

it("blocks saving and cancelling again while the registration form is being saved", async () => {
  settingsApi.settingsControllerUpdateRegistrationForm.mockReturnValue(new Promise(() => {}));
  await renderBuilderWithEditedField();
  expect(saveButton()).toBeEnabled();
  expect(cancelButton()).toBeEnabled();

  await userEvent.click(saveButton());

  await waitFor(() => expect(saveButton()).toBeDisabled());
  expect(cancelButton()).toBeDisabled();
  expect(settingsApi.settingsControllerUpdateRegistrationForm).toHaveBeenCalledOnce();
});

it("archives a field without saving other edits, which can still be cancelled", async () => {
  settingsApi.settingsControllerUpdateRegistrationForm.mockImplementation(async () => {
    settingsApi.settingsControllerGetAdminRegistrationForm.mockResolvedValue({
      data: { data: { fields: [{ ...savedField, archived: true }] } },
    });

    return { data: {} };
  });
  await renderBuilderWithEditedField();
  await userEvent.click(screen.getByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldArchive(0)));

  await waitFor(() =>
    expect(settingsApi.settingsControllerGetAdminRegistrationForm).toHaveBeenCalledTimes(2),
  );
  expect(settingsApi.settingsControllerUpdateRegistrationForm).toHaveBeenCalledWith({
    fields: [expect.objectContaining({ id: savedField.id, archived: true, required: false })],
  });
  await waitFor(() => expect(cancelButton()).toBeEnabled());
  expect(screen.getByText("Required")).toBeInTheDocument();

  await userEvent.click(cancelButton());

  expect(screen.getByText("Optional")).toBeInTheDocument();
  expect(screen.getByText("Archived")).toBeInTheDocument();
  expect(saveButton()).toBeDisabled();
});

it("keeps other edits when archiving fails", async () => {
  settingsApi.settingsControllerUpdateRegistrationForm.mockRejectedValue(
    new AxiosError("Request failed", undefined, undefined, undefined, {
      data: { message: "Request failed" },
    } as AxiosResponse),
  );
  await renderBuilderWithEditedField();
  await userEvent.click(screen.getByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldArchive(0)));

  await waitFor(() => expect(screen.queryByText("Archived")).not.toBeInTheDocument());
  expect(screen.getByText("Required")).toBeInTheDocument();
  await waitFor(() => expect(saveButton()).toBeEnabled());
});

it("blocks archiving another field until the saved form is reloaded", async () => {
  const otherField = { ...savedField, id: "7c0f4c58-0d0b-4a43-8a0e-3f6f3c1c9b11", displayOrder: 1 };
  const respondWith = (fields: unknown[]) => ({ data: { data: { fields } } });
  let finishReload: (response: unknown) => void = () => {};

  settingsApi.settingsControllerGetAdminRegistrationForm
    .mockResolvedValueOnce(respondWith([savedField, otherField]))
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finishReload = resolve;
      }),
    );
  settingsApi.settingsControllerUpdateRegistrationForm.mockResolvedValue({ data: {} });
  renderWith().render(
    <QueryClientProvider client={queryClient}>
      <RegistrationFormBuilder />
    </QueryClientProvider>,
  );

  await userEvent.click(
    await screen.findByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldArchive(0)),
  );
  await waitFor(() =>
    expect(settingsApi.settingsControllerGetAdminRegistrationForm).toHaveBeenCalledTimes(2),
  );
  const archiveOtherField = () =>
    screen.getByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldArchive(1));
  expect(archiveOtherField()).toBeDisabled();

  finishReload(respondWith([{ ...savedField, archived: true }, otherField]));
  await waitFor(() => expect(archiveOtherField()).toBeEnabled());
  await userEvent.click(archiveOtherField());

  await waitFor(() =>
    expect(settingsApi.settingsControllerUpdateRegistrationForm).toHaveBeenLastCalledWith({
      fields: [
        expect.objectContaining({ id: savedField.id, archived: true }),
        expect.objectContaining({ id: otherField.id, archived: true }),
      ],
    }),
  );
});
