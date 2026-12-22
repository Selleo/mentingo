import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  CALENDAR_EVENT_SOURCE_TYPES,
  CALENDAR_EVENT_SOURCE_ROLES,
  CALENDAR_PROVIDERS,
  COURSE_ENROLLMENT,
  DASHBOARD_CALENDAR_VIEWS,
  LIVE_TRAINING_LINK_ENTITY_TYPES,
  LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES,
  LIVE_TRAINING_STATUSES,
  LIVE_TRAINING_VISIBILITY_SCOPES,
  PERMISSIONS,
  type CalendarEventSourceRole,
  type CalendarProvider,
  type LiveTrainingResourceRelationshipType,
  type SupportedLanguages,
} from "@repo/shared";
import { and, eq, gt, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { match, P } from "ts-pattern";

import {
  getGroupManagerGroupCourseScopeCondition,
  getGroupManagerLiveTrainingScopeCondition,
} from "src/common/permissions/group-manager-scope.utils";
import { hasAnyPermission } from "src/common/permissions/permission.utils";
import { SettingsService } from "src/settings/settings.service";
import {
  calendarEvents,
  courses,
  groupCourses,
  liveTrainingLinks,
  liveTrainingMembers,
  liveTrainings,
  calendarExternalEvents,
  studentCourses,
} from "src/storage/schema";

import { CalendarRepository } from "../repositories/calendar.repository";

import { CalendarSubscriptionService } from "./calendar-subscription.service";

import type { CalendarEventDetails } from "../schemas/calendar-event-details.schema";
import type {
  CalendarEventList,
  CalendarEventListItem,
} from "../schemas/calendar-event-list.schema";
import type { DashboardCalendarEventList } from "../schemas/dashboard-calendar-event-list.schema";
import type { GetCalendarEventsQuery } from "../schemas/get-calendar-events-query.schema";
import type { GetDashboardCalendarEventsQuery } from "../schemas/get-dashboard-calendar-events-query.schema";
import type {
  CalendarEventLinkedCourse,
  CalendarEventMaterialRow,
  CalendarEventNormalizedRow,
  CalendarEventHostRow,
  LiveTrainingCalendarEventPayload,
  LiveTrainingListItemPayload,
} from "../types/calendar.types";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class CalendarService {
  constructor(
    private readonly calendarRepository: CalendarRepository,
    private readonly settingsService: SettingsService,
    private readonly calendarSubscriptionService: CalendarSubscriptionService,
  ) {}

  async getEvents(
    query: GetCalendarEventsQuery,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventList> {
    this.assertValidDateRange(query.start, query.end);

    const sourceEvents = await this.getCalendarSourceEvents(query, currentUser);
    const events = sourceEvents.flat().sort(this.sortEventsByStartDate);

    return { events };
  }

  async getDashboardEvents(
    query: GetDashboardCalendarEventsQuery,
    currentUser: CurrentUserType,
  ): Promise<DashboardCalendarEventList> {
    const { events } = await this.getEvents(query, currentUser);
    const dashboardEvents = events.map((event) => ({
      id: event.id,
      sourceType: event.sourceType,
      targetId:
        "courseDueDate" in event.payload ? event.payload.courseDueDate.courseId : event.sourceId,
      title: event.title,
      titlePlaceholder: match(event.payload)
        .with(
          { subscribedCalendar: P.select() },
          (subscribedCalendar) => subscribedCalendar.titlePlaceholder,
        )
        .otherwise(() => null),
      startsAt: event.startsAt,
      allDay: event.allDay,
    }));

    if (query.view !== DASHBOARD_CALENDAR_VIEWS.UPCOMING) return dashboardEvents;

    return dashboardEvents
      .filter((event) => {
        if (Date.parse(event.startsAt) < Date.now()) return false;
        return (
          !query.selectedDate ||
          !this.isEventOnDate(event.startsAt, query.selectedDate, query.timezone)
        );
      })
      .slice(0, 5);
  }

  private isEventOnDate(startsAt: string, selectedDate: string, timezone?: string) {
    try {
      const eventDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone ?? "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(startsAt));

      return eventDate === selectedDate;
    } catch {
      return startsAt.slice(0, 10) === selectedDate;
    }
  }

  async getEventDetails(
    eventId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventDetails> {
    const sourceDetails = await this.getCalendarSourceEventDetails(eventId, language, currentUser);
    const eventDetails = sourceDetails.find((details) => details !== null);

    if (!eventDetails) {
      throw new NotFoundException("calendar.errors.eventNotFound");
    }

    return eventDetails;
  }

  private async getCalendarSourceEvents(
    query: GetCalendarEventsQuery,
    currentUser: CurrentUserType,
  ) {
    return Promise.all([
      this.getLiveTrainingEvents(query, currentUser),
      this.getCourseDueDateEvents(query, currentUser),
      this.getExternalCalendarEvents(CALENDAR_PROVIDERS.MICROSOFT, query, currentUser),
      this.getExternalCalendarEvents(CALENDAR_PROVIDERS.GOOGLE, query, currentUser),
      this.calendarSubscriptionService.listVisibleEventsInRange(
        { start: query.start, end: query.end },
        query.language,
        currentUser,
      ),
    ]);
  }

  private async getCalendarSourceEventDetails(
    eventId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    return Promise.all([
      this.getLiveTrainingEventDetails(eventId, language, currentUser),
      this.getCourseDueDateEventDetails(eventId, language, currentUser),
      this.getExternalCalendarEventDetails(
        CALENDAR_PROVIDERS.MICROSOFT,
        eventId,
        language,
        currentUser,
      ),
      this.getExternalCalendarEventDetails(
        CALENDAR_PROVIDERS.GOOGLE,
        eventId,
        language,
        currentUser,
      ),
      this.calendarSubscriptionService.getAccessibleEventDetails(eventId, language, currentUser),
    ]);
  }

  private async getExternalCalendarEvents(
    provider: CalendarProvider,
    query: GetCalendarEventsQuery,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventListItem[]> {
    const conditions = [
      isNull(calendarEvents.deletedAt),
      eq(calendarExternalEvents.userId, currentUser.userId),
      eq(calendarExternalEvents.isCancelled, false),
      lt(calendarEvents.startsAt, query.end),
      gt(calendarEvents.endsAt, query.start),
    ];

    return this.calendarRepository.getExternalCalendarEventRows(
      provider,
      conditions,
      query.language,
    );
  }

  private async getExternalCalendarEventDetails(
    provider: CalendarProvider,
    eventId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventDetails | null> {
    const [event] = await this.calendarRepository.getExternalCalendarEventRows(
      provider,
      [
        isNull(calendarEvents.deletedAt),
        eq(calendarEvents.id, eventId),
        eq(calendarExternalEvents.userId, currentUser.userId),
        eq(calendarExternalEvents.isCancelled, false),
      ],
      language,
    );

    return event ?? null;
  }

  private async getCourseDueDateEvents(
    query: GetCalendarEventsQuery,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventListItem[]> {
    const events = await this.calendarRepository.getCourseDueDateCalendarEventRows(
      this.getCourseDueDateListConditions(query, currentUser),
      query.language,
    );

    return events;
  }

  private async getCourseDueDateEventDetails(
    eventId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventDetails | null> {
    const [event] = await this.calendarRepository.getCourseDueDateCalendarEventRows(
      this.getCourseDueDateDetailConditions(eventId, currentUser),
      language,
    );

    if (!event) return null;

    return event;
  }

  private async getLiveTrainingEvents(
    query: GetCalendarEventsQuery,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventListItem[]> {
    if (!(await this.isLiveTrainingSourceEnabled(currentUser))) {
      return [];
    }

    const rows = await this.calendarRepository.getLiveTrainingCalendarEventRows(
      this.getLiveTrainingListConditions(query, currentUser),
      query.language,
    );
    const eventIds = rows.map((row) => row.id);
    const [hostsByEventId, linkedCoursesByEventId] = await Promise.all([
      this.getHostsByEventId(eventIds),
      this.getLinkedCoursesByEventId(eventIds, query.language),
    ]);

    return rows.map((row) =>
      this.mapLiveTrainingListItem(
        row,
        hostsByEventId.get(row.id),
        linkedCoursesByEventId.get(row.id),
        currentUser,
      ),
    );
  }

  private async getLiveTrainingEventDetails(
    eventId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ): Promise<CalendarEventDetails | null> {
    if (!(await this.isLiveTrainingSourceEnabled(currentUser))) {
      return null;
    }

    const [liveTraining] = await this.calendarRepository.getLiveTrainingCalendarEventRows(
      this.getLiveTrainingDetailConditions(eventId, currentUser),
      language,
    );

    if (!liveTraining) return null;

    const [hosts, linkedCoursesByEventId, author, materials, latestSession] = await Promise.all([
      this.calendarRepository.getLiveTrainingHostRows([liveTraining.id]),
      this.getLinkedCoursesByEventId([liveTraining.id], language),
      this.calendarRepository.getLiveTrainingAuthorRow(liveTraining.id),
      this.calendarRepository.getLiveTrainingMaterialRows(
        liveTraining.id,
        [
          LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES.BEFORE,
          LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES.AFTER,
        ],
        language,
      ),
      this.calendarRepository.getLatestLiveTrainingSessionRow(liveTraining.sourceId),
    ]);
    const linkedCourses = linkedCoursesByEventId.get(liveTraining.id);

    const listItem = this.mapLiveTrainingListItem(liveTraining, hosts, linkedCourses, currentUser);
    const isPrivilegedViewer = this.isPrivilegedViewer(liveTraining, hosts, currentUser);

    const liveTrainingPayload = liveTraining.payload as LiveTrainingCalendarEventPayload;
    const liveTrainingData = (listItem.payload as LiveTrainingListItemPayload).liveTraining;

    return {
      ...listItem,
      payload: {
        liveTraining: {
          ...liveTrainingData,
          author: author ?? {
            id: liveTraining.authorId ?? liveTraining.sourceId,
            fullName: null,
            email: "",
          },
          hosts: hosts.map((host) => ({
            userId: host.userId,
            fullName: host.fullName,
            email: host.email,
            role: host.role,
          })),
          materials: this.getVisibleMaterials(
            materials,
            liveTrainingPayload.liveTraining.status,
            isPrivilegedViewer,
          ),
          latestSession,
        },
      },
    };
  }

  private mapLiveTrainingListItem(
    row: CalendarEventNormalizedRow,
    hosts: CalendarEventHostRow[] = [],
    linkedCourses: CalendarEventLinkedCourse[] = [],
    currentUser: CurrentUserType,
  ): CalendarEventListItem {
    const sourceRole = this.getSourceRole(row, hosts, currentUser);
    const payload = row.payload as LiveTrainingCalendarEventPayload;

    return {
      id: row.id,
      uid: row.uid,
      sourceType: row.sourceType,
      sourceId: row.sourceId,
      title: row.title,
      description: row.description || null,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      allDay: row.allDay,
      timezone: row.timezone,
      location: row.location,
      status: row.status,
      payload: {
        liveTraining: {
          ...payload.liveTraining,
          linkedCourses,
          sourceRole,
        },
      },
    };
  }

  private async getHostsByEventId(eventIds: UUIDType[]) {
    if (!eventIds.length) {
      return new Map<UUIDType, CalendarEventHostRow[]>();
    }

    const rows = await this.calendarRepository.getLiveTrainingHostRows(eventIds);
    const hostsByEventId = new Map<UUIDType, CalendarEventHostRow[]>();

    for (const row of rows) {
      const hosts = hostsByEventId.get(row.eventId) ?? [];
      hosts.push(row);
      hostsByEventId.set(row.eventId, hosts);
    }

    return hostsByEventId;
  }

  private async getLinkedCoursesByEventId(eventIds: UUIDType[], language: SupportedLanguages) {
    if (!eventIds.length) {
      return new Map<UUIDType, CalendarEventLinkedCourse[]>();
    }

    const rows = await this.calendarRepository.getLiveTrainingLinkedCourseRows(eventIds, language);
    const linkedCoursesByEventId = new Map<UUIDType, CalendarEventLinkedCourse[]>();

    for (const row of rows) {
      const linkedCourses = linkedCoursesByEventId.get(row.eventId) ?? [];
      linkedCourses.push({
        courseId: row.courseId,
        courseTitle: row.courseTitle,
      });
      linkedCoursesByEventId.set(row.eventId, linkedCourses);
    }

    return linkedCoursesByEventId;
  }

  private getLiveTrainingListConditions(
    query: GetCalendarEventsQuery,
    currentUser: CurrentUserType,
  ) {
    const conditions = this.getLiveTrainingBaseConditions(currentUser);

    const dateRangeCondition = and(
      lt(calendarEvents.startsAt, query.end),
      gt(calendarEvents.endsAt, query.start),
    );

    if (dateRangeCondition) {
      conditions.push(dateRangeCondition);
    }

    return conditions;
  }

  private getLiveTrainingDetailConditions(eventId: UUIDType, currentUser: CurrentUserType) {
    const conditions = this.getLiveTrainingBaseConditions(currentUser);
    conditions.push(eq(calendarEvents.id, eventId));

    return conditions;
  }

  private getLiveTrainingBaseConditions(currentUser: CurrentUserType) {
    const conditions: SQL[] = [isNull(calendarEvents.deletedAt), isNull(liveTrainings.deletedAt)];
    conditions.push(this.getLiveTrainingVisibilityCondition(currentUser));

    return conditions;
  }

  private getCourseDueDateListConditions(
    query: GetCalendarEventsQuery,
    currentUser: CurrentUserType,
  ) {
    const conditions = this.getCourseDueDateBaseConditions(currentUser);

    const dateRangeCondition = and(
      lt(calendarEvents.startsAt, query.end),
      gt(calendarEvents.endsAt, query.start),
    );

    if (dateRangeCondition) conditions.push(dateRangeCondition);

    return conditions;
  }

  private getCourseDueDateDetailConditions(eventId: UUIDType, currentUser: CurrentUserType) {
    const conditions = this.getCourseDueDateBaseConditions(currentUser);
    conditions.push(eq(calendarEvents.id, eventId));

    return conditions;
  }

  private getCourseDueDateBaseConditions(currentUser: CurrentUserType) {
    const conditions: SQL[] = [
      isNull(calendarEvents.deletedAt),
      eq(groupCourses.isMandatory, true),
      sql`${groupCourses.dueDate} IS NOT NULL`,
    ];

    conditions.push(this.getCourseDueDateVisibilityCondition(currentUser));

    return conditions;
  }

  private getCourseDueDateVisibilityCondition(currentUser: CurrentUserType): SQL {
    const enrolledStudentCondition = sql`
      EXISTS (
        SELECT 1
        FROM ${studentCourses}
        WHERE ${studentCourses.courseId} = ${groupCourses.courseId}
          AND ${studentCourses.enrolledByGroupId} = ${groupCourses.groupId}
          AND ${studentCourses.studentId} = ${currentUser.userId}
          AND ${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED}
      )
    `;

    const managerScopeCondition = getGroupManagerGroupCourseScopeCondition(
      currentUser,
      groupCourses.groupId,
      groupCourses.courseId,
      [PERMISSIONS.COURSE_ENROLLMENT, PERMISSIONS.COURSE_UPDATE_OWN],
    );

    if (managerScopeCondition) return managerScopeCondition;

    if (this.canManageAnyCourseDueDate(currentUser)) return sql`TRUE`;

    if (hasAnyPermission(currentUser.permissions, [PERMISSIONS.COURSE_UPDATE_OWN])) {
      return or(enrolledStudentCondition, eq(courses.authorId, currentUser.userId)) ?? sql`FALSE`;
    }

    return enrolledStudentCondition;
  }

  private getLiveTrainingVisibilityCondition(currentUser: CurrentUserType): SQL {
    const managerScopeCondition = getGroupManagerLiveTrainingScopeCondition(
      currentUser,
      liveTrainings.id,
      [PERMISSIONS.LIVE_TRAINING_READ, PERMISSIONS.LIVE_TRAINING_STATISTICS],
    );

    if (managerScopeCondition) return managerScopeCondition;

    if (this.canManageAnyLiveTraining(currentUser)) {
      return sql`TRUE`;
    }

    const authorCondition = eq(liveTrainings.authorId, currentUser.userId);
    const hostCondition = sql`
      EXISTS (
        SELECT 1
        FROM ${liveTrainingMembers}
        WHERE ${liveTrainingMembers.liveTrainingId} = ${liveTrainings.id}
          AND ${liveTrainingMembers.userId} = ${currentUser.userId}
      )
    `;
    const allUsersCondition = eq(
      liveTrainings.visibilityScope,
      LIVE_TRAINING_VISIBILITY_SCOPES.ALL,
    );
    const enrolledCourseCondition = sql`
      EXISTS (
        SELECT 1
        FROM ${liveTrainingLinks}
        INNER JOIN ${studentCourses} ON ${studentCourses.courseId} = ${liveTrainingLinks.entityId}
        WHERE ${liveTrainingLinks.liveTrainingId} = ${liveTrainings.id}
          AND ${liveTrainingLinks.entityType} = ${LIVE_TRAINING_LINK_ENTITY_TYPES.COURSE}
          AND ${studentCourses.studentId} = ${currentUser.userId}
          AND ${studentCourses.status} = ${COURSE_ENROLLMENT.ENROLLED}
      )
    `;
    const visibilityCondition = or(
      authorCondition,
      hostCondition,
      allUsersCondition,
      enrolledCourseCondition,
    );

    if (visibilityCondition) {
      return visibilityCondition;
    }

    return sql`FALSE`;
  }

  private sortEventsByStartDate(
    firstEvent: CalendarEventListItem,
    secondEvent: CalendarEventListItem,
  ) {
    return Date.parse(firstEvent.startsAt) - Date.parse(secondEvent.startsAt);
  }

  private getSourceRole(
    row: CalendarEventNormalizedRow,
    hosts: CalendarEventHostRow[],
    currentUser: CurrentUserType,
  ): CalendarEventSourceRole {
    if (row.sourceType === CALENDAR_EVENT_SOURCE_TYPES.COURSE_DUE_DATE) {
      return CALENDAR_EVENT_SOURCE_ROLES.OBSERVER;
    }

    if (this.canManageAnyLiveTraining(currentUser)) {
      return CALENDAR_EVENT_SOURCE_ROLES.ADMIN;
    }

    if (row.authorId === currentUser.userId) {
      return CALENDAR_EVENT_SOURCE_ROLES.AUTHOR;
    }

    if (hosts.some((host) => host.userId === currentUser.userId)) {
      return CALENDAR_EVENT_SOURCE_ROLES.TRAINER;
    }

    return CALENDAR_EVENT_SOURCE_ROLES.OBSERVER;
  }

  private getVisibleMaterials(
    materials: CalendarEventMaterialRow[],
    status: string,
    isPrivilegedViewer: boolean,
  ) {
    const before = this.mapMaterialsByRelationshipType(
      materials,
      LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES.BEFORE,
    );
    const after = this.mapMaterialsByRelationshipType(
      materials,
      LIVE_TRAINING_RESOURCE_RELATIONSHIP_TYPES.AFTER,
    );

    if (isPrivilegedViewer) return { before, after };
    if (status === LIVE_TRAINING_STATUSES.ENDED) return { before: [], after };

    return { before, after: [] };
  }

  private mapMaterialsByRelationshipType(
    materials: CalendarEventMaterialRow[],
    relationshipType: LiveTrainingResourceRelationshipType,
  ) {
    return materials
      .filter((material) => material.relationshipType === relationshipType)
      .map((material) => ({
        ...material,
        relationshipType,
      }));
  }

  private isPrivilegedViewer(
    row: CalendarEventNormalizedRow,
    hosts: CalendarEventHostRow[],
    currentUser: CurrentUserType,
  ) {
    if (this.canManageAnyLiveTraining(currentUser)) return true;
    if (row.authorId === currentUser.userId) return true;

    return hosts.some((host) => host.userId === currentUser.userId);
  }

  private canManageAnyLiveTraining(currentUser: CurrentUserType) {
    return hasAnyPermission(currentUser.permissions, [
      PERMISSIONS.LIVE_TRAINING_UPDATE,
      PERMISSIONS.LIVE_TRAINING_DELETE,
    ]);
  }

  private canManageAnyCourseDueDate(currentUser: CurrentUserType) {
    return hasAnyPermission(currentUser.permissions, [PERMISSIONS.COURSE_ENROLLMENT]);
  }

  private async isLiveTrainingSourceEnabled(currentUser: CurrentUserType) {
    const globalSettings = await this.settingsService.getGlobalSettingsByTenantId(
      currentUser.tenantId,
    );

    return globalSettings.liveTrainingEnabled;
  }

  private assertValidDateRange(start: string, end: string) {
    const startsAtTime = Date.parse(start);
    const endsAtTime = Date.parse(end);

    if (Number.isNaN(startsAtTime) || Number.isNaN(endsAtTime) || endsAtTime <= startsAtTime) {
      throw new BadRequestException("calendar.errors.invalidDateRange");
    }
  }
}
