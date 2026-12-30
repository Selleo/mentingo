import {
  SAVE_RESULT_KIND,
  SAVE_STATUS,
  type EditableDocumentOptions,
  type SaveStatus,
} from "./editableDocument.types";

export type { EditableDocumentOptions, SaveStatus };

type State<Document> = {
  base: Document;
  value: Document;
  status: SaveStatus;
  conflict?: Document;
};

const DEBOUNCE_MS = 1500;
const MAX_WAIT_MS = 10000;

/** One instance per open document. Only the server can advance its revision. */
export function createEditableDocument<Document extends object>({
  initial,
  fields,
  save,
  equal = Object.is,
  valid,
  onChange,
  onReplace,
}: EditableDocumentOptions<Document>) {
  let state: State<Document> = { base: initial, value: initial, status: SAVE_STATUS.IDLE };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirtySince: number | undefined;
  let inFlight: Promise<boolean> | undefined;
  let requested: Document | undefined;
  let closed = false;

  function changesSince(base: Document, value: Document) {
    const changes: Partial<Document> = {};
    for (const field of fields) {
      if (!equal(base[field], value[field])) changes[field] = value[field];
    }
    return changes;
  }

  function dirty() {
    return fields.some((field) => !equal(state.base[field], state.value[field]));
  }

  function notify(next: State<Document>) {
    const wasPending = dirty() || state.status === SAVE_STATUS.SAVING;
    const previous = state;
    state = next;
    // Do not touch a recovery record on an idle refetch. It may still be
    // awaiting the user's decision after a reload.
    if (dirty() && (previous.base !== next.base || previous.value !== next.value)) {
      onChange?.(state.base, state.value);
    } else if (wasPending && !dirty() && state.status !== SAVE_STATUS.SAVING) {
      onChange?.(state.base, null);
    }
    listeners.forEach((listener) => listener());
  }

  function cancelTimer() {
    clearTimeout(timer);
    dirtySince = undefined;
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    dirtySince ??= Date.now();
    timer = setTimeout(
      () => void flush(),
      Math.min(delay, MAX_WAIT_MS - (Date.now() - dirtySince)),
    );
  }

  function paused() {
    return state.status === SAVE_STATUS.CONFLICT || state.status === SAVE_STATUS.INVALIDATED;
  }

  function update(patch: Partial<Document>, delay: number | null = DEBOUNCE_MS) {
    if (closed || paused()) return;
    // A block action can start a timer without focusing the text editor.
    // Commit that snapshot before accepting the first blur-only keystroke.
    if (delay === null && dirtySince !== undefined) void flush();
    const value = { ...state.value, ...patch };
    if (inFlight) {
      notify({ ...state, value });
      // Typing while a request is running still gets its own debounce. A
      // title started during a body save waits for its own blur or Enter.
      if (delay !== null) schedule(delay);
      return;
    }
    const changed = fields.some((field) => !equal(state.base[field], value[field]));
    notify({ ...state, value, status: changed ? SAVE_STATUS.DIRTY : SAVE_STATUS.IDLE });
    if (!changed) cancelTimer();
    else if (delay !== null) schedule(delay);
  }

  // Changes to other fields (or another locale) can be safely rebased. Two
  // changes to the same HTML field always require an explicit choice.
  function reconcile(latest: Document, base = state.base, value = state.value) {
    const overlap = fields.some(
      (field) =>
        !equal(base[field], value[field]) &&
        !equal(base[field], latest[field]) &&
        !equal(value[field], latest[field]),
    );
    if (overlap) {
      onReplace?.(value);
      notify({ base, value, status: SAVE_STATUS.CONFLICT, conflict: latest });
      return false;
    }
    const merged = { ...latest, ...changesSince(base, value) };
    onReplace?.(merged);
    const pending = fields.some((field) => !equal(latest[field], merged[field]));
    notify({ base: latest, value: merged, status: pending ? SAVE_STATUS.DIRTY : SAVE_STATUS.IDLE });
    return true;
  }

  async function drain(): Promise<boolean> {
    let rebases = 0;
    while (dirty() && !closed) {
      const { base } = state;
      const value = requested;
      requested = undefined;
      if (!value || !fields.some((field) => !equal(base[field], value[field]))) {
        notify({ ...state, status: SAVE_STATUS.DIRTY });
        return false;
      }
      if (valid && !valid(value)) {
        notify({ ...state, status: SAVE_STATUS.ERROR });
        return false;
      }
      notify({ ...state, status: SAVE_STATUS.SAVING });
      try {
        const result = await save(base, changesSince(base, value));
        if (result.kind === SAVE_RESULT_KIND.INVALIDATED) {
          notify({ ...state, status: SAVE_STATUS.INVALIDATED });
          return false;
        }
        if (result.kind === SAVE_RESULT_KIND.CHANGED) {
          const remap = result.remap ?? ((document: Document) => document);
          const previous = remap(base);
          const current = remap(state.value);
          const committed = remap(requested ?? value);
          if (!reconcile(result.document, previous, current)) return false;
          // Retry only confirmed fields. An edit made during draft creation
          // remains local until its own timer or explicit flush.
          requested = { ...result.document };
          for (const field of fields) {
            if (
              !equal(previous[field], committed[field]) &&
              equal(current[field], committed[field])
            )
              requested[field] = committed[field];
          }
          // Bound automatic retries in a busy document.
          if (++rebases > 2 && dirty()) {
            notify({ ...state, status: SAVE_STATUS.ERROR });
            return false;
          }
        } else {
          if (requested) requested = { ...result.document, ...changesSince(value, requested) };
          const newerEdits = changesSince(value, state.value);
          notify({
            base: result.document,
            value: { ...result.document, ...newerEdits },
            status: SAVE_STATUS.SAVING,
          });
          rebases = 0;
        }
      } catch {
        notify({ ...state, status: SAVE_STATUS.ERROR });
        return false;
      }
    }
    if (dirty()) return false;
    notify({ ...state, status: SAVE_STATUS.SAVED });
    return true;
  }

  function flush() {
    cancelTimer();
    if (closed || paused()) return Promise.resolve(false);
    if (!inFlight && !dirty()) return Promise.resolve(true);
    requested = state.value;
    if (inFlight) return inFlight;
    inFlight = drain().finally(() => {
      requested = undefined;
      inFlight = undefined;
    });
    return inFlight;
  }

  function resolve(keepLocal: boolean) {
    const { conflict, base, value } = state;
    if (!conflict) return;
    const fieldsToKeep = changesSince(base, value);
    if (!keepLocal) {
      for (const field of fields) {
        if (!equal(base[field], conflict[field])) delete fieldsToKeep[field];
      }
    }
    const merged = { ...conflict, ...fieldsToKeep };
    onReplace?.(merged);
    notify({ base: conflict, value: merged, status: SAVE_STATUS.IDLE });
    return flush();
  }

  return {
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update,
    flush,
    resolve,
    pendingSave: () => inFlight,
    hasPending: () => dirty() || !!inFlight,
    restore(base: Document, value: Document) {
      if (inFlight || dirty() || paused()) return;
      if (reconcile(state.base, base, value)) return flush();
    },
    refresh(latest: Document) {
      if (closed || inFlight || state.status === SAVE_STATUS.INVALIDATED) return;
      if (state.status === SAVE_STATUS.CONFLICT) {
        notify({ ...state, conflict: latest });
        return;
      }
      // A remote save is not a blur event. Preserve any pending debounce
      // and leave a title being typed locally unsaved until the author commits.
      if (!reconcile(latest) || !dirty()) cancelTimer();
    },
    invalidate() {
      if (closed || inFlight) return;
      cancelTimer();
      notify({ base: state.base, value: state.value, status: SAVE_STATUS.INVALIDATED });
    },
    discard() {
      if (inFlight) return;
      cancelTimer();
      onReplace?.(state.base);
      notify({ base: state.base, value: state.base, status: SAVE_STATUS.IDLE });
    },
    open() {
      closed = false;
    },
    close() {
      closed = true;
      cancelTimer();
    },
  };
}
