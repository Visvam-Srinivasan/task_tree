"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useStore } from "@/lib/store";
import { QUADRANTS, quadrantOf, REPEAT_INTERVALS, REPEAT_LABELS } from "@/lib/tree";
import type { Quadrant } from "@/lib/types";
import AnimatedCheckbox from "./AnimatedCheckbox";

const CELLS: { q: Quadrant; urgent: boolean; important: boolean }[] = [
  { q: "do", urgent: true, important: true },
  { q: "plan", urgent: false, important: true },
  { q: "delegate", urgent: true, important: false },
  { q: "drop", urgent: false, important: false },
];

function isoInDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function TaskDrawer() {
  const id = useStore((s) => s.selectedTaskId);
  const task = useStore((s) => (id ? s.tasks[id] : undefined));
  return (
    <AnimatePresence>
      {task && (
        <motion.aside
          key="drawer"
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-y-0 right-0 z-20 flex w-full flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl sm:w-[380px]"
          onKeyDown={(e) => e.stopPropagation()}
        >
          <DrawerBody id={task.id} />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function DrawerBody({ id }: { id: string }) {
  const task = useStore((s) => s.tasks[id]);
  const chapter = useStore((s) => (task ? s.chapters[task.chapterId] : undefined));
  const parent = useStore((s) => (task?.parentId ? s.tasks[task.parentId] : undefined));
  const justCreated = useStore((s) => s.justCreatedId === id);
  const s = useStore.getState();
  const titleRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (justCreated) titleRef.current?.focus();
  }, [justCreated, id]);

  if (!task) return null;
  const quadrant = quadrantOf(task);
  const done = Boolean(task.completedAt);
  const archived = Boolean(task.archivedAt);

  return (
    <>
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
        <div className="min-w-0 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium" style={{ color: chapter?.color }}>
            {chapter?.title}
          </span>
          {parent && (
            <>
              <span className="mx-1">›</span>
              <button className="hover:underline" onClick={() => s.focusTask(parent.id)}>
                {parent.title || "Untitled task"}
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => s.select(null)}
          className="rounded-md p-1 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
          aria-label="Close"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <div className="flex items-start gap-3">
          <div className="pt-1.5">
            <AnimatedCheckbox checked={done} onToggle={() => s.toggleComplete(id)} color={chapter?.color} />
          </div>
          <textarea
            ref={titleRef}
            value={task.title}
            onChange={(e) => s.updateTask(id, { title: e.target.value.replace(/\n/g, " ") })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                (e.target as HTMLTextAreaElement).blur();
              }
            }}
            placeholder="Task title"
            rows={2}
            className={[
              "w-full resize-none rounded-md border border-transparent px-1 py-1 text-lg font-semibold leading-snug outline-none",
              "hover:border-slate-200 focus:border-indigo-400",
              done ? "text-slate-400 dark:text-slate-500 line-through" : "text-slate-900 dark:text-slate-100",
            ].join(" ")}
          />
        </div>

        <Field label="Description">
          <textarea
            value={task.description}
            onChange={(e) => s.updateTask(id, { description: e.target.value })}
            placeholder="Notes, links, details…"
            rows={5}
            className="w-full resize-y rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-400"
          />
        </Field>

        <Field label="Type">
          <div className="flex w-fit rounded-lg border border-slate-200 p-0.5 dark:border-slate-800">
            {(["task", "habit"] as const).map((kind) => {
              const active = task.kind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    s.updateTask(id, {
                      kind,
                      repeat: kind === "habit" ? task.repeat ?? "daily" : null,
                    })
                  }
                  className={`rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {kind}
                </button>
              );
            })}
          </div>
        </Field>

        {task.kind === "habit" ? (
          <Field label="Repeat">
            <div className="grid grid-cols-3 gap-1.5">
              {REPEAT_INTERVALS.map((repeat) => {
                const active = (task.repeat ?? "daily") === repeat;
                return (
                  <button
                    key={repeat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => s.updateTask(id, { repeat })}
                    className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                      active
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {REPEAT_LABELS[repeat]}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Completion resets at the next repeat interval.
            </p>
          </Field>
        ) : (
          <Field label="Priority (Eisenhower)">
            <div className="grid grid-cols-[auto_1fr_1fr] gap-1 text-[11px]">
              <span />
              <span className="text-center text-slate-500 dark:text-slate-400">Urgent</span>
              <span className="text-center text-slate-500 dark:text-slate-400">Not urgent</span>
              {[true, false].map((important) => (
                <Row key={String(important)} important={important} current={quadrant} onPick={(u, i) => s.updateTask(id, { urgent: u, important: i })} />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium" style={{ color: QUADRANTS[quadrant].color }}>
                {QUADRANTS[quadrant].label}
              </span>{" "}
              — {QUADRANTS[quadrant].hint.toLowerCase()}
            </p>
          </Field>
        )}

        <Field label="Deadline">
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={task.deadline ?? ""}
              onChange={(e) => s.updateTask(id, { deadline: e.target.value || null })}
              className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-400"
            />
            {task.deadline && (
              <button className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200" onClick={() => s.updateTask(id, { deadline: null })}>
                Clear
              </button>
            )}
          </div>
          <div className="mt-2 flex gap-1.5">
            {[
              ["Today", 0],
              ["Tomorrow", 1],
              ["In a week", 7],
            ].map(([label, n]) => (
              <button
                key={label}
                onClick={() => s.updateTask(id, { deadline: isoInDays(n as number) })}
                className="rounded-md border border-slate-200 dark:border-slate-800 px-2 py-0.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {label}
              </button>
            ))}
          </div>
        </Field>

        <div className="space-y-0.5 text-xs text-slate-400 dark:text-slate-500">
          <div>Created {new Date(task.createdAt).toLocaleString()}</div>
          {task.completedAt && <div>Completed {new Date(task.completedAt).toLocaleString()}</div>}
          {task.archivedAt && <div>Archived {new Date(task.archivedAt).toLocaleString()}</div>}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 border-t border-slate-200 dark:border-slate-800 p-3">
        <button
          onClick={() => s.addTask(task.chapterId, id)}
          className="rounded-lg bg-indigo-600 px-2 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          + Subtask
        </button>
        <button
          onClick={() => s.toggleArchive(id)}
          className="rounded-lg border border-slate-200 dark:border-slate-800 px-2 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          {archived ? "Unarchive" : "Archive"}
        </button>
        <button
          onClick={() => s.requestDeleteTask(id)}
          className="rounded-lg border border-red-200 dark:border-red-500/40 px-2 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
        >
          Delete
        </button>
      </div>
    </>
  );
}

function Row({
  important,
  current,
  onPick,
}: {
  important: boolean;
  current: Quadrant;
  onPick: (urgent: boolean, important: boolean) => void;
}) {
  return (
    <>
      <span className="flex items-center pr-1 text-right text-slate-500 dark:text-slate-400">{important ? "Important" : "Not important"}</span>
      {[true, false].map((urgent) => {
        const cell = CELLS.find((c) => c.urgent === urgent && c.important === important)!;
        const meta = QUADRANTS[cell.q];
        const active = current === cell.q;
        return (
          <button
            key={String(urgent)}
            type="button"
            onClick={() => onPick(urgent, important)}
            className={[
              "rounded-lg border-2 px-2 py-2.5 text-sm font-semibold transition-colors",
              active ? `${meta.bg} ${meta.text}` : "border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800",
            ].join(" ")}
            style={active ? { borderColor: meta.color } : undefined}
          >
            {meta.label}
          </button>
        );
      })}
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</div>
      {children}
    </div>
  );
}
