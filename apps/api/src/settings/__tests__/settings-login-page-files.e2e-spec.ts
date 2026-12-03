import { MAX_LOGIN_PAGE_DOCUMENTS } from "@repo/shared";
import request from "supertest";

import {
  createS3ServiceDouble,
  provideS3ServiceDouble,
  resetS3ServiceDouble,
} from "../../../test/helpers/s3-service-double";
import {
  SETTINGS_ACTORS,
  arrangeGlobalSettings,
  arrangeSettingsActor,
  createSettingsE2EContext,
  truncateSettingsTables,
  type ArrangedSettingsActor,
  type SettingsE2EContext,
} from "../../../test/helpers/settings-actors";
import { truncateTables } from "../../../test/helpers/test-helpers";
import {
  PDF_UPLOAD_FIXTURE,
  createPngUploadFixture,
  type UploadFixture,
} from "../../../test/helpers/upload-fixtures";

import {
  LOGIN_PAGE_FILE_NAME,
  STORED_DOCUMENT_ETAG,
  UNREGISTERED_RESOURCE_ID,
} from "./settings-login-page-files.scenarios";

import type { LoginPageResourceResponseBody } from "src/settings/schemas/settings.schema";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

const RESOURCE_TABLES = ["resource_entity", "resources"] as const;

describe("Login page files settings (e2e)", () => {
  const s3ServiceDouble = createS3ServiceDouble();
  let context: SettingsE2EContext;
  let admin: ArrangedSettingsActor;

  const uploadLoginPageFile = (upload: UploadFixture) =>
    request(context.app.getHttpServer())
      .patch("/api/settings/admin/login-page-files")
      .set("Cookie", admin.cookie)
      .field("name", LOGIN_PAGE_FILE_NAME)
      .attach("file", upload.body, { filename: upload.filename, contentType: upload.contentType });

  const fetchLoginPageFiles = async (): Promise<LoginPageResourceResponseBody> => {
    const response = await request(context.app.getHttpServer())
      .get("/api/settings/login-page-files")
      .expect(200);

    return response.body;
  };

  const arrangeUploadedLoginPageFile = async () => {
    await uploadLoginPageFile(PDF_UPLOAD_FIXTURE).expect(200);
    const {
      resources: [uploadedFile],
    } = await fetchLoginPageFiles();

    return uploadedFile;
  };

  beforeAll(async () => {
    context = await createSettingsE2EContext([provideS3ServiceDouble(s3ServiceDouble)]);
  });

  beforeEach(async () => {
    resetS3ServiceDouble(s3ServiceDouble, {
      body: PDF_UPLOAD_FIXTURE.body,
      contentType: PDF_UPLOAD_FIXTURE.contentType,
      etag: STORED_DOCUMENT_ETAG,
    });
    await truncateTables(context.dbAdmin, [...RESOURCE_TABLES]);
    await arrangeGlobalSettings(context);
    admin = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);
  });

  afterEach(async () => {
    await truncateTables(context.dbAdmin, [...RESOURCE_TABLES]);
    await truncateSettingsTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  it("lists no login page files before an admin uploads one", async () => {
    expect(await fetchLoginPageFiles()).toEqual({ resources: [] });
  });

  it("lists an uploaded login page file under its given name", async () => {
    const uploadedFile = await arrangeUploadedLoginPageFile();

    expect(uploadedFile).toEqual({
      id: expect.any(String),
      name: LOGIN_PAGE_FILE_NAME,
      resourceUrl: expect.any(String),
    });
  });

  it("streams the content of an uploaded login page file to anonymous visitors", async () => {
    const uploadedFile = await arrangeUploadedLoginPageFile();

    const response = await request(context.app.getHttpServer())
      .get(`/api/settings/login-page-files/${uploadedFile.id}/content`)
      .expect(200);

    expect(response.headers["content-type"]).toContain(PDF_UPLOAD_FIXTURE.contentType);
  });

  it("does not serve resources that are not registered login page files", async () => {
    await request(context.app.getHttpServer())
      .get(`/api/settings/login-page-files/${UNREGISTERED_RESOURCE_ID}/content`)
      .expect(404);
  });

  it("stops listing and serving a deleted login page file", async () => {
    const uploadedFile = await arrangeUploadedLoginPageFile();

    await request(context.app.getHttpServer())
      .delete(`/api/settings/login-page-files/${uploadedFile.id}`)
      .set("Cookie", admin.cookie)
      .expect(200);

    expect(await fetchLoginPageFiles()).toEqual({ resources: [] });
    await request(context.app.getHttpServer())
      .get(`/api/settings/login-page-files/${uploadedFile.id}/content`)
      .expect(404);
  });

  it("rejects a login page file that is not a PDF", async () => {
    await uploadLoginPageFile(await createPngUploadFixture()).expect(400);

    expect(await fetchLoginPageFiles()).toEqual({ resources: [] });
  });

  it("rejects a login page file beyond the document limit", async () => {
    for (let uploadIndex = 0; uploadIndex < MAX_LOGIN_PAGE_DOCUMENTS; uploadIndex++) {
      await uploadLoginPageFile(PDF_UPLOAD_FIXTURE).expect(200);
    }

    const response = await uploadLoginPageFile(PDF_UPLOAD_FIXTURE).expect(400);

    expect(response.body).toMatchObject({ message: "loginFilesUpload.toast.maxResourceCount" });
    expect((await fetchLoginPageFiles()).resources).toHaveLength(MAX_LOGIN_PAGE_DOCUMENTS);
  });
});
