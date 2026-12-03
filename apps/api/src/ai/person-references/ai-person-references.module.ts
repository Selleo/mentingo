import { Global, Module } from "@nestjs/common";

import { CompetenciesModule } from "src/competencies/competencies.module";

import { AiPersonReferencesController } from "./ai-person-references.controller";
import { AiPersonReferencesService } from "./ai-person-references.service";

@Global()
@Module({
  imports: [CompetenciesModule],
  controllers: [AiPersonReferencesController],
  providers: [AiPersonReferencesService],
  exports: [AiPersonReferencesService],
})
export class AiPersonReferencesModule {}
