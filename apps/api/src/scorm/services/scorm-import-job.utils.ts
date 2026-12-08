import { SCORM_IMPORT_ACTION } from "@repo/shared";
import { match } from "ts-pattern";

import type { ScormTusUploadState } from "../scorm-tus-upload.types";
import type {
  AnyScormImportJobData,
  QueuedScormPackageFile,
  ScormImportJobData,
  ScormImportResult,
  ScormImportStatusSubject,
  ScormImportTarget,
  StreamedScormImportJobData,
} from "../scorm.types";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

export const isStreamedImportJob = (
  jobData: AnyScormImportJobData,
): jobData is StreamedScormImportJobData => "importRequest" in jobData;

export const getImportTarget = (jobData: AnyScormImportJobData): ScormImportTarget => {
  if (!isStreamedImportJob(jobData)) return jobData;

  const { importRequest } = jobData;

  return match(importRequest)
    .returnType<ScormImportTarget>()
    .with({ action: SCORM_IMPORT_ACTION.CREATE_COURSE }, ({ action, metadata }) => ({
      action,
      metadata,
      isPlaywrightTest: false,
    }))
    .with({ action: SCORM_IMPORT_ACTION.CREATE_LESSON }, ({ action, metadata }) => ({
      action,
      metadata,
    }))
    .with(
      { action: SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE },
      ({ action, lessonId, metadata }) => ({ action, lessonId, metadata }),
    )
    .exhaustive();
};

export const buildBufferedImportJobData = (params: {
  target: ScormImportTarget;
  packageId: UUIDType;
  scormPackage: QueuedScormPackageFile;
  result: ScormImportResult;
  currentUser: CurrentUserType;
}): ScormImportJobData => ({
  ...params.target,
  packageId: params.packageId,
  scormPackage: params.scormPackage,
  result: params.result,
  currentUser: params.currentUser,
});

export const buildStreamedImportJobData = (
  session: ScormTusUploadState,
  currentUser: CurrentUserType,
): StreamedScormImportJobData => ({
  packageId: session.packageId,
  scormPackage: {
    stagedFileReference: session.stagedFileReference,
    originalname: session.filename,
    mimetype: session.mimeType,
    size: session.uploadLength,
  },
  currentUser,
  importRequest: session.importRequest,
});

export const buildImportStatusSubject = (
  jobData: AnyScormImportJobData,
  result = jobData.result,
): ScormImportStatusSubject => {
  const target = getImportTarget(jobData);

  return {
    action: target.action,
    userId: jobData.currentUser.userId,
    packageId: jobData.packageId,
    language: target.metadata.language,
    result,
  };
};

export const buildImportResult = (params: {
  id: UUIDType;
  packageId: UUIDType;
  scormPackage: Pick<QueuedScormPackageFile, "originalname" | "size" | "mimetype">;
  scoCount: number;
}): ScormImportResult => ({
  id: params.id,
  packageId: params.packageId,
  fileName: params.scormPackage.originalname,
  fileSize: params.scormPackage.size,
  mimeType: params.scormPackage.mimetype,
  scoCount: params.scoCount,
});
