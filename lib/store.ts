"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Chapter, LayoutDirection, Note, NoteBlock, Snapshot, Task } from "./types";
import { createStorage, type StorageAdapter } from "./storage";
import { CHAPTER_COLORS, descendantIds, nextHabitResetAt } from "./tree";

const storage: StorageAdapter = createStorage();

export type DialogAction = {
  label: string;
  tone?: "default" | "primary" | "danger";
  run?: () => void;
};
export type Dialog = { title: string; message?: string; actions: DialogAction[] } | null;

type State = {
  storageKind: StorageAdapter["kind"];
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  chapters: Record<string, Chapter>;
  tasks: Record<string, Task>;
  notes: Record<string, Note>;
  activeChapterId: string | null;
  activeView: "chapters" | "today" | "notes";
  selectedTaskId: string | null;
  justCreatedId: string | null;
  focusRequest: { id: string; nonce: number } | null;
  dialog: Dialog;
  toast: string | null;

  // UI preferences (persisted in localStorage)
  showList: boolean;
  showArchived: boolean;
  direction: LayoutDirection;
  collapsed: Record<string, true>;
  mobileView: "graph" | "list";
  theme: "light" | "dark";
};

type Actions = {
  init: () => Promise<void>;
  reset: () => void;

  setActiveChapter: (id: string) => void;
  setTodoToday: () => void;
  setNotesView: () => void;
  addChapter: (title: string) => void;
  updateChapter: (id: string, patch: Partial<Pick<Chapter, "title" | "color">>) => void;
  reorderChapter: (draggedId: string, targetId: string, placement: "before" | "after") => void;
  requestDeleteChapter: (id: string) => void;

  addTask: (chapterId: string, parentId: string | null) => void;
  addSibling: (id: string) => void;
  reorderTask: (draggedId: string, targetId: string, placement: "before" | "after") => void;
  updateTask: (id: string, patch: Partial<Omit<Task, "id" | "chapterId" | "createdAt">>) => void;
  toggleComplete: (id: string) => void;
  toggleArchive: (id: string) => void;
  requestDeleteTask: (id: string) => void;
  requestDeleteArchivedTasks: (chapterId?: string) => void;

  addNote: () => string;
  updateNote: (id: string, patch: Partial<Pick<Note, "title" | "body">>) => void;
  toggleNoteChecklist: (noteId: string, blockId: string) => void;
  requestDeleteNote: (id: string) => void;

  select: (id: string | null) => void;
  focusTask: (id: string) => void;
  toggleCollapsed: (id: string) => void;
  setShowList: (v: boolean) => void;
  setShowArchived: (v: boolean) => void;
  setDirection: (d: LayoutDirection) => void;
  setMobileView: (v: "graph" | "list") => void;
  toggleTheme: () => void;

  openDialog: (d: Dialog) => void;
  closeDialog: () => void;
  showToast: (msg: string) => void;

  exportData: () => Snapshot;
  importData: (s: Snapshot) => Promise<void>;
};

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
function formatError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error !== "object" || error === null) return String(error);

  const info = error as Record<string, unknown>;
  const lines = ["message", "details", "hint"]
    .filter((key) => typeof info[key] === "string" && info[key])
    .map((key) => `${key === "message" ? "" : `${key}: `}${info[key]}`);
  if (typeof info.code === "string") lines.push(`code: ${info.code}`);
  return lines.length ? lines.join("\n") : String(error);
}

const normalizeTask = (task: Task): Task => {
  const kind = task.kind === "habit" ? "habit" : "task";
  const repeat =
    kind === "habit" && (task.repeat === "daily" || task.repeat === "weekly" || task.repeat === "monthly")
      ? task.repeat
      : kind === "habit" ? "daily" : null;
  return { ...task, kind, repeat };
};

/* ---------- debounced writes for task edits ---------- */
const writeTimers = new Map<string, ReturnType<typeof setTimeout>>();
const noteWriteTimers = new Map<string, ReturnType<typeof setTimeout>>();
const habitResetTimers = new Map<string, ReturnType<typeof setTimeout>>();
const WRITE_DELAY = 400;

function cancelWrites(ids: string[]) {
  for (const id of ids) {
    const t = writeTimers.get(id);
    if (t) clearTimeout(t);
    writeTimers.delete(id);
  }
}

