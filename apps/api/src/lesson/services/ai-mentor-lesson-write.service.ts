import { BadRequestException, Injectable } from "@nestjs/common";

import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { AiJudgeConfigurationService } from "../ai-judge-configuration/ai-judge-configuration.service";
import { AiMentorConfigurationService } from "../ai-mentor-configuration/services/ai-mentor-configuration.service";

import { AdminLessonService } from "./adminLesson.service";

import type { UpdateAiMentorLessonBody } from "../lesson.schema";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class AiMentorLessonWriteService {
  constructor(
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly adminLessonService: AdminLessonService,
    private readonly aiMentorConfigurationService: AiMentorConfigurationService,
    private readonly aiJudgeConfigurationService: AiJudgeConfigurationService,
    private readonly localizationService: LocalizationService,
  ) {}

  async update(id: UUIDType, input: UpdateAiMentorLessonBody, user: CurrentUserType) {
    const { configuration, translation, ...lesson } = input;
    if (!configuration && !translation)
      return this.adminLessonService.updateAiMentorLesson(id, lesson, user);

    // The title, scenario and assessment must succeed together. The nested
    // lesson write takes the version and revision locks for the transaction.
    return this.tenantDbRunnerService.transaction(async () => {
      await this.adminLessonService.updateAiMentorLesson(id, lesson, user);
      const { language } = await this.localizationService.getBaseLanguage(ENTITY_TYPE.LESSON, id);
      if (
        (configuration && language !== lesson.language) ||
        (translation && language === lesson.language)
      )
        throw new BadRequestException("adminCourseView.toast.languageNotSupported");

      if (configuration?.mentor)
        await this.aiMentorConfigurationService.replaceConfiguration(
          id,
          configuration.mentor,
          user,
        );
      if (configuration?.judge)
        await this.aiJudgeConfigurationService.replaceConfiguration(id, configuration.judge, user);
      if (translation?.mentor)
        await this.aiMentorConfigurationService.updateTranslations(
          id,
          lesson.language,
          translation.mentor,
          user,
        );
      if (translation?.judge)
        await this.aiJudgeConfigurationService.updateTranslations(
          id,
          lesson.language,
          translation.judge,
          user,
        );
      return id;
    });
  }
}
