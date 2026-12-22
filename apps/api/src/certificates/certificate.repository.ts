import { randomUUID } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import {
  CERTIFICATE_ARCHIVE_REASONS,
  CERTIFICATE_STATUSES,
  CERTIFICATE_VALIDITY_TYPES,
  CERTIFICATE_VALIDITY_UNITS,
  COURSE_CERTIFICATE_STATUSES,
  COURSE_ENROLLMENT,
  SUPPORTED_LANGUAGES,
  type CertificateArchiveReason,
  type CourseCertificateStatus,
  type CertificateValidity,
  type SupportedLanguages,
} from "@repo/shared";
import {
  eq,
  and,
  count,
  countDistinct,
  ilike,
  sql,
  isNull,
  inArray,
  lte,
  gt,
  getTableColumns,
  or,
  type SQL,
  exists,
} from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { getUserNameSearchCondition } from "src/common/helpers/getUserNameSearchCondition";
import { addPagination } from "src/common/pagination";
import { chaptersOfAllCourseVersions } from "src/course-versions/course-version.sql";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { LocalizationService } from "src/localization/localization.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  courseLearningStates,
  certificates,
  users,
  courses,
  courseSlugs,
  studentCourses,
  tenants,
  groups,
  groupUsers,
  studentLessonProgress,
  studentChapterProgress,
  chapters,
  lessons,
  assessments,
  assessmentAttempts,
  scormAttempts,
} from "src/storage/schema";
import { PROGRESS_STATUSES } from "src/utils/types/progress.type";

import type {
  CertificateProgressResetTarget,
  FindCertificateResetUsersParams,
} from "./certificates.types";
import type { CompletedCourseVersion } from "src/course-versions/course-version.types";

