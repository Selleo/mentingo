import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  SCORM_COMPLETION_STATUS,
  SCORM_STANDARD,
  SCORM_SUCCESS_STATUS,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";

import { DatabasePg } from "src/common";
import { CompleteScormEvent } from "src/events/scorm/complete-scorm.event";
import { PlayScormEvent } from "src/events/scorm/play-scorm.event";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { DB } from "src/storage/db/db.providers";
import { StudentLessonProgressService } from "src/studentLessonProgress/studentLessonProgress.service";

import { ScormContentService } from "../content/scorm-content.service";
import { ScormRepository } from "../repositories/scorm.repository";
import {
  assertWritableRuntimeValues,
  buildInitialRuntimeState,
  mergeRuntimeCommit,
  normalizeRuntimeState,
} from "../runtime/scorm-runtime-state";
import { SCORM_1_2_CMI_KEYS } from "../scorm-runtime.constants";
import { buildScormContentLaunchPath } from "../scorm-storage-paths";

import type {
  LaunchableScormSco,
  ScormAttemptContext,
  ScormRuntimeCommitParams,
  ScormRuntimeFinishParams,
  ScormRuntimeLaunchParams,
  ScormRuntimeRequestBody,
} from "../scorm.types";
import type { CurrentUserType } from "src/common/types/current-user.type";

const COMPLETED_STATUSES = [SCORM_COMPLETION_STATUS.COMPLETED];
const EXCLUDED_SUCCESS_STATUSES = [SCORM_SUCCESS_STATUS.FAILED];

@Injectable()
export class ScormRuntimeService {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly scormRepository: ScormRepository,
    private readonly scormContentService: ScormContentService,
    private readonly studentLessonProgressService: StudentLessonProgressService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async launchRuntime({ lessonId, scoId, language, currentUser }: ScormRuntimeLaunchParams) {
    const launchableSco = await this.findLaunchableSco({ lessonId, scoId, language });

    await this.studentLessonProgressService.markLessonAsStarted(
      launchableSco.lessonId,
      currentUser.userId,
      currentUser.permissions,
    );

    const { attempt, isNewAttempt } = await this.scormRepository.findOrCreateAttempt({
      studentId: currentUser.userId,
      courseId: launchableSco.courseId,
      lessonId: launchableSco.lessonId,
      packageId: launchableSco.packageId,
      scoId: launchableSco.scoId,
    });
    const runtimeState = await this.scormRepository.findRuntimeState(attempt.id);

    await this.outboxPublisher.publish(
      new PlayScormEvent({
        scormId: launchableSco.packageId,
        actor: currentUser,
        userId: currentUser.userId,
      }),
      this.db,
    );

    return {
      learningStateId: attempt.learningStateId,
      attemptId: attempt.id,
      ...(await this.describeLaunch(launchableSco)),
      runtime: buildInitialRuntimeState(runtimeState?.rawCmiJson, !isNewAttempt),
    };
  }

  /** Launches a lesson for preview: no attempt, progress, or activity is recorded. */
  async launchPreviewRuntime({ lessonId, scoId, language, currentUser }: ScormRuntimeLaunchParams) {
    const launchableSco = await this.findLaunchableSco({ lessonId, scoId, language });

    await this.scormContentService.assertLessonPreviewAccess(
      launchableSco.packageId,
      launchableSco.lessonId,
      currentUser,
    );

    return {
      ...(await this.describeLaunch(launchableSco)),
      runtime: buildInitialRuntimeState(null, false),
    };
  }

  async commitRuntime(params: ScormRuntimeCommitParams | ScormRuntimeFinishParams) {
    return this.db.transaction(() => this.commitRuntimeTransaction(params));
  }

