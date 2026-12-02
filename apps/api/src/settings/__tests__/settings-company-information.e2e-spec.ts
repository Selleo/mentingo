import { NotFoundException } from "@nestjs/common";
import request from "supertest";
import { match } from "ts-pattern";

import { SettingsService } from "src/settings/settings.service";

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
  COMPANY_INFORMATION_NOT_FOUND_MESSAGE,
  COMPANY_INFORMATION_VIEWERS,
  COMPANY_INFORMATION_VIEWER_CASES,
  EMPTY_COMPANY_INFORMATION,
  INVALID_COMPANY_INFORMATION_UPDATES,
  PARTIAL_COMPANY_INFORMATION_UPDATES,
  SAVED_COMPANY_INFORMATION,
} from "./settings-company-information.scenarios";

const COMPANY_INFORMATION_URL = "/api/settings/company-information";

describe("Company information settings (e2e)", () => {
  let context: SettingsE2EContext;
  let admin: ArrangedSettingsActor;

  const saveCompanyInformation = (body: object) =>
    request(context.app.getHttpServer())
      .patch(COMPANY_INFORMATION_URL)
      .set("Cookie", admin.cookie)
      .send(body);

  const fetchCompanyInformation = async (cookie?: string) => {
    const companyInformationRequest = request(context.app.getHttpServer()).get(
      COMPANY_INFORMATION_URL,
    );
    if (cookie) companyInformationRequest.set("Cookie", cookie);

    const response = await companyInformationRequest.expect(200);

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

  it("serves empty company information before an admin fills it in", async () => {
    expect(await fetchCompanyInformation()).toEqual(EMPTY_COMPANY_INFORMATION);
  });

  it.each(COMPANY_INFORMATION_VIEWER_CASES)(
    "serves saved company information to a $viewer",
    async ({ viewer }) => {
      await saveCompanyInformation(SAVED_COMPANY_INFORMATION).expect(200);

      const viewerCookie = await match(viewer)
        .with(COMPANY_INFORMATION_VIEWERS.ANONYMOUS_VISITOR, async () => undefined)
        .with(
          COMPANY_INFORMATION_VIEWERS.STUDENT,
          async () => (await arrangeSettingsActor(context, SETTINGS_ACTORS.STUDENT)).cookie,
        )
        .exhaustive();

      expect(await fetchCompanyInformation(viewerCookie)).toEqual(SAVED_COMPANY_INFORMATION);
    },
  );

  it.each(PARTIAL_COMPANY_INFORMATION_UPDATES)(
    "updates $description while keeping the other fields",
    async ({ update }) => {
      await saveCompanyInformation(SAVED_COMPANY_INFORMATION).expect(200);

      const response = await saveCompanyInformation(update).expect(200);

      const expectedCompanyInformation = { ...SAVED_COMPANY_INFORMATION, ...update };
      expect(response.body.data).toEqual(expectedCompanyInformation);
      expect(await fetchCompanyInformation()).toEqual(expectedCompanyInformation);
    },
  );

  it.each(INVALID_COMPANY_INFORMATION_UPDATES)(
    "rejects an update where $reason",
    async ({ body }) => {
      await saveCompanyInformation(SAVED_COMPANY_INFORMATION).expect(200);

      await saveCompanyInformation(body).expect(400);

      expect(await fetchCompanyInformation()).toEqual(SAVED_COMPANY_INFORMATION);
    },
  );

  // Without global settings no session passes the MFA policy check, so this branch is only
  // reachable through the service.
  it("refuses to update company information for a tenant without global settings", async () => {
    await truncateSettingsTables(context);

    await expect(
      context.withinDefaultTenant(() =>
        context.app.get(SettingsService).updateCompanyInformation({ companyName: "Test" }),
      ),
    ).rejects.toThrow(new NotFoundException(COMPANY_INFORMATION_NOT_FOUND_MESSAGE));
  });
});