export const useStore = create<State & Actions>()(
  persist(
    (set, get) => {
      /** Run a storage call; on failure tell the user and reload from storage. */
      const save = (p: Promise<unknown>) =>
        p.catch((e: unknown) => {
          console.error(e);
          get().showToast("Couldn't save the change. Reloading your data.");
          void get().init();
        });

      const queueTaskWrite = (ids: string[]) => {
        for (const id of ids) {
          const prev = writeTimers.get(id);
          if (prev) clearTimeout(prev);
          writeTimers.set(
            id,
            setTimeout(() => {
              writeTimers.delete(id);
              const task = get().tasks[id];
              if (task) void save(storage.upsertTasks([task]));
            }, WRITE_DELAY),
          );
        }
      };

      const queueNoteWrite = (id: string) => {
        const prev = noteWriteTimers.get(id);
        if (prev) clearTimeout(prev);
        noteWriteTimers.set(
          id,
          setTimeout(() => {
            noteWriteTimers.delete(id);
            const note = get().notes[id];
            if (note) void save(storage.upsertNotes([note]));
          }, WRITE_DELAY),
        );
      };

      const cancelNoteWrite = (id: string) => {
        const timer = noteWriteTimers.get(id);
        if (timer) clearTimeout(timer);
        noteWriteTimers.delete(id);
      };

      const cancelHabitReset = (id: string) => {
        const timer = habitResetTimers.get(id);
        if (timer) clearTimeout(timer);
        habitResetTimers.delete(id);
      };

      const scheduleHabitReset = (task: Task) => {
        cancelHabitReset(task.id);
        if (task.kind !== "habit" || !task.repeat || !task.completedAt) return;
        const resetAt = nextHabitResetAt(task.completedAt, task.repeat);
        if (!resetAt) return;
        const timer = setTimeout(() => {
          habitResetTimers.delete(task.id);
          const current = get().tasks[task.id];
          if (
            current?.kind === "habit" &&
            current.repeat === task.repeat &&
            current.completedAt === task.completedAt
          ) {
            patchTasks([task.id], { completedAt: null });
          }
        }, Math.max(0, Date.parse(resetAt) - Date.now()));
        habitResetTimers.set(task.id, timer);
      };

      const patchTasks = (ids: string[], patch: Partial<Task>, debounce = false) => {
        const ts = now();
        const tasks = { ...get().tasks };
        const changed: Task[] = [];
        for (const id of ids) {
          if (!tasks[id]) continue;
          tasks[id] = { ...tasks[id], ...patch, updatedAt: ts };
          changed.push(tasks[id]);
        }
        set({ tasks });
        if ("completedAt" in patch || "kind" in patch || "repeat" in patch) {
          changed.forEach(scheduleHabitReset);
        }
        if (debounce) queueTaskWrite(ids);
        else {
          cancelWrites(ids);
          void save(storage.upsertTasks(changed));
        }
      };

      const nextPosition = (chapterId: string, parentId: string | null) => {
        let max = -1;
        for (const t of Object.values(get().tasks)) {
          if (t.chapterId === chapterId && t.parentId === parentId) max = Math.max(max, t.position);
        }
        return max + 1;
      };

      const createTask = (chapterId: string, parentId: string | null, position: number) => {
        const ts = now();
        const task: Task = {
          id: uid(),
          chapterId,
          parentId,
          kind: "task",
          repeat: null,
          title: "",
          description: "",
          urgent: true,
          important: true,
          deadline: null,
          completedAt: null,
          archivedAt: null,
          position,
          createdAt: ts,
          updatedAt: ts,
        };
        const collapsed = { ...get().collapsed };
        if (parentId) delete collapsed[parentId];
        set({
          tasks: { ...get().tasks, [task.id]: task },
          collapsed,
          selectedTaskId: task.id,
          justCreatedId: task.id,
          focusRequest: { id: task.id, nonce: Date.now() },
        });
        void save(storage.upsertTasks([task]));
      };

      const deleteTaskNow = (id: string) => {
        const ids = [id, ...descendantIds(id, get().tasks)];
        cancelWrites(ids);
        ids.forEach(cancelHabitReset);
        const tasks = { ...get().tasks };
        for (const i of ids) delete tasks[i];
        const sel = get().selectedTaskId;
        set({ tasks, selectedTaskId: sel && ids.includes(sel) ? null : sel });
        void save(storage.deleteTask(id));
      };

      return {
        storageKind: storage.kind,
        status: "idle",
        error: null,
        chapters: {},
        tasks: {},
        notes: {},
        activeChapterId: null,
        activeView: "chapters",
        selectedTaskId: null,
        justCreatedId: null,
        focusRequest: null,
        dialog: null,
        toast: null,

        showList: true,
        showArchived: false,
        direction: "TB",
        collapsed: {},
        mobileView: "graph",
        // The inline script in app/layout.tsx has already applied the saved theme.
        theme:
          typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light",

        async init() {
          set({ status: "loading", error: null });
          try {
            let snap = await storage.loadAll();
            if (snap.chapters.length === 0) {
              snap = sampleData();
              await storage.upsertChapters(snap.chapters);
              await storage.upsertTasks(snap.tasks);
            }
            const resetAt = Date.now();
            const migratedTasks: Task[] = [];
            const tasks = snap.tasks.map((savedTask) => {
              const original = savedTask as Task;
              let task = normalizeTask(savedTask);
              if (task.kind === "habit" && task.completedAt && task.repeat) {
                const nextReset = nextHabitResetAt(task.completedAt, task.repeat);
                if (nextReset && Date.parse(nextReset) <= resetAt) {
                  task = { ...task, completedAt: null, updatedAt: now() };
                }
              }
              if (original.kind !== task.kind || original.repeat !== task.repeat || original.completedAt !== task.completedAt) {
                migratedTasks.push(task);
              }
              return task;
            });
            if (migratedTasks.length) await storage.upsertTasks(migratedTasks);
            const chapters = Object.fromEntries(snap.chapters.map((c) => [c.id, c]));
            const taskMap = Object.fromEntries(tasks.map((t) => [t.id, t]));
            const notes = Object.fromEntries((snap.notes ?? []).map((n) => [n.id, n]));
            const prevActive = get().activeChapterId;
            const sorted = [...snap.chapters].sort((a, b) => a.position - b.position);
            set({
              chapters,
              tasks: taskMap,
              notes,
              status: "ready",
              activeChapterId: prevActive && chapters[prevActive] ? prevActive : (sorted[0]?.id ?? null),
            });
            tasks.forEach(scheduleHabitReset);
          } catch (e) {
            console.error(e);
            set({ status: "error", error: formatError(e) });
          }
        },

        reset() {
          for (const id of habitResetTimers.keys()) cancelHabitReset(id);
          set({ chapters: {}, tasks: {}, notes: {}, status: "idle", selectedTaskId: null, activeChapterId: null, activeView: "chapters" });
        },

        setActiveChapter(id) {
          set({ activeChapterId: id, activeView: "chapters", selectedTaskId: null });
        },

        setTodoToday() {
          set({ activeView: "today", selectedTaskId: null });
        },

        setNotesView() {
          set({ activeView: "notes", selectedTaskId: null });
        },

        addChapter(title) {
          const existing = Object.values(get().chapters);
          const chapter: Chapter = {
            id: uid(),
            title: title.trim() || "Untitled chapter",
            color: CHAPTER_COLORS[existing.length % CHAPTER_COLORS.length],
            position: existing.reduce((m, c) => Math.max(m, c.position), -1) + 1,
            createdAt: now(),
          };
          set({ chapters: { ...get().chapters, [chapter.id]: chapter }, activeChapterId: chapter.id, activeView: "chapters", selectedTaskId: null });
          void save(storage.upsertChapters([chapter]));
        },

        updateChapter(id, patch) {
          const c = get().chapters[id];
          if (!c) return;
          const next = { ...c, ...patch };
          set({ chapters: { ...get().chapters, [id]: next } });
          void save(storage.upsertChapters([next]));
        },

        reorderChapter(draggedId, targetId, placement) {
          const chapters = get().chapters;
          if (!chapters[draggedId] || !chapters[targetId] || draggedId === targetId) return;
          const ordered = Object.values(chapters).sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
          const dragged = ordered.find((c) => c.id === draggedId);
          if (!dragged) return;
          const remaining = ordered.filter((c) => c.id !== draggedId);
          const targetIndex = remaining.findIndex((c) => c.id === targetId);
          if (targetIndex < 0) return;
          const insertIndex = placement === "before" ? targetIndex : targetIndex + 1;
          remaining.splice(insertIndex, 0, dragged);
          const updated = remaining.map((c, position) => ({ ...c, position, createdAt: c.createdAt }));
          set({ chapters: Object.fromEntries(updated.map((c) => [c.id, c])) });
          void save(storage.upsertChapters(updated));
        },

        requestDeleteChapter(id) {
          const c = get().chapters[id];
          if (!c) return;
          const count = Object.values(get().tasks).filter((t) => t.chapterId === id).length;
          get().openDialog({
            title: `Delete chapter "${c.title}"?`,
            message: `This permanently deletes the chapter and its ${count} task${count === 1 ? "" : "s"}.`,
            actions: [
              { label: "Cancel" },
              {
                label: "Delete chapter",
                tone: "danger",
                run: () => {
                  const tasks = { ...get().tasks };
                  const removed: string[] = [];
                  for (const t of Object.values(tasks)) {
                    if (t.chapterId === id) {
                      delete tasks[t.id];
                      removed.push(t.id);
                    }
                  }
                  cancelWrites(removed);
                  removed.forEach(cancelHabitReset);
                  const chapters = { ...get().chapters };
                  delete chapters[id];
                  const remaining = Object.values(chapters).sort((a, b) => a.position - b.position);
                  set({
                    chapters,
                    tasks,
                    selectedTaskId: null,
                    activeChapterId: get().activeChapterId === id ? (remaining[0]?.id ?? null) : get().activeChapterId,
                  });
                  void save(storage.deleteChapter(id));
                },
              },
            ],
          });
        },

        addTask(chapterId, parentId) {
          createTask(chapterId, parentId, nextPosition(chapterId, parentId));
        },

        addSibling(id) {
          const t = get().tasks[id];
          if (!t) return;
          // Insert directly after this task.
          const siblings = Object.values(get().tasks)
            .filter((s) => s.chapterId === t.chapterId && s.parentId === t.parentId && s.position > t.position)
            .sort((a, b) => a.position - b.position);
          const pos = siblings.length ? (t.position + siblings[0].position) / 2 : t.position + 1;
          createTask(t.chapterId, t.parentId, pos);
        },

        reorderTask(draggedId, targetId, placement) {
          const tasks = get().tasks;
          const dragged = tasks[draggedId];
          const target = tasks[targetId];
          if (!dragged || !target || draggedId === targetId) return;
          if (dragged.chapterId !== target.chapterId || dragged.parentId !== target.parentId) return;
          const siblings = Object.values(tasks)
            .filter((t) => t.chapterId === dragged.chapterId && t.parentId === dragged.parentId)
            .sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
          const remaining = siblings.filter((t) => t.id !== draggedId);
          const targetIndex = remaining.findIndex((t) => t.id === targetId);
          if (targetIndex < 0) return;
          remaining.splice(placement === "before" ? targetIndex : targetIndex + 1, 0, dragged);
          const ts = now();
          const updated = remaining.map((t, position) => ({ ...t, position, updatedAt: ts }));
          set({ tasks: { ...tasks, ...Object.fromEntries(updated.map((t) => [t.id, t])) } });
          cancelWrites(updated.map((t) => t.id));
          void save(storage.upsertTasks(updated));
        },

        updateTask(id, patch) {
          patchTasks([id], patch, true);
        },

        toggleComplete(id) {
          const t = get().tasks[id];
          if (!t) return;
          if (t.completedAt) {
            patchTasks([id], { completedAt: null });
            return;
          }
          const tasks = get().tasks;
          const open = descendantIds(id, tasks).filter((d) => !tasks[d].completedAt && !tasks[d].archivedAt);
          const ts = now();
          if (open.length === 0) {
            patchTasks([id], { completedAt: ts });
            return;
          }
          get().openDialog({
            title: "Complete subtasks too?",
            message: `"${t.title || "Untitled task"}" has ${open.length} open subtask${open.length === 1 ? "" : "s"}.`,
            actions: [
              { label: "Cancel" },
              { label: "Only this task", run: () => patchTasks([id], { completedAt: ts }) },
              { label: "Complete all", tone: "primary", run: () => patchTasks([id, ...open], { completedAt: ts }) },
            ],
          });
        },

        toggleArchive(id) {
          const t = get().tasks[id];
          if (!t) return;
          const ids = [id, ...descendantIds(id, get().tasks)];
          patchTasks(ids, { archivedAt: t.archivedAt ? null : now() });
          if (!t.archivedAt && !get().showArchived) {
            get().showToast("Task archived. Turn on \"Show archived\" to see it.");
            set({ selectedTaskId: null });
          }
        },

        requestDeleteTask(id) {
          const t = get().tasks[id];
          if (!t) return;
          const n = descendantIds(id, get().tasks).length;
          get().openDialog({
            title: `Delete "${t.title || "Untitled task"}"?`,
            message:
              n > 0
                ? `This also deletes its ${n} subtask${n === 1 ? "" : "s"}. This can't be undone. Use Archive to keep them instead.`
                : "This can't be undone. Use Archive to keep it instead.",
            actions: [
              { label: "Cancel" },
              { label: n > 0 ? `Delete ${n + 1} tasks` : "Delete", tone: "danger", run: () => deleteTaskNow(id) },
            ],
          });
        },

        requestDeleteArchivedTasks(chapterId) {
          const chapter = chapterId ? get().chapters[chapterId] : undefined;
          if (chapterId && !chapter) return;
          const archivedIds = Object.values(get().tasks)
            .filter((t) => t.archivedAt && (!chapterId || t.chapterId === chapterId))
            .map((t) => t.id);
          if (!archivedIds.length) return;

          const removed = new Set<string>();
          for (const id of archivedIds) {
            removed.add(id);
            for (const descendantId of descendantIds(id, get().tasks)) removed.add(descendantId);
          }

          get().openDialog({
            title: chapter ? `Delete archived tasks in "${chapter.title}"?` : "Delete archived tasks for all chapters?",
            message: `This permanently deletes ${archivedIds.length} archived task${archivedIds.length === 1 ? "" : "s"}${chapter ? ` in "${chapter.title}"` : " across all chapters"}, including their subtasks. This can't be undone.`,
            actions: [
              { label: "Cancel" },
              {
                label: chapter ? "Delete archived tasks" : "Delete for all chapters",
                tone: "danger",
                run: () => {
                  const tasks = { ...get().tasks };
                  const deleteRoots = [...removed].filter((id) => {
                    const parentId = tasks[id]?.parentId;
                    return !parentId || !removed.has(parentId);
                  });
                  for (const id of removed) delete tasks[id];
                  cancelWrites([...removed]);
                  removed.forEach(cancelHabitReset);
                  const selectedTaskId = get().selectedTaskId;
                  set({
                    tasks,
                    selectedTaskId: selectedTaskId && removed.has(selectedTaskId) ? null : selectedTaskId,
                  });
                  for (const id of deleteRoots) void save(storage.deleteTask(id));
                  get().showToast(`Deleted ${removed.size} archived task${removed.size === 1 ? "" : "s"}.`);
                },
              },
            ],
          });
        },

        addNote() {
          const ts = now();
          const note: Note = { id: uid(), title: "", body: [], createdAt: ts, updatedAt: ts };
          set({ notes: { ...get().notes, [note.id]: note }, activeView: "notes", selectedTaskId: null });
          void save(storage.upsertNotes([note]));
          return note.id;
        },

        updateNote(id, patch) {
          const note = get().notes[id];
          if (!note) return;
          const next = { ...note, ...patch, updatedAt: now() };
          set({ notes: { ...get().notes, [id]: next } });
          queueNoteWrite(id);
        },

        toggleNoteChecklist(noteId, blockId) {
          const note = get().notes[noteId];
          const block = note?.body.find((item) => item.id === blockId);
          if (!note || !block || block.type !== "checklist") return;
          const body: NoteBlock[] = note.body.map((item) =>
            item.id === blockId && item.type === "checklist" ? { ...item, checked: !item.checked } : item,
          );
          get().updateNote(noteId, { body });
        },

        requestDeleteNote(id) {
          const note = get().notes[id];
          if (!note) return;
          get().openDialog({
            title: `Delete "${note.title || "Untitled note"}"?`,
            message: "This note will be permanently deleted.",
            actions: [
              { label: "Cancel" },
              {
                label: "Delete note",
                tone: "danger",
                run: () => {
                  cancelNoteWrite(id);
                  const notes = { ...get().notes };
                  delete notes[id];
                  set({ notes });
                  void save(storage.deleteNote(id));
                },
              },
            ],
          });
        },

        select(id) {
          set({ selectedTaskId: id, justCreatedId: null });
        },

        focusTask(id) {
          set({ selectedTaskId: id, justCreatedId: null, focusRequest: { id, nonce: Date.now() } });
        },

        toggleCollapsed(id) {
          const collapsed = { ...get().collapsed };
          if (collapsed[id]) delete collapsed[id];
          else collapsed[id] = true;
          set({ collapsed });
        },

        setShowList: (v) => set({ showList: v }),
        setShowArchived: (v) => set({ showArchived: v }),
        setDirection: (d) => set({ direction: d }),
        setMobileView: (v) => set({ mobileView: v }),
        toggleTheme() {
          const theme = get().theme === "dark" ? "light" : "dark";
          document.documentElement.classList.toggle("dark", theme === "dark");
          try {
            localStorage.setItem("tasktree:theme", theme);
          } catch {}
          set({ theme });
        },

        openDialog: (d) => set({ dialog: d }),
        closeDialog: () => set({ dialog: null }),
        showToast(msg) {
          set({ toast: msg });
          setTimeout(() => {
            if (get().toast === msg) set({ toast: null });
          }, 3500);
        },

        exportData() {
          return {
            chapters: Object.values(get().chapters),
            tasks: Object.values(get().tasks),
            notes: Object.values(get().notes),
          };
        },

        async importData(s) {
          if (!Array.isArray(s?.chapters) || !Array.isArray(s?.tasks) || (s.notes !== undefined && !Array.isArray(s.notes))) {
            get().showToast("That file isn't a TaskTree export.");
            return;
          }
          try {
            await storage.upsertChapters(s.chapters);
            await storage.upsertTasks(s.tasks.map(normalizeTask));
            await storage.upsertNotes(s.notes ?? []);
            await get().init();
            get().showToast(`Imported ${s.chapters.length} chapters, ${s.tasks.length} tasks and ${(s.notes ?? []).length} notes.`);
          } catch (e) {
            console.error(e);
            get().showToast("Import failed. See the browser console for details.");
          }
        },
      };
    },
    {
      name: "tasktree:ui:v1",
      partialize: (s) => ({
        showList: s.showList,
        showArchived: s.showArchived,
        direction: s.direction,
        collapsed: s.collapsed,
        activeChapterId: s.activeChapterId,
        activeView: s.activeView,
        mobileView: s.mobileView,
      }),
    },
  ),
);

