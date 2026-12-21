import { Injectable } from "@nestjs/common";
import { match, P } from "ts-pattern";

import {
  CourseDraftDiscardedEvent,
  CourseDraftStartedEvent,
  CourseVersionPublishedEvent,
  CourseVersionSwitchRequestedEvent,
} from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";

import { ActivityLogsService } from "../activity-logs.service";
import { ACTIVITY_LOG_ACTION_TYPES, ACTIVITY_LOG_RESOURCE_TYPES } from "../types";

import type { RecordActivityLogParams } from "../activity-logs.types";
import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

type CourseVersionActivityEvent =
  | CourseDraftStartedEvent
  | CourseDraftDiscardedEvent
  | CourseVersionPublishedEvent
  | CourseVersionSwitchRequestedEvent;

/** Records who started, published or discarded a course version, and who forced learners onto one. */
@Injectable()
@OutboxEventsHandler(
  CourseDraftStartedEvent,
  CourseDraftDiscardedEvent,
  CourseVersionPublishedEvent,
  CourseVersionSwitchRequestedEvent,
)
export class CourseVersionActivityHandler
  implements OutboxEventsHandlerOf<CourseVersionActivityEvent>
{
  constructor(private readonly activityLogsService: ActivityLogsService) {}

  async handleOutboxEvent(event: CourseVersionActivityEvent) {
    await this.activityLogsService.recordActivity(this.describeActivity(event));
  }

  private describeActivity(event: CourseVersionActivityEvent): RecordActivityLogParams {
    return match(event)
      .with(P.instanceOf(CourseDraftStartedEvent), ({ courseDraftStartedData }) => ({
        actor: courseDraftStartedData.actor,
        operation: ACTIVITY_LOG_ACTION_TYPES.START_COURSE_DRAFT,
        resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
        resourceId: courseDraftStartedData.courseId,
        context: { courseVersionId: courseDraftStartedData.courseVersionId },
      }))
      .with(P.instanceOf(CourseDraftDiscardedEvent), ({ courseDraftDiscardedData }) => ({
        actor: courseDraftDiscardedData.actor,
        operation: ACTIVITY_LOG_ACTION_TYPES.DISCARD_COURSE_DRAFT,
        resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
        resourceId: courseDraftDiscardedData.courseId,
        context: { courseVersionId: courseDraftDiscardedData.courseVersionId },
      }))
      .with(P.instanceOf(CourseVersionPublishedEvent), ({ courseVersionPublishedData }) => ({
        actor: courseVersionPublishedData.actor,
        operation: ACTIVITY_LOG_ACTION_TYPES.PUBLISH_COURSE_VERSION,
        resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
        resourceId: courseVersionPublishedData.courseId,
        context: {
          courseVersionId: courseVersionPublishedData.courseVersionId,
          version: `${courseVersionPublishedData.major}.${courseVersionPublishedData.minor}`,
          publicationKind: courseVersionPublishedData.publicationKind,
        },
      }))
      .with(
        P.instanceOf(CourseVersionSwitchRequestedEvent),
        ({ courseVersionSwitchRequestedData }) => ({
          actor: courseVersionSwitchRequestedData.actor,
          operation: ACTIVITY_LOG_ACTION_TYPES.FORCE_COURSE_VERSION_SWITCH,
          resourceType: ACTIVITY_LOG_RESOURCE_TYPES.COURSE,
          resourceId: courseVersionSwitchRequestedData.courseId,
          context: {
            courseVersionId: courseVersionSwitchRequestedData.courseVersionId,
            learnerCount: String(courseVersionSwitchRequestedData.studentIds.length),
          },
        }),
      )
      .exhaustive();
  }
}
