import { useTranslation } from "react-i18next";

export function CaptionProgress({
  stage = "processing",
}: {
  stage?: "waiting" | "processing" | "translating";
}) {
  const { t } = useTranslation();
  return (
    <span role="status" className="loading-text-shimmer inline-block text-xs font-medium">
      {t(`videoText.${stage}`)}
    </span>
  );
}
