import { useState } from "react";

import { useImportUsers } from "~/api/mutations/admin/useImportUsers";
import { Dialog } from "~/components/ui/dialog";

import { ImportUsersResult } from "./ImportUsersResult";
import { ImportUsersUpload } from "./ImportUsersUpload";

import type { ImportUsersResponse } from "~/api/generated-api";

interface ImportUsersModalProps {
  open: boolean;
  onClose: () => void;
}

export const ImportUsersModal = ({ open, onClose }: ImportUsersModalProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | undefined>(undefined);

  const [importUsersResult, setImportUsersResult] = useState<ImportUsersResponse | null>(null);

  const { mutate: importUsers, isPending: isImportingUsers } = useImportUsers();

  const handleUsersImport = () => {
    if (!file || isImportingUsers) return;

    importUsers(file, {
      onSuccess: (data) => {
        setFile(null);
        setFileUrl(undefined);
        setImportUsersResult(data);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      {importUsersResult ? (
        <ImportUsersResult onClose={onClose} importResult={importUsersResult} />
      ) : (
        <ImportUsersUpload
          file={file}
          setFile={setFile}
          fileUrl={fileUrl}
          setFileUrl={setFileUrl}
          handleUsersImport={handleUsersImport}
          isImportingUsers={isImportingUsers}
        />
      )}
    </Dialog>
  );
};
