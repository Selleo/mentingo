import { createHash, randomUUID } from "node:crypto";

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { getTableName } from "drizzle-orm";

import { AiService } from "src/ai/services/ai.service";
import { canUpdateCourseByAuthor } from "src/common/permissions/course-permission.utils";
import { CourseTranslationRequestedEvent } from "src/events";
import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { PermissionsService } from "src/permissions/permissions.service";
import { QUEUE_NAMES, QueueService } from "src/queue";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { MasterCourseService } from "../master-course/master-course.service";
import { CourseDetailRepository } from "../overview/course-detail.repository";

import { CourseTranslationRunRepository } from "./course-translation-run.repository";
import { CourseTranslationService } from "./course-translation.service";

import type {
  CourseTranslationJob,
  CourseTranslationPlan,
  CourseTranslationRun,
} from "./course-translation-job.types";
import type { SupportedLanguages } from "@repo/shared";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

const BATCH_SIZE = 4;
const PARALLEL_BATCHES = 3;

@Injectable()
export class CourseTranslationJobService {
  constructor(
    private readonly courseTranslationRunRepository: CourseTranslationRunRepository,
    private readonly courseTranslationService: CourseTranslationService,
    private readonly courseDetailRepository: CourseDetailRepository,
    private readonly masterCourseService: MasterCourseService,
    private readonly localizationService: LocalizationService,
    private readonly permissionsService: PermissionsService,
    private readonly outboxPublisher: OutboxPublisher,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly aiService: AiService,
    private readonly queueService: QueueService,
  ) {}

