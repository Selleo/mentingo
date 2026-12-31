import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  AUTH_ERROR_KEYS,
  AUTH_SESSION_STATUS,
  AUTH_TOKEN_PURPOSE,
  AUTOMATION_EVENT_KINDS,
  LOGIN_METHODS,
  type PermissionKey,
  PERMISSIONS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguages,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import * as bcrypt from "bcryptjs";
import { and, eq, isNull, lt, lte, sql } from "drizzle-orm";
import { nanoid } from "nanoid";

import {
  CORS_ORIGIN,
  MAGIC_LINK_EXPIRATION_TIME,
  REFRESH_TOKEN_EXPIRATION_SECONDS,
} from "src/auth/consts";
import { hashToken } from "src/auth/utils/hash-auth-token";
import { NOTIFICATION_ACCOUNT_ACTION_KINDS } from "src/automation-execution/automation-execution.constants";
import { NotificationAccountActionService } from "src/automation-execution/services/notification-account-action.service";
import { createUserNotificationEvent } from "src/automation-execution/utils/create-user-notification-event";
import { DatabasePg, type UUIDType } from "src/common";
import { EmailService } from "src/common/emails/emails.service";
import hashPassword from "src/common/helpers/hashPassword";
import { UserExternalIdentityRepository } from "src/directory-sync/repositories/user-external-identity.repository";
import { LoginMethodsService } from "src/env/services/login-methods.service";
import { UserLoginFailedEvent } from "src/events/user/user-login-failed-event";
import { UserLoginEvent, USER_LOGIN_METHOD } from "src/events/user/user-login.event";
import { UserPasswordCreatedEvent } from "src/events/user/user-password-created.event";
import { UserRegisteredEvent } from "src/events/user/user-registered.event";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { PermissionsService } from "src/permissions/permissions.service";
import { SessionRevocationService } from "src/redis";
import { SettingsService } from "src/settings/settings.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { SupportModeService } from "src/support-mode/support-mode.service";
import { WsGateway } from "src/websocket/websocket.gateway";

import {
  courseStudentMode,
  createTokens,
  credentials,
  formFieldAnswers,
  magicLinkTokens,
  notificationAccountActionIntents,
  userOnboarding,
  tenants,
  users,
} from "../storage/schema";
import { UserPasswordEmailService } from "../user/services/user-password-email.service";
import { UserService } from "../user/user.service";
import { USER_CREATION_FLOW_TYPE } from "../user/user.types";

import { CreatePasswordService } from "./create-password.service";
import { ResetPasswordService } from "./reset-password.service";
import { AUTH_TOKEN_VERSION } from "./session/session.constants";
import { SessionService } from "./session/session.service";
import { TokenService } from "./token.service";

