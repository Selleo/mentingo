import { Inject, Injectable } from "@nestjs/common";
import {
  ANNOUNCEMENT_EMAIL_TEMPLATES,
  ANNOUNCEMENT_SOURCE_TYPES,
  ANNOUNCEMENT_STATUSES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { mapValues } from "lodash";

import { AnnouncementsRepository } from "src/announcements/announcements.repository";
import { DatabasePg } from "src/common";
import { UserNotificationsCreatedEvent } from "src/events/announcement/user-notifications-created.event";
import { CapacityChangedEvent, VoiceThresholdEvent } from "src/events/tenant/voice.event";
import { InstallationSigningService } from "src/integration/installation-signing.service";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { REDIS_CLIENT } from "src/redis/redis.tokens";
import { RedisClient } from "src/redis/redis.types";
import { invalidateVoiceUsage, voiceRequest } from "src/settings/voice-usage";
import { DB } from "src/storage/db/db.providers";
import { UserLimitRepository } from "src/user/repositories/user-limit.repository";

import { voiceAlert } from "./voice-alert";

@Injectable()
@OutboxEventsHandler(CapacityChangedEvent)
export class CapacityChangedHandler {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    private readonly installationSigningService: InstallationSigningService,
  ) {}
  async handleOutboxEvent(event: CapacityChangedEvent) {
    await voiceRequest(this.installationSigningService, event.tenantId, "capacity");
    await invalidateVoiceUsage(event.tenantId, this.redis);
  }
}

@Injectable()
@OutboxEventsHandler(VoiceThresholdEvent)
export class VoiceThresholdHandler {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    private readonly recipients: UserLimitRepository,
    private readonly announcements: AnnouncementsRepository,
    private readonly publisher: OutboxPublisher,
    @Inject(DB) private readonly db: DatabasePg,
  ) {}
  async handleOutboxEvent({ data: { tenantId, alert } }: VoiceThresholdEvent) {
    await invalidateVoiceUsage(tenantId, this.redis);
    const admins = await this.recipients.findUserCapacityAlertRecipients(tenantId, this.db);
    if (!admins.length) return;
    const localized = Object.fromEntries(
      Object.values(SUPPORTED_LANGUAGES).map((language) => [language, voiceAlert(alert, language)]),
    );
    const userIds = admins.map((admin) => admin.id);
    const linkPath = "/settings?tab=organization";
    await this.announcements.createAnnouncement({
      groupId: null,
      title: mapValues(localized, (message) => message.title),
      content: mapValues(localized, (message) => message.content),
      baseLanguage: SUPPORTED_LANGUAGES.EN,
      availableLocales: Object.values(SUPPORTED_LANGUAGES),
      authorId: null,
      status: ANNOUNCEMENT_STATUSES.PUBLISHED,
      scheduledAt: null,
      publishedAt: new Date().toISOString(),
      sendEmail: false,
      emailTemplate: ANNOUNCEMENT_EMAIL_TEMPLATES.DEFAULT,
      sourceType: ANNOUNCEMENT_SOURCE_TYPES.VOICE_USAGE,
      sourceId: null,
      linkPath,
      usersToNotify: userIds,
    });
    await this.publisher.publish(new UserNotificationsCreatedEvent({ userIds }));
  }
}
