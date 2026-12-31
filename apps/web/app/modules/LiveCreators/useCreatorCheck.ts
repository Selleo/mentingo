import { isAxiosError } from "axios";
import { useCallback, useEffect, useRef, useState } from "react";

import type { CreatorPreview } from "./CreatorReview";

const SELECTION_DELAY = 400;

export type CreatorCheck =
  | { status: "checking" }
  | { status: "failed"; error: unknown }
  | { status: "done"; preview: CreatorPreview };

/**
 * Keeps the impact in step with the draft. Each change to it withdraws the previous
 * result at once, so the author can only approve what was checked.
 */
export function useCreatorCheck({
  operationIds,
  paused,
  preview,
}: {
  operationIds: string[];
  paused: boolean;
  preview: (operationIds: string[]) => Promise<CreatorPreview>;
}) {
  const [result, setResult] = useState<{ key: string; check: CreatorCheck }>();
  const [attempt, setAttempt] = useState(0);
  const latestPreview = useRef(preview);
  latestPreview.current = preview;
  const latestIds = useRef(operationIds);
  latestIds.current = operationIds;
  const checkedBefore = useRef(false);
  const key = `${attempt}:${operationIds.join(",")}`;

  useEffect(() => {
    if (paused) return;
    let current = true;
    const run = async () => {
      checkedBefore.current = true;
      try {
        const next = await latestPreview.current(latestIds.current);
        if (current) setResult({ key, check: { status: "done", preview: next } });
      } catch (error) {
        if (current) setResult({ key, check: { status: "failed", error } });
      }
    };
    const timer = window.setTimeout(run, checkedBefore.current ? SELECTION_DELAY : 0);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [key, paused]);

  const recheck = useCallback(() => setAttempt((count) => count + 1), []);
  /** A changed configuration makes the approved result outdated, so it has to be checked again. */
  const recheckAfter = useCallback(
    (error: unknown) => {
      if (isAxiosError(error) && error.response?.status === 409) recheck();
    },
    [recheck],
  );
  const check: CreatorCheck = result?.key === key ? result.check : { status: "checking" };
  return { check, key, recheck, recheckAfter };
}