import type { CreateAccountBody } from "./schemas/create-account.schema";
import type { CreatePasswordBody } from "./schemas/create-password.schema";
import type { LoginBody } from "./schemas/login.schema";
import type { AuthContext } from "./session/session.types";
import type { AuthFailedData, RegisterUserWithHashedPasswordInput, TokenUser } from "./types";
import type { Response } from "express";
import type { ActorUserType } from "src/common/types/actor-user.type";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { UserLoginFailedData } from "src/events/user/user-login-failed-event";
import type { RegistrationFormField } from "src/settings/schemas/registration-form.schema";
import type { SupportSession } from "src/support-mode/support-mode.types";
import type { ProviderLoginUserType } from "src/utils/types/provider-login-user.type";

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
    @Inject(forwardRef(() => UserService)) private readonly userService: UserService,
    private readonly sessionService: SessionService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private emailService: EmailService,
    private createPasswordService: CreatePasswordService,
    private resetPasswordService: ResetPasswordService,
    private settingsService: SettingsService,
    private readonly outboxPublisher: OutboxPublisher,
    private tokenService: TokenService,
    private readonly supportModeService: SupportModeService,
    private readonly permissionsService: PermissionsService,
    private readonly sessionRevocationService: SessionRevocationService,
    private readonly userPasswordEmailService: UserPasswordEmailService,
    private readonly notificationAccountActionService: NotificationAccountActionService,
    private readonly loginMethodsService: LoginMethodsService,
    private readonly wsGateway: WsGateway,
    private readonly userExternalIdentityRepository: UserExternalIdentityRepository,
  ) {}

  public async register({
    email,
    firstName,
    lastName,
    password,
    language,
    formAnswers,
  }: CreateAccountBody) {
    await this.loginMethodsService.assertLoginMethodEnabled(LOGIN_METHODS.PASSWORD);
    const [existingUser] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));

    if (existingUser) throw new ConflictException("registerView.toast.userAlreadyExists");

    const hashedPassword = await hashPassword(password);

    const registrationForm = await this.settingsService.getRegistrationForm();
    this.assertRegistrationAnswersAreValid(registrationForm.fields, formAnswers);

    const createdUser = await this.db.transaction(async (trx) => {
      const user = await this.createRegisteredUser(
        {
          email,
          firstName,
          lastName,
          language,
          hashedPassword,
        },
        trx,
      );

      const registrationAnswers = this.buildRegistrationAnswers(
        registrationForm.fields,
        formAnswers,
        language,
        user.id,
      );

      if (registrationAnswers.length) {
        await trx.insert(formFieldAnswers).values(registrationAnswers);
      }

      const origin = await this.resolveTenantOrigin(user.tenantId);
      await this.outboxPublisher.publish(
        createUserNotificationEvent({
          kind: AUTOMATION_EVENT_KINDS.WELCOME,
          user,
          language,
          eventFields: { courses_link: `${origin}/courses` },
        }),
        trx,
      );

      return user;
    });

    if (!createdUser) throw new BadRequestException("registerView.toast.createAccountFailed");

    return createdUser;
  }

  private async createRegisteredUser(
    { email, firstName, lastName, language, hashedPassword }: RegisterUserWithHashedPasswordInput,
    dbInstance: DatabasePg = this.db,
  ) {
    const createdUser = await this.userService.createUser(
      {
        email,
        firstName,
        lastName,
        roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
        language,
      },
      dbInstance,
      {
        flowType: USER_CREATION_FLOW_TYPE.REGISTRATION,
        hashedPassword,
      },
    );

    const { avatarReference, ...userWithoutAvatar } = createdUser;

    const usersProfilePictureUrl =
      await this.userService.getUsersProfilePictureUrl(avatarReference);

    await this.outboxPublisher.publish(new UserRegisteredEvent(createdUser), dbInstance);

    return { ...userWithoutAvatar, profilePictureUrl: usersProfilePictureUrl };
  }

  private assertRegistrationAnswersAreValid(
    fields: RegistrationFormField[],
    formAnswers?: Record<string, boolean>,
  ) {
    const answers = formAnswers ?? {};
    const activeFieldIds = new Set(fields.map(({ id }) => id));

    for (const field of fields) {
      if (field.required && answers[field.id] !== true) {
        throw new BadRequestException("registerView.toast.requiredFormFieldMissing");
      }
    }

    for (const fieldId of Object.keys(answers)) {
      if (!activeFieldIds.has(fieldId)) {
        throw new BadRequestException("registerView.toast.invalidFormField");
      }
    }
  }

  private buildRegistrationAnswers(
    fields: RegistrationFormField[],
    formAnswers: Record<string, boolean> | undefined,
    language: string,
    userId: UUIDType,
  ) {
    if (!formAnswers) return [];

    return fields
      .filter((field) => Object.prototype.hasOwnProperty.call(formAnswers, field.id))
      .map((field) => ({
        formFieldId: field.id,
        userId,
        value: Boolean(formAnswers[field.id]),
        labelSnapshot: field.label,
        answeredLanguage: Object.values(SUPPORTED_LANGUAGES).includes(
          language as SupportedLanguages,
        )
          ? (language as SupportedLanguages)
          : SUPPORTED_LANGUAGES.EN,
      }));
  }

  public async login(data: LoginBody) {
    const user = await this.validateUser(data.email, data.password);

    if (!user) {
      throw new UnauthorizedException("auth.error.invalidEmailOrPassword");
    }

    if (user.archived) {
      throw new UnauthorizedException("user.error.archived");
    }

    const { accessToken, refreshToken, shouldVerifyMFA } = await this.getTokens(user, {
      rememberMe: data.rememberMe,
      loginMethod: USER_LOGIN_METHOD.PASSWORD,
    });

    const { avatarReference, ...userWithoutAvatar } = user;
    const usersProfilePictureUrl =
      await this.userService.getUsersProfilePictureUrl(avatarReference);

    const { permissions, roleSlugs } = await this.permissionsService.getUserAccess(user.id);

    const onboardingStatus = await this.userService.getAllOnboardingStatus(user.id);
    const isManagingTenantAdmin = await this.isManagingTenantAdmin(user.tenantId, permissions);

    const actor: ActorUserType = {
      userId: user.id,
      email: user.email,
      roleSlugs,
      permissions,
      tenantId: user.tenantId,
    };

    if (shouldVerifyMFA) {
      return {
        ...userWithoutAvatar,
        profilePictureUrl: usersProfilePictureUrl,
        accessToken,
        refreshToken,
        shouldVerifyMFA: true,
        requiresPasswordChange: user.requiresPasswordChange ?? false,
        onboardingStatus,
        isManagingTenantAdmin,
      };
    }

    await this.outboxPublisher.publish(
      new UserLoginEvent({ userId: user.id, method: USER_LOGIN_METHOD.PASSWORD, actor }),
    );

    return {
      ...userWithoutAvatar,
      profilePictureUrl: usersProfilePictureUrl,
      accessToken,
      refreshToken,
      shouldVerifyMFA: false,
      requiresPasswordChange: user.requiresPasswordChange ?? false,
      onboardingStatus,
      isManagingTenantAdmin,
    };
  }

  public async currentUser(currentUser: CurrentUserType) {
    if (currentUser.isSupportMode) {
      return this.resolveSupportModeCurrentUser(currentUser);
    }

    const { userId, tenantId } = currentUser;

    const user = await this.userService.getUserById(userId);

    const onboardingStatus = await this.getOnboardingStatus(userId);
    const { roleSlugs, permissions } = await this.permissionsService.getUserAccess(userId);

    const isManagingTenantAdmin = await this.isManagingTenantAdmin(tenantId, permissions);
    const studentModeCourseIds = await this.getStudentModeCourseIds(userId, this.db);

    return {
      ...user,
      shouldVerifyMFA: false,
      requiresPasswordChange: user.requiresPasswordChange ?? false,
      onboardingStatus,
      isManagingTenantAdmin,
      isSupportMode: false,
      studentModeCourseIds,
      roleSlugs,
      permissions,
    };
  }

  private async resolveSupportModeCurrentUser(currentUser: CurrentUserType) {
    const { supportSessionId, targetUserId } = currentUser;

    if (!supportSessionId || !targetUserId)
      throw new UnauthorizedException("supportMode.errors.invalidSession");

    const session = await this.supportModeService.assertActiveSession(supportSessionId);

    if (!session.targetUserId || session.targetUserId !== targetUserId) {
      throw new UnauthorizedException("supportMode.errors.invalidSession");
    }

    const user = await this.userService.getUserById(targetUserId, this.dbAdmin);
    const onboardingStatus = await this.getOnboardingStatus(targetUserId, this.dbAdmin);

    const { roleSlugs, permissions } = await this.permissionsService.getUserAccess(
      targetUserId,
      this.dbAdmin,
    );

    const isManagingTenantAdmin = await this.isManagingTenantAdmin(user.tenantId, permissions);
    const studentModeCourseIds = await this.getStudentModeCourseIds(targetUserId, this.dbAdmin);

    return {
      ...user,
      shouldVerifyMFA: false,
      requiresPasswordChange: false,
      onboardingStatus,
      isManagingTenantAdmin,
      isSupportMode: true,
      studentModeCourseIds,
      roleSlugs,
      permissions,
      supportContext: {
        originalUserId: session.originalUserId,
        originalTenantId: session.originalTenantId,
        targetUserId: session.targetUserId,
        targetTenantId: session.targetTenantId,
        expiresAt: session.expiresAt,
        returnUrl: session.returnUrl,
      },
    };
  }

  public async refreshTokens(refreshToken: string) {
    try {
      const payload = await this.sessionService.verifySessionToken(
        refreshToken,
        AUTH_TOKEN_PURPOSE.REFRESH,
      );

      if (payload.isSupportMode && payload.supportSessionId) {
        const session = await this.supportModeService.assertActiveSession(payload.supportSessionId);

        const tokens = await this.getSupportTokensForSession(session, payload);

        return tokens;
      }

      const user = await this.userService.getUserById(payload.userId);

      const tokens = await this.getTokens(user, {
        loginMethod: USER_LOGIN_METHOD.REFRESH_TOKEN,
        mfaVerified: payload.mfaVerified,
        rememberMe: payload.rememberMe,
        sessionId: payload.sessionId,
        sessionVersion: payload.sessionVersion,
      });

      const { roleSlugs, permissions } = await this.permissionsService.getUserAccess(user.id);

      const actor: CurrentUserType = {
        userId: user.id,
        email: user.email,
        roleSlugs,
        permissions,
        tenantId: user.tenantId,
      };

      await this.outboxPublisher.publish(
        new UserLoginEvent({ userId: user.id, method: USER_LOGIN_METHOD.REFRESH_TOKEN, actor }),
      );

      return tokens;
    } catch (error) {
      throw new ForbiddenException("auth.error.invalidRefreshToken");
    }
  }

  private async getStudentModeCourseIds(userId: UUIDType, dbInstance: DatabasePg) {
    const studentModeRecords = await dbInstance
      .select({ courseId: courseStudentMode.courseId })
      .from(courseStudentMode)
      .where(eq(courseStudentMode.userId, userId));

    return studentModeRecords.map(({ courseId }) => courseId);
  }

  public async validateUser(email: string, password: string) {
    await this.loginMethodsService.assertLoginMethodEnabled(LOGIN_METHODS.PASSWORD);
    const [userWithCredentials] = await this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        password: credentials.password,
        requiresPasswordChange: credentials.requiresPasswordChange,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        archived: users.archived,
        avatarReference: users.avatarReference,
        deletedAt: users.deletedAt,
        tenantId: users.tenantId,
      })
      .from(users)
      .leftJoin(credentials, eq(users.id, credentials.userId))
      .where(and(eq(users.email, email), isNull(users.deletedAt)));

    if (!userWithCredentials || !userWithCredentials.password)
      throw new UnauthorizedException({ message: "auth.error.invalidEmailOrPassword" });

    const isPasswordValid = await bcrypt.compare(password, userWithCredentials.password);

    if (!isPasswordValid)
      throw new UnauthorizedException({ message: "auth.error.invalidEmailOrPassword" });

    const { password: _, ...user } = userWithCredentials;

    return user;
  }

  /**
   * Issues session tokens with the user's current permissions, or a short-lived MFA challenge
   * when the user's MFA policy requires verification that this session has not completed yet.
   * Refuses users kept out by the tenant's user limit, so every way of signing in is covered.
   */
  public async getTokens(
    user: Pick<TokenUser, "id" | "email" | "tenantId">,
    authContext: AuthContext = {},
  ) {
    const { id: userId, email, tenantId } = user;

    await this.sessionService.assertUserLimitAllowsAccess({ tenantId, userId });

    const policy = await this.sessionService.getUserMfaPolicy(tenantId, userId);

    if (policy.required && !authContext.mfaVerified) {
      return this.sessionService.createMfaChallenge({ userId, email, tenantId }, authContext);
    }

    const accessVersion = await this.sessionRevocationService.ensureUserAccessVersion(userId);
    const { permissions, roleSlugs } = await this.permissionsService.getUserAccess(userId);

    const tokens = await this.signTokens({
      sessionId: authContext.sessionId,
      sessionVersion: authContext.sessionVersion,
      mfaVerified: authContext.mfaVerified ?? false,
      rememberMe: authContext.rememberMe ?? false,
      userId,
      email,
      tenantId,
      roleSlugs,
      permissions,
      accessVersion,
    });

    return { ...tokens, shouldVerifyMFA: false };
  }

  async getSupportTokensForSession(session: SupportSession, context: AuthContext = {}) {
    const now = Date.now();

    const sessionExpiresAtMs = new Date(session.expiresAt).getTime();
    const remainingSeconds = Math.floor((sessionExpiresAtMs - now) / 1000);

    if (remainingSeconds <= 0) throw new ForbiddenException("supportMode.errors.sessionExpired");

    if (!session.targetUserId) throw new UnauthorizedException("supportMode.errors.invalidSession");

    const [[originalUser], [targetUser]] = await Promise.all([
      this.dbAdmin
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(and(eq(users.id, session.originalUserId), isNull(users.deletedAt)))
        .limit(1),
      this.dbAdmin
        .select({ id: users.id, email: users.email, tenantId: users.tenantId })
        .from(users)
        .where(
          and(
            eq(users.id, session.targetUserId),
            eq(users.tenantId, session.targetTenantId),
            eq(users.archived, false),
            isNull(users.deletedAt),
          ),
        )
        .limit(1),
    ]);

    if (!originalUser || !targetUser)
      throw new UnauthorizedException("supportMode.errors.invalidSession");

    const accessVersion = await this.sessionRevocationService.ensureUserAccessVersion(
      targetUser.id,
    );
    const { roleSlugs, permissions } = await this.permissionsService.getUserAccess(
      targetUser.id,
      this.dbAdmin,
    );

    const mfaVerified = await this.sessionService.isSupportSessionMfaVerified(session.id);

    const sourcePolicy = await this.sessionService.getUserMfaPolicy(
      session.originalTenantId,
      session.originalUserId,
    );

    if (sourcePolicy.required && !mfaVerified)
      throw new ForbiddenException(AUTH_ERROR_KEYS.MFA_REQUIRED);

    const supportPayload = {
      sessionId: context.sessionId,
      sessionVersion: context.sessionVersion,
      mfaVerified,
      userId: targetUser.id,
      email: targetUser.email,
      roleSlugs,
      permissions,
      accessVersion,
      tenantId: targetUser.tenantId,
      isSupportMode: true,
      supportSessionId: session.id,
      supportExpiresAt: session.expiresAt,
      originalUserId: session.originalUserId,
      originalUserEmail: originalUser.email,
      originalTenantId: session.originalTenantId,
      targetUserId: targetUser.id,
      returnUrl: session.returnUrl,
    };

    return this.signTokens(supportPayload, `${remainingSeconds}s`, remainingSeconds);
  }

  /** Signs access and refresh tokens bound to a Redis session, extending it when one exists. */
  private async signTokens(
    payload: Record<string, unknown>,
    accessExpiresIn?: string,
    refreshExpiresInSeconds = REFRESH_TOKEN_EXPIRATION_SECONDS,
  ) {
    const identity = {
      userId: String(payload.userId),
      sessionId: payload.sessionId as string | undefined,
      sessionVersion: payload.sessionVersion as string | undefined,
    };

    const session = identity.sessionId
      ? await this.sessionRevocationService.extendSession(identity, refreshExpiresInSeconds)
      : await this.sessionRevocationService.createSession(
          identity.userId,
          identity.sessionVersion,
          refreshExpiresInSeconds,
        );

    const sessionPayload = { ...payload, ...session, tokenVersion: AUTH_TOKEN_VERSION };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...sessionPayload, tokenPurpose: AUTH_TOKEN_PURPOSE.ACCESS, jti: nanoid(32) },
        {
          expiresIn: accessExpiresIn ?? this.configService.get<string>("jwt.expirationTime"),
          secret: this.configService.get<string>("jwt.secret"),
        },
      ),
      this.jwtService.signAsync(
        { ...sessionPayload, tokenPurpose: AUTH_TOKEN_PURPOSE.REFRESH, jti: nanoid(32) },
        {
          expiresIn: refreshExpiresInSeconds,
          secret: this.configService.get<string>("jwt.refreshSecret"),
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  async createSupportModeTokens(grantToken: string) {
    const session = await this.supportModeService.consumeGrantToken(grantToken);

    const tokens = await this.getSupportTokensForSession(session);

    return { ...tokens, session };
  }

  /**
   * Revokes the session and closes its sockets at once, across API instances, so a logged-out
   * socket stops receiving pushes. The sockets close even if recording the revocation fails; the
   * outbox event closes any socket this call could not reach.
   */
  async revokeSessionAndCloseSockets(user: CurrentUserType) {
    try {
      await this.sessionService.revokeSession(user);
    } finally {
      if (user.sessionId) this.wsGateway.disconnectSession(user.sessionId);
    }
  }

  async revokeSupportSession(sessionId: string) {
    await this.supportModeService.revokeSession(sessionId);
    await this.sessionService.revokeSupportSessionMfaAssurance(sessionId);
  }

  public async forgotPassword(email: string) {
    await this.loginMethodsService.assertLoginMethodEnabled(LOGIN_METHODS.PASSWORD);
    try {
      await this.userPasswordEmailService.sendForgotPasswordEmail(email);
    } catch {
      return;
    }
  }

  public async createPassword(data: CreatePasswordBody) {
    await this.loginMethodsService.assertLoginMethodEnabled(LOGIN_METHODS.PASSWORD);
    const { createToken: token, password, language } = data;
    const createToken = await this.createPasswordService.getOneByToken(token);

    const [existingUser] = await this.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        archived: users.archived,
        avatarReference: users.avatarReference,
        deletedAt: users.deletedAt,
      })
      .from(users)
      .where(eq(users.id, createToken.userId));

    if (!existingUser) throw new NotFoundException("adminUserView.error.userNotFound");

    const hashedPassword = await hashPassword(password);

    await this.db
      .insert(credentials)
      .values({ userId: createToken.userId, password: hashedPassword });
    await this.createPasswordService.deleteToken(createToken.id);

    const { roleSlugs } = await this.permissionsService.getUserAccess(createToken.userId);

    await this.settingsService.createSettingsIfNotExists(createToken.userId, roleSlugs, {
      language,
    });

    await this.outboxPublisher.publish(new UserPasswordCreatedEvent({ ...existingUser }));

    return existingUser;
  }

  public async resetPassword(token: string, newPassword: string) {
    await this.loginMethodsService.assertLoginMethodEnabled(LOGIN_METHODS.PASSWORD);
    const resetToken = await this.resetPasswordService.getOneByToken(token);

    await this.userService.resetPassword(resetToken.userId, newPassword);
    await this.resetPasswordService.deleteToken(resetToken.id);
  }

  private async fetchExpiredTokens() {
    return this.db
      .select({
        userId: createTokens.userId,
        email: users.email,
        id: createTokens.id,
        tokenExpiryDate: createTokens.expiryDate,
        reminderCount: createTokens.reminderCount,
      })
      .from(createTokens)
      .leftJoin(credentials, eq(createTokens.userId, credentials.userId))
      .innerJoin(users, eq(createTokens.userId, users.id))
      .where(
        and(
          isNull(credentials.userId),
          lte(
            sql`DATE(
            ${createTokens.expiryDate}
            )`,
            sql`CURRENT_DATE`,
          ),
          lt(createTokens.reminderCount, 3),
        ),
      );
  }

  public async checkTokenExpiryAndSendEmail() {
    const expiryTokens = await this.fetchExpiredTokens();
    for (const { id, userId, reminderCount } of expiryTokens) {
      const user = await this.userService.getUserById(userId);
      const branding = await this.emailService.getDefaultEmailProperties(user.tenantId, userId);
      const origin = await this.resolveTenantOrigin(user.tenantId);
      await this.db.transaction(async (tx) => {
        const accountActionIntentId =
          await this.notificationAccountActionService.createNotificationAccountActionIntent(
            {
              userId,
              kind: "create_password",
              applicationOrigin: origin,
              tokenTtlMs: 86400000,
              reminderCount: reminderCount + 1,
              revokePreviousPasswordSetupTokens: true,
            },
            tx,
          );
        await this.outboxPublisher.publish(
          createUserNotificationEvent({
            kind: AUTOMATION_EVENT_KINDS.PASSWORD_REMINDER,
            occurrenceId: `password-reminder:${id}:${reminderCount + 1}:${new Date()
              .toISOString()
              .slice(0, 10)}`,
            user,
            language: branding.language,
            accountActionIntentId,
          }),
          tx,
        );
      });
    }
  }

  public async handleProviderLoginCallback(userCallback: ProviderLoginUserType) {
    if (!userCallback) {
      throw new UnauthorizedException("User data is missing");
    }

    const { inviteOnlyRegistration } = await this.settingsService.getGlobalSettings();
    let user = await this.findProviderLoginUser(userCallback);

    if (user?.archived) {
      throw new UnauthorizedException("user.error.archived");
    }

    if (!user && inviteOnlyRegistration) {
      throw new UnauthorizedException("inviteOnlyRegistrationView.toast.registerRedirect");
    }

    if (!user && !inviteOnlyRegistration) {
      user = await this.userService.createUser(
        {
          email: userCallback.email,
          firstName: userCallback.firstName,
          lastName: userCallback.lastName,
          roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
        },
        undefined,
        { flowType: USER_CREATION_FLOW_TYPE.PASSWORD_REMINDER },
      );
    }

    const tokens = await this.getTokens(user, {
      loginMethod: USER_LOGIN_METHOD.PROVIDER,
      rememberMe: true,
    });
    const { roleSlugs, permissions } = await this.permissionsService.getUserAccess(user.id);

    const actor: ActorUserType = {
      userId: user.id,
      email: user.email,
      roleSlugs,
      permissions,
      tenantId: user.tenantId,
    };

    if (!tokens.shouldVerifyMFA)
      await this.outboxPublisher.publish(
        new UserLoginEvent({ userId: user.id, method: USER_LOGIN_METHOD.PROVIDER, actor }),
      );

    return tokens;
  }

  /**
   * A user linked by directory sync is found by the account ID the provider verified, so an
   * email renamed in the directory keeps signing in to the same account. An email match that is
   * linked to another account of the same provider is refused, so a reused address cannot take
   * over the previous owner's account.
   */
  private async findProviderLoginUser({ email, identity }: ProviderLoginUserType) {
    const linkedUser = identity
      ? await this.userExternalIdentityRepository.findUserByExternalIdentity(
          identity.provider,
          identity.externalId,
        )
      : null;

    if (linkedUser) return linkedUser;

    const [userWithEmail] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)));

    if (!userWithEmail || !identity) return userWithEmail;

    const linkedIdentity = await this.userExternalIdentityRepository.findIdentityByUserId(
      userWithEmail.id,
    );

    if (linkedIdentity?.provider === identity.provider) {
      throw new UnauthorizedException("common.toast.noAccess");
    }

    return userWithEmail;
  }

  async getSessionStatus(user: CurrentUserType) {
    if (user.isSupportMode) return { status: AUTH_SESSION_STATUS.AUTHENTICATED };

    const policy = await this.sessionService.getUserMfaPolicy(user.tenantId, user.userId);

    if (user.tokenPurpose === AUTH_TOKEN_PURPOSE.MFA || (policy.required && !user.mfaVerified)) {
      return {
        status: AUTH_SESSION_STATUS.MFA_REQUIRED,
        setupRequired: !policy.enabled,
        expiresAt: user.exp,
      };
    }

    return { status: AUTH_SESSION_STATUS.AUTHENTICATED };
  }

  /** Swaps a full session for a pending MFA challenge, e.g. before enrolling MFA from settings. */
  async startMfaChallenge(user: CurrentUserType, response: Response) {
    if (user.isSupportMode) throw new ForbiddenException(AUTH_ERROR_KEYS.MFA_REQUIRED);

    if (user.tokenPurpose === AUTH_TOKEN_PURPOSE.MFA) return user;

    // A session that has already verified MFA is never downgraded into a new challenge.
    if (user.mfaVerified) return user;

    const tokens = await this.sessionService.createMfaChallenge(user, {
      rememberMe: user.rememberMe,
      sessionVersion: user.sessionVersion,
    });

    await this.revokeSessionAndCloseSockets(user);
    this.tokenService.setTemporaryTokenCookies(response, tokens.accessToken);

    return this.sessionService.verifySessionToken(
      tokens.accessToken,
      AUTH_TOKEN_PURPOSE.ACCESS,
      true,
    );
  }

  async generateMFASecret(currentUser: CurrentUserType, response: Response) {
    if (currentUser.isSupportMode) throw new ForbiddenException(AUTH_ERROR_KEYS.MFA_REQUIRED);

    const policy = await this.sessionService.getUserMfaPolicy(
      currentUser.tenantId,
      currentUser.userId,
    );

    if (policy.enabled) throw new ForbiddenException(AUTH_ERROR_KEYS.MFA_ALREADY_ENABLED);

    const user = await this.startMfaChallenge(currentUser, response);
    const secret = await this.sessionService.getOrCreateMfaEnrollmentSecret(user);

    return { secret, otpauth: await this.buildMfaOtpAuthUri(user.email, secret) };
  }

  async verifyMFACode(currentUser: CurrentUserType, token: string, response: Response) {
    if (currentUser.isSupportMode) throw new ForbiddenException(AUTH_ERROR_KEYS.MFA_REQUIRED);

    const context = await this.sessionService.verifyAndConsumeMfaChallenge(currentUser, token);
    const user = await this.userService.getUserById(currentUser.userId);

    const { refreshToken, accessToken } = await this.getTokens(user, {
      ...context,
      mfaVerified: true,
    });

    const { permissions, roleSlugs } = await this.permissionsService.getUserAccess(user.id);

    await this.outboxPublisher.publish(
      new UserLoginEvent({
        userId: user.id,
        method: context.loginMethod ?? USER_LOGIN_METHOD.PASSWORD,
        actor: {
          userId: user.id,
          tenantId: user.tenantId,
          email: user.email,
          permissions,
          roleSlugs,
        },
      }),
    );
    this.tokenService.clearTokenCookies(response);
    this.tokenService.setTokenCookies(response, accessToken, refreshToken, context.rememberMe);

    return true;
  }

  async createMagicLink(email: string) {
    await this.loginMethodsService.assertLoginMethodEnabled(LOGIN_METHODS.MAGIC_LINK);
    try {
      const user = await this.userService.getUserByEmail(email);

      if (!user || user.archived) return;

      const branding = await this.emailService.getDefaultEmailProperties(user.tenantId, user.id);
      const origin = await this.resolveTenantOrigin(user.tenantId);
      await this.db.transaction(async (tx) => {
        const accountActionIntentId =
          await this.notificationAccountActionService.createNotificationAccountActionIntent(
            {
              userId: user.id,
              kind: NOTIFICATION_ACCOUNT_ACTION_KINDS.SIGN_IN,
              recipientEmail: user.email,
              applicationOrigin: origin,
              tokenTtlMs: MAGIC_LINK_EXPIRATION_TIME,
            },
            tx,
          );
        await this.outboxPublisher.publish(
          createUserNotificationEvent({
            kind: AUTOMATION_EVENT_KINDS.MAGIC_LINK,
            user,
            language: branding.language,
            accountActionIntentId,
          }),
          tx,
        );
      });
    } catch {
      return;
    }
  }

  async handleMagicLinkLogin(response: Response, token: string) {
    await this.loginMethodsService.assertLoginMethodEnabled(LOGIN_METHODS.MAGIC_LINK);

    const dateNow = new Date();

    const hashedToken = hashToken(token);

    const { user, accessToken, refreshToken, shouldVerifyMFA } = await this.db.transaction(
      async (trx) => {
        const [magicLinkToken] = await trx
          .select()
          .from(magicLinkTokens)
          .where(eq(magicLinkTokens.tokenHash, hashedToken))
          .limit(1)
          .for("update");

        if (!magicLinkToken) throw new UnauthorizedException("magicLink.error.invalidToken");

        if (magicLinkToken.expiryDate < dateNow)
          throw new UnauthorizedException("magicLink.error.expiredToken");

        const [currentAccount] = await trx
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, magicLinkToken.userId))
          .for("update");

        if (!currentAccount) throw new UnauthorizedException("magicLink.error.invalidToken");

        const user = await this.userService.getUserById(magicLinkToken.userId);

        if (user.archived) throw new UnauthorizedException("user.error.archived");

        const [accountAction] = await trx
          .select({ recipientEmail: notificationAccountActionIntents.recipientEmail })
          .from(notificationAccountActionIntents)
          .where(
            and(
              eq(notificationAccountActionIntents.authTokenId, magicLinkToken.id),
              eq(notificationAccountActionIntents.userId, user.id),
              eq(notificationAccountActionIntents.kind, NOTIFICATION_ACCOUNT_ACTION_KINDS.SIGN_IN),
            ),
          )
          .limit(1);

        if (accountAction && accountAction.recipientEmail !== currentAccount.email) {
          throw new UnauthorizedException("magicLink.error.invalidToken");
        }

        await trx.delete(magicLinkTokens).where(eq(magicLinkTokens.id, magicLinkToken.id));

        const { refreshToken, accessToken, shouldVerifyMFA } = await this.getTokens(user, {
          rememberMe: true,
          loginMethod: USER_LOGIN_METHOD.MAGIC_LINK,
        });

        return { user, accessToken, refreshToken, shouldVerifyMFA };
      },
    );

    const { id: userId, email } = user;
    const { roleSlugs, permissions } = await this.permissionsService.getUserAccess(userId);

    const onboardingStatus = await this.userService.getAllOnboardingStatus(userId);

    if (!shouldVerifyMFA)
      await this.outboxPublisher.publish(
        new UserLoginEvent({
          userId,
          method: USER_LOGIN_METHOD.MAGIC_LINK,
          actor: {
            userId,
            email,
            roleSlugs,
            permissions,
            tenantId: user.tenantId,
          },
        }),
      );

    const isManagingTenantAdmin = await this.isManagingTenantAdmin(user.tenantId, permissions);

    if (shouldVerifyMFA) {
      this.tokenService.setTemporaryTokenCookies(response, accessToken, refreshToken);

      return {
        ...user,
        shouldVerifyMFA: true,
        requiresPasswordChange: user.requiresPasswordChange ?? false,
        onboardingStatus,
        isManagingTenantAdmin,
      };
    }

    this.tokenService.setTokenCookies(response, accessToken, refreshToken, true);

    return {
      ...user,
      shouldVerifyMFA: false,
      requiresPasswordChange: user.requiresPasswordChange ?? false,
      onboardingStatus,
      isManagingTenantAdmin,
    };
  }

  private async isManagingTenantAdmin(
    tenantId: UUIDType,
    permissions: PermissionKey[],
  ): Promise<boolean> {
    if (!permissions.includes(PERMISSIONS.TENANT_MANAGE)) return false;

    const [tenant] = await this.db
      .select({ isManaging: tenants.isManaging })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    return Boolean(tenant?.isManaging);
  }

  private async getMfaIssuerName(): Promise<string> {
    const { companyInformation } = await this.settingsService.getGlobalSettings();
    const companyName = companyInformation?.companyName;

    return companyName || "Mentingo";
  }

  private async buildMfaOtpAuthUri(email: string, secret: string): Promise<string> {
    const issuer = await this.getMfaIssuerName();

    return `otpauth://totp/${encodeURIComponent(
      `${issuer}:${email}`,
    )}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
  }

  private async getOnboardingStatus(userId: UUIDType, db?: DatabasePg) {
    const dbInstance = db ?? this.db;

    const [onboardingStatus] = await dbInstance
      .select()
      .from(userOnboarding)
      .where(eq(userOnboarding.userId, userId))
      .limit(1);

    return onboardingStatus;
  }

  private async resolveTenantOrigin(tenantId: UUIDType): Promise<string> {
    const [tenant] = await this.dbAdmin
      .select({ host: tenants.host })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    return tenant?.host || CORS_ORIGIN;
  }

  async createMagicLinkToken(userId: UUIDType): Promise<string> {
    const token = nanoid(64);
    const hashedToken = hashToken(token);

    const expiryDate = new Date();
    expiryDate.setTime(expiryDate.getTime() + MAGIC_LINK_EXPIRATION_TIME);

    await this.db
      .insert(magicLinkTokens)
      .values({
        userId,
        tokenHash: hashedToken,
        expiryDate,
      })
      .returning();

    return token;
  }

  async handleFailedLogin(loginFailedData: UserLoginFailedData) {
    await this.outboxPublisher.publish(new UserLoginFailedEvent(loginFailedData));
  }

  async handleAuthFailed(data: AuthFailedData) {
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        tenantId: users.tenantId,
      })
      .from(users)
      .where(and(eq(users.email, data.email), isNull(users.deletedAt)))
      .limit(1);

    if (!user) return;

    const userAcesses = await this.permissionsService.getUserAccess(user.id);

    await this.handleFailedLogin({
      userId: user.id,
      method: data.method,
      actor: {
        userId: user.id,
        email: user.email,
        roleSlugs: userAcesses.roleSlugs,
        permissions: userAcesses.permissions,
        tenantId: user.tenantId,
      },
      error: data.error,
    });
  }
}