@Injectable()
export class CertificateRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async findCertificatesByUserId(
    userId: string,
    page: number,
    perPage: number,
    sortOrder: any,
    language: SupportedLanguages,
    trx?: DatabasePg,
  ) {
    const dbInstance = trx || this.db;

    const queryDB = dbInstance
      .select({
        ...getTableColumns(certificates),
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title, language),
        completionDate: certificates.issuedAt,
        fullName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        certificateSignature: sql<string | null>`(${courses.settings} ->> 'certificateSignature')`,
        certificateFontColor: sql<string | null>`(${courses.settings} ->> 'certificateFontColor')`,
      })
      .from(certificates)
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .innerJoin(users, eq(users.id, certificates.userId))
      .leftJoin(
        studentCourses,
        and(
          eq(studentCourses.studentId, certificates.userId),
          eq(studentCourses.courseId, certificates.courseId),
        ),
      )
      .where(
        and(
          eq(certificates.userId, userId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(sortOrder(certificates.createdAt), certificates.id);

    return addPagination(queryDB.$dynamic(), page, perPage);
  }

  async getCourseCertificateRows(
    courseId: UUIDType,
    learnerScope: SQL | undefined,
    language: SupportedLanguages,
    groupId?: UUIDType,
    search?: string,
    page = 1,
    perPage = 20,
  ) {
    const normalizedSearch = search?.trim();

    const groupNameSearchCondition = normalizedSearch
      ? this.localizationService.getLocalizedFieldSearchCondition(
          groups.name,
          `%${normalizedSearch}%`,
          language,
        )
      : undefined;

    const groupSearchCondition = groupNameSearchCondition
      ? exists(
          this.db
            .select({ id: groupUsers.id })
            .from(groupUsers)
            .innerJoin(groups, eq(groups.id, groupUsers.groupId))
            .where(and(eq(groupUsers.userId, users.id), groupNameSearchCondition)),
        )
      : undefined;

    const searchCondition = normalizedSearch
      ? or(
          getUserNameSearchCondition(normalizedSearch),
          ilike(users.email, `%${normalizedSearch}%`),
          groupSearchCondition,
        )
      : undefined;

    const groupCondition = groupId
      ? exists(
          this.db
            .select({ id: groupUsers.id })
            .from(groupUsers)
            .where(
              and(eq(groupUsers.userId, studentCourses.studentId), eq(groupUsers.groupId, groupId)),
            ),
        )
      : undefined;

    const matchedLearners = this.db
      .select({
        studentCourseId: studentCourses.id,
        studentId: studentCourses.studentId,
        courseId: studentCourses.courseId,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      })
      .from(studentCourses)
      .innerJoin(users, eq(users.id, studentCourses.studentId))
      .where(
        and(
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          isNull(users.deletedAt),
          learnerScope,
          groupCondition,
          searchCondition,
        ),
      )
      .orderBy(studentCourses.id)
      .limit(perPage)
      .offset((page - 1) * perPage)
      .as("matched_certificate_learners");

    const [{ totalItems }] = await this.db
      .select({ totalItems: count() })
      .from(studentCourses)
      .innerJoin(users, eq(users.id, studentCourses.studentId))
      .where(
        and(
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          isNull(users.deletedAt),
          learnerScope,
          groupCondition,
          searchCondition,
        ),
      );

    const [{ scopedLearnerCount }] = await this.db
      .select({ scopedLearnerCount: count() })
      .from(studentCourses)
      .innerJoin(users, eq(users.id, studentCourses.studentId))
      .where(
        and(
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          isNull(users.deletedAt),
          learnerScope,
          groupCondition,
        ),
      );

    const queryRows = await this.db
      .select({
        studentCourseId: matchedLearners.studentCourseId,
        certificateId: certificates.id,
        learnerName: sql<string | null>`
          CASE
            WHEN ${matchedLearners.studentCourseId} IS NULL THEN NULL
            ELSE CONCAT(${matchedLearners.firstName}, ' ', ${matchedLearners.lastName})
          END
        `,
        learnerEmail: matchedLearners.email,
        groups: sql<string[]>`COALESCE((
              SELECT json_agg(DISTINCT ${this.localizationService.getLocalizedSqlField(
                groups.name,
                language,
                groups,
              )})
              FROM ${groupUsers} gu_certificate_groups
              INNER JOIN ${groups} ON ${groups.id} = gu_certificate_groups.group_id
              WHERE gu_certificate_groups.user_id = ${matchedLearners.studentId}
            ), '[]'::json)`,
        status: sql<CourseCertificateStatus | null>`
          CASE
            WHEN ${matchedLearners.studentCourseId} IS NULL THEN NULL
            WHEN ${certificates.id} IS NULL THEN ${COURSE_CERTIFICATE_STATUSES.NOT_EARNED}
            WHEN ${certificates.status} = ${CERTIFICATE_STATUSES.ACTIVE}
              AND (${certificates.expiresAt} IS NULL OR ${certificates.expiresAt} > NOW())
              THEN ${COURSE_CERTIFICATE_STATUSES.ACTIVE}
            WHEN ${certificates.archiveReason} = ${CERTIFICATE_ARCHIVE_REASONS.EXPIRED}
              OR ${certificates.expiresAt} <= NOW()
              THEN ${COURSE_CERTIFICATE_STATUSES.EXPIRED}
            ELSE ${COURSE_CERTIFICATE_STATUSES.REVOKED}
          END
        `,
        issuedAt: certificates.issuedAt,
        expiresAt: certificates.expiresAt,
        courseVersionNumber: certificates.courseVersionNumber,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title, language),
        certificateSignature: sql<string | null>`(${courses.settings} ->> 'certificateSignature')`,
        certificateFontColor: sql<string | null>`(${courses.settings} ->> 'certificateFontColor')`,
      })
      .from(courses)
      .leftJoin(matchedLearners, eq(matchedLearners.courseId, courses.id))
      .leftJoin(
        certificates,
        and(
          eq(certificates.userId, matchedLearners.studentId),
          eq(certificates.courseId, matchedLearners.courseId),
          sql`${certificates.id} = (
            SELECT latest_certificate.id
            FROM certificates latest_certificate
            WHERE latest_certificate.user_id = ${matchedLearners.studentId}
              AND latest_certificate.course_id = ${matchedLearners.courseId}
            ORDER BY latest_certificate.created_at DESC, latest_certificate.id DESC
            LIMIT 1
          )`,
        ),
      )
      .where(eq(courses.id, courseId))
      .orderBy(matchedLearners.firstName, matchedLearners.lastName, matchedLearners.email)
      .limit(perPage)
      .offset((page - 1) * perPage);

    return {
      hasScopedLearner: !learnerScope || scopedLearnerCount > 0,
      totalItems,
      rows: queryRows.flatMap(({ studentCourseId, ...row }) => {
        if (!studentCourseId || !row.learnerName || !row.learnerEmail || !row.status) return [];

        return [
          {
            ...row,
            learnerName: row.learnerName,
            learnerEmail: row.learnerEmail,
            status: row.status,
          },
        ];
      }),
    };
  }

  async countByUserId(userId: string, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    const [{ totalItems }] = await dbInstance
      .select({ totalItems: countDistinct(certificates.id) })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .where(
        and(
          eq(certificates.userId, userId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );

    return totalItems;
  }

  async getDashboardSummary(
    userId: UUIDType,
    language: SupportedLanguages,
    expiringBefore: string,
  ) {
    const [{ activeCount }] = await this.db
      .select({ activeCount: sql<number>`COUNT(*)::int` })
      .from(certificates)
      .where(
        and(eq(certificates.userId, userId), eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE)),
      );

    const [expiringSoon] = await this.db
      .select({
        certificateId: certificates.id,
        courseId: certificates.courseId,
        courseShortId: courses.shortId,
        courseSlugBase: courseSlugs.slug,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title, language),
        expiresAt: sql<string>`${certificates.expiresAt}`,
      })
      .from(certificates)
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .leftJoin(
        courseSlugs,
        and(eq(courseSlugs.courseShortId, courses.shortId), eq(courseSlugs.lang, language)),
      )
      .where(
        and(
          eq(certificates.userId, userId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          gt(certificates.expiresAt, sql`CURRENT_TIMESTAMP`),
          lte(certificates.expiresAt, expiringBefore),
        ),
      )
      .orderBy(certificates.expiresAt)
      .limit(1);

    return {
      activeCount,
      expiringSoon: expiringSoon
        ? {
            certificateId: expiringSoon.certificateId,
            courseId: expiringSoon.courseId,
            courseSlug:
              expiringSoon.courseShortId && expiringSoon.courseSlugBase
                ? `${expiringSoon.courseShortId}-${expiringSoon.courseSlugBase}`
                : expiringSoon.courseId,
            courseTitle: expiringSoon.courseTitle,
            expiresAt: expiringSoon.expiresAt,
          }
        : null,
    };
  }

  async findUserById(userId: string, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    const [user] = await dbInstance
      .select({
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)));

    return user;
  }

  async findCourseById(courseId: string, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    const [course] = await dbInstance
      .select({
        title: this.localizationService.getLocalizedSqlField(courses.title),
        certificateEnabled: courses.hasCertificate,
        settings: courses.settings,
        authorId: courses.authorId,
      })
      .from(courses)
      .where(eq(courses.id, courseId));

    return course;
  }

  async findCourseCompletion(userId: string, courseId: string, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    const [courseCompletion] = await dbInstance
      .select({
        completedAt: studentCourses.completedAt,
      })
      .from(studentCourses)
      .innerJoin(users, eq(users.id, studentCourses.studentId))
      .where(
        and(
          eq(studentCourses.studentId, userId),
          eq(studentCourses.courseId, courseId),
          isNull(users.deletedAt),
        ),
      );

    return courseCompletion;
  }

  async findCertificateByUserAndCourse(
    userId: string,
    courseId: string,
    language: SupportedLanguages,
    trx?: DatabasePg,
  ) {
    const dbInstance = trx || this.db;

    const [certificate] = await dbInstance
      .select({
        ...getTableColumns(certificates),
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title, language),
        completionDate: certificates.issuedAt,
        fullName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        certificateSignature: sql<string | null>`(${courses.settings} ->> 'certificateSignature')`,
        certificateFontColor: sql<string | null>`(${courses.settings} ->> 'certificateFontColor')`,
      })
      .from(certificates)
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .innerJoin(users, eq(users.id, certificates.userId))
      .leftJoin(
        studentCourses,
        and(
          eq(studentCourses.studentId, certificates.userId),
          eq(studentCourses.courseId, certificates.courseId),
        ),
      )
      .where(
        and(
          eq(certificates.userId, userId),
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );

    return certificate;
  }

  async findOwnedCertificateById(userId: string, certificateId: string) {
    const [certificate] = await this.db
      .select({
        id: certificates.id,
        tenantId: certificates.tenantId,
        courseId: certificates.courseId,
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .where(
        and(
          eq(certificates.id, certificateId),
          eq(certificates.userId, userId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );

    return certificate;
  }

  async findCertificateByIdForRender(
    userId: string,
    certificateId: string,
    language: SupportedLanguages,
    additionalAccessScope?: SQL,
  ) {
    const [certificate] = await this.db
      .select({
        id: certificates.id,
        tenantId: certificates.tenantId,
        createdAt: certificates.createdAt,
        issuedAt: certificates.issuedAt,
        expiresAt: certificates.expiresAt,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title, language),
        courseVersionNumber: certificates.courseVersionNumber,
        completionDate: certificates.issuedAt,
        fullName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        certificateSignature: sql<string | null>`(${courses.settings} ->> 'certificateSignature')`,
        certificateFontColor: sql<string | null>`(${courses.settings} ->> 'certificateFontColor')`,
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .leftJoin(
        studentCourses,
        and(
          eq(studentCourses.studentId, certificates.userId),
          eq(studentCourses.courseId, certificates.courseId),
        ),
      )
      .where(
        and(
          eq(certificates.id, certificateId),
          or(eq(certificates.userId, userId), additionalAccessScope),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );

    return certificate;
  }

  async findPublicShareCertificateById(certificateId: string, language: SupportedLanguages) {
    const [certificate] = await this.dbAdmin
      .select({
        id: certificates.id,
        shareToken: certificates.shareToken,
        tenantId: certificates.tenantId,
        tenantHost: tenants.host,
        tenantName: tenants.name,
        courseId: certificates.courseId,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title, language),
        courseVersionNumber: certificates.courseVersionNumber,
        issuedAt: certificates.issuedAt,
        expiresAt: certificates.expiresAt,
        completionDate: certificates.issuedAt,
        fullName: sql<string>`CONCAT(${users.firstName}, ' ', ${users.lastName})`,
        certificateSignature: sql<string | null>`(${courses.settings} ->> 'certificateSignature')`,
        certificateFontColor: sql<string | null>`(${courses.settings} ->> 'certificateFontColor')`,
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .innerJoin(tenants, eq(tenants.id, certificates.tenantId))
      .leftJoin(
        studentCourses,
        and(
          eq(studentCourses.studentId, certificates.userId),
          eq(studentCourses.courseId, certificates.courseId),
        ),
      )
      .where(
        and(
          eq(certificates.id, certificateId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );

    return certificate;
  }

  /** Returns the certificate's persistent share token, creating it on first share. */
  async issueShareToken(certificateId: string): Promise<string | null> {
    const token = randomUUID();

    const [certificate] = await this.db
      .update(certificates)
      .set({ shareToken: sql`COALESCE(${certificates.shareToken}, ${token}::uuid)` })
      .where(eq(certificates.id, certificateId))
      .returning({ shareToken: certificates.shareToken });

    return certificate?.shareToken ?? null;
  }

  async findCertificateIdByShareToken(token: string): Promise<string | undefined> {
    const [certificate] = await this.dbAdmin
      .select({ id: certificates.id })
      .from(certificates)
      .where(eq(certificates.shareToken, token))
      .limit(1);

    return certificate?.id;
  }

  async findExistingCertificate(userId: string, courseId: string, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    const [existingCertificate] = await dbInstance
      .select({ ...getTableColumns(certificates), completionDate: certificates.issuedAt })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .where(
        and(
          eq(certificates.userId, userId),
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );

    return existingCertificate;
  }

  async create(
    userId: string,
    courseId: string,
    issuedAt: Date,
    expiresAt: Date | null,
    completedVersion: CompletedCourseVersion,
    trx?: DatabasePg,
  ) {
    const dbInstance = trx || this.db;

    const [createdCertificate] = await dbInstance
      .insert(certificates)
      .values({
        userId,
        courseId,
        issuedAt: issuedAt.toISOString(),
        expiresAt: expiresAt?.toISOString() ?? null,
        courseVersionNumber: completedVersion.courseVersionNumber,
      })
      .returning();

    return createdCertificate;
  }

  async findActiveCertificatesForCourse(courseId: UUIDType, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    return dbInstance
      .select({
        ...getTableColumns(certificates),
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title),
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .where(
        and(
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );
  }

  async getCertificateValidityImpact(
    courseId: UUIDType,
    certificateValidity: CertificateValidity | null,
  ) {
    const expiresAt = this.getCertificateExpirySql(certificateValidity);

    const [validityImpact] = await this.db
      .select({
        activeCertificateCount: sql<number>`count(${certificates.id})::int`,
        immediatelyExpiringCertificateCount: sql<number>`
          count(*) filter (
            where ${expiresAt} is not null
              and ${expiresAt} <= CURRENT_TIMESTAMP
          )::int
        `,
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .where(
        and(
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );

    return validityImpact;
  }

  async findCertificateResetGroups(courseId: UUIDType, language?: SupportedLanguages) {
    const groupName = this.localizationService.getLocalizedSqlField(groups.name, language, groups);

    return this.db
      .select({
        id: groups.id,
        name: groupName,
        activeCertificateCount: countDistinct(certificates.id),
      })
      .from(groups)
      .innerJoin(groupUsers, eq(groupUsers.groupId, groups.id))
      .innerJoin(
        users,
        and(eq(users.id, groupUsers.userId), eq(users.archived, false), isNull(users.deletedAt)),
      )
      .innerJoin(
        certificates,
        and(
          eq(certificates.userId, users.id),
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
        ),
      )
      .groupBy(groups.id);
  }

  async findCertificateResetUsers(courseId: UUIDType) {
    return this.db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        hasActiveCertificate: sql<boolean>`count(${certificates.id}) > 0`,
      })
      .from(users)
      .innerJoin(
        studentCourses,
        and(
          eq(studentCourses.studentId, users.id),
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
        ),
      )
      .leftJoin(
        certificates,
        and(
          eq(certificates.userId, users.id),
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
        ),
      )
      .where(and(eq(users.archived, false), isNull(users.deletedAt)))
      .groupBy(users.id, users.firstName, users.lastName, users.email);
  }

  async findPaginatedCertificateResetUsers(params: FindCertificateResetUsersParams) {
    const conditions = this.getCertificateResetUsersConditions(params.search);

    return this.db.transaction(async (trx) => {
      const resetUsersQuery = trx
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        })
        .from(users)
        .innerJoin(
          studentCourses,
          and(
            eq(studentCourses.studentId, users.id),
            eq(studentCourses.courseId, params.courseId),
            eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          ),
        )
        .innerJoin(
          certificates,
          and(
            eq(certificates.userId, users.id),
            eq(certificates.courseId, params.courseId),
            eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          ),
        )
        .where(and(...conditions))
        .groupBy(users.id, users.firstName, users.lastName, users.email)
        .orderBy(users.lastName, users.firstName, users.email)
        .$dynamic();

      const rows = await addPagination(resetUsersQuery, params.page, params.perPage);

      const [{ totalItems }] = await trx
        .select({ totalItems: countDistinct(users.id) })
        .from(users)
        .innerJoin(
          studentCourses,
          and(
            eq(studentCourses.studentId, users.id),
            eq(studentCourses.courseId, params.courseId),
            eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
          ),
        )
        .innerJoin(
          certificates,
          and(
            eq(certificates.userId, users.id),
            eq(certificates.courseId, params.courseId),
            eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          ),
        )
        .where(and(...conditions));

      return { rows, totalItems };
    });
  }

  async countCertificateResetUsers(courseId: UUIDType) {
    const [{ totalItems }] = await this.db
      .select({ totalItems: countDistinct(users.id) })
      .from(users)
      .innerJoin(
        studentCourses,
        and(
          eq(studentCourses.studentId, users.id),
          eq(studentCourses.courseId, courseId),
          eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
        ),
      )
      .innerJoin(
        certificates,
        and(
          eq(certificates.userId, users.id),
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
        ),
      )
      .where(and(...this.getCertificateResetUsersConditions()));

    return totalItems;
  }

  private getCertificateResetUsersConditions(search?: string): SQL[] {
    const conditions: SQL[] = [eq(users.archived, false), isNull(users.deletedAt)];

    const trimmedSearch = search?.trim();

    if (trimmedSearch) {
      const searchPattern = `%${trimmedSearch}%`;

      const searchCondition = or(
        ilike(users.firstName, searchPattern),
        ilike(users.lastName, searchPattern),
        ilike(users.email, searchPattern),
        sql<boolean>`concat(${users.firstName}, ' ', ${users.lastName}) ilike ${searchPattern}`,
        sql<boolean>`concat(${users.lastName}, ' ', ${users.firstName}) ilike ${searchPattern}`,
      );

      if (searchCondition) conditions.push(searchCondition);
    }

    return conditions;
  }

  async findActiveCertificatesForUsers(courseId: UUIDType, userIds: UUIDType[], trx?: DatabasePg) {
    if (!userIds.length) return [];

    const dbInstance = trx || this.db;

    return dbInstance
      .select({
        ...getTableColumns(certificates),
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title),
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .where(
        and(
          eq(certificates.courseId, courseId),
          inArray(certificates.userId, userIds),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );
  }

  async findActiveCertificatesForGroups(
    courseId: UUIDType,
    groupIds: UUIDType[],
    trx?: DatabasePg,
  ) {
    if (!groupIds.length) return [];

    const dbInstance = trx || this.db;

    return dbInstance
      .selectDistinct({
        ...getTableColumns(certificates),
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title),
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .innerJoin(groupUsers, eq(groupUsers.userId, certificates.userId))
      .where(
        and(
          eq(certificates.courseId, courseId),
          inArray(groupUsers.groupId, groupIds),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          isNull(users.deletedAt),
        ),
      );
  }

  async findCertificatesNeedingExpirationWarning(now: Date, warningDate: Date) {
    return this.db
      .select({
        ...getTableColumns(certificates),
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title),
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .where(
        and(
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          gt(certificates.expiresAt, now.toISOString()),
          lte(certificates.expiresAt, warningDate.toISOString()),
          isNull(certificates.expirationWarningSentAt),
          isNull(users.deletedAt),
        ),
      );
  }

  async markExpirationWarningsSent(certificateIds: UUIDType[]) {
    if (!certificateIds.length) return [];

    return this.db
      .update(certificates)
      .set({ expirationWarningSentAt: sql`now()` })
      .where(inArray(certificates.id, certificateIds))
      .returning();
  }

  async findExpiredActiveCertificates(now: Date, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    return dbInstance
      .select({
        ...getTableColumns(certificates),
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title),
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .where(
        and(
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          lte(certificates.expiresAt, now.toISOString()),
          isNull(users.deletedAt),
        ),
      );
  }

  async findExpiredActiveCertificatesForCourse(courseId: UUIDType, now: Date, trx?: DatabasePg) {
    const dbInstance = trx || this.db;

    return dbInstance
      .select({
        ...getTableColumns(certificates),
        userEmail: users.email,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        courseTitle: this.localizationService.getLocalizedSqlField(courses.title),
      })
      .from(certificates)
      .innerJoin(users, eq(users.id, certificates.userId))
      .innerJoin(courses, eq(courses.id, certificates.courseId))
      .where(
        and(
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          lte(certificates.expiresAt, now.toISOString()),
          isNull(users.deletedAt),
        ),
      );
  }

  async updateActiveCertificateExpirationsForCourse(
    courseId: UUIDType,
    certificateValidity: CertificateValidity | null,
    trx?: DatabasePg,
  ) {
    const dbInstance = trx || this.db;

    const expiresAt = this.getCertificateExpirySql(certificateValidity);

    return dbInstance
      .update(certificates)
      .set({
        expiresAt,
        expirationWarningSentAt: null,
      })
      .where(
        and(
          eq(certificates.courseId, courseId),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
          sql`EXISTS (
            SELECT 1
            FROM ${users}
            WHERE ${users.id} = ${certificates.userId}
              AND ${users.deletedAt} IS NULL
          )`,
        ),
      )
      .returning();
  }

  private getCertificateExpirySql(certificateValidity: CertificateValidity | null | undefined) {
    if (!certificateValidity) return sql<string | null>`NULL`;

    if (certificateValidity.type === CERTIFICATE_VALIDITY_TYPES.FIXED_DATE) {
      return sql<string>`${new Date(
        `${certificateValidity.date}T23:59:59.999Z`,
      ).toISOString()}::timestamp with time zone`;
    }

    if (certificateValidity.unit === CERTIFICATE_VALIDITY_UNITS.DAYS) {
      return sql<string>`${certificates.issuedAt} + make_interval(days => ${certificateValidity.value})`;
    }

    if (certificateValidity.unit === CERTIFICATE_VALIDITY_UNITS.MONTHS) {
      return sql<string>`${certificates.issuedAt} + make_interval(months => ${certificateValidity.value})`;
    }

    return sql<string>`${certificates.issuedAt} + make_interval(years => ${certificateValidity.value})`;
  }

  async archiveCertificates(
    certificateIds: UUIDType[],
    reason: CertificateArchiveReason = CERTIFICATE_ARCHIVE_REASONS.EXPIRED,
    trx?: DatabasePg,
  ) {
    if (!certificateIds.length) return [];

    const dbInstance = trx || this.db;

    return dbInstance
      .update(certificates)
      .set({
        status: CERTIFICATE_STATUSES.ARCHIVED,
        archivedAt: sql`now()`,
        archiveReason: reason,
      })
      .where(
        and(
          inArray(certificates.id, certificateIds),
          eq(certificates.status, CERTIFICATE_STATUSES.ACTIVE),
        ),
      )
      .returning();
  }

  async findProgressResetTargetsForCertificates(
    certificateIds: UUIDType[],
    trx?: DatabasePg,
  ): Promise<CertificateProgressResetTarget[]> {
    if (!certificateIds.length) return [];

    const dbInstance = trx || this.db;

    return dbInstance
      .select({
        courseId: certificates.courseId,
        userIds: sql<UUIDType[]>`array_agg(DISTINCT ${certificates.userId})`,
      })
      .from(certificates)
      .where(inArray(certificates.id, certificateIds))
      .groupBy(certificates.courseId);
  }

  async resetCourseProgress(courseId: UUIDType, userIds: UUIDType[], trx?: DatabasePg) {
    if (!userIds.length) return;

    const dbInstance = trx || this.db;

    await dbInstance
      .delete(courseLearningStates)
      .where(
        and(
          eq(courseLearningStates.courseId, courseId),
          inArray(courseLearningStates.studentId, userIds),
        ),
      );

    const courseChapterIds = dbInstance
      .select({ id: chapters.id })
      .from(chapters)
      .where(chaptersOfAllCourseVersions(courseId));

    const courseAssessmentIds = dbInstance
      .select({ id: assessments.id })
      .from(assessments)
      .innerJoin(lessons, eq(lessons.id, assessments.lessonId))
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(chaptersOfAllCourseVersions(courseId));

    await dbInstance
      .delete(assessmentAttempts)
      .where(
        and(
          inArray(assessmentAttempts.assessmentId, courseAssessmentIds),
          inArray(assessmentAttempts.learnerId, userIds),
        ),
      );

    await dbInstance
      .delete(scormAttempts)
      .where(and(eq(scormAttempts.courseId, courseId), inArray(scormAttempts.studentId, userIds)));

    await dbInstance
      .update(studentLessonProgress)
      .set({
        completedQuestionCount: 0,
        quizScore: sql`
          CASE
            WHEN EXISTS (
              SELECT 1
              FROM ${lessons}
              WHERE ${lessons.id} = ${studentLessonProgress.lessonId}
                AND ${lessons.type} = ${LESSON_TYPES.QUIZ}
            )
            THEN 0
            ELSE NULL
          END
        `,
        attempts: null,
        isQuizPassed: null,
        isStarted: false,
        completedAt: null,
        languageAnswered: SUPPORTED_LANGUAGES.EN,
      })
      .where(
        and(
          inArray(studentLessonProgress.studentId, userIds),
          inArray(studentLessonProgress.chapterId, courseChapterIds),
        ),
      );

    await dbInstance
      .update(studentChapterProgress)
      .set({
        completedLessonCount: 0,
        completedAt: null,
        completedAsFreemium: false,
      })
      .where(
        and(
          eq(studentChapterProgress.courseId, courseId),
          inArray(studentChapterProgress.studentId, userIds),
        ),
      );

    await dbInstance
      .update(studentCourses)
      .set({
        progress: PROGRESS_STATUSES.NOT_STARTED,
        finishedChapterCount: 0,
        completedAt: null,
        courseCompletionMetadata: null,
      })
      .where(
        and(eq(studentCourses.courseId, courseId), inArray(studentCourses.studentId, userIds)),
      );
  }
}
