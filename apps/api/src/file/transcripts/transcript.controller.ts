import { Body, Controller, Get, Param, Post, Put, UseGuards, Header } from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { BaseResponse, UUIDSchema, UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { PermissionsGuard } from "src/common/guards/permissions.guard";
import { CurrentUserType } from "src/common/types/current-user.type";

import {
  transcriptResponse,
  saveTranscriptSchema,
  type SaveTranscript,
  type TranscriptResponse,
} from "./transcript.schema";
import { TranscriptService } from "./transcript.service";

const param = { type: "param" as const, name: "resourceId", schema: UUIDSchema };
@Controller("video-transcripts")
@UseGuards(PermissionsGuard)
export class TranscriptController {
  constructor(private readonly transcriptService: TranscriptService) {}
  @Get(":resourceId")
  @Header("Cache-Control", "private, no-store")
  @RequirePermission(PERMISSIONS.FILE_UPLOAD)
  @Validate({ request: [param], response: transcriptResponse })
  async getVideoTranscriptEditor(
    @Param("resourceId") resourceId: UUIDType,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<BaseResponse<TranscriptResponse>> {
    return new BaseResponse(await this.transcriptService.read(resourceId, actor));
  }
  @Post(":resourceId")
  @RequirePermission(PERMISSIONS.FILE_UPLOAD)
  @Validate({ request: [param], response: transcriptResponse })
  async generateVideoTranscript(
    @Param("resourceId") resourceId: UUIDType,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<BaseResponse<TranscriptResponse>> {
    await this.transcriptService.generate(resourceId, actor);
    return new BaseResponse(await this.transcriptService.read(resourceId, actor));
  }
  @Put(":resourceId")
  @RequirePermission(PERMISSIONS.FILE_UPLOAD)
  @Validate({
    request: [param, { type: "body", schema: saveTranscriptSchema }],
    response: transcriptResponse,
  })
  async saveVideoTranscript(
    @Param("resourceId") resourceId: UUIDType,
    @Body() input: SaveTranscript,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<BaseResponse<TranscriptResponse>> {
    await this.transcriptService.save(resourceId, actor, input);
    return new BaseResponse(await this.transcriptService.read(resourceId, actor));
  }
}
