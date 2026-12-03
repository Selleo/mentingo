import { isEqual, isPlainObject } from "lodash-es";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import {
  Table,
  TableHeader,
  TableRow,
  TableBody,
  TableHead,
  TableCell,
} from "~/components/ui/table";
import { usePersonDisplay } from "~/modules/AiPeople/personContext";

export const changesSchema = z.array(
  z.object({
    operationId: z.string(),
    before: z.record(z.unknown()).nullable(),
    after: z.record(z.unknown()).nullable(),
  }),
);
export function changedFields(
  before: unknown,
  after: unknown,
  path: string[] = [],
): { path: string[]; before: unknown; after: unknown }[] {
  if (isEqual(before, after)) return [];
  if (isPlainObject(before) || isPlainObject(after)) {
    const old = isPlainObject(before) ? (before as Record<string, unknown>) : {};
    const next = isPlainObject(after) ? (after as Record<string, unknown>) : {};
    return [...new Set([...Object.keys(old), ...Object.keys(next)])].flatMap((key) =>
      changedFields(old[key], next[key], [...path, key]),
    );
  }
  if (Array.isArray(before) || Array.isArray(after)) {
    const old = Array.isArray(before) ? before : [];
    const next = Array.isArray(after) ? after : [];
    return Array.from({ length: Math.max(old.length, next.length) }, (_, index) =>
      changedFields(old[index], next[index], [...path, String(index + 1)]),
    ).flat();
  }
  return [{ path, before, after }];
}

export function CreatorChanges({ change }: { change: z.infer<typeof changesSchema>[number] }) {
  const { t } = useTranslation();
  const display = usePersonDisplay();
  const rows = changedFields(change.before, change.after);
  if (!rows.length) return null;
  const format = (value: unknown) =>
    value === null || value === undefined ? "—" : display(String(value));
  const fields: Record<string, string> = {
    name: "competencies.name",
    description: "competencies.description",
    subject: "emailTemplates.ui.subject",
    levels: "competencies.levels",
    requirements: "competencies.requiredCompetencies",
    categoryId: "competencies.category",
  };
  return (
    <details className="group mb-2 ml-8">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded text-xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3 transition-transform group-open:rotate-90" aria-hidden />
        {t("aiConversations.details")}
      </summary>
      <div className="mt-2 overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("liveCreator.field")}</TableHead>
              {change.before && <TableHead>{t("liveCreator.before")}</TableHead>}
              {change.after && <TableHead>{t("liveCreator.after")}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={JSON.stringify(row.path)}>
                <TableCell>
                  {row.path.map((key) => (fields[key] ? t(fields[key]) : key)).join(" › ")}
                </TableCell>
                {change.before && (
                  <TableCell className="whitespace-pre-wrap break-words">
                    {format(row.before)}
                  </TableCell>
                )}
                {change.after && (
                  <TableCell className="whitespace-pre-wrap break-words">
                    {format(row.after)}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </details>
  );
}
