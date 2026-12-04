import { Inject, Injectable } from "@nestjs/common";
import { AUTOMATION_EVENT_KINDS, SUPPORTED_LANGUAGES, isSupportedLanguage } from "@repo/shared";

import { NotificationEvent } from "src/automation-execution/events/notification-event";
import { DatabasePg } from "src/common";
import { resolveTenantOrigin } from "src/common/helpers/resolveTenantOrigin";
import { getNotificationUserFields } from "src/notifications/services/notification-fields";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { dbAls } from "src/storage/db/db-als.store";
import { DB_ADMIN } from "src/storage/db/db.providers";

import { NewPublicCourseNotificationRepository } from "./new-public-course-notification.repository";

import type {
  PublicCourseNameSource,
  PublishedCourse,
} from "./new-public-course-notification.types";
import type { SupportedLanguages } from "@repo/shared";

@Injectable()
export class NewPublicCourseNotificationService {
  constructor(
    private readonly newPublicCourseNotificationRepository: NewPublicCourseNotificationRepository,
    private readonly outboxPublisher: OutboxPublisher,
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
  ) {}

  /**
   * Tells learners about a course the first time it becomes public. The occurrence is keyed by
   * the course, so publishing the same course again never notifies twice.
   */
  async notifyLearnersAboutNewPublicCourse({ courseId, publisherId }: PublishedCourse) {
    const course = await this.newPublicCourseNotificationRepository.findPublicCourse(courseId);

    if (!course) return;

    const tenantId = this.getOriginatingTenantId();
    const courseLink = `${await resolveTenantOrigin(this.dbAdmin, tenantId)}/course/${courseId}`;

    const learners = await this.newPublicCourseNotificationRepository.findLearnersToNotify(
      tenantId,
      publisherId,
    );

    await this.outboxPublisher.publish(
      new NotificationEvent({
        occurrenceId: `${AUTOMATION_EVENT_KINDS.NEW_PUBLIC_COURSE}:${courseId}`,
        kind: AUTOMATION_EVENT_KINDS.NEW_PUBLIC_COURSE,
        recipients: learners.map((learner) => {
          const language =
            learner.language && isSupportedLanguage(learner.language)
              ? learner.language
              : SUPPORTED_LANGUAGES.EN;

          return {
            itemId: learner.id,
            email: learner.email,
            name: learner.firstName,
            language,
            eventFields: {
              ...getNotificationUserFields(learner),
              course_name: this.getCourseName(course, language),
              course_link: courseLink,
            },
          };
        }),
        items: [
          {
            itemId: courseId,
            eventFields: {
              course_name: this.getCourseName(course, course.baseLanguage),
              course_link: courseLink,
            },
          },
        ],
      }),
    );
  }

  private getCourseName(course: PublicCourseNameSource, language: SupportedLanguages): string {
    const translatedTitle = course.availableLocales.includes(language)
      ? course.title[language]
      : undefined;

    return translatedTitle || course.title[course.baseLanguage] || "";
  }

  private getOriginatingTenantId() {
    const tenantId = dbAls.getStore()?.tenantId;

    if (!tenantId) {
      throw new Error("New public course notifications require an originating tenant");
    }

    return tenantId;
  }
}
