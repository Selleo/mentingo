import { randomUUID } from "node:crypto";

import { Injectable } from "@nestjs/common";
import {
  ENTITY_TYPES,
  LESSON_TYPES,
  MASTER_COURSE_ENTITY_TYPES,
  RESOURCE_VISIBILITY,
} from "@repo/shared";
import { differenceBy } from "lodash";

import { CourseTransferVideoMetadataRequestedEvent } from "src/course-transfer/events/course-transfer-video-metadata-requested.event";
import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import { getExternalResourceReferences } from "src/course-transfer/utils/course-transfer-graph.utils";
import {
  getLessonResourceIdMap,
  getResourceRelationKey,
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
  CourseTransferResourceCollection,
  DuplicateResourcesParams,
  LinkSourceResourcesParams,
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
    const externalReferences = getExternalResourceReferences(params.resourceCollection);
    const resourceBySourceId = groupReferencesBySourceResourceId(externalReferences);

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

    await this.linkTargetResourcesToEntities({
      ...params,
      externalReferences,
      targetResourceIds,
      linksCourseResources: true,
    });
  }

  /**
   * Deletes mirrored resources the source no longer uses. One that an earlier version of the
   * receiving course still links to stays, with its mapping, until nothing uses it.
   */
  async deleteUnusedMirroredResources(
    entityMapScope: CourseTransferEntityMapScope,
    resourceCollection: CourseTransferResourceCollection,
    transaction: DatabasePg,
  ) {
    const resourceBySourceId = groupReferencesBySourceResourceId(
      getExternalResourceReferences(resourceCollection),
    );
    const mappings = await this.courseTransferGraphRepository.getMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.RESOURCE,
      transaction,
    );
    const removedMappings = mappings.filter(
      ({ sourceEntityId }) => !resourceBySourceId.has(sourceEntityId),
    );
    const resourceIdsInUse = new Set(
      await this.courseTransferGraphRepository.findResourceIdsInUse(
        removedMappings.map(({ targetEntityId }) => targetEntityId),
      ),
    );
    const unusedMappings = removedMappings.filter(
      ({ targetEntityId }) => !resourceIdsInUse.has(targetEntityId),
    );

    await this.courseTransferGraphRepository.deleteResourcesByIds(
      unusedMappings.map(({ targetEntityId }) => targetEntityId),
    );
    await this.courseTransferGraphRepository.deleteMappingsByIds(
      entityMapScope,
      unusedMappings.map(({ id }) => id),
      transaction,
    );
  }

  async duplicateResources(params: DuplicateResourcesParams) {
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

    await this.linkTargetResourcesToEntities({
      ...params,
      externalReferences,
      targetResourceIds,
      linksCourseResources: true,
    });

    return targetResourceIds;
  }

  /**
   * Links a draft's lessons and questions to the same resources as the version it copies, so a
   * resource keeps one ID across versions. The course's own resources, such as its trailer, belong
   * to every version and are already linked.
   */
  async linkSourceResources(params: LinkSourceResourcesParams) {
    const externalReferences = getExternalResourceReferences(params.resourceCollection).filter(
      ({ source }) => source.entityType !== ENTITY_TYPES.COURSE,
    );
    const targetResourceIds = new Map(
      externalReferences.map(({ source }) => [source.resourceId, source.resourceId]),
    );

    await this.linkTargetResourcesToEntities({
      ...params,
      externalReferences,
      targetResourceIds,
      linksCourseResources: false,
    });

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

  /**
   * Makes the copied course, lessons and questions link to exactly the resources their sources
   * do. Links that stay keep their ID, because learners' video and audio progress belongs to it.
   */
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

    const existingRelations = await this.findTargetResourceRelations(params);

    await this.courseTransferGraphRepository.deleteResourceRelationsByIds(
      differenceBy(existingRelations, relations, getResourceRelationKey).map(({ id }) => id),
    );
    await this.courseTransferGraphRepository.createResourceRelations(
      differenceBy(relations, existingRelations, getResourceRelationKey),
    );
  }

  private async findTargetResourceRelations({
    lessonMap,
    questionMap,
    targetCourseId,
    linksCourseResources,
  }: LinkTargetResourcesToEntitiesParams) {
    const courseRelations = linksCourseResources
      ? await this.courseTransferGraphRepository.findResourceRelationsOfEntities(
          ENTITY_TYPES.COURSE,
          [targetCourseId],
        )
      : [];
    const lessonRelations =
      await this.courseTransferGraphRepository.findResourceRelationsOfEntities(
        ENTITY_TYPES.LESSON,
        [...lessonMap.values()],
      );
    const questionRelations =
      await this.courseTransferGraphRepository.findResourceRelationsOfEntities(
        ENTITY_TYPES.ASSESSMENT_QUESTION,
        [...questionMap.values()],
      );

    return [...courseRelations, ...lessonRelations, ...questionRelations];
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
}
