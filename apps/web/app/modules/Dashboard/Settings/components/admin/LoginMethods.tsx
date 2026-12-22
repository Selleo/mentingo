import { Link } from "@remix-run/react";
import { LOGIN_METHODS, OAUTH_LOGIN_METHODS } from "@repo/shared";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useUpdateLoginMethod } from "~/api/mutations/admin/useUpdateLoginMethod";
import { useLoginMethodSetup } from "~/api/queries/admin/useLoginMethodSetup";
import { Icon } from "~/components/Icon";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { OAUTH_LOGIN_METHOD_ENV_GROUP_IDS } from "~/modules/Admin/Envs/Envs.constants";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import type { LoginMethod, OAuthLoginMethod } from "@repo/shared";
import type { GetLoginMethodSetupResponse } from "~/api/generated-api";

type LoginMethodSetup = GetLoginMethodSetupResponse["data"];

const OAUTH_LOGIN_METHOD_VALUES: readonly LoginMethod[] = Object.values(OAUTH_LOGIN_METHODS);

const isOAuthLoginMethod = (method: LoginMethod): method is OAuthLoginMethod =>
  OAUTH_LOGIN_METHOD_VALUES.includes(method);

const isMissingProviderCredentials = (method: LoginMethod, setup?: LoginMethodSetup) =>
  isOAuthLoginMethod(method) && Boolean(setup?.missingCredentials[method].length);

const LOGIN_METHOD_ICON_CLASS_NAME = "size-5 shrink-0";

const LOGIN_METHOD_DISPLAY_ORDER: readonly LoginMethod[] = [
  LOGIN_METHODS.PASSWORD,
  LOGIN_METHODS.MAGIC_LINK,
  LOGIN_METHODS.GOOGLE,
  LOGIN_METHODS.MICROSOFT,
  LOGIN_METHODS.SLACK,
  LOGIN_METHODS.ENTRA_ID,
];

const renderLoginMethodIcon = (method: LoginMethod) =>
  match(method)
    .with(LOGIN_METHODS.GOOGLE, () => (
      <Icon name="Google" className={LOGIN_METHOD_ICON_CLASS_NAME} />
    ))
    .with(LOGIN_METHODS.MICROSOFT, () => (
      <Icon name="Microsoft" className={LOGIN_METHOD_ICON_CLASS_NAME} />
    ))
    .with(LOGIN_METHODS.SLACK, () => <Icon name="Slack" className={LOGIN_METHOD_ICON_CLASS_NAME} />)
    .with(LOGIN_METHODS.ENTRA_ID, () => (
      <Icon name="EntraId" className={LOGIN_METHOD_ICON_CLASS_NAME} />
    ))
    .with(LOGIN_METHODS.MAGIC_LINK, () => (
      <Icon name="WandSparkles" className={LOGIN_METHOD_ICON_CLASS_NAME} />
    ))
    .with(LOGIN_METHODS.PASSWORD, () => <LockKeyhole className={LOGIN_METHOD_ICON_CLASS_NAME} />)
    .exhaustive();

export default function LoginMethods() {
  const { t } = useTranslation();

  const { data: loginMethodSetup, isError: isLoginMethodSetupError } = useLoginMethodSetup();
  const { mutate: updateLoginMethod, isPending: isUpdatingLoginMethod } = useUpdateLoginMethod();

  return (
    <SettingsSection
      id="login-methods"
      data-testid={SETTINGS_PAGE_HANDLES.LOGIN_METHODS_CARD}
      title={t("loginMethods.title")}
      description={t("loginMethods.description")}
      contentClassName="flex flex-col gap-mds-12"
    >
      {isLoginMethodSetupError && (
        <p role="alert" className="text-sm text-mds-text-error">
          {t("loginMethods.errors.load")}
        </p>
      )}
      {LOGIN_METHOD_DISPLAY_ORDER.map((method) => {
        const isEnabled = loginMethodSetup?.methods[method] ?? false;
        const isMissingCredentials = isMissingProviderCredentials(method, loginMethodSetup);
        const isEnableBlocked = isMissingCredentials && !isEnabled;

        return (
          <div
            className="flex items-center justify-between gap-mds-12 rounded-mds-field border border-mds-border bg-mds-bg-surface px-mds-16 py-mds-12"
            key={method}
          >
            <div className="flex min-w-0 items-center gap-mds-12">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-mds-field bg-mds-bg-subtle text-mds-text">
                {renderLoginMethodIcon(method)}
              </span>
              <div className="flex min-w-0 flex-col gap-mds-4">
                <Label
                  htmlFor={`login-method-${method}`}
                  className="text-sm font-semibold text-mds-text"
                >
                  {t(`loginMethods.${method}`)}
                </Label>
                <p className="text-xs text-mds-text-muted">
                  {isEnableBlocked
                    ? t("loginMethods.requiresConfiguration")
                    : t(`loginMethods.methodDescriptions.${method}`)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-mds-16">
              {isOAuthLoginMethod(method) && isMissingCredentials && (
                <Link
                  to={`/admin/envs#${OAUTH_LOGIN_METHOD_ENV_GROUP_IDS[method]}`}
                  data-testid={SETTINGS_PAGE_HANDLES.loginMethodEnvsLink(method)}
                  className="inline-flex items-center gap-mds-4 whitespace-nowrap text-sm font-semibold text-primary-700 hover:text-primary-800"
                >
                  {t("loginMethods.goToConfiguration")}
                  <ArrowRight className="size-mds-icon-sm" aria-hidden="true" />
                </Link>
              )}
              {!isEnableBlocked && (
                <Switch
                  id={`login-method-${method}`}
                  data-testid={SETTINGS_PAGE_HANDLES.loginMethodSwitch(method)}
                  checked={isEnabled}
                  disabled={!loginMethodSetup || isUpdatingLoginMethod}
                  onCheckedChange={(enabled) => updateLoginMethod({ method, enabled })}
                />
              )}
            </div>
          </div>
        );
      })}
    </SettingsSection>
  );
}
