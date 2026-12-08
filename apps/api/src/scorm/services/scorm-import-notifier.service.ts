import { Injectable } from "@nestjs/common";
import { SCORM_IMPORT_ACTION, SCORM_IMPORT_SOCKET, SCORM_PACKAGE_STATUS } from "@repo/shared";
import { match } from "ts-pattern";

import { WsGateway } from "src/websocket";

import type { ScormImportStatusSubject } from "../scorm.types";
import type { ScormPackageStatus } from "@repo/shared";

@Injectable()
export class ScormImportNotifierService {
  constructor(private readonly wsGateway: WsGateway) {}

  publishStatus(subject: ScormImportStatusSubject, status: ScormPackageStatus) {
    this.wsGateway.emitToUser(subject.userId, SCORM_IMPORT_SOCKET.EVENTS.STATUS_CHANGED, {
      action: subject.action,
      status,
      ...this.getImportedEntityIds(subject),
      packageId: subject.packageId,
      language: subject.language,
      messageKey: this.getMessageKey(subject.action, status),
    });
  }

  private getImportedEntityIds({ action, result }: ScormImportStatusSubject) {
    return match(action)
      .with(SCORM_IMPORT_ACTION.CREATE_COURSE, () => ({
        courseId: result?.id,
        lessonId: undefined,
      }))
      .with(SCORM_IMPORT_ACTION.CREATE_LESSON, SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE, () => ({
        courseId: undefined,
        lessonId: result?.id,
      }))
      .exhaustive();
  }

  private getMessageKey(action: ScormImportStatusSubject["action"], status: ScormPackageStatus) {
    return match(status)
      .with(SCORM_PACKAGE_STATUS.PROCESSING, () => SCORM_IMPORT_SOCKET.MESSAGE_KEYS.PROCESSING)
      .with(SCORM_PACKAGE_STATUS.READY, () => SCORM_IMPORT_SOCKET.MESSAGE_KEYS.READY)
      .with(SCORM_PACKAGE_STATUS.FAILED, () => this.getFailureMessageKey(action))
      .exhaustive();
  }

  private getFailureMessageKey(action: ScormImportStatusSubject["action"]) {
    return match(action)
      .with(SCORM_IMPORT_ACTION.CREATE_COURSE, () => SCORM_IMPORT_SOCKET.MESSAGE_KEYS.FAILED_COURSE)
      .with(
        SCORM_IMPORT_ACTION.CREATE_LESSON,
        SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE,
        () => SCORM_IMPORT_SOCKET.MESSAGE_KEYS.FAILED_LESSON,
      )
      .exhaustive();
  }
}
