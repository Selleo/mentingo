import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { CreatorCursor } from "~/modules/LiveCreators/CreatorCursor";

import { useCompetenciesTrackEditor } from "../hooks/useCompetenciesTrackEditor";

import { CompetenciesCompetencyPicker } from "./CompetenciesCompetencyPicker";
import { CompetenciesTrackRequirementList } from "./CompetenciesTrackRequirementList";
import { CompetencyEditor } from "./CompetencyEditor";

import type { CompetenciesTrackEditorOptions } from "../hooks/competencies-hooks.types";

export type CompetenciesTrackEditorProps = CompetenciesTrackEditorOptions;

export function CompetenciesTrackEditor({ track, close }: CompetenciesTrackEditorProps) {
  const {
    competencyEditorOpen,
    setCompetencyEditorOpen,
    saveCompetency,
    addRequirement,
    removeRequirement,
    updateRequirementLevel,
    saveTrackDraft,
    t,
    execute,
    isPending,
    confirmDelete,
    setConfirmDelete,
    assigned,
    catalog,
    value,
    setValue,
    isAvailableCompetency,
    isResolvingRequirements,
  } = useCompetenciesTrackEditor({ track, close });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isPending) close();
      }}
    >
      <DialogContent
        className="flex max-h-[85vh] max-w-3xl flex-col gap-0 overflow-hidden p-0"
        aria-describedby={undefined}
      >
        <DialogHeader className="shrink-0 border-b border-neutral-200 px-6 py-5">
          <DialogTitle>{t(track ? "competencies.editTrack" : "competencies.newTrack")}</DialogTitle>
        </DialogHeader>
        <form className="flex min-h-0 flex-col" onSubmit={saveTrackDraft}>
          <div className="min-h-0 overflow-y-auto px-6 py-5">
            <fieldset disabled={isPending} className="flex flex-col gap-4">
              <div className="space-y-2">
                <Label htmlFor="track-name">
                  {t("competencies.name")} <CreatorCursor itemId={track?.id} field="name" />
                </Label>
                <Input
                  id="track-name"
                  required
                  value={value.name}
                  onChange={(event) => setValue({ ...value, name: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="track-description">
                  {t("competencies.description")}{" "}
                  <CreatorCursor itemId={track?.id} field="description" />
                </Label>
                <Textarea
                  id="track-description"
                  value={value.description}
                  onChange={(event) => setValue({ ...value, description: event.target.value })}
                />
              </div>
              <div className="flex min-h-0 flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-0.5">
                    <Label id="track-requirements-label">
                      {t("competencies.requiredCompetencies")}{" "}
                      <CreatorCursor itemId={track?.id} field="requirements" />
                    </Label>
                    <p className="details text-neutral-700">
                      {t("competencies.trackEditor.requirementsHelp")}
                    </p>
                  </div>
                  <CompetenciesCompetencyPicker
                    label={t("competencies.trackEditor.addCompetency")}
                    hideLabel
                    className="w-full sm:w-72"
                    value=""
                    placeholder={t("competencies.trackEditor.addCompetency")}
                    isAvailable={isAvailableCompetency}
                    onChange={addRequirement}
                    createAction={{
                      label: t("competencies.newCompetency"),
                      onSelect: () => setCompetencyEditorOpen(true),
                    }}
                  />
                </div>
                {value.requirements.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-8 text-center text-sm text-neutral-800">
                    {t("competencies.trackEditor.noRequirements")}
                  </p>
                ) : (
                  <CompetenciesTrackRequirementList
                    removeRequirement={removeRequirement}
                    updateRequirementLevel={updateRequirementLevel}
                    catalog={catalog}
                    isResolvingRequirements={isResolvingRequirements}
                    value={value}
                  />
                )}
              </div>
            </fieldset>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-neutral-200 px-6 py-4 sm:gap-0">
            {track && (
              <Button
                type="button"
                variant="outline"
                className="text-error-700 sm:mr-auto"
                disabled={isPending}
                onClick={() => setConfirmDelete(true)}
              >
                {t("common.button.delete")}
              </Button>
            )}
            <Button type="button" variant="outline" disabled={isPending} onClick={close}>
              {t("competencies.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {t("competencies.save")}
            </Button>
          </DialogFooter>
        </form>
        {competencyEditorOpen && (
          <CompetencyEditor
            requireLevel
            pending={isPending}
            onSave={saveCompetency}
            onClose={() => setCompetencyEditorOpen(false)}
          />
        )}
        <Dialog
          open={confirmDelete}
          onOpenChange={(open) => {
            if (!isPending) setConfirmDelete(open);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("competencies.deleteTrack")}</DialogTitle>
              <DialogDescription>
                {t(assigned ? "competencies.trackInUse" : "competencies.deleteTrackConfirmation", {
                  name: track?.name,
                })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={isPending}>
                  {t("competencies.cancel")}
                </Button>
              </DialogClose>
              <Button
                type="button"
                disabled={isPending || assigned}
                onClick={async () => {
                  if (!track) return;
                  try {
                    await execute({
                      operation: "delete_track",
                      id: track.id,
                      revision: track.revision,
                    });
                    close();
                  } catch {
                    /* Retain the track on failure. */
                  }
                }}
              >
                {t("common.button.delete")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
