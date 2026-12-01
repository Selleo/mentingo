import { ALLOWED_VIDEO_FILE_TYPES, detectVideoProviderFromUrl } from "@repo/shared";
import { Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";

import { LESSON_EDIT_MODE_HANDLES } from "../../../../../e2e/data/learning/handles";

const VIDEO_SOURCE_TABS = {
  UPLOAD: "upload",
  LINK: "link",
} as const;

type InsertVideoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploadFile: (file: File) => void;
  onInsertLink: (url: string) => void;
};

/** Lets an editor insert a video block from an uploaded file or a YouTube/Vimeo link. */
export function InsertVideoDialog({
  open,
  onOpenChange,
  onUploadFile,
  onInsertLink,
}: InsertVideoDialogProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const resetAndClose = () => {
    setVideoUrl("");
    setLinkError(null);
    onOpenChange(false);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    onUploadFile(file);
    resetAndClose();
  };

  const handleLinkSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedUrl = videoUrl.trim();

    if (detectVideoProviderFromUrl(trimmedUrl) === "unknown") {
      setLinkError(t("studentLessonView.editMode.video.invalidLink"));
      return;
    }

    onInsertLink(trimmedUrl);
    resetAndClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => (nextOpen ? onOpenChange(true) : resetAndClose())}
    >
      <DialogContent data-testid={LESSON_EDIT_MODE_HANDLES.VIDEO_DIALOG}>
        <DialogHeader>
          <DialogTitle>{t("studentLessonView.editMode.video.title")}</DialogTitle>
          <DialogDescription>{t("studentLessonView.editMode.video.description")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={VIDEO_SOURCE_TABS.UPLOAD}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value={VIDEO_SOURCE_TABS.UPLOAD}>
              {t("studentLessonView.editMode.video.uploadTab")}
            </TabsTrigger>
            <TabsTrigger
              value={VIDEO_SOURCE_TABS.LINK}
              data-testid={LESSON_EDIT_MODE_HANDLES.VIDEO_LINK_TAB}
            >
              {t("studentLessonView.editMode.video.linkTab")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value={VIDEO_SOURCE_TABS.UPLOAD} className="pt-4">
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_VIDEO_FILE_TYPES.join(",")}
              className="hidden"
              data-testid={LESSON_EDIT_MODE_HANDLES.VIDEO_FILE_INPUT}
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="outline"
              className="w-full gap-2"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-4" aria-hidden />
              {t("studentLessonView.editMode.video.chooseFile")}
            </Button>
          </TabsContent>
          <TabsContent value={VIDEO_SOURCE_TABS.LINK} className="pt-4">
            <form className="flex flex-col gap-2" onSubmit={handleLinkSubmit}>
              <Label htmlFor="inline-lesson-video-url">
                {t("studentLessonView.editMode.video.linkLabel")}
              </Label>
              <Input
                id="inline-lesson-video-url"
                data-testid={LESSON_EDIT_MODE_HANDLES.VIDEO_LINK_INPUT}
                value={videoUrl}
                placeholder="https://www.youtube.com/watch?v=…"
                onChange={(event) => {
                  setVideoUrl(event.target.value);
                  setLinkError(null);
                }}
              />
              {linkError && <p className="text-sm text-error-600">{linkError}</p>}
              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={resetAndClose}>
                  {t("common.button.cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={!videoUrl.trim()}
                  data-testid={LESSON_EDIT_MODE_HANDLES.VIDEO_LINK_SUBMIT}
                >
                  {t("studentLessonView.editMode.video.insert")}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
