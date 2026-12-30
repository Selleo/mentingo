import { MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES, formatFileSize } from "@repo/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { useUploadPlatformSimpleLogo } from "~/api/mutations/admin/useUploadPlatformSimpleLogo";
import { usePlatformSimpleLogo } from "~/api/queries";
import { Icon } from "~/components/Icon";
import { useHandleImageUpload } from "~/hooks/useHandleImageUpload";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";
import { BrandingImageAction, BrandingImageTile } from "../components/admin/BrandingImageTile";

export const PlatformSimpleLogoForm = () => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { data: currentLogoUrl } = usePlatformSimpleLogo();
  const { mutateAsync: uploadLogo, isPending } = useUploadPlatformSimpleLogo();

  const {
    imageUrl: logoUrl,
    isUploading,
    handleImageUpload,
    removeImage,
  } = useHandleImageUpload({
    onUpload: async (file) => {
      await uploadLogo({ logo: file });
    },
    onRemove: async () => {
      await uploadLogo({ logo: null });
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    initialImageUrl: typeof currentLogoUrl === "string" ? currentLogoUrl : null,
    uploadSuccessMessage: t("platformSimpleLogo.toast.logoUploadedSuccessfully"),
    removeSuccessMessage: t("platformSimpleLogo.toast.logoRemovedSuccessfully"),
    uploadErrorMessage: t("platformSimpleLogo.toast.logoFetchError"),
    removeErrorMessage: t("platformSimpleLogo.toast.logoFetchError"),
  });

  return (
    <BrandingImageTile
      testId={SETTINGS_PAGE_HANDLES.PLATFORM_SIMPLE_LOGO_CARD}
      title={t("platformSimpleLogo.header")}
      imageUrl={logoUrl}
      requirements={t("platformSimpleLogo.field.imageRequirements", {
        maxSize: formatFileSize(MAX_SETTINGS_IMAGE_FILE_SIZE_BYTES),
      })}
      isUploading={isUploading || isPending}
      onSelectFile={handleImageUpload}
      inputId="simple-logo"
      inputTestId={SETTINGS_PAGE_HANDLES.PLATFORM_SIMPLE_LOGO_INPUT}
      fileInputRef={fileInputRef}
      actions={
        logoUrl && (
          <BrandingImageAction
            label={t("platformSimpleLogo.button.removeLogo")}
            onClick={removeImage}
            testId={SETTINGS_PAGE_HANDLES.PLATFORM_SIMPLE_LOGO_REMOVE}
            isDestructive
          >
            <Icon name="TrashIcon" className="size-4" />
          </BrandingImageAction>
        )
      }
    />
  );
};
