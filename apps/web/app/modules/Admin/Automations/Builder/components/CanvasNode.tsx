import { useDroppable } from "@dnd-kit/core";
import { AUTOMATION_STEP_TYPES, isAutomationGroupConditionField } from "@repo/shared";
import { ChevronDown, GitBranch, Layers, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { cn } from "~/lib/utils";
import { CreatorChanges } from "~/modules/LiveCreators/CreatorChanges";
import { CreatorEmail } from "~/modules/LiveCreators/CreatorEmail";
import { CreatorItemBadge } from "~/modules/LiveCreators/CreatorItemBadge";
import { CreatorItemControls } from "~/modules/LiveCreators/CreatorItemControls";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useCreatorDiff, useNewRecipients } from "~/modules/LiveCreators/useCreatorDiff";
import { creatorItemClassName, useCreatorItem } from "~/modules/LiveCreators/useCreatorItem";

import { AddNodePicker } from "./AddNodePicker";
import { AutomationNodeIcon } from "./automationIcons";
import { GroupConditionLabel } from "./GroupConditionLabel";
import { SavedAutomationEmail } from "./SavedAutomationEmail";

import type { AutomationStep, AutomationWorkflow } from "@repo/shared";

interface CanvasNodeProps {
  overlappingAutomationNames: string[];
  node: AutomationStep;
  workflow: AutomationWorkflow;
  selectedId: string | null;
  readonly: boolean;
  labelFor: (node: AutomationStep) => string;
  onSelect: (id: string) => void;
  onOpenEmail: (itemId: string, opener: HTMLButtonElement) => void;
  onSelectBranch: (id: string, position: number) => void;
  onAdd: (id: string, type: "send_email" | "condition", position?: number) => void;
  onRemove: (id: string) => void;
}

function VLine({ height }: { height: number }) {
  return (
    <div
      className="mx-auto shrink-0"
      style={{ width: 1.5, height, backgroundColor: "var(--connector-color)" }}
    />
  );
}