  private async commitRuntimeTransaction({
    body,
    currentUser,
    finish,
  }: ScormRuntimeCommitParams | ScormRuntimeFinishParams) {
    const attemptContext = await this.scormRepository.findAttemptContextForUpdate(body.attemptId);

    if (!attemptContext || !this.isAttemptOwnedBy(attemptContext, body, currentUser)) {
      throw new BadRequestException("adminScorm.errors.runtime.invalidAttempt");
    }

    assertWritableRuntimeValues(body.values);

    const storedState = await this.scormRepository.findRuntimeState(body.attemptId);
    const mergedValues = mergeRuntimeCommit({
      storedState,
      committedValues: body.values,
      shouldRollupSessionTime: finish && !attemptContext.completedAt,
    });
    const normalizedState = normalizeRuntimeState(mergedValues);

    await this.scormRepository.upsertRuntimeState({
      attemptId: body.attemptId,
      rawCmiJson: mergedValues,
      ...normalizedState,
    });

    const scoCompleted = normalizedState.completionStatus === SCORM_COMPLETION_STATUS.COMPLETED;
    const scoNewlyCompleted =
      scoCompleted && storedState?.completionStatus !== SCORM_COMPLETION_STATUS.COMPLETED;

    if (finish || scoCompleted) await this.scormRepository.markAttemptCompleted(body.attemptId);

    const lessonCompleted = await this.scormRepository.areAllLessonScosCompleted({
      studentId: currentUser.userId,
      packageId: body.packageId,
      lessonId: body.lessonId,
      completedStatuses: COMPLETED_STATUSES,
      excludedSuccessStatuses: EXCLUDED_SUCCESS_STATUSES,
    });

    if (scoNewlyCompleted && lessonCompleted) {
      await this.publishPackageCompletionIfFinished(body.packageId, currentUser);
    }

    const progressResult = await this.updateLessonProgress(body, currentUser, lessonCompleted);
    const navigation = await this.scormRepository.findScoNavigation({
      packageId: body.packageId,
      lessonId: body.lessonId,
      scoId: body.scoId,
    });

    return {
      lessonCompleted,
      messageKey: progressResult.messageKey,
      scormStatus: mergedValues[SCORM_1_2_CMI_KEYS.LESSON_STATUS] ?? null,
      nextScoId: navigation.nextScoId,
    };
  }

  private async findLaunchableSco(params: Omit<ScormRuntimeLaunchParams, "currentUser">) {
    const launchableSco = await this.scormRepository.findLaunchableSco(params);

    if (!launchableSco || launchableSco.lessonType !== LESSON_TYPES.SCORM) {
      throw new NotFoundException("adminScorm.errors.runtime.launchNotFound");
    }

    if (launchableSco.standard !== SCORM_STANDARD.SCORM_1_2) {
      throw new BadRequestException("adminScorm.errors.runtime.unsupportedStandard");
    }

    return launchableSco;
  }

  private async describeLaunch(launchableSco: LaunchableScormSco) {
    const navigation = await this.scormRepository.findScoNavigation({
      packageId: launchableSco.packageId,
      lessonId: launchableSco.lessonId,
      scoId: launchableSco.scoId,
    });

    return {
      packageId: launchableSco.packageId,
      scoId: launchableSco.scoId,
      lessonId: launchableSco.lessonId,
      courseId: launchableSco.courseId,
      contentLaunchPath: buildScormContentLaunchPath(
        launchableSco.extractedFilesReference,
        launchableSco.launchPath,
      ),
      scoTitle: launchableSco.scoTitle,
      navigation,
    };
  }

  private isAttemptOwnedBy(
    attemptContext: ScormAttemptContext,
    body: ScormRuntimeRequestBody,
    currentUser: CurrentUserType,
  ) {
    return (
      attemptContext.studentId === currentUser.userId &&
      attemptContext.packageId === body.packageId &&
      attemptContext.scoId === body.scoId &&
      attemptContext.lessonId === body.lessonId &&
      attemptContext.courseId === body.courseId &&
      attemptContext.scoLessonId === body.lessonId
    );
  }

  private async publishPackageCompletionIfFinished(
    packageId: string,
    currentUser: CurrentUserType,
  ) {
    const packageCompleted = await this.scormRepository.areAllPackageScosCompleted({
      studentId: currentUser.userId,
      packageId,
      completedStatuses: COMPLETED_STATUSES,
      excludedSuccessStatuses: EXCLUDED_SUCCESS_STATUSES,
    });

    if (!packageCompleted) return;

    await this.outboxPublisher.publish(
      new CompleteScormEvent({
        scormId: packageId,
        actor: currentUser,
        userId: currentUser.userId,
      }),
      this.db,
    );
  }

  private updateLessonProgress(
    body: ScormRuntimeRequestBody,
    currentUser: CurrentUserType,
    lessonCompleted: boolean,
  ) {
    if (lessonCompleted) {
      return this.studentLessonProgressService.markLessonAsCompleted({
        id: body.lessonId,
        studentId: currentUser.userId,
        userPermissions: currentUser.permissions,
        actor: currentUser,
        language: body.language ?? SUPPORTED_LANGUAGES.EN,
      });
    }

    return this.studentLessonProgressService.markLessonAsIncomplete({
      id: body.lessonId,
      studentId: currentUser.userId,
      userPermissions: currentUser.permissions,
      actor: currentUser,
    });
  }
}
