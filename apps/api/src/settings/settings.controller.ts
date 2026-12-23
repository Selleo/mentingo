import {
  ServiceUnavailableException,
  Controller,
  Inject,
  Get,
  Body,
  Patch,
  HttpStatus,
  UseGuards,
  Put,
  UseInterceptors,
  UploadedFile,
  Param,
  Delete,
  Req,
  Res,
  Query,
  Header,
  Post,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes } from "@nestjs/swagger";
import {
  ALLOWED_ARTICLES_SETTINGS,
  ALLOWED_NEWS_SETTINGS,
  ALLOWED_QA_SETTINGS,
  ALLOWED_LESSON_IMAGE_FILE_TYPES,
  PERMISSIONS,
  type AllowedArticlesSettings,
  type AllowedNewsSettings,
  type AllowedQASettings,
  SupportedLanguages,
  ALLOWED_PDF_FILE_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
  requireDefined,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Request, Response } from "express";
import { Validate } from "nestjs-typebox";

import { UUIDType, baseResponse, BaseResponse, UUIDSchema } from "src/common";
import { AllowPasswordChangeRequired } from "src/common/decorators/allow-password-change-required.decorator";
import { Public } from "src/common/decorators/public.decorator";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { DisallowInSupportModeGuard } from "src/common/guards/disallow-support-mode.guard";
import { CurrentUserType } from "src/common/types/current-user.type";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import { FileGuard } from "src/file/guards/file.guard";
import { getBaseFileTypePipe } from "src/file/utils/baseFileTypePipe";
import { buildFileTypeRegex } from "src/file/utils/fileTypeRegex";
import { InstallationSigningService } from "src/integration/installation-signing.service";
import { assertPlatformAssetUploadGrant } from "src/mcp/mcp-upload-grant.assertions";
import { McpRequest } from "src/mcp/mcp.types";
import { REDIS_CLIENT } from "src/redis/redis.tokens";
import { RedisClient } from "src/redis/redis.types";

import { SETTINGS_IMAGE_ASSET } from "./constants/settings-image.constants";
import { CompanyInformaitonJSONSchema } from "./schemas/company-information.schema";
import { loginBackgroundResponseSchema } from "./schemas/login-background.schema";
import { platformLogoResponseSchema } from "./schemas/platform-logo.schema";
import { platformSimpleLogoResponseSchema } from "./schemas/platform-simple-logo.schema";
import { pwaManifestSchema, type PwaManifest } from "./schemas/pwa-manifest.schema";
import {
  localizedRegistrationFormResponseSchema,
  registrationFormResponseSchema,
  updateRegistrationFormSchema,
  type RegistrationFormResponse,
  type UpdateRegistrationFormBody,
} from "./schemas/registration-form.schema";
import {
  publicAdminSettingsSchema as adminSettingsJSONContentSchema,
  companyInformationJSONSchema,
  dashboardSettingsResponseSchema,
  globalSettingsJSONSchema,
  loginPageResourceResponseSchema,
  publicUserSettingsSchema as settingsJSONContentSchema,
  UploadFilesToLoginPageBody,
  publicUserSettingsSchema as userSettingsJSONContentSchema,
  toPublicUserSettings,
} from "./schemas/settings.schema";
import {
  UpdateDefaultCourseCurrencyBody,
  updateDefaultCourseCurrencySchema,
  updateGlobalColorSchema,
  UpdateGlobalColorSchemaBody,
  UpdateMFAEnforcedRolesRequest,
  updateMFAEnforcedRolesSchema,
  UpdateSettingsBody,
  updateSettingsBodySchema,
  UpdateNotificationPreferencesBody,
  updateNotificationPreferencesBodySchema,
  updateConfigWarningDismissedSchema,
  UpdateConfigWarningDismissedBody,
  updateAgeLimitSchema,
  UpdateAgeLimitBody,
  updateLiveTrainingMaxParallelSessionsSchema,
  UpdateLiveTrainingMaxParallelSessionsBody,
  updateFeaturedCourseSchema,
  UpdateFeaturedCourseBody,
  updateLeaderboardSettingsSchema,
  UpdateLeaderboardSettingsBody,
  updateDashboardSettingsBodySchema,
  resetDashboardSettingsBodySchema,
  UpdateDashboardSettingsBody,
  ResetDashboardSettingsBody,
} from "./schemas/update-settings.schema";
import {
  voiceUsageSchema,
  voiceTimeRequestSchema,
  type VoiceTimeRequest,
  type VoiceUsage,
} from "./schemas/voice-usage.schema";
import { SettingsService } from "./settings.service";
import { invalidateVoiceUsage, readVoiceUsage, voiceRequest } from "./voice-usage";

