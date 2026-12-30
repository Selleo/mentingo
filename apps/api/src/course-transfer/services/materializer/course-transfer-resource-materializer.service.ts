import { randomUUID } from "node:crypto";

import { Injectable } from "@nestjs/common";
import { LESSON_TYPES, MASTER_COURSE_ENTITY_TYPES, RESOURCE_VISIBILITY } from "@repo/shared";

import { CourseTransferVideoMetadataRequestedEvent } from "src/course-transfer/events/course-transfer-video-metadata-requested.event";
import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import { getExternalResourceReferences } from "src/course-transfer/utils/course-transfer-graph.utils";
import {
  getLessonResourceIdMap,
  getTargetResourceEntityId,
  groupReferencesBySourceResourceId,
  rewriteLocalizedRichTextResourceIds,
} from "src/course-transfer/utils/course-transfer-materializer.utils";
import { mergeResourceMetadataPreservingDuration } from "src/courses/master-course/master-course-resource.utils";
import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { getBunnyVideoId } from "src/file/video-metadata.utils";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { normalizeJsonb, toJsonbBuildObject, toNullableJsonbBuildObject } from "src/utils/jsonb";

import type { DatabasePg, UUIDType } from "src/common";
import type { CourseTransferEntityMapScope } from "src/course-transfer/course-transfer.types";
import type {
  CourseTransferExternalResourceReference,
  DuplicateResourcesParams,
  LinkTargetResourcesToEntitiesParams,
  ResourceInsert,
  ResourceJsonbInsert,
  SyncLessonResourceReferencesParams,
  SyncResourcesParams,
  WithId,
} from "src/course-transfer/types/course-transfer-graph.types";

