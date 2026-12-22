import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { useChangePassword } from "~/api/mutations/useChangePassword";
import { usePasswordStatusSuspense } from "~/api/queries";
import PasswordValidationDisplay from "~/components/PasswordValidation/PasswordValidationDisplay";
import { Button } from "~/components/ui/button";
import { FormValidationError } from "~/components/ui/form-validation-error";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../components/SettingsSection";
import { passwordSchema } from "../schema/password.schema";

import type { ChangePasswordBody } from "~/api/generated-api";

const getChangePasswordSchema = (hasPassword: boolean) =>
  z
    .object({
      oldPassword: hasPassword
        ? z.string().min(1, "changePasswordView.validation.oldPassword")
        : z.string().optional(),
      newPassword: passwordSchema,
      confirmPassword: z.string(),
    })
    .refine(({ newPassword, confirmPassword }) => newPassword === confirmPassword, {
      path: ["confirmPassword"],
      message: "changePasswordView.validation.passwordsDontMatch",
    });

export default function ChangePasswordForm() {
  const { mutateAsync: changePassword } = useChangePassword();
  const { t } = useTranslation();

  const {
    data: { hasPassword },
  } = usePasswordStatusSuspense();

  const changePasswordSchema = useMemo(() => getChangePasswordSchema(hasPassword), [hasPassword]);

  const methods = useForm<ChangePasswordBody>({
    resolver: zodResolver(changePasswordSchema),
    mode: "onChange",
    defaultValues: {
      oldPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isValid, isSubmitting },
  } = methods;

  const onSubmit = async (data: ChangePasswordBody) => {
    const passwordData = hasPassword
      ? data
      : {
          newPassword: data.newPassword,
          confirmPassword: data.confirmPassword,
        };

    try {
      await changePassword({ data: passwordData, hasPassword });
      reset();
    } catch {
      // The mutation hook shows the error; the entered values stay in the form for a retry.
    }
  };

  return (
    <FormProvider {...methods}>
      <form id="change-password" onSubmit={handleSubmit(onSubmit)}>
        <SettingsSection
          title={t(
            hasPassword ? "changePasswordView.header" : "changePasswordView.setPasswordHeader",
          )}
          description={t(
            hasPassword
              ? "changePasswordView.subHeader"
              : "changePasswordView.setPasswordSubHeader",
          )}
          contentClassName="grid grid-cols-1 gap-mds-16 md:grid-cols-2"
          footer={
            <Button
              disabled={!isValid || isSubmitting}
              type="submit"
              data-testid={SETTINGS_PAGE_HANDLES.PASSWORD_SAVE}
            >
              {t("common.button.save")}
            </Button>
          }
        >
          {hasPassword && (
            <div className="flex flex-col gap-mds-8 md:col-span-2">
              <Label htmlFor="oldPassword" className="text-sm font-semibold text-mds-text">
                {t("changePasswordView.field.oldPassword")}
              </Label>
              <Input
                id="oldPassword"
                type="password"
                data-testid={SETTINGS_PAGE_HANDLES.PASSWORD_OLD}
                className={cn({
                  "border-red-500 focus:!ring-red-500": errors.oldPassword,
                })}
                {...register("oldPassword")}
              />
              {errors.oldPassword?.message && (
                <FormValidationError message={t(errors.oldPassword.message)} />
              )}
            </div>
          )}

          <div className="flex flex-col gap-mds-8">
            <Label htmlFor="newPassword" className="text-sm font-semibold text-mds-text">
              {t("changePasswordView.field.newPassword")}
            </Label>
            <Input
              id="newPassword"
              type="password"
              data-testid={SETTINGS_PAGE_HANDLES.PASSWORD_NEW}
              className={cn({
                "border-red-500 focus:!ring-red-500": errors.newPassword,
              })}
              {...register("newPassword")}
            />
          </div>

          <div className="flex flex-col gap-mds-8">
            <Label htmlFor="confirmPassword" className="text-sm font-semibold text-mds-text">
              {t("changePasswordView.field.confirmPassword")}
            </Label>
            <Input
              id="confirmPassword"
              type="password"
              data-testid={SETTINGS_PAGE_HANDLES.PASSWORD_CONFIRM}
              className={cn({
                "border-red-500 focus:!ring-red-500": errors.confirmPassword,
              })}
              {...register("confirmPassword")}
            />
          </div>

          <div id="password-hints" className="md:col-span-2">
            <PasswordValidationDisplay fieldName="newPassword" confirmFieldName="confirmPassword" />
          </div>
        </SettingsSection>
      </form>
    </FormProvider>
  );
}
