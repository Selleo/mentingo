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
import {
  PDF_UPLOAD_FIXTURE,
  createPngUploadFixture,
  type UploadFixture,
} from "../../../test/helpers/upload-fixtures";

import {
  LOGIN_BACKGROUND_IMAGE_REQUESTS,
  SETTINGS_IMAGE_CACHE_CONTROL,
  STORED_IMAGE_ETAG,
} from "./settings-login-background.scenarios";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

const LOGIN_BACKGROUND_URL = "/api/settings/login-background";
const LOGIN_BACKGROUND_IMAGE_URL = "/api/settings/login-background/image";

describe("Login background settings (e2e)", () => {
  const s3ServiceDouble = createS3ServiceDouble();
  let context: SettingsE2EContext;
  let admin: ArrangedSettingsActor;
  let pngUpload: UploadFixture;

  const uploadLoginBackground = (upload: UploadFixture | null) => {
    const uploadRequest = request(context.app.getHttpServer())
      .patch(LOGIN_BACKGROUND_URL)
      .set("Cookie", admin.cookie);

    if (!upload) return uploadRequest.field("login-background", "");

    return uploadRequest.attach("login-background", upload.body, {
      filename: upload.filename,
      contentType: upload.contentType,
    });
  };

  const fetchLoginBackground = async () => {
    const response = await request(context.app.getHttpServer())
      .get(LOGIN_BACKGROUND_URL)
      .expect(200);

    return response.body.data;
  };

  beforeAll(async () => {
    context = await createSettingsE2EContext([provideS3ServiceDouble(s3ServiceDouble)]);
    pngUpload = await createPngUploadFixture();
  });

  beforeEach(async () => {
    resetS3ServiceDouble(s3ServiceDouble, {
      body: pngUpload.body,
      contentType: pngUpload.contentType,
      etag: STORED_IMAGE_ETAG,
    });
    await arrangeGlobalSettings(context);
    admin = await arrangeSettingsActor(context, SETTINGS_ACTORS.ADMIN);
  });

  afterEach(async () => {
    await truncateSettingsTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  it("has no login background until an admin uploads one", async () => {
    expect(await fetchLoginBackground()).toEqual({ url: null });

    await request(context.app.getHttpServer()).get(LOGIN_BACKGROUND_IMAGE_URL).expect(404);
  });

  it("publishes an uploaded login background as a versioned image URL", async () => {
    await uploadLoginBackground(pngUpload).expect(200);

    const [[, storageKey]] = s3ServiceDouble.uploadFile.mock.calls;
    expect(await fetchLoginBackground()).toEqual({
      url: expect.stringMatching(new RegExp(`^${LOGIN_BACKGROUND_IMAGE_URL}\\?v=`)),
    });
    expect(storageKey).toContain("login-backgrounds/");
  });

  it("removes the login background when an admin saves without a file", async () => {
    await uploadLoginBackground(pngUpload).expect(200);

    await uploadLoginBackground(null).expect(200);

    expect(await fetchLoginBackground()).toEqual({ url: null });
  });

  it("rejects a login background that is not an image", async () => {
    await uploadLoginBackground(PDF_UPLOAD_FIXTURE).expect(400);

    expect(s3ServiceDouble.uploadFile).not.toHaveBeenCalled();
    expect(await fetchLoginBackground()).toEqual({ url: null });
  });

  it.each(LOGIN_BACKGROUND_IMAGE_REQUESTS)(
    "$description",
    async ({ ifNoneMatch, expectedStatus }) => {
      await uploadLoginBackground(pngUpload).expect(200);

      const imageRequest = request(context.app.getHttpServer()).get(LOGIN_BACKGROUND_IMAGE_URL);
      if (ifNoneMatch) imageRequest.set("If-None-Match", ifNoneMatch);

      const response = await imageRequest.expect(expectedStatus);

      expect(response.headers).toMatchObject({
        "cache-control": SETTINGS_IMAGE_CACHE_CONTROL,
        etag: STORED_IMAGE_ETAG,
      });
    },
  );
});
