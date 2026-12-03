import { AUTOMATION_STEP_TYPES } from "@repo/shared";
import { isEqual } from "lodash-es";

import type { DraftEdit, LiveCreatorItem } from "./liveCreator.types";
import type { AutomationDefinition, AutomationStep } from "@repo/shared";

export function projectAutomationDraft(
  original: AutomationDefinition,
  items: LiveCreatorItem[],
): AutomationDefinition {
  const header = items.find((item) => item.kind === "automation");
  const steps = new Map(original.workflow.steps.map((step) => [step.id, step]));
  for (const item of items) {
    if (item.kind !== "step") continue;
    if (item.operation === "delete") {
      steps.delete(item.id);
      continue;
    }
    const value = item.value;
    if (!Object.values(AUTOMATION_STEP_TYPES).some((type) => type === value.type)) continue;
    if (value.parentId !== null && typeof value.parentId !== "string") continue;
    if (
      typeof value.position !== "number" ||
      (value.config !== undefined && (!value.config || typeof value.config !== "object"))
    )
      continue;
    steps.set(item.id, { ...value, id: item.id, config: value.config ?? {} } as AutomationStep);
  }
  const root = header?.value.rootStepId;
  return {
    name: typeof header?.value.name === "string" ? header.value.name : original.name,
    description:
      typeof header?.value.description === "string"
        ? header.value.description
        : original.description,
    workflow: {
      rootStepId:
        typeof root === "string"
          ? root
          : ([...steps.values()].find((step) => step.parentId === null)?.id ?? null),
      steps: [...steps.values()],
    },
  };
}

export function editAutomationDraft(
  previous: AutomationDefinition,
  next: AutomationDefinition,
  items: LiveCreatorItem[],
  targetId: string,
): DraftEdit {
  const patch: LiveCreatorItem[] = [];
  const oldHeader = items.find((item) => item.kind === "automation");
  if (
    previous.name !== next.name ||
    previous.description !== next.description ||
    previous.workflow.rootStepId !== next.workflow.rootStepId ||
    !oldHeader
  ) {
    patch.push({
      ...oldHeader,
      id: oldHeader?.id ?? targetId,
      kind: "automation",
      value: {
        ...oldHeader?.value,
        name: next.name,
        description: next.description,
        rootStepId: next.workflow.rootStepId,
      },
    });
  }
  for (const step of next.workflow.steps) {
    if (
      !isEqual(
        step,
        previous.workflow.steps.find((old) => old.id === step.id),
      )
    ) {
      patch.push({
        ...items.find((item) => item.id === step.id),
        id: step.id,
        kind: "step",
        value: { ...step },
      });
    }
  }
  for (const step of previous.workflow.steps) {
    if (!next.workflow.steps.some((candidate) => candidate.id === step.id)) {
      patch.push({
        ...items.find((item) => item.id === step.id),
        id: step.id,
        kind: "step",
        operation: "delete",
        value: { ...step },
      });
    }
  }
  return { items: patch };
}
