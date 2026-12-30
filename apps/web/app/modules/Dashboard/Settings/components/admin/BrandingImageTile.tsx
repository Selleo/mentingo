import { ALLOWED_IMAGE_FILE_EXTENSIONS } from "@repo/shared";
import { ImageIcon, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useRichTextMediaUrl } from "~/components/RichText/contentPolicyContext";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import type { DragEvent, ReactNode, RefObject } from "react";

type BrandingImageTileProps = {
  id?: string;
  testId: string;
  title: string;
  imageUrl: string | null;
  requirements: string;
  isUploading: boolean;
  onSelectFile: (file: File) => void;
  inputId: string;
  inputTestId: string;
  fileInputRef: RefObject<HTMLInputElement>;
  accept?: string;
  actions?: ReactNode;
};

export const BrandingImageTile = ({
  id,
  testId,
  title,
  imageUrl,
  requirements,
  isUploading,
  onSelectFile,
  inputId,
  inputTestId,
  fileInputRef,
  accept = ALLOWED_IMAGE_FILE_EXTENSIONS.join(","),
  actions,
}: BrandingImageTileProps) => {
  const { t } = useTranslation();
  const safeImageUrl = useRichTextMediaUrl(imageUrl ?? undefined);

  const statusLabel = isUploading
    ? t("common.other.uploadingImage")
    : t(imageUrl ? "brandingImages.currentImage" : "brandingImages.noImage");

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const droppedFile = event.dataTransfer.files[0];
    if (droppedFile && !isUploading) onSelectFile(droppedFile);
  };

  return (
    <section id={id} data-testid={testId} className="flex min-w-0 flex-col gap-mds-8">
      <label htmlFor={inputId} className="text-sm font-semibold text-mds-text">
        {title}
      </label>
      <div
        className="flex items-center gap-mds-12 rounded-mds-field border border-dashed border-mds-border px-mds-16 py-mds-12"
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-mds-field-sm bg-primary-50 text-primary-700">
          {safeImageUrl ? (
            <img
              src={safeImageUrl}
              alt={t("a11y.uploadedImage")}
              className="size-full bg-mds-bg-page object-contain"
            />
          ) : (
            <ImageIcon className="size-4" aria-hidden="true" />
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-sm font-semibold text-mds-text">{statusLabel}</p>
          <p className="truncate text-xs text-mds-text-muted">{requirements}</p>
        </div>
        <div className="flex shrink-0 items-center gap-mds-4">
          {actions}
          <Button
            type="button"
            variant="outline"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mr-2 size-4" aria-hidden="true" />
            {t(imageUrl ? "brandingImages.change" : "brandingImages.upload")}
          </Button>
        </div>
        <input
          id={inputId}
          ref={fileInputRef}
          type="file"
          accept={accept}
          className="sr-only"
          data-testid={inputTestId}
          onChange={(event) => {
            const selectedFile = event.target.files?.[0];
            if (selectedFile) onSelectFile(selectedFile);
          }}
        />
      </div>
    </section>
  );
};

type BrandingImageActionProps = {
  label: string;
  onClick: () => void;
  testId?: string;
  isDestructive?: boolean;
  children: ReactNode;
};

export const BrandingImageAction = ({
  label,
  onClick,
  testId,
  isDestructive = false,
  children,
}: BrandingImageActionProps) => (
  <Button
    type="button"
    variant="ghost"
    size="icon"
    className={cn("size-8 text-mds-text-muted hover:text-mds-text", {
      "hover:text-mds-text-error": isDestructive,
    })}
    aria-label={label}
    title={label}
    onClick={onClick}
    data-testid={testId}
  >
    {children}
  </Button>
);
