export type SaveStatus =
  | "idle"
  | "dirty"
  | "saving"
  | "saved"
  | "error"
  | "conflict"
  | "invalidated";

type State<Document> = {
  base: Document;
  value: Document;
  status: SaveStatus;
  conflict?: Document;
};

type SaveResult<Document> =
  | { kind: "saved"; document: Document }
  | { kind: "changed"; document: Document; remap?: (value: Document) => Document }
  | { kind: "invalidated" };

export type EditableDocumentOptions<Document> = {
  initial: Document;
  fields: readonly (keyof Document)[];
  save: (base: Document, changes: Partial<Document>) => Promise<SaveResult<Document>>;
  valid?: (value: Document) => boolean;
  onReplace?: (value: Document) => void;
  onChange?: (base: Document, draft: Document | null) => void;
};

const DEBOUNCE_MS = 1500;
const MAX_WAIT_MS = 10000;

/** One instance per open document. Only the server can advance its revision. */
export function createEditableDocument<Document extends object>({
  initial,
  fields,
  save,
  valid,
  onChange,
  onReplace,
}: EditableDocumentOptions<Document>) {
  let state: State<Document> = { base: initial, value: initial, status: "idle" };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirtySince: number | undefined;
  let inFlight: Promise<boolean> | undefined;
  let requested: Document | undefined;
  let closed = false;

  function changesSince(base: Document, value: Document) {
    const changes: Partial<Document> = {};
    for (const field of fields) {
      if (base[field] !== value[field]) changes[field] = value[field];
    }
    return changes;
  }

  function dirty() {
    return fields.some((field) => state.base[field] !== state.value[field]);
  }

  function notify(next: State<Document>) {
    const wasPending = dirty() || state.status === "saving";
    const previous = state;
    state = next;
    // Do not touch a recovery record on an idle refetch. It may still be
    // awaiting the user's decision after a reload.
    if (dirty() && (previous.base !== next.base || previous.value !== next.value)) {
      onChange?.(state.base, state.value);
    } else if (wasPending && !dirty() && state.status !== "saving") {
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
    return state.status === "conflict" || state.status === "invalidated";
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
    const changed = fields.some((field) => state.base[field] !== value[field]);
    notify({ ...state, value, status: changed ? "dirty" : "idle" });
    if (!changed) cancelTimer();
    else if (delay !== null) schedule(delay);
  }

  // Changes to other fields (or another locale) can be safely rebased. Two
  // changes to the same HTML field always require an explicit choice.
  function reconcile(latest: Document, base = state.base, value = state.value) {
    const overlap = fields.some(
      (field) =>
        base[field] !== value[field] &&
        base[field] !== latest[field] &&
        value[field] !== latest[field],
    );
    if (overlap) {
      onReplace?.(value);
      notify({ base, value, status: "conflict", conflict: latest });
      return false;
    }
    const merged = { ...latest, ...changesSince(base, value) };
    onReplace?.(merged);
    const pending = fields.some((field) => latest[field] !== merged[field]);
    notify({ base: latest, value: merged, status: pending ? "dirty" : "idle" });
    return true;
  }

  async function drain(): Promise<boolean> {
    let rebases = 0;
    while (dirty() && !closed) {
      const { base } = state;
      const value = requested;
      requested = undefined;
      if (!value || !fields.some((field) => base[field] !== value[field])) {
        notify({ ...state, status: "dirty" });
        return false;
      }
      if (valid && !valid(value)) {
        notify({ ...state, status: "error" });
        return false;
      }
      notify({ ...state, status: "saving" });
      try {
        const result = await save(base, changesSince(base, value));
        if (result.kind === "invalidated") {
          notify({ ...state, status: "invalidated" });
          return false;
        }
        if (result.kind === "changed") {
          const remap = result.remap ?? ((document: Document) => document);
          const previous = remap(base);
          const current = remap(state.value);
          const committed = remap(requested ?? value);
          if (!reconcile(result.document, previous, current)) return false;
          // Retry only confirmed fields. An edit made during draft creation
          // remains local until its own timer or explicit flush.
          requested = { ...result.document };
          for (const field of fields) {
            if (previous[field] !== committed[field] && current[field] === committed[field])
              requested[field] = committed[field];
          }
          // Bound automatic retries in a busy document.
          if (++rebases > 2 && dirty()) {
            notify({ ...state, status: "error" });
            return false;
          }
        } else {
          if (requested) requested = { ...result.document, ...changesSince(value, requested) };
          const newerEdits = changesSince(value, state.value);
          notify({
            base: result.document,
            value: { ...result.document, ...newerEdits },
            status: "saving",
          });
          rebases = 0;
        }
      } catch {
        notify({ ...state, status: "error" });
        return false;
      }
    }
    if (dirty()) return false;
    notify({ ...state, status: "saved" });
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
        if (base[field] !== conflict[field]) delete fieldsToKeep[field];
      }
    }
    const merged = { ...conflict, ...fieldsToKeep };
    onReplace?.(merged);
    notify({ base: conflict, value: merged, status: "idle" });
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
      if (closed || inFlight || state.status === "invalidated") return;
      if (state.status === "conflict") {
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
      notify({ base: state.base, value: state.value, status: "invalidated" });
    },
    discard() {
      if (inFlight) return;
      cancelTimer();
      onReplace?.(state.base);
      notify({ base: state.base, value: state.base, status: "idle" });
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
