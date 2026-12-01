import { useLocation } from "@remix-run/react";
import { Paperclip, X } from "lucide-react";
import { useRef, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useCreatorSources } from "~/api/queries/liveCreators/useCreatorSources";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";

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

  const location = useLocation();
  const sourceButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (location.state?.sourceFocus === true) sourceButton.current?.focus();
  }, [location.key, location.state]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const { mutate, isPending, error, variables } = mutation;
  return (
    <div className="space-y-2">
      <input
        type="file"
        ref={fileInput}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) mutate({ type: "upload", file, sourceId: crypto.randomUUID() });
          event.target.value = "";
        }}
      />
      <Button
        size="sm"
        type="button"
        ref={sourceButton}
        variant="ghost"
        disabled={disabled || isPending}
        onClick={() => fileInput.current?.click()}
      >
        <Paperclip className="size-4" />
        {t("liveCreator.files")}
      </Button>
      {files.data?.map((file) => (
        <div key={file.id} className="rounded border p-2 text-sm">
          <div className="flex items-center justify-between">
            {file.name}
            <Button
              aria-label={t("common.button.delete")}
              variant="ghost"
              size="icon"
              disabled={disabled || isPending}
              onClick={() => mutate({ type: "remove", id: file.id })}
            >
              <X className="size-4" />
            </Button>
          </div>
          {file.status === "mapping_required" && (
            <>
              <ul>
                {file.preview.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
              <label>
                {t("liveCreator.mapping")}
                <Input
                  value={mapping[file.id] ?? ""}
                  onChange={(event) => setMapping({ ...mapping, [file.id]: event.target.value })}
                />
              </label>
              <Button
                size="sm"
                disabled={disabled || isPending || !mapping[file.id]?.trim()}
                onClick={() => mutate({ type: "map", id: file.id, mapping: mapping[file.id] })}
              >
                {t("common.button.save")}
              </Button>
            </>
          )}
        </div>
      ))}
      {(error || files.isError) && (
        <div role="alert" className="space-y-2 text-sm text-error-700">
          <p>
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
