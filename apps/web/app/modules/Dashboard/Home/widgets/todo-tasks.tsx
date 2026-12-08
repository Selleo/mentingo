import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DASHBOARD_WIDGET_SIZES } from "@repo/shared";
import { Check, GripVertical, ListTodo, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreateTodoTask } from "~/api/mutations/useCreateTodoTask";
import { useDeleteTodoTask } from "~/api/mutations/useDeleteTodoTask";
import { useReorderTodoTasks } from "~/api/mutations/useReorderTodoTasks";
import { useUpdateTodoTask } from "~/api/mutations/useUpdateTodoTask";
import { useTodoTasks, type TodoTask } from "~/api/queries/useTodoTasks";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";

import {
  DASHBOARD_TODO_HANDLES,
  DASHBOARD_WIDGET_HANDLES,
} from "../../../../../e2e/data/dashboard/handles";
import { DashboardWidgetQueryState } from "../components/DashboardWidgetQueryState";
import { useScrollFade } from "../components/useScrollFade";
import {
  DashboardWidgetCard,
  DashboardWidgetContent,
  DashboardWidgetHeader,
} from "../components/WidgetCard";
import { DASHBOARD_WIDGET_REGISTRY, TODO_TASKS_WIDGET_ID } from "../widgetRegistry";

import type { DashboardWidgetSize } from "../types";

type SortableTaskProps = {
  task: TodoTask;
  compact: boolean;
  onToggle: () => void;
  onSave: (title: string) => void;
  onDelete: () => void;
};

