import { Injectable } from "@nestjs/common";
import { isEqual } from "lodash";

import { UpdateSettingsEvent } from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";

import { buildGlobalSettingsSnapshot } from "../utils/global-settings.utils";

import { GlobalSettingsRepository } from "./global-settings.repository";
import { GlobalSettingsService } from "./global-settings.service";

import type { GlobalSettingsRecord, GlobalSettingsUpdate } from "../types/global-settings.types";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class GlobalSettingsUpdateService {
  constructor(
    private readonly globalSettingsRepository: GlobalSettingsRepository,
    private readonly globalSettingsService: GlobalSettingsService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  /**
   * Writes a change to the tenant's global settings and, when an actor made it, publishes an
   * `UpdateSettingsEvent` with before/after snapshots for the activity log.
   */
  async updateGlobalSettings({
    settingsUpdate,
    actor,
    previousRecord,
  }: GlobalSettingsUpdate): Promise<GlobalSettingsRecord> {
    const recordBeforeUpdate =
      previousRecord ?? (await this.globalSettingsService.getGlobalSettingsRecord());
    const updatedRecord = await this.globalSettingsRepository.updateGlobalSettings(settingsUpdate);

    await this.publishGlobalSettingsChange(actor, recordBeforeUpdate, updatedRecord);

    return updatedRecord;
  }

  private async publishGlobalSettingsChange(
    actor: CurrentUserType | undefined,
    previousRecord: GlobalSettingsRecord,
    updatedRecord: GlobalSettingsRecord,
  ) {
    if (!actor) return;

    const previousSnapshot = buildGlobalSettingsSnapshot(previousRecord);
    const updatedSnapshot = buildGlobalSettingsSnapshot(updatedRecord);

    if (isEqual(previousSnapshot, updatedSnapshot)) return;

    await this.outboxPublisher.publish(
      new UpdateSettingsEvent({
        settingsId: updatedSnapshot.id,
        actor,
        previousSettingsData: previousSnapshot,
        updatedSettingsData: updatedSnapshot,
      }),
    );
  }
}
