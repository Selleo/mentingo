import { Inject, Injectable } from "@nestjs/common";
import { EMAIL_TEMPLATE_EVENTS } from "@repo/email-templates";

import { DatabasePg } from "src/common";
import { EmailService } from "src/common/emails/emails.service";
import { resolveTenantOrigin } from "src/common/helpers/resolveTenantOrigin";
import { CourseVersionSwitchedEvent } from "src/events";
import { NotificationCollectorService } from "src/notifications/services/notification-collector.service";
import { getNotificationUserFields } from "src/notifications/services/notification-fields";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { dbAls } from "src/storage/db/db-als.store";
import { DB_ADMIN } from "src/storage/db/db.providers";

import { CourseVersionRunRepository } from "../course-version-run.repository";

import type { OutboxDeliveryContext, OutboxEventsHandlerOf } from "src/outbox/outbox.types";

/** Tells a learner that an administrator moved them to a course's newest version. */
@Injectable()
@OutboxEventsHandler(CourseVersionSwitchedEvent)
export class CourseVersionSwitchedEmailHandler
  implements OutboxEventsHandlerOf<CourseVersionSwitchedEvent>
{
  constructor(
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
    private readonly courseVersionRunRepository: CourseVersionRunRepository,
    private readonly emailService: EmailService,
    private readonly notificationCollectorService: NotificationCollectorService,
  ) {}

  async handleOutboxEvent(event: CourseVersionSwitchedEvent, { eventId }: OutboxDeliveryContext) {
    const tenantId = dbAls.getStore()?.tenantId;
    if (!tenantId) throw new Error("A course version switch email requires a tenant context");

    await this.notificationCollectorService.publishCollectedNotifications(eventId, () =>
      this.captureLearner(event, tenantId),
    );
  }

  private async captureLearner(event: CourseVersionSwitchedEvent, tenantId: string) {
    const { courseId, studentId, major, minor } = event.courseVersionSwitchedData;
    const emailSettings = await this.emailService.getDefaultEmailProperties(tenantId, studentId);
    const learner = await this.courseVersionRunRepository.findSwitchNotificationData({
      studentId,
      courseId,
      language: emailSettings.language,
    });
    if (!learner) return;

    const baseOrigin = await resolveTenantOrigin(this.dbAdmin, tenantId);

    await this.notificationCollectorService.captureNotificationRecipient(
      { to: learner.email },
      {
        tenantId,
        template: {
          event: EMAIL_TEMPLATE_EVENTS.COURSE_VERSION_SWITCHED,
          language: emailSettings.language,
          variables: {
            ...getNotificationUserFields(learner),
            course_name: learner.courseName,
            course_link: `${baseOrigin}/course/${courseId}`,
            course_version: `${major}.${minor}`,
          },
        },
      },
    );
  }
}
