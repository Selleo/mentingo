import { ALLOWED_PDF_FILE_TYPES, MAX_LOGIN_PAGE_DOCUMENTS } from "@repo/shared";
import { FileText, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useLoginPageFiles from "~/api/queries/useLoginPageFiles";
import { Button } from "~/components/ui/button";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { UploadFilesToLoginPageDeleteDialog } from "./UploadFilesToLoginPageDeleteDialog";
import { UploadFilesToLoginPageDialog } from "./UploadFilesToLoginPageDialog";
import { UploadFilesToLoginPageItem } from "./UploadFilesToLoginPageItem";
import { UploadFilesToLoginPagePreviewDialog } from "./UploadFilesToLoginPagePreviewDialog";

import type { GetLoginPageFilesResponse } from "~/api/generated-api";

type LoginPageResource = GetLoginPageFilesResponse["resources"][number];

export const UploadFilesToLoginPage = () => {
  const { t } = useTranslation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedResource, setSelectedResource] = useState<LoginPageResource | null>(null);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  const [previewResource, setPreviewResource] = useState<LoginPageResource | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { data: loginResources } = useLoginPageFiles();
  const resources = loginResources?.resources ?? [];

  const handleAddClick = () => fileInputRef.current?.click();

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setIsDialogOpen(true);
    event.target.value = "";
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setSelectedFile(null);
  };

  const handleDeleteClick = (resource: LoginPageResource) => {
    setSelectedResource(resource);
    setIsDeleteDialogOpen(true);
  };

  const handleCloseDeleteDialog = () => {
    setIsDeleteDialogOpen(false);
    setSelectedResource(null);
  };

  const handlePreviewClick = (resource: LoginPageResource) => {
    setPreviewResource(resource);
    setIsPreviewDialogOpen(true);
  };

  const handleClosePreviewDialog = () => {
    setIsPreviewDialogOpen(false);
    setPreviewResource(null);
  };

  const canAddMoreFiles = resources.length < MAX_LOGIN_PAGE_DOCUMENTS;

  return (
    <SettingsSection
      id="login-page-files"
      data-testid={SETTINGS_PAGE_HANDLES.LOGIN_PAGE_FILES_CARD}
      title={t("loginFilesUpload.header")}
      description={t("loginFilesUpload.subHeader", { count: MAX_LOGIN_PAGE_DOCUMENTS })}
    >
      <div className="flex flex-col gap-mds-12">
        {resources.map((resource) => (
          <UploadFilesToLoginPageItem
            key={resource.id}
            resource={resource}
            onPreview={handlePreviewClick}
            onDelete={handleDeleteClick}
          />
        ))}
        {canAddMoreFiles && (
          <div className="flex flex-wrap items-center gap-mds-12 rounded-mds-field border border-dashed border-mds-border px-mds-16 py-mds-12">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-mds-field bg-primary-50 text-primary-700">
              <FileText className="size-mds-icon-md" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-sm font-semibold text-mds-text">
                {resources.length === 0
                  ? t("loginFilesUpload.emptyState")
                  : t("loginFilesUpload.dropzone.title")}
              </p>
              <p className="text-xs text-mds-text-muted">
                {t("loginFilesUpload.dropzone.hint", {
                  current: resources.length,
                  max: MAX_LOGIN_PAGE_DOCUMENTS,
                })}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleAddClick}
              data-testid={SETTINGS_PAGE_HANDLES.LOGIN_PAGE_FILES_ADD}
            >
              <Upload className="mr-2 size-mds-icon-sm" aria-hidden="true" />
              {t("loginFilesUpload.addButton")}
            </Button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          accept={ALLOWED_PDF_FILE_TYPES.join(",")}
          onChange={handleFileChange}
          data-testid={SETTINGS_PAGE_HANDLES.LOGIN_PAGE_FILES_INPUT}
        />
      </div>
      <UploadFilesToLoginPageDialog
        open={isDialogOpen}
        file={selectedFile}
        onClose={handleCloseDialog}
      />
      <UploadFilesToLoginPageDeleteDialog
        open={isDeleteDialogOpen}
        resourceId={selectedResource?.id ?? null}
        resourceName={selectedResource?.name ?? t("loginFilesUpload.unnamedFile")}
        onClose={handleCloseDeleteDialog}
      />
      <UploadFilesToLoginPagePreviewDialog
        open={isPreviewDialogOpen}
        resourceName={previewResource?.name ?? t("loginFilesUpload.unnamedFile")}
        resourceId={previewResource?.id ?? null}
        onClose={handleClosePreviewDialog}
      />
    </SettingsSection>
  );
};
