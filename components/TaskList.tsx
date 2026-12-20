"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { visibleChildren } from "@/lib/layout";
import { QUADRANTS, REPEAT_LABELS, deadlineState, formatDeadline, isDueTodayOrOverdue, quadrantOf, type ChildrenMap } from "@/lib/tree";
import type { Task } from "@/lib/types";
import AnimatedCheckbox from "./AnimatedCheckbox";

export default function TaskList() {
  const activeView = useStore((s) => s.activeView);
  const chapterId = useStore((s) => s.activeChapterId);
  const chapter = useStore((s) => (chapterId ? s.chapters[chapterId] : undefined));
  const tasks = useStore((s) => s.tasks);
  const showArchived = useStore((s) => s.showArchived);
  const addTask = useStore((s) => s.addTask);
  const requestDeleteArchivedTasks = useStore((s) => s.requestDeleteArchivedTasks);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverTask, setDragOverTask] = useState<{ id: string; placement: "before" | "after" } | null>(null);

  const todayTasks = useMemo(() => {
    return Object.values(tasks)
      .filter((t) => isDueTodayOrOverdue(t) && (showArchived || !t.archivedAt))
      .sort((a, b) => {
        const chapterA = useStore.getState().chapters[a.chapterId]?.position ?? 0;
        const chapterB = useStore.getState().chapters[b.chapterId]?.position ?? 0;
        return chapterA - chapterB || a.position - b.position;
      });
  }, [tasks, showArchived]);

  const children = useMemo(() => {
    const list = Object.values(tasks).filter((t) => t.chapterId === chapterId);
    return visibleChildren(list, showArchived);
  }, [tasks, chapterId, showArchived]);

  if (activeView === "today") {
    return (
      <div className="flex h-full flex-col bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-500" />
            <h2 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">To-do Today</h2>
          </div>
          <span className="text-xs text-slate-400 dark:text-slate-500">{todayTasks.length} task{todayTasks.length === 1 ? "" : "s"}</span>
        </div>
        <div className="flex-1 overflow-y-auto py-1">
          {todayTasks.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500 dark:text-slate-400">No tasks are due today or overdue.</p>
          ) : (
            todayTasks.map((task) => <TodayRow key={task.id} task={task} />)
          )}
        </div>
      </div>
    );
  }

  if (!chapter) return null;
  const roots = children.get(null) ?? [];
  const archivedCount = Object.values(tasks).filter((task) => task.chapterId === chapter.id && task.archivedAt).length;

  return (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: chapter.color }} />
          <h2 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{chapter.title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => requestDeleteArchivedTasks(chapter.id)}
            disabled={archivedCount === 0}
            className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-500/10"
            title={`Delete archived tasks in ${chapter.title}`}
          >
            Delete archived
          </button>
          <button
            type="button"
            onClick={() => addTask(chapter.id, null)}
            className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
          >
            + Task
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {roots.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-500 dark:text-slate-400">No tasks yet. Add one with “+ Task”.</p>
        ) : (
          roots.map((t) => (
            <Row
              key={t.id}
              task={t}
              depth={0}
              tree={children}
              color={chapter.color}
              draggedTaskId={draggedTaskId}
              dragOverTask={dragOverTask}
              setDraggedTaskId={setDraggedTaskId}
              setDragOverTask={setDragOverTask}
            />
          ))
        )}
      </div>
    </div>
  );
}

function TodayRow({ task }: { task: Task }) {
  const selected = useStore((s) => s.selectedTaskId === task.id);
  const chapter = useStore((s) => s.chapters[task.chapterId]);
  const focusTask = useStore((s) => s.focusTask);
  const toggleComplete = useStore((s) => s.toggleComplete);
  const q = QUADRANTS[quadrantOf(task)];
  const isHabit = task.kind === "habit";

  return (
    <div
      onClick={() => focusTask(task.id)}
      className={[
        "group flex cursor-pointer items-center gap-2 px-4 py-2 text-[13px]",
        selected ? "bg-indigo-50 dark:bg-indigo-500/15" : "hover:bg-slate-50 dark:hover:bg-slate-800",
      ].join(" ")}
    >
      <AnimatedCheckbox size="sm" checked={Boolean(task.completedAt)} onToggle={() => toggleComplete(task.id)} color={chapter?.color} />
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: isHabit ? "#8b5cf6" : q.color }} title={isHabit ? `Habit · ${REPEAT_LABELS[task.repeat ?? "daily"]}` : q.label} />
      <div className="min-w-0 flex-1">
        <div
          className={[
            "truncate",
            task.completedAt ? "text-slate-400 line-through dark:text-slate-500" : "text-slate-800 dark:text-slate-200",
            task.title ? "" : "italic text-slate-400",
          ].join(" ")}
        >
          {task.title || "Untitled task"}
        </div>
        {chapter && <div className="truncate text-[10px] text-slate-400 dark:text-slate-500">{chapter.title}</div>}
      </div>
    </div>
  );
}

