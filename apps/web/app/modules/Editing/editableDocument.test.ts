import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditableDocument, type EditableDocumentOptions } from "./editableDocument";
import { SAVE_RESULT_KIND, SAVE_STATUS } from "./editableDocument.types";

const initial = { title: "Title", description: "Body", revision: 1 };
type Document = typeof initial;
type Save = EditableDocumentOptions<Document>["save"];

function setup() {
  const save = vi.fn<Save>(async (base, changes) => ({
    kind: SAVE_RESULT_KIND.SAVED,
    document: { ...base, ...changes, revision: base.revision + 1 },
  }));
  const editor = createEditableDocument({ initial, fields: ["title", "description"], save });
  return { editor, save };
}

describe("editable document", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("debounces body changes, commits titles on blur and ignores reverted edits", async () => {
    const { editor, save } = setup();
    editor.update({ title: "Typing" }, null);
    await vi.advanceTimersByTimeAsync(12000);
    expect(save).not.toHaveBeenCalled();
    editor.update({ title: initial.title }, null);
    await editor.flush();
    editor.update({ description: "First" });
    await vi.advanceTimersByTimeAsync(1400);
    editor.update({ description: "Final" });
    await vi.advanceTimersByTimeAsync(1499);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledWith(initial, { description: "Final" });
    expect(editor.hasPending()).toBe(false);
  });

  it("bounds continuous typing to ten seconds between requests", async () => {
    const { editor, save } = setup();
    for (let second = 0; second < 10; second++) {
      editor.update({ description: String(second) });
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(initial, { description: "9" });
  });

  it("coalesces overlapping saves and awaits newer changes before navigation", async () => {
    const { editor, save } = setup();
    let release = () => {};
    save.mockImplementationOnce(async (base, changes) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return { kind: SAVE_RESULT_KIND.SAVED, document: { ...base, ...changes, revision: 2 } };
    });
    editor.update({ description: "First" });
    const flushed = editor.flush();
    editor.update({ description: "Second" });
    editor.update({ description: "Third" });
    // Undoing a sent change must still result in a compensating save.
    editor.update({ description: initial.description });
    expect(editor.flush()).toBe(flushed);
    expect(save).toHaveBeenCalledTimes(1);
    release();
    expect(await flushed).toBe(true);
    expect(save).toHaveBeenLastCalledWith(
      { ...initial, description: "First", revision: 2 },
      { description: "Body" },
    );
    expect(editor.snapshot().base.revision).toBe(3);
  });

  it("keeps a pending block timer from saving a title before blur", async () => {
    const { editor, save } = setup();
    editor.update({ description: "Reordered" }, 500);
    await vi.advanceTimersByTimeAsync(200);
    editor.update({ title: "Work in progress" }, null);
    await vi.advanceTimersByTimeAsync(10000);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(initial, { description: "Reordered" });
    expect(editor.snapshot().status).toBe(SAVE_STATUS.DIRTY);
    expect(editor.snapshot().value.title).toBe("Work in progress");
    editor.update({ title: initial.title }, null);
    expect(await editor.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("never commits a title mid-keystroke when a body save finishes", async () => {
    const { editor, save } = setup();
    editor.update({ description: "Saved body" });
    const writing = editor.flush();
    editor.update({ title: "Typing" }, null);
    expect(editor.pendingSave()).toBe(writing);
    expect(await writing).toBe(false);
    await vi.advanceTimersByTimeAsync(12000);
    expect(editor.snapshot().status).toBe(SAVE_STATUS.DIRTY);
    expect(save).toHaveBeenCalledTimes(1);
    expect(editor.snapshot().base.title).toBe(initial.title);
    editor.update({ title: initial.title }, null);
    expect(await editor.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("keeps the normal debounce after a save finishes while the author is typing", async () => {
    const { editor, save } = setup();
    editor.update({ description: "First" });
    const writing = editor.flush();
    editor.update({ description: "Second" });
    await writing;
    await vi.advanceTimersByTimeAsync(1499);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(
      { ...initial, description: "First", revision: 2 },
      { description: "Second" },
    );
    expect(editor.hasPending()).toBe(false);
  });

  it("does not commit an unfinished title when the first body save starts a draft", async () => {
    const { editor, save } = setup();
    const draft = { ...initial, revision: 4 };
    save.mockResolvedValueOnce({
      kind: SAVE_RESULT_KIND.CHANGED,
      document: draft,
      remap: (value) => ({ ...value, revision: 4 }),
    });
    editor.update({ description: "First" });
    const writing = editor.flush();
    editor.update({ title: "Still typing" }, null);
    await writing;
    expect(save).toHaveBeenLastCalledWith(draft, { description: "First" });
    expect(editor.snapshot().base.title).toBe(initial.title);
    expect(editor.snapshot().value.title).toBe("Still typing");
    expect(await editor.flush()).toBe(true);
    expect(save).toHaveBeenLastCalledWith(
      { ...draft, description: "First", revision: 5 },
      { title: "Still typing" },
    );
  });

  it("keeps local edits on failure and retries only unsaved fields", async () => {
    const { editor, save } = setup();
    save.mockRejectedValueOnce(new Error("offline"));
    editor.update({ title: "New title" });
    expect(await editor.flush()).toBe(false);
    expect(editor.snapshot().status).toBe(SAVE_STATUS.ERROR);
    expect(editor.snapshot().value.title).toBe("New title");
    expect(await editor.flush()).toBe(true);
    expect(save).toHaveBeenLastCalledWith(initial, { title: "New title" });
  });

  it("automatically reconciles disjoint edits without replacing the other author's title", async () => {
    const { editor, save } = setup();
    const remote = { ...initial, title: "Remote", revision: 2 };
    save.mockResolvedValueOnce({ kind: SAVE_RESULT_KIND.CHANGED, document: remote });
    editor.update({ description: "Local" });
    expect(await editor.flush()).toBe(true);
    expect(save).toHaveBeenLastCalledWith(remote, { description: "Local" });
    expect(editor.snapshot().value).toEqual({ ...remote, description: "Local", revision: 3 });
  });

  it.each([true, false])(
    "requires a decision before resolving same-field edits (keep local %s)",
    async (keep) => {
      const { editor, save } = setup();
      const remote = { ...initial, title: "Remote", revision: 2 };
      save.mockResolvedValueOnce({ kind: SAVE_RESULT_KIND.CHANGED, document: remote });
      editor.update({ title: "Mine", description: "Also mine" });
      expect(await editor.flush()).toBe(false);
      expect(editor.snapshot().status).toBe(SAVE_STATUS.CONFLICT);
      expect(await editor.flush()).toBe(false);
      expect(save).toHaveBeenCalledTimes(1);
      await editor.resolve(keep);
      expect(editor.snapshot().base).toEqual({
        ...initial,
        title: keep ? "Mine" : "Remote",
        description: "Also mine",
        revision: 3,
      });
    },
  );

  it("updates the review snapshot and removes conflict actions if the version changes", async () => {
    const { editor, save } = setup();
    editor.update({ title: "Mine" }, null);
    editor.refresh({ ...initial, title: "Theirs", revision: 2 });
    const latest = { ...initial, title: "Theirs again", revision: 3 };
    editor.refresh(latest);
    expect(editor.snapshot().conflict).toEqual(latest);
    editor.invalidate();
    expect(editor.snapshot().status).toBe(SAVE_STATUS.INVALIDATED);
    expect(editor.snapshot().conflict).toBeUndefined();
    expect(editor.snapshot().value.title).toBe("Mine");
    await editor.resolve(true);
    expect(await editor.flush()).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("never retries after version invalidation and cancels pending timers on close", async () => {
    const { editor, save } = setup();
    save.mockResolvedValueOnce({ kind: SAVE_RESULT_KIND.INVALIDATED });
    editor.update({ title: "Old draft" });
    await editor.flush();
    await editor.flush();
    expect(editor.snapshot().status).toBe(SAVE_STATUS.INVALIDATED);
    expect(save).toHaveBeenCalledTimes(1);
    editor.discard();
    editor.update({ title: "Before unmount" });
    editor.close();
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("checks a restored draft against the latest snapshot before saving", async () => {
    const { editor, save } = setup();
    await editor.refresh({ ...initial, revision: 2, title: "Remote" });
    await editor.restore(initial, { ...initial, title: "Recovered" });
    expect(editor.snapshot().status).toBe(SAVE_STATUS.CONFLICT);
    expect(save).not.toHaveBeenCalled();
  });

  it("preserves a pending title on a disjoint remote update until blur", async () => {
    const { editor, save } = setup();
    editor.update({ title: "Work in progress" }, null);
    const latest = { ...initial, revision: 2, description: "New body" };
    editor.refresh(latest);
    await vi.advanceTimersByTimeAsync(12000);
    expect(save).not.toHaveBeenCalled();
    expect(editor.snapshot().value.description).toBe("New body");
    await editor.flush();
    expect(save).toHaveBeenCalledWith(latest, { title: "Work in progress" });
  });

  it("does not restart a structural change timer on a remote title change", async () => {
    const { editor, save } = setup();
    editor.update({ description: "Reordered" }, 500);
    await vi.advanceTimersByTimeAsync(450);
    const latest = { ...initial, revision: 2, title: "New title" };
    editor.refresh(latest);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(50);
    expect(save).toHaveBeenCalledWith(latest, { description: "Reordered" });
  });

  it("leaves a clean invalidated session without prompting for unsaved text", () => {
    const { editor } = setup();
    editor.invalidate();
    expect(editor.hasPending()).toBe(false);
    editor.update({ title: "Late" });
    expect(editor.snapshot().value).toEqual(initial);
  });

  it("uses the draft mapping for changes typed while the draft is being copied", async () => {
    const { editor, save } = setup();
    const draft = { ...initial, description: "Draft resource", revision: 4 };
    save.mockResolvedValueOnce({
      kind: SAVE_RESULT_KIND.CHANGED,
      document: draft,
      remap: (value) => ({
        ...value,
        description: value.description.replace("Body", "Draft resource"),
      }),
    });
    editor.update({ title: "Title 2" });
    const commit = editor.flush();
    editor.update({ description: "Body with changes" });
    expect(editor.flush()).toBe(commit);
    expect(await commit).toBe(true);
    expect(save).toHaveBeenLastCalledWith(draft, {
      title: "Title 2",
      description: "Draft resource with changes",
    });
  });

  it("does not clear recovery during an idle refresh and clears it after a successful save", async () => {
    const { save } = setup();
    const onChange = vi.fn();
    const editor = createEditableDocument({
      initial,
      save,
      fields: ["title", "description"],
      onChange,
    });
    editor.refresh({ ...initial, revision: 2 });
    expect(onChange).not.toHaveBeenCalled();
    editor.update({ title: "Saved" });
    await editor.flush();
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith(editor.snapshot().base, null);
  });
});
