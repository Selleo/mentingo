import { ENTITY_TYPES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useInitVideoUpload } from "~/api/mutations/admin/useInitVideoUpload";
import { useToast } from "~/components/ui/use-toast";
import { buildRichTextFileUploadHandler } from "~/hooks/buildRichTextFileUploadHandler";
import { useEntityResourceUpload } from "~/hooks/useEntityResourceUpload";
import { useRichTextUploadQueue } from "~/hooks/useRichTextUploadQueue";
import { useTusVideoUpload } from "~/hooks/useTusVideoUpload";
import { useUploadDisplayModeDialog } from "~/hooks/useUploadDisplayModeDialog";

import type { SupportedLanguages } from "@repo/shared";

type UseLessonContentUploadParams = {
  lessonId?: string;
  contextId?: string;
  language: SupportedLanguages;
};

/**
 * Uploads files dropped, pasted or inserted into a content lesson's rich text: videos go through
 * TUS, other files through the entity resource upload. Render `uploadDisplayModeDialog` once.
 */
export function useLessonContentUpload({
  lessonId,
  contextId,
  language,
}: UseLessonContentUploadParams) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const { mutateAsync: initVideoUpload } = useInitVideoUpload();
  const { uploadResource } = useEntityResourceUpload();
  const { askForDisplayMode, dialog: uploadDisplayModeDialog } = useUploadDisplayModeDialog();
  const { getSessionForFile, uploadVideo } = useTusVideoUpload();
  const { enqueue, setStatus, setProgress, attachUploadId, remove } = useRichTextUploadQueue();

  const handleFileUpload = buildRichTextFileUploadHandler({
    entityType: ENTITY_TYPES.LESSON,
    getVideoSessionForFile: (file, visibility) =>
      getSessionForFile({
        file,
        init: () =>
          initVideoUpload({
            filename: file.name,
            sizeBytes: file.size,
            mimeType: file.type,
            title: file.name,
            resource: "lesson-content",
            contextId,
            entityId: lessonId,
            entityType: ENTITY_TYPES.LESSON,
            linkToEntity: false,
            visibility,
          }),
      }),
    uploadVideo,
    uploadResourceFile: (file, visibility) =>
      uploadResource({
        file,
        entityType: ENTITY_TYPES.LESSON,
        entityId: lessonId,
        contextId,
        language,
        visibility,
      }),
    askForDisplayMode,
    onVideoUploadError: () => {
      toast({
        description: t("uploadFile.toast.videoFailed"),
        variant: "destructive",
      });
    },
    fallbackUploadErrorMessage: t("uploadFile.toast.videoFailed"),
    uploadQueue: {
      enqueue,
      setStatus,
      setProgress,
      attachUploadId,
      remove,
    },
    onValidationError: (message) => toast({ description: message, variant: "destructive" }),
  });

  return { handleFileUpload, uploadDisplayModeDialog };
}
