import { FileText, Globe2 } from "lucide-react";
import { useContext, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useChangeCreatorSource } from "~/api/mutations/liveCreators/useChangeCreatorSource";
import { useCreatorSources } from "~/api/queries/liveCreators/useCreatorSources";
import { Button } from "~/components/ui/button";
import { AuthoringComposer } from "~/modules/CourseAuthoring/components/AuthoringComposer";
import { CourseGenerationFileDropContext } from "~/modules/CourseAuthoring/components/CourseGenerationFileDropContext";

import { CreatorTools, type CreatorResearch } from "./CreatorTools";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

type Props = {
  compact: boolean;
  snapshot: LiveCreatorSnapshot;
  text: string;
  setText: (text: string) => void;
  onSubmit: () => void;
  busy: boolean;
  sending: boolean;
  sourceBlocked: boolean;
  status: string;
  toolsOpen: boolean;
  setToolsOpen: (open: boolean) => void;
  research: CreatorResearch;
  setResearch: (research: CreatorResearch) => void;
};
export function CreatorComposer({
  compact,
  snapshot,
  text,
  setText,
  onSubmit,
  busy,
  sending,
  sourceBlocked,
  status,
  toolsOpen,
  setToolsOpen,
  research,
  setResearch,
}: Props) {
  const { t } = useTranslation();
  const { domain } = snapshot;
  const working = snapshot.status === "generating";
  const files = useCreatorSources(snapshot);
  const mappingRequired = files.data?.some((file) => file.status === "mapping_required");
  const upload = useChangeCreatorSource(snapshot);
  const showSources = () => setToolsOpen(true);
  const dropContext = useContext(CourseGenerationFileDropContext);
  const pasteFile = (file: File) => {
    if (busy) return;
    setToolsOpen(true);
    upload.mutate({ type: "upload", file, sourceId: crypto.randomUUID() });
  };
  const latestUpload = useRef(pasteFile);
  latestUpload.current = pasteFile;
  useEffect(() => {
    if (!dropContext || busy) return;
    dropContext((dropped) => {
      for (const file of dropped) latestUpload.current(file);
    });
    return () => dropContext(null);
  }, [dropContext, busy]);
  return (
    <>
      <AuthoringComposer
        compact={compact}
        instruction={text}
        copy={{
          label: t("liveCreator.prompt"),
          placeholders: compact
            ? [t("liveCreator.prompt")]
            : [t(`liveCreator.workspace.${domain}Example`), t("liveCreator.prompt")],
          send: t("liveCreator.generate"),
        }}
        testIds={
          compact
            ? { input: "live-creator-dock-prompt", submit: "live-creator-dock-send" }
            : { input: "live-creator-prompt", submit: "live-creator-send" }
        }
        onInstructionChange={setText}
        onSubmit={onSubmit}
        onPasteFile={pasteFile}
        isSubmitting={sending}
        hasActiveGeneration={working}
        sendBlocked={busy || sourceBlocked}
        tools={
          <CreatorTools
            snapshot={snapshot}
            mutation={upload}
            disabled={busy}
            open={toolsOpen}
            onOpenChange={setToolsOpen}
            research={research}
            onResearchChange={setResearch}
          />
        }
        attachments={
          (!!files.data?.length || research.enabled) && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {files.data?.map((file) => (
                <button
                  type="button"
                  key={file.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-xs"
                  onClick={showSources}
                >
                  <FileText className="size-3.5 text-primary-700" />
                  <span className="truncate">{file.name}</span>
                </button>
              ))}
              {research.enabled && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs"
                  onClick={showSources}
                >
                  <Globe2 className="size-3.5 text-primary-700" />
                  {t("liveCreator.research")}
                </button>
              )}
            </div>
          )
        }
      />
      {mappingRequired && (
        <Button variant="ghost" size="sm" onClick={showSources}>
          {t("liveCreator.mapping")}
        </Button>
      )}
      {files.isError && (
        <div role="alert" className="mt-2 flex items-center gap-2 text-xs text-error-700">
          {t("liveCreator.workspace.sourcesFailed")}
          <Button size="sm" variant="outline" onClick={() => void files.refetch()}>
            {t("competencies.retry")}
          </Button>
        </div>
      )}
      {!compact && (
        <p role="status" className="mt-2 px-1 text-center text-[11px] text-neutral-500">
          {status}
        </p>
      )}
    </>
  );
}