function SortableTask({ task, compact, onToggle, onSave, onDelete }: SortableTaskProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(task.title);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: task.id,
    data: { completed: task.completed },
  });

  useEffect(() => {
    if (isEditingTitle) titleInputRef.current?.focus();
  }, [isEditingTitle]);

  const saveTitle = () => {
    const nextTitle = title.trim();
    setIsEditingTitle(false);
    if (nextTitle && nextTitle !== task.title) {
      onSave(nextTitle);
    }
  };

  return (
    // This boundary prevents task drag/edit gestures from activating the parent widget drag surface.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={setNodeRef}
      role="group"
      aria-label={task.title}
      data-testid={DASHBOARD_TODO_HANDLES.TASK}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      className={cn(
        "group flex items-start gap-2 rounded-mds-card border border-neutral-100",
        compact ? "px-2 py-0.5" : "px-2.5 py-1.5",
      )}
    >
      <span className="flex h-7 shrink-0 items-center">
        <button
          type="button"
          onClick={onToggle}
          data-testid={DASHBOARD_TODO_HANDLES.TASK_TOGGLE}
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2",
            task.completed
              ? "border-primary-700 bg-primary-700 text-white"
              : "border-neutral-300 text-transparent hover:border-primary-500",
          )}
          aria-label={t("dashboardHome.widgets.todoTasks.toggle", { title: task.title })}
        >
          <Check className="size-3" aria-hidden="true" />
        </button>
      </span>

      <button
        type="button"
        className="flex h-7 shrink-0 items-center cursor-grab touch-none text-neutral-500 hover:text-neutral-700 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2"
        {...attributes}
        {...listeners}
        data-testid={DASHBOARD_TODO_HANDLES.TASK_REORDER}
        aria-label={t("dashboardHome.widgets.todoTasks.reorder")}
      >
        <GripVertical className="size-4" aria-hidden="true" />
      </button>

      {isEditingTitle ? (
        <Input
          ref={titleInputRef}
          data-testid={DASHBOARD_TODO_HANDLES.TASK_TITLE_INPUT}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={saveTitle}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") {
              setTitle(task.title);
              setIsEditingTitle(false);
            }
          }}
          className="-ml-2 h-7 min-w-0 flex-1 rounded-mds-control px-2 py-0 text-sm leading-5"
          maxLength={200}
        />
      ) : (
        <span
          data-testid={DASHBOARD_TODO_HANDLES.TASK_TITLE}
          className={cn(
            "min-w-0 flex-1 break-words py-1 text-sm leading-5",
            task.completed && "text-neutral-800 line-through",
          )}
        >
          {task.title}
        </span>
      )}

      <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={() => setIsEditingTitle(true)}
          data-testid={DASHBOARD_TODO_HANDLES.TASK_EDIT}
          aria-label={t("dashboardHome.widgets.todoTasks.edit")}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 text-error-600 hover:text-error-700"
          onClick={onDelete}
          data-testid={DASHBOARD_TODO_HANDLES.TASK_DELETE}
          aria-label={t("dashboardHome.widgets.todoTasks.delete")}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function WidgetTodoTasks({
  widgetSize = DASHBOARD_WIDGET_SIZES.TWO_BY_TWO,
}: {
  widgetSize?: DashboardWidgetSize;
}) {
  const { t } = useTranslation();
  const { data: tasks = [], isLoading, isError, refetch } = useTodoTasks(true);
  const { mutateAsync: createTask, isPending: isCreating } = useCreateTodoTask();
  const { mutateAsync: updateTask } = useUpdateTodoTask();
  const { mutateAsync: deleteTask } = useDeleteTodoTask();
  const { mutateAsync: reorderTasks } = useReorderTodoTasks();
  const [newTask, setNewTask] = useState("");
  const listScrollFade = useScrollFade();
  const metadata = DASHBOARD_WIDGET_REGISTRY[TODO_TASKS_WIDGET_ID];
  const isCompact = widgetSize === DASHBOARD_WIDGET_SIZES.TWO_BY_ONE;
  const activeTasks = tasks.filter((task) => !task.completed);
  const completedTasks = tasks.filter((task) => task.completed);

  const sectionCollisionDetection = (args: Parameters<typeof closestCenter>[0]) =>
    closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (container) => container.data.current?.completed === args.active.data.current?.completed,
      ),
    });

  const handleDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;

    const source = tasks.find((task) => task.id === String(event.active.id));
    const target = tasks.find((task) => task.id === String(event.over?.id));
    if (!source || !target || source.completed !== target.completed) return;

    const section = source.completed ? completedTasks : activeTasks;
    const ids = section.map((task) => task.id);
    const from = ids.indexOf(String(event.active.id));
    const to = ids.indexOf(String(event.over.id));
    if (from < 0 || to < 0) return;

    const next = [...ids];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);

    void reorderTasks({
      activeTaskIds: source.completed ? activeTasks.map((task) => task.id) : next,
      completedTaskIds: source.completed ? next : completedTasks.map((task) => task.id),
    });
  };

  const addTask = async () => {
    const title = newTask.trim();
    if (!title || isCreating) return;

    await createTask(title);
    setNewTask("");
  };

  const renderTask = (task: TodoTask) => (
    <SortableTask
      key={task.id}
      task={task}
      compact={isCompact}
      onToggle={() => void updateTask({ id: task.id, completed: !task.completed })}
      onSave={(title) => void updateTask({ id: task.id, title })}
      onDelete={() => void deleteTask(task.id)}
    />
  );

  const renderTaskList = () => {
    if (isLoading || isError) {
      return (
        <DashboardWidgetQueryState
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
        />
      );
    }

    if (tasks.length === 0) {
      return (
        <p className="px-2 py-6 text-center text-sm text-neutral-800">
          {t("dashboardHome.widgets.todoTasks.empty")}
        </p>
      );
    }

    return (
      <DndContext collisionDetection={sectionCollisionDetection} onDragEnd={handleDragEnd}>
        <SortableContext
          items={tasks.map((task) => task.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className={isCompact ? "space-y-1" : "space-y-2"}>
            {activeTasks.map(renderTask)}
            {completedTasks.map(renderTask)}
          </div>
        </SortableContext>
      </DndContext>
    );
  };

  return (
    <DashboardWidgetCard testId={DASHBOARD_WIDGET_HANDLES.TODO_TASKS}>
      <DashboardWidgetHeader
        title={t(metadata?.titleKey ?? "dashboardHome.widgets.todoTasks.title")}
        icon={metadata?.icon ?? ListTodo}
        dataScope={metadata?.dataScope}
      />
      <DashboardWidgetContent
        className={cn("flex flex-col", isCompact ? "px-2 pb-2" : "px-3 pb-3")}
      >
        <div
          ref={listScrollFade.ref}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto",
            isCompact ? "pb-1" : "pb-3",
            listScrollFade.className,
          )}
        >
          {renderTaskList()}
        </div>

        <form
          className={cn(
            "flex items-center border-t border-neutral-100",
            isCompact ? "gap-1 pt-1" : "gap-2 pt-3",
          )}
          onSubmit={(event) => {
            event.preventDefault();
            void addTask();
          }}
        >
          <Input
            value={newTask}
            data-testid={DASHBOARD_TODO_HANDLES.NEW_TASK_INPUT}
            onChange={(event) => setNewTask(event.target.value)}
            maxLength={200}
            placeholder={t("dashboardHome.widgets.todoTasks.placeholder")}
            fieldSize="sm"
            className={cn("min-w-0", isCompact && "h-7")}
          />
          <Button
            type="submit"
            size="icon"
            className={cn("shrink-0", isCompact && "size-7")}
            disabled={!newTask.trim() || isCreating}
            data-testid={DASHBOARD_TODO_HANDLES.ADD_TASK}
            aria-label={t("dashboardHome.widgets.todoTasks.add")}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
        </form>
      </DashboardWidgetContent>
    </DashboardWidgetCard>
  );
}
