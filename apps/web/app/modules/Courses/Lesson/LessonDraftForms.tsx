import { zodResolver } from "@hookform/resolvers/zod";
import { LESSON_TYPES } from "@repo/shared";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCompleteScormImport } from "~/api/mutations/admin/useCompleteScormImport";
import { useCreateEmbedLesson } from "~/api/mutations/admin/useCreateEmbedLesson";
import { useInitScormImport } from "~/api/mutations/admin/useInitScormImport";
import { useUpdateContentLesson } from "~/api/mutations/admin/useUpdateContentLesson";
import { useUpdateEmbedLesson } from "~/api/mutations/admin/useUpdateEmbedLesson";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Form } from "~/components/ui/form";
import { Label } from "~/components/ui/label";
import { useTusScormUpload } from "~/hooks/useTusScormUpload";
import { EmbedLessonResourceCard } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/EmbedLessonForm/components/EmbedLessonResourceCard";
import { MAX_EMBED_LESSON_RESOURCES } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/EmbedLessonForm/constants";
import { embedLessonFormSchema } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/EmbedLessonForm/schemas/embedLessonForm.schema";
import { scormLessonFormSchema } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/ScormLessonForm/validators/scormLessonFormSchema";
import { ScormPackageUploadField } from "~/modules/Admin/Scorm/components/ScormPackageUploadField";
import { isBrowserFile } from "~/utils/isBrowserFile";

import { SCORM_LESSON_FORM_HANDLES } from "../../../../e2e/data/curriculum/handles";

import { LessonForm, type LessonFormProps, useLessonForm } from "./LessonForm";

import type { ReactNode } from "react";
import type { EmbedLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/EmbedLessonForm/schemas/embedLessonForm.schema";
import type { ScormLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/ScormLessonForm/validators/scormLessonFormSchema";

export function DraftFormCard({ children }: { children: ReactNode }) {
  return (
    <Card className="border-mds-border bg-mds-bg-surface shadow-none">
      <CardContent className="flex flex-col gap-y-6 p-8 [&>*]:!m-0 [&_span[data-state]>svg]:!h-4 [&_span[data-state]>svg]:!w-4">
        {children}
      </CardContent>
    </Card>
  );
}

export function DraftEmbedForm(props: LessonFormProps) {
  const { t } = useTranslation();
  const session = useLessonForm(props);
  const { lesson } = props.target;
  const { mutateAsync: create } = useCreateEmbedLesson();
  const { mutateAsync: update } = useUpdateEmbedLesson();
  const form = useForm<EmbedLessonFormValues>({
    resolver: zodResolver(embedLessonFormSchema(t)),
    defaultValues: {
      title: lesson?.title ?? "",
      type: LESSON_TYPES.EMBED,
      resources: lesson?.lessonResources ?? [{ fileUrl: "", allowFullscreen: false }],
    },
  });
  const resources = useWatch({ control: form.control, name: "resources" }) ?? [];
  const submit = form.handleSubmit((values) =>
    session.commit(async (write) => {
      const { courseId, lessonId, chapterId, language, writeGuard } = write;
      // Keep ids on existing resources so
      // changing a URL or fullscreen flag does not delete and recreate the asset.
      const data = {
        title: values.title.trim(),
        type: LESSON_TYPES.EMBED,
        writeGuard,
        resources: (values.resources ?? []).map((resource) => ({
          ...resource,
          id: write.remap(resource.id),
        })),
      };
      if (lessonId) {
        await update({ courseId, lessonId, data: { ...data, lessonId, language } });
        return lessonId;
      }
      const result = await create({ courseId, data: { ...data, chapterId } });
      return result.data.id;
    }),
  );

  return (
    <Form {...form}>
      <LessonForm session={session} kicker={props.kicker} submit={submit}>
        <DraftFormCard>
          <div className="space-y-3">
            <Label>{t("adminCourseView.curriculum.other.resources")}</Label>
            {resources.map((resource, resourceIndex) => (
              <EmbedLessonResourceCard
                key={resource.id ?? resourceIndex}
                form={form}
                hasError={Boolean(form.formState.errors.resources?.[resourceIndex])}
                resourceIndex={resourceIndex}
                fieldSize="sm"
              />
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            disabled={resources.length >= MAX_EMBED_LESSON_RESOURCES}
            onClick={() =>
              form.setValue("resources", [...resources, { fileUrl: "", allowFullscreen: false }], {
                shouldDirty: true,
              })
            }
          >
            {t("adminCourseView.curriculum.lesson.button.addResource")}
          </Button>
        </DraftFormCard>
      </LessonForm>
    </Form>
  );
}

export function DraftScormForm(props: LessonFormProps) {
  const { t } = useTranslation();
  const session = useLessonForm(props);
  const { lesson, language } = props.target;
  const attached = Boolean(lesson?.scormPackageLanguages?.includes(language));
  const { mutateAsync: init } = useInitScormImport();
  const { mutateAsync: complete } = useCompleteScormImport();
  const { uploadScormPackage } = useTusScormUpload();
  const { mutateAsync: update } = useUpdateContentLesson();
  const form = useForm<ScormLessonFormValues>({
    resolver: zodResolver(scormLessonFormSchema(t, attached)),
    defaultValues: { title: lesson?.title ?? "" },
  });
  const selectedFile = useWatch({ control: form.control, name: "scormFile" });
  const submit = form.handleSubmit(({ title, scormFile }) =>
    session.commit(async (write) => {
      const { lessonId, chapterId, writeGuard } = write;
      if (lessonId && attached) {
        await update({ lessonId, data: { title: title.trim(), language, writeGuard } });
        return lessonId;
      }
      if (!isBrowserFile(scormFile))
        throw new Error("adminScorm.lesson.validation.packageRequired");
      const file = {
        filename: scormFile.name,
        sizeBytes: scormFile.size,
        mimeType: scormFile.type || "application/zip",
      };
      const metadata = { title: title.trim(), language, writeGuard };
      const upload = await init(
        lessonId
          ? { action: "attach-lesson-package", lessonId, metadata, ...file }
          : { action: "create-lesson", metadata: { ...metadata, chapterId }, ...file },
      );
      await uploadScormPackage({ file: scormFile, session: upload });
      const result = await complete(upload.packageId);
      return result.id;
    }),
  );
  const setFile = (file?: File) =>
    form.setValue("scormFile", file, { shouldDirty: true, shouldValidate: true });

  return (
    <Form {...form}>
      <LessonForm session={session} kicker={props.kicker} submit={submit}>
        <DraftFormCard>
          <div className="flex flex-col gap-y-2">
            <Label className="body-base-md">{t("adminScorm.lesson.packageSection")}</Label>
            <ScormPackageUploadField
              disabled={attached}
              readonlyDescription={attached ? t("adminScorm.lesson.packageAttached") : undefined}
              file={isBrowserFile(selectedFile) ? selectedFile : undefined}
              error={form.formState.errors.scormFile?.message}
              importNotice={t("adminScorm.lesson.importNotice")}
              onChange={setFile}
              onClear={() => setFile()}
              testIds={{
                root: SCORM_LESSON_FORM_HANDLES.PACKAGE_UPLOAD,
                input: SCORM_LESSON_FORM_HANDLES.PACKAGE_INPUT,
                selectedFile: SCORM_LESSON_FORM_HANDLES.PACKAGE_SELECTED_FILE,
                readonly: SCORM_LESSON_FORM_HANDLES.PACKAGE_READONLY,
              }}
            />
          </div>
        </DraftFormCard>
      </LessonForm>
    </Form>
  );
}