function Row({
  task,
  depth,
  tree,
  color,
  draggedTaskId,
  dragOverTask,
  setDraggedTaskId,
  setDragOverTask,
}: {
  task: Task;
  depth: number;
  tree: ChildrenMap;
  color: string;
  draggedTaskId: string | null;
  dragOverTask: { id: string; placement: "before" | "after" } | null;
  setDraggedTaskId: (id: string | null) => void;
  setDragOverTask: (value: { id: string; placement: "before" | "after" } | null) => void;
}) {
  const selected = useStore((s) => s.selectedTaskId === task.id);
  const collapsed = useStore((s) => Boolean(s.collapsed[task.id]));
  const toggleCollapsed = useStore((s) => s.toggleCollapsed);
  const toggleComplete = useStore((s) => s.toggleComplete);
  const focusTask = useStore((s) => s.focusTask);
  const addTask = useStore((s) => s.addTask);
  const reorderTask = useStore((s) => s.reorderTask);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const kids = tree.get(task.id) ?? [];
  const q = QUADRANTS[quadrantOf(task)];
  const isHabit = task.kind === "habit";
  const dl = deadlineState(task);
  const done = Boolean(task.completedAt);
  const archived = Boolean(task.archivedAt);

  return (
    <>
      <div
        ref={ref}
        draggable
        onDragStart={(e) => {
          setDraggedTaskId(task.id);
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/tasktree-task", task.id);
        }}
        onDragEnd={() => {
          setDraggedTaskId(null);
          setDragOverTask(null);
        }}
        onDragOver={(e) => {
          if (!draggedTaskId || draggedTaskId === task.id) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const rect = e.currentTarget.getBoundingClientRect();
          setDragOverTask({
            id: task.id,
            placement: e.clientY > rect.top + rect.height / 2 ? "after" : "before",
          });
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const from = e.dataTransfer.getData("text/tasktree-task");
          if (!from) return;
          const rect = e.currentTarget.getBoundingClientRect();
          reorderTask(from, task.id, e.clientY > rect.top + rect.height / 2 ? "after" : "before");
          setDraggedTaskId(null);
          setDragOverTask(null);
        }}
        onClick={() => focusTask(task.id)}
        className={[
          "group flex cursor-grab items-center gap-1.5 py-1.5 pr-3 text-[13px] active:cursor-grabbing",
          selected ? "bg-indigo-50 dark:bg-indigo-500/15" : "hover:bg-slate-50 dark:hover:bg-slate-800",
          draggedTaskId === task.id ? "opacity-40" : "",
          dragOverTask?.id === task.id && dragOverTask.placement === "before" ? "border-t-2 border-indigo-500" : "",
          dragOverTask?.id === task.id && dragOverTask.placement === "after" ? "border-b-2 border-indigo-500" : "",
        ].join(" ")}
        style={{ paddingLeft: 10 + depth * 18 }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (kids.length) toggleCollapsed(task.id);
          }}
          className={`flex h-5 w-4 items-center justify-center text-slate-400 dark:text-slate-500 ${kids.length ? "hover:text-slate-700 dark:hover:text-slate-200" : "invisible"}`}
          aria-label={collapsed ? "Expand" : "Collapse"}
        >
          <svg viewBox="0 0 20 20" className={`h-3.5 w-3.5 transition-transform ${collapsed ? "" : "rotate-90"}`}>
            <path d="M7 5l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <AnimatedCheckbox size="sm" checked={done} onToggle={() => toggleComplete(task.id)} color={color} />
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: archived ? "var(--archived-accent)" : isHabit ? "#8b5cf6" : q.color }}
          title={archived ? "Archived" : isHabit ? `Habit · ${REPEAT_LABELS[task.repeat ?? "daily"]}` : `${q.label}: ${q.hint}`}
        />
        <span
          className={[
            "min-w-0 flex-1 truncate transition-opacity duration-300",
            done ? "text-slate-400 dark:text-slate-500 line-through opacity-70" : "text-slate-800 dark:text-slate-200",
            archived ? "italic text-slate-400 dark:text-slate-500" : "",
            task.title ? "" : "italic text-slate-400 dark:text-slate-500",
          ].join(" ")}
        >
          {task.title || "Untitled task"}
        </span>
        {archived && <span className="rounded bg-slate-100 dark:bg-slate-800 px-1 text-[10px] text-slate-500 dark:text-slate-400">archived</span>}
        {task.deadline && (
          <span
            className={[
              "shrink-0 text-[11px]",
              dl === "overdue" ? "font-medium text-red-600 dark:text-red-400" : dl === "soon" ? "text-amber-700 dark:text-amber-400" : "text-slate-400 dark:text-slate-500",
            ].join(" ")}
          >
            {formatDeadline(task.deadline)}
          </span>
        )}
        {collapsed && kids.length > 0 && <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">+{kids.length}</span>}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addTask(task.chapterId, task.id);
          }}
          className="shrink-0 rounded px-1 text-slate-400 dark:text-slate-500 opacity-0 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200 group-hover:opacity-100"
          title="Add subtask"
        >
          +
        </button>
      </div>
      {!collapsed &&
        kids.map((k) => (
          <Row
            key={k.id}
            task={k}
            depth={depth + 1}
            tree={tree}
            color={color}
            draggedTaskId={draggedTaskId}
            dragOverTask={dragOverTask}
            setDraggedTaskId={setDraggedTaskId}
            setDragOverTask={setDragOverTask}
          />
        ))}
    </>
  );
}