import type {
  PublicAdminSettings as AdminSettingsJSONContentSchema,
  GlobalSettingsJSONContentSchema,
  PublicUserSettings as SettingsJSONContentSchema,
  DashboardSettingsResponseSchema,
} from "./schemas/settings.schema";

@Controller("settings")
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    @Inject(REDIS_CLIENT) private readonly voiceRedis: RedisClient,
    private readonly installationSigningService: InstallationSigningService,
  ) {}

  @Get("voice-usage")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({ response: baseResponse(Type.Union([voiceUsageSchema, Type.Null()])) })
  async getVoiceUsage(
    @CurrentUser() user: CurrentUserType,
  ): Promise<BaseResponse<VoiceUsage | null>> {
    return new BaseResponse(
      await readVoiceUsage(this.installationSigningService, user.tenantId, this.voiceRedis),
    );
  }

  @Post("voice-usage/requests")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: voiceTimeRequestSchema }],
    response: baseResponse(Type.Boolean()),
  })
  async requestVoiceTime(
    @Body() input: VoiceTimeRequest,
    @CurrentUser() user: CurrentUserType,
  ): Promise<BaseResponse<boolean>> {
    const { period, poolHours } = input;
    try {
      const result = await voiceRequest(
        this.installationSigningService,
        user.tenantId,
        "requests",
        {
          period,
          poolHours,
          customerNote: input.customerNote?.trim() || undefined,
          email: user.email,
        },
      );
      if (!result || typeof result !== "object" || !("ok" in result) || result.ok !== true)
        throw new ServiceUnavailableException();
      return new BaseResponse(true);
    } finally {
      await invalidateVoiceUsage(user.tenantId, this.voiceRedis).catch(() => undefined);
    }
  }

  @Public()
  @Get("global")
  @AllowPasswordChangeRequired()
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async getPublicGlobalSettings(): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    return new BaseResponse(await this.settingsService.getPublicGlobalSettings());
  }

  @Public()
  @Get("manifest.webmanifest")
  @Header("Content-Type", "application/manifest+json")
  @Header("Cache-Control", "no-store")
  @Validate({ response: pwaManifestSchema })
  async getPwaManifest(): Promise<PwaManifest> {
    return this.settingsService.getPwaManifest();
  }

  @Public()
  @Get("registration-form")
  @Validate({
    request: [{ type: "query", name: "language", schema: supportedLanguagesSchema }],
    response: baseResponse(localizedRegistrationFormResponseSchema),
  })
  async getPublicRegistrationForm(@Query("language") language: SupportedLanguages) {
    return new BaseResponse(await this.settingsService.getLocalizedRegistrationForm(language));
  }

  @Get()
  @AllowPasswordChangeRequired()
  @RequirePermission(PERMISSIONS.SETTINGS_READ_SELF)
  @Validate({
    response: baseResponse(userSettingsJSONContentSchema),
  })
  async getUserSettings(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<SettingsJSONContentSchema>> {
    return new BaseResponse(
      toPublicUserSettings(await this.settingsService.getCurrentUserSettings(currentUser)),
    );
  }

  @Put()
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.SETTINGS_UPDATE_SELF)
  @Validate({
    request: [{ type: "body", schema: updateSettingsBodySchema }],
    response: baseResponse(settingsJSONContentSchema),
  })
  async updateUserSettings(
    @Body() updatedSettings: UpdateSettingsBody,
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<SettingsJSONContentSchema>> {
    return new BaseResponse(
      toPublicUserSettings(await this.settingsService.updateUserSettings(userId, updatedSettings)),
    );
  }

  @Patch("notifications")
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.SETTINGS_UPDATE_SELF)
  @Validate({
    request: [{ type: "body", schema: updateNotificationPreferencesBodySchema }],
    response: baseResponse(settingsJSONContentSchema),
  })
  async updateNotificationPreferences(
    @Body() preferences: UpdateNotificationPreferencesBody,
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<SettingsJSONContentSchema>> {
    return new BaseResponse(
      toPublicUserSettings(
        await this.settingsService.updateNotificationPreferences(userId, preferences),
      ),
    );
  }

  @Get("dashboard")
  @RequirePermission(PERMISSIONS.DASHBOARD_READ)
  @Validate({
    response: baseResponse(dashboardSettingsResponseSchema),
  })
  async getDashboardSettings(
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<DashboardSettingsResponseSchema>> {
    return new BaseResponse(await this.settingsService.getDashboardSettings(userId));
  }

  @Put("dashboard")
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.DASHBOARD_READ, PERMISSIONS.SETTINGS_UPDATE_SELF)
  @Validate({
    request: [{ type: "body", schema: updateDashboardSettingsBodySchema }],
    response: baseResponse(dashboardSettingsResponseSchema),
  })
  async updateDashboardSettings(
    @Body() body: UpdateDashboardSettingsBody,
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<DashboardSettingsResponseSchema>> {
    return new BaseResponse(await this.settingsService.updateDashboardSettings(userId, body));
  }

  @Post("dashboard/reset")
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.DASHBOARD_READ, PERMISSIONS.SETTINGS_UPDATE_SELF)
  @Validate({
    request: [{ type: "body", schema: resetDashboardSettingsBodySchema }],
    response: baseResponse(dashboardSettingsResponseSchema),
  })
  async resetDashboardSettings(
    @Body() body: ResetDashboardSettingsBody,
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<DashboardSettingsResponseSchema>> {
    return new BaseResponse(await this.settingsService.resetDashboardSettings(userId, body));
  }

  @Patch("admin/new-user-notification")
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(adminSettingsJSONContentSchema),
  })
  async updateAdminNewUserNotification(
    @CurrentUser("userId") currentUserId: UUIDType,
  ): Promise<BaseResponse<AdminSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateAdminNewUserNotification(currentUserId);
    return new BaseResponse(toPublicUserSettings(result));
  }

  @Patch("admin/unregistered-user-courses-accessibility")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateUnregisteredUserCoursesAccessibility(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result =
      await this.settingsService.updateGlobalUnregisteredUserCoursesAccessibility(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/modern-course-list")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateModernCourseListEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalModernCourseListEnabled(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/public-course-preview")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({ response: baseResponse(globalSettingsJSONSchema) })
  async updatePublicCoursePreviewEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    return new BaseResponse(
      await this.settingsService.updateGlobalPublicCoursePreviewEnabled(currentUser),
    );
  }

  @Patch("admin/featured-course")
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateFeaturedCourseSchema }],
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateFeaturedCourse(
    @Body() body: UpdateFeaturedCourseBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalFeaturedCourse(
      body.featuredCourseId,
      currentUser,
    );
    return new BaseResponse(result);
  }

  @Patch("admin/course-discussions")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateCourseDiscussionsEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalCourseDiscussionsEnabled(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/forum")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateForumEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalForumEnabled(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/leaderboards")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateLeaderboardSettingsSchema }],
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateLeaderboardSettings(
    @Body() body: UpdateLeaderboardSettingsBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalLeaderboardSettings(body, currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/calendar")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateCalendarEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalCalendarEnabled(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/live-training")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateLiveTrainingEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalLiveTrainingEnabled(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/live-training/max-parallel-sessions")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateLiveTrainingMaxParallelSessionsSchema }],
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateLiveTrainingMaxParallelSessions(
    @Body() body: UpdateLiveTrainingMaxParallelSessionsBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateLiveTrainingMaxParallelSessions(
      body.liveTrainingMaxParallelSessions,
      currentUser,
    );
    return new BaseResponse(result);
  }

  @Patch("admin/learning-paths-enabled")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateLearningPathsEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalLearningPathsEnabled(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/gamification-enabled")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
  })
  async updateGamificationEnabled(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalGamificationEnabled(currentUser);
    return new BaseResponse(result);
  }

  @Patch("admin/finished-course-notification")
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(adminSettingsJSONContentSchema),
  })
  async updateAdminFinishedCourseNotification(
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<AdminSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateAdminFinishedCourseNotification(userId);
    return new BaseResponse(toPublicUserSettings(result));
  }

  @Patch("admin/overdue-course-notification")
  @UseGuards(DisallowInSupportModeGuard)
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(adminSettingsJSONContentSchema),
  })
  async updateAdminOverdueCourseNotification(
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<AdminSettingsJSONContentSchema>> {
    const result =
      await this.settingsService.updateAdminSetOverdueCourseNotificationForUser(userId);
    return new BaseResponse(toPublicUserSettings(result));
  }

  @Patch("admin/color-schema")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(globalSettingsJSONSchema),
    request: [{ type: "body", schema: updateGlobalColorSchema }],
  })
  async updateColorSchema(
    @Body() body: UpdateGlobalColorSchemaBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const result = await this.settingsService.updateGlobalColorSchema(body, currentUser);
    return new BaseResponse(result);
  }

  @Get("admin/registration-form")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    response: baseResponse(registrationFormResponseSchema),
  })
  async getAdminRegistrationForm() {
    return new BaseResponse(await this.settingsService.getAdminRegistrationForm());
  }

  @Patch("admin/registration-form")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateRegistrationFormSchema }],
    response: baseResponse(registrationFormResponseSchema),
  })
  async updateRegistrationForm(
    @Body() body: UpdateRegistrationFormBody,
  ): Promise<BaseResponse<RegistrationFormResponse>> {
    return new BaseResponse(await this.settingsService.updateRegistrationForm(body));
  }

  @Get("platform-logo")
  @Public()
  @Validate({
    response: baseResponse(platformLogoResponseSchema),
  })
  async getPlatformLogo() {
    const url = await this.settingsService.getPlatformLogoUrl();
    return new BaseResponse({ url });
  }

  @Get("platform-logo/image")
  @Public()
  async getPlatformLogoImage(@Req() req: Request, @Res() res: Response) {
    return this.settingsService.streamSettingsImageByAssetType(
      req,
      res,
      SETTINGS_IMAGE_ASSET.PLATFORM_LOGO,
    );
  }

  @Patch("platform-logo")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @UseInterceptors(
    FileInterceptor("logo", {
      limits: {
        fileSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        logo: {
          type: "string",
          format: "binary",
          nullable: true,
        },
      },
    },
  })
  async updatePlatformLogo(
    @UploadedFile(
      getBaseFileTypePipe(
        buildFileTypeRegex(ALLOWED_LESSON_IMAGE_FILE_TYPES),
        MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      ).build({
        fileIsRequired: false,
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    logo: Express.Multer.File | null,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<void> {
    if (request.mcpUploadGrant) {
      assertPlatformAssetUploadGrant(request.mcpUploadGrant, "platformLogo", logo, request.body);
      await FileGuard.validateFile(requireDefined(logo, "MCP upload grant requires a file"), {
        allowedTypes: ALLOWED_LESSON_IMAGE_FILE_TYPES,
        maxSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      });
    }
    await this.settingsService.uploadPlatformLogo(logo, currentUser);
  }

  @Get("platform-simple-logo")
  @Public()
  @AllowPasswordChangeRequired()
  @Validate({
    response: baseResponse(platformSimpleLogoResponseSchema),
  })
  async getPlatformSimpleLogo() {
    const url = await this.settingsService.getPlatformSimpleLogoUrl();
    return new BaseResponse({ url });
  }

  @Get("platform-simple-logo/image")
  @Public()
  async getPlatformSimpleLogoImage(@Req() req: Request, @Res() res: Response) {
    return this.settingsService.streamSettingsImageByAssetType(
      req,
      res,
      SETTINGS_IMAGE_ASSET.PLATFORM_SIMPLE_LOGO,
    );
  }

  @Patch("platform-simple-logo")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @UseInterceptors(
    FileInterceptor("logo", {
      limits: {
        fileSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        logo: {
          type: "string",
          format: "binary",
          nullable: true,
        },
      },
    },
  })
  async updatePlatformSimpleLogo(
    @UploadedFile(
      getBaseFileTypePipe(
        buildFileTypeRegex(ALLOWED_LESSON_IMAGE_FILE_TYPES),
        MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      ).build({
        fileIsRequired: false,
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    logo: Express.Multer.File | null,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<void> {
    if (request.mcpUploadGrant) {
      assertPlatformAssetUploadGrant(
        request.mcpUploadGrant,
        "platformSimpleLogo",
        logo,
        request.body,
      );
      await FileGuard.validateFile(requireDefined(logo, "MCP upload grant requires a file"), {
        allowedTypes: ALLOWED_LESSON_IMAGE_FILE_TYPES,
        maxSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      });
    }
    await this.settingsService.uploadPlatformSimpleLogo(logo, currentUser);
  }

  @Get("login-background")
  @Public()
  @Validate({
    response: baseResponse(loginBackgroundResponseSchema),
  })
  async getLoginBackground() {
    const loginBackgroundImageS3Key = await this.settingsService.getLoginBackgroundImageUrl();
    return new BaseResponse(loginBackgroundImageS3Key);
  }

  @Get("login-background/image")
  @Public()
  async getLoginBackgroundImage(@Req() req: Request, @Res() res: Response) {
    return this.settingsService.streamSettingsImageByAssetType(
      req,
      res,
      SETTINGS_IMAGE_ASSET.LOGIN_BACKGROUND,
    );
  }

  @Patch("login-background")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @UseInterceptors(
    FileInterceptor("login-background", {
      limits: {
        fileSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        "login-background": {
          type: "string",
          format: "binary",
          nullable: true,
        },
      },
    },
  })
  async updateLoginBackground(
    @UploadedFile(
      getBaseFileTypePipe(
        buildFileTypeRegex(ALLOWED_LESSON_IMAGE_FILE_TYPES),
        MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      ).build({
        fileIsRequired: false,
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    loginBackground: Express.Multer.File | null,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<void> {
    if (request.mcpUploadGrant) {
      assertPlatformAssetUploadGrant(
        request.mcpUploadGrant,
        "loginBackground",
        loginBackground,
        request.body,
      );
      await FileGuard.validateFile(
        requireDefined(loginBackground, "MCP upload grant requires a file"),
        {
          allowedTypes: ALLOWED_LESSON_IMAGE_FILE_TYPES,
          maxSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
        },
      );
    }
    await this.settingsService.uploadLoginBackgroundImage(loginBackground, currentUser);
  }

  @Get("company-information")
  @AllowPasswordChangeRequired()
  @Public()
  @Validate({
    response: baseResponse(companyInformationJSONSchema),
  })
  async getCompanyInformation() {
    const result = await this.settingsService.getCompanyInformation();
    return new BaseResponse(result);
  }

  @Patch("company-information")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: companyInformationJSONSchema }],
    response: baseResponse(companyInformationJSONSchema),
  })
  async updateCompanyInformation(
    @Body() companyInfo: CompanyInformaitonJSONSchema,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    return new BaseResponse(
      await this.settingsService.updateCompanyInformation(companyInfo, currentUser),
    );
  }

  @Patch("admin/mfa-enforced-roles")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateMFAEnforcedRolesSchema }],
  })
  async updateMFAEnforcedRoles(
    @Body() rolesRequest: UpdateMFAEnforcedRolesRequest,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<GlobalSettingsJSONContentSchema> {
    return await this.settingsService.updateMFAEnforcedRoles(rolesRequest, currentUser);
  }

  @Patch("certificate-background")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @UseInterceptors(
    FileInterceptor("certificate-background", {
      limits: {
        fileSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        "certificate-background": {
          type: "string",
          format: "binary",
          nullable: true,
        },
      },
    },
  })
  async updateCertificateBackground(
    @UploadedFile(
      getBaseFileTypePipe(
        buildFileTypeRegex(ALLOWED_LESSON_IMAGE_FILE_TYPES),
        MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
      ).build({
        fileIsRequired: false,
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    certificateBackground: Express.Multer.File | null,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    if (request.mcpUploadGrant) {
      assertPlatformAssetUploadGrant(
        request.mcpUploadGrant,
        "certificateBackground",
        certificateBackground,
        request.body,
      );
      await FileGuard.validateFile(
        requireDefined(certificateBackground, "MCP upload grant requires a file"),
        {
          allowedTypes: ALLOWED_LESSON_IMAGE_FILE_TYPES,
          maxSize: MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES,
        },
      );
    }
    return new BaseResponse(
      await this.settingsService.updateCertificateBackground(certificateBackground, currentUser),
    );
  }

  @Get("certificate-background/image")
  @Public()
  async getCertificateBackgroundImage(@Req() req: Request, @Res() res: Response) {
    return this.settingsService.streamSettingsImageByAssetType(
      req,
      res,
      SETTINGS_IMAGE_ASSET.CERTIFICATE_BACKGROUND,
    );
  }

  @Patch("admin/default-course-currency")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateDefaultCourseCurrencySchema }],
  })
  async updateDefaultCourseCurrency(
    @Body() newSettings: UpdateDefaultCourseCurrencyBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const updatedGlobalSettings = await this.settingsService.updateDefaultCourseCurrency(
      newSettings.defaultCourseCurrency,
      currentUser,
    );

    return new BaseResponse(updatedGlobalSettings);
  }

  @Patch("admin/invite-only-registration")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  async updateInviteOnlyRegistration(@CurrentUser() currentUser: CurrentUserType) {
    return new BaseResponse(
      await this.settingsService.updateGlobalInviteOnlyRegistration(currentUser),
    );
  }

  @Patch("admin/config-warning-dismissed")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateConfigWarningDismissedSchema }],
    response: baseResponse(adminSettingsJSONContentSchema),
  })
  async updateConfigWarningDismissed(
    @Body() body: UpdateConfigWarningDismissedBody,
    @CurrentUser("userId") userId: UUIDType,
  ): Promise<BaseResponse<AdminSettingsJSONContentSchema>> {
    const updatedSettings = await this.settingsService.updateConfigWarningDismissed(
      userId,
      body.dismissed,
    );
    return new BaseResponse(toPublicUserSettings(updatedSettings));
  }

  @Patch("admin/qa/:setting")
  @Validate({
    request: [{ type: "param", name: "setting", schema: Type.Enum(ALLOWED_QA_SETTINGS) }],
  })
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  async updateQaSetting(
    @Param("setting") setting: AllowedQASettings,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    return new BaseResponse(await this.settingsService.updateQASetting(setting, currentUser));
  }

  @Patch("admin/news/:setting")
  @Validate({
    request: [{ type: "param", name: "setting", schema: Type.Enum(ALLOWED_NEWS_SETTINGS) }],
  })
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  async updateNewsSetting(
    @Param("setting") setting: AllowedNewsSettings,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    return new BaseResponse(await this.settingsService.updateNewsSetting(setting, currentUser));
  }

  @Patch("admin/articles/:setting")
  @Validate({
    request: [{ type: "param", name: "setting", schema: Type.Enum(ALLOWED_ARTICLES_SETTINGS) }],
  })
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  async updateArticlesSetting(
    @Param("setting") setting: AllowedArticlesSettings,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    return new BaseResponse(await this.settingsService.updateArticlesSetting(setting, currentUser));
  }

  @Patch("admin/age-limit")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: updateAgeLimitSchema }],
  })
  async updateAgeLimit(
    @Body() body: UpdateAgeLimitBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<GlobalSettingsJSONContentSchema>> {
    const updatedGlobalSettings = await this.settingsService.updateAgeLimit(
      body.ageLimit,
      currentUser,
    );

    return new BaseResponse(updatedGlobalSettings);
  }

  @Patch("admin/login-page-files")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        file: { type: "string", format: "binary" },
        id: { type: "string", format: "uuid" },
        name: { type: "string", minLength: 1 },
      },
      required: ["file", "name"],
    },
  })
  async updateLoginPageFiles(
    @Body() uploadedData: UploadFilesToLoginPageBody,
    @UploadedFile(
      getBaseFileTypePipe(buildFileTypeRegex(ALLOWED_PDF_FILE_TYPES)).build({
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    file: Express.Multer.File,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ) {
    if (request.mcpUploadGrant) {
      assertPlatformAssetUploadGrant(request.mcpUploadGrant, "loginDocument", file, request.body);
      await FileGuard.validateFile(file, {
        allowedTypes: ALLOWED_PDF_FILE_TYPES,
        maxSize: MAX_FILE_SIZE_BYTES,
      });
    }
    return this.settingsService.uploadLoginPageFile(uploadedData, file, currentUser);
  }

  @Public()
  @Get("login-page-files")
  @Validate({
    response: loginPageResourceResponseSchema,
  })
  async getLoginPageFiles() {
    return this.settingsService.getLoginPageFiles();
  }

  @Public()
  @Get("login-page-files/:id/content")
  @Validate({
    request: [{ type: "param", name: "id", schema: UUIDSchema }],
  })
  async streamLoginPageFile(@Param("id") id: UUIDType, @Req() req: Request, @Res() res: Response) {
    return this.settingsService.streamLoginPageFile(id, req, res);
  }

  @Delete("login-page-files/:id")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "param", name: "id", schema: UUIDSchema }],
  })
  async deleteLoginPageFile(@Param("id") id: UUIDType) {
    return this.settingsService.deleteLoginPageFile(id);
  }
}
