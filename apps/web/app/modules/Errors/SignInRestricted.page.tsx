import { AUTH_ERROR_KEYS } from "@repo/shared";
import { useTranslation } from "react-i18next";

import ErrorPage from "~/components/ErrorPage/ErrorPage";
import { authService } from "~/modules/Auth/authService";
import { LOGIN_URL } from "~/modules/Auth/constants";

export default function SignInRestrictedPage() {
  const { t } = useTranslation();

  // The kept-out session has to go first, or the sign-in page would lead straight back here.
  const signInWithAnotherAccount = async () => {
    await authService.logoutFromServer();
    window.location.assign(LOGIN_URL);
  };

  return (
    <ErrorPage
      title={t("signInRestricted.title")}
      description={t(AUTH_ERROR_KEYS.USER_LIMIT_EXCEEDED)}
      actionLabel={t("signInRestricted.action")}
      onAction={signInWithAnotherAccount}
    />
  );
}
