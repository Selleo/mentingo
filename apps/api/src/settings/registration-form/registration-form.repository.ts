import { Inject, Injectable } from "@nestjs/common";
import { FORM_TYPES } from "@repo/shared";
import { and, asc, eq, getTableColumns } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { LocalizationService } from "src/localization/localization.service";
import { DB } from "src/storage/db/db.providers";
import { formFields, forms } from "src/storage/schema";

import type { SupportedLanguages } from "@repo/shared";
import type { PgInsertValue, PgUpdateSetSource } from "drizzle-orm/pg-core";
import type { UUIDType } from "src/common";
import type { LocalizedRegistrationFormField } from "src/settings/schemas/registration-form.schema";
import type { RegistrationFormFieldDbModel } from "src/settings/types/registration-form.types";

export type RegistrationFormFieldValues = Omit<
  PgInsertValue<typeof formFields>,
  "id" | "formId" | "tenantId" | "createdAt" | "updatedAt"
>;

@Injectable()
export class RegistrationFormRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
  ) {}

  async runInTransaction<T>(callback: (transaction: DatabasePg) => Promise<T>) {
    return this.db.transaction(callback);
  }

  async findActiveRegistrationFormId(dbInstance: DatabasePg = this.db): Promise<UUIDType | null> {
    const [registrationForm] = await dbInstance
      .select({ id: forms.id })
      .from(forms)
      .where(and(eq(forms.type, FORM_TYPES.REGISTRATION), eq(forms.isActive, true)));

    return registrationForm?.id ?? null;
  }

  async insertActiveRegistrationForm(transaction: DatabasePg): Promise<UUIDType> {
    const [registrationForm] = await transaction
      .insert(forms)
      .values({ type: FORM_TYPES.REGISTRATION, isActive: true })
      .returning({ id: forms.id });

    return registrationForm.id;
  }

  async findRegistrationFormFields(
    formId: UUIDType,
    { includeArchived }: { includeArchived: boolean },
    dbInstance: DatabasePg = this.db,
  ): Promise<RegistrationFormFieldDbModel[]> {
    return dbInstance
      .select()
      .from(formFields)
      .where(
        and(
          eq(formFields.formId, formId),
          includeArchived ? undefined : eq(formFields.archived, false),
        ),
      )
      .orderBy(asc(formFields.displayOrder), asc(formFields.createdAt));
  }

  async findLocalizedRegistrationFormFields(
    formId: UUIDType,
    language: SupportedLanguages,
    dbInstance: DatabasePg = this.db,
  ): Promise<LocalizedRegistrationFormField[]> {
    return dbInstance
      .select({
        ...getTableColumns(formFields),
        label: this.localizationService.getLocalizedSqlField(
          formFields.label,
          language,
          formFields,
        ),
      })
      .from(formFields)
      .where(and(eq(formFields.formId, formId), eq(formFields.archived, false)))
      .orderBy(asc(formFields.displayOrder), asc(formFields.createdAt));
  }

  async findRegistrationFormFieldLocales(formId: UUIDType, transaction: DatabasePg) {
    return transaction
      .select({
        id: formFields.id,
        baseLanguage: formFields.baseLanguage,
        availableLocales: formFields.availableLocales,
      })
      .from(formFields)
      .where(eq(formFields.formId, formId));
  }

  async insertRegistrationFormField(
    formId: UUIDType,
    fieldValues: RegistrationFormFieldValues,
    transaction: DatabasePg,
  ) {
    await transaction.insert(formFields).values({ ...fieldValues, formId });
  }

  async updateRegistrationFormField(
    fieldId: UUIDType,
    fieldValues: PgUpdateSetSource<typeof formFields>,
    transaction: DatabasePg,
  ) {
    await transaction.update(formFields).set(fieldValues).where(eq(formFields.id, fieldId));
  }

  async findRegistrationFormFieldIdsInDisplayOrder(
    formId: UUIDType,
    transaction: DatabasePg,
  ): Promise<{ id: UUIDType; displayOrder: number }[]> {
    return transaction
      .select({ id: formFields.id, displayOrder: formFields.displayOrder })
      .from(formFields)
      .where(eq(formFields.formId, formId))
      .orderBy(asc(formFields.displayOrder), asc(formFields.createdAt));
  }
}
