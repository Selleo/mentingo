import { Module } from "@nestjs/common";

import { AiModule } from "src/ai/ai.module";
import { CompetenciesModule } from "src/competencies/competencies.module";
import { McpModule } from "src/mcp/mcp.module";
import { PermissionsModule } from "src/permissions/permissions.module";

import { AssistantCreatorAccessService } from "./assistant-creator-access.service";
import { AssistantExecutionService } from "./assistant-execution.service";
import { AssistantRealtimeService } from "./assistant-realtime.service";
import { AssistantController } from "./assistant.controller";
import { AssistantGateway } from "./assistant.gateway";
import { AssistantRepository } from "./assistant.repository";
import { AssistantService } from "./assistant.service";
import { AssistantRuntimeService } from "./workflow/assistant-runtime.service";

@Module({
  imports: [CompetenciesModule, AiModule, McpModule, PermissionsModule],
  controllers: [AssistantController],
  providers: [
    AssistantRepository,
    AssistantCreatorAccessService,
    AssistantRealtimeService,
    AssistantGateway,
    AssistantExecutionService,
    AssistantRuntimeService,
    AssistantService,
  ],
  exports: [AssistantRepository, AssistantService],
})
export class AssistantModule {}
