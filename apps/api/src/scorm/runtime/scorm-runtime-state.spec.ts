import { SCORM_COMPLETION_STATUS, SCORM_SUCCESS_STATUS } from "@repo/shared";

import {
  buildInitialRuntimeState,
  mergeRuntimeCommit,
  toScormRuntimeValues,
} from "./scorm-runtime-state";
import { PROTECTED_COMPLETION_COMMITS } from "./scorm-runtime-state.scenarios";

import type { StoredScormRuntimeState } from "../scorm.types";

const completedState = (
  lessonStatus: string,
  successStatus: StoredScormRuntimeState["successStatus"] = SCORM_SUCCESS_STATUS.UNKNOWN,
): StoredScormRuntimeState => ({
  rawCmiJson: { "cmi.core.lesson_status": lessonStatus, "cmi.core.score.raw": "90" },
  completionStatus: SCORM_COMPLETION_STATUS.COMPLETED,
  successStatus,
  totalTime: "0000:10:00.00",
});

describe("SCORM runtime state", () => {
  it("drops non-string values from stored CMI JSON", () => {
    expect(toScormRuntimeValues({ "cmi.core.lesson_status": "passed", count: 3 })).toEqual({
      "cmi.core.lesson_status": "passed",
    });
    expect(toScormRuntimeValues(["passed"])).toEqual({});
  });

  it("starts new attempts ab-initio and keeps stored values on resume", () => {
    expect(buildInitialRuntimeState(null, false)).toEqual({
      "cmi.core.lesson_status": "not attempted",
      "cmi.core.entry": "ab-initio",
      "cmi.core.total_time": "0000:00:00.00",
    });
    expect(
      buildInitialRuntimeState({ "cmi.core.lesson_status": "incomplete" }, true),
    ).toMatchObject({ "cmi.core.lesson_status": "incomplete", "cmi.core.entry": "resume" });
  });

  it.each(PROTECTED_COMPLETION_COMMITS)(
    "keeps a $storedStatus SCO from moving to $committedStatus",
    ({ storedStatus, storedSuccessStatus, committedStatus, expectedStatus }) => {
      const merged = mergeRuntimeCommit({
        storedState: completedState(storedStatus, storedSuccessStatus),
        committedValues: { "cmi.core.lesson_status": committedStatus },
        shouldRollupSessionTime: false,
      });

      expect(merged["cmi.core.lesson_status"]).toBe(expectedStatus);
    },
  );

  it("lets a failed SCO be retaken", () => {
    const merged = mergeRuntimeCommit({
      storedState: completedState("failed", SCORM_SUCCESS_STATUS.FAILED),
      committedValues: { "cmi.core.lesson_status": "incomplete" },
      shouldRollupSessionTime: false,
    });

    expect(merged["cmi.core.lesson_status"]).toBe("incomplete");
  });

  it("resets a completed SCO when the learner restarts it with cleared scores", () => {
    const merged = mergeRuntimeCommit({
      storedState: completedState("passed", SCORM_SUCCESS_STATUS.PASSED),
      committedValues: {
        "cmi.core.lesson_status": "not attempted",
        "cmi.core.score.raw": "",
        "cmi.core.score.min": "",
        "cmi.core.score.max": "",
      },
      shouldRollupSessionTime: false,
    });

    expect(merged["cmi.core.lesson_status"]).toBe("not attempted");
    expect(merged["cmi.core.score.raw"]).toBe("");
  });

  it("adds the session time to the stored total only when rolling up", () => {
    const commit = (shouldRollupSessionTime: boolean) =>
      mergeRuntimeCommit({
        storedState: completedState("completed"),
        committedValues: { "cmi.core.session_time": "0000:05:30.00" },
        shouldRollupSessionTime,
      });

    expect(commit(true)["cmi.core.total_time"]).toBe("0000:15:30.00");
    expect(commit(false)["cmi.core.total_time"]).toBeUndefined();
  });
});
