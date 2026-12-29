import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SAVE_STATUS, type SaveStatus } from "~/modules/Editing/editableDocument.types";
import { renderWith } from "~/utils/testUtils";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { InlineSaveStatus } from "./InlineSaveStatus";

const editor = { flush: vi.fn(), discard: vi.fn(), resolve: vi.fn() };
const resolveRecovery = vi.fn();

vi.mock("./LessonEditors", () => ({ LessonEditors: () => null }));

const renderStatus = (
  status: SaveStatus,
  props: Partial<React.ComponentProps<typeof InlineSaveStatus>> = {},
) =>
  renderWith({ withQuery: true }).render(
    <InlineSaveStatus
      editor={editor}
      kicker={null}
      status={status}
      isDraft={false}
      editors={[]}
      recovery={false}
      resolveRecovery={resolveRecovery}
      getUnsavedText={() => "My text"}
      {...props}
    />,
  );

describe("InlineSaveStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("resolves the conflict with the chosen version", () => {
    renderStatus(SAVE_STATUS.CONFLICT, { hasUnsavedChanges: true });

    const conflict = within(screen.getByTestId(LEARNING_HANDLES.INLINE_CONFLICT));
    fireEvent.click(conflict.getByTestId(LEARNING_HANDLES.INLINE_USE_LATEST));
    expect(editor.resolve).toHaveBeenLastCalledWith(false);
    fireEvent.click(conflict.getByTestId(LEARNING_HANDLES.INLINE_KEEP_MINE));
    expect(editor.resolve).toHaveBeenLastCalledWith(true);
  });

  it("offers to copy only when paused edits would be lost", () => {
    const { unmount } = renderStatus(SAVE_STATUS.INVALIDATED);
    expect(screen.queryByTestId(LEARNING_HANDLES.INLINE_COPY)).toBeNull();
    unmount();

    renderStatus(SAVE_STATUS.INVALIDATED, { hasUnsavedChanges: true });
    expect(screen.getByTestId(LEARNING_HANDLES.INLINE_COPY)).toBeInTheDocument();
  });

  it("explains why a save failed and lets the author retry or discard", () => {
    renderStatus(SAVE_STATUS.ERROR, { invalidMessage: "Enter a lesson title." });

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a lesson title.");
    fireEvent.click(screen.getByTestId(LEARNING_HANDLES.INLINE_RETRY));
    expect(editor.flush).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId(LEARNING_HANDLES.INLINE_DISCARD));
    expect(editor.discard).toHaveBeenCalled();
  });

  it("offers unsaved edits from an earlier visit", () => {
    renderStatus(SAVE_STATUS.IDLE, { recovery: true });

    fireEvent.click(screen.getByTestId(LEARNING_HANDLES.INLINE_RESTORE));
    expect(resolveRecovery).toHaveBeenCalledWith(true);
  });
});