/** Copies resource library entries a course links to and repoints lesson content at the copies. */
@Injectable()
export class CourseTransferResourceMaterializerService {
  constructor(
    private readonly courseTransferGraphRepository: CourseTransferGraphRepository,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async syncResources(params: SyncResourcesParams, transaction: DatabasePg) {
    await this.removeTargetResourceRelations(params);

    const externalReferences = getExternalResourceReferences(params.resourceCollection);
    const resourceBySourceId = groupReferencesBySourceResourceId(externalReferences);

    await this.cleanupMissingResourceMappings(
      params.entityMapScope,
      Array.from(resourceBySourceId.keys()),
      transaction,
    );

    const targetResourceIds = new Map<UUIDType, UUIDType>();

    for (const [sourceResourceId, resourceReference] of resourceBySourceId) {
      const targetResourceId = await this.saveSyncedTargetResource(
        params,
        sourceResourceId,
        resourceReference,
        transaction,
      );

      await this.requestVideoDurationDiscovery(
        resourceReference.target.reference ?? resourceReference.source.reference,
        targetResourceId,
        params.targetTenantId,
        transaction,
      );

      targetResourceIds.set(sourceResourceId, targetResourceId);
    }

    await this.linkTargetResourcesToEntities({ ...params, externalReferences, targetResourceIds });
  }

  async duplicateResources(params: DuplicateResourcesParams) {
    await this.removeTargetResourceRelations(params);

    const externalReferences = getExternalResourceReferences(params.resourceCollection);
    const resourceBySourceId = groupReferencesBySourceResourceId(externalReferences);
    const targetResourceIds = new Map<UUIDType, UUIDType>();
    const createdResources: WithId<ResourceInsert>[] = [];

    for (const [sourceResourceId, resourceReference] of resourceBySourceId) {
      const sourceResource = resourceReference.source.resource;
      const reference = resourceReference.target.reference ?? resourceReference.source.reference;
      const resourceValues = {
        uploadedBy: params.targetAuthorId,
        visibility: sourceResource.visibility,
        archived: false,
      };
      const uploadedResourceId = params.uploadedResourceIdsByFileKey?.get(reference);
      const targetResourceId = uploadedResourceId ?? randomUUID();

      if (uploadedResourceId) {
        await this.courseTransferGraphRepository.updateResource(uploadedResourceId, {
          ...resourceValues,
          title: toJsonbBuildObject(sourceResource.title),
          description: toJsonbBuildObject(sourceResource.description),
        });
      } else {
        createdResources.push({
          ...resourceValues,
          id: targetResourceId,
          title: normalizeJsonb(sourceResource.title, {}),
          description: normalizeJsonb(sourceResource.description, {}),
          reference,
          contentType: sourceResource.contentType,
          metadata: normalizeJsonb(sourceResource.metadata, {}),
        });
      }

      targetResourceIds.set(sourceResourceId, targetResourceId);
    }

    await this.courseTransferGraphRepository.createResources(createdResources);
    for (const [sourceResourceId, targetResourceId] of targetResourceIds) {
      const resourceReference = resourceBySourceId.get(sourceResourceId);
      if (!resourceReference) continue;

      await this.requestVideoDurationDiscovery(
        resourceReference.target.reference ?? resourceReference.source.reference,
        targetResourceId,
        params.targetTenantId,
      );
    }

    await this.linkTargetResourcesToEntities({ ...params, externalReferences, targetResourceIds });

    return targetResourceIds;
  }

  /** Rewrites resource links in content lesson descriptions to the copied resources on the target tenant. */
  async syncLessonResourceReferences(params: SyncLessonResourceReferencesParams) {
    const descriptions = params.sourceSnapshot.lessons.flatMap((sourceLesson) => {
      if (sourceLesson.type !== LESSON_TYPES.CONTENT) return [];

      const mappedLessonId = params.lessonMap.get(sourceLesson.id);
      if (!mappedLessonId) return [];

      const resourceIdMap = getLessonResourceIdMap(sourceLesson.id, params.resourceCollection);
      if (!resourceIdMap.size) return [];

      const description = rewriteLocalizedRichTextResourceIds(
        sourceLesson.description,
        resourceIdMap,
        params.targetTenantHost,
      );

      return [{ lessonId: mappedLessonId, description: toNullableJsonbBuildObject(description) }];
    });

    await this.courseTransferGraphRepository.updateTargetLessonDescriptions(descriptions);
  }

  private async removeTargetResourceRelations(
    params: Pick<SyncResourcesParams, "lessonMap" | "questionMap" | "targetCourseId">,
  ) {
    await this.courseTransferGraphRepository.removeLessonResourceRelations(
      Array.from(params.lessonMap.values()),
    );
    await this.courseTransferGraphRepository.removeQuestionResourceRelations(
      Array.from(params.questionMap.values()),
    );
    await this.courseTransferGraphRepository.removeCourseResourceRelations(params.targetCourseId);
  }

  /** Creates, updates or adopts the destination copy of a source resource and keeps its mapping. */
  private async saveSyncedTargetResource(
    params: SyncResourcesParams,
    sourceResourceId: UUIDType,
    resourceReference: CourseTransferExternalResourceReference,
    transaction: DatabasePg,
  ): Promise<UUIDType> {
    const sourceResource = resourceReference.source.resource;
    const existingTargetResourceId =
      await this.courseTransferGraphRepository.getMappedTargetEntityId(
        params.entityMapScope,
        MASTER_COURSE_ENTITY_TYPES.RESOURCE,
        sourceResourceId,
        transaction,
      );
    const existingTargetResource = existingTargetResourceId
      ? await this.courseTransferGraphRepository.getResourceById(existingTargetResourceId)
      : undefined;
    const resourceValues = {
      title: toJsonbBuildObject(sourceResource.title),
      description: toJsonbBuildObject(sourceResource.description),
      reference: resourceReference.target.reference ?? resourceReference.source.reference,
      contentType: sourceResource.contentType,
      metadata: toJsonbBuildObject(
        mergeResourceMetadataPreservingDuration(
          sourceResource.metadata,
          existingTargetResource?.metadata,
        ),
      ),
      uploadedBy: params.targetAuthorId,
      visibility: RESOURCE_VISIBILITY.HIDDEN,
      archived: false,
    };
    const uploadedResourceId = params.uploadedResourceIdsByFileKey?.get(resourceValues.reference);

    if (uploadedResourceId) {
      const adoptedResourceId = await this.adoptUploadedResource(
        uploadedResourceId,
        existingTargetResourceId,
        resourceValues,
      );
      if (!existingTargetResourceId) {
        await this.courseTransferGraphRepository.upsertMap(
          params.entityMapScope,
          MASTER_COURSE_ENTITY_TYPES.RESOURCE,
          sourceResourceId,
          adoptedResourceId,
          transaction,
        );
      }
      return adoptedResourceId;
    }

    if (existingTargetResourceId) {
      await this.courseTransferGraphRepository.updateResource(
        existingTargetResourceId,
        resourceValues,
      );
      return existingTargetResourceId;
    }

    const createdResourceId =
      await this.courseTransferGraphRepository.createResource(resourceValues);
    await this.courseTransferGraphRepository.upsertMap(
      params.entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.RESOURCE,
      sourceResourceId,
      createdResourceId,
      transaction,
    );
    return createdResourceId;
  }

  /**
   * An archive import stores each file as its own resource before mirroring. A resource mirrored
   * by an earlier import takes over the new file, keeping its ID, and the staged one is removed.
   */
  private async adoptUploadedResource(
    uploadedResourceId: UUIDType,
    existingTargetResourceId: UUIDType | undefined,
    resourceValues: ResourceJsonbInsert,
  ): Promise<UUIDType> {
    const uploadedResource =
      await this.courseTransferGraphRepository.getResourceById(uploadedResourceId);
    const values = {
      ...resourceValues,
      contentType: uploadedResource?.contentType ?? resourceValues.contentType,
      metadata: uploadedResource
        ? toJsonbBuildObject(uploadedResource.metadata)
        : resourceValues.metadata,
    };

    if (!existingTargetResourceId || existingTargetResourceId === uploadedResourceId) {
      await this.courseTransferGraphRepository.updateResource(uploadedResourceId, values);
      return uploadedResourceId;
    }

    await this.courseTransferGraphRepository.updateResource(existingTargetResourceId, values);
    await this.courseTransferGraphRepository.deleteResourcesByIds([uploadedResourceId]);
    return existingTargetResourceId;
  }

  /** Relates each copied resource to the copied course, lesson or question that links to it. */
  private async linkTargetResourcesToEntities(params: LinkTargetResourcesToEntitiesParams) {
    const relations = params.externalReferences.flatMap((resourceReference) => {
      const targetResourceId = params.targetResourceIds.get(resourceReference.source.resourceId);
      const targetEntityId = getTargetResourceEntityId(resourceReference, params);

      if (!targetResourceId || !targetEntityId) return [];

      resourceReference.target.resourceId = targetResourceId;
      resourceReference.target.entityId = targetEntityId;

      return [
        {
          resourceId: targetResourceId,
          entityId: targetEntityId,
          entityType: resourceReference.source.entityType,
          relationshipType:
            resourceReference.source.relationshipType || RESOURCE_RELATIONSHIP_TYPES.TRAILER,
        },
      ];
    });

    await this.courseTransferGraphRepository.createResourceRelations(relations);
  }

  /** Asks for video duration discovery once the transferred resource has committed. */
  private async requestVideoDurationDiscovery(
    reference: string,
    resourceId: UUIDType,
    tenantId: UUIDType,
    transaction?: DatabasePg,
  ): Promise<void> {
    if (!getBunnyVideoId(reference)) return;

    await this.outboxPublisher.publish(
      new CourseTransferVideoMetadataRequestedEvent({ tenantId, resourceId, fileKey: reference }),
      transaction,
    );
  }

  private async cleanupMissingResourceMappings(
    entityMapScope: CourseTransferEntityMapScope,
    sourceResourceIds: UUIDType[],
    transaction: DatabasePg,
  ) {
    const mappings = await this.courseTransferGraphRepository.getMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.RESOURCE,
      transaction,
    );

    const toDelete = mappings.filter(
      (mapping) => !sourceResourceIds.includes(mapping.sourceEntityId),
    );
    if (!toDelete.length) return;

    await this.courseTransferGraphRepository.deleteResourcesByIds(
      toDelete.map((mapping) => mapping.targetEntityId),
    );
    await this.courseTransferGraphRepository.deleteMappingsByIds(
      entityMapScope,
      toDelete.map((mapping) => mapping.id),
      transaction,
    );
  }
}
