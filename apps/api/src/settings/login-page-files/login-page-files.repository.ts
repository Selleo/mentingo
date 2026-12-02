import { Inject, Injectable } from "@nestjs/common";
import { eq, getTableColumns, inArray, isNull, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import { resourceEntity, resources, settings } from "src/storage/schema";

import type { UUIDType } from "src/common";

@Injectable()
export class LoginPageFilesRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async runInTransaction<T>(callback: (transaction: DatabasePg) => Promise<T>) {
    return this.db.transaction(callback);
  }

  /** The global settings row id together with the resource ids registered as login page files. */
  async findLoginPageFileIds(): Promise<{ id: UUIDType; resourceIds: UUIDType[] } | undefined> {
    const [loginPageFiles] = await this.db
      .select({
        id: settings.id,
        resourceIds: sql<UUIDType[]>`
          COALESCE(
            ARRAY(SELECT jsonb_array_elements_text(${settings.settings}->'loginPageFiles')),
            ARRAY[]::text[]
          )
        `,
      })
      .from(settings)
      .where(isNull(settings.userId));

    return loginPageFiles;
  }

  async addLoginPageFileId(resourceId: UUIDType, transaction: DatabasePg) {
    await transaction
      .update(settings)
      .set({
        settings: sql`jsonb_set(
          ${settings.settings},
          '{loginPageFiles}',
          COALESCE(${settings.settings}->'loginPageFiles', '[]'::jsonb) || jsonb_build_array(${resourceId}::text),
          true
        )`,
      })
      .where(isNull(settings.userId));
  }

  async removeLoginPageFileId(resourceId: UUIDType, transaction: DatabasePg) {
    await transaction
      .update(settings)
      .set({
        settings: sql`jsonb_set(
          ${settings.settings},
          '{loginPageFiles}',
          COALESCE(${settings.settings}->'loginPageFiles', '[]'::jsonb) - ${resourceId}::text,
          true
        )`,
      })
      .where(isNull(settings.userId));
  }

  async findResourceReference(resourceId: UUIDType) {
    const [resource] = await this.db
      .select({ reference: resources.reference })
      .from(resources)
      .where(eq(resources.id, resourceId));

    return resource?.reference;
  }

  async findResourcesWithTitles(resourceIds: UUIDType[]) {
    return this.db
      .select({
        ...getTableColumns(resources),
        title: this.localizationService.getFirstValue(resources.title),
      })
      .from(resources)
      .where(inArray(resources.id, resourceIds));
  }

  async findResourceLink(resourceId: UUIDType, transaction: DatabasePg) {
    const [resourceLink] = await transaction
      .select()
      .from(resourceEntity)
      .where(eq(resourceEntity.resourceId, resourceId));

    return resourceLink;
  }

  async deleteResourceLinks(resourceId: UUIDType, transaction: DatabasePg) {
    await transaction.delete(resourceEntity).where(eq(resourceEntity.resourceId, resourceId));
  }
}
