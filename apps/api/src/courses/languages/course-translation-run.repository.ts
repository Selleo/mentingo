import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { courseTranslationRuns, users } from "src/storage/schema";

import type { CourseTranslationJob, CourseTranslationLease } from "./course-translation-job.types";
import type { SupportedLanguages } from "@repo/shared";

const activeStatuses = ["queued", "running"] as const;

@Injectable()
export class CourseTranslationRunRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async find(tenantId: string, courseId: string, language: SupportedLanguages) {
    const [run] = await this.db
      .select()
      .from(courseTranslationRuns)
      .where(
        and(
          eq(courseTranslationRuns.tenantId, tenantId),
          eq(courseTranslationRuns.courseId, courseId),
          eq(courseTranslationRuns.language, language),
        ),
      );
    return run;
  }

  async enqueue(
    input: Pick<
      typeof courseTranslationRuns.$inferInsert,
      "tenantId" | "courseId" | "language" | "actorId" | "dispatchId"
    >,
    trx: DatabasePg,
  ) {
    const [run] = await trx
      .insert(courseTranslationRuns)
      .values({ ...input, status: "queued" })
      .onConflictDoUpdate({
        target: [
          courseTranslationRuns.tenantId,
          courseTranslationRuns.courseId,
          courseTranslationRuns.language,
        ],
        set: {
          actorId: input.actorId,
          dispatchId: input.dispatchId,
          status: "queued",
          completedFields: 0,
          totalFields: 0,
        },
        setWhere: inArray(courseTranslationRuns.status, ["completed", "failed"]),
      })
      .returning();
    return run;
  }

  async claim(job: CourseTranslationJob) {
    const [run] = await this.db
      .update(courseTranslationRuns)
      .set({ status: "running", epoch: sql`${courseTranslationRuns.epoch} + 1` })
      .where(and(this.jobMatch(job), inArray(courseTranslationRuns.status, [...activeStatuses])))
      .returning();
    return run;
  }

  async findActorEmail(actorId: string, tenantId: string) {
    const [actor] = await this.db
      .select({ email: users.email })
      .from(users)
      .where(
        and(
          eq(users.id, actorId),
          eq(users.tenantId, tenantId),
          eq(users.archived, false),
          isNull(users.deletedAt),
        ),
      );
    return actor?.email;
  }

  async prepare(
    lease: CourseTranslationLease,
    checkpoints: Record<string, string>,
    totalFields: number,
  ) {
    const [updated] = await this.db
      .update(courseTranslationRuns)
      .set({
        checkpoints: sql`${JSON.stringify(checkpoints)}::text::jsonb`,
        totalFields,
        completedFields: Object.keys(checkpoints).length,
      })
      .where(this.leaseMatch(lease))
      .returning({ id: courseTranslationRuns.id });
    return Boolean(updated);
  }

  async checkpoint(lease: CourseTranslationLease, values: Record<string, string>) {
    const [updated] = await this.db
      .update(courseTranslationRuns)
      .set({
        checkpoints: sql`${courseTranslationRuns.checkpoints} || ${JSON.stringify(values)}::text::jsonb`,
        completedFields: sql`${courseTranslationRuns.completedFields} + ${Object.keys(values).length}`,
      })
      .where(this.leaseMatch(lease))
      .returning({ id: courseTranslationRuns.id });
    return Boolean(updated);
  }

  async lock(lease: CourseTranslationLease, trx: DatabasePg) {
    const [run] = await trx
      .select()
      .from(courseTranslationRuns)
      .where(this.leaseMatch(lease))
      .for("update");
    return run;
  }

  async complete(lease: CourseTranslationLease, trx: DatabasePg) {
    await trx
      .update(courseTranslationRuns)
      .set({
        status: "completed",
        checkpoints: sql`'{}'::jsonb`,
        completedFields: sql`${courseTranslationRuns.totalFields}`,
      })
      .where(this.leaseMatch(lease));
  }

  async fail(job: CourseTranslationJob) {
    await this.db
      .update(courseTranslationRuns)
      .set({ status: "failed" })
      .where(and(this.jobMatch(job), inArray(courseTranslationRuns.status, [...activeStatuses])));
  }

  private jobMatch(job: CourseTranslationJob) {
    return and(
      eq(courseTranslationRuns.id, job.runId),
      eq(courseTranslationRuns.tenantId, job.tenantId),
      eq(courseTranslationRuns.dispatchId, job.dispatchId),
    );
  }

  private leaseMatch(lease: CourseTranslationLease) {
    return and(
      eq(courseTranslationRuns.id, lease.id),
      eq(courseTranslationRuns.dispatchId, lease.dispatchId),
      eq(courseTranslationRuns.epoch, lease.epoch),
      eq(courseTranslationRuns.status, "running"),
    );
  }
}
