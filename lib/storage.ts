import type { Chapter, Note, Snapshot, Task } from "./types";
import { getSupabase, isSupabaseConfigured } from "./supabase";

/**
 * Persistence interface. The Zustand store updates the UI first (optimistic),
 * then calls one of these. Deleting a task must also delete its descendants:
 * the local adapter does it by walking the tree, Postgres does it with
 * ON DELETE CASCADE.
 */
export interface StorageAdapter {
  kind: "local" | "supabase";
  loadAll(): Promise<Snapshot>;
  upsertChapters(chapters: Chapter[]): Promise<void>;
  deleteChapter(id: string): Promise<void>;
  upsertTasks(tasks: Task[]): Promise<void>;
  deleteTask(id: string): Promise<void>;
  upsertNotes(notes: Note[]): Promise<void>;
  deleteNote(id: string): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* Local adapter: everything in one localStorage key.                  */
/* ------------------------------------------------------------------ */

const LOCAL_KEY = "tasktree:data:v1";

class LocalAdapter implements StorageAdapter {
  kind = "local" as const;
  private chapters = new Map<string, Chapter>();
  private tasks = new Map<string, Task>();
  private notes = new Map<string, Note>();

  async loadAll(): Promise<Snapshot> {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (raw) {
        const data = JSON.parse(raw) as Snapshot;
        this.chapters = new Map((data.chapters ?? []).map((c) => [c.id, c]));
        this.tasks = new Map((data.tasks ?? []).map((t) => [t.id, t]));
        this.notes = new Map((data.notes ?? []).map((n) => [n.id, n]));
      }
    } catch (e) {
      console.error("Could not read local data", e);
    }
    return {
      chapters: [...this.chapters.values()],
      tasks: [...this.tasks.values()],
      notes: [...this.notes.values()],
    };
  }

  private save() {
    const data: Snapshot = {
      chapters: [...this.chapters.values()],
      tasks: [...this.tasks.values()],
      notes: [...this.notes.values()],
    };
    localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
  }

  async upsertChapters(chapters: Chapter[]) {
    for (const c of chapters) this.chapters.set(c.id, c);
    this.save();
  }

  async deleteChapter(id: string) {
    this.chapters.delete(id);
    for (const t of [...this.tasks.values()]) if (t.chapterId === id) this.tasks.delete(t.id);
    this.save();
  }

  async upsertTasks(tasks: Task[]) {
    for (const t of tasks) this.tasks.set(t.id, t);
    this.save();
  }

  async deleteTask(id: string) {
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      this.tasks.delete(cur);
      for (const t of this.tasks.values()) if (t.parentId === cur) stack.push(t.id);
    }
    this.save();
  }

  async upsertNotes(notes: Note[]) {
    for (const note of notes) this.notes.set(note.id, note);
    this.save();
  }

  async deleteNote(id: string) {
    this.notes.delete(id);
    this.save();
  }
}

/* ------------------------------------------------------------------ */
/* Supabase adapter                                                    */
/* ------------------------------------------------------------------ */

type ChapterRow = { id: string; title: string; color: string; position: number; created_at: string };
type TaskRow = {
  id: string;
  chapter_id: string;
  parent_id: string | null;
  kind?: Task["kind"];
  repeat_interval?: Task["repeat"];
  title: string;
  description: string;
  urgent: boolean;
  important: boolean;
  deadline: string | null;
  completed_at: string | null;
  archived_at: string | null;
  position: number;
  created_at: string;
  updated_at: string;
};
type NoteRow = { id: string; title: string; body: Note["body"]; created_at: string; updated_at: string };

