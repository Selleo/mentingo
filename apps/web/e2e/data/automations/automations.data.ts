import { AUTOMATION_EVENT_KINDS, AUTOMATION_STATUSES, AUTOMATION_STEP_TYPES } from "@repo/shared";

import type { AutomationDefinition, AutomationDto } from "@repo/shared";

export const EDITED_AUTOMATION_ID = "66666666-6666-4666-8666-666666666666";

const trigger = {
  id: "trigger",
  parentId: null,
  position: 0,
  type: AUTOMATION_STEP_TYPES.TRIGGER,
  config: { eventKind: AUTOMATION_EVENT_KINDS.WELCOME },
};

const appliedDefinition: AutomationDefinition = {
  name: "Welcome message",
  description: "",
  workflow: {
    rootStepId: "trigger",
    steps: [
      trigger,
      {
        id: "email",
        parentId: "trigger",
        position: 0,
        type: AUTOMATION_STEP_TYPES.SEND_EMAIL,
        config: {},
      },
    ],
  },
};

/** Runs one e-mail while its unapplied edits have removed that e-mail. */
export const EDITED_AUTOMATION: AutomationDto = {
  ...appliedDefinition,
  id: EDITED_AUTOMATION_ID,
  workflow: { rootStepId: "trigger", steps: [trigger] },
  status: AUTOMATION_STATUSES.ENABLED,
  executionVersion: 1,
  hasUnappliedChanges: true,
  appliedDefinition,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};
