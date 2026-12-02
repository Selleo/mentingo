import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { credentials, userDetails, userOnboarding } from "src/storage/schema";

import type { OnboardingPages } from "@repo/shared";
import type {
  UserDetailsFieldUpdates,
  UserDetailsInsert,
} from "src/user/types/user-persistence.types";

/** A user's own account data: password credentials, public profile details and onboarding. */
@Injectable()
export class UserAccountRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async findCredentialByUserId(userId: UUIDType) {
    const [credential] = await this.db
      .select()
      .from(credentials)
      .where(eq(credentials.userId, userId));

    return credential;
  }

  async findCredentialIdByUserId(userId: UUIDType) {
    const [credential] = await this.db
      .select({ id: credentials.id })
      .from(credentials)
      .where(eq(credentials.userId, userId))
      .limit(1);

    return credential;
  }

  async updatePassword(userId: UUIDType, hashedPassword: string) {
    await this.db
      .update(credentials)
      .set({ password: hashedPassword, requiresPasswordChange: false })
      .where(eq(credentials.userId, userId));
  }

  async insertCredential(
    userId: UUIDType,
    hashedPassword: string,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance.insert(credentials).values({ userId, password: hashedPassword });
  }

  async upsertUserDetails(details: UserDetailsInsert) {
    const { userId: _userId, ...detailFields } = details;

    const [upsertedDetails] = await this.db
      .insert(userDetails)
      .values(details)
      .onConflictDoUpdate({ target: userDetails.userId, set: detailFields })
      .returning();

    return upsertedDetails;
  }

  async insertUserDetails(details: UserDetailsInsert, dbInstance: DatabasePg = this.db) {
    await dbInstance.insert(userDetails).values(details);
  }

  async updateUserDetails(
    userId: UUIDType,
    updates: UserDetailsFieldUpdates,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance.update(userDetails).set(updates).where(eq(userDetails.userId, userId));
  }

  async findOnboarding(userId: UUIDType) {
    const [onboarding] = await this.db
      .select()
      .from(userOnboarding)
      .where(eq(userOnboarding.userId, userId))
      .limit(1);

    return onboarding;
  }

  async insertOnboarding(userId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance.insert(userOnboarding).values({ userId });
  }

  async insertOnboardingWithCompletedPage(userId: UUIDType, page: OnboardingPages) {
    const [onboarding] = await this.db
      .insert(userOnboarding)
      .values({ userId, [page]: true })
      .returning();

    return onboarding;
  }

  async updateOnboardingPages(userId: UUIDType, pages: Partial<Record<OnboardingPages, boolean>>) {
    const [onboarding] = await this.db
      .update(userOnboarding)
      .set(pages)
      .where(eq(userOnboarding.userId, userId))
      .returning();

    return onboarding;
  }
}
