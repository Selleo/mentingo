import { NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PgDialect } from "drizzle-orm/pg-core";

import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { GlobalSettingsRepository } from "./global-settings.repository";
import { GlobalSettingsService } from "./global-settings.service";

const TENANT_ID = "tenant-a";

describe("certificate image settings lookup", () => {
  const findTenantSettingsRows = jest.fn();

  const createGlobalSettingsService = async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        GlobalSettingsService,
        GlobalSettingsRepository,
        { provide: FileService, useValue: {} },
        { provide: DB, useValue: {} },
        {
          provide: DB_ADMIN,
          useValue: { select: () => ({ from: () => ({ where: findTenantSettingsRows }) }) },
        },
      ],
    }).compile();

    return moduleRef.get(GlobalSettingsService);
  };

  beforeEach(() => {
    findTenantSettingsRows.mockReset();
  });

  it("constrains raw settings by the supplied certificate tenant and global scope", async () => {
    findTenantSettingsRows.mockResolvedValue([
      {
        id: "settings-id",
        settings: {
          platformLogoS3Key: "tenant-a/logo.png",
          certificateBackgroundImage: "tenant-a/background.png",
          primaryColor: "#123456",
        },
      },
    ]);
    const globalSettingsService = await createGlobalSettingsService();

    const imageKeys = await globalSettingsService.getImageS3KeysByTenantId(TENANT_ID);

    const query = new PgDialect().sqlToQuery(findTenantSettingsRows.mock.calls[0][0]);
    expect(query.params).toContain(TENANT_ID);
    expect(query.sql).toContain('"tenant_id"');
    expect(query.sql).toContain('"user_id" is null');
    expect(imageKeys).toMatchObject({
      platformLogoS3Key: "tenant-a/logo.png",
      certificateBackgroundImage: "tenant-a/background.png",
    });
  });

  it("returns no images when the tenant has not configured them", async () => {
    findTenantSettingsRows.mockResolvedValue([{ id: "settings-id", settings: {} }]);
    const globalSettingsService = await createGlobalSettingsService();

    expect(await globalSettingsService.getImageS3KeysByTenantId(TENANT_ID)).toMatchObject({
      certificateBackgroundImage: null,
      platformLogoS3Key: null,
    });
  });

  it("does not fall back to another tenant's settings when the tenant is missing", async () => {
    findTenantSettingsRows.mockResolvedValue([]);
    const globalSettingsService = await createGlobalSettingsService();

    await expect(globalSettingsService.getImageS3KeysByTenantId("missing")).rejects.toThrow(
      NotFoundException,
    );
  });
});
