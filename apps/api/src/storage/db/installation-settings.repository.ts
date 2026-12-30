import { Inject, Injectable } from "@nestjs/common";
import { isNull } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { installationSettings } from "src/storage/schema";

import { DB_ADMIN } from "./db.providers";

@Injectable()
export class InstallationSettingsRepository {
  constructor(@Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg) {}

  async getSettings() {
    const [settings] = await this.dbAdmin
      .select({
        origin: installationSettings.missionControlOrigin,
        encryptedPrivateKey: installationSettings.encryptedSigningKey,
      })
      .from(installationSettings)
      .limit(1);
    return settings;
  }

  async initializeSigningKeyIfMissing(encryptedSigningKey: string) {
    await this.dbAdmin
      .insert(installationSettings)
      .values({ encryptedSigningKey })
      .onConflictDoUpdate({
        target: installationSettings.singleton,
        set: { encryptedSigningKey },
        setWhere: isNull(installationSettings.encryptedSigningKey),
      });
    // Another process may have initialized the key first. Always use the stored value.
    return (await this.getSettings())?.encryptedPrivateKey;
  }

  async registerMissionControlOriginIfMissing(origin: string) {
    await this.dbAdmin
      .update(installationSettings)
      .set({ missionControlOrigin: origin })
      .where(isNull(installationSettings.missionControlOrigin));
    return (await this.getSettings())?.origin;
  }
}
