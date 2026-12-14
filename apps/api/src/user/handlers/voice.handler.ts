import { Inject, Injectable } from "@nestjs/common";
import { EMAIL_TEMPLATE_EVENTS } from "@repo/email-templates";
import {
  ANNOUNCEMENT_EMAIL_TEMPLATES,
  ANNOUNCEMENT_SOURCE_TYPES,
  ANNOUNCEMENT_STATUSES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { mapValues } from "lodash";

import { AnnouncementsRepository } from "src/announcements/announcements.repository";
import { DatabasePg } from "src/common";
import { EmailService } from "src/common/emails/emails.service";
import { resolveTenantOrigin } from "src/common/helpers/resolveTenantOrigin";
import { UserNotificationsCreatedEvent } from "src/events/announcement/user-notifications-created.event";
import { CapacityChangedEvent, VoiceThresholdEvent } from "src/events/tenant/voice.event";
import { NotificationCollectorService } from "src/notifications/services/notification-collector.service";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { REDIS_CLIENT } from "src/redis/redis.tokens";
import { RedisClient } from "src/redis/redis.types";
import { invalidateVoiceUsage, voiceRequest } from "src/settings/voice-usage";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { UserLimitRepository } from "src/user/repositories/user-limit.repository";

import type { OutboxDeliveryContext } from "src/outbox/outbox.types";

@Injectable()
@OutboxEventsHandler(CapacityChangedEvent)
export class CapacityChangedHandler {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisClient) {}
  async handleOutboxEvent(event: CapacityChangedEvent) {
    await voiceRequest(event.tenantId, "capacity");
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
    private readonly email: EmailService,
    private readonly notifications: NotificationCollectorService,
    @Inject(DB) private readonly db: DatabasePg,
    @Inject(DB_ADMIN) private readonly admin: DatabasePg,
  ) {}
  async handleOutboxEvent(
    { data: { tenantId, alert } }: VoiceThresholdEvent,
    { eventId }: OutboxDeliveryContext,
  ) {
    await invalidateVoiceUsage(tenantId, this.redis);
    await this.notifications.publishCollectedNotifications(eventId, async () => {
      const admins = await this.recipients.findUserCapacityAlertRecipients(tenantId, this.db);
      if (!admins.length) return;
      const title = "Voice Mentor • " + alert.threshold + "%";
      const content = mapValues(
        {
          en: "Organization voice allowance used",
          pl: "Wykorzystanie puli głosowej organizacji",
          de: "Verbrauchtes Sprachkontingent der Organisation",
          fr: "Quota vocal utilisé par l’organisation",
          es: "Cuota de voz utilizada por la organización",
          lt: "Organizacijos balso limito panaudojimas",
          cs: "Využití hlasového limitu organizace",
        },
        (label) => label + " • " + alert.threshold + "%",
      );
      const userIds = admins.map((admin) => admin.id);
      const linkPath = "/settings";
      await this.announcements.createAnnouncement({
        groupId: null,
        title: mapValues(content, () => title),
        content,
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
      const origin = await resolveTenantOrigin(this.admin, tenantId);
      for (const admin of admins) {
        const { language } = await this.email.getDefaultEmailProperties(tenantId, admin.id);
        await this.notifications.captureNotificationRecipient(
          { to: admin.email },
          {
            tenantId,
            template: {
              event: EMAIL_TEMPLATE_EVENTS.ANNOUNCEMENT,
              language,
              variables: { title, content: content[language], button_link: origin + linkPath },
            },
          },
        );
      }
    });
  }
}