  async start(courseId: UUIDType, language: SupportedLanguages, actor: CurrentUserType) {
    await this.assertAccess(courseId, actor);
    await this.masterCourseService.assertCourseContentEditable(courseId);
    const { baseLanguage, availableLocales } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.COURSE,
      courseId,
    );
    if (language === baseLanguage || !availableLocales.includes(language)) {
      throw new BadRequestException("adminCourseView.toast.languageNotSupported");
    }
    await this.findRun(actor.tenantId, courseId, language);
    return this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      const run = await this.courseTranslationRunRepository.enqueue(
        {
          courseId,
          language,
          tenantId: actor.tenantId,
          actorId: actor.userId,
          dispatchId: randomUUID(),
        },
        trx,
      );
      if (run) {
        await this.outboxPublisher.publish(
          new CourseTranslationRequestedEvent({
            runId: run.id,
            tenantId: run.tenantId,
            dispatchId: run.dispatchId,
          }),
          trx,
        );
        return this.toStatus(run);
      }
      return this.toStatus(
        await this.courseTranslationRunRepository.find(actor.tenantId, courseId, language),
      );
    });
  }

  async status(courseId: UUIDType, language: SupportedLanguages, actor: CurrentUserType) {
    await this.assertAccess(courseId, actor);
    return this.toStatus(await this.findRun(actor.tenantId, courseId, language));
  }

  private async findRun(tenantId: string, courseId: UUIDType, language: SupportedLanguages) {
    const run = await this.courseTranslationRunRepository.find(tenantId, courseId, language);
    if (!run || (run.status !== "queued" && run.status !== "running")) return run;

    const queue = this.queueService.getQueue(QUEUE_NAMES.COURSE_TRANSLATION);
    if ((await queue.getJobState(run.dispatchId)) === "failed") {
      await this.fail({ runId: run.id, tenantId, dispatchId: run.dispatchId });
      return this.courseTranslationRunRepository.find(tenantId, courseId, language);
    }
    return run;
  }

  fail(job: CourseTranslationJob) {
    return this.courseTranslationRunRepository.fail(job);
  }

  async run(job: CourseTranslationJob) {
    const run = await this.courseTranslationRunRepository.claim(job);
    if (!run) return;

    const actor = await this.loadActor(run);
    const plan = await this.courseTranslationService.getTranslationPlan(
      run.courseId,
      run.language,
      actor,
    );
    const entries = Array.from(
      new Map(this.versionedFields(plan, run).map((entry) => [entry.key, entry])).values(),
    );
    const checkpoints = Object.fromEntries(
      entries.flatMap(({ key }) =>
        Object.hasOwn(run.checkpoints, key) ? [[key, run.checkpoints[key]]] : [],
      ),
    );
    const prepared = await this.courseTranslationRunRepository.prepare(
      run,
      checkpoints,
      entries.length,
    );
    if (!prepared) return;

    const pending = entries.filter(({ key }) => !Object.hasOwn(checkpoints, key));
    await this.generateBatches(pending, run);

    await this.tenantDbRunnerService.transactionWithHandle(
      async (trx) => {
        const current = await this.courseTranslationRunRepository.lock(run, trx);
        if (!current) return;

        const currentActor = await this.loadActor(run);
        const currentPlan = await this.courseTranslationService.getTranslationPlan(
          run.courseId,
          run.language,
          currentActor,
        );
        const currentEntries = this.versionedFields(currentPlan, run);

        if (currentEntries.some(({ key }) => !Object.hasOwn(current.checkpoints, key))) {
          throw new Error("course_translation_source_changed");
        }

        if (currentEntries.length) {
          await this.courseTranslationService.applyTranslationPlan(
            run.courseId,
            run.language,
            currentPlan,
            currentEntries.map(({ key }) => current.checkpoints[key]),
            trx,
          );
        }
        await this.courseTranslationRunRepository.complete(run, trx);
      },
      { isolationLevel: "serializable" },
    );
  }

  private async generateBatches(
    pending: ReturnType<CourseTranslationJobService["versionedFields"]>,
    run: CourseTranslationRun,
  ) {
    let next = 0;
    let stopped = false;
    const runBatches = async () => {
      try {
        while (!stopped && next < pending.length) {
          const start = next;
          next += BATCH_SIZE;
          const batch = pending.slice(start, next);
          const [values] = await this.aiService.generateMissingTranslations(
            batch.map(({ field }) => field),
            run.language,
            run.courseId,
            BATCH_SIZE,
          );
          if (values?.length !== batch.length)
            throw new Error("course_translation_invalid_checkpoint");
          const checkpointed = await this.courseTranslationRunRepository.checkpoint(
            run,
            Object.fromEntries(batch.map(({ key }, index) => [key, values[index]])),
          );
          if (!checkpointed) stopped = true;
        }
      } catch (error) {
        stopped = true;
        throw error;
      }
    };
    const results = await Promise.allSettled(
      Array.from(
        { length: Math.min(PARALLEL_BATCHES, Math.ceil(pending.length / BATCH_SIZE)) },
        runBatches,
      ),
    );
    const failure = results.find((result) => result.status === "rejected");
    if (failure?.status === "rejected") throw failure.reason;
  }

  private versionedFields(plan: CourseTranslationPlan, run: CourseTranslationRun) {
    return plan.fields.map((field) => {
      const { data, metadata, context, preserveAiBehavior } = field;
      const key = createHash("sha256")
        .update(
          JSON.stringify([
            plan.baseLanguage,
            run.language,
            getTableName(data.field.table),
            data.field.name,
            data.id,
            data.base,
            data.storageType,
            data.quizTarget,
            metadata,
            context,
            preserveAiBehavior,
          ]),
        )
        .digest("hex");
      return { key, field };
    });
  }

  private async loadActor(run: CourseTranslationRun): Promise<CurrentUserType> {
    const email = await this.courseTranslationRunRepository.findActorEmail(
      run.actorId,
      run.tenantId,
    );
    if (!email) throw new ForbiddenException();
    const access = await this.permissionsService.getUserAccess(run.actorId);
    const actor = { userId: run.actorId, tenantId: run.tenantId, email, ...access };
    await this.assertAccess(run.courseId, actor);
    return actor;
  }

  private async assertAccess(courseId: UUIDType, actor: CurrentUserType) {
    const authorId = await this.courseDetailRepository.findCourseAuthorId(courseId);
    if (!authorId) throw new NotFoundException("adminCourseView.errors.notFound.course");
    if (!canUpdateCourseByAuthor(actor, authorId)) {
      throw new ForbiddenException("adminCourseView.errors.forbidden.updateCourse");
    }
  }

  private toStatus(run: CourseTranslationRun | undefined) {
    if (!run) return null;
    return {
      dispatchId: run.dispatchId,
      status: run.status,
      completedFields: run.completedFields,
      totalFields: run.totalFields,
    };
  }
}
