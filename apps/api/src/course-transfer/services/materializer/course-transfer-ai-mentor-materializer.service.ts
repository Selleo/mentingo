import { Injectable } from "@nestjs/common";
import { AI_MENTOR_TYPE, ENTITY_TYPES } from "@repo/shared";
import { groupBy } from "lodash";
import { match } from "ts-pattern";

import { COURSE_TRANSFER_RESOURCE_GROUPS } from "src/course-transfer/course-transfer.constants";
import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import { getCopiedInternalReference } from "src/course-transfer/utils/course-transfer-graph.utils";
import { buildTargetDocumentChecksum } from "src/course-transfer/utils/course-transfer-materializer.utils";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { normalizeJsonb, toJsonbBuildObject, toNullableJsonbBuildObject } from "src/utils/jsonb";

import type { UUIDType } from "src/common";
import type {
  SourceSnapshot,
  SyncAiMentorContextsParams,
  SyncAiMentorsParams,
  SyncLessonAiMentorsParams,
} from "src/course-transfer/types/course-transfer-graph.types";

/** Copies AI mentor lessons with their mentor and judge configurations and knowledge documents. */
@Injectable()
export class CourseTransferAiMentorMaterializerService {
  constructor(
    private readonly courseTransferGraphRepository: CourseTransferGraphRepository,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {}

  async syncLessonAiMentors(params: SyncLessonAiMentorsParams) {
    const aiMentorMap = await this.syncAiMentors(params);

    await this.syncAiJudgeConfigurations(params.sourceSnapshot, aiMentorMap);
    await this.syncAiMentorConfigurations(params.sourceSnapshot, aiMentorMap);
    await this.syncAiMentorContexts({ ...params, aiMentorMap });
  }

  private async syncAiMentors(params: SyncAiMentorsParams) {
    const { lessonMap, sourceSnapshot, resourceCollection } = params;

    const aiMentorMap = new Map<UUIDType, UUIDType>();

    for (const sourceAiMentor of sourceSnapshot.aiMentors) {
      const mappedLessonId = lessonMap.get(sourceAiMentor.lessonId);
      if (!mappedLessonId) continue;

      const existingAiMentor =
        await this.courseTransferGraphRepository.findAiMentorByLessonId(mappedLessonId);
      const aiMentorValues = {
        name: toJsonbBuildObject(sourceAiMentor.name),
        avatarReference: getCopiedInternalReference(
          resourceCollection,
          COURSE_TRANSFER_RESOURCE_GROUPS.LESSONS,
          ENTITY_TYPES.LESSON,
          sourceAiMentor.lessonId,
          "aiMentorLessons.avatarReference",
          sourceAiMentor.avatarReference,
        ),
        voiceMode: sourceAiMentor.voiceMode,
        ttsPreset: sourceAiMentor.ttsPreset,
        customTtsReference: toNullableJsonbBuildObject(sourceAiMentor.customTtsReference),
      };

      if (!existingAiMentor) {
        const targetAiMentorId = await this.courseTransferGraphRepository.createAiMentor({
          ...aiMentorValues,
          lessonId: mappedLessonId,
        });
        aiMentorMap.set(sourceAiMentor.id, targetAiMentorId);
        continue;
      }

      await this.courseTransferGraphRepository.updateAiMentor(existingAiMentor.id, aiMentorValues);
      aiMentorMap.set(sourceAiMentor.id, existingAiMentor.id);
    }

    return aiMentorMap;
  }

  private async syncAiMentorConfigurations(
    sourceSnapshot: SourceSnapshot,
    aiMentorMap: Map<UUIDType, UUIDType>,
  ) {
    const teacherByConfigurationId = new Map(
      sourceSnapshot.aiMentorTeacherConfigurations.map((configuration) => [
        configuration.configurationId,
        configuration,
      ]),
    );
    const roleplayByConfigurationId = new Map(
      sourceSnapshot.aiMentorRoleplayConfigurations.map((configuration) => [
        configuration.configurationId,
        configuration,
      ]),
    );

    for (const sourceConfiguration of sourceSnapshot.aiMentorConfigurations) {
      if (!sourceConfiguration.aiMentorLessonId) continue;
      const targetAiMentorLessonId = aiMentorMap.get(sourceConfiguration.aiMentorLessonId);
      if (!targetAiMentorLessonId) continue;

      await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
        const existingConfiguration =
          await this.courseTransferGraphRepository.findAiMentorConfigurationByAiMentorLessonId(
            targetAiMentorLessonId,
            transaction,
          );
        const rootValues = {
          type: sourceConfiguration.type,
          openingInstruction: toNullableJsonbBuildObject(sourceConfiguration.openingInstruction),
          additionalInstructions: toNullableJsonbBuildObject(
            sourceConfiguration.additionalInstructions,
          ),
        };

        let targetConfigurationId: UUIDType;
        if (existingConfiguration) {
          targetConfigurationId = existingConfiguration.id;
          await this.courseTransferGraphRepository.updateAiMentorConfiguration(
            targetConfigurationId,
            rootValues,
            transaction,
          );
        } else {
          targetConfigurationId =
            await this.courseTransferGraphRepository.createAiMentorConfiguration(
              { ...rootValues, aiMentorLessonId: targetAiMentorLessonId },
              transaction,
            );
        }

        const sourceTeacher = teacherByConfigurationId.get(sourceConfiguration.id);
        const sourceRoleplay = roleplayByConfigurationId.get(sourceConfiguration.id);

        await this.courseTransferGraphRepository.deleteAiMentorConfigurationSubtypes(
          targetConfigurationId,
          transaction,
        );
        if (sourceConfiguration.type === AI_MENTOR_TYPE.TEACHER && sourceTeacher) {
          await this.courseTransferGraphRepository.createAiMentorTeacherConfiguration(
            {
              taskGoal: toJsonbBuildObject(sourceTeacher.taskGoal),
              expertise: toJsonbBuildObject(sourceTeacher.expertise),
              contentScope: toJsonbBuildObject(sourceTeacher.contentScope),
              teachingStyle: sourceTeacher.teachingStyle,
              feedbackGuidance: toNullableJsonbBuildObject(sourceTeacher.feedbackGuidance),
              configurationId: targetConfigurationId,
            },
            transaction,
          );
        }
        if (sourceConfiguration.type === AI_MENTOR_TYPE.ROLEPLAY && sourceRoleplay) {
          await this.courseTransferGraphRepository.createAiMentorRoleplayConfiguration(
            {
              scenario: toJsonbBuildObject(sourceRoleplay.scenario),
              aiRole: toJsonbBuildObject(sourceRoleplay.aiRole),
              learnerRole: toJsonbBuildObject(sourceRoleplay.learnerRole),
              characterGoal: toJsonbBuildObject(sourceRoleplay.characterGoal),
              difficulty: sourceRoleplay.difficulty,
              factsAndConstraints: toNullableJsonbBuildObject(sourceRoleplay.factsAndConstraints),
              configurationId: targetConfigurationId,
            },
            transaction,
          );
        }
      });
    }
  }

  private async syncAiJudgeConfigurations(
    sourceSnapshot: SourceSnapshot,
    aiMentorMap: Map<UUIDType, UUIDType>,
  ) {
    const criteriaByConfiguration = groupBy(
      sourceSnapshot.aiJudgeCriteria,
      ({ configurationId }) => configurationId,
    );
    const guidanceByCriterion = groupBy(
      sourceSnapshot.aiJudgeScoreGuidance,
      ({ criterionId }) => criterionId,
    );
    const blockingErrorsByConfiguration = groupBy(
      sourceSnapshot.aiJudgeBlockingErrors,
      ({ configurationId }) => configurationId,
    );

    for (const sourceConfiguration of sourceSnapshot.aiJudgeConfigurations) {
      if (!sourceConfiguration.aiMentorLessonId) continue;
      const targetAiMentorLessonId = aiMentorMap.get(sourceConfiguration.aiMentorLessonId);
      if (!targetAiMentorLessonId) continue;

      await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
        const existingConfiguration =
          await this.courseTransferGraphRepository.findAiJudgeConfigurationByAiMentorLessonId(
            targetAiMentorLessonId,
            transaction,
          );
        const configurationValues = {
          taskGoal: toJsonbBuildObject(sourceConfiguration.taskGoal),
          passingThresholdPercent: sourceConfiguration.passingThresholdPercent,
        };

        let targetConfigurationId: UUIDType;
        if (existingConfiguration) {
          targetConfigurationId = existingConfiguration.id;
          await this.courseTransferGraphRepository.updateAiJudgeConfiguration(
            targetConfigurationId,
            configurationValues,
            transaction,
          );
        } else {
          targetConfigurationId =
            await this.courseTransferGraphRepository.createAiJudgeConfiguration(
              { ...configurationValues, aiMentorLessonId: targetAiMentorLessonId },
              transaction,
            );
        }

        await this.courseTransferGraphRepository.deleteAiJudgeCriteria(
          targetConfigurationId,
          transaction,
        );
        await this.courseTransferGraphRepository.deleteAiJudgeBlockingErrors(
          targetConfigurationId,
          transaction,
        );

        for (const sourceCriterion of criteriaByConfiguration[sourceConfiguration.id] ?? []) {
          const targetCriterionId = await this.courseTransferGraphRepository.createAiJudgeCriterion(
            {
              configurationId: targetConfigurationId,
              maxScore: sourceCriterion.maxScore,
              title: toJsonbBuildObject(sourceCriterion.title),
              expectedBehavior: toJsonbBuildObject(sourceCriterion.expectedBehavior),
              createdAt: sourceCriterion.createdAt,
              updatedAt: sourceCriterion.updatedAt,
            },
            transaction,
          );

          for (const sourceGuidance of guidanceByCriterion[sourceCriterion.id] ?? []) {
            await this.courseTransferGraphRepository.createAiJudgeScoreGuidance(
              {
                criterionId: targetCriterionId,
                score: sourceGuidance.score,
                description: toJsonbBuildObject(sourceGuidance.description),
                example: toNullableJsonbBuildObject(sourceGuidance.example),
                createdAt: sourceGuidance.createdAt,
                updatedAt: sourceGuidance.updatedAt,
              },
              transaction,
            );
          }
        }

        for (const sourceBlockingError of blockingErrorsByConfiguration[sourceConfiguration.id] ??
          []) {
          await this.courseTransferGraphRepository.createAiJudgeBlockingError(
            {
              configurationId: targetConfigurationId,
              description: toJsonbBuildObject(sourceBlockingError.description),
              createdAt: sourceBlockingError.createdAt,
              updatedAt: sourceBlockingError.updatedAt,
            },
            transaction,
          );
        }
      });
    }
  }

  private async syncAiMentorContexts({
    sourceSnapshot,
    aiMentorMap,
    targetTenantId,
    sharesSourceDocuments,
  }: SyncAiMentorContextsParams) {
    const targetAiMentorIds = Array.from(aiMentorMap.values());
    await this.courseTransferGraphRepository.removeAiMentorDocumentLinks(targetAiMentorIds);

    const documentMap = await match(sharesSourceDocuments)
      .with(true, () => new Map(sourceSnapshot.aiMentorDocuments.map(({ id }) => [id, id])))
      .with(false, () => this.copyDocuments(sourceSnapshot, targetTenantId))
      .exhaustive();

    for (const sourceLink of sourceSnapshot.aiMentorDocumentLinks) {
      const targetDocumentId = documentMap.get(sourceLink.documentId);
      const targetAiMentorLessonId = aiMentorMap.get(sourceLink.aiMentorLessonId);

      if (!targetDocumentId || !targetAiMentorLessonId) continue;

      await this.courseTransferGraphRepository.createAiMentorDocumentLink({
        documentId: targetDocumentId,
        aiMentorLessonId: targetAiMentorLessonId,
      });
    }
  }

  /** Copies the mentors' documents with their embedded chunks; returns copy IDs by source ID. */
  private async copyDocuments(sourceSnapshot: SourceSnapshot, targetTenantId: UUIDType) {
    const documentMap = new Map<UUIDType, UUIDType>();

    for (const sourceDocument of sourceSnapshot.aiMentorDocuments) {
      const checksum = buildTargetDocumentChecksum(
        sourceDocument.checksum,
        sourceDocument.id,
        targetTenantId,
      );
      const documentValues = {
        fileName: sourceDocument.fileName,
        contentType: sourceDocument.contentType,
        byteSize: sourceDocument.byteSize,
        checksum,
        status: sourceDocument.status,
        errorMessage: sourceDocument.errorMessage,
        metadata: normalizeJsonb(sourceDocument.metadata, {}),
      };
      const existingDocument =
        await this.courseTransferGraphRepository.findDocumentByChecksum(checksum);

      if (existingDocument) {
        await this.courseTransferGraphRepository.updateDocument(
          existingDocument.id,
          documentValues,
        );
        documentMap.set(sourceDocument.id, existingDocument.id);
        continue;
      }

      const targetDocumentId =
        await this.courseTransferGraphRepository.createDocument(documentValues);
      documentMap.set(sourceDocument.id, targetDocumentId);
    }

    await this.courseTransferGraphRepository.removeDocumentChunks(Array.from(documentMap.values()));

    for (const sourceChunk of sourceSnapshot.aiMentorDocChunks) {
      const targetDocumentId = documentMap.get(sourceChunk.documentId);
      if (!targetDocumentId) continue;

      await this.courseTransferGraphRepository.createDocumentChunk({
        documentId: targetDocumentId,
        chunkIndex: sourceChunk.chunkIndex,
        metadata: normalizeJsonb(sourceChunk.metadata, {}),
        content: sourceChunk.content,
        embedding: sourceChunk.embedding,
      });
    }

    return documentMap;
  }
}
