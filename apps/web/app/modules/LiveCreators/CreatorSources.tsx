import { useLocation } from "@remix-run/react";
import { Paperclip, X } from "lucide-react";
import { useRef, useState, useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useChangeCreatorSource } from "~/api/mutations/liveCreators/useChangeCreatorSource";
import { useCreatorSources } from "~/api/queries/liveCreators/useCreatorSources";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

export function CreatorSources({
  snapshot,
  disabled,
}: {
  snapshot: LiveCreatorSnapshot;
  disabled: boolean;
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
  const { mutate, isPending, isError } = useChangeCreatorSource(snapshot);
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
      {(isError || files.isError) && <p role="alert">{t("liveCreator.failed")}</p>}
    </div>
  );
}
