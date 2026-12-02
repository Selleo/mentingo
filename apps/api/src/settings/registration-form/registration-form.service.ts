import { Injectable } from "@nestjs/common";
import { SUPPORTED_LANGUAGES } from "@repo/shared";

import { buildJsonbFieldWithMultipleEntries } from "src/common/helpers/sqlHelpers";

import { RegistrationFormRepository } from "./registration-form.repository";

import type {
  LocalizedRegistrationFormResponse,
  RegistrationFormResponse,
  UpdateRegistrationFormBody,
  UpsertRegistrationFormField,
} from "../schemas/registration-form.schema";
import type { SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";

type StoredFieldLocales = Awaited<
  ReturnType<RegistrationFormRepository["findRegistrationFormFieldLocales"]>
>[number];

@Injectable()
export class RegistrationFormService {
  constructor(private readonly registrationFormRepository: RegistrationFormRepository) {}

  async getRegistrationForm(dbInstance?: DatabasePg): Promise<RegistrationFormResponse> {
    return { fields: await this.getRegistrationFormFields({ includeArchived: false }, dbInstance) };
  }

  async getAdminRegistrationForm(dbInstance?: DatabasePg): Promise<RegistrationFormResponse> {
    return { fields: await this.getRegistrationFormFields({ includeArchived: true }, dbInstance) };
  }

  async getLocalizedRegistrationForm(
    language: SupportedLanguages,
    dbInstance?: DatabasePg,
  ): Promise<LocalizedRegistrationFormResponse> {
    const formId = await this.registrationFormRepository.findActiveRegistrationFormId(dbInstance);
    if (!formId) return { fields: [] };

    return {
      fields: await this.registrationFormRepository.findLocalizedRegistrationFormFields(
        formId,
        language,
        dbInstance,
      ),
    };
  }

  /**
   * Upserts the submitted fields (matched by `id`), creating the active registration form on first
   * save, then renumbers every field's display order from zero.
   */
  async updateRegistrationForm(
    body: UpdateRegistrationFormBody,
  ): Promise<RegistrationFormResponse> {
    return this.registrationFormRepository.runInTransaction(async (transaction) => {
      const formId =
        (await this.registrationFormRepository.findActiveRegistrationFormId(transaction)) ??
        (await this.registrationFormRepository.insertActiveRegistrationForm(transaction));

      const storedFields = await this.registrationFormRepository.findRegistrationFormFieldLocales(
        formId,
        transaction,
      );
      const storedFieldsById = new Map(storedFields.map((field) => [field.id, field]));

      for (const field of body.fields) {
        await this.saveRegistrationFormField(
          formId,
          field,
          field.id ? storedFieldsById.get(field.id) : undefined,
          transaction,
        );
      }

      await this.renumberRegistrationFormFields(formId, transaction);

      return this.getAdminRegistrationForm(transaction);
    });
  }

  private async saveRegistrationFormField(
    formId: UUIDType,
    field: UpsertRegistrationFormField,
    storedField: StoredFieldLocales | undefined,
    transaction: DatabasePg,
  ) {
    const fieldValues = {
      type: field.type,
      label: buildJsonbFieldWithMultipleEntries(field.label),
      baseLanguage: field.baseLanguage ?? storedField?.baseLanguage ?? SUPPORTED_LANGUAGES.EN,
      availableLocales:
        field.availableLocales ??
        storedField?.availableLocales ??
        (Object.keys(field.label) as SupportedLanguages[]),
      required: field.required,
      displayOrder: field.displayOrder,
      archived: field.archived,
    };

    if (field.id && storedField) {
      await this.registrationFormRepository.updateRegistrationFormField(
        field.id,
        fieldValues,
        transaction,
      );
      return;
    }

    await this.registrationFormRepository.insertRegistrationFormField(
      formId,
      fieldValues,
      transaction,
    );
  }

  private async renumberRegistrationFormFields(formId: UUIDType, transaction: DatabasePg) {
    const fieldsInDisplayOrder =
      await this.registrationFormRepository.findRegistrationFormFieldIdsInDisplayOrder(
        formId,
        transaction,
      );

    for (const [position, field] of fieldsInDisplayOrder.entries()) {
      if (field.displayOrder === position) continue;

      await this.registrationFormRepository.updateRegistrationFormField(
        field.id,
        { displayOrder: position },
        transaction,
      );
    }
  }

  private async getRegistrationFormFields(
    { includeArchived }: { includeArchived: boolean },
    dbInstance?: DatabasePg,
  ) {
    const formId = await this.registrationFormRepository.findActiveRegistrationFormId(dbInstance);
    if (!formId) return [];

    return this.registrationFormRepository.findRegistrationFormFields(
      formId,
      { includeArchived },
      dbInstance,
    );
  }
}
