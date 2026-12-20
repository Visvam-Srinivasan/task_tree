import type { Quadrant, RepeatInterval, Task } from "./types";

export type ChildrenMap = Map<string | null, Task[]>;

export const REPEAT_INTERVALS: RepeatInterval[] = ["daily", "weekly", "monthly"];
export const REPEAT_LABELS: Record<RepeatInterval, string> = {
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
};

export function nextHabitResetAt(completedAt: string, repeat: RepeatInterval): string | null {
  const date = new Date(completedAt);
  if (Number.isNaN(date.getTime())) return null;

  if (repeat === "daily") {
    date.setUTCDate(date.getUTCDate() + 1);
  } else if (repeat === "weekly") {
    date.setUTCDate(date.getUTCDate() + 7);
  } else {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  }

  return date.toISOString();
}

/** Children of each task (key null = top-level tasks), sorted by position. */
export function buildChildrenMap(tasks: Task[]): ChildrenMap {
  const map: ChildrenMap = new Map();
  for (const t of tasks) {
    const list = map.get(t.parentId);
    if (list) list.push(t);
    else map.set(t.parentId, [t]);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
  }
  return map;
}

/** All descendant ids of a task (not including the task itself). */
export function descendantIds(id: string, tasks: Record<string, Task>): string[] {
  const byParent = new Map<string, string[]>();
  for (const t of Object.values(tasks)) {
    if (!t.parentId) continue;
    const list = byParent.get(t.parentId);
    if (list) list.push(t.id);
    else byParent.set(t.parentId, [t.id]);
  }
  const out: string[] = [];
  const stack = [...(byParent.get(id) ?? [])];
  while (stack.length) {
    const cur = stack.pop()!;
    out.push(cur);
    stack.push(...(byParent.get(cur) ?? []));
  }
  return out;
}

export function quadrantOf(t: Pick<Task, "urgent" | "important">): Quadrant {
  if (t.urgent && t.important) return "do";
  if (t.important) return "plan";
  if (t.urgent) return "delegate";
  return "drop";
}

export const QUADRANTS: Record<
  Quadrant,
  { label: string; hint: string; color: string; bg: string; text: string }
> = {
  do: { label: "Do", hint: "Urgent + important", color: "#ef4444", bg: "bg-red-50 dark:bg-red-500/15", text: "text-red-700 dark:text-red-300" },
  plan: { label: "Plan", hint: "Important, not urgent", color: "#3b82f6", bg: "bg-blue-50 dark:bg-blue-500/15", text: "text-blue-700 dark:text-blue-300" },
  delegate: { label: "Delegate", hint: "Urgent, not important", color: "#f59e0b", bg: "bg-amber-50 dark:bg-amber-500/15", text: "text-amber-700 dark:text-amber-300" },
  drop: { label: "Drop", hint: "Neither", color: "#94a3b8", bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-600 dark:text-slate-300" },
};

export type DeadlineState = "none" | "overdue" | "soon" | "later";

export function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function deadlineState(t: Pick<Task, "deadline" | "completedAt">): DeadlineState {
  if (!t.deadline) return "none";
  if (t.completedAt) return "later";
  const today = todayISO();
  if (t.deadline < today) return "overdue";
  const diffDays = (Date.parse(t.deadline) - Date.parse(today)) / 86_400_000;
  return diffDays <= 2 ? "soon" : "later";
}

export function isDueTodayOrOverdue(t: Pick<Task, "deadline" | "completedAt">): boolean {
  return t.deadline === todayISO() || deadlineState(t) === "overdue";
}

export function formatDeadline(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export const CHAPTER_COLORS = [
  "#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#64748b",
];
