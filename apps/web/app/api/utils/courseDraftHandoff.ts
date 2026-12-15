import type { StartCourseDraftResponse } from "../generated-api";

type CopiedIds = StartCourseDraftResponse["data"]["copiedIds"];
type DraftStarter = () => Promise<unknown>;
type PendingDraftStart = { promise: Promise<void>; settle: () => void };

const UUID_REGEX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

const draftIdByPublishedId = new Map<string, string>();
const publishedIdByDraftId = new Map<string, string>();
const draftStarters = new Map<string, DraftStarter>();
const pendingDraftStarts = new Map<string, PendingDraftStart>();
const draftWriteIdleListeners: (() => void)[] = [];
let draftWritesInFlight = 0;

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
  copiedIds.forEach(({ publishedId, draftId }) => {
    draftIdByPublishedId.set(publishedId, draftId);
    publishedIdByDraftId.set(draftId, publishedId);
  });
  settleDraftStart(courseId);
};

/** Call it once the draft is published or discarded; its rows are no longer edited by those IDs. */
export const forgetDraftIds = () => {
  draftIdByPublishedId.clear();
  publishedIdByDraftId.clear();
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

export const hasDraftIds = () => draftIdByPublishedId.size > 0;

export const draftIdOf = (publishedId: string) => draftIdByPublishedId.get(publishedId);

/** The same item before and after the editor moved onto a new draft, for keeping it mounted. */
export const sameItemKeyOf = ({ sortableId }: { sortableId: string }) =>
  publishedIdByDraftId.get(sortableId) ?? sortableId;

const withDraftIdsInText = (text: string) =>
  text.replace(UUID_REGEX, (id) => draftIdByPublishedId.get(id.toLowerCase()) ?? id);

const withDraftIdsInValue = (value: unknown): unknown => {
  if (typeof value === "string") return withDraftIdsInText(value);
  if (Array.isArray(value)) return value.map(withDraftIdsInValue);
  if (value instanceof FormData) {
    const formData = new FormData();
    value.forEach((entry, key) =>
      formData.append(key, typeof entry === "string" ? withDraftIdsInText(entry) : entry),
    );
    return formData;
  }
  if (value instanceof Blob || value instanceof Date) return value;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, withDraftIdsInValue(entry)]),
    );
  }

  return value;
};

/**
 * Replaces every ID of a published row with the ID of its copy in the draft, anywhere in the
 * value, including inside text such as rich text links. Other values are returned unchanged.
 */
export const withDraftIds = <TValue>(value: TValue): TValue => {
  if (!hasDraftIds()) return value;

  return withDraftIdsInValue(value) as TValue;
};