const chapterFromRow = (r: ChapterRow): Chapter => ({
  id: r.id, title: r.title, color: r.color, position: r.position, createdAt: r.created_at,
});
const chapterToRow = (c: Chapter): ChapterRow => ({
  id: c.id, title: c.title, color: c.color, position: c.position, created_at: c.createdAt,
});
const taskFromRow = (r: TaskRow): Task => ({
  id: r.id,
  chapterId: r.chapter_id,
  parentId: r.parent_id,
  kind: r.kind === "habit" ? "habit" : "task",
  repeat: r.kind === "habit" && (r.repeat_interval === "daily" || r.repeat_interval === "weekly" || r.repeat_interval === "monthly")
    ? r.repeat_interval
    : r.kind === "habit" ? "daily" : null,
  title: r.title,
  description: r.description,
  urgent: r.urgent,
  important: r.important,
  deadline: r.deadline,
  completedAt: r.completed_at,
  archivedAt: r.archived_at,
  position: r.position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const taskToRow = (t: Task): TaskRow => ({
  id: t.id,
  chapter_id: t.chapterId,
  parent_id: t.parentId,
  kind: t.kind,
  repeat_interval: t.repeat,
  title: t.title,
  description: t.description,
  urgent: t.urgent,
  important: t.important,
  deadline: t.deadline,
  completed_at: t.completedAt,
  archived_at: t.archivedAt,
  position: t.position,
  created_at: t.createdAt,
  updated_at: t.updatedAt,
});
const noteFromRow = (r: NoteRow): Note => ({
  id: r.id, title: r.title, body: r.body, createdAt: r.created_at, updatedAt: r.updated_at,
});
const noteToRow = (n: Note): NoteRow => ({
  id: n.id, title: n.title, body: n.body, created_at: n.createdAt, updated_at: n.updatedAt,
});

/** Supabase returns at most 1000 rows per request, so page through. */
async function fetchAll<T>(table: string): Promise<T[]> {
  const sb = getSupabase();
  const pageSize = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await sb
      .from(table)
      .select("*")
      .order("created_at", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    out.push(...(data as T[]));
    if (!data || data.length < pageSize) break;
  }
  return out;
}

/** Parents must be inserted before children (foreign key), so sort by depth. */
function sortParentsFirst(tasks: Task[]): Task[] {
  const ids = new Set(tasks.map((t) => t.id));
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const depth = (t: Task): number => {
    let d = 0;
    let cur: Task | undefined = t;
    while (cur?.parentId && ids.has(cur.parentId) && d < 1000) {
      cur = byId.get(cur.parentId);
      d++;
    }
    return d;
  };
  return [...tasks].sort((a, b) => depth(a) - depth(b));
}

class SupabaseAdapter implements StorageAdapter {
  kind = "supabase" as const;

  async loadAll(): Promise<Snapshot> {
    const [chapters, tasks, notes] = await Promise.all([
      fetchAll<ChapterRow>("chapters"),
      fetchAll<TaskRow>("tasks"),
      fetchAll<NoteRow>("notes"),
    ]);
    return {
      chapters: chapters.map(chapterFromRow),
      tasks: tasks.map(taskFromRow),
      notes: notes.map(noteFromRow),
    };
  }

  async upsertChapters(chapters: Chapter[]) {
    if (!chapters.length) return;
    const { error } = await getSupabase().from("chapters").upsert(chapters.map(chapterToRow));
    if (error) throw error;
  }

  async deleteChapter(id: string) {
    const { error } = await getSupabase().from("chapters").delete().eq("id", id);
    if (error) throw error;
  }

  async upsertTasks(tasks: Task[]) {
    if (!tasks.length) return;
    const sorted = sortParentsFirst(tasks);
    // Chunk to keep request bodies small (imports can be large).
    for (let i = 0; i < sorted.length; i += 500) {
      const { error } = await getSupabase()
        .from("tasks")
        .upsert(sorted.slice(i, i + 500).map(taskToRow));
      if (error) throw error;
    }
  }

  async deleteTask(id: string) {
    // ON DELETE CASCADE on tasks.parent_id removes the whole subtree.
    const { error } = await getSupabase().from("tasks").delete().eq("id", id);
    if (error) throw error;
  }

  async upsertNotes(notes: Note[]) {
    if (!notes.length) return;
    const { error } = await getSupabase().from("notes").upsert(notes.map(noteToRow));
    if (error) throw error;
  }

  async deleteNote(id: string) {
    const { error } = await getSupabase().from("notes").delete().eq("id", id);
    if (error) throw error;
  }
}

export function createStorage(): StorageAdapter {
  return isSupabaseConfigured ? new SupabaseAdapter() : new LocalAdapter();
}
