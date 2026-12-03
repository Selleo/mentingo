import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes } from "@nestjs/swagger";
import { MAX_COURSE_AUTHORING_SOURCE_SIZE_BYTES } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import { BaseResponse, baseResponse, UUIDSchema } from "src/common";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { CurrentUserType } from "src/common/types/current-user.type";

import {
  domainSchema,
  sessionHistorySchema,
  openSchema,
  snapshotSchema,
  eventPageSchema,
  commandSchema,
  previewSchema,
  previewResultSchema,
  applySchema,
  applyResultSchema,
  sourceSchema,
  type CreatorCommand,
  type CreatorDomain,
  type CreatorOpen,
  type CreatorSelection,
  type CreatorApply,
  type CreatorReadSnapshot,
} from "./live-creators.schema";
import { LiveCreatorsService } from "./live-creators.service";

const domainParam = { type: "param" as const, name: "domain", schema: domainSchema };
const params = [domainParam, { type: "param" as const, name: "sessionId", schema: UUIDSchema }];
const sourceParams = [...params, { type: "param" as const, name: "sourceId", schema: UUIDSchema }];
@Controller("live-creators/:domain/sessions")
export class LiveCreatorsController {
  constructor(private readonly creators: LiveCreatorsService) {}

  @Get()
  @Validate({
    request: [
      domainParam,
      { type: "query", name: "search", schema: Type.Optional(Type.String({ maxLength: 200 })) },
      { type: "query", name: "offset", schema: Type.Optional(Type.Integer({ minimum: 0 })) },
    ],
    response: baseResponse(sessionHistorySchema),
  })
  async listCreatorSessions(
    @Param("domain") domain: CreatorDomain,
    @Query("search") search: string | undefined,
    @Query("offset") offset: number | undefined,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(await this.creators.history(domain, actor, search ?? "", offset ?? 0));
  }

  @Post()
  @Validate({
    request: [domainParam, { type: "body", schema: openSchema }],
    response: baseResponse(snapshotSchema),
  })
  async openCreatorSession(
    @Param("domain") domain: CreatorDomain,
    @Body() input: CreatorOpen,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<BaseResponse<CreatorReadSnapshot>> {
    return new BaseResponse(await this.creators.open(domain, input, actor));
  }

  @Get(":sessionId")
  @Validate({ request: params, response: baseResponse(snapshotSchema) })
  async getCreatorSession(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<BaseResponse<CreatorReadSnapshot>> {
    return new BaseResponse(await this.creators.get(domain, id, actor));
  }

  @Get(":sessionId/events")
  @Validate({
    request: [
      ...params,
      { type: "query", name: "afterSequence", schema: Type.Optional(Type.Integer({ minimum: 0 })) },
    ],
    response: baseResponse(eventPageSchema),
  })
  async getCreatorEvents(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @Query("afterSequence") afterSequence: number | undefined,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(
      await this.creators.call(domain, id, actor, (client) =>
        client.events(id, actor.userId, afterSequence ?? 0),
      ),
    );
  }

  @Post(":sessionId/commands")
  @Validate({
    request: [...params, { type: "body", schema: commandSchema }],
    response: baseResponse(snapshotSchema),
  })
  async sendCreatorCommand(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @Body() input: CreatorCommand,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<BaseResponse<CreatorReadSnapshot>> {
    return new BaseResponse(await this.creators.command(domain, id, actor, input));
  }

  @Post(":sessionId/preview")
  @Validate({
    request: [...params, { type: "body", schema: previewSchema }],
    response: baseResponse(previewResultSchema),
  })
  async previewCreatorChanges(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @Body() input: CreatorSelection,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(await this.creators.review(domain, id, actor, input));
  }

  @Post(":sessionId/apply")
  @Validate({
    request: [...params, { type: "body", schema: applySchema }],
    response: baseResponse(applyResultSchema),
  })
  async applyCreatorChanges(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @Body() input: CreatorApply,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(
      await this.creators.review(
        domain,
        id,
        actor,
        {
          expectedRevision: input.expectedRevision,
          ...(input.operationIds ? { operationIds: input.operationIds } : {}),
        },
        input,
      ),
    );
  }

  @Post(":sessionId/sources")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { files: 1, fileSize: MAX_COURSE_AUTHORING_SOURCE_SIZE_BYTES },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        sourceId: { type: "string", format: "uuid" },
        file: { type: "string", format: "binary" },
      },
      required: ["sourceId", "file"],
    },
  })
  @Validate({ request: params, response: baseResponse(sourceSchema) })
  async uploadCreatorSource(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @Body("sourceId", new ParseUUIDPipe()) sourceId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: CurrentUserType,
  ) {
    if (!file?.size) throw new BadRequestException("files.toast.invalidData");
    return new BaseResponse(
      await this.creators.changeSources(domain, id, actor, (client) =>
        client.uploadSource(
          id,
          actor.userId,
          sourceId,
          new File([file.buffer], file.originalname, { type: file.mimetype }),
        ),
      ),
    );
  }

  @Get(":sessionId/sources")
  @Validate({
    request: params,
    response: baseResponse(Type.Object({ sources: Type.Array(sourceSchema) })),
  })
  async listCreatorSources(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(
      await this.creators.call(domain, id, actor, (client) => client.sources(id, actor.userId)),
    );
  }

  @Put(":sessionId/sources/:sourceId/mapping")
  @Validate({
    request: [
      ...sourceParams,
      {
        type: "body",
        schema: Type.Object({ mapping: Type.String({ minLength: 1, maxLength: 32000 }) }),
      },
    ],
    response: baseResponse(sourceSchema),
  })
  async mapCreatorSource(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @Param("sourceId") sourceId: string,
    @Body() body: { mapping: string },
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(
      await this.creators.changeSources(domain, id, actor, (client) =>
        client.mapSource(id, sourceId, actor.userId, body.mapping),
      ),
    );
  }

  @Delete(":sessionId/sources/:sourceId")
  @Validate({ request: sourceParams, response: baseResponse(Type.Object({ id: UUIDSchema })) })
  async removeCreatorSource(
    @Param("domain") domain: CreatorDomain,
    @Param("sessionId") id: string,
    @Param("sourceId") sourceId: string,
    @CurrentUser() actor: CurrentUserType,
  ) {
    await this.creators.changeSources(domain, id, actor, (client) =>
      client.removeSource(id, sourceId, actor.userId),
    );
    return new BaseResponse({ id: sourceId });
  }
}
