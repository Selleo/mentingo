import { SCORM_1_2_VALUE_LIMITS } from "../scorm-runtime.constants";

const textOfLength = (length: number) => "x".repeat(length);

export const INVALID_RUNTIME_COMMITS = [
  { reason: "a read-only CMI key", values: { "cmi.core.student_id": "someone-else" } },
  { reason: "an unknown CMI key", values: { "cmi.core.unknown": "value" } },
  {
    reason: "an oversized lesson location",
    values: {
      "cmi.core.lesson_location": textOfLength(
        SCORM_1_2_VALUE_LIMITS.LESSON_LOCATION_MAX_LENGTH + 1,
      ),
    },
  },
  {
    reason: "oversized suspend data",
    values: {
      "cmi.suspend_data": textOfLength(SCORM_1_2_VALUE_LIMITS.SUSPEND_DATA_MAX_LENGTH + 1),
    },
  },
  {
    reason: "an oversized exit value",
    values: { "cmi.core.exit": textOfLength(SCORM_1_2_VALUE_LIMITS.EXIT_MAX_LENGTH + 1) },
  },
] as const;

export const MAXIMUM_LENGTH_RUNTIME_COMMIT = {
  "cmi.core.lesson_location": textOfLength(SCORM_1_2_VALUE_LIMITS.LESSON_LOCATION_MAX_LENGTH),
  "cmi.suspend_data": textOfLength(SCORM_1_2_VALUE_LIMITS.SUSPEND_DATA_MAX_LENGTH),
  "cmi.interactions.0.id": "question-1",
  "cmi.objectives.2.status": "passed",
};
