import {
  ALLOWED_IMAGE_FILE_EXTENSIONS,
  MAX_AVATAR_FILE_SIZE_BYTES,
  formatFileSize,
} from "@repo/shared";
import { Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Cropper from "react-easy-crop";
import { useTranslation } from "react-i18next";

import { generateImageCrop } from "~/components/FileUploadInput/utils/utils";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { useToast } from "~/components/ui/use-toast";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { AVATAR_MAX_RESOLUTION } from "~/modules/Profile/profile.const";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";

import type { Area, Point } from "react-easy-crop";

/** `undefined` keeps the saved photo, `null` removes it, a file replaces it. */
export type PendingProfilePhoto = File | null | undefined;

type ProfilePhotoFieldProps = {
  userName: string;
  savedPhotoUrl: string | null;
  pendingPhoto: PendingProfilePhoto;
  onPendingPhotoChange: (photo: PendingProfilePhoto) => void;
};

const INITIAL_CROP_POSITION: Point = { x: 0, y: 0 };

export function ProfilePhotoField({
  userName,
  savedPhotoUrl,
  pendingPhoto,
  onPendingPhotoChange,
}: ProfilePhotoFieldProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageToCropUrl, setImageToCropUrl] = useState<string | null>(null);
  const [cropPosition, setCropPosition] = useState<Point>(INITIAL_CROP_POSITION);
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!(pendingPhoto instanceof File)) {
      setPendingPhotoUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(pendingPhoto);
    setPendingPhotoUrl(objectUrl);

    return () => URL.revokeObjectURL(objectUrl);
  }, [pendingPhoto]);

  const displayedPhotoUrl = pendingPhoto === null ? null : (pendingPhotoUrl ?? savedPhotoUrl);
  const hasPhoto = Boolean(displayedPhotoUrl);

  const closeCropDialog = () => {
    if (imageToCropUrl) URL.revokeObjectURL(imageToCropUrl);
    setImageToCropUrl(null);
    setCropPosition(INITIAL_CROP_POSITION);
    setZoom(1);
    setCroppedArea(null);
  };

  const openCropDialog = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (file.size > MAX_AVATAR_FILE_SIZE_BYTES) {
      return toast({
        variant: "destructive",
        description: t("settings.account.photo.tooLarge", {
          maxSize: formatFileSize(MAX_AVATAR_FILE_SIZE_BYTES),
        }),
      });
    }

    setImageToCropUrl(URL.createObjectURL(file));
  };

  const applyCrop = async () => {
    if (!imageToCropUrl || !croppedArea) return;

    onPendingPhotoChange(
      await generateImageCrop(imageToCropUrl, croppedArea, AVATAR_MAX_RESOLUTION),
    );
    closeCropDialog();
  };

  const photoStatusLabel = (() => {
    if (pendingPhoto instanceof File) return t("settings.account.photo.newPhoto");
    if (hasPhoto) return t("settings.account.photo.currentPhoto");

    return t("settings.account.photo.noPhoto");
  })();

  return (
    <div className="flex flex-col gap-mds-8">
      <span className="text-sm font-semibold text-mds-text">
        {t("settings.account.photo.label")}
      </span>
      <div className="flex flex-wrap items-center gap-mds-16 rounded-mds-field border border-dashed border-mds-border-strong p-mds-16">
        <UserAvatar
          userName={userName}
          profilePictureUrl={displayedPhotoUrl}
          className="size-12 shrink-0"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-sm font-semibold text-mds-text">{photoStatusLabel}</p>
          <p className="text-xs text-mds-text-muted">
            {t("settings.account.photo.hint", {
              maxSize: formatFileSize(MAX_AVATAR_FILE_SIZE_BYTES),
            })}
          </p>
        </div>
        <div className="flex items-center gap-mds-8">
          {hasPhoto && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("settings.account.photo.remove")}
              title={t("settings.account.photo.remove")}
              onClick={() => onPendingPhotoChange(null)}
              data-testid={SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_REMOVE}
            >
              <Trash2 className="size-mds-icon-sm" aria-hidden="true" />
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="mr-2 size-mds-icon-sm" aria-hidden="true" />
            {t("settings.account.photo.change")}
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          accept={ALLOWED_IMAGE_FILE_EXTENSIONS.join(",")}
          onChange={openCropDialog}
          data-testid={SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_INPUT}
        />
      </div>

      <Dialog
        open={Boolean(imageToCropUrl)}
        onOpenChange={(isOpen) => !isOpen && closeCropDialog()}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("settings.account.photo.cropTitle")}</DialogTitle>
          </DialogHeader>
          <div className="relative aspect-square w-full overflow-hidden rounded-mds-field bg-mds-bg-page">
            {imageToCropUrl && (
              <Cropper
                image={imageToCropUrl}
                crop={cropPosition}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCropPosition}
                onZoomChange={setZoom}
                onCropComplete={(_area, areaInPixels) => setCroppedArea(areaInPixels)}
              />
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeCropDialog}>
              {t("common.button.cancel")}
            </Button>
            <Button
              type="button"
              disabled={!croppedArea}
              onClick={applyCrop}
              data-testid={SETTINGS_PAGE_HANDLES.PROFILE_PHOTO_APPLY}
            >
              {t("settings.account.photo.apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
