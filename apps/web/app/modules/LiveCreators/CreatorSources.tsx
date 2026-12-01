import { useLocation } from "@remix-run/react";
import { FileText, LoaderCircle, Paperclip, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreatorSources } from "~/api/queries/liveCreators/useCreatorSources";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

import type { LiveCreatorSnapshot } from "./liveCreator.types";
import type { useChangeCreatorSource } from "~/api/mutations/liveCreators/useChangeCreatorSource";

export function CreatorSources({
  snapshot,
  disabled,
  mutation,
}: {
  snapshot: LiveCreatorSnapshot;
  disabled: boolean;
  mutation: ReturnType<typeof useChangeCreatorSource>;
}) {
  const { t } = useTranslation();
  const files = useCreatorSources(snapshot);
  const fieldId = useId();

  const location = useLocation();
  const sourceButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (location.state?.sourceFocus === true) sourceButton.current?.focus();
  }, [location.key, location.state]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const { mutate, isPending, error, variables } = mutation;
  const uploading = isPending && variables?.type === "upload" ? variables.file.name : null;
  return (
    <div className="space-y-1">
      <input
        type="file"
        ref={fileInput}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) mutate({ type: "upload", file, sourceId: crypto.randomUUID() });
          event.target.value = "";
        }}
      />
      <button
        type="button"
        ref={sourceButton}
        disabled={disabled || isPending}
        aria-busy={!!uploading || undefined}
        onClick={() => fileInput.current?.click()}
        className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm font-medium text-neutral-900 transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none dark:text-neutral-100 dark:hover:bg-neutral-800"
      >
        <Paperclip aria-hidden="true" className="size-4 shrink-0 text-neutral-600" />
        {t("liveCreator.files")}
      </button>
      {uploading && (
        <div
          role="status"
          className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm text-neutral-600"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 text-primary-600 motion-safe:animate-spin"
          />
          <span className="min-w-0 truncate">{uploading}</span>
        </div>
      )}
      {files.data?.map((file) => {
        const mappingId = `${fieldId}-mapping-${file.id}`;
        return (
          <div key={file.id} className="rounded-lg">
            <div className="flex h-9 items-center gap-2.5 pl-2 pr-0.5 text-sm">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-primary-700" />
              <span className="min-w-0 flex-1 truncate text-neutral-900 dark:text-neutral-100">
                {file.name}
              </span>
              <Button
                type="button"
                aria-label={`${t("common.button.delete")} ${file.name}`}
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 rounded-lg"
                disabled={disabled || isPending}
                onClick={() => mutate({ type: "remove", id: file.id })}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </div>
            {file.status === "mapping_required" && (
              <div className="mb-1 ml-[1.625rem] mr-0.5 grid gap-2 rounded-lg border border-neutral-200 p-2 dark:border-neutral-700">
                {file.preview.length > 0 && (
                  <ul className="max-h-24 overflow-auto font-mono text-xs leading-5 text-neutral-600 dark:text-neutral-300">
                    {file.preview.map((line, index) => (
                      <li key={index} className="truncate">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
                <Label htmlFor={mappingId} className="text-xs">
                  {t("liveCreator.mapping")}
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id={mappingId}
                    className="h-8 min-w-0 flex-1 text-sm"
                    disabled={disabled || isPending}
                    value={mapping[file.id] ?? ""}
                    onChange={(event) => setMapping({ ...mapping, [file.id]: event.target.value })}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0"
                    disabled={disabled || isPending || !mapping[file.id]?.trim()}
                    onClick={() => mutate({ type: "map", id: file.id, mapping: mapping[file.id] })}
                  >
                    {t("common.button.save")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {(error || files.isError) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-error-700"
        >
          <p className="min-w-0">
            {getTranslatedApiErrorMessage(
              error ?? files.error,
              t,
              t("liveCreator.workspace.sourcesFailed"),
              { allowUntranslatedMessage: false },
            )}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0"
            disabled={disabled || isPending}
            onClick={() => {
              if (error && variables) mutate(variables);
              else void files.refetch();
            }}
          >
            {t("competencies.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
