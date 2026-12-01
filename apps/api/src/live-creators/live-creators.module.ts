import { Module } from "@nestjs/common";

import { AssistantModule } from "src/assistant/assistant.module";
import { AutomationModule } from "src/automations/automation.module";
import { CompetenciesModule } from "src/competencies/competencies.module";
import { EmailTemplateModule } from "src/email-templates/email-template.module";
import { LocalizationModule } from "src/localization/localization.module";
import { LumaModule } from "src/luma/luma.module";
import { PermissionsModule } from "src/permissions/permissions.module";

import { AutomationCreatorService } from "./automation-creator.service";
import { CompetenciesCreatorService } from "./competencies-creator.service";
import { LiveCreatorsController } from "./live-creators.controller";
import { LiveCreatorsRepository } from "./live-creators.repository";
import { LiveCreatorsService } from "./live-creators.service";

@Module({
  imports: [
    LocalizationModule,
    PermissionsModule,
    AssistantModule,
    AutomationModule,
    CompetenciesModule,
    EmailTemplateModule,
    LumaModule,
  ],
  controllers: [LiveCreatorsController],
  providers: [
    LiveCreatorsRepository,
    LiveCreatorsService,
    AutomationCreatorService,
    CompetenciesCreatorService,
  ],
})
export class LiveCreatorsModule {}
