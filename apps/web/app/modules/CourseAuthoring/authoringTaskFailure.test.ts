import { describe, expect, it } from "vitest";

import {
  attachAuthoringTaskFailures,
  authoringTaskFailureLabel,
  canRetryAuthoringTask,
  parseAuthoringTaskFailure,
} from "./authoringTaskFailure";

import type { AuthoringTask, AuthoringTaskFailure } from "./courseAuthoring.types";

const failure: AuthoringTaskFailure = {
  code: "planning_batch_invalid",
  category: "generation",
  stage: "generate",
  recoveryAction: "retry_failed_parts",
  retryable: true,
  affectedChapterIds: ["chapter-1"],
  affectedLessonIds: [],
  correlationId: null,
  detailKey: null,
  generationRevision: 0,
};
const task: AuthoringTask = {
  taskId: "task-1",
  requestId: "request-1",
  status: "failed",
  errorCode: "task_execution_failed",
  outputId: null,
};

describe("authoring task recovery", () => {
  it("explains when autopilot needs more information", () => {
    expect(
      authoringTaskFailureLabel({
        ...task,
        failure: { ...failure, code: "autonomous_input_required", category: "author_decision" },
      }),
    ).toBe("failureAutonomousInput");
  });

  it.each([
    { code: "database_transient", expected: "failureSaveInterrupted" },
    { code: "lesson_source_question_count_mismatch", expected: "failureSourceMismatch" },
    { code: "planning_batch_invalid", expected: "failureGeneration" },
  ])("explains the actual problem for $code", ({ code, expected }) => {
    expect(authoringTaskFailureLabel({ ...task, failure: { ...failure, code } })).toBe(expected);
  });

  it("keeps a legacy failure neutral and drops inactive failure messages", () => {
    expect(authoringTaskFailureLabel(task)).toBe("taskFailed");
    for (const status of ["queued", "running", "succeeded", "stopped", "superseded"] as const) {
      expect(authoringTaskFailureLabel({ ...task, status, failure })).toBeNull();
    }
  });

  it("points at a live question only while waiting for that answer", () => {
    const inputFailure = { ...failure, recoveryAction: "answer_question" as const };
    const waiting = { ...task, status: "waiting_author" as const, failure: inputFailure };
    expect(authoringTaskFailureLabel(waiting, true)).toBe("failureAnswerQuestion");
    expect(authoringTaskFailureLabel(waiting, false)).toBe("failureInputInChat");
    expect(authoringTaskFailureLabel({ ...task, failure: inputFailure }, true)).toBe(
      "failureInputInChat",
    );
    expect(canRetryAuthoringTask(waiting)).toBe(false);
  });

  it("asks the author to supply missing Autopilot input instead of retrying the same request", () => {
    const autopilot = {
      ...task,
      failure: { ...failure, code: "autonomous_input_required" },
    };
    expect(authoringTaskFailureLabel(autopilot)).toBe("failureAutonomousInput");
    expect(canRetryAuthoringTask(autopilot)).toBe(false);
  });

  it("allows failed-part and provider retries but never service fixes or author answers", () => {
    expect(canRetryAuthoringTask({ ...task, failure })).toBe(true);
    expect(
      canRetryAuthoringTask({ ...task, failure: { ...failure, recoveryAction: "retry_provider" } }),
    ).toBe(true);
    expect(
      canRetryAuthoringTask({ ...task, failure: { ...failure, recoveryAction: "service_fix" } }),
    ).toBe(false);
    expect(
      canRetryAuthoringTask({
        ...task,
        failure: { ...failure, recoveryAction: "answer_question" },
      }),
    ).toBe(false);
    expect(canRetryAuthoringTask({ ...task, failure: { ...failure, retryable: false } })).toBe(
      false,
    );
    expect(canRetryAuthoringTask({ ...task, status: "running", failure })).toBe(false);
    expect(canRetryAuthoringTask(task)).toBe(true);
  });

  it("rejects malformed failure contracts and drops arbitrary payload fields", () => {
    expect(parseAuthoringTaskFailure({ ...failure, generationRevision: -1 })).toBeNull();
    expect(
      parseAuthoringTaskFailure({ ...failure, recoveryAction: "restart_everything" }),
    ).toBeNull();
    expect(parseAuthoringTaskFailure({ ...failure, rawMessage: "private source" })).toEqual(
      failure,
    );
  });

  it("restores safe failures from durable records without leaking them into retried tasks", () => {
    const records = [
      {
        id: "failure-1",
        kind: "task.failed",
        payload: {
          taskId: task.taskId,
          requestId: task.requestId,
          sequence: 10,
          failure,
        },
      },
    ];
    expect(attachAuthoringTaskFailures([task], records)[0].failure).toEqual(failure);
    expect(
      attachAuthoringTaskFailures([{ ...task, status: "running" }], records)[0].failure,
    ).toBeUndefined();
    expect(
      attachAuthoringTaskFailures([{ ...task, requestId: "another-request" }], records)[0].failure,
    ).toBeUndefined();
    expect(
      attachAuthoringTaskFailures([{ ...task, failure: null }], records)[0].failure,
    ).toBeNull();
  });
});