function DownArrow() {
  return (
    <svg
      width="12"
      height="8"
      viewBox="0 0 12 8"
      fill="none"
      aria-hidden="true"
      className="-mt-px shrink-0 text-neutral-500"
    >
      <path
        d="M6 0v6M2 2l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RailSegment({ isFirst, isLast }: { isFirst: boolean; isLast: boolean }) {
  return (
    <div className="relative h-4 w-full">
      {!isFirst && (
        <div className="absolute left-0 top-0 h-4 w-1/2 rounded-tr-lg border-r-[1.5px] border-t-[1.5px] border-neutral-400" />
      )}
      {!isLast && (
        <div className="absolute right-0 top-0 h-4 w-1/2 rounded-tl-lg border-l-[1.5px] border-t-[1.5px] border-neutral-400" />
      )}
    </div>
  );
}

export function CanvasNode(props: CanvasNodeProps) {
  const { node, workflow, selectedId, readonly, labelFor, onSelect, onAdd, onRemove } = props;
  const { t } = useTranslation();
  const creator = useLiveCreator();
  const templateRef = node.type === "send_email" ? node.config.template : undefined;
  const draftEmail =
    templateRef?.type === "custom"
      ? creator?.snapshot.items.find(
          (item) =>
            item.kind === "emailTemplate" &&
            item.id === templateRef.id &&
            item.operation !== "delete",
        )
      : undefined;
  const { ref, active, highlighted } = useCreatorItem<HTMLDivElement>(node.id);
  const { rowsExcept } = useCreatorDiff(node.id);
  const newRecipients = useNewRecipients(node.id);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const children = workflow.steps
    .filter((step) => step.parentId === node.id)
    .sort((left, right) => left.position - right.position);
  const isCondition = node.type === AUTOMATION_STEP_TYPES.CONDITION;
  const isTrigger = node.type === AUTOMATION_STEP_TYPES.TRIGGER;
  const groupConditionId = getGroupConditionId(node, workflow);
  const renderNodeLabel = () => {
    if (groupConditionId) {
      return <GroupConditionLabel groupId={groupConditionId} fallbackLabel={labelFor(node)} />;
    }

    if (templateRef) return t("automationBuilder.blocks.sendEmail");

    return labelFor(node);
  };
  const { setNodeRef, isOver } = useDroppable({
    id: `canvas-node-${node.id}`,
    data: { parentStepId: node.id },
    disabled: readonly || isCondition,
  });

  return (
    <>
      <div className="flex select-none flex-col items-center [--connector-color:theme(colors.neutral.400)]">
        <div ref={ref} className="relative">
          <Card
            className={cn(
              "group w-80 overflow-hidden border-neutral-200 bg-white shadow-sm transition-colors hover:border-neutral-300",
              {
                "ring-1 ring-primary/40 ring-inset": selectedId === node.id,
                "ring-2 ring-primary/40 ring-inset": isOver,
              },
              creatorItemClassName({ active, highlighted }),
            )}
          >
            <div ref={setNodeRef} className="group/ai flex items-center gap-2 pr-3">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-inset"
                onClick={() => onSelect(node.id)}
              >
                <span
                  className={cn("flex size-8 shrink-0 items-center justify-center rounded-md", {
                    "bg-primary-50 text-primary-600": !isCondition,
                    "bg-neutral-100 text-neutral-600": isCondition,
                  })}
                >
                  {isCondition ? (
                    <GitBranch className="size-4" />
                  ) : (
                    <AutomationNodeIcon
                      eventKind={
                        node.type === AUTOMATION_STEP_TYPES.TRIGGER
                          ? node.config.eventKind
                          : undefined
                      }
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1 break-words text-sm font-medium">
                  {renderNodeLabel()}
                  {newRecipients?.after && (
                    <span className="mt-mds-4 block text-xs font-normal text-mds-text-muted">
                      {newRecipients.label}: {newRecipients.after}
                    </span>
                  )}
                </span>
              </button>
              <CreatorItemControls id={node.id} label={labelFor(node)} />
              <Button
                variant="ghost"
                size="icon"
                disabled={readonly}
                className="size-6 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                aria-label={t("automationBuilder.canvas.removeNode")}
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleteOpen(true);
                }}
              >
                <Trash2 className="size-3.5 text-error-600" />
              </Button>
            </div>
            <CreatorItemBadge id={node.id} label={labelFor(node)} className="mb-3 ml-[3.25rem]" />
            <CreatorChanges rows={rowsExcept([])} className="px-3 pb-3" />
            {templateRef &&
              (draftEmail ? (
                <CreatorEmail
                  embedded
                  item={draftEmail}
                  onOpen={(opener) => props.onOpenEmail(draftEmail.id, opener)}
                />
              ) : (
                <SavedAutomationEmail reference={templateRef} />
              ))}
          </Card>
          {isTrigger && props.overlappingAutomationNames.length > 0 && (
            <details className="group absolute left-full top-2.5 ml-3 w-max select-none rounded-2xl border border-neutral-200 bg-white text-xs text-neutral-600 shadow-sm">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 whitespace-nowrap rounded-2xl px-2.5 py-1.5 transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                <Layers className="size-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
                {t("automations.alsoUsedBy", {
                  count: props.overlappingAutomationNames.length,
                })}
                <ChevronDown
                  className="size-3.5 text-neutral-500 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <ul className="w-0 min-w-full space-y-2 border-t border-neutral-100 px-3 py-2.5">
                {props.overlappingAutomationNames.map((name, index) => (
                  <li key={`${index}-${name}`} className="break-words">
                    {name}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        {isCondition ? (
          <>
            <VLine height={24} />
            <div className="flex items-start">
              {[0, 1].map((position) => {
                const child = children.find((step) => step.position === position);
                return (
                  <div key={position} className="flex min-w-96 flex-col items-center">
                    <RailSegment isFirst={position === 0} isLast={position === 1} />
                    <button
                      type="button"
                      onClick={() => props.onSelectBranch(node.id, position)}
                      className="rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs text-neutral-600 hover:border-primary focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t(
                        position === 0
                          ? "automationBuilder.condition.yes"
                          : "automationBuilder.condition.no",
                      )}
                    </button>
                    <VLine height={12} />
                    <BranchAddButton
                      parentId={node.id}
                      position={position}
                      readonly={readonly}
                      onAdd={onAdd}
                    />
                    {child ? (
                      <>
                        <VLine height={20} />
                        <DownArrow />
                        <CanvasNode {...props} node={child} />
                      </>
                    ) : (
                      <p className="mt-3 text-xs text-neutral-500">
                        {t("automationBuilder.condition.end")}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <VLine height={16} />
            <BranchAddButton parentId={node.id} position={0} readonly={readonly} onAdd={onAdd} />
            {children[0] && (
              <>
                <VLine height={20} />
                <DownArrow />
                <CanvasNode {...props} node={children[0]} />
              </>
            )}
          </>
        )}
      </div>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("automationBuilder.canvas.deleteNodeDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t(
                isCondition
                  ? "automationBuilder.condition.deleteDescription"
                  : "automationBuilder.canvas.deleteNodeDialogDescription",
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t("common.button.cancel")}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                setDeleteOpen(false);
                onRemove(node.id);
              }}
            >
              {t("automations.deleteStep")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function BranchAddButton({
  parentId,
  position,
  readonly,
  onAdd,
}: {
  parentId: string;
  position: number;
  readonly: boolean;
  onAdd: CanvasNodeProps["onAdd"];
}) {
  const { t } = useTranslation();
  const { setNodeRef, isOver } = useDroppable({
    id: `branch-${parentId}-${position}`,
    data: { parentStepId: parentId, position },
    disabled: readonly,
  });
  return (
    <div ref={setNodeRef} className={cn("rounded-full", { "ring-2 ring-primary/40": isOver })}>
      <AddNodePicker
        onSelect={(type) => onAdd(parentId, type, position)}
        trigger={
          <Button
            variant="outline"
            size="icon"
            disabled={readonly}
            className="size-7 rounded-full border-neutral-300 bg-white text-neutral-500 hover:border-primary/40 hover:text-primary"
            aria-label={t("automationBuilder.canvas.addChild")}
          >
            <Plus className="size-3.5" />
          </Button>
        }
      />
    </div>
  );
}

function getGroupConditionId(node: AutomationStep, workflow: AutomationWorkflow) {
  if (node.type !== AUTOMATION_STEP_TYPES.CONDITION) return undefined;

  const trigger = workflow.steps.find((step) => step.id === workflow.rootStepId);
  const eventKind =
    trigger?.type === AUTOMATION_STEP_TYPES.TRIGGER ? trigger.config.eventKind : null;

  if (!isAutomationGroupConditionField(eventKind, node.config.field)) return undefined;

  return node.config.equals;
}
