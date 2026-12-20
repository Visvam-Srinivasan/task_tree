"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { motion } from "motion/react";
import { useStore } from "@/lib/store";
import { QUADRANTS, REPEAT_LABELS, deadlineState, formatDeadline, quadrantOf } from "@/lib/tree";
import type { ChapterFlowNode, TaskFlowNode } from "@/lib/layout";
import AnimatedCheckbox from "./AnimatedCheckbox";

const hiddenHandle = "!h-1 !w-1 !min-w-0 !border-0 !bg-transparent";

function TaskNodeInner({ data }: NodeProps<TaskFlowNode>) {
  const task = useStore((s) => s.tasks[data.taskId]);
  const selected = useStore((s) => s.selectedTaskId === data.taskId);
  const collapsed = useStore((s) => Boolean(s.collapsed[data.taskId]));
  const chapterColor = useStore((s) => (task ? s.chapters[task.chapterId]?.color : undefined));
  const toggleComplete = useStore((s) => s.toggleComplete);
  const toggleCollapsed = useStore((s) => s.toggleCollapsed);
  const addTask = useStore((s) => s.addTask);

  if (!task) return null;
  const q = QUADRANTS[quadrantOf(task)];
  const isHabit = task.kind === "habit";
  const dl = deadlineState(task);
  const done = Boolean(task.completedAt);
  const archived = Boolean(task.archivedAt);
  const tb = data.direction === "TB";

  return (
    <motion.div
      initial={false}
      animate={{ opacity: done ? 0.42 : 1, scale: done ? 0.98 : 1 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={[
        "group relative flex h-[108px] w-[260px] flex-col rounded-xl border px-3 py-2.5 shadow-sm transition-shadow",
        archived ? "archived-hatch border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200",
        dl === "overdue" && !archived ? "task-overdue-glow" : "",
        selected ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-950 shadow-md" : "hover:shadow-md",
      ].join(" ")}
      style={{ borderLeft: `4px solid ${archived ? "var(--archived-accent)" : isHabit ? "#8b5cf6" : q.color}` }}
    >
      <Handle type="target" position={tb ? Position.Top : Position.Left} className={hiddenHandle} isConnectable={false} />

      <div className="flex items-start gap-2">
        <div className="pt-0.5">
          <AnimatedCheckbox checked={done} onToggle={() => toggleComplete(task.id)} color={chapterColor} />
        </div>
        <p
          className={[
            "line-clamp-2 text-[13.5px] font-medium leading-snug",
            "line-through decoration-2 transition-[text-decoration-color] duration-300",
            done ? "decoration-slate-500 dark:decoration-slate-400" : "decoration-transparent",
            task.title ? "" : "italic text-slate-400 dark:text-slate-500",
          ].join(" ")}
        >
          {task.title || "Untitled task"}
        </p>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-1.5 pr-14 text-[11px]">
        {archived ? (
          <span className="rounded bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5 font-medium text-slate-600 dark:text-slate-300">Archived</span>
        ) : isHabit ? (
          <span className="rounded bg-violet-50 dark:bg-violet-500/15 px-1.5 py-0.5 font-medium text-violet-700 dark:text-violet-300">
            Habit · {REPEAT_LABELS[task.repeat ?? "daily"]}
          </span>
        ) : (
          <span className={`rounded px-1.5 py-0.5 font-medium ${q.bg} ${q.text}`} title={q.hint}>
            {q.label}
          </span>
        )}
        {task.deadline && (
          <span
            className={[
              "rounded px-1.5 py-0.5 font-medium",
              dl === "overdue" ? "bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300" : dl === "soon" ? "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
            ].join(" ")}
            title={dl === "overdue" ? "Overdue" : "Deadline"}
          >
            {dl === "overdue" ? "Overdue · " : ""}
            {formatDeadline(task.deadline)}
          </span>
        )}
        {data.childCount > 0 && (
          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-slate-600 dark:text-slate-300" title="Subtasks done">
            {data.doneCount}/{data.childCount}
          </span>
        )}
      </div>

      {/* Hover actions */}
      <div className="nodrag absolute bottom-2 right-2 flex items-center gap-1">
        {data.childCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCollapsed(task.id);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            title={collapsed ? "Expand subtasks" : "Collapse subtasks"}
          >
            {collapsed ? `+${data.hiddenCount}` : "−"}
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            addTask(task.chapterId, task.id);
          }}
          className="rounded-md bg-indigo-600 px-1.5 py-0.5 text-[11px] font-medium text-white opacity-0 transition-opacity hover:bg-indigo-700 group-hover:opacity-100 focus:opacity-100"
          title="Add subtask (Tab)"
        >
          + Sub
        </button>
      </div>

      <Handle type="source" position={tb ? Position.Bottom : Position.Right} className={hiddenHandle} isConnectable={false} />
    </motion.div>
  );
}

export const TaskNode = memo(TaskNodeInner);

function ChapterNodeInner({ data }: NodeProps<ChapterFlowNode>) {
  const chapter = useStore((s) => s.chapters[data.chapterId]);
  const counts = useStore((s) => {
    let total = 0;
    let done = 0;
    for (const t of Object.values(s.tasks)) {
      if (t.chapterId !== data.chapterId || t.archivedAt) continue;
      total++;
      if (t.completedAt) done++;
    }
    return `${done}/${total}`;
  });
  const addTask = useStore((s) => s.addTask);
  if (!chapter) return null;
  const tb = data.direction === "TB";
  return (
    <div
      className="group flex h-[64px] w-[240px] items-center gap-3 rounded-2xl px-4 text-white shadow-md"
      style={{ background: chapter.color }}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Chapter</div>
        <div className="truncate text-[15px] font-semibold">{chapter.title}</div>
      </div>
      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">{counts}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          addTask(chapter.id, null);
        }}
        className="nodrag rounded-md bg-white/25 px-2 py-1 text-[12px] font-medium hover:bg-white/35"
        title="Add task"
      >
        + Task
      </button>
      <Handle type="source" position={tb ? Position.Bottom : Position.Right} className={hiddenHandle} isConnectable={false} />
    </div>
  );
}

export const ChapterNode = memo(ChapterNodeInner);
