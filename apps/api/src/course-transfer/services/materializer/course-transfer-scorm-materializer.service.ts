import { Injectable } from "@nestjs/common";
import { groupBy } from "lodash";

import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import {
  rewriteScormJsonReferences,
  rewriteScormStorageReference,
} from "src/course-transfer/utils/course-transfer-graph.utils";
import { getTargetScormPackageEntityId } from "src/course-transfer/utils/course-transfer-materializer.utils";

import type { SyncScormPackagesParams } from "src/course-transfer/types/course-transfer-graph.types";

@Injectable()
export class CourseTransferScormMaterializerService {
  constructor(private readonly courseTransferGraphRepository: CourseTransferGraphRepository) {}

  /**
   * Upserts mirrored SCORM packages and SCOs under stable ids so learner attempts survive a sync,
   * removing only packages and SCOs that no longer exist in the source.
   */
  async syncScormPackages(params: SyncScormPackagesParams) {
    const sourceScosByPackageId = groupBy(params.sourceSnapshot.scormScos, (sco) => sco.packageId);
    const targetPackages = params.scormPackages.flatMap((preparedPackage) => {
      const targetEntityId = getTargetScormPackageEntityId(preparedPackage.sourcePackage, {
        lessonMap: params.lessonMap,
        targetCourseId: params.targetCourseId,
      });

      return targetEntityId ? [{ ...preparedPackage, targetEntityId }] : [];
    });

    await this.courseTransferGraphRepository.removeScormPackagesForMappedTargets({
      targetCourseId: params.targetCourseId,
      targetLessonIds: Array.from(params.lessonMap.values()),
      retainedPackageIds: targetPackages.map(({ targetPackageId }) => targetPackageId),
    });

    for (const targetPackage of targetPackages) {
      const {
        sourcePackage,
        targetPackageId,
        targetEntityId,
        targetOriginalFileReference,
        targetExtractedFilesReference,
      } = targetPackage;

      await this.courseTransferGraphRepository.upsertScormPackage({
        id: targetPackageId,
        entityType: sourcePackage.entityType,
        entityId: targetEntityId,
        language: sourcePackage.language,
        standard: sourcePackage.standard,
        originalFileReference: targetOriginalFileReference,
        extractedFilesReference: targetExtractedFilesReference,
        manifestEntryPoint: rewriteScormStorageReference(
          sourcePackage.manifestEntryPoint,
          sourcePackage.extractedFilesReference,
          targetExtractedFilesReference,
        ),
        manifestJson: rewriteScormJsonReferences(
          sourcePackage.manifestJson,
          sourcePackage.extractedFilesReference,
          targetExtractedFilesReference,
        ),
        status: sourcePackage.status,
      });

      const syncedScos = (sourceScosByPackageId[sourcePackage.id] ?? []).flatMap((sourceSco) => {
        const targetLessonId = params.lessonMap.get(sourceSco.lessonId);

        return targetLessonId ? [{ sourceSco, targetLessonId }] : [];
      });

      await this.courseTransferGraphRepository.removeScormScosMissingFromPackage(
        targetPackageId,
        syncedScos.map(({ sourceSco }) => sourceSco.identifier),
      );

      for (const { sourceSco, targetLessonId } of syncedScos) {
        await this.courseTransferGraphRepository.upsertScormSco({
          packageId: targetPackageId,
          lessonId: targetLessonId,
          organizationIdentifier: sourceSco.organizationIdentifier,
          identifier: sourceSco.identifier,
          identifierRef: sourceSco.identifierRef,
          resourceIdentifier: sourceSco.resourceIdentifier,
          resourceType: sourceSco.resourceType,
          scormType: sourceSco.scormType,
          title: sourceSco.title,
          href: sourceSco.href,
          launchPath: rewriteScormStorageReference(
            sourceSco.launchPath,
            sourcePackage.extractedFilesReference,
            targetExtractedFilesReference,
          ),
          parameters: sourceSco.parameters,
          displayOrder: sourceSco.displayOrder,
          parentIdentifier: sourceSco.parentIdentifier,
          isVisible: sourceSco.isVisible,
          itemMetadataJson: sourceSco.itemMetadataJson,
          resourceMetadataJson: rewriteScormJsonReferences(
            sourceSco.resourceMetadataJson,
            sourcePackage.extractedFilesReference,
            targetExtractedFilesReference,
          ),
        });
      }
    }
  }
}
