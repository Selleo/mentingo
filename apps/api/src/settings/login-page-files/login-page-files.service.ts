import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ENTITY_TYPES, MAX_LOGIN_PAGE_DOCUMENTS } from "@repo/shared";

import { RESOURCE_CATEGORIES, RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { FileService } from "src/file/file.service";
import { FILE_DELIVERY_TYPE } from "src/file/types/file-delivery.type";
import { streamFileToResponse } from "src/file/utils/streamFileToResponse";

import { GLOBAL_SETTINGS_NOT_FOUND_MESSAGE } from "../constants/settings.constants";

import { LoginPageFilesRepository } from "./login-page-files.repository";

import type {
  LoginPageResourceResponseBody,
  UploadFilesToLoginPageBody,
} from "../schemas/settings.schema";
import type { Request, Response } from "express";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

const LOGIN_PAGE_FILE_NOT_FOUND_MESSAGE = "loginFilesUpload.toast.resourceNotFound";

@Injectable()
export class LoginPageFilesService {
  constructor(
    private readonly loginPageFilesRepository: LoginPageFilesRepository,
    private readonly fileService: FileService,
  ) {}

  async getLoginPageFiles(): Promise<LoginPageResourceResponseBody> {
    const { resourceIds } = await this.getLoginPageFileIds();

    if (!resourceIds.length) return { resources: [] };

    const loginPageResources =
      await this.loginPageFilesRepository.findResourcesWithTitles(resourceIds);

    return {
      resources: await Promise.all(
        loginPageResources.map(async (loginPageResource) => ({
          id: loginPageResource.id,
          name: loginPageResource.title,
          resourceUrl: await this.fileService.getFileUrl(loginPageResource.reference),
        })),
      ),
    };
  }

  async uploadLoginPageFile(
    uploadedData: UploadFilesToLoginPageBody,
    file: Express.Multer.File,
    currentUser: CurrentUserType,
  ) {
    const loginPageFiles = await this.getLoginPageFileIds();

    if (loginPageFiles.resourceIds.length >= MAX_LOGIN_PAGE_DOCUMENTS) {
      throw new BadRequestException({
        message: "loginFilesUpload.toast.maxResourceCount",
        count: MAX_LOGIN_PAGE_DOCUMENTS,
      });
    }

    await this.loginPageFilesRepository.runInTransaction(async (transaction) => {
      const { resourceId } = await this.fileService.uploadResource({
        file,
        folder: "login_page_files",
        resource: RESOURCE_CATEGORIES.GLOBAL_SETTINGS,
        entityId: loginPageFiles.id,
        entityType: ENTITY_TYPES.GLOBAL_SETTINGS,
        relationshipType: RESOURCE_RELATIONSHIP_TYPES.ATTACHMENT,
        title: { en: uploadedData.name },
        description: {},
        currentUser,
      });

      await this.loginPageFilesRepository.addLoginPageFileId(resourceId, transaction);
    });
  }

  async streamLoginPageFile(resourceId: UUIDType, request: Request, response: Response) {
    const { resourceIds } = await this.getLoginPageFileIds();

    if (!resourceIds.includes(resourceId)) {
      throw new NotFoundException(LOGIN_PAGE_FILE_NOT_FOUND_MESSAGE);
    }

    const reference = await this.loginPageFilesRepository.findResourceReference(resourceId);

    if (!reference) throw new NotFoundException(LOGIN_PAGE_FILE_NOT_FOUND_MESSAGE);

    const file = await this.fileService.getFileDelivery(reference, request.headers.range);

    if (file.type === FILE_DELIVERY_TYPE.REDIRECT) {
      response.redirect(file.url);
      return;
    }

    streamFileToResponse(response, file);
  }

  async deleteLoginPageFile(resourceId: UUIDType) {
    await this.loginPageFilesRepository.runInTransaction(async (transaction) => {
      const resourceLink = await this.loginPageFilesRepository.findResourceLink(
        resourceId,
        transaction,
      );

      if (!resourceLink) throw new BadRequestException(LOGIN_PAGE_FILE_NOT_FOUND_MESSAGE);

      await this.loginPageFilesRepository.deleteResourceLinks(resourceId, transaction);
      await this.loginPageFilesRepository.removeLoginPageFileId(resourceId, transaction);
    });
  }

  private async getLoginPageFileIds() {
    const loginPageFiles = await this.loginPageFilesRepository.findLoginPageFileIds();

    if (!loginPageFiles) throw new NotFoundException(GLOBAL_SETTINGS_NOT_FOUND_MESSAGE);

    return loginPageFiles;
  }
}
