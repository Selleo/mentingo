import { match, P } from "ts-pattern";

import type { StartCourseDraftResponse } from "../generated-api";

type CopiedIds = StartCourseDraftResponse["data"]["copiedIds"];
type DraftStarter = () => Promise<unknown>;
type PendingDraftStart = { promise: Promise<void>; settle: () => void };

const UUID_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

type DraftIds = {
  draftIdByPublishedId: Map<string, string>;
  publishedIdByDraftId: Map<string, string>;
};

const draftIdsByCourseId = new Map<string, DraftIds>();
let editedCourseId: string | null = null;
const draftStarters = new Map<string, DraftStarter>();
const pendingDraftStarts = new Map<string, PendingDraftStart>();
const draftWriteIdleListeners: (() => void)[] = [];
let draftWritesInFlight = 0;

const editedCourseDraftIds = () =>
  editedCourseId ? draftIdsByCourseId.get(editedCourseId) : undefined;

/** Call it once the course's draft is published or discarded; its rows are no longer edited by those IDs. */
export const forgetDraftIds = (courseId: string) => {
  draftIdsByCourseId.delete(courseId);
};

/**
 * Marks the course as the one being edited, so only its writes are sent to its draft. Returns
 * the function to call when the editor leaves it, which forgets the course's draft IDs.
 */
export const openCourseEditor = (courseId: string) => {
  editedCourseId = courseId;

  return () => {
    if (editedCourseId === courseId) editedCourseId = null;
    forgetDraftIds(courseId);
  };
};

/**
 * Lets edits made before a course's draft exists start that draft. Returns the function that
 * stops it, for when the editor leaves the course or the draft is no longer required.
 */
export const registerDraftStarter = (courseId: string, startDraft: DraftStarter) => {
  draftStarters.set(courseId, startDraft);

  return () => {
    if (draftStarters.get(courseId) === startDraft) draftStarters.delete(courseId);
  };
};

const settleDraftStart = (courseId: string) => {
  pendingDraftStarts.get(courseId)?.settle();
  pendingDraftStarts.delete(courseId);
};

/**
 * Call it as soon as the draft exists. Held writes then go to the draft, and the editor's forms
 * can carry unsaved edits over when it reloads on the draft.
 */
export const rememberDraftIds = (courseId: string, copiedIds: CopiedIds) => {
  draftIdsByCourseId.set(courseId, {
    draftIdByPublishedId: new Map(
      copiedIds.map(({ publishedId, draftId }) => [publishedId, draftId]),
    ),
    publishedIdByDraftId: new Map(
      copiedIds.map(({ publishedId, draftId }) => [draftId, publishedId]),
    ),
  });
  settleDraftStart(courseId);
};

/**
 * Starts the course's draft once, however many edits ask for it. Resolves when the draft exists
 * or could not be started; a failed start is reported by the request itself, and edits then reach
 * the API and are refused.
 */
export const startDraftInBackground = (courseId: string) => {
  const pendingDraftStart = pendingDraftStarts.get(courseId);
  if (pendingDraftStart) return pendingDraftStart.promise;

  const startDraft = draftStarters.get(courseId);
  if (!startDraft) return Promise.resolve();

  let settle: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    settle = resolve;
  });
  pendingDraftStarts.set(courseId, { promise, settle });

  startDraft()
    .catch(() => undefined)
    .finally(() => settleDraftStart(courseId));

  return promise;
};

/**
 * Counts a write on its way to a newly started draft until the returned function is called, so
 * the editor reloads on the draft only once the write is in it.
 */
export const beginDraftWrite = () => {
  draftWritesInFlight += 1;
  let hasEnded = false;

  return () => {
    if (hasEnded) return;
    hasEnded = true;
    draftWritesInFlight -= 1;
    if (!draftWritesInFlight) draftWriteIdleListeners.splice(0).forEach((notify) => notify());
  };
};

export const waitForDraftWrites = () =>
  draftWritesInFlight
    ? new Promise<void>((resolve) => draftWriteIdleListeners.push(resolve))
    : Promise.resolve();

export const hasDraftStarter = () => draftStarters.size > 0;

export const startRegisteredDrafts = () =>
  Promise.all([...draftStarters.keys()].map(startDraftInBackground));

export const isDraftStarting = () => pendingDraftStarts.size > 0;

/** Resolves once every draft being started exists or could not be started. */
export const waitForDraftStarts = () =>
  Promise.all([...pendingDraftStarts.values()].map(({ promise }) => promise)).then(() => undefined);

/** Whether the course being edited has a draft its writes go to. */
export const hasDraftIds = () => Boolean(editedCourseDraftIds()?.draftIdByPublishedId.size);

export const draftIdOf = (publishedId: string) =>
  editedCourseDraftIds()?.draftIdByPublishedId.get(publishedId);

/** The same item before and after the editor moved onto a new draft, for keeping it mounted. */
export const sameItemKeyOf = ({ sortableId }: { sortableId: string }) =>
  editedCourseDraftIds()?.publishedIdByDraftId.get(sortableId) ?? sortableId;

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const draftIdReplacer = (draftIdByPublishedId: Map<string, string>) => {
  const inText = (text: string) =>
    text.replace(UUID_REGEX, (id) => draftIdByPublishedId.get(id.toLowerCase()) ?? id);

  const inFormData = (formData: FormData) => {
    const replaced = new FormData();
    formData.forEach((entry, key) =>
      replaced.append(key, typeof entry === "string" ? inText(entry) : entry),
    );
    return replaced;
  };

  const inValue = (value: unknown): unknown =>
    match(value)
      .with(P.string, inText)
      .with(P.array(), (entries) => entries.map(inValue))
      .with(P.instanceOf(FormData), inFormData)
      .with(P.union(P.instanceOf(Blob), P.instanceOf(Date)), (unchanged) => unchanged)
      .when(isPlainRecord, (record) =>
        Object.fromEntries(Object.entries(record).map(([key, entry]) => [key, inValue(entry)])),
      )
      .otherwise((unchanged) => unchanged);

  return inValue;
};

/**
 * Replaces every ID of a published row of the course being edited with the ID of its copy in the
 * draft, anywhere in the value, including inside text such as rich text links. Other values, and
 * every value while no course with a draft is being edited, are returned unchanged.
 */
export const withDraftIds = <TValue>(value: TValue): TValue => {
  const draftIds = editedCourseDraftIds();
  if (!draftIds?.draftIdByPublishedId.size) return value;

  return draftIdReplacer(draftIds.draftIdByPublishedId)(value) as TValue;
};