/** Flush pending debounced writes when the tab closes. */
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    const ids = [...writeTimers.keys()];
    cancelWrites(ids);
    const tasks = ids.map((id) => useStore.getState().tasks[id]).filter(Boolean);
    if (tasks.length) void storage.upsertTasks(tasks);
    const noteIds = [...noteWriteTimers.keys()];
    for (const id of noteIds) {
      const timer = noteWriteTimers.get(id);
      if (timer) clearTimeout(timer);
      noteWriteTimers.delete(id);
    }
    const notes = noteIds.map((id) => useStore.getState().notes[id]).filter(Boolean);
    if (notes.length) void storage.upsertNotes(notes);
  });
}

/* ---------- first-run sample data ---------- */
function sampleData(): Snapshot {
  const ts = now();
  const chapterId = uid();
  const chapter: Chapter = { id: chapterId, title: "Getting started", color: CHAPTER_COLORS[0], position: 0, createdAt: ts };
  const mk = (title: string, parentId: string | null, position: number, extra: Partial<Task> = {}): Task => ({
    id: uid(),
    chapterId,
    parentId,
    kind: "task",
    repeat: null,
    title,
    description: "",
    urgent: false,
    important: false,
    deadline: null,
    completedAt: null,
    archivedAt: null,
    position,
    createdAt: ts,
    updatedAt: ts,
    ...extra,
  });
  const a = mk("Click a task to edit it", null, 0, {
    important: true,
    description: "Title, description, urgency/importance and a deadline live in the side panel.",
  });
  const b = mk("Add subtasks with the + button", null, 1, { urgent: true, important: true });
  const b1 = mk("Subtasks show up as children", b.id, 0, { completedAt: ts });
  const b2 = mk("Nest as deep as you like", b.id, 1);
  const b2a = mk("Like this", b2.id, 0);
  const c = mk("Archive what you no longer need", null, 2, { archivedAt: ts });
  return { chapters: [chapter], tasks: [a, b, b1, b2, b2a, c], notes: [] };
}
