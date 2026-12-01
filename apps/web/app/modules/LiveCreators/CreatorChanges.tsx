import { isEqual, isPlainObject } from "lodash-es";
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

const changesSchema = z.array(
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

export function CreatorChanges({
  changes,
  itemName,
}: {
  changes: unknown;
  itemName: (id: string) => string;
}) {
  const { t } = useTranslation();
  const parsed = changesSchema.safeParse(changes);
  if (!parsed.success) return null;
  const format = (value: unknown) => (value === null || value === undefined ? "—" : String(value));
  const fields: Record<string, string> = {
    name: "competencies.name",
    description: "competencies.description",
    subject: "emailTemplates.ui.subject",
    levels: "competencies.levels",
    requirements: "competencies.requiredCompetencies",
    categoryId: "competencies.category",
  };
  return (
    <div>
      {parsed.data.map((change) => {
        const rows = changedFields(change.before, change.after);
        if (!rows.length) return null;
        return (
          <details key={change.operationId}>
            <summary className="cursor-pointer py-1 font-medium">
              {itemName(change.operationId)} ({rows.length})
            </summary>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("liveCreator.field")}</TableHead>
                  <TableHead>{t("liveCreator.before")}</TableHead>
                  <TableHead>{t("liveCreator.after")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={JSON.stringify(row.path)}>
                    <TableCell>
                      {row.path.map((key) => (fields[key] ? t(fields[key]) : key)).join(" › ")}
                    </TableCell>
                    <TableCell className="whitespace-pre-wrap break-words">
                      {format(row.before)}
                    </TableCell>
                    <TableCell className="whitespace-pre-wrap break-words">
                      {format(row.after)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </details>
        );
      })}
    </div>
  );
}
