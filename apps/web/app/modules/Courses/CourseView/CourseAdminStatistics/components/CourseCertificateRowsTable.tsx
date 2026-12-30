import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCourseCertificateRows } from "~/api/queries/useCourseCertificateRows";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { Pagination } from "~/components/Pagination/Pagination";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import CertificatePreview from "~/modules/Profile/Certificates/CertificatePreview";

import { getCourseCertificateColumns } from "./CourseCertificateRowsTable.columns";

import type { CourseCertificateRow } from "./CourseCertificateRowsTable.columns";
import type { ITEMS_PER_PAGE_OPTIONS } from "~/components/Pagination/Pagination";

type CourseCertificateRowsTableProps = {
  courseId: string;
  groupId?: string;
  search?: string;
};

export function CourseCertificateRowsTable({
  courseId,
  groupId,
  search,
}: CourseCertificateRowsTableProps) {
  const { t } = useTranslation();

  const language = useLanguageStore((state) => state.language);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);

  const { data, isFetching } = useCourseCertificateRows(
    courseId,
    language,
    groupId,
    search,
    page,
    perPage,
  );
  const rows = data?.data ?? [];
  const { data: globalSettings } = useGlobalSettings();
  const [preview, setPreview] = useState<CourseCertificateRow | null>(null);

  const columns = useMemo(() => getCourseCertificateColumns(t, setPreview), [t]);
  const totalItems = data?.pagination.totalItems ?? 0;

  const table = useReactTable({
    getRowId: (row) => row.learnerEmail,
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <>
      <div
        className={cn(
          "relative overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface",
          isFetching && "shimmer-45",
        )}
      >
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className="body-base-md bg-neutral-50 text-neutral-900"
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} className="hover:bg-neutral-50">
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {!table.getRowModel().rows.length && (
              <TableRow>
                <TableCell colSpan={columns.length} className="py-8 text-center text-neutral-500">
                  {t("adminCourseView.statistics.certificates.empty")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Pagination
        className="border-t"
        totalItems={totalItems}
        itemsPerPage={perPage as (typeof ITEMS_PER_PAGE_OPTIONS)[number]}
        currentPage={page}
        onPageChange={setPage}
        onItemsPerPageChange={(value) => {
          setPage(1);
          setPerPage(Number(value));
        }}
      />

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent
          className="flex w-[min(1120px,95vw)] items-center justify-center max-w-none overflow-hidden border-0 bg-transparent p-0 shadow-none"
          noCloseButton
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">
            {t("adminCourseView.statistics.certificates.preview")}
          </DialogTitle>
          {preview && (
            <div className="relative">
              <CertificatePreview
                certificateId={preview.certificateId ?? undefined}
                courseVersion={preview.courseVersionNumber}
                studentName={preview.learnerName}
                courseName={preview.courseTitle}
                completionDate={preview.issuedAt ?? undefined}
                expiryDate={preview.expiresAt ?? undefined}
                certificateSignatureUrl={preview.certificateSignatureUrl}
                certificateBackgroundImageUrl={globalSettings?.certificateBackgroundImage}
                platformLogo={globalSettings?.platformLogoS3Key}
                initialColor={preview.certificateFontColor}
                showDownloadButton={Boolean(preview.certificateId)}
                showShareButton={false}
                onClose={() => setPreview(null)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
