import { isEqual } from "lodash-es";
import { useCallback, useRef } from "react";

import { draftIdOf, withDraftIds } from "~/api/utils/courseDraftHandoff";

import type { DefaultValues, FieldValues, KeepStateOptions, UseFormReturn } from "react-hook-form";

/**
 * Returns the form's reset for the row being edited. When the editor moves from a published row
 * to its copy in a newly started draft, the form takes the draft's values as its saved state but
 * keeps the edits not saved yet, with the IDs in them pointed at the draft's copies.
 */
export const useDraftHandoffReset = <TValues extends FieldValues>(
  form: UseFormReturn<TValues>,
  editedId: string | undefined,
) => {
  const shownIdRef = useRef(editedId);

  return useCallback(
    (values: DefaultValues<TValues> | TValues, options?: KeepStateOptions) => {
      const shownId = shownIdRef.current;
      shownIdRef.current = editedId;

      const isDraftHandoff =
        shownId !== undefined &&
        editedId !== undefined &&
        shownId !== editedId &&
        draftIdOf(shownId) === editedId;

      const currentValues = form.getValues();
      const hasUnsavedEdits = !isEqual(currentValues, form.formState.defaultValues);

      if (!isDraftHandoff || !hasUnsavedEdits) {
        form.reset(values, options);
        return;
      }

      const unsavedValues = withDraftIds(currentValues);
      form.reset(values);
      form.reset(unsavedValues, { keepDefaultValues: true });
    },
    [editedId, form],
  );
};
