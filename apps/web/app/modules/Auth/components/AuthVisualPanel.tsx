import { useTranslation } from "react-i18next";

import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { cn } from "~/lib/utils";

import { LOGIN_PAGE_HANDLES } from "../../../../e2e/data/auth/handles";

/**
 * The right half of the sign-in pages: the organisation's background image, or its brand colour.
 * On small screens only the image is kept, behind the form.
 */
export function AuthVisualPanel() {
  const { t } = useTranslation();
  const { data: globalSettings } = useGlobalSettings();
  const backgroundUrl = globalSettings?.loginBackgroundImageS3Key;

  return (
    <aside
      data-testid={backgroundUrl ? LOGIN_PAGE_HANDLES.BACKGROUND : undefined}
      style={backgroundUrl ? { backgroundImage: `url(${backgroundUrl})` } : undefined}
      className={cn(
        "bg-cover bg-center lg:relative lg:z-auto lg:m-mds-16 lg:flex lg:items-end lg:overflow-hidden lg:rounded-mds-card",
        { "fixed inset-0 -z-10": backgroundUrl, "hidden bg-brand text-contrast": !backgroundUrl },
      )}
    >
      {!backgroundUrl && (
        <div className="p-mds-48">
          <p className="max-w-xl font-mds-display text-mds-h2 font-semibold">
            {t("loginView.panel.title")}
          </p>
          <p className="mt-mds-16 max-w-md text-mds-body">{t("loginView.panel.description")}</p>
        </div>
      )}
    </aside>
  );
}
