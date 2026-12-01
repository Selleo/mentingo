import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import { BaseResponse, baseResponse, UUIDSchema, UUIDType } from "src/common";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { CurrentUserType } from "src/common/types/current-user.type";

import {
  bindPerson,
  BindPerson,
  personCandidate,
  personSearchQuery,
  personSurface,
  PersonSurface,
  selectedPerson,
} from "./ai-person-references.schema";
import { AiPersonReferencesService } from "./ai-person-references.service";

@Controller("ai/person-references")
export class AiPersonReferencesController {
  constructor(private readonly aiPersonReferencesService: AiPersonReferencesService) {}
  @Get("search")
  @Validate({
    request: [
      { type: "query", name: "surface", schema: personSurface },
      { type: "query", name: "query", schema: personSearchQuery },
    ],
    response: baseResponse(Type.Array(personCandidate)),
  })
  async searchPersonReferences(
    @Query("surface") surface: PersonSurface,
    @Query("query") query: string,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(await this.aiPersonReferencesService.search(actor, surface, query));
  }
  @Post("bind")
  @Validate({
    request: [{ type: "body", schema: bindPerson }],
    response: baseResponse(selectedPerson),
  })
  async bindPersonReference(@Body() body: BindPerson, @CurrentUser() actor: CurrentUserType) {
    return new BaseResponse(
      await this.aiPersonReferencesService.bind(actor, body.surface, body.scopeId, body.userId),
    );
  }
  @Get()
  @Validate({
    request: [
      { type: "query", name: "surface", schema: personSurface },
      { type: "query", name: "scopeId", schema: UUIDSchema },
    ],
    response: baseResponse(Type.Array(selectedPerson)),
  })
  async listPersonReferences(
    @Query("surface") surface: PersonSurface,
    @Query("scopeId") scopeId: UUIDType,
    @CurrentUser() actor: CurrentUserType,
  ) {
    return new BaseResponse(await this.aiPersonReferencesService.list(actor, surface, scopeId));
  }
}
