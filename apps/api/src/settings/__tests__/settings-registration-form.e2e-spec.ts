import { SUPPORTED_LANGUAGES, type SupportedLanguages } from "@repo/shared";
import request from "supertest";

import {
  SETTINGS_ACTORS,
  arrangeGlobalSettings,
  arrangeSettingsActor,
  createSettingsE2EContext,
  truncateSettingsTables,
  type ArrangedSettingsActor,
  type SettingsE2EContext,
} from "../../../test/helpers/settings-actors";

import {
  INVALID_REGISTRATION_FORM_UPDATES,
  LOCALIZED_TERMS_LABEL_CASES,
  NEWSLETTER_CONSENT_FIELD,
  TERMS_CONSENT_FIELD,
} from "./settings-registration-form.scenarios";

import type {
  RegistrationFormResponse,
  UpdateRegistrationFormBody,
} from "src/settings/schemas/registration-form.schema";

const ADMIN_REGISTRATION_FORM_URL = "/api/settings/admin/registration-form";
const PUBLIC_REGISTRATION_FORM_URL = "/api/settings/registration-form";

describe("Registration form settings (e2e)", () => {
  let context: SettingsE2EContext;
  let admin: ArrangedSettingsActor;

  const saveRegistrationForm = async (
    body: UpdateRegistrationFormBody,
  ): Promise<RegistrationFormResponse> => {
    const response = await request(context.app.getHttpServer())
      .patch(ADMIN_REGISTRATION_FORM_URL)
      .set("Cookie", admin.cookie)
      .send(body)
      .expect(200);

    return response.body.data;
  };

  const fetchAdminRegistrationForm = async (): Promise<RegistrationFormResponse> => {
    const response = await request(context.app.getHttpServer())
      .get(ADMIN_REGISTRATION_FORM_URL)
      .set("Cookie", admin.cookie)
      .expect(200);

    return response.body.data;
  };

  const fetchPublicRegistrationForm = async (language: SupportedLanguages) => {
    const response = await request(context.app.getHttpServer())
      .get(PUBLIC_REGISTRATION_FORM_URL)
      .query({ language })
      .expect(200);

    return response.body.data;
  };

  beforeAll(async () => {
    context = await createSettingsE2EContext();
  });

  beforeEach(async () => {
    await arrangeGlobalSettings(context);
    admin = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);
  });

  afterEach(async () => {
    await truncateSettingsTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  it("returns no fields before a registration form is configured", async () => {
    expect(await fetchAdminRegistrationForm()).toEqual({ fields: [] });
    expect(await fetchPublicRegistrationForm(SUPPORTED_LANGUAGES.EN)).toEqual({ fields: [] });
  });

  it("stores new fields and renumbers them in display order", async () => {
    const savedForm = await saveRegistrationForm({
      fields: [NEWSLETTER_CONSENT_FIELD, TERMS_CONSENT_FIELD],
    });

    expect(savedForm.fields).toMatchObject([
      { ...TERMS_CONSENT_FIELD, displayOrder: 0 },
      {
        ...NEWSLETTER_CONSENT_FIELD,
        baseLanguage: SUPPORTED_LANGUAGES.EN,
        availableLocales: [SUPPORTED_LANGUAGES.EN],
        displayOrder: 1,
      },
    ]);
    expect(await fetchAdminRegistrationForm()).toEqual(savedForm);
  });

  it("updates an existing field in place", async () => {
    const {
      fields: [savedTermsField],
    } = await saveRegistrationForm({ fields: [TERMS_CONSENT_FIELD] });

    const updatedForm = await saveRegistrationForm({
      fields: [
        {
          ...TERMS_CONSENT_FIELD,
          id: savedTermsField.id,
          label: { ...TERMS_CONSENT_FIELD.label, en: "I accept the updated terms" },
          required: false,
        },
      ],
    });

    expect(updatedForm.fields).toEqual([
      expect.objectContaining({
        id: savedTermsField.id,
        label: { ...TERMS_CONSENT_FIELD.label, en: "I accept the updated terms" },
        required: false,
      }),
    ]);
  });

  it("hides archived fields from registrants but keeps them for admins", async () => {
    const {
      fields: [savedTermsField, savedNewsletterField],
    } = await saveRegistrationForm({ fields: [TERMS_CONSENT_FIELD, NEWSLETTER_CONSENT_FIELD] });

    await saveRegistrationForm({
      fields: [{ ...NEWSLETTER_CONSENT_FIELD, id: savedNewsletterField.id, archived: true }],
    });

    expect(await fetchPublicRegistrationForm(SUPPORTED_LANGUAGES.EN)).toEqual({
      fields: [expect.objectContaining({ id: savedTermsField.id })],
    });
    expect((await fetchAdminRegistrationForm()).fields).toEqual([
      expect.objectContaining({ id: savedTermsField.id, archived: false }),
      expect.objectContaining({ id: savedNewsletterField.id, archived: true }),
    ]);
  });

  it.each(LOCALIZED_TERMS_LABEL_CASES)(
    "shows registrants the $language label through $resolution",
    async ({ language, expectedLabel }) => {
      await saveRegistrationForm({ fields: [TERMS_CONSENT_FIELD] });

      expect(await fetchPublicRegistrationForm(language)).toEqual({
        fields: [expect.objectContaining({ label: expectedLabel })],
      });
    },
  );

  it.each(INVALID_REGISTRATION_FORM_UPDATES)(
    "rejects a registration form update where $reason",
    async ({ body }) => {
      await request(context.app.getHttpServer())
        .patch(ADMIN_REGISTRATION_FORM_URL)
        .set("Cookie", admin.cookie)
        .send(body)
        .expect(400);

      expect(await fetchAdminRegistrationForm()).toEqual({ fields: [] });
    },
  );

  it("rejects a public registration form request for an unsupported language", async () => {
    await request(context.app.getHttpServer())
      .get(PUBLIC_REGISTRATION_FORM_URL)
      .query({ language: "xx" })
      .expect(400);
  });
});
